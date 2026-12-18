import { createSiteBackup, listBackups, deleteBackup } from '../services/backupService.js';
import { runAutoBackup } from '../services/autoBackup.js';
import backupAgentService from '../services/backupAgentService.js';
import { createLogger } from '../services/logger.js';
import Backup from '../models/backupModel.js';

const logger = createLogger('backup-controller');

/**
 * Create a new backup for a site using Backup-Agent (UPDATED VERSION)
 */
export const createBackup = async (req, res) => {
  try {
    console.log("Incoming backup request:", req.body);
    console.log("Authenticated user for backup:", req.user);
    
    const { siteId } = req.body;
    
    // Validate required fields
    if (!siteId) {
      return res.status(400).json({ 
        success: false,
        error: 'siteId is required' 
      });
    }

    // Get userId from authenticated request
    const userId = req.user?.id || req.user?._id;
    
    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }
    
    logger.info(`Creating backup for site: ${siteId}, user: ${userId}`);

    // STEP 1: Fetch site from MongoDB to get projectPath
    const Site = (await import('../models/siteModel.js')).default;
    const site = await Site.findById(siteId);
    
    if (!site) {
      return res.status(404).json({ 
        success: false,
        error: 'Site not found' 
      });
    }

    // Verify site belongs to authenticated user
    if (site.userId.toString() !== userId.toString()) {
      return res.status(403).json({ 
        success: false,
        error: 'Access denied: Site does not belong to user' 
      });
    }

    logger.info(`Site found: ${site.siteName}, projectPath: ${site.projectPath}`);

    // STEP 2: Create backup record with "running" status
    let backupRecord;
    try {
      backupRecord = await Backup.create({
        projectId: siteId,
        userId: userId,
        status: "running",
        backupPath: site.projectPath,
        createdAt: new Date()
      });
      logger.info(`Backup record created with ID: ${backupRecord._id}`);
    } catch (dbError) {
      logger.error('Failed to create backup record:', dbError);
      // Continue anyway - don't block the backup
    }

    // STEP 3: Immediately return response (NON-BLOCKING)
    const response = {
      success: true,
      message: "Backup started",
      backupId: backupRecord?._id,
      siteId: siteId,
      userId: userId
    };

    res.status(200).json(response);

    // STEP 4: Run backup in background using setImmediate
    setImmediate(async () => {
      try {
        logger.info(`Starting background backup for site: ${siteId}`);
        
        const payload = {
          projectPath: site.projectPath,
          projectId: siteId,
          userId: userId
        };

        // Call backup-agent for backup (this will take time)
        const result = await backupAgentService.createBackup(payload);
        
        if (result.success) {
          logger.info(`Background backup completed for site: ${siteId}`, {
            projectId: siteId,
            backupId: result.data?.backupId,
            projectPath: site.projectPath,
            stats: result.stats
          });
          
          // Update backup record
          if (backupRecord) {
            await Backup.findByIdAndUpdate(backupRecord._id, {
              status: "completed",
              completedAt: new Date(),
              updatedAt: new Date(),
              stats: result.stats || {}
            });
          }

          // STEP 5: Emit socket event for real-time notification
          const io = req.app.get('io');
          if (io) {
            io.to(userId).emit("backup:completed", {
              backupId: backupRecord?._id,
              siteId: siteId,
              timestamp: new Date().toISOString(),
              message: "Backup completed successfully"
            });
            logger.info(`Socket event emitted: backup:completed for user: ${userId}`);
          }
        } else {
          throw new Error(result.message || 'Backup failed');
        }
        
      } catch (error) {
        logger.error('Background backup failed:', error);
        
        // Update backup record to failed
        if (backupRecord) {
          await Backup.findByIdAndUpdate(backupRecord._id, {
            status: "failed",
            updatedAt: new Date(),
            error: error.message
          });
        }

        // STEP 5: Emit socket event for failure
        const io = req.app.get('io');
        if (io) {
          io.to(userId).emit("backup:failed", {
            backupId: backupRecord?._id,
            siteId: siteId,
            error: error.message,
            timestamp: new Date().toISOString(),
            message: "Backup failed"
          });
          logger.info(`Socket event emitted: backup:failed for user: ${userId}`);
        }
      }
    });

  } catch (error) {
    logger.error('Error starting backup:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to start backup',
      details: error.message 
    });
  }
};

/**
 * Receive manifest from backup-agent
 */
export const receiveManifest = async (req, res) => {
  try {
    console.log("Incoming manifest:", req.body);
    console.log("Headers:", req.headers);
    
    const {
      projectId,
      projectName,
      projectPath,
      userId,
      timestamp,
      backupConfig,
      backupId,
      filesCount,
      totalSize,
      hash,
      agentId
    } = req.body;
    
    // Validate required fields
    if (!projectId || !projectPath || !userId) {
      console.log("Missing required fields:", { projectId, projectPath, userId });
      return res.status(400).json({
        success: false,
        error: "Missing required manifest fields: projectId, projectPath, userId"
      });
    }

    console.log(`Received manifest for project: ${projectId}, backup: ${backupId || 'unknown'}`);
    
    // STEP 5: Update backup status to completed when manifest is received
    if (backupId) {
      try {
        await Backup.findOneAndUpdate(
          { 
            projectId: projectId,
            status: "running"
          },
          {
            $set: {
              backupId: backupId,
              status: "completed",
              completedAt: new Date(),
              updatedAt: new Date(),
              manifestPath: projectPath,
              stats: {
                totalFiles: filesCount || 0,
                totalSize: totalSize || 0,
                compressionRatio: 0.8 // Default compression ratio
              }
            }
          },
          { sort: { createdAt: -1 } }
        );
        logger.info(`Backup status updated to completed for project: ${projectId}, backupId: ${backupId}`);
      } catch (updateError) {
        logger.error('Failed to update backup status to completed:', updateError);
        // Don't fail response - continue
      }
    }
    
    // Store the manifest data (TODO: Enhance with full database storage)
    // await Backup.create({
    //   projectId,
    //   projectName,
    //   projectPath,
    //   userId,
    //   backupConfig,
    //   timestamp,
    //   backupId,
    //   filesCount,
    //   totalSize,
    //   hash,
    //   agentId
    // });
    
    res.json({
      success: true,
      message: "Manifest stored successfully",
      data: {
        projectId,
        backupId: backupId || 'unknown',
        timestamp: timestamp || new Date().toISOString(),
        filesCount: filesCount || 0,
        totalSize: totalSize || 0
      }
    });
    
  } catch (error) {
    console.error("Error receiving manifest:", error);
    logger.error('Error receiving manifest:', error);
    res.status(500).json({
      success: false,
      error: "Failed to process manifest",
      details: error.message
    });
  }
};
export const getBackups = async (req, res) => {
  try {
    const { site } = req.params;
    if (!site) {
      return res.status(400).json({ 
        success: false,
        error: 'Site identifier is required' 
      });
    }

    logger.info(`Retrieving backup list for site: ${site}`);

    // Use Backup-Agent service for backup listing
    const result = await backupAgentService.getBackupList(site);

    if (result.success) {
      logger.info(`Backup list retrieved successfully for site: ${site}`);
      return res.json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } else {
      logger.error(`Failed to retrieve backup list for site: ${site}`, result);
      return res.status(500).json({
        success: false,
        error: result.message,
        details: result,
      });
    }
  } catch (error) {
    logger.error('Error listing backups:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to list backups',
      details: error.message 
    });
  }
};

/**
 * Delete a specific backup using Backup-Agent
 */
export const removeBackup = async (req, res) => {
  try {
    const { site, id } = req.params;
    
    if (!site || !id) {
      return res.status(400).json({ 
        success: false,
        error: 'Site identifier and backup ID are required' 
      });
    }

    logger.info(`Deleting backup ${id} for site: ${site}`);

    // Use Backup-Agent service for backup deletion
    const result = await backupAgentService.deleteBackup(site, id);

    if (result.success) {
      logger.info(`Backup ${id} deleted successfully for site: ${site}`);
      return res.json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } else {
      logger.error(`Failed to delete backup ${id} for site: ${site}`, result);
      return res.status(500).json({
        success: false,
        error: result.message,
        details: result,
      });
    }
  } catch (error) {
    logger.error('Error deleting backup:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to delete backup',
      details: error.message 
    });
  }
};

/**
 * Get latest stable backup for a site using Backup-Agent
 */
export const getLatestStableBackup = async (req, res) => {
  try {
    const { site } = req.params;
    
    if (!site) {
      return res.status(400).json({ 
        success: false,
        error: 'Site identifier is required' 
      });
    }

    logger.info(`Retrieving latest stable backup for site: ${site}`);

    // Use Backup-Agent service to get latest stable backup
    const result = await backupAgentService.getLatestStableBackup(site);

    if (result.success) {
      logger.info(`Latest stable backup retrieved successfully for site: ${site}`);
      return res.json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } else {
      if (result.error === 'NO_STABLE_BACKUP') {
        return res.status(404).json({
          success: false,
          error: result.message,
          details: result,
        });
      }
      
      logger.error(`Failed to retrieve latest stable backup for site: ${site}`, result);
      return res.status(500).json({
        success: false,
        error: result.message,
        details: result,
      });
    }
  } catch (error) {
    logger.error('Error retrieving latest stable backup:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve latest stable backup',
      details: error.message 
    });
  }
};

/**
 * Check Backup-Agent health
 */
export const healthCheck = async (req, res) => {
  try {
    logger.info('Checking Backup-Agent health');
    
    const result = await backupAgentService.healthCheck();

    if (result.success) {
      return res.json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } else {
      return res.status(503).json({
        success: false,
        error: result.message,
        details: result,
      });
    }
  } catch (error) {
    logger.error('Error checking Backup-Agent health:', error);
    res.status(503).json({ 
      success: false,
      error: 'Failed to check Backup-Agent health',
      details: error.message 
    });
  }
};

/**
 * Get backup status for a project (STEP 8: Optional polling endpoint)
 */
export const getBackupStatus = async (req, res) => {
  try {
    const { projectId } = req.params;
    
    if (!projectId) {
      return res.status(400).json({ 
        success: false,
        error: 'Project ID is required' 
      });
    }

    logger.info(`Retrieving backup status for project: ${projectId}`);

    // Find the latest backup for this project
    const latestBackup = await Backup.findOne({ projectId })
      .sort({ createdAt: -1 })
      .limit(1);

    if (!latestBackup) {
      return res.status(404).json({
        success: false,
        error: 'No backups found for this project'
      });
    }

    res.json({
      success: true,
      data: {
        backupId: latestBackup._id,
        status: latestBackup.status,
        createdAt: latestBackup.createdAt,
        updatedAt: latestBackup.updatedAt,
        completedAt: latestBackup.completedAt,
        stats: latestBackup.stats
      }
    });

  } catch (error) {
    logger.error('Error retrieving backup status:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve backup status',
      details: error.message 
    });
  }
};

/**
 * Restore from a backup using Backup-Agent
 */
export const restoreBackup = async (req, res) => {
  try {
    console.log("Incoming restore request:", req.body);
    console.log("Authenticated user for restore:", req.user);
    
    const { backupId, siteId, projectPath } = req.body;
    
    // Validate required fields
    if (!backupId || !siteId || !projectPath) {
      return res.status(400).json({ 
        success: false,
        error: 'backupId, siteId, and projectPath are required' 
      });
    }

    // Get userId from authenticated request
    const userId = req.user?.id || req.user?._id;
    
    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }
    
    logger.info(`Starting restore for backup: ${backupId}, site: ${siteId}, user: ${userId}`);

    // STEP 1: Verify backup exists and belongs to user
    // Try to find by backupId first, then by MongoDB _id
    let backupRecord = await Backup.findOne({ backupId: backupId, userId });
    
    // If not found by backupId, try by MongoDB _id (for backward compatibility)
    if (!backupRecord) {
      backupRecord = await Backup.findOne({ _id: backupId, userId });
    }
    
    // If still not found, try to find the latest completed backup for the site
    if (!backupRecord && siteId) {
      backupRecord = await Backup.findOne({ 
        projectId: siteId, 
        userId, 
        status: "completed" 
      }).sort({ createdAt: -1 });
    }
    
    if (!backupRecord) {
      return res.status(404).json({ 
        success: false,
        error: 'Backup not found or access denied' 
      });
    }

    // STEP 2: Immediately return response (NON-BLOCKING)
    const response = {
      success: true,
      message: "Restore started",
      backupId,
      siteId,
      userId
    };

    res.status(200).json(response);

    // STEP 3: Run restore in background using setImmediate
    setImmediate(async () => {
      try {
        logger.info(`Starting background restore for backup: ${backupId}`);
        
        const payload = {
          backupId: backupId,
          siteId: siteId,
          targetPath: projectPath,
          userId: userId,
          restoreConfig: {
            verifyIntegrity: true,
            overwriteExisting: true,
          }
        };

        // Call backup-agent for restore (this will take time)
        const result = await backupAgentService.restoreBackup(payload);
        
        if (result.success) {
          logger.info(`Background restore completed for backup: ${backupId}`);
          
          // Update backup record
          await Backup.findByIdAndUpdate(backupRecord._id, {
            status: "restored",
            restoredAt: new Date(),
            updatedAt: new Date()
          });

          // STEP 4: Emit socket event for real-time notification
          const io = req.app.get('io');
          if (io) {
            io.to(userId).emit("restore:completed", {
              backupId,
              siteId,
              timestamp: new Date().toISOString(),
              message: "Restore completed successfully"
            });
            logger.info(`Socket event emitted: restore:completed for user: ${userId}`);
          }
        } else {
          throw new Error(result.message || 'Restore failed');
        }
        
      } catch (error) {
        logger.error('Background restore failed:', error);
        
        // Update backup record to failed
        await Backup.findByIdAndUpdate(backupRecord._id, {
          status: "restore_failed",
          updatedAt: new Date(),
          error: error.message
        });

        // STEP 4: Emit socket event for failure
        const io = req.app.get('io');
        if (io) {
          io.to(userId).emit("restore:failed", {
            backupId,
            siteId,
            error: error.message,
            timestamp: new Date().toISOString(),
            message: "Restore failed"
          });
          logger.info(`Socket event emitted: restore:failed for user: ${userId}`);
        }
      }
    });

  } catch (error) {
    logger.error('Error starting restore:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to start restore',
      details: error.message 
    });
  }
};

/**
 * Get backup history for authenticated user
 */
export const getBackupHistory = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    logger.info(`Retrieving backup history for user: ${userId}`);

    // Find all backups for this user
    const backups = await Backup.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50); // Limit to last 50 backups

    res.json({
      success: true,
      data: backups,
      count: backups.length
    });

  } catch (error) {
    logger.error('Error retrieving backup history:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve backup history',
      details: error.message 
    });
  }
};

/**
 * Get recovery logs for authenticated user
 */
export const getRecoveryLogs = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    logger.info(`Retrieving recovery logs for user: ${userId}`);

    // For now, return completed backups as recovery logs
    // In a full implementation, this would query a separate RecoveryLogs collection
    const recoveryLogs = await Backup.find({ 
      userId, 
      status: { $in: ['completed', 'failed'] }
    })
      .sort({ updatedAt: -1 })
      .limit(20);

    res.json({
      success: true,
      data: recoveryLogs.map(log => ({
        id: log._id,
        type: log.status === 'completed' ? 'restore' : 'failed_restore',
        timestamp: log.updatedAt || log.createdAt,
        projectId: log.projectId,
        status: log.status,
        details: log.stats || {}
      })),
      count: recoveryLogs.length
    });

  } catch (error) {
    logger.error('Error retrieving recovery logs:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve recovery logs',
      details: error.message 
    });
  }
};

/**
 * Get latest backup for authenticated user from Backup-Agent
 */
export const getLatestBackup = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    logger.info(`Retrieving latest backup from Backup-Agent for user: ${userId}`);

    // Call Backup-Agent API to get all backups
    try {
      const axios = require('axios');
      
      // Get user's first site to use as projectId
      const Site = (await import('../models/siteModel.js')).default;
      const firstSite = await Site.findOne({ userId });
      
      if (!firstSite) {
        return res.json({ 
          message: "No sites found for user",
          data: null 
        });
      }

      const response = await axios.get(`http://localhost:5001/backup?projectId=${firstSite._id}`, {
        timeout: 10000, // 10 second timeout
      });

      // Extract backups from response (handle different response formats)
      const backups = response.data.backups || response.data.data || [];

      if (!backups.length) {
        return res.json({ 
          success: true,
          message: "No backups found",
          data: null 
        });
      }

      // Sort backups by creation time and get the latest one
      const latestBackup = backups.sort(
        (a, b) => new Date(b.createdAt || b.timestamp) - new Date(a.createdAt || a.timestamp)
      )[0];

      // Ensure we have valid timestamps
      const now = new Date().toISOString();
      const backupCreatedAt = latestBackup.createdAt || latestBackup.timestamp || now;
      const backupCompletedAt = latestBackup.completedAt || latestBackup.timestamp || backupCreatedAt;
      
      // Validate the timestamp format
      const validCreatedAt = new Date(backupCreatedAt).toISOString() === backupCreatedAt ? backupCreatedAt : now;
      const validCompletedAt = new Date(backupCompletedAt).toISOString() === backupCompletedAt ? backupCompletedAt : validCreatedAt;

      // Transform the backup data to match expected format
      res.json({
        success: true,
        data: {
          backupId: latestBackup.backupId || latestBackup.id || 'unknown',
          createdAt: validCreatedAt,
          completedAt: validCompletedAt,
          backupType: latestBackup.backupType || 'manual',
          status: latestBackup.status || 'success',
          stats: latestBackup.stats || {}
        }
      });

    } catch (axiosError) {
      logger.error('Backup-Agent not reachable:', axiosError.message);
      
      // Fallback: Try to get from database if Backup-Agent is not available
      logger.info('Fallback: Trying database for backup information');
      
      const latestBackup = await Backup.findOne({ 
        userId, 
        status: "completed" 
      })
        .sort({ createdAt: -1 })
        .limit(1);

      if (!latestBackup) {
        return res.json({ 
          success: true,
          message: "No backups found",
          data: null 
        });
      }

      res.json({
        success: true,
        data: {
          backupId: latestBackup._id,
          createdAt: latestBackup.createdAt,
          completedAt: latestBackup.completedAt,
          backupType: latestBackup.backupType,
          status: latestBackup.status,
          stats: latestBackup.stats
        }
      });
    }

  } catch (error) {
    logger.error('Error retrieving latest backup:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to retrieve latest backup',
      details: error.message 
    });
  }
};

/**
 * Trigger automatic backup manually (for testing)
 */
export const triggerAutoBackup = async (req, res) => {
  try {
    const result = await runAutoBackup();
    res.json({ 
      success: true,
      message: 'Automatic backup triggered successfully', 
      data: result 
    });
  } catch (error) {
    logger.error('Error triggering auto backup:', error);
    res.status(500).json({ 
      success: false,
      error: 'Failed to trigger automatic backup',
      details: error.message 
    });
  }
};
