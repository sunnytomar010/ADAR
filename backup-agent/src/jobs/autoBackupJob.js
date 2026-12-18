const cron = require('node-cron');
const BackupService = require('../services/backupService');
const { config } = require('../config/config');
const { logger, logBackup, logError } = require('../utils/logger');
const fs = require('fs-extra');
const path = require('path');

class AutoBackupJob {
  constructor() {
    this.task = null;
    this.isRunning = false;
    this.projects = new Map(); // Store project configurations
  }

  /**
   * Initialize the auto backup job
   */
  initialize() {
    if (!config.autoBackup.enabled) {
      logger.info('Auto backup is disabled');
      return;
    }

    try {
      // Parse cron schedule
      const schedule = config.autoBackup.schedule;
      
      // Validate cron expression
      if (!cron.validate(schedule)) {
        throw new Error(`Invalid cron schedule: ${schedule}`);
      }

      // Schedule the task
      this.task = cron.schedule(schedule, async () => {
        await this.executeAutoBackup();
      }, {
        scheduled: false, // Don't start immediately
        timezone: 'UTC'
      });

      // Start the scheduled task
      this.task.start();

      logger.info('Auto backup job initialized', {
        schedule,
        timezone: 'UTC',
        retentionDays: config.autoBackup.retentionDays
      });

    } catch (error) {
      logError(error, { context: 'AutoBackupJob.initialize' });
      throw error;
    }
  }

  /**
   * Add a project to auto backup list
   * @param {Object} projectConfig - Project configuration
   */
  addProject(projectConfig) {
    const {
      projectId,
      userId,
      projectPath,
      options = {}
    } = projectConfig;

    this.projects.set(projectId, {
      projectId,
      userId,
      projectPath,
      options,
      lastBackup: null,
      addedAt: new Date().toISOString()
    });

    logger.info('Project added to auto backup', {
      projectId,
      projectPath,
      totalProjects: this.projects.size
    });
  }

  /**
   * Remove a project from auto backup list
   * @param {string} projectId - Project ID
   */
  removeProject(projectId) {
    const removed = this.projects.delete(projectId);
    
    if (removed) {
      logger.info('Project removed from auto backup', {
        projectId,
        totalProjects: this.projects.size
      });
    }

    return removed;
  }

  /**
   * Get list of projects in auto backup
   * @returns {Array} - Array of project configurations
   */
  getProjects() {
    return Array.from(this.projects.values());
  }

  /**
   * Execute auto backup for all configured projects
   */
  async executeAutoBackup() {
    if (this.isRunning) {
      logger.warn('Auto backup already running, skipping this execution');
      return;
    }

    this.isRunning = true;
    const startTime = Date.now();

    try {
      logger.info('Starting auto backup execution', {
        totalProjects: this.projects.size
      });

      const results = [];

      for (const [projectId, projectConfig] of this.projects) {
        try {
          const result = await this.backupProject(projectConfig);
          results.push({
            projectId,
            success: true,
            ...result
          });

          // Update last backup time
          projectConfig.lastBackup = new Date().toISOString();

        } catch (error) {
          logError(error, { 
            context: 'AutoBackupJob.executeAutoBackup',
            projectId 
          });

          results.push({
            projectId,
            success: false,
            error: error.message
          });
        }

        // Add delay between backups to prevent system overload
        await new Promise(resolve => setTimeout(resolve, 1000));
      }

      const duration = Date.now() - startTime;
      const successCount = results.filter(r => r.success).length;
      const failureCount = results.length - successCount;

      logBackup('auto_backup_completed', null, null, {
        totalProjects: results.length,
        successCount,
        failureCount,
        duration
      });

      // Cleanup old backups
      await this.cleanupOldBackups();

    } catch (error) {
      logError(error, { context: 'AutoBackupJob.executeAutoBackup' });
    } finally {
      this.isRunning = false;
    }
  }

  /**
   * Backup a single project
   * @param {Object} projectConfig - Project configuration
   * @returns {Promise<Object>} - Backup result
   */
  async backupProject(projectConfig) {
    const { projectId, userId, projectPath, options } = projectConfig;

    // Validate project path exists
    const exists = await fs.pathExists(projectPath);
    if (!exists) {
      throw new Error(`Project path does not exist: ${projectPath}`);
    }

    // Check if project has changed since last backup
    if (options.skipUnchanged && projectConfig.lastBackup) {
      const hasChanges = await this.checkForChanges(projectConfig);
      if (!hasChanges) {
        return {
          skipped: true,
          reason: 'No changes detected since last backup'
        };
      }
    }

    // Perform backup
    const result = await BackupService.performBackup({
      projectPath,
      projectId,
      userId,
      options: {
        ...options,
        autoBackup: true // Mark as auto backup
      }
    });

    return {
      backupId: result.backupId,
      totalFiles: result.stats.totalFiles,
      sizeMB: result.stats.totalSizeMB,
      compressionRatio: result.stats.compressionRatio
    };
  }

  /**
   * Check if project has changes since last backup
   * @param {Object} projectConfig - Project configuration
   * @returns {Promise<boolean>} - True if changes detected
   */
  async checkForChanges(projectConfig) {
    try {
      const FileScanner = require('../utils/fileScanner');
      const HashService = require('../utils/hashService');
      const ManifestService = require('../services/manifestService');

      // Get current project files
      const currentFiles = await FileScanner.scanDirectory(projectConfig.projectPath, {
        excludePatterns: projectConfig.options.excludePatterns || config.backup.excludePatterns
      });

      // Get hashes for current files
      const currentHashes = await HashService.generateMultipleHashes(
        currentFiles.map(f => f.path)
      );

      // Calculate current directory hash
      const currentDirHash = HashService.calculateDirectoryHash(currentHashes);

      // Get last backup manifest
      const manifests = await ManifestService.listManifests(projectConfig.projectId);
      if (manifests.length === 0) {
        return true; // No previous backup
      }

      const lastManifest = await ManifestService.loadManifest(manifests[0].backupId);
      const lastDirHash = HashService.calculateDirectoryHash(lastManifest.files);

      return currentDirHash !== lastDirHash;

    } catch (error) {
      logError(error, { 
        context: 'AutoBackupJob.checkForChanges',
        projectId: projectConfig.projectId 
      });
      return true; // Assume changes if check fails
    }
  }

  /**
   * Clean up old backups for all projects
   */
  async cleanupOldBackups() {
    try {
      logger.info('Starting auto backup cleanup');

      let totalDeleted = 0;

      for (const [projectId] of this.projects) {
        try {
          const deletedCount = await BackupService.cleanupOldBackups(projectId);
          totalDeleted += deletedCount;
        } catch (error) {
          logError(error, { 
            context: 'AutoBackupJob.cleanupOldBackups',
            projectId 
          });
        }
      }

      if (totalDeleted > 0) {
        logBackup('auto_backup_cleanup_completed', null, null, {
          totalDeleted
        });
      }

    } catch (error) {
      logError(error, { context: 'AutoBackupJob.cleanupOldBackups' });
    }
  }

  /**
   * Stop the auto backup job
   */
  stop() {
    if (this.task) {
      this.task.stop();
      logger.info('Auto backup job stopped');
    }
  }

  /**
   * Start the auto backup job
   */
  start() {
    if (this.task) {
      this.task.start();
      logger.info('Auto backup job started');
    }
  }

  /**
   * Get job status
   * @returns {Object} - Job status
   */
  getStatus() {
    return {
      enabled: config.autoBackup.enabled,
      isRunning: this.isRunning,
      schedule: config.autoBackup.schedule,
      totalProjects: this.projects.size,
      retentionDays: config.autoBackup.retentionDays
    };
  }
}

// Create and initialize the singleton instance
const autoBackupJob = new AutoBackupJob();
autoBackupJob.initialize();

// Export the instance
module.exports = autoBackupJob;
