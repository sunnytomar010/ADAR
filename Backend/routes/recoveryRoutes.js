import express from 'express';
import mongoose from 'mongoose';
import { createLogger } from '../services/logger.js';
import automatedRecoveryService from '../services/automatedRecoveryService.js';
import Site from '../models/siteModel.js';
import { normalizeUrl } from '../utils/urlUtils.js';

const router = express.Router();
const logger = createLogger('recovery-routes');

/**
 * Find site by normalized URL matching
 * @param {string} incomingSiteUrl - Incoming site URL
 * @returns {Promise<Object>} - Matched site document
 */
async function findSiteByNormalizedUrl(incomingSiteUrl) {
  try {
    const incomingSite = normalizeUrl(incomingSiteUrl);
    
    logger.info('Site matching process:', {
      incomingSite: incomingSiteUrl,
      normalizedIncoming: incomingSite
    });
    
    // Get all sites for matching
    const sites = await Site.find();
    
    // Find matching site by normalized URL
    const matchedSite = sites.find(site => {
      const normalizedStoredUrl = normalizeUrl(site.site);
      const isMatch = normalizedStoredUrl === incomingSite;
      
      if (isMatch) {
        logger.info('Site match found:', {
          storedSite: site.site,
          normalizedStored: normalizedStoredUrl,
          incomingSite: incomingSiteUrl,
          normalizedIncoming: incomingSite,
          projectId: site._id.toString()
        });
      }
      
      return isMatch;
    });
    
    if (!matchedSite) {
      logger.error('Site not registered:', {
        incomingSite: incomingSiteUrl,
        normalizedIncoming: incomingSite,
        availableSites: sites.map(s => ({
          site: s.site,
          normalized: normalizeUrl(s.site),
          projectId: s._id.toString()
        }))
      });
      throw new Error(`Site not registered: ${incomingSiteUrl}`);
    }
    
    return matchedSite;
  } catch (error) {
    logger.error('Site matching failed:', error);
    throw error;
  }
}

/**
 * POST /api/recovery/trigger
 * Trigger automated recovery for a compromised website
 */
router.post('/trigger', async (req, res) => {
  let site = null;
  
  try {
    const { siteId, reason, trigger } = req.body;
    
    logger.info(`Recovery trigger request:`, { siteId, reason, trigger });
    
    // Check if siteId is a URL (for URL-based recovery)
    if (siteId && (siteId.startsWith('http://') || siteId.startsWith('https://'))) {
      logger.info('URL-based recovery detected, using normalized matching');
      
      // Use normalized URL matching to find the correct site
      site = await findSiteByNormalizedUrl(siteId);
      
      // Use the correct projectId from matched site
      const correctProjectId = site._id.toString();
      
      logger.info('URL-based recovery site matched:', {
        incomingUrl: siteId,
        matchedSite: site.site,
        projectId: correctProjectId,
        projectPath: site.projectPath
      });
      
      // Trigger recovery with correct projectId
      const result = await automatedRecoveryService.recoveryByUrl(site.site, reason || 'url_based_recovery');
      
      res.json({
        success: true,
        message: 'Recovery initiated successfully',
        data: {
          siteId: correctProjectId,
          siteUrl: site.site,
          projectPath: site.projectPath,
          recoveryId: result.recoveryId,
          timestamp: new Date().toISOString()
        }
      });
      
    } else {
      // Original ID-based recovery logic
      logger.info('ID-based recovery detected');
      
      if (!siteId) {
        return res.status(400).json({
          success: false,
          error: 'siteId is required'
        });
      }

      // Try to find by ObjectId first
      if (mongoose.Types.ObjectId.isValid(siteId)) {
        site = await Site.findById(siteId);
      }
      
      // If not found, try to find by site name (for backward compatibility)
      if (!site) {
        site = await Site.findOne({ siteName: siteId });
      }
      
      if (!site) {
        return res.status(404).json({
          success: false,
          error: 'Site not found',
          details: `No site found with ID: ${siteId}`
        });
      }

      logger.info('ID-based recovery site found:', {
        siteId: siteId,
        matchedSite: site.site,
        projectId: site._id.toString(),
        projectPath: site.projectPath
      });

      // Trigger recovery
      const result = await automatedRecoveryService.manualRecovery(site._id, reason || 'manual_trigger');
      
      res.json({
        success: true,
        message: 'Recovery initiated successfully',
        data: {
          siteId: site._id,
          siteName: site.siteName,
          siteUrl: site.site,
          projectPath: site.projectPath,
          recoveryId: result.recoveryId,
          timestamp: new Date().toISOString()
        }
      });
    }

  } catch (error) {
    logger.error('Error triggering recovery:', error);
    
    // Emit recovery failed event
    const io = req.app.get('io');
    if (io && site && site.userId) {
      io.to(site.userId).emit('recovery_failed', {
        message: 'Automated recovery failed to start',
        error: error.message,
        siteId: site._id,
        siteName: site.siteName,
        timestamp: new Date().toISOString()
      });
    }

    res.status(500).json({
      success: false,
      error: 'Failed to trigger recovery',
      details: error.message
    });
  }
});

/**
 * GET /api/recovery/status
 * Allow the monitor or frontend to check recovery progress
 */
router.get('/status', async (req, res) => {
  try {
    const { siteId } = req.query;
    
    // Get current recovery status
    const recoveryStatus = automatedRecoveryService.getRecoveryStatus();
    
    // If siteId is provided, filter recovery history for that site
    let filteredHistory = recoveryStatus.recoveryHistory;
    if (siteId) {
      filteredHistory = recoveryStatus.recoveryHistory.filter(event => 
        event.threatData?.siteId === siteId || 
        event.trigger?.includes(siteId)
      );
    }

    // Get latest recovery for the site if requested
    let latestRecovery = null;
    if (siteId && filteredHistory.length > 0) {
      latestRecovery = filteredHistory[filteredHistory.length - 1];
    }

    const response = {
      success: true,
      status: recoveryStatus.isRecovering ? 'running' : 'idle',
      isRecovering: recoveryStatus.isRecovering,
      lastRecoveryTime: recoveryStatus.lastRecoveryTime,
      recoveryHistory: filteredHistory.slice(-10), // Last 10 events
      totalRecoveryEvents: recoveryStatus.recoveryHistory.length,
      preventRestoreLoops: recoveryStatus.preventRestoreLoops,
      timestamp: new Date().toISOString()
    };

    // Add site-specific information if siteId is provided
    if (siteId) {
      response.siteId = siteId;
      response.latestRecovery = latestRecovery;
      response.siteRecoveryCount = filteredHistory.length;
    }

    // Add current recovery lock information
    if (recoveryStatus.recoveryLock) {
      response.currentRecovery = {
        requestId: recoveryStatus.recoveryLock.requestId,
        trigger: recoveryStatus.recoveryLock.trigger,
        startTime: recoveryStatus.recoveryLock.startTime,
        duration: Date.now() - recoveryStatus.recoveryLock.startTime
      };
    }

    res.json(response);

  } catch (error) {
    logger.error('Error getting recovery status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get recovery status',
      details: error.message
    });
  }
});

/**
 * GET /api/recovery/history
 * Get detailed recovery history
 */
router.get('/history', async (req, res) => {
  try {
    const { limit = 20, siteId } = req.query;
    
    const recoveryStatus = automatedRecoveryService.getRecoveryStatus();
    let history = recoveryStatus.recoveryHistory;

    // Filter by site if requested
    if (siteId) {
      history = history.filter(event => 
        event.threatData?.siteId === siteId || 
        event.trigger?.includes(siteId)
      );
    }

    // Sort by timestamp (newest first) and limit
    const sortedHistory = history
      .sort((a, b) => new Date(b.startTime || b.timestamp) - new Date(a.startTime || a.timestamp))
      .slice(0, parseInt(limit));

    res.json({
      success: true,
      history: sortedHistory,
      total: history.length,
      filtered: siteId ? history.length : recoveryStatus.recoveryHistory.length
    });

  } catch (error) {
    logger.error('Error getting recovery history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get recovery history',
      details: error.message
    });
  }
});

/**
 * POST /api/recovery/clear-history
 * Clear recovery history (for maintenance purposes)
 */
router.post('/clear-history', async (req, res) => {
  try {
    automatedRecoveryService.clearRecoveryHistory();
    
    logger.info('Recovery history cleared via API');
    
    res.json({
      success: true,
      message: 'Recovery history cleared successfully'
    });

  } catch (error) {
    logger.error('Error clearing recovery history:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to clear recovery history',
      details: error.message
    });
  }
});

/**
 * GET /api/recovery/state
 * Check if a specific site is currently recovering
 */
router.get('/state', (req, res) => {
  try {
    const { siteId } = req.query;
    
    if (!siteId) {
      return res.status(400).json({
        success: false,
        error: 'siteId parameter is required'
      });
    }

    const isRecovering = automatedRecoveryService.getRecoveryState(siteId);
    
    res.json({
      success: true,
      siteId,
      isRecovering,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    logger.error('Error checking recovery state:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to check recovery state',
      details: error.message
    });
  }
});

/**
 * GET /api/recovery/health
 * Health check for recovery service
 */
router.get('/health', (req, res) => {
  const recoveryStatus = automatedRecoveryService.getRecoveryStatus();
  
  res.json({
    success: true,
    message: 'Recovery service is healthy',
    status: recoveryStatus.isRecovering ? 'running' : 'idle',
    lastRecoveryTime: recoveryStatus.lastRecoveryTime,
    totalRecoveryEvents: recoveryStatus.recoveryHistory.length,
    timestamp: new Date().toISOString()
  });
});

/**
 * GET /api/recovery/debug/backups
 * Debug API to verify backup mapping
 */
router.get('/debug/backups', async (req, res) => {
  try {
    logger.info('Debug backup mapping requested');
    
    const debugInfo = await automatedRecoveryService.debugBackupMapping();
    
    res.json(debugInfo);
  } catch (error) {
    logger.error('Debug backup mapping failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get debug backup information',
      details: error.message
    });
  }
});

/**
 * POST /api/recovery/force-backup
 * Force re-create backup after site change
 */
router.post('/force-backup', async (req, res) => {
  try {
    const { siteId } = req.body;
    
    if (!siteId) {
      return res.status(400).json({
        success: false,
        error: 'siteId is required'
      });
    }
    
    logger.info(`Force backup creation requested for site: ${siteId}`);
    
    const result = await automatedRecoveryService.forceBackupCreation(siteId);
    
    res.json(result);
  } catch (error) {
    logger.error('Force backup creation failed:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to force backup creation',
      details: error.message
    });
  }
});

export default router;
