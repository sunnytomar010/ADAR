const fs = require('fs-extra');
const path = require('path');
const { logError } = require('./logger');
const { config } = require('../config/config');

class FileScanner {
  /**
   * Check if a path should be excluded based on patterns
   * @param {string} filePath - File path to check
   * @param {string[]} excludePatterns - Array of exclude patterns
   * @returns {boolean} - True if should be excluded
   */
  static shouldExclude(filePath, excludePatterns = config.backup.excludePatterns) {
    const fileName = path.basename(filePath);
    const relativePath = path.relative(process.cwd(), filePath);
    
    return excludePatterns.some(pattern => {
      // Convert glob pattern to regex
      const regexPattern = pattern
        .replace(/\./g, '\\.')
        .replace(/\*/g, '.*');
      
      const regex = new RegExp(regexPattern, 'i');
      return regex.test(fileName) || regex.test(relativePath);
    });
  }

  /**
   * Scan directory recursively and return file information
   * @param {string} dirPath - Directory path to scan
   * @param {Object} options - Scan options
   * @returns {Promise<Array>} - Array of file information
   */
  static async scanDirectory(dirPath, options = {}) {
    const {
      includeHidden = false,
      followSymlinks = false,
      maxDepth = Infinity,
      currentDepth = 0,
      excludePatterns = config.backup.excludePatterns,
      rootPath = dirPath // Track original root directory
    } = options;

    try {
      // Check if directory exists
      const exists = await fs.pathExists(dirPath);
      if (!exists) {
        throw new Error(`Directory does not exist: ${dirPath}`);
      }

      // Check if it's actually a directory
      const stats = await fs.stat(dirPath);
      if (!stats.isDirectory()) {
        throw new Error(`Path is not a directory: ${dirPath}`);
      }

      // Check depth limit
      if (currentDepth > maxDepth) {
        return [];
      }

      const files = [];
      const items = await fs.readdir(dirPath);

      for (const item of items) {
        const itemPath = path.join(dirPath, item);
        
        try {
          const itemStats = await fs.lstat(itemPath);
          
          // Skip hidden files if not included
          if (!includeHidden && item.startsWith('.')) {
            continue;
          }

          // Skip excluded patterns
          if (this.shouldExclude(itemPath, excludePatterns)) {
            continue;
          }

          if (itemStats.isDirectory()) {
            // Recursively scan subdirectories
            if (followSymlinks || !itemStats.isSymbolicLink()) {
              const subFiles = await this.scanDirectory(itemPath, {
                ...options,
                currentDepth: currentDepth + 1,
                rootPath: rootPath // Preserve original root directory
              });
              files.push(...subFiles);
            }
          } else if (itemStats.isFile()) {
            // Include file if not excluded
            if (followSymlinks || !itemStats.isSymbolicLink()) {
              // Calculate relative path from the original root directory (project root)
              const relativePath = path.relative(rootPath, itemPath);
              console.log(`File: ${itemPath} -> Relative: ${relativePath}`);
              files.push({
                path: itemPath,
                relativePath: relativePath.replace(/\\/g, '/'), // Normalize path separators
                size: itemStats.size,
                modifiedTime: itemStats.mtime,
                isSymbolicLink: itemStats.isSymbolicLink()
              });
            }
          }
        } catch (error) {
          // Log error but continue scanning other files
          logError(error, { 
            context: 'scanDirectory', 
            itemPath,
            dirPath 
          });
        }
      }

      return files;
    } catch (error) {
      logError(error, { context: 'scanDirectory', dirPath, options });
      throw new Error(`Failed to scan directory ${dirPath}: ${error.message}`);
    }
  }

  /**
   * Get directory statistics
   * @param {string} dirPath - Directory path
   * @param {Object} options - Scan options
   * @returns {Promise<Object>} - Directory statistics
   */
  static async getDirectoryStats(dirPath, options = {}) {
    try {
      const files = await this.scanDirectory(dirPath, options);
      
      const totalSize = files.reduce((sum, file) => sum + file.size, 0);
      const fileCount = files.length;
      
      const sizeDistribution = {
        small: files.filter(f => f.size < 1024).length,        // < 1KB
        medium: files.filter(f => f.size >= 1024 && f.size < 1024 * 1024).length, // 1KB - 1MB
        large: files.filter(f => f.size >= 1024 * 1024).length // >= 1MB
      };

      return {
        totalFiles: fileCount,
        totalSize,
        totalSizeMB: Math.round(totalSize / (1024 * 1024) * 100) / 100,
        sizeDistribution,
        scannedAt: new Date().toISOString()
      };
    } catch (error) {
      logError(error, { context: 'getDirectoryStats', dirPath });
      throw error;
    }
  }

  /**
   * Validate directory path for backup
   * @param {string} dirPath - Directory path to validate
   * @returns {Promise<Object>} - Validation result
   */
  static async validateDirectory(dirPath) {
    try {
      const exists = await fs.pathExists(dirPath);
      if (!exists) {
        return {
          valid: false,
          error: 'Directory does not exist'
        };
      }

      const stats = await fs.stat(dirPath);
      if (!stats.isDirectory()) {
        return {
          valid: false,
          error: 'Path is not a directory'
        };
      }

      // Check if directory is readable
      await fs.access(dirPath, fs.constants.R_OK);

      // Check available disk space (basic check)
      const dirStats = await this.getDirectoryStats(dirPath);
      if (dirStats.totalSizeMB > config.backup.maxBackupSizeGB * 1024) {
        return {
          valid: false,
          error: `Directory size (${dirStats.totalSizeMB}MB) exceeds maximum backup size (${config.backup.maxBackupSizeGB * 1024}MB)`
        };
      }

      return {
        valid: true,
        stats: dirStats
      };
    } catch (error) {
      logError(error, { context: 'validateDirectory', dirPath });
      return {
        valid: false,
        error: error.message
      };
    }
  }
}

module.exports = FileScanner;
