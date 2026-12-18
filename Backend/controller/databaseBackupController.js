// Database Backup Controller for ADAR System
// REST API endpoints for MongoDB backup management

import databaseBackupService from '../services/databaseBackupService.js';
import databaseRestoreService from '../services/databaseRestoreService.js';
import { createLogger } from '../services/logger.js';

class DatabaseBackupController {
  constructor() {
    this.logger = createLogger('database-backup-controller');
  }
  // Trigger manual backup
  async createBackup(req, res) {
    try {
      const { reason = 'manual' } = req.body;
      
      this.logger.info(`Manual backup triggered by user: ${req.user?.id}, reason: ${reason}`);
      
      const backup = await databaseBackupService.performBackup('manual', { reason });
      
      res.status(200).json({
        success: true,
        message: 'Backup initiated successfully',
        data: backup
      });
    } catch (error) {
      this.logger.error('Failed to create backup:', error);
      res.status(500).json({
        success: false,
        message: 'Backup failed',
        error: error.message
      });
    }
  }

  // List all available backups
  async listBackups(req, res) {
    try {
      const { limit = 50 } = req.query;
      
      const backups = await databaseBackupService.listBackups(parseInt(limit));
      
      res.status(200).json({
        success: true,
        data: backups,
        count: backups.length
      });
    } catch (error) {
      this.logger.error('Failed to list backups:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to list backups',
        error: error.message
      });
    }
  }

  // Get backup service status
  async getBackupStatus(req, res) {
    try {
      const status = await databaseBackupService.getBackupStatus();
      
      res.status(200).json({
        success: true,
        data: status
      });
    } catch (error) {
      this.logger.error('Failed to get backup status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get backup status',
        error: error.message
      });
    }
  }

  // Validate backup integrity
  async validateBackup(req, res) {
    try {
      const { backupId } = req.params;
      
      if (!backupId) {
        return res.status(400).json({
          success: false,
          message: 'Backup ID is required'
        });
      }

      const validation = await databaseRestoreService.validateBackup(backupId);
      
      res.status(200).json({
        success: true,
        data: validation
      });
    } catch (error) {
      this.logger.error('Failed to validate backup:', error);
      res.status(500).json({
        success: false,
        message: 'Backup validation failed',
        error: error.message
      });
    }
  }

  // Restore from backup
  async restoreFromBackup(req, res) {
    try {
      const { 
        backupId, 
        timestamp, 
        targetDatabase, 
        dryRun = false, 
        force = false,
        reason = 'manual'
      } = req.body;

      // Validate request parameters
      if (!backupId && !timestamp) {
        return res.status(400).json({
          success: false,
          message: 'Either backupId or timestamp must be provided'
        });
      }

      // For non-dry-run operations, require additional confirmation
      if (!dryRun && !force) {
        return res.status(400).json({
          success: false,
          message: 'Restore operations require force=true or dryRun=true for safety'
        });
      }

      this.logger.warn(`Database restore requested by user: ${req.user?.id}, backupId: ${backupId}, dryRun: ${dryRun}`);

      const restore = await databaseRestoreService.performRestore({
        backupId,
        timestamp,
        targetDatabase,
        dryRun,
        force,
        reason
      });
      
      res.status(200).json({
        success: true,
        message: dryRun ? 'Backup validation completed' : 'Database restore completed',
        data: restore
      });
    } catch (error) {
      this.logger.error('Failed to restore from backup:', error);
      res.status(500).json({
        success: false,
        message: 'Restore operation failed',
        error: error.message
      });
    }
  }

  // Get restore service status
  async getRestoreStatus(req, res) {
    try {
      const status = await databaseRestoreService.getRestoreStatus();
      
      res.status(200).json({
        success: true,
        data: status
      });
    } catch (error) {
      this.logger.error('Failed to get restore status:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to get restore status',
        error: error.message
      });
    }
  }

  // List available backups for restore
  async listAvailableBackups(req, res) {
    try {
      const backups = await databaseRestoreService.listAvailableBackups();
      
      res.status(200).json({
        success: true,
        data: backups,
        count: backups.length
      });
    } catch (error) {
      this.logger.error('Failed to list available backups:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to list available backups',
        error: error.message
      });
    }
  }

  // Emergency backup trigger
  async emergencyBackup(req, res) {
    try {
      const { reason = 'emergency' } = req.body;
      
      this.logger.warn(`Emergency backup triggered by user: ${req.user?.id}, reason: ${reason}`);
      
      const backup = await databaseBackupService.triggerEmergencyBackup(reason);
      
      res.status(200).json({
        success: true,
        message: 'Emergency backup initiated',
        data: backup
      });
    } catch (error) {
      this.logger.error('Failed to trigger emergency backup:', error);
      res.status(500).json({
        success: false,
        message: 'Emergency backup failed',
        error: error.message
      });
    }
  }

  // Emergency restore trigger
  async emergencyRestore(req, res) {
    try {
      const { reason = 'emergency' } = req.body;
      
      this.logger.warn(`Emergency restore triggered by user: ${req.user?.id}, reason: ${reason}`);
      
      const restore = await databaseRestoreService.emergencyRestore(reason);
      
      res.status(200).json({
        success: true,
        message: 'Emergency restore completed',
        data: restore
      });
    } catch (error) {
      this.logger.error('Failed to trigger emergency restore:', error);
      res.status(500).json({
        success: false,
        message: 'Emergency restore failed',
        error: error.message
      });
    }
  }

  // Get backup/restore logs
  async getOperationLogs(req, res) {
    try {
      const { 
        operation = 'all', // 'backup', 'restore', or 'all'
        limit = 100,
        offset = 0
      } = req.query;

      // This would typically query a logs collection
      // For now, return a simplified response
      const logs = {
        backup: await databaseBackupService.listBackups(parseInt(limit)),
        restore: await databaseRestoreService.getRestoreStatus()
      };

      res.status(200).json({
        success: true,
        data: operation === 'all' ? logs : logs[operation],
        message: 'Operation logs retrieved successfully'
      });
    } catch (error) {
      this.logger.error('Failed to get operation logs:', error);
      res.status(500).json({
        success: false,
        message: 'Failed to retrieve operation logs',
        error: error.message
      });
    }
  }

  // Test backup configuration
  async testConfiguration(req, res) {
    try {
      // Test configuration by attempting to load it
      const backupStatus = await databaseBackupService.getBackupStatus();
      const restoreStatus = await databaseRestoreService.getRestoreStatus();
      
      res.status(200).json({
        success: true,
        message: 'Configuration test completed',
        data: {
          backup: backupStatus.configuration,
          restore: restoreStatus.configuration,
          status: 'valid'
        }
      });
    } catch (error) {
      this.logger.error('Configuration test failed:', error);
      res.status(500).json({
        success: false,
        message: 'Configuration test failed',
        error: error.message
      });
    }
  }
}

export default new DatabaseBackupController();
