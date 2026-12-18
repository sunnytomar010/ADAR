// Database Backup Service for ADAR System
// Integrates MongoDB backup scripts with the existing ADAR architecture

import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import { EventEmitter } from 'events';
import cron from 'node-cron';
import Backup from '../models/backupModel.js';
import { createLogger } from './logger.js';

class DatabaseBackupService extends EventEmitter {
  constructor() {
    super();
    this.isBackupRunning = false;
    this.backupSchedule = null;
    this.scriptDir = path.join(process.cwd(), '..', 'scripts');
    this.configPath = path.join(this.scriptDir, 'config', 'backup_config.env');
    this.logger = createLogger('database-backup');

    this.initializeService();
  }

  initializeService() {
    // Check if database backup is enabled
    if (process.env.DB_BACKUP_ENABLED === 'false') {
      this.logger.info('Database backup service disabled');
      return;
    }

    if (!fs.existsSync(this.configPath)) {
      this.logger.warn('Database backup configuration not found, using defaults');
      this.createDefaultConfig();
    }

    this.loadConfig();

    if (this.config.BACKUP_SCHEDULE) {
      this.startScheduledBackups();
    }

    this.logger.info('Database Backup Service initialized');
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

      this.logger.info('Database backup configuration loaded successfully');
    } catch (error) {
      this.logger.error('Failed to load backup configuration:', error);
      // Don't throw error, use defaults
      this.config = {
        MONGODB_URI: process.env.MONGO_URI,
        BACKUP_ENCRYPTION_KEY: 'default-key',
        S3_BUCKET: 'adar-backups'
      };
    }
  }

  startScheduledBackups() {
    try {
      let schedule = this.config?.BACKUP_SCHEDULE;

      // Validate cron expression safely
      if (
        !schedule ||
        typeof schedule !== 'string' ||
        schedule.trim().split(' ').length !== 5 ||
        !cron.validate(schedule.trim())
      ) {
        this.logger.warn(
          `Invalid BACKUP_SCHEDULE (${schedule}). Using default: 0 2 * * *`
        );
        schedule = '0 2 * * *';
      }

      this.backupSchedule = cron.schedule(
        schedule.trim(),
        async () => {
          try {
            this.logger.info('Starting scheduled database backup');
            await this.performBackup('scheduled');
          } catch (err) {
            this.logger.error('Scheduled backup failed:', err);
          }
        },
        {
          scheduled: true,
          timezone: 'UTC',
        }
      );

      this.logger.info(`Database backups scheduled successfully: ${schedule}`);
    } catch (error) {
      this.logger.error('Failed to start scheduled backups:', error);
    }
  }

  async performBackup(trigger = 'manual', options = {}) {
    if (this.isBackupRunning) {
      throw new Error('Backup is already in progress');
    }

    this.isBackupRunning = true;
    const startTime = Date.now();

    try {
      this.logger.info(`Starting database backup (trigger: ${trigger})`);
      this.emit('backupStarted', { trigger, startTime });

      const result = await this.executeBackupScript();

      const duration = Date.now() - startTime;

      const backupInfo = {
        ...result,
        trigger,
        startTime: new Date(startTime),
        duration,
        status: 'completed',
      };

      await this.storeBackupMetadata(backupInfo);

      this.logger.info(`Database backup completed in ${duration}ms`);
      this.emit('backupCompleted', backupInfo);

      return backupInfo;

    } catch (error) {
      const duration = Date.now() - startTime;

      const errorInfo = {
        trigger,
        startTime: new Date(startTime),
        duration,
        status: 'failed',
        error: error.message,
      };

      this.logger.error(`Database backup failed after ${duration}ms`, error);
      this.emit('backupFailed', errorInfo);

      throw error;

    } finally {
      this.isBackupRunning = false;
    }
  }

  executeBackupScript() {
    return new Promise((resolve, reject) => {
      const scriptPath = path.join(this.scriptDir, 'mongodb_backup.sh');

      if (!fs.existsSync(scriptPath)) {
        reject(new Error('Backup script not found'));
        return;
      }

      fs.chmodSync(scriptPath, '755');

      const backupProcess = spawn('bash', [scriptPath], {
        cwd: this.scriptDir,
        env: { ...process.env, ...this.config },
      });

      let stdout = '';
      let stderr = '';

      backupProcess.stdout.on('data', (data) => {
        stdout += data.toString();
      });

      backupProcess.stderr.on('data', (data) => {
        stderr += data.toString();
      });

      backupProcess.on('close', (code) => {
        if (code === 0) {
          resolve(this.parseBackupOutput(stdout));
        } else {
          reject(new Error(`Backup script failed (${code}): ${stderr}`));
        }
      });

      backupProcess.on('error', (error) => {
        reject(new Error(`Execution failed: ${error.message}`));
      });
    });
  }

  parseBackupOutput(output) {
    const lines = output.split('\n');
    const info = {
      timestamp: new Date().toISOString(),
      database: '',
      size: '',
      s3Location: '',
      sha256Hash: '',
    };

    lines.forEach(line => {
      if (line.includes('Database:'))
        info.database = line.split('Database:')[1]?.trim();
      if (line.includes('Size:'))
        info.size = line.split('Size:')[1]?.trim();
      if (line.includes('S3 Location:'))
        info.s3Location = line.split('S3 Location:')[1]?.trim();
      if (line.includes('SHA-256:'))
        info.sha256Hash = line.split('SHA-256:')[1]?.trim();
    });

    return info;
  }

  async storeBackupMetadata(backupInfo) {
    const backup = new BackupModel({
      site: 'mongodb_database',
      fileUrl: backupInfo.s3Location || '',
      publicId: `mongodb_${Date.now()}`,
      createdAt: new Date(backupInfo.startTime),
      backupType: 'mongodb',
      size: backupInfo.size,
      sha256Hash: backupInfo.sha256Hash,
      trigger: backupInfo.trigger,
      duration: backupInfo.duration,
      status: backupInfo.status,
    });

    await backup.save();
    this.logger.info('Backup metadata stored in MongoDB');

    return backup;
  }

  stopScheduledBackups() {
    if (this.backupSchedule) {
      this.backupSchedule.stop();
      this.backupSchedule = null;
      this.logger.info('Scheduled backups stopped');
    }
  }

  cleanup() {
    this.stopScheduledBackups();
    this.logger.info('Database Backup Service cleaned up');
  }
}

const databaseBackupService = new DatabaseBackupService();
export default databaseBackupService;
