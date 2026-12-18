// controllers/restoreController.js
import fs from 'fs';
import path from 'path';
import { restoreWebsite } from "../services/restoreService.js";
import backupAgentService from '../services/backupAgentService.js';
import { createLogger } from '../services/logger.js';

const logger = createLogger('restore-controller');

/**
 * Get the latest backup ID from manifest files for a specific project
 * @param {string} projectId - The project ID to filter backups
 * @returns {string|null} Latest backup ID or null if no manifests found
 */
function getLatestBackupId(projectId) {
  try {
    // Resolve correct path: Backend runs from ADAR/Backend, manifests are at ADAR/backup-agent/manifests
    const manifestDir = path.resolve(process.cwd(), '..', 'backup-agent', 'manifests');
    
    logger.info(`Looking for manifests in: ${manifestDir} for project: ${projectId}`);
    
    if (!fs.existsSync(manifestDir)) {
      logger.warn(`Manifest directory not found: ${manifestDir}`);
      return null;
    }

    const manifests = fs.readdirSync(manifestDir)
      .filter(file => file.endsWith('_manifest.json'));

    if (manifests.length === 0) {
      logger.warn('No manifest files found');
      return null;
    }

    // Read and filter manifests by projectId
    let projectManifests = [];
    for (const file of manifests) {
      try {
        const manifestPath = path.join(manifestDir, file);
        const manifestData = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        
        if (manifestData.projectId === projectId) {
          projectManifests.push({
            file,
            backupId: manifestData.backupId,
            timestamp: manifestData.timestamp
          });
        }
      } catch (error) {
        logger.warn(`Error reading manifest ${file}:`, error.message);
      }
    }

    if (projectManifests.length === 0) {
      logger.warn(`No manifests found for project: ${projectId}`);
      return null;
    }

    // Sort by timestamp, newest first
    const latestManifest = projectManifests
      .sort((a, b) => b.timestamp - a.timestamp)[0];

    logger.info(`Latest backup ID for project ${projectId}: ${latestManifest.backupId} (file: ${latestManifest.file})`);
    
    return latestManifest.backupId;
  } catch (error) {
    logger.error('Error getting latest backup ID:', error.message);
    return null;
  }
}

/**
 * POST /api/restore/latest-stable
 * Body: { siteId: "..." }
 * Restore latest stable backup using Backup-Agent
 */
export const restoreLatestStableController = async (req, res) => {
  try {
    const { siteId } = req.body;

    if (!siteId) {
      return res.status(400).json({ 
        success: false,
        error: "siteId is required" 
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

    logger.info(`Restoring latest stable backup for site: ${siteId}, user: ${userId}`);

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

    // STEP 2: Get latest backup ID from manifest files for this project
    const backupId = getLatestBackupId(siteId);
    
    if (!backupId) {
      return res.status(404).json({
        success: false,
        error: 'No backups found. Cannot restore.'
      });
    }

    logger.info(`Using backup ID for restore: ${backupId}`);

    // STEP 3: Use Backup-Agent service for restore with real backup ID
    const result = await backupAgentService.restoreBackup({
      projectId: siteId,
      backupId: backupId,
      targetPath: site.projectPath,
      recoveryType: 'manual'
    });

    if (result.success) {
      logger.info(`Restore initiated successfully for site: ${siteId} with backup: ${backupId}`);
      return res.json({
        success: true,
        message: result.message,
        data: result.data,
      });
    } else {
      logger.error(`Restore failed for site: ${siteId}`, result);
      return res.status(500).json({
        success: false,
        error: result.message,
        details: result,
      });
    }
  } catch (error) {
    logger.error("Restore controller error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error",
      details: error.message 
    });
  }
};
