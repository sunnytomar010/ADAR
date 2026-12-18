const archiver = require('archiver');
const fs = require('fs-extra');
const path = require('path');
const unzipper = require('unzipper');
const { logError } = require('./logger');
const { config } = require('../config/config');

class ZipManager {
  /**
   * Create a ZIP archive from files
   * @param {Array} files - Array of file objects with path and relativePath
   * @param {string} outputPath - Output ZIP file path
   * @param {Object} options - ZIP options
   * @returns {Promise<Object>} - Archive information
   */
  static async createZip(files, outputPath, options = {}) {
    return new Promise((resolve, reject) => {
      const {
        compressionLevel = config.backup.compressionLevel,
        comment = `ADAR Backup - Created ${new Date().toISOString()}`,
        projectPath = null, // New option for directory-based backup
        preserveStructure = true // New option to control structure preservation
      } = options;

      // Ensure output directory exists
      const outputDir = path.dirname(outputPath);
      fs.ensureDirSync(outputDir);

      // Create output stream
      const output = fs.createWriteStream(outputPath);
      const archive = archiver('zip', {
        zlib: { level: compressionLevel }
      });

      // Track archive statistics
      let totalFiles = 0;
      let totalSize = 0;
      let startTime = Date.now();

      // Event handlers
      output.on('close', () => {
        const duration = Date.now() - startTime;
        const archiveInfo = {
          path: outputPath,
          size: archive.pointer(),
          sizeMB: Math.round(archive.pointer() / (1024 * 1024) * 100) / 100,
          totalFiles,
          totalSize,
          compressionRatio: totalSize > 0 ? Math.round((1 - archive.pointer() / totalSize) * 100) : 0,
          duration: duration,
          createdAt: new Date().toISOString()
        };
        resolve(archiveInfo);
      });

      archive.on('error', (error) => {
        logError(error, { context: 'createZip', outputPath });
        fs.remove(outputPath).catch(() => {}); // Clean up partial file
        reject(new Error(`Failed to create ZIP archive: ${error.message}`));
      });

      archive.on('progress', (progress) => {
        // Could emit progress events here if needed
      });

      // Pipe archive to output
      archive.pipe(output);

      // Add files to archive - two approaches
      if (projectPath && preserveStructure) {
        // APPROACH 1: Use archiver.directory() for automatic structure preservation
        console.log(`Creating ZIP with directory structure preservation for: ${projectPath}`);
        archive.directory(projectPath, false);
        
        // Update file count from directory stats
        files.forEach(file => {
          totalFiles++;
          totalSize += file.size || 0;
        });
      } else {
        // APPROACH 2: Individual file addition with relative paths (original method)
        console.log(`Creating ZIP with individual file addition (${files.length} files)`);
        files.forEach((file) => {
          try {
            if (fs.existsSync(file.path)) {
              archive.file(file.path, { name: file.relativePath });
              totalFiles++;
              totalSize += file.size || 0;
            } else {
              logError(new Error(`File not found: ${file.path}`), { context: 'createZip' });
            }
          } catch (error) {
            logError(error, { context: 'createZip', filePath: file.path });
          }
        });
      }

      // Add comment
      if (comment) {
        archive.append(comment, { name: 'README.txt' });
      }

      // Finalize archive
      archive.finalize();
    });
  }

  /**
   * Extract ZIP archive to directory
   * @param {string} zipPath - Path to ZIP file
   * @param {string} extractPath - Extraction directory
   * @param {Object} options - Extraction options
   * @returns {Promise<Object>} - Extraction information
   */
  static async extractZip(zipPath, extractPath, options = {}) {
    const {
      overwrite = true,
      filter = null
    } = options;

    try {
      // Validate ZIP file exists
      const exists = await fs.pathExists(zipPath);
      if (!exists) {
        throw new Error(`ZIP file does not exist: ${zipPath}`);
      }

      // Ensure extraction directory exists
      await fs.ensureDir(extractPath);

      let extractedFiles = 0;
      let extractedSize = 0;
      let startTime = Date.now();

      // Create read stream
      const zipStream = fs.createReadStream(zipPath);
      
      return new Promise((resolve, reject) => {
        zipStream
          .pipe(unzipper.Parse())
          .on('entry', (entry) => {
            const fileName = entry.path;
            const type = entry.type;
            
            // Skip README.txt files (our comment files)
            if (fileName === 'README.txt') {
              entry.autodrain();
              return;
            }

            // Apply filter if provided
            if (filter && !filter(fileName, type)) {
              entry.autodrain();
              return;
            }

            const filePath = path.join(extractPath, fileName);
            
            if (type === 'File') {
              // Ensure directory exists
              const dir = path.dirname(filePath);
              fs.ensureDirSync(dir);
              
              // Extract file
              entry.pipe(fs.createWriteStream(filePath))
                .on('finish', () => {
                  extractedFiles++;
                })
                .on('error', (error) => {
                  logError(error, { context: 'extractZip', filePath, zipPath });
                });
            } else if (type === 'Directory') {
              // Create directory
              fs.ensureDirSync(filePath);
              entry.autodrain();
            } else {
              entry.autodrain();
            }
          })
          .on('error', (error) => {
            logError(error, { context: 'extractZip', zipPath, extractPath });
            reject(new Error(`Failed to extract ZIP: ${error.message}`));
          })
          .on('finish', () => {
            const duration = Date.now() - startTime;
            const extractionInfo = {
              zipPath,
              extractPath,
              extractedFiles,
              duration,
              extractedAt: new Date().toISOString()
            };
            resolve(extractionInfo);
          });
      });
    } catch (error) {
      logError(error, { context: 'extractZip', zipPath, extractPath });
      throw error;
    }
  }

  /**
   * Get ZIP file information
   * @param {string} zipPath - Path to ZIP file
   * @returns {Promise<Object>} - ZIP information
   */
  static async getZipInfo(zipPath) {
    try {
      const exists = await fs.pathExists(zipPath);
      if (!exists) {
        throw new Error(`ZIP file does not exist: ${zipPath}`);
      }

      const stats = await fs.stat(zipPath);
      let fileCount = 0;
      let totalUncompressedSize = 0;

      return new Promise((resolve, reject) => {
        const zipStream = fs.createReadStream(zipPath);
        
        zipStream
          .pipe(unzipper.Parse())
          .on('entry', (entry) => {
            if (entry.type === 'File' && entry.path !== 'README.txt') {
              fileCount++;
              // Note: Getting uncompressed size requires reading the entry
              // This is a simplified approach
            }
            entry.autodrain();
          })
          .on('error', (error) => {
            reject(error);
          })
          .on('finish', () => {
            resolve({
              path: zipPath,
              size: stats.size,
              sizeMB: Math.round(stats.size / (1024 * 1024) * 100) / 100,
              fileCount,
              createdAt: stats.birthtime,
              modifiedAt: stats.mtime
            });
          });
      });
    } catch (error) {
      logError(error, { context: 'getZipInfo', zipPath });
      throw error;
    }
  }

  /**
   * Validate ZIP file integrity
   * @param {string} zipPath - Path to ZIP file
   * @returns {Promise<boolean>} - True if valid
   */
  static async validateZip(zipPath) {
    try {
      const info = await this.getZipInfo(zipPath);
      return info.fileCount > 0;
    } catch (error) {
      logError(error, { context: 'validateZip', zipPath });
      return false;
    }
  }
}

module.exports = ZipManager;
