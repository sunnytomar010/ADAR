// Threat Response API Routes for ADAR System

import express from 'express';
import threatResponseEngine from '../services/threatResponseEngine.js';
import automatedRecoveryService from '../services/automatedRecoveryService.js';
import monitorIntegrationService from '../services/monitorIntegrationService.js';
import ThreatResponseMiddleware from '../middlewares/threatResponseMiddleware.js';
import { createLogger } from '../services/logger.js';
import ThreatLog from '../models/ThreatLog.js';

const router = express.Router();
const logger = createLogger('threat-response-routes');

// Initialize middleware (will be set in server.js)
let threatMiddleware = null;

// Set middleware instance (called from server.js)
export const setThreatMiddlewareInstance = (middleware) => {
  threatMiddleware = middleware;
};

// Get threat response status
router.get('/status', async (req, res) => {
  try {
    const threatEngineStatus = threatResponseEngine.getStatus();
    const recoveryStatus = automatedRecoveryService.getRecoveryStatus();
    const monitorStatus = await monitorIntegrationService.healthCheck();

    res.json({
      threatResponseEngine: threatEngineStatus,
      automatedRecovery: recoveryStatus,
      monitorIntegration: monitorStatus,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Error getting threat response status:', error);
    res.status(500).json({ error: 'Failed to get status' });
  }
});

// Manual threat trigger (for testing)
router.post('/trigger-threat', async (req, res) => {
  try {
    const threatData = {
      siteId: req.body.siteId,
      ip: req.body.ip || req.ip,
      type: req.body.type,
      severity: req.body.severity || 'Medium',
      payload: req.body.payload,
      timestamp: new Date(),
      source: 'manual'
    };

    const response = await threatResponseEngine.processThreat(threatData);
    
    logger.info('Manual threat triggered:', { threatData, response });
    
    res.json({
      success: true,
      threat: threatData,
      response: response
    });
  } catch (error) {
    logger.error('Error triggering manual threat:', error);
    res.status(500).json({ error: 'Failed to trigger threat' });
  }
});

// Get recent threat logs with response data
router.get('/threats', async (req, res) => {
  try {
    const { 
      siteId, 
      severity, 
      limit = 50, 
      offset = 0,
      startDate,
      endDate 
    } = req.query;

    const query = {};
    
    if (siteId) query.siteId = siteId;
    if (severity) query.severity = severity;
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }

    const threats = await ThreatLog.find(query)
      .populate('siteId', 'name domain')
      .sort({ createdAt: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(offset));

    const total = await ThreatLog.countDocuments(query);

    res.json({
      threats,
      pagination: {
        total,
        limit: parseInt(limit),
        offset: parseInt(offset),
        hasMore: total > (parseInt(offset) + parseInt(limit))
      }
    });
  } catch (error) {
    logger.error('Error getting threats:', error);
    res.status(500).json({ error: 'Failed to get threats' });
  }
});

// Get threat statistics
router.get('/statistics', async (req, res) => {
  try {
    const { timeWindow = 86400000 } = req.query; // Default 24 hours
    const cutoff = new Date(Date.now() - parseInt(timeWindow));

    const [
      totalThreats,
      threatsBySeverity,
      threatsByType,
      recentResponses
    ] = await Promise.all([
      ThreatLog.countDocuments({ createdAt: { $gte: cutoff } }),
      
      ThreatLog.aggregate([
        { $match: { createdAt: { $gte: cutoff } } },
        { $group: { _id: '$severity', count: { $sum: 1 } } }
      ]),
      
      ThreatLog.aggregate([
        { $match: { createdAt: { $gte: cutoff } } },
        { $group: { _id: '$type', count: { $sum: 1 } } }
      ]),
      
      ThreatLog.find({ 
        createdAt: { $gte: cutoff },
        actionTaken: { $ne: 'none' }
      }).sort({ createdAt: -1 }).limit(10)
    ]);

    res.json({
      timeWindow: parseInt(timeWindow),
      totalThreats,
      threatsBySeverity: threatsBySeverity.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      threatsByType: threatsByType.reduce((acc, item) => {
        acc[item._id] = item.count;
        return acc;
      }, {}),
      recentResponses,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Error getting threat statistics:', error);
    res.status(500).json({ error: 'Failed to get statistics' });
  }
});

// Get blocked IPs
router.get('/blocked-ips', async (req, res) => {
  try {
    const status = threatResponseEngine.getStatus();
    const blockedIPs = Array.from(status.activeBlocks.entries()).map(([ip, data]) => ({
      ip,
      blockedAt: new Date(data.blockedAt),
      unblockTime: new Date(data.unblockTime),
      severity: data.severity,
      reason: data.reason,
      remainingTime: Math.max(0, data.unblockTime - Date.now())
    }));

    res.json({
      blockedIPs,
      total: blockedIPs.length,
      timestamp: new Date()
    });
  } catch (error) {
    logger.error('Error getting blocked IPs:', error);
    res.status(500).json({ error: 'Failed to get blocked IPs' });
  }
});

// Manual IP block/unblock
router.post('/block-ip', async (req, res) => {
  try {
    const { ip, severity = 'Medium', reason = 'manual' } = req.body;
    
    if (!ip) {
      return res.status(400).json({ error: 'IP address is required' });
    }

    const result = await threatResponseEngine.blockIP(ip, severity);
    
    logger.info(`Manual IP block: ${ip}, severity: ${severity}`);
    
    res.json({
      success: true,
      ip,
      result
    });
  } catch (error) {
    logger.error('Error blocking IP:', error);
    res.status(500).json({ error: 'Failed to block IP' });
  }
});

router.delete('/block-ip/:ip', async (req, res) => {
  try {
    const { ip } = req.params;
    
    // Unblock by removing from active blocks
    const status = threatResponseEngine.getStatus();
    if (status.activeBlocks.has(ip)) {
      status.activeBlocks.delete(ip);
      
      logger.info(`Manual IP unblock: ${ip}`);
      
      res.json({
        success: true,
        ip,
        message: 'IP unblocked successfully'
      });
    } else {
      res.status(404).json({ error: 'IP not found in blocked list' });
    }
  } catch (error) {
    logger.error('Error unblocking IP:', error);
    res.status(500).json({ error: 'Failed to unblock IP' });
  }
});

// Manual recovery trigger
router.post('/recovery', async (req, res) => {
  try {
    const { siteId, reason = 'manual_trigger' } = req.body;
    
    if (!siteId) {
      return res.status(400).json({ error: 'Site ID is required' });
    }

    const result = await automatedRecoveryService.manualRecovery(siteId, reason);
    
    logger.info(`Manual recovery triggered: siteId=${siteId}, reason=${reason}`);
    
    res.json({
      success: true,
      siteId,
      reason,
      result
    });
  } catch (error) {
    logger.error('Error triggering manual recovery:', error);
    res.status(500).json({ error: 'Failed to trigger recovery' });
  }
});

// Get recovery history
router.get('/recovery-history', async (req, res) => {
  try {
    const { limit = 20 } = req.query;
    
    const status = automatedRecoveryService.getRecoveryStatus();
    const history = status.recoveryHistory.slice(-parseInt(limit));
    
    res.json({
      history,
      total: status.recoveryHistory.length,
      isRecovering: status.isRecovering,
      lastRecoveryTime: status.lastRecoveryTime
    });
  } catch (error) {
    logger.error('Error getting recovery history:', error);
    res.status(500).json({ error: 'Failed to get recovery history' });
  }
});

// Monitor integration endpoints
router.get('/monitor/status', async (req, res) => {
  try {
    const status = await monitorIntegrationService.healthCheck();
    res.json(status);
  } catch (error) {
    logger.error('Error getting monitor status:', error);
    res.status(500).json({ error: 'Failed to get monitor status' });
  }
});

router.post('/monitor/subscribe', async (req, res) => {
  try {
    const result = await monitorIntegrationService.subscribeToThreatEvents();
    res.json({
      success: true,
      result
    });
  } catch (error) {
    logger.error('Error subscribing to monitor events:', error);
    res.status(500).json({ error: 'Failed to subscribe to monitor events' });
  }
});

router.get('/monitor/analytics', async (req, res) => {
  try {
    const { timeWindow = 3600000 } = req.query;
    const analytics = await monitorIntegrationService.getThreatAnalytics(parseInt(timeWindow));
    res.json(analytics);
  } catch (error) {
    logger.error('Error getting monitor analytics:', error);
    res.status(500).json({ error: 'Failed to get monitor analytics' });
  }
});

router.post('/monitor/retrain', async (req, res) => {
  try {
    const { reason = 'manual_request' } = req.body;
    const result = await monitorIntegrationService.requestModelRetraining(reason);
    res.json({
      success: true,
      result
    });
  } catch (error) {
    logger.error('Error requesting model retraining:', error);
    res.status(500).json({ error: 'Failed to request model retraining' });
  }
});

// Webhook endpoint for Monitor service
router.post('/monitor-webhook', async (req, res) => {
  try {
    if (!threatMiddleware) {
      return res.status(503).json({ error: 'Threat middleware not initialized' });
    }
    
    await threatMiddleware.handleMonitorWebhook(req, res);
  } catch (error) {
    logger.error('Error handling monitor webhook:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
});

// Send threat feedback to Monitor
router.post('/feedback/:threatId', async (req, res) => {
  try {
    const { threatId } = req.params;
    const { feedback } = req.body;
    
    if (!feedback) {
      return res.status(400).json({ error: 'Feedback is required' });
    }

    const result = await monitorIntegrationService.sendThreatFeedback(threatId, feedback);
    
    logger.info(`Threat feedback sent: threatId=${threatId}, feedback=${feedback}`);
    
    res.json({
      success: true,
      threatId,
      feedback,
      result
    });
  } catch (error) {
    logger.error('Error sending threat feedback:', error);
    res.status(500).json({ error: 'Failed to send threat feedback' });
  }
});

// Get threat response configuration
router.get('/config', async (req, res) => {
  try {
    const threatEngineStatus = threatResponseEngine.getStatus();
    
    res.json({
      thresholds: threatEngineStatus.thresholds,
      features: {
        automatedResponse: true,
        automatedRecovery: true,
        monitorIntegration: true,
        ipBlocking: true,
        rateLimiting: true,
        credentialRotation: true
      },
      version: '1.0.0'
    });
  } catch (error) {
    logger.error('Error getting threat response config:', error);
    res.status(500).json({ error: 'Failed to get configuration' });
  }
});

// Update threat response configuration
router.put('/config', async (req, res) => {
  try {
    const { thresholds } = req.body;
    
    if (thresholds) {
      // Update thresholds in threat response engine
      Object.assign(threatResponseEngine.thresholds, thresholds);
      logger.info('Threat response thresholds updated:', thresholds);
    }
    
    res.json({
      success: true,
      message: 'Configuration updated successfully',
      thresholds: threatResponseEngine.getStatus().thresholds
    });
  } catch (error) {
    logger.error('Error updating threat response config:', error);
    res.status(500).json({ error: 'Failed to update configuration' });
  }
});

export default router;
