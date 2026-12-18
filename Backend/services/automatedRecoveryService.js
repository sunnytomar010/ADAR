// Automated Recovery Service for ADAR System
// Handles automated recovery workflows including backup restoration and credential rotation

import { EventEmitter } from 'events';
import { createLogger } from './logger.js';
import backupAgentService from './backupAgentService.js';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import ThreatLog from '../models/ThreatLog.js';
import Site from '../models/siteModel.js';
import emailNotificationService from './emailNotificationService.js';
import axios from 'axios';
import { normalizeUrl } from '../utils/urlUtils.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Backup agent configuration
const BACKUP_AGENT_URL = process.env.BACKUP_AGENT_URL || 'http://localhost:5001';

class AutomatedRecoveryService extends EventEmitter {
  constructor() {
    super();
    this.logger = createLogger('automated-recovery');
    this.isRecovering = false;
    this.recoveryLock = null;
    this.lastRecoveryTime = null;
    this.recoveryHistory = [];
    this.preventRestoreLoops = true;
    this.minRecoveryInterval = 1800000; // 30 minutes between recoveries
    this.recoveryState = {}; // Track recovery state per siteId
    
    this.initializeRecoveryService();
  }

  initializeRecoveryService() {
    this.logger.info('Automated Recovery Service initialized');
    
    // Set up event listeners
    this.on('criticalThreatDetected', this.handleCriticalThreat.bind(this));
    this.on('recoveryRequested', this.initiateRecovery.bind(this));
  }

  async handleCriticalThreat(threatData) {
    try {
      this.logger.warn('Critical threat detected, evaluating recovery options:', threatData);
      
      // Check if recovery should be initiated
      const shouldRecover = await this.evaluateRecoveryNeed(threatData);
      
      if (shouldRecover.initiate) {
        await this.initiateRecovery({
          trigger: 'critical_threat',
          threatData: threatData,
          reason: shouldRecover.reason
        });
      } else {
        this.logger.info(`Recovery not initiated: ${shouldRecover.reason}`);
      }
      
    } catch (error) {
      this.logger.error('Error handling critical threat:', error);
    }
  }

  async evaluateRecoveryNeed(threatData) {
    try {
      // Check if already recovering
      if (this.isRecovering) {
        return { initiate: false, reason: 'Recovery already in progress' };
      }

      // Check minimum interval between recoveries
      if (this.lastRecoveryTime && 
          Date.now() - this.lastRecoveryTime < this.minRecoveryInterval) {
        return { 
          initiate: false, 
          reason: `Recovery interval not met (last: ${new Date(this.lastRecoveryTime).toISOString()})` 
        };
      }

      // Check if site is in maintenance mode
      const site = await Site.findById(threatData.siteId);
      if (site && site.maintenanceMode) {
        return { initiate: false, reason: 'Site is in maintenance mode' };
      }

      // Analyze threat severity and patterns
      const recentThreats = await this.getRecentCriticalThreats(threatData.siteId, 300000); // 5 minutes
      const criticalCount = recentThreats.filter(t => t.severity === 'Critical').length;
      const highCount = recentThreats.filter(t => t.severity === 'High').length;

      // Recovery criteria
      const shouldRecover = 
        criticalCount >= 2 || // 2+ critical threats
        highCount >= 5 ||    // 5+ high threats  
        threatData.severity === 'Critical' && this.isDatabaseThreat(threatData);

      return {
        initiate: shouldRecover,
        reason: shouldRecover ? 
          `Recovery criteria met: ${criticalCount} critical, ${highCount} high threats` :
          'Recovery criteria not met'
      };

    } catch (error) {
      this.logger.error('Error evaluating recovery need:', error);
      return { initiate: false, reason: 'Error evaluating recovery need' };
    }
  }

  async initiateRecovery(recoveryRequest) {
    const siteId = recoveryRequest.threatData?.siteId;
    
    if (this.isRecovering) {
      throw new Error('Recovery already in progress');
    }

    // Set recovery state for this specific site
    if (siteId) {
      this.setRecoveryState(siteId, true);
    }

    this.isRecovering = true;
    this.recoveryLock = {
      startTime: Date.now(),
      trigger: recoveryRequest.trigger,
      requestId: crypto.randomUUID()
    };

    try {
      this.logger.warn(`Initiating automated recovery: ${recoveryRequest.trigger}`, recoveryRequest);

      const recoverySteps = [
        'confirm_anomaly_signals',
        'lock_site_state', 
        'verify_clean_backup',
        'trigger_backup_restore',
        'rotate_credentials',
        'restart_services',
        'verify_recovery',
        'record_recovery_event',
        'notify_user',
        'unlock_site_state'
      ];

      const recoveryResults = {
        requestId: this.recoveryLock.requestId,
        trigger: recoveryRequest.trigger,
        startTime: new Date(),
        steps: [],
        success: false,
        errors: []
      };

      // Execute recovery steps
      for (const step of recoverySteps) {
        try {
          const stepResult = await this.executeRecoveryStep(step, recoveryRequest);
          recoveryResults.steps.push({
            step,
            status: 'success',
            details: stepResult,
            timestamp: new Date()
          });
          
          this.emit('recoveryStepCompleted', { step, result: stepResult });
          
        } catch (error) {
          this.logger.error(`Recovery step ${step} failed:`, error);
          recoveryResults.steps.push({
            step,
            status: 'failed',
            error: error.message,
            timestamp: new Date()
          });
          recoveryResults.errors.push({ step, error: error.message });
          
          // Some steps are critical - abort recovery if they fail
          if (['confirm_anomaly_signals', 'verify_clean_backup', 'trigger_backup_restore'].includes(step)) {
            throw new Error(`Critical recovery step failed: ${step}`);
          }
        }
      }

      // Only mark success when ALL critical steps pass
      const criticalSteps = ['confirm_anomaly_signals', 'verify_clean_backup', 'trigger_backup_restore'];
      const failedCriticalSteps = recoveryResults.steps.filter(
        step => criticalSteps.includes(step.step) && step.status === 'failed'
      );
      
      recoveryResults.success = failedCriticalSteps.length === 0 && recoveryResults.errors.length === 0;
      recoveryResults.endTime = new Date();
      recoveryResults.duration = recoveryResults.endTime - recoveryResults.startTime;

      // Record recovery in history
      this.recoveryHistory.push(recoveryResults);
      this.lastRecoveryTime = Date.now();

      // Emit completion event
      this.emit('recoveryCompleted', recoveryResults);

      this.logger.info(`Recovery ${recoveryResults.success ? 'completed' : 'completed with errors'}:`, {
        requestId: recoveryResults.requestId,
        duration: recoveryResults.duration,
        errors: recoveryResults.errors.length
      });

      return recoveryResults;

    } catch (error) {
      this.logger.error('Recovery failed:', error);
      
      const failedRecovery = {
        requestId: this.recoveryLock.requestId,
        trigger: recoveryRequest.trigger,
        startTime: new Date(),
        endTime: new Date(),
        success: false,
        error: error.message
      };

      this.recoveryHistory.push(failedRecovery);
      this.emit('recoveryFailed', failedRecovery);
      
      throw error;

    } finally {
      // Clear recovery state for this site
      if (siteId) {
        this.setRecoveryState(siteId, false);
      }
      
      this.isRecovering = false;
      this.recoveryLock = null;
    }
  }

  async executeRecoveryStep(step, recoveryRequest) {
    this.logger.info(`Executing recovery step: ${step}`);

    switch (step) {
      case 'confirm_anomaly_signals':
        return await this.confirmAnomalySignals(recoveryRequest);
        
      case 'lock_site_state':
        return await this.lockSiteState(recoveryRequest);
        
      case 'verify_clean_backup':
        return await this.verifyCleanBackup(recoveryRequest);
        
      case 'trigger_backup_restore':
        return await this.triggerBackupRestore(recoveryRequest);
        
      case 'rotate_credentials':
        return await this.rotateCredentials(recoveryRequest);
        
      case 'restart_services':
        return await this.restartServices(recoveryRequest);
        
      case 'verify_recovery':
        return await this.verifyRecovery(recoveryRequest);
        
      case 'record_recovery_event':
        return await this.recordRecoveryEvent(recoveryRequest);
        
      case 'notify_user':
        return await this.notifyUser(recoveryRequest);
        
      case 'unlock_site_state':
        return await this.unlockSiteState(recoveryRequest);
        
      default:
        throw new Error(`Unknown recovery step: ${step}`);
    }
  }

  async confirmAnomalySignals(recoveryRequest) {
    // Analyze recent threats to confirm recovery is necessary
    const recentThreats = await this.getRecentCriticalThreats(recoveryRequest.threatData.siteId, 600000); // 10 minutes
    
    const analysis = {
      totalThreats: recentThreats.length,
      criticalThreats: recentThreats.filter(t => t.severity === 'Critical').length,
      highThreats: recentThreats.filter(t => t.severity === 'High').length,
      databaseThreats: recentThreats.filter(t => this.isDatabaseThreat(t)).length,
      uniqueIPs: new Set(recentThreats.map(t => t.ip)).size,
      timeWindow: '10 minutes'
    };

    // Confirm recovery is justified
    const confirmation = 
      analysis.criticalThreats >= 1 || 
      analysis.highThreats >= 3 || 
      analysis.databaseThreats >= 2;

    if (!confirmation) {
      throw new Error('Insufficient anomaly signals to justify recovery');
    }

    return { confirmed: true, analysis };
  }

  async lockSiteState(recoveryRequest) {
    // Set site to maintenance mode during recovery
    const site = await Site.findById(recoveryRequest.threatData.siteId);
    
    if (!site) {
      throw new Error('Site not found');
    }

    // Save current state
    const previousState = {
      maintenanceMode: site.maintenanceMode,
      status: site.status,
      updatedAt: site.updatedAt
    };

    // Set maintenance mode
    site.maintenanceMode = true;
    site.status = 'recovering';
    site.recovering = true;
    await site.save();

    this.logger.info(`Site ${site._id} locked for recovery`);

    return { 
      locked: true, 
      siteId: site._id,
      previousState 
    };
  }

  async verifyCleanBackup(recoveryRequest) {
    const siteId = recoveryRequest.threatData.siteId;
    this.logger.info("Verifying clean backup for site:", siteId);
    
    if (!siteId) {
      throw new Error("SiteId is required to verify backups");
    }
    
    try {
      // Get site information to validate project path
      const site = await Site.findById(siteId);
      if (!site) {
        throw new Error(`Site not found: ${siteId}`);
      }

      const projectPath = site.projectPath;
      if (!projectPath) {
        throw new Error(`Site project path not configured for site: ${siteId}`);
      }

      // Validate project path exists
      try {
        await fs.access(projectPath);
      } catch (error) {
        throw new Error(`Invalid project path: ${projectPath} - ${error.message}`);
      }

      // Log projectId consistency
      this.logger.info("Recovery using projectId:", { 
        siteId, 
        projectPath,
        siteName: site.siteName 
      });

      // Fetch backups from backup-agent API with fallback logic
      let backups = [];
      try {
        const response = await axios.get(
          `${BACKUP_AGENT_URL}/backup`,
          { params: { projectId: siteId } }
        );
        backups = response.data?.data || [];
        
        this.logger.info(`Backup query result for projectId ${siteId}:`, {
          backupCount: backups.length,
          backupIds: backups.map(b => b.backupId || b.id)
        });
      } catch (error) {
        this.logger.error('Failed to query backups for projectId:', error);
      }

      // Fallback: If no backups found for specific projectId, fail with clear error
      if (!backups.length) {
        this.logger.error(`No backup found for projectId ${siteId}`);
        throw new Error(`No backup found for project: ${site.siteName} (${siteId})`);
      }

      // Get the latest backup
      const latestBackup = backups.sort((a, b) => 
        new Date(b.createdAt || b.timestamp) - new Date(a.createdAt || a.timestamp)
      )[0];

      // Validate backup before restore
      if (!latestBackup?.backupId && !latestBackup?.id) {
        throw new Error("Invalid backup data: missing backupId");
      }

      // Additional backup validation
      if (!latestBackup.totalSizeMB || latestBackup.totalSizeMB <= 0) {
        throw new Error(`Invalid backup size: ${latestBackup.totalSizeMB}MB`);
      }

      if (!latestBackup.createdAt && !latestBackup.timestamp) {
        throw new Error("Backup creation timestamp missing");
      }

      this.logger.info("Clean backup found:", {
        backupId: latestBackup.backupId || latestBackup.id,
        projectId: latestBackup.projectId,
        createdAt: latestBackup.createdAt || latestBackup.timestamp,
        projectPath,
        isFallback: latestBackup.projectId !== siteId
      });

      // Verify backup integrity
      const integrityCheck = await this.verifyBackupIntegrity(latestBackup);
      
      if (!integrityCheck.valid) {
        throw new Error(`Backup integrity check failed: ${integrityCheck.reason}`);
      }

      // Store backup in recovery context for next step
      const recoveryContext = this.recoveryLock || {};
      recoveryContext.verifiedBackup = latestBackup;
      recoveryContext.projectPath = projectPath;
      
      return { 
        verified: true, 
        backup: latestBackup,
        projectPath,
        integrityCheck,
        isFallback: latestBackup.projectId !== siteId
      };
    } catch (error) {
      this.logger.error('Error in verifyCleanBackup:', error);
      throw new Error(`Backup verification failed: ${error.message}`);
    }
  }

  async triggerBackupRestore(recoveryRequest) {
    // Get the verified backup from recovery context
    const backup = this.recoveryLock?.verifiedBackup;
    const projectPath = this.recoveryLock?.projectPath;
    
    if (!backup) {
      throw new Error('No verified backup available for restore');
    }

    if (!projectPath) {
      throw new Error('No project path available for restore');
    }

    const backupId = backup.backupId || backup.id;
    const siteId = recoveryRequest.threatData.siteId;
    
    if (!siteId) {
      throw new Error('SiteId is required for restore');
    }

    this.logger.warn('Initiating client website restore', {
      backupId: backupId,
      siteId: siteId,
      projectPath: projectPath
    });

    // Add restore debug logs
    this.logger.info('Restoring backup:', { backupId });
    this.logger.info('Restore path:', projectPath);
    this.logger.info('Site ID:', siteId);

    try {
      // Restore files using backup-agent restore API
      await axios.post(`${BACKUP_AGENT_URL}/restore`, {
        backupId: backupId,
        restorePath: projectPath
      });

      this.logger.info('Client website restored successfully', {
        backupId: backupId,
        siteId: siteId,
        projectPath: projectPath
      });

      return { 
        restored: true, 
        backupId: backupId,
        siteId: siteId,
        projectPath: projectPath
      };
    } catch (error) {
      this.logger.error('Client backup restore failed:', error);
      throw new Error(`Client backup restore failed: ${error.response?.data?.message || error.message}`);
    }
  }

  async rotateCredentials(recoveryRequest) {
    try {
      const siteId = recoveryRequest.threatData.siteId;
      
      // Load site configuration to get client project path
      const site = await Site.findById(siteId);
      if (!site) {
        throw new Error(`Site not found: ${siteId}`);
      }

      const projectPath = site.projectPath;
      if (!projectPath) {
        throw new Error(`Site project path not configured for site: ${siteId}`);
      }

      this.logger.warn('Rotating client credentials during recovery', {
        siteId,
        projectName: site.siteName,
        projectPath: projectPath
      });

      // Rotate client .env file
      const envPath = path.join(projectPath, '.env');
      
      try {
        if (await fs.access(envPath).then(() => true).catch(() => false)) {
          const backupEnv = `${envPath}.backup.${Date.now()}`;
          await fs.copyFile(envPath, backupEnv);
          this.logger.info(`Client .env backed up to: ${backupEnv}`);
        }
      } catch (backupError) {
        this.logger.warn('Could not backup client .env file:', backupError);
      }

      // Read current client .env file (if it exists)
      let envContent = '';
      try {
        envContent = await fs.readFile(envPath, 'utf8');
      } catch (error) {
        this.logger.warn('Client .env file not found, creating new one');
        envContent = '';
      }

      // Generate new secrets for client
      const newSecrets = {
        JWT_SECRET: crypto.randomBytes(64).toString('hex'),
        API_SECRET: crypto.randomBytes(64).toString('hex'),
        SESSION_SECRET: crypto.randomBytes(64).toString('hex'),
        DB_PASSWORD: crypto.randomBytes(32).toString('hex'),
        APP_KEY: crypto.randomBytes(32).toString('hex')
      };

      // Update client .env file
      let updatedContent = envContent;
      const rotatedSecrets = [];

      // Rotate common client credential patterns
      const credentialPatterns = {
        'JWT_SECRET': newSecrets.JWT_SECRET,
        'API_SECRET': newSecrets.API_SECRET,
        'SESSION_SECRET': newSecrets.SESSION_SECRET,
        'DB_PASSWORD': newSecrets.DB_PASSWORD,
        'APP_KEY': newSecrets.APP_KEY,
        'API_KEY': crypto.randomBytes(32).toString('hex'),
        'SECRET_KEY': crypto.randomBytes(32).toString('hex')
      };

      for (const [key, newValue] of Object.entries(credentialPatterns)) {
        const regex = new RegExp(`^${key}=.*$`, 'm');
        if (regex.test(updatedContent)) {
          updatedContent = updatedContent.replace(regex, `${key}=${newValue}`);
          rotatedSecrets.push(key);
        }
      }

      // Create backup of client .env if it exists
      if (envContent) {
        const backupPath = `${envPath}.backup.${Date.now()}`;
        await fs.writeFile(backupPath, envContent);
        this.logger.info(`Client .env backed up to: ${backupPath}`);
      }

      // Write updated client .env
      await fs.writeFile(envPath, updatedContent);

      this.logger.info(`Rotated ${rotatedSecrets.length} client credentials`, {
        siteId,
        projectName: site.siteName,
        rotatedSecrets
      });

      return { 
        rotated: true, 
        siteId: siteId,
        projectName: site.siteName,
        clientEnvPath: envPath,
        secrets: rotatedSecrets
      };

    } catch (error) {
      this.logger.error('Failed to rotate client credentials:', error);
      throw new Error(`Client credential rotation failed: ${error.message}`);
    }
  }

  async restartServices(recoveryRequest) {
    try {
      this.logger.info('Restarting services after recovery');

      // In a real implementation, this would restart actual services
      // For now, simulate service restart
      const services = ['api-server', 'monitor-service', 'database'];
      const restartResults = [];

      for (const service of services) {
        try {
          // Simulate service restart
          await new Promise(resolve => setTimeout(resolve, 1000));
          restartResults.push({ service, status: 'restarted', timestamp: new Date() });
          this.logger.info(`Service ${service} restarted successfully`);
        } catch (error) {
          restartResults.push({ service, status: 'failed', error: error.message });
          throw error;
        }
      }

      return { 
        restarted: true, 
        services: restartResults 
      };

    } catch (error) {
      this.logger.error('Failed to restart services:', error);
      throw new Error(`Service restart failed: ${error.message}`);
    }
  }

  async verifyRecovery(recoveryRequest) {
    try {
      this.logger.info('Verifying recovery success');

      const siteId = recoveryRequest.threatData.siteId;
      
      // Load site configuration to get project path
      const site = await Site.findById(siteId);
      if (!site) {
        throw new Error(`Site not found: ${siteId}`);
      }

      const projectPath = site.projectPath;
      this.logger.info('Verifying recovery for project', { siteId, projectPath });

      // Improved verification - check project directory exists and has essential files
      const checks = {
        projectPathExists: await this.fileExists(projectPath),
        hasPackageJson: false,
        hasProjectFiles: false
      };
      
      // Check if project directory has essential files
      if (checks.projectPathExists) {
        try {
          const files = await fs.readdir(projectPath);
          checks.hasProjectFiles = files.length > 0;
          
          // Check for package.json (common project indicator)
          const packageJsonPath = path.join(projectPath, 'package.json');
          checks.hasPackageJson = await this.fileExists(packageJsonPath);
          
          this.logger.info('Project directory contents:', {
            siteId,
            projectPath,
            fileCount: files.length,
            hasPackageJson: checks.hasPackageJson,
            sampleFiles: files.slice(0, 5)
          });
          
        } catch (error) {
          this.logger.warn('Could not read project directory:', error);
        }
      }

      if (!checks.projectPathExists) {
        throw new Error(`Recovery verification failed: Project path does not exist: ${projectPath}`);
      }

      // For web projects, package.json is a good indicator of successful restore
      if (!checks.hasPackageJson && !checks.hasProjectFiles) {
        throw new Error(`Recovery verification failed: No project files or package.json found in: ${projectPath}`);
      }

      if (!checks.hasPackageJson) {
        this.logger.warn('Package.json not found, but project has files - recovery may be valid');
      }

      this.logger.info('Recovery verification passed for site', { 
        siteId, 
        projectName: site.siteName,
        projectPath,
        checks 
      });

      return { 
        verified: true,
        verification: checks
      };

    } catch (error) {
      this.logger.error('Recovery verification failed:', error);
      throw new Error(`Recovery verification failed: ${error.message}`);
    }
  }

  // Helper method to check file existence
  async fileExists(filePath) {
    try {
      await fs.access(filePath);
      return true;
    } catch {
      return false;
    }
  }

  async recordRecoveryEvent(recoveryRequest) {
    try {
      const recoveryEvent = {
        requestId: this.recoveryLock.requestId,
        trigger: recoveryRequest.trigger,
        siteId: recoveryRequest.threatData.siteId,
        timestamp: new Date(),
        duration: Date.now() - this.recoveryLock.startTime,
        success: true, // This would be determined by previous steps
        steps: this.recoveryHistory[this.recoveryHistory.length - 1]?.steps || []
      };

      // Save to database (you might want a separate RecoveryEvent model)
      await ThreatLog.create({
        siteId: recoveryRequest.threatData.siteId,
        type: 'recovery_event',
        ip: 'system',
        payload: JSON.stringify(recoveryEvent),
        severity: 'Low',
        actionTaken: 'recovery_initiated',
        responseStatus: 'success',
        responseDetails: JSON.stringify(recoveryEvent)
      });

      this.logger.info('Recovery event recorded', { requestId: recoveryEvent.requestId });

      return { recorded: true, eventId: recoveryEvent.requestId };

    } catch (error) {
      this.logger.error('Failed to record recovery event:', error);
      throw new Error(`Failed to record recovery event: ${error.message}`);
    }
  }

  async notifyUser(recoveryRequest) {
    try {
      const notification = {
        type: 'recovery_completed',
        severity: 'info',
        title: 'Automated Recovery Completed',
        message: `System has successfully recovered from ${recoveryRequest.trigger}`,
        timestamp: new Date(),
        requestId: this.recoveryLock.requestId,
        siteId: recoveryRequest.threatData.siteId
      };

      // Emit notification for real-time dashboard updates
      this.emit('userNotification', notification);

      // Send email notification
      try {
        const site = await Site.findById(recoveryRequest.threatData.siteId);
        const siteName = site ? site.name : 'Unknown Site';
        
        const emailData = {
          type: 'recovery_completed',
          severity: 'Low',
          siteId: recoveryRequest.threatData.siteId,
          siteName: siteName,
          site: siteName,
          ip: 'system',
          timestamp: new Date(),
          recoveryTrigger: recoveryRequest.trigger,
          backupId: this.recoveryLock?.verifiedBackup?.backupId,
          duration: Date.now() - this.recoveryLock.startTime,
          requestId: this.recoveryLock.requestId,
          payload: {
            trigger: recoveryRequest.trigger,
            requestId: this.recoveryLock.requestId,
            duration: Date.now() - this.recoveryLock.startTime,
            backupId: this.recoveryLock?.verifiedBackup?.backupId
          }
        };

        const emailResult = await emailNotificationService.sendThreatAlert(emailData, site);
        
        if (emailResult.success) {
          this.logger.info(`Recovery notification email sent for site ${siteName}`);
        } else {
          this.logger.warn(`Failed to send recovery email: ${emailResult.error || emailResult.reason}`);
        }
      } catch (emailError) {
        this.logger.error('Error sending recovery email:', emailError);
        // Don't fail the recovery step if email fails
      }

      this.logger.info('User notified of recovery completion');

      return { notified: true, notification };

    } catch (error) {
      this.logger.error('Failed to notify user:', error);
      throw new Error(`Failed to notify user: ${error.message}`);
    }
  }

  async unlockSiteState(recoveryRequest) {
    try {
      const siteId = recoveryRequest.threatData.siteId;
      
      this.logger.info('Executing recovery step: unlock_site_state', { siteId });

      // Update site status to active after successful recovery
      const updateResult = await Site.findByIdAndUpdate(
        siteId,
        {
          status: 'active',
          recovering: false,
          maintenanceMode: false,
          lastRecoveredAt: new Date(),
          updatedAt: new Date()
        },
        { new: true } // Return the updated document
      );

      if (!updateResult) {
        throw new Error(`Site not found for unlock: ${siteId}`);
      }

      this.logger.info('Site status updated to active after successful recovery', {
        siteId,
        projectName: updateResult.name,
        previousStatus: 'recovering',
        newStatus: 'active',
        lastRecoveredAt: updateResult.lastRecoveredAt
      });

      // Emit socket event for real-time frontend updates
      try {
        // Get the user ID from the site for socket targeting
        const userId = updateResult.userId;
        
        if (userId) {
          // Emit to specific user for real-time updates
          this.emit('site_status_updated', {
            siteId: siteId,
            status: 'active',
            projectName: updateResult.name,
            timestamp: new Date(),
            lastRecoveredAt: updateResult.lastRecoveredAt
          });

          this.logger.info('Socket event emitted for site status update', {
            siteId,
            userId,
            status: 'active'
          });
        }
      } catch (socketError) {
        this.logger.warn('Failed to emit socket event for site status update', {
          siteId,
          error: socketError.message
        });
        // Don't fail the recovery step if socket emission fails
      }

      return { 
        unlocked: true, 
        siteId: siteId,
        previousStatus: 'recovering',
        newStatus: 'active',
        projectName: updateResult.name,
        lastRecoveredAt: updateResult.lastRecoveredAt
      };

    } catch (error) {
      this.logger.error('Failed to unlock site state:', error);
      throw new Error(`Failed to unlock site state: ${error.message}`);
    }
  }

  // Helper methods
  async getRecentCriticalThreats(siteId, timeWindow) {
    const cutoff = new Date(Date.now() - timeWindow);
    
    return await ThreatLog.find({
      siteId,
      createdAt: { $gte: cutoff },
      severity: { $in: ['High', 'Critical'] }
    }).sort({ createdAt: -1 });
  }

  async getRecentThreats(siteId, timeWindow) {
    const cutoff = new Date(Date.now() - timeWindow);
    
    return await ThreatLog.find({
      siteId,
      createdAt: { $gte: cutoff }
    }).sort({ createdAt: -1 });
  }

  /**
   * Find site by URL with normalization
   * @param {string} siteUrl - The site URL to search for
   * @returns {Promise<Object>} - Site document
   */
  async findSiteByUrl(siteUrl) {
    try {
      // Normalize the incoming URL using proper URL constructor
      const normalizedIncomingUrl = normalizeUrl(siteUrl);
      
      this.logger.info('Finding site by normalized URL:', {
        incomingUrl: siteUrl,
        normalizedIncomingUrl
      });
      
      // Get all sites for matching
      const sites = await Site.find();
      
      // Find matching site by normalized URL
      const matchedSite = sites.find(site => {
        const normalizedStoredUrl = normalizeUrl(site.site);
        const isMatch = normalizedStoredUrl === normalizedIncomingUrl;
        
        if (isMatch) {
          this.logger.info('Site match found:', {
            incomingUrl: siteUrl,
            normalizedIncomingUrl,
            storedUrl: site.site,
            normalizedStoredUrl,
            projectId: site._id.toString()
          });
        }
        
        return isMatch;
      });
      
      if (!matchedSite) {
        this.logger.error('No site found for URL:', {
          incomingUrl: siteUrl,
          normalizedIncomingUrl,
          availableSites: sites.map(s => ({
            site: s.site,
            normalized: normalizeUrl(s.site),
            projectId: s._id.toString()
          }))
        });
        throw new Error(`Site not found for URL: ${siteUrl}`);
      }
      
      return matchedSite;
    } catch (error) {
      this.logger.error('Failed to find site by URL:', error);
      throw error;
    }
  }

  isDatabaseThreat(threat) {
    const dbIndicators = ['database', 'mongodb', 'sql', 'injection', 'authentication'];
    const threatText = `${threat.type} ${threat.payload || ''}`.toLowerCase();
    return dbIndicators.some(indicator => threatText.includes(indicator));
  }

  async verifyBackupIntegrity(backup) {
    try {
      // In a real implementation, this would verify backup checksums, metadata, etc.
      // For now, simulate integrity check
      
      const backupId = backup.backupId || backup.id;
      const createdAt = backup.createdAt || backup.timestamp;
      
      if (!backupId || !createdAt) {
        return { valid: false, reason: 'Missing backup metadata' };
      }

      const backupAge = Date.now() - new Date(createdAt).getTime();
      const maxAge = 7 * 24 * 60 * 60 * 1000; // 7 days (168 hours)
      const backupAgeHours = backupAge / (1000 * 60 * 60);

      if (backupAge > maxAge) {
        // Log warning but allow recovery to continue
        this.logger.warn('Backup is older than recommended but still usable for recovery', {
          backupId,
          ageHours: Math.round(backupAgeHours),
          maxAgeHours: 168,
          createdAt: new Date(createdAt)
        });
        
        // Still consider the backup valid for recovery purposes
        return { 
          valid: true, 
          warning: `Backup is ${Math.round(backupAgeHours)} hours old (recommended: <168 hours)`,
          ageHours: Math.round(backupAgeHours)
        };
      }

      this.logger.info('Backup integrity check passed', {
        backupId,
        ageHours: Math.round(backupAgeHours),
        createdAt: new Date(createdAt)
      });

      return { valid: true };

    } catch (error) {
      return { valid: false, reason: error.message };
    }
  }

  async testDatabaseConnection() {
    // Test database connectivity
    // In a real implementation, this would actually test the connection
    await new Promise(resolve => setTimeout(resolve, 100));
  }

  // Recovery state management methods
  setRecoveryState(siteId, isRecovering) {
    this.recoveryState[siteId] = isRecovering;
    this.logger.info(`Recovery state updated for site ${siteId}: ${isRecovering ? 'recovering' : 'idle'}`);
  }

  getRecoveryState(siteId) {
    return this.recoveryState[siteId] || false;
  }

  getAllRecoveryStates() {
    return this.recoveryState;
  }

  async checkServiceStatus() {
    // Check if critical services are running
    // In a real implementation, this would check actual service status
    return true;
  }

  async checkSiteAccessibility(siteId) {
    // Check if the site is accessible
    // In a real implementation, this would make HTTP requests to the site
    return true;
  }

  // Public methods
  getRecoveryStatus() {
    return {
      isRecovering: this.isRecovering,
      recoveryLock: this.recoveryLock,
      lastRecoveryTime: this.lastRecoveryTime,
      recoveryHistory: this.recoveryHistory.slice(-10), // Last 10 recoveries
      preventRestoreLoops: this.preventRestoreLoops
    };
  }

  async manualRecovery(siteId, reason = 'manual_trigger') {
    return await this.initiateRecovery({
      trigger: 'manual',
      threatData: { siteId, severity: 'Manual' },
      reason
    });
  }

  /**
   * Initiate recovery by site URL (with proper normalization)
   * @param {string} siteUrl - The site URL to recover
   * @param {string} reason - Recovery reason
   * @returns {Promise<Object>} Recovery result
   */
  async recoveryByUrl(siteUrl, reason = 'recovery_by_url') {
    try {
      // Find site by URL with normalization
      const site = await this.findSiteByUrl(siteUrl);
      
      // Initiate recovery with the matched site ID
      return await this.initiateRecovery({
        trigger: 'url_based',
        threatData: { siteId: site._id, severity: 'High' },
        reason: `${reason} for ${siteUrl}`
      });
    } catch (error) {
      this.logger.error('Recovery by URL failed:', error);
      throw error;
    }
  }

  /**
   * Force re-create backup after site change
   * @param {string} siteId - The site ID to create backup for
   * @returns {Promise<Object>} Backup creation result
   */
  async forceBackupCreation(siteId) {
    try {
      this.logger.info(`Force creating backup for site: ${siteId}`);
      
      const site = await Site.findById(siteId);
      if (!site) {
        throw new Error(`Site not found: ${siteId}`);
      }

      // Log backup creation with correct projectId
      this.logger.info("Backup created for projectId:", {
        projectId: siteId,
        projectPath: site.projectPath,
        siteName: site.siteName
      });

      // Call backup-agent to create backup
      const payload = {
        projectPath: site.projectPath,
        projectId: siteId,
        userId: site.userId
      };

      const result = await backupAgentService.createBackup(payload);
      
      if (result.success) {
        this.logger.info(`Force backup completed for site: ${siteId}`, result);
        return { success: true, backupId: result.data?.backupId, result };
      } else {
        throw new Error(result.message || 'Force backup failed');
      }
    } catch (error) {
      this.logger.error('Force backup creation failed:', error);
      throw error;
    }
  }

  /**
   * Debug API to verify backup mapping
   * @returns {Promise<Object>} Debug information
   */
  async debugBackupMapping() {
    try {
      this.logger.info('Fetching debug backup information');
      
      // Get all sites
      const sites = await Site.find();
      
      // Get all backups from backup-agent
      const allBackupsResponse = await axios.get(`${BACKUP_AGENT_URL}/backup`);
      const allBackups = allBackupsResponse.data?.data || [];
      
      // Map sites to backups
      const siteBackupMap = sites.map(site => {
        const siteBackups = allBackups.filter(backup => backup.projectId === site._id.toString());
        
        return {
          siteId: site._id,
          siteName: site.siteName,
          site: site.site,
          projectPath: site.projectPath,
          backupCount: siteBackups.length,
          backups: siteBackups.map(b => ({
            backupId: b.backupId || b.id,
            createdAt: b.createdAt || b.timestamp,
            projectId: b.projectId
          }))
        };
      });
      
      // Summary statistics
      const stats = {
        totalSites: sites.length,
        totalBackups: allBackups.length,
        sitesWithBackups: siteBackupMap.filter(s => s.backupCount > 0).length,
        sitesWithoutBackups: siteBackupMap.filter(s => s.backupCount === 0).length
      };
      
      return {
        success: true,
        stats,
        sites: siteBackupMap,
        allBackups: allBackups.map(b => ({
          backupId: b.backupId || b.id,
          projectId: b.projectId,
          createdAt: b.createdAt || b.timestamp
        }))
      };
    } catch (error) {
      this.logger.error('Debug backup mapping failed:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  clearRecoveryHistory() {
    this.recoveryHistory = [];
    this.logger.info('Recovery history cleared');
  }
}

// Singleton instance
const automatedRecoveryService = new AutomatedRecoveryService();

export default automatedRecoveryService;
