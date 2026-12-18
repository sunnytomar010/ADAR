const RestoreService = require('../services/restoreService');
const { logApi, logError } = require('../utils/logger');

class RestoreController {
  /**
   * Handle restore request
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async handleRestore(req, res) {
    const startTime = Date.now();
    
    console.log("=== BACKUP-AGENT RESTORE REQUEST ===");
    console.log("Request body:", req.body);
    console.log("Request headers:", req.headers);
    console.log("===============================");
    
    try {
      // Validate request body
      const { backupId, restorePath, projectId, userId, options } = req.body;

      if (!backupId || !restorePath) {
        console.log("Missing required fields:", { backupId, restorePath });
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: backupId, restorePath'
        });
      }

      // Validate restorePath format (basic security check)
      if (restorePath.includes('..') || restorePath.includes('~')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid restore path format'
        });
      }

      // Perform restore
      const result = await RestoreService.performRestore({
        backupId,
        restorePath,
        projectId,
        userId,
        options
      });

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        backupId,
        projectId: result.projectId,
        fileCount: result.stats.totalFiles
      });

      res.status(200).json({
        success: true,
        data: result,
        message: 'Restore completed successfully'
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'restoreController.handleRestore',
        body: req.body 
      });

      logApi(req.method, req.path, 500, responseTime, {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: error.message,
        message: 'Restore operation failed'
      });
    }
  }

  /**
   * Get restore information
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async getRestoreInfo(req, res) {
    const startTime = Date.now();
    
    try {
      const { backupId } = req.params;

      if (!backupId) {
        return res.status(400).json({
          success: false,
          error: 'Backup ID is required'
        });
      }

      const result = await RestoreService.getRestoreInfo(backupId);

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, { backupId });

      res.status(200).json({
        success: true,
        data: result
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'restoreController.getRestoreInfo',
        backupId: req.params.backupId 
      });

      logApi(req.method, req.path, 404, responseTime, {
        error: error.message
      });

      res.status(404).json({
        success: false,
        error: error.message
      });
    }
  }

  /**
   * Validate restore request
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async validateRestoreRequest(req, res) {
    const startTime = Date.now();
    
    try {
      const { backupId, restorePath } = req.body;

      if (!backupId || !restorePath) {
        return res.status(400).json({
          success: false,
          error: 'Backup ID and restore path are required'
        });
      }

      // Get restore info to validate backup exists
      const restoreInfo = await RestoreService.getRestoreInfo(backupId);
      
      if (!restoreInfo.backupExists) {
        return res.status(404).json({
          success: false,
          error: 'Backup not found'
        });
      }

      // Validate restore directory
      const validation = await RestoreService.validateRestoreDirectory(restorePath);

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        backupId,
        restorePath,
        valid: validation.valid
      });

      res.status(200).json({
        success: true,
        data: {
          backupInfo: restoreInfo,
          restoreValidation: validation
        }
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'restoreController.validateRestoreRequest',
        backupId: req.body.backupId,
        restorePath: req.body.restorePath
      });

      logApi(req.method, req.path, 500, responseTime, {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  }

  /**
   * Preview restore operation (without actually restoring)
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async previewRestore(req, res) {
    const startTime = Date.now();
    
    try {
      const { backupId } = req.params;

      if (!backupId) {
        return res.status(400).json({
          success: false,
          error: 'Backup ID is required'
        });
      }

      // Get restore info
      const restoreInfo = await RestoreService.getRestoreInfo(backupId);
      
      if (!restoreInfo.backupExists) {
        return res.status(404).json({
          success: false,
          error: 'Backup not found'
        });
      }

      // Extract file list from manifest
      const manifest = restoreInfo.manifest;
      const fileList = manifest.files.map(file => ({
        path: file.path,
        size: file.size,
        modifiedTime: file.modifiedTime,
        hash: file.hash
      }));

      const preview = {
        backupId,
        projectId: manifest.projectId,
        createdAt: manifest.createdAt,
        totalFiles: fileList.length,
        totalSize: manifest.stats.totalSize,
        totalSizeMB: manifest.stats.totalSizeMB,
        files: fileList.slice(0, 100), // Limit to first 100 files for preview
        hasMoreFiles: fileList.length > 100
      };

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        backupId,
        fileCount: preview.totalFiles
      });

      res.status(200).json({
        success: true,
        data: preview
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'restoreController.previewRestore',
        backupId: req.params.backupId 
      });

      logApi(req.method, req.path, 500, responseTime, {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  }
}

module.exports = RestoreController;
