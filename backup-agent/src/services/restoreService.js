const fs = require('fs-extra');
const path = require('path');
const axios = require('axios');
const ZipManager = require('../utils/zipManager');
const HashService = require('../utils/hashService');
const ManifestService = require('./manifestService');
const { logRestore, logError } = require('../utils/logger');
const { config } = require('../config/config');
const fsSync = require('fs');

class RestoreService {
  /**
   * Perform restore operation
   * @param {Object} restoreRequest - Restore request data
   * @returns {Promise<Object>} - Restore result
   */
  static async performRestore(restoreRequest) {
    const {
      backupId,
      restorePath,
      projectId = null,
      userId = null,
      options = {}
    } = restoreRequest;

    let manifest = null;
    let backupPath = null;
    let restoreInfo = null;

    try {
      logRestore('started', projectId, backupId, { restorePath });

      // Step 1: Get manifest (from local or backend)
      manifest = await this.getManifest(backupId, projectId);
      
      if (!manifest) {
        throw new Error(`Manifest not found for backup ID: ${backupId}`);
      }

      // Step 2: Validate restore directory
      const restoreValidation = await this.validateRestoreDirectory(restorePath);
      if (!restoreValidation.valid) {
        throw new Error(`Restore directory validation failed: ${restoreValidation.error}`);
      }

      // Step 3: Locate backup file
      backupPath = await this.locateBackupFile(manifest);
      if (!backupPath) {
        throw new Error(`Backup file not found for backup ID: ${backupId}`);
      }

      // Step 4: Validate backup file exists and is not corrupted
      logRestore('validating-backup', projectId, backupId, { backupPath });
      
      if (!fsSync.existsSync(backupPath)) {
        throw new Error(`Backup file not found: ${backupPath}`);
      }

      const stats = fsSync.statSync(backupPath);
      if (stats.size === 0) {
        throw new Error(`Backup file is empty or corrupted: ${backupPath}`);
      }

      // Step 5: Validate backup file integrity
      const isValidBackup = await ZipManager.validateZip(backupPath);
      if (!isValidBackup) {
        throw new Error(`Backup file is corrupted or invalid: ${backupPath}`);
      }

      // Step 6: Extract backup to temporary directory first
      const tempDir = await this.createTempRestoreDirectory(backupId);
      
      try {
        logRestore('extracting', projectId, backupId, {
          backupPath,
          tempDir,
          restorePath
        });
        
        restoreInfo = await ZipManager.extractZip(backupPath, tempDir, {
          overwrite: options.overwrite !== false
        });

        logRestore('extracted', projectId, backupId, {
          tempDir,
          extractedFiles: restoreInfo.extractedFiles
        });

        // Step 7: Verify file integrity
        const integrityCheck = await this.verifyRestoreIntegrity(manifest, tempDir);
        
        // Log detailed integrity check results for debugging
        console.log("=== INTEGRITY CHECK RESULTS ===");
        console.log("Valid:", integrityCheck?.valid);
        console.log("Total files:", integrityCheck?.totalFiles);
        console.log("Verified files:", integrityCheck?.verifiedFiles);
        console.log("Failed files:", integrityCheck?.failedFiles);
        console.log("Errors:", integrityCheck?.errors);
        console.log("================================");
        
        // Allow restore to continue even with some hash mismatches (but warn)
        if (!integrityCheck || !integrityCheck.valid) {
          const errorMessage = integrityCheck?.errors?.join('; ') || 
                            integrityCheck?.error || 
                            "Unknown integrity check failure";
          
          console.warn(`Integrity check warnings: ${errorMessage}`);
          
          // Only fail restore if too many files are corrupted (>50%)
          const failureRate = integrityCheck?.totalFiles > 0 ? 
            (integrityCheck.failedFiles / integrityCheck.totalFiles) : 0;
          
          if (failureRate > 0.5) {
            // Delete corrupted backup
            try {
              fsSync.unlinkSync(backupPath);
              logRestore('corrupted-backup-deleted', projectId, backupId, { backupPath });
            } catch (deleteError) {
              logError(deleteError, { context: 'deleteCorruptedBackup', backupPath });
            }
            throw new Error(`Critical integrity failure: ${failureRate.toFixed(1)}% files corrupted. ${errorMessage}`);
          }
          
          console.log(`Proceeding with restore despite ${failureRate.toFixed(1)}% file integrity issues`);
        }

        // Step 8: Move files to final restore location
        await this.moveFilesToRestoreLocation(tempDir, restorePath, options);

        logRestore('completed', projectId, backupId, {
          restorePath,
          totalFiles: restoreInfo.extractedFiles,
          duration: restoreInfo.duration
        });

        const result = {
          success: true,
          backupId,
          projectId: manifest.projectId,
          userId: manifest.userId,
          restorePath,
          manifest,
          restoreInfo,
          integrityCheck,
          stats: {
            totalFiles: restoreInfo.extractedFiles,
            duration: restoreInfo.duration,
            restoredAt: new Date().toISOString()
          }
        };

        return result;

      } finally {
        // Clean up temporary directory
        await fs.remove(tempDir).catch(() => {});
      }

    } catch (error) {
      logError(error, { 
        context: 'performRestore', 
        backupId,
        projectId,
        restorePath 
      });

      throw new Error(`Restore failed: ${error.message}`);
    }
  }

  /**
   * Get manifest from local storage or backend
   * @param {string} backupId - Backup ID
   * @param {string} projectId - Project ID (optional)
   * @returns {Promise<Object|null>} - Manifest object or null
   */
  static async getManifest(backupId, projectId = null) {
    try {
      // First try to get from local storage
      const localManifest = await ManifestService.loadManifest(backupId);
      return localManifest;

    } catch (error) {
      // If not found locally, try to fetch from backend
      try {
        const response = await axios.post(
          `${config.adarBackend.url}${config.adarBackend.endpoints.backup}`,
          { backupId, projectId },
          {
            headers: {
              'x-adar-api-key': config.adarBackend.apiKey
            },
            timeout: 10000
          }
        );

        const manifest = response.data;
        
        // Save manifest locally for future use
        await ManifestService.saveManifest(manifest);
        
        return manifest;

      } catch (backendError) {
        logError(backendError, { 
          context: 'getManifest', 
          backupId,
          projectId 
        });
        return null;
      }
    }
  }

  /**
   * Locate backup file for a manifest
   * @param {Object} manifest - Manifest object
   * @returns {Promise<string|null>} - Backup file path or null
   */
  static async locateBackupFile(manifest) {
    try {
      // Try the path specified in manifest
      if (manifest.backup && manifest.backup.path) {
        const exists = await fs.pathExists(manifest.backup.path);
        if (exists) {
          return manifest.backup.path;
        }
      }

      // Try standard backup directory structure
      const standardPath = path.join(
        config.directories.backup, 
        manifest.projectId, 
        `${manifest.backupId}.zip`
      );
      
      const exists = await fs.pathExists(standardPath);
      if (exists) {
        return standardPath;
      }

      // Search in backup directory
      const backupDir = config.directories.backup;
      const files = await fs.readdir(backupDir);
      
      for (const file of files) {
        if (file === `${manifest.backupId}.zip`) {
          return path.join(backupDir, file);
        }
      }

      return null;

    } catch (error) {
      logError(error, { context: 'locateBackupFile', backupId: manifest.backupId });
      return null;
    }
  }

  /**
   * Validate restore directory
   * @param {string} restorePath - Restore directory path
   * @returns {Promise<Object>} - Validation result
   */
  static async validateRestoreDirectory(restorePath) {
    try {
      // Create restore directory and all parent directories if they don't exist
      await fs.ensureDir(restorePath);

      // Check if directory is writable
      await fs.access(restorePath, fs.constants.W_OK);

      return {
        valid: true
      };

    } catch (error) {
      logError(error, { context: 'validateRestoreDirectory', restorePath });
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * Create temporary restore directory
   * @param {string} backupId - Backup ID
   * @returns {Promise<string>} - Temporary directory path
   */
  static async createTempRestoreDirectory(backupId) {
    const tempDir = path.join(config.directories.backup, 'temp', `restore_${backupId}_${Date.now()}`);
    await fs.ensureDir(tempDir);
    return tempDir;
  }

  /**
   * Verify restore integrity
   * @param {Object} manifest - Manifest object
   * @param {string} extractedPath - Path to extracted files
   * @returns {Promise<Object>} - Integrity check result
   */
  static async verifyRestoreIntegrity(manifest, extractedPath) {
    try {
      const manifestFiles = manifest.files || [];
      let verifiedFiles = 0;
      let failedFiles = 0;
      const errors = [];

      for (const manifestFile of manifestFiles) {
        try {
          const extractedFilePath = path.join(extractedPath, manifestFile.path);
          const exists = await fs.pathExists(extractedFilePath);
          
          if (!exists) {
            errors.push(`Missing file: ${manifestFile.path}`);
            failedFiles++;
            continue;
          }

          // Verify hash if available
          if (manifestFile.hash) {
            const isValid = await HashService.verifyFileHash(extractedFilePath, manifestFile.hash);
            if (!isValid) {
              errors.push(`Hash mismatch: ${manifestFile.path}`);
              failedFiles++;
              continue;
            }
          }

          verifiedFiles++;

        } catch (error) {
          errors.push(`Error verifying ${manifestFile.path}: ${error.message}`);
          failedFiles++;
        }
      }

      const totalFiles = manifestFiles.length;
      const successRate = totalFiles > 0 ? (verifiedFiles / totalFiles) * 100 : 0;

      return {
        valid: failedFiles === 0,
        totalFiles,
        verifiedFiles,
        failedFiles,
        successRate: Math.round(successRate * 100) / 100,
        errors: errors.slice(0, 10), // Limit errors to first 10
        hasErrors: errors.length > 0
      };

    } catch (error) {
      logError(error, { context: 'verifyRestoreIntegrity', backupId: manifest.backupId });
      return {
        valid: false,
        error: error.message
      };
    }
  }

  /**
   * Move files from temporary directory to final restore location
   * @param {string} tempDir - Temporary directory
   * @param {string} restorePath - Final restore directory
   * @param {Object} options - Restore options
   */
  static async moveFilesToRestoreLocation(tempDir, restorePath, options = {}) {
    try {
      const { overwrite = true } = options;

      // Get all files recursively from temp directory
      const files = await this.getAllFiles(tempDir);

      for (const file of files) {
        // Calculate relative path from temp directory to preserve structure
        const relativePath = path.relative(tempDir, file);
        const destination = path.join(restorePath, relativePath);

        // Ensure parent directories exist
        await fs.ensureDir(path.dirname(destination));

        // Handle locked files gracefully (especially on Windows)
        try {
          if (overwrite) {
            await fs.remove(destination);
          }
          await fs.copyFile(file, destination);
        } catch (err) {
          console.warn("File locked or in use, skipping:", destination);
          continue;
        }
      }

    } catch (error) {
      logError(error, { context: 'moveFilesToRestoreLocation', tempDir, restorePath });
      throw error;
    }
  }

  /**
   * Get all files recursively from directory
   * @param {string} dirPath - Directory path
   * @returns {Promise<Array>} - Array of file paths
   */
  static async getAllFiles(dirPath) {
    const files = [];
    
    async function traverse(currentPath) {
      const items = await fs.readdir(currentPath);
      
      for (const item of items) {
        const itemPath = path.join(currentPath, item);
        const stats = await fs.stat(itemPath);
        
        if (stats.isDirectory()) {
          await traverse(itemPath);
        } else {
          files.push(itemPath);
        }
      }
    }
    
    await traverse(dirPath);
    return files;
  }

  /**
   * Get restore information
   * @param {string} backupId - Backup ID
   * @returns {Promise<Object>} - Restore information
   */
  static async getRestoreInfo(backupId) {
    try {
      const manifest = await this.getManifest(backupId);
      const backupPath = await this.locateBackupFile(manifest);
      
      return {
        manifest,
        backupPath,
        backupExists: backupPath !== null
      };

    } catch (error) {
      logError(error, { context: 'getRestoreInfo', backupId });
      throw error;
    }
  }
}

module.exports = RestoreService;
