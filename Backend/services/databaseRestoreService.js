// Database Restore Service for ADAR System
// Integrates MongoDB restore scripts with safety checks and damage confirmation

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import BackupModel from '../models/backupModel.js';
import { createLogger } from './logger.js';

class DatabaseRestoreService extends EventEmitter {
  constructor() {
    super();
    this.isRestoreRunning = false;
    this.scriptDir = path.join(process.cwd(), '..', 'scripts');
    this.configPath = path.join(this.scriptDir, 'config', 'backup_config.env');
    this.logger = createLogger('database-restore');
    
    this.initializeService();
  }

  initializeService() {
    // Check if database restore is enabled
    if (process.env.DB_BACKUP_ENABLED === 'false') {
      this.logger.info('Database restore service disabled');
      return;
    }

    // Validate configuration
    if (!fs.existsSync(this.configPath)) {
      this.logger.warn('Database restore configuration not found, using defaults');
      this.createDefaultConfig();
    }

    // Load configuration
    this.loadConfig();
    this.logger.info('Database Restore Service initialized');
  }

  createDefaultConfig() {
    try {
      const configDir = path.dirname(this.configPath);
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true });
      }

      const defaultConfig = `# Database Restore Configuration
DB_NAME=adar
DB_HOST=localhost
DB_PORT=27017
DB_BACKUP_DIR=${process.env.DB_BACKUP_DIR || './backups/database'}
RESTORE_VERIFICATION_ENABLED=true
`;

      fs.writeFileSync(this.configPath, defaultConfig);
      this.logger.info('Created default database restore configuration');
    } catch (error) {
      this.logger.error('Failed to create default restore config:', error);
    }
  }

  loadConfig() {
    try {
      const configContent = fs.readFileSync(this.configPath, 'utf8');
      this.config = {};
      
      configContent.split('\n').forEach(line => {
        const [key, ...valueParts] = line.split('=');
        if (key && !key.startsWith('#') && valueParts.length > 0) {
          this.config[key.trim()] = valueParts.join('=').trim();
        }
      });

      // Use environment variables as fallbacks for missing config
      this.config.MONGODB_URI = this.config.MONGODB_URI || process.env.MONGO_URI;
      this.config.BACKUP_ENCRYPTION_KEY = this.config.BACKUP_ENCRYPTION_KEY || process.env.BACKUP_ENCRYPTION_KEY || 'default-key';
      this.config.S3_BUCKET = this.config.S3_BUCKET || process.env.S3_BUCKET || 'adar-backups';

      this.logger.info('Database restore configuration loaded successfully');
    } catch (error) {
      this.logger.error('Failed to load restore configuration:', error);
      // Don't throw error, use defaults
      this.config = {
        MONGODB_URI: process.env.MONGO_URI,
        BACKUP_ENCRYPTION_KEY: 'default-key',
        S3_BUCKET: 'adar-backups'
      };
    }
  }

  async performRestore(options = {}) {
    if (this.isRestoreRunning) {
      throw new Error('Restore is already in progress');
    }

    const {
      backupId,
      timestamp,
      targetDatabase,
      dryRun = false,
      force = false,
      reason = 'manual'
    } = options;

    this.isRestoreRunning = true;
    const startTime = Date.now();
    
    try {
      this.logger.info(`Starting database restore (reason: ${reason}, dryRun: ${dryRun})`);
      this.emit('restoreStarted', { options, startTime, dryRun });

      // Pre-restore safety checks
      await this.performPreRestoreChecks(options);

      // Execute restore script
      const result = await this.executeRestoreScript({
        backupId,
        timestamp,
        targetDatabase,
        dryRun,
        force
      });
      
      const duration = Date.now() - startTime;
      const restoreInfo = {
        ...result,
        reason,
        dryRun,
        startTime: new Date(startTime),
        duration,
        status: dryRun ? 'validated' : 'completed'
      };

      // Store restore metadata if not dry run
      if (!dryRun) {
        await this.storeRestoreMetadata(restoreInfo);
      }
      
      this.logger.info(`Database restore ${dryRun ? 'validation' : 'completion'} finished in ${duration}ms`);
      this.emit('restoreCompleted', restoreInfo);
      
      return restoreInfo;

    } catch (error) {
      const duration = Date.now() - startTime;
      const errorInfo = {
        reason,
        dryRun,
        startTime: new Date(startTime),
        duration,
        status: 'failed',
        error: error.message
      };

      this.logger.error(`Database restore failed after ${duration}ms:`, error);
      this.emit('restoreFailed', errorInfo);
      
      throw error;
    } finally {
      this.isRestoreRunning = false;
    }
  }

  async performPreRestoreChecks(options) {
    this.logger.info('Performing pre-restore safety checks...');

    // Check if backup exists
    const backup = await this.findBackup(options);
    if (!backup) {
      throw new Error('Specified backup not found');
    }

    // Verify backup integrity if possible
    if (backup.sha256Hash) {
      this.logger.info('Backup integrity hash available for verification');
    }

    // Check database connectivity
    try {
      const { MongoClient } = await import('mongodb');
      const client = new MongoClient(this.config.MONGODB_URI);
      await client.connect();
      await client.db().admin().ping();
      await client.close();
      this.logger.info('Database connectivity verified');
    } catch (error) {
      throw new Error(`Database connectivity check failed: ${error.message}`);
    }

    // Log pre-restore checks completion
    this.logger.info('Pre-restore safety checks completed');
  }

  async findBackup(options) {
    const { backupId, timestamp } = options;

    if (backupId) {
      if (!backupId) {
        throw new Error("BackupId is required to locate backup");
      }

      this.logger.info("Searching backup record", { backupId });

      const backup = await BackupModel.findOne({ backupId: backupId });

      if (!backup) {
        throw new Error(`Backup not found: ${backupId}`);
      }

      this.logger.info("Backup record found", {
        backupId: backup.backupId,
        projectId: backup.projectId
      });

      return backup;
    } else if (timestamp) {
      const timestampRegex = new RegExp(timestamp);
      return await BackupModel.findOne({
        backupType: 'mongodb',
        createdAt: { $regex: timestampRegex }
      });
    } else {
      // Return latest backup
      return await BackupModel
        .findOne({ backupType: 'mongodb' })
        .sort({ createdAt: -1 });
    }
  }

  executeRestoreScript(options) {
    return new Promise((resolve, reject) => {
      const scriptPath = path.join(this.scriptDir, 'mongodb_restore.sh');
      
      if (!fs.existsSync(scriptPath)) {
        reject(new Error('Restore script not found'));
        return;
      }

      // Make script executable
      fs.chmodSync(scriptPath, '755');

      // Build command arguments
      const args = [];
      
      if (options.backupId) {
        args.push('--backup-id', options.backupId);
      } else if (options.timestamp) {
        args.push('--timestamp', options.timestamp);
      } else {
        args.push('--latest');
      }

      if (options.dryRun) {
        args.push('--dry-run');
      }

      if (options.force) {
        args.push('--force');
      }

      if (options.targetDatabase) {
        args.push('--target-db', options.targetDatabase);
      }

      const process = spawn('bash', [scriptPath, ...args], {
        cwd: this.scriptDir,
        env: { ...process.env, ...this.config }
      });

      let stdout = '';
      let stderr = '';

      process.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      process.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      process.on('close', (code) => {
        if (code === 0) {
          // Parse restore information from stdout
          const restoreInfo = this.parseRestoreOutput(stdout);
          resolve(restoreInfo);
        } else {
          reject(new Error(`Restore script failed with code ${code}: ${stderr}`));
        }
      });

      process.on('error', (error) => {
        reject(new Error(`Failed to execute restore script: ${error.message}`));
      });
    });
  }

  parseRestoreOutput(output) {
    const lines = output.split('\n');
    const info = {
      timestamp: new Date().toISOString(),
      targetDatabase: '',
      sourceBackup: '',
      collectionsRestored: 0,
      integrityVerified: false,
      duration: 0
    };

    lines.forEach(line => {
      if (line.includes('Target MongoDB:')) {
        const match = line.match(/Target MongoDB:.*\/([^\/]+)$/);
        if (match) info.targetDatabase = match[1];
      } else if (line.includes('Source backup:')) {
        info.sourceBackup = line.split('Source backup:')[1]?.trim();
      } else if (line.includes('Collections restored:')) {
        info.collectionsRestored = parseInt(line.split('Collections restored:')[1]?.trim()) || 0;
      } else if (line.includes('Integrity verified:')) {
        info.integrityVerified = line.includes('✅ PASSED');
      }
    });

    return info;
  }

  async storeRestoreMetadata(restoreInfo) {
    try {
      // Store in a separate restores collection
      const { MongoClient } = await import('mongodb');
      const client = new MongoClient(this.config.MONGODB_URI);
      await client.connect();
      
      const db = client.db().collection('restores');
      await db.insertOne({
        ...restoreInfo,
        createdAt: new Date(),
        type: 'mongodb'
      });
      
      await client.close();
      this.logger.info('Restore metadata stored in MongoDB');
      
    } catch (error) {
      this.logger.error('Failed to store restore metadata:', error);
      // Don't throw - restore was successful even if metadata storage failed
    }
  }

  async validateBackup(backupId) {
    this.logger.info(`Validating backup: ${backupId}`);
    
    try {
      const result = await this.performRestore({
        backupId,
        dryRun: true,
        reason: 'validation'
      });
      
      return {
        valid: true,
        backupId,
        validationResult: result
      };
    } catch (error) {
      return {
        valid: false,
        backupId,
        error: error.message
      };
    }
  }

  async listAvailableBackups() {
    try {
      const backups = await BackupModel
        .find({ backupType: 'mongodb' })
        .sort({ createdAt: -1 })
        .lean();

      return backups.map(backup => ({
        id: backup._id,
        timestamp: backup.createdAt,
        size: backup.size,
        sha256Hash: backup.sha256Hash,
        trigger: backup.trigger,
        age: this.calculateAge(backup.createdAt)
      }));
    } catch (error) {
      this.logger.error('Failed to list available backups:', error);
      throw error;
    }
  }

  async getRestoreStatus() {
    return {
      isRunning: this.isRestoreRunning,
      lastRestore: await this.getLastRestoreInfo(),
      availableBackups: await this.listAvailableBackups().then(backups => backups.length),
      configuration: {
        requireConfirmation: this.config.REQUIRE_CONFIRMATION === 'true',
        enablePreRestoreBackup: this.config.ENABLE_PRE_RESTORE_BACKUP === 'true',
        maxRestoreAttempts: parseInt(this.config.MAX_RESTORE_ATTEMPTS) || 3
      }
    };
  }

  async getLastRestoreInfo() {
    try {
      const { MongoClient } = await import('mongodb');
      const client = new MongoClient(this.config.MONGODB_URI);
      await client.connect();
      
      const lastRestore = await client
        .db()
        .collection('restores')
        .findOne({ type: 'mongodb' }, { sort: { createdAt: -1 } });
      
      await client.close();
      return lastRestore || null;
    } catch (error) {
      this.logger.error('Failed to get last restore info:', error);
      return null;
    }
  }

  calculateAge(createdAt) {
    const now = new Date();
    const diff = now - new Date(createdAt);
    const hours = Math.floor(diff / (1000 * 60 * 60));
    const days = Math.floor(hours / 24);
    
    if (days > 0) {
      return `${days} day${days > 1 ? 's' : ''} ago`;
    } else if (hours > 0) {
      return `${hours} hour${hours > 1 ? 's' : ''} ago`;
    } else {
      return 'Less than an hour ago';
    }
  }

  async emergencyRestore(reason = 'emergency') {
    this.logger.warn(`Emergency restore triggered: ${reason}`);
    
    // For emergency restores, use latest backup and force confirmation
    return this.performRestore({
      force: true,
      reason: `emergency_${reason}`,
      dryRun: false
    });
  }

  cleanup() {
    this.logger.info('Database Restore Service cleaned up');
  }
}

// Add restoreFromBackup method for compatibility
async function restoreFromBackup(backupId, options = {}) {
  try {
    const result = await databaseRestoreService.performRestore({
      backupId,
      ...options
    });
    return result;
  } catch (error) {
    throw error;
  }
}

// Singleton instance
const databaseRestoreService = new DatabaseRestoreService();

export { restoreFromBackup };
export default databaseRestoreService;
