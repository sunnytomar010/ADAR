const crypto = require('crypto');
const fs = require('fs-extra');
const path = require('path');
const { logError } = require('./logger');

class HashService {
  /**
   * Generate SHA-256 hash for a file
   * @param {string} filePath - Path to the file
   * @returns {Promise<string>} - SHA-256 hash
   */
  static async generateFileHash(filePath) {
    try {
      const fileBuffer = await fs.readFile(filePath);
      const hash = crypto.createHash('sha256');
      hash.update(fileBuffer);
      return hash.digest('hex');
    } catch (error) {
      logError(error, { context: 'generateFileHash', filePath });
      throw new Error(`Failed to generate hash for ${filePath}: ${error.message}`);
    }
  }

  /**
   * Generate hash for a string content
   * @param {string} content - Content to hash
   * @returns {string} - SHA-256 hash
   */
  static generateContentHash(content) {
    const hash = crypto.createHash('sha256');
    hash.update(content);
    return hash.digest('hex');
  }

  /**
   * Verify file integrity by comparing hash
   * @param {string} filePath - Path to the file
   * @param {string} expectedHash - Expected hash
   * @returns {Promise<boolean>} - True if hashes match
   */
  static async verifyFileHash(filePath, expectedHash) {
    try {
      const actualHash = await this.generateFileHash(filePath);
      return actualHash === expectedHash;
    } catch (error) {
      logError(error, { context: 'verifyFileHash', filePath, expectedHash });
      return false;
    }
  }

  /**
   * Generate hash for multiple files in parallel
   * @param {string[]} filePaths - Array of file paths
   * @returns {Promise<Array>} - Array of {path, hash} objects
   */
  static async generateMultipleHashes(filePaths) {
    const hashPromises = filePaths.map(async (filePath) => {
      try {
        const hash = await this.generateFileHash(filePath);
        return { path: filePath, hash };
      } catch (error) {
        logError(error, { context: 'generateMultipleHashes', filePath });
        return { path: filePath, hash: null, error: error.message };
      }
    });

    const results = await Promise.all(hashPromises);
    return results.filter(result => result.hash !== null);
  }

  /**
   * Generate a unique backup ID based on timestamp and random data
   * @returns {string} - Unique backup ID
   */
  static generateBackupId() {
    const timestamp = Date.now().toString();
    const random = crypto.randomBytes(8).toString('hex');
    const combined = `${timestamp}-${random}`;
    return this.generateContentHash(combined).substring(0, 16);
  }

  /**
   * Calculate directory hash based on file hashes
   * @param {Array} fileHashes - Array of {path, hash} objects
   * @returns {string} - Directory hash
   */
  static calculateDirectoryHash(fileHashes) {
    const sortedHashes = fileHashes
      .map(fh => fh.hash)
      .filter(hash => hash)
      .sort();
    
    const combined = sortedHashes.join('');
    return this.generateContentHash(combined);
  }
}

module.exports = HashService;
