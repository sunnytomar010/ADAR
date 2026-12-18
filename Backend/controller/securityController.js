import { createLogger } from '../services/logger.js';
import { createBackup } from './backupController.js';
import { getLatestStableBackup } from './backupController.js';
import { restoreBackup } from './backupController.js';
import Site from '../models/siteModel.js';
import Backup from '../models/backupModel.js';
import backupAgentService from '../services/backupAgentService.js';

const logger = createLogger('security-controller');

/**
 * Handle threat detection from Monitor service
 * POST /api/security/threat-detected
 */
export const handleThreatDetected = async (req, res) => {
  try {
    const { siteId, severity, threatType, timestamp } = req.body;
    
    logger.info(`Threat detected for site: ${siteId}, severity: ${severity}, type: ${threatType}`);
    
    // Validate required fields
    if (!siteId || !severity || !threatType) {
      return res.status(400).json({
        success: false,
        error: 'siteId, severity, and threatType are required'
      });
    }

    // Get site information
    const site = await Site.findById(siteId);
    if (!site) {
      return res.status(404).json({
        success: false,
        error: 'Site not found'
      });
    }

    // Check if auto-recovery is enabled
    if (!site.autoRecovery) {
      logger.info(`Auto-recovery disabled for site: ${siteId}`);
      return res.json({
        success: true,
        action: 'logged_only',
        message: 'Threat logged but auto-recovery is disabled'
      });
    }

    // Risk analysis - only trigger for critical severity
    if (severity !== 'critical') {
      logger.info(`Threat severity ${severity} not critical enough for AutoHeal`);
      return res.json({
        success: true,
        action: 'logged_only',
        message: 'Threat logged but severity not critical enough for AutoHeal'
      });
    }

    // Trigger AutoHeal workflow
    const autoHealResult = await triggerAutoHealWorkflow(site, {
      threatType,
      severity,
      timestamp: timestamp || new Date().toISOString()
    });

    res.json({
      success: true,
      action: 'autoheal_triggered',
      message: 'AutoHeal workflow triggered',
      data: autoHealResult
    });

  } catch (error) {
    logger.error('Error handling threat detection:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process threat detection',
      details: error.message
    });
  }
};

/**
 * Complete AutoHeal workflow
 */
export const triggerAutoHealWorkflow = async (site, threatInfo) => {
  const { siteId, projectPath, userId } = site;
  const { threatType, severity, timestamp } = threatInfo;
  
  try {
    logger.info(`Starting AutoHeal workflow for site: ${siteId}`);

    // STEP 1: Create emergency backup of compromised system
    logger.info('Step 1: Creating emergency backup of compromised system');
    const emergencyBackup = await createEmergencyBackup(site, threatInfo);
    
    // STEP 2: Find latest stable backup
    logger.info('Step 2: Finding latest stable backup');
    const stableBackup = await findLatestStableBackup(siteId);
    
    if (!stableBackup) {
      throw new Error('No stable backup found for recovery');
    }

    // STEP 3: Restore from stable backup
    logger.info('Step 3: Restoring from stable backup');
    const restoreResult = await restoreFromBackup(site, stableBackup);

    // STEP 4: Update site configuration
    logger.info('Step 4: Updating site configuration');
    await updateSiteConfiguration(site, stableBackup);

    // STEP 5: Log recovery event
    logger.info('Step 5: Logging recovery event');
    await logRecoveryEvent(site, stableBackup, threatInfo);

    // STEP 6: Notify user
    logger.info('Step 6: Notifying user');
    await notifyUser(site, stableBackup, threatInfo);

    logger.info(`AutoHeal workflow completed for site: ${siteId}`);

    return {
      success: true,
      emergencyBackupId: emergencyBackup.backupId,
      stableBackupId: stableBackup.backupId,
      restoreResult,
      timestamp: new Date().toISOString()
    };

  } catch (error) {
    logger.error('AutoHeal workflow failed:', error);
    throw error;
  }
};

/**
 * Create emergency backup of compromised system
 */
async function createEmergencyBackup(site, threatInfo) {
  try {
    const backupRequest = {
      siteId: site._id,
      projectPath: site.projectPath,
      userId: site.userId,
      type: 'emergency'
    };

    // Create backup record
    const backupRecord = await Backup.create({
      projectId: site._id,
      userId: site.userId,
      status: "running",
      backupPath: site.projectPath,
      backupType: 'emergency',
      threatInfo: threatInfo,
      createdAt: new Date()
    });

    // Trigger backup in background
    setImmediate(async () => {
      try {
        const payload = {
          projectPath: site.projectPath,
          projectId: site._id,
          userId: site.userId,
          backupConfig: {
            incremental: false,
            compression: true,
            encryption: true,
            emergency: true
          }
        };

        const result = await backupAgentService.createBackup(payload);
        
        if (result.success) {
          await Backup.findByIdAndUpdate(backupRecord._id, {
            status: "completed",
            completedAt: new Date(),
            updatedAt: new Date(),
            stats: result.stats || {}
          });
        } else {
          throw new Error(result.message || 'Emergency backup failed');
        }
      } catch (error) {
        logger.error('Emergency backup failed:', error);
        await Backup.findByIdAndUpdate(backupRecord._id, {
          status: "failed",
          updatedAt: new Date(),
          error: error.message
        });
      }
    });

    return backupRecord;

  } catch (error) {
    logger.error('Failed to create emergency backup:', error);
    throw error;
  }
}

/**
 * Find latest stable backup
 */
async function findLatestStableBackup(siteId) {
  try {
    const stableBackup = await Backup.findOne({
      projectId: siteId,
      status: "completed",
      backupType: { $ne: 'emergency' }
    })
    .sort({ createdAt: -1 })
    .limit(1);

    return stableBackup;

  } catch (error) {
    logger.error('Failed to find stable backup:', error);
    throw error;
  }
}

/**
 * Restore from backup
 */
async function restoreFromBackup(site, backup) {
  try {
    const restorePath = site.projectPath;
    const restoredSystemPath = `${restorePath}/restored-system`;

    const restoreRequest = {
      backupId: backup.backupId || backup._id,
      siteId: site._id,
      projectPath: restoredSystemPath,
      userId: site.userId,
      restoreConfig: {
        verifyIntegrity: true,
        overwriteExisting: true,
        recoveryType: 'autoheal'
      }
    };

    // Call restore controller
    const result = await restoreBackup(
      { body: restoreRequest, user: { id: site.userId }, app: { get: () => ({}) } },
      { json: (data) => data, status: () => ({ json: (data) => data }) }
    );

    return result;

  } catch (error) {
    logger.error('Failed to restore from backup:', error);
    throw error;
  }
}

/**
 * Update site configuration
 */
async function updateSiteConfiguration(site, backup) {
  try {
    // Update site to use restored system
    const restoredSystemPath = `${site.projectPath}/restored-system`;
    
    await Site.findByIdAndUpdate(site._id, {
      activeDeployment: 'restored-system',
      lastAutoHeal: {
        timestamp: new Date(),
        backupId: backup.backupId || backup._id,
        threatType: 'critical_attack'
      }
    });

    logger.info(`Site configuration updated for ${site._id}`);

  } catch (error) {
    logger.error('Failed to update site configuration:', error);
    throw error;
  }
}

/**
 * Log recovery event
 */
async function logRecoveryEvent(site, backup, threatInfo) {
  try {
    const recoveryLog = {
      siteId: site._id,
      backupId: backup.backupId || backup._id,
      action: 'autoheal_restore',
      threatInfo: threatInfo,
      timestamp: new Date(),
      userId: site.userId
    };

    // Store in recovery_logs collection (create if not exists)
    // For now, store in backup record as metadata
    await Backup.findByIdAndUpdate(backup._id, {
      $push: {
        recoveryLogs: recoveryLog
      }
    });

    logger.info(`Recovery event logged for site: ${site._id}`);

  } catch (error) {
    logger.error('Failed to log recovery event:', error);
    // Don't throw - logging failure shouldn't break the workflow
  }
}

/**
 * Notify user via WebSocket
 */
async function notifyUser(site, backup, threatInfo) {
  try {
    const io = global.io; // Assuming socket.io is attached to app
    
    if (io) {
      io.to(site.userId.toString()).emit('autoheal:triggered', {
        siteId: site._id,
        siteName: site.siteName,
        backupId: backup.backupId || backup._id,
        threatType: threatInfo.threatType,
        severity: threatInfo.severity,
        timestamp: new Date().toISOString(),
        message: 'AutoHeal activated. System restored to a safe backup.'
      });

      logger.info(`User notified about AutoHeal for site: ${site._id}`);
    }

  } catch (error) {
    logger.error('Failed to notify user:', error);
    // Don't throw - notification failure shouldn't break the workflow
  }
}
