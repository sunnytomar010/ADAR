const fs = require('fs-extra');
const path = require('path');
const axios = require('axios');
const FileScanner = require('../utils/fileScanner');
const HashService = require('../utils/hashService');
const ZipManager = require('../utils/zipManager');
const ManifestService = require('./manifestService');
const { logBackup, logError } = require('../utils/logger');
const { config } = require('../config/config');

class BackupService {
  /**
   * Perform backup operation
   * @param {Object} backupRequest - Backup request data
   * @returns {Promise<Object>} - Backup result
   */
  static async performBackup(backupRequest) {
    const {
      projectPath,
      projectId,
      userId,
      options = {}
    } = backupRequest;

    const backupId = HashService.generateBackupId();
    let backupInfo = null;
    let manifest = null;

    try {
      logBackup('started', projectId, backupId, { projectPath });

      // Step 1: Validate project directory
      const validation = await FileScanner.validateDirectory(projectPath);
      if (!validation.valid) {
        throw new Error(`Directory validation failed: ${validation.error}`);
      }

      // Step 2: Scan files
      const files = await FileScanner.scanDirectory(projectPath, {
        excludePatterns: options.excludePatterns || config.backup.excludePatterns
      });

      if (files.length === 0) {
        throw new Error('No files found to backup');
      }

      logBackup('files_scanned', projectId, backupId, { 
        fileCount: files.length,
        totalSize: validation.stats.totalSizeMB 
      });

      // Step 3: Generate file hashes
      const filesWithHashes = await HashService.generateMultipleHashes(
        files.map(f => f.path)
      );

      // Combine file info with hashes
      const enrichedFiles = files.map(file => {
        const hashInfo = filesWithHashes.find(h => h.path === file.path);
        return {
          ...file,
          hash: hashInfo ? hashInfo.hash : null
        };
      }).filter(file => file.hash !== null);

      logBackup('hashes_generated', projectId, backupId, { 
        hashedFiles: enrichedFiles.length 
      });

      // Step 4: Create backup directory structure
      const backupDir = path.join(config.directories.backup, projectId);
      await fs.ensureDir(backupDir);

      const backupFileName = `${backupId}.zip`;
      const backupPath = path.join(backupDir, backupFileName);

      // Step 5: Create ZIP archive
      backupInfo = await ZipManager.createZip(enrichedFiles, backupPath, {
        compressionLevel: options.compressionLevel || config.backup.compressionLevel,
        projectPath: projectPath, // Use directory-based backup for structure preservation
        preserveStructure: true
      });

      logBackup('zip_created', projectId, backupId, {
        backupPath,
        sizeMB: backupInfo.sizeMB,
        compressionRatio: backupInfo.compressionRatio
      });

      // Step 6: Generate manifest
      manifest = ManifestService.generateManifest({
        projectId,
        userId,
        backupId,
        files: enrichedFiles,
        backupPath,
        backupInfo,
        version: options.version || '1.0.0'
      });

      // Step 7: Save manifest locally
      await ManifestService.saveManifest(manifest);

      // Step 8: Send manifest to ADAR backend
      await this.sendManifestToBackend(manifest);

      // Step 9: Cleanup old backups if needed
      if (options.cleanup !== false) {
        await this.cleanupOldBackups(projectId);
      }

      const result = {
        success: true,
        backupId,
        projectId,
        userId,
        manifest,
        backupInfo,
        backupPath,
        stats: {
          totalFiles: enrichedFiles.length,
          totalSizeMB: backupInfo.sizeMB,
          compressionRatio: backupInfo.compressionRatio,
          duration: backupInfo.duration
        }
      };

      logBackup('completed', projectId, backupId, result.stats);
      return result;

    } catch (error) {
      logError(error, { 
        context: 'performBackup', 
        projectId, 
        backupId,
        projectPath 
      });

      // Cleanup partial backup if it exists
      if (backupInfo && backupInfo.path) {
        await fs.remove(backupInfo.path).catch(() => {});
      }

      // Cleanup manifest if it exists
      if (manifest && manifest.backupId) {
        await ManifestService.deleteManifest(manifest.backupId).catch(() => {});
      }

      throw new Error(`Backup failed: ${error.message}`);
    }
  }

  /**
   * Send manifest to ADAR backend
   * @param {Object} manifest - Manifest object
   * @param {number} retryCount - Current retry attempt
   * @returns {Promise<Object>} - Backend response
   */
  static async sendManifestToBackend(manifest, retryCount = 0) {
    const maxRetries = 3;
    const retryDelay = 1000 * Math.pow(2, retryCount); // Exponential backoff

    try {
      console.log("Sending manifest to backend:", {
        url: `${config.adarBackend.url}${config.adarBackend.endpoints.backup}`,
        apiKey: config.adarBackend.apiKey,
        manifestId: manifest.backupId
      });

      // Create a simplified manifest for the backend
      const backendManifest = {
        projectId: manifest.projectId,
        projectName: manifest.projectName || manifest.projectId,
        projectPath: manifest.backup?.path || manifest.projectPath,
        userId: manifest.userId || 'backup-agent-user', // Default userId if not provided
        timestamp: manifest.createdAt || new Date().toISOString(),
        backupConfig: {
          compression: true,
          encryption: true,
          incremental: false
        },
        backupId: manifest.backupId,
        filesCount: manifest.stats?.totalFiles || 0,
        totalSize: manifest.stats?.totalSize || 0,
        hash: manifest.backup?.hash || 'sha256',
        agentId: 'backup-agent-001'
      };

      console.log("Backend manifest payload:", backendManifest);

      const response = await axios.post(
        `${config.adarBackend.url}${config.adarBackend.endpoints.backup}`,
        backendManifest,
        {
          headers: {
            'Content-Type': 'application/json',
            'x-adar-api-key': config.adarBackend.apiKey
          },
          timeout: 30000 // 30 seconds timeout
        }
      );

      logBackup('manifest_sent', manifest.projectId, manifest.backupId, {
        backendUrl: config.adarBackend.url,
        status: response.status
      });

      return response.data;

    } catch (error) {
      console.error("Manifest send error:", error.message);
      console.error("Response data:", error.response?.data);
      logError(error, { 
        context: 'sendManifestToBackend', 
        backupId: manifest.backupId,
        retryCount,
        maxRetries
      });

      // Retry logic
      if (retryCount < maxRetries) {
        logBackup('manifest_retry', manifest.projectId, manifest.backupId, {
          retryCount: retryCount + 1,
          delay: retryDelay
        });

        await new Promise(resolve => setTimeout(resolve, retryDelay));
        return this.sendManifestToBackend(manifest, retryCount + 1);
      }

      // If all retries failed, store manifest locally for later sync
      await this.storeManifestForLaterSync(manifest);
      
      throw new Error(`Failed to send manifest to backend after ${maxRetries} attempts: ${error.message}`);
    }
  }

  /**
   * Store manifest for later sync when backend is available
   * @param {Object} manifest - Manifest object
   */
  static async storeManifestForLaterSync(manifest) {
    try {
      const pendingDir = path.join(config.directories.manifest, 'pending');
      await fs.ensureDir(pendingDir);

      const pendingPath = path.join(pendingDir, `${manifest.backupId}_pending.json`);
      await fs.writeJson(pendingPath, {
        manifest,
        retryCount: 0,
        lastAttempt: new Date().toISOString()
      }, { spaces: 2 });

      logBackup('manifest_stored_pending', manifest.projectId, manifest.backupId, {
        pendingPath
      });

    } catch (error) {
      logError(error, { 
        context: 'storeManifestForLaterSync', 
        backupId: manifest.backupId 
      });
    }
  }

  /**
   * Sync pending manifests to backend
   * @returns {Promise<number>} - Number of synced manifests
   */
  static async syncPendingManifests() {
    try {
      const pendingDir = path.join(config.directories.manifest, 'pending');
      const exists = await fs.pathExists(pendingDir);
      
      if (!exists) {
        return 0;
      }

      const files = await fs.readdir(pendingDir);
      const pendingFiles = files.filter(file => file.endsWith('_pending.json'));

      let syncedCount = 0;

      for (const file of pendingFiles) {
        try {
          const pendingPath = path.join(pendingDir, file);
          const pendingData = await fs.readJson(pendingPath);

          await this.sendManifestToBackend(pendingData.manifest, pendingData.retryCount);
          
          // Remove pending file after successful sync
          await fs.remove(pendingPath);
          syncedCount++;

          logBackup('pending_manifest_synced', pendingData.manifest.projectId, pendingData.manifest.backupId);

        } catch (error) {
          logError(error, { context: 'syncPendingManifests', file });
        }
      }

      return syncedCount;

    } catch (error) {
      logError(error, { context: 'syncPendingManifests' });
      throw error;
    }
  }

  /**
   * Clean up old backups based on retention policy
   * @param {string} projectId - Project ID
   * @returns {Promise<number>} - Number of deleted backups
   */
  static async cleanupOldBackups(projectId) {
    try {
      const manifests = await ManifestService.listManifests(projectId);
      const retentionDays = config.backup.retentionDays;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      let deletedCount = 0;

      for (const manifest of manifests) {
        const manifestDate = new Date(manifest.createdAt);
        if (manifestDate < cutoffDate) {
          // Delete backup file
          const backupPath = path.join(config.directories.backup, projectId, `${manifest.backupId}.zip`);
          await fs.remove(backupPath).catch(() => {});

          // Delete manifest
          await ManifestService.deleteManifest(manifest.backupId);
          deletedCount++;

          logBackup('backup_cleaned', projectId, manifest.backupId, {
            backupPath,
            age: Math.floor((Date.now() - manifestDate.getTime()) / (1000 * 60 * 60 * 24))
          });
        }
      }

      return deletedCount;

    } catch (error) {
      logError(error, { context: 'cleanupOldBackups', projectId });
      throw error;
    }
  }

  /**
   * Get backup information
   * @param {string} backupId - Backup ID
   * @returns {Promise<Object>} - Backup information
   */
  static async getBackupInfo(backupId) {
    try {
      const manifest = await ManifestService.loadManifest(backupId);
      const backupPath = manifest.backup.path;
      
      const backupInfo = await ZipManager.getZipInfo(backupPath);
      
      return {
        manifest,
        backupInfo
      };

    } catch (error) {
      logError(error, { context: 'getBackupInfo', backupId });
      throw error;
    }
  }

  /**
   * List all backups for a project
   * @param {string} projectId - Project ID
   * @returns {Promise<Array>} - Array of backup information
   */
  static async listBackups(projectId) {
    try {
      const manifests = await ManifestService.listManifests(projectId);
      return manifests;

    } catch (error) {
      logError(error, { context: 'listBackups', projectId });
      throw error;
    }
  }
}

module.exports = BackupService;
