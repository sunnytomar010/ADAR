import express from 'express';
import mongoose from 'mongoose';
import { createLogger } from '../services/logger.js';
import ThreatLog from '../models/ThreatLog.js';
import Site from '../models/siteModel.js';
import automatedRecoveryService from '../services/automatedRecoveryService.js';
import { normalizeUrl } from '../utils/urlUtils.js';

const router = express.Router();
const logger = createLogger('monitor-routes');

/**
 * POST /api/monitor
 * Receive threat detection data from the monitor service
 */
router.post('/', async (req, res) => {
  try {
    const threat = req.body;
    
    logger.info('Threat received from monitor service:', threat);
    logger.info('Request body keys:', Object.keys(threat || {}));

    // Validate required fields
    if (!threat) {
      return res.status(400).json({
        success: false,
        error: 'Threat data is required'
      });
    }

    // Extract threat information with fallbacks
    const threatData = {
      threatType: threat.threatType || threat.threat_type || threat.eventType || 'unknown',
      severity: threat.severity || 'medium',
      timestamp: threat.timestamp || new Date(),
      ip: threat.ip || req.ip || 'unknown',
      payload: threat.data || threat.payload || '',
      eventType: threat.eventType || threat.event_type || 'threat_detected',
      userAgent: threat.userAgent || req.get('User-Agent') || '',
      site: threat.site || threat.site_url || 'unknown'
    };

    // Normalize severity to standard values
    const normalizedSeverity = threatData.severity.toLowerCase();
    if (['critical', 'high', 'medium', 'low'].includes(normalizedSeverity)) {
      threatData.severity = normalizedSeverity.charAt(0).toUpperCase() + normalizedSeverity.slice(1);
    }

    // Find site by URL with proper normalization
    let site = null;
    let siteObjectId = null;

    // Try to find site by URL first (most common case)
    if (threatData.site && threatData.site !== 'unknown') {
      const normalizedIncomingUrl = normalizeUrl(threatData.site);
      
      logger.info('Site matching in monitor:', {
        incomingUrl: threatData.site,
        normalizedIncomingUrl
      });
      
      // Get all sites for matching
      const sites = await Site.find();
      
      // Find matching site by normalized URL
      site = sites.find(s => {
        const normalizedStoredUrl = normalizeUrl(s.site);
        const isMatch = normalizedStoredUrl === normalizedIncomingUrl;
        
        if (isMatch) {
          logger.info('Monitor site match found:', {
            incomingUrl: threatData.site,
            normalizedIncomingUrl,
            storedUrl: s.site,
            normalizedStoredUrl,
            siteId: s._id.toString()
          });
        }
        
        return isMatch;
      });
    }

    // If not found by URL, try by siteId
    if (!site && threat.siteId && threat.siteId !== 'unknown') {
      if (mongoose.Types.ObjectId.isValid(threat.siteId)) {
        site = await Site.findById(threat.siteId);
      } else {
        // Try to find by site name
        site = await Site.findOne({ 
          siteName: threat.siteId
        });
      }
    }

    // If no site found, fail with clear error
    if (!site) {
      logger.error('Site not found for threat:', {
        incomingUrl: threatData.site,
        siteId: threat.siteId,
        availableSites: (await Site.find()).map(s => ({
          site: s.site,
          normalized: normalizeUrl(s.site),
          siteId: s._id.toString()
        }))
      });
      
      return res.status(404).json({
        success: false,
        error: 'Site not registered',
        details: `No site found for URL: ${threatData.site}`
      });
    }

    siteObjectId = site._id;
    logger.info(`Found site for threat: ${site.siteName} (${siteObjectId})`);

    // Save threat to database with valid ObjectId and enum value
    const threatLog = new ThreatLog({
      siteId: siteObjectId,
      type: threatData.threatType,
      ip: threatData.ip,
      payload: threatData.payload,
      severity: threatData.severity,
      actionTaken: 'logged', // Use valid enum value instead of 'detected'
      responseStatus: 'pending',
      responseDetails: threatData,
      timestamp: threatData.timestamp,
      userAgent: threatData.userAgent,
      site: threatData.site
    });

    await threatLog.save();
    logger.info(`Threat logged successfully: ${threatData.threatType} from ${threatData.ip} for site ${site.siteName}`);

    // Trigger automated recovery for critical threats
    if (threatData.severity === 'Critical' || threatData.severity === 'High') {
      logger.warn(`Critical threat detected, triggering automated recovery: ${threatData.threatType}`);
      
      // Emit threat detected event for real-time notifications
      const io = req.app.get('io');
      if (io && site.userId) {
        io.to(site.userId).emit('threat_detected', {
          message: `${threatData.threatType} detected`,
          threatType: threatData.threatType,
          severity: threatData.severity,
          siteId: siteObjectId,
          siteName: site.siteName,
          timestamp: threatData.timestamp
        });
        
        // Trigger automated recovery
        automatedRecoveryService.handleCriticalThreat({
          siteId: siteObjectId,
          threatType: threatData.threatType,
          severity: threatData.severity,
          ip: threatData.ip,
          timestamp: threatData.timestamp
        }).catch(error => {
          logger.error('Failed to trigger automated recovery:', error);
        });
      }
    }

    res.json({
      success: true,
      message: 'Threat recorded successfully',
      threatId: threatLog._id,
      severity: threatData.severity,
      siteId: siteObjectId,
      siteName: site.siteName,
      recoveryTriggered: threatData.severity === 'Critical' || threatData.severity === 'High'
    });

  } catch (error) {
    logger.error('Error processing threat data:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to process threat data',
      details: error.message
    });
  }
});

/**
 * GET /api/monitor/health
 * Health check for monitor service integration
 */
router.get('/health', (req, res) => {
  res.json({
    success: true,
    message: 'Monitor service integration is healthy',
    timestamp: new Date().toISOString()
  });
});

export default router;
