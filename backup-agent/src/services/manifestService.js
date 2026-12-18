const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const { logError, logBackup } = require('../utils/logger');
const { config } = require('../config/config');

class ManifestService {
  /**
   * Generate backup manifest
   * @param {Object} backupData - Backup data
   * @returns {Object} - Manifest object
   */
  static generateManifest(backupData) {
    const {
      projectId,
      userId,
      files,
      backupPath,
      backupInfo,
      version = '1.0.0'
    } = backupData;

    const manifest = {
      // Basic information
      manifestId: uuidv4(),
      projectId,
      userId,
      backupId: backupData.backupId || this.generateBackupId(),
      
      // Timestamps
      createdAt: new Date().toISOString(),
      timestamp: Date.now(),
      
      // File information
      files: files.map(file => ({
        path: file.relativePath,
        hash: file.hash,
        size: file.size,
        modifiedTime: file.modifiedTime
      })),
      
      // Backup information
      backup: {
        path: backupPath,
        size: backupInfo.size,
        sizeMB: backupInfo.sizeMB,
        compressionRatio: backupInfo.compressionRatio,
        totalFiles: backupInfo.totalFiles
      },
      
      // Version and metadata
      version,
      agentVersion: '1.0.0',
      
      // Statistics
      stats: {
        totalFiles: files.length,
        totalSize: files.reduce((sum, file) => sum + (file.size || 0), 0),
        totalSizeMB: Math.round(files.reduce((sum, file) => sum + (file.size || 0), 0) / (1024 * 1024) * 100) / 100
      }
    };

    return manifest;
  }

  /**
   * Generate unique backup ID
   * @returns {string} - Unique backup ID
   */
  static generateBackupId() {
    const timestamp = Date.now().toString();
    const random = Math.random().toString(36).substring(2, 8);
    return `backup_${timestamp}_${random}`;
  }

  /**
   * Save manifest to local file
   * @param {Object} manifest - Manifest object
   * @returns {Promise<string>} - Manifest file path
   */
  static async saveManifest(manifest) {
    try {
      const manifestDir = config.directories.manifest;
      await fs.ensureDir(manifestDir);

      // Use backupId instead of random manifestId for filename
      const manifestFileName = `${manifest.backupId}_manifest.json`;
      const manifestPath = path.join(manifestDir, manifestFileName);

      await fs.writeJson(manifestPath, manifest, { spaces: 2 });
      
      logBackup('manifest_saved', manifest.projectId, manifest.backupId, {
        manifestPath,
        fileSize: manifest.stats.totalSizeMB
      });

      return manifestPath;
    } catch (error) {
      logError(error, { context: 'saveManifest', backupId: manifest.backupId });
      throw new Error(`Failed to save manifest: ${error.message}`);
    }
  }

  /**
   * Load manifest from local file
   * @param {string} backupId - Backup ID
   * @returns {Promise<Object>} - Manifest object
   */
  static async loadManifest(backupId) {
    try {
      const manifestDir = config.directories.manifest;
      const manifestFileName = `${backupId}_manifest.json`;
      const manifestPath = path.join(manifestDir, manifestFileName);

      const exists = await fs.pathExists(manifestPath);
      if (!exists) {
        throw new Error(`Manifest not found: ${backupId}`);
      }

      const manifest = await fs.readJson(manifestPath);
      return manifest;
    } catch (error) {
      logError(error, { context: 'loadManifest', backupId });
      throw new Error(`Failed to load manifest: ${error.message}`);
    }
  }

  /**
   * Delete manifest file
   * @param {string} backupId - Backup ID
   * @returns {Promise<boolean>} - True if deleted
   */
  static async deleteManifest(backupId) {
    try {
      const manifestDir = config.directories.manifest;
      const manifestFileName = `${backupId}_manifest.json`;
      const manifestPath = path.join(manifestDir, manifestFileName);

      const exists = await fs.pathExists(manifestPath);
      if (exists) {
        await fs.remove(manifestPath);
        logBackup('manifest_deleted', null, backupId, { manifestPath });
        return true;
      }
      return false;
    } catch (error) {
      logError(error, { context: 'deleteManifest', backupId });
      throw new Error(`Failed to delete manifest: ${error.message}`);
    }
  }

  /**
   * List all local manifests
   * @param {string} projectId - Optional project ID filter
   * @returns {Promise<Array>} - Array of manifest summaries
   */
  static async listManifests(projectId = null) {
    try {
      const manifestDir = config.directories.manifest;
      await fs.ensureDir(manifestDir);

      const files = await fs.readdir(manifestDir);
      const manifestFiles = files.filter(file => file.endsWith('_manifest.json'));

      const manifests = [];
      
      for (const file of manifestFiles) {
        try {
          const manifestPath = path.join(manifestDir, file);
          const manifest = await fs.readJson(manifestPath);
          
          if (!projectId || manifest.projectId === projectId) {
            manifests.push({
              backupId: manifest.backupId,
              projectId: manifest.projectId,
              userId: manifest.userId,
              createdAt: manifest.createdAt,
              totalFiles: manifest.stats.totalFiles,
              totalSizeMB: manifest.stats.totalSizeMB,
              version: manifest.version
            });
          }
        } catch (error) {
          // Skip invalid manifest files
          logError(error, { context: 'listManifests', file });
        }
      }

      // Sort by creation date (newest first)
      manifests.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      
      return manifests;
    } catch (error) {
      logError(error, { context: 'listManifests', projectId });
      throw new Error(`Failed to list manifests: ${error.message}`);
    }
  }

  /**
   * Validate manifest structure
   * @param {Object} manifest - Manifest object
   * @returns {Object} - Validation result
   */
  static validateManifest(manifest) {
    const requiredFields = [
      'manifestId',
      'projectId',
      'userId',
      'backupId',
      'createdAt',
      'files',
      'backup',
      'version'
    ];

    const missingFields = requiredFields.filter(field => !manifest[field]);
    
    if (missingFields.length > 0) {
      return {
        valid: false,
        error: `Missing required fields: ${missingFields.join(', ')}`
      };
    }

    // Validate files array
    if (!Array.isArray(manifest.files)) {
      return {
        valid: false,
        error: 'Files field must be an array'
      };
    }

    // Validate each file entry
    for (let i = 0; i < manifest.files.length; i++) {
      const file = manifest.files[i];
      const fileRequiredFields = ['path', 'hash'];
      const fileMissingFields = fileRequiredFields.filter(field => !file[field]);
      
      if (fileMissingFields.length > 0) {
        return {
          valid: false,
          error: `File ${i} missing required fields: ${fileMissingFields.join(', ')}`
        };
      }
    }

    return {
      valid: true
    };
  }

  /**
   * Clean up old manifests based on retention policy
   * @param {string} projectId - Project ID (optional)
   * @returns {Promise<number>} - Number of deleted manifests
   */
  static async cleanupOldManifests(projectId = null) {
    try {
      const manifests = await this.listManifests(projectId);
      const retentionDays = config.backup.retentionDays;
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      let deletedCount = 0;
      
      for (const manifest of manifests) {
        const manifestDate = new Date(manifest.createdAt);
        if (manifestDate < cutoffDate) {
          await this.deleteManifest(manifest.backupId);
          deletedCount++;
        }
      }

      if (deletedCount > 0) {
        logBackup('manifests_cleaned', projectId, null, {
          deletedCount,
          retentionDays
        });
      }

      return deletedCount;
    } catch (error) {
      logError(error, { context: 'cleanupOldManifests', projectId });
      throw new Error(`Failed to cleanup old manifests: ${error.message}`);
    }
  }
}

module.exports = ManifestService;
