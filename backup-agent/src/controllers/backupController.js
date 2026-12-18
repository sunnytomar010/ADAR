const BackupService = require('../services/backupService');
const { logApi, logError } = require('../utils/logger');

class BackupController {
  /**
   * Handle backup request
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async handleBackup(req, res) {
    const startTime = Date.now();
    
    try {
      // Validate request body
      const { projectPath, projectId, userId, options } = req.body;

      if (!projectPath || !projectId || !userId) {
        return res.status(400).json({
          success: false,
          error: 'Missing required fields: projectPath, projectId, userId'
        });
      }

      // Validate projectPath format (basic security check)
      if (projectPath.includes('..') || projectPath.includes('~')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid project path format'
        });
      }

      // Perform backup
      const result = await BackupService.performBackup({
        projectPath,
        projectId,
        userId,
        options
      });

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        projectId,
        backupId: result.backupId,
        fileCount: result.stats.totalFiles
      });

      res.status(200).json({
        success: true,
        data: result,
        message: 'Backup completed successfully'
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'backupController.handleBackup',
        body: req.body 
      });

      logApi(req.method, req.path, 500, responseTime, {
        error: error.message
      });

      res.status(500).json({
        success: false,
        error: error.message,
        message: 'Backup operation failed'
      });
    }
  }

  /**
   * Get backup information
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async getBackupInfo(req, res) {
    const startTime = Date.now();
    
    try {
      const { backupId } = req.params;

      if (!backupId) {
        return res.status(400).json({
          success: false,
          error: 'Backup ID is required'
        });
      }

      const result = await BackupService.getBackupInfo(backupId);

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, { backupId });

      res.status(200).json({
        success: true,
        data: result
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'backupController.getBackupInfo',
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
   * List backups for a project
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async listBackups(req, res) {
    const startTime = Date.now();
    
    try {
      const { projectId } = req.query;

      if (!projectId) {
        return res.status(400).json({
          success: false,
          error: 'Project ID is required'
        });
      }

      const result = await BackupService.listBackups(projectId);

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, { 
        projectId,
        backupCount: result.length 
      });

      res.status(200).json({
        success: true,
        data: result,
        count: result.length
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'backupController.listBackups',
        projectId: req.query.projectId 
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
   * Sync pending manifests to backend
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async syncPendingManifests(req, res) {
    const startTime = Date.now();
    
    try {
      const syncedCount = await BackupService.syncPendingManifests();

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, { syncedCount });

      res.status(200).json({
        success: true,
        data: {
          syncedCount,
          message: syncedCount > 0 
            ? `Synced ${syncedCount} pending manifests`
            : 'No pending manifests to sync'
        }
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'backupController.syncPendingManifests' 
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
   * Get latest backup for a project
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async getLatestBackup(req, res) {
    const startTime = Date.now();
    
    try {
      const { projectId } = req.params;

      if (!projectId) {
        return res.status(400).json({
          success: false,
          error: 'Project ID is required'
        });
      }

      // Get all backups and find the latest one for this project
      const allBackups = await BackupService.listBackups();
      const projectBackups = allBackups.filter(backup => 
        backup.projectId === projectId || backup.userId === projectId
      );
      
      // Sort by creation time and get the latest
      const latestBackup = projectBackups.sort((a, b) => 
        new Date(b.createdAt || b.timestamp) - new Date(a.createdAt || a.timestamp)
      ).pop();

      if (!latestBackup) {
        return res.status(404).json({
          success: false,
          error: 'No backups found for this project'
        });
      }

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        projectId,
        backupId: latestBackup.backupId
      });

      res.status(200).json({
        success: true,
        data: latestBackup
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'getLatestBackup',
        projectId: req.params.projectId
      });
      
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  }

  /**
   * Get latest backup overall (no projectId required)
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async getLatestBackupOverall(req, res) {
    const startTime = Date.now();
    
    try {
      // Get all backups and find the latest one
      const allBackups = await BackupService.listBackups();
      
      if (!allBackups || allBackups.length === 0) {
        return res.status(404).json({
          success: false,
          error: 'No backups found'
        });
      }
      
      // Sort by creation time and get the latest
      const latestBackup = allBackups.sort((a, b) => 
        new Date(b.createdAt || b.timestamp) - new Date(a.createdAt || a.timestamp)
      )[0];

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        backupId: latestBackup.backupId
      });

      res.status(200).json({
        success: true,
        data: latestBackup
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'getLatestBackupOverall'
      });
      
      res.status(500).json({
        success: false,
        error: error.message
      });
    }
  }

  /**
   * Validate backup request
   * @param {Object} req - Express request object
   * @param {Object} res - Express response object
   */
  static async validateBackupRequest(req, res) {
    const startTime = Date.now();
    
    try {
      const { projectPath } = req.body;

      if (!projectPath) {
        return res.status(400).json({
          success: false,
          error: 'Project path is required'
        });
      }

      // Import FileScanner here to avoid circular dependency
      const FileScanner = require('../utils/fileScanner');
      const validation = await FileScanner.validateDirectory(projectPath);

      const responseTime = Date.now() - startTime;
      logApi(req.method, req.path, 200, responseTime, {
        projectPath,
        valid: validation.valid
      });

      res.status(200).json({
        success: true,
        data: validation
      });

    } catch (error) {
      const responseTime = Date.now() - startTime;
      
      logError(error, { 
        context: 'backupController.validateBackupRequest',
        projectPath: req.body.projectPath 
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

module.exports = BackupController;
