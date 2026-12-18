import express from 'express';
import axios from 'axios';
import { authenticate } from '../middlewares/auth.js';
import { createLogger } from '../services/logger.js';
import emailNotificationService from '../services/emailNotificationService.js';

const logger = createLogger('logRoutes'); 

const MONITOR_BASE_URL = process.env.MONITOR_BASE || 'http://localhost:5000';

// Helper: normalize URL host consistently for matching
// - remove protocol
// - remove leading 'www.'
// - remove single trailing '/'
// - extract hostname for proper comparison
const normalizeUrl = (url) => {
    if (!url) return null;
    try {
        // Add default protocol if missing (for hostnames like "localhost:5173")
        let urlToParse = url;
        if (!url.startsWith('http://') && !url.startsWith('https://')) {
            urlToParse = 'http://' + url;
        }
        
        // Parse the URL to extract the hostname
        const parsed = new URL(urlToParse);
        let hostname = parsed.hostname.toLowerCase();
        if (hostname.startsWith('www.')) hostname = hostname.slice(4);
        return hostname;
    } catch (error) {
        // If URL parsing fails, fall back to string manipulation
        let u = url.toLowerCase().replace(/^https?:\/\//, '');
        if (u.startsWith('www.')) u = u.slice(4);
        // Remove path first, then handle port
        u = u.split('/')[0];
        // Split on colon to separate hostname from port
        const parts = u.split(':');
        u = parts[0]; // Take hostname part
        u = u.replace(/\/$/, '');
        return u || null; // Return null if empty string
    }
};

// Helper: normalize site URL for comparison with threat sites
const normalizeSiteUrl = (url) => {
    if (!url) return null;
    return normalizeUrl(url);
};


export default function logsRouter(MONITOR_BASE) {
    const router = express.Router();
    
    // --- IMPORTANT: Ensure express.json() is used BEFORE mounting this router in your main app.js/server.js ---

    // 1. CLIENT LOG UPLOAD (POST /upload) 
    router.post('/upload', authenticate, async (req, res) => {
        try {
            const clientLog = req.body;
            
            // Check for empty body (often caused by missing express.json() middleware)
            if (!clientLog || Object.keys(clientLog).length === 0) {
                 console.error("ERROR: Received empty body. Check if express.json() is properly configured.");
                 return res.status(400).json({ message: "Empty log payload received. Check server middleware." });
            }
            
            // Validate and FORCE site binding when authenticated via API key
            // If req.site is present (set by authenticate middleware), do not trust client-provided site
            if (req.site && req.site.site) {
                clientLog.site = req.site.site;
            }
            // Basic validation
            if (!clientLog.site || !clientLog.eventType) {
                return res.status(400).json({ message: "Invalid log payload: missing site or eventType." });
            }
            
            // 2. FORWARD LOG TO PYTHON FASTAPI MONITOR
            console.log('📤 Forwarding client log to Monitor:', {
                site: clientLog.site,
                eventType: clientLog.eventType,
                ip: clientLog.ip_address || clientLog.ip
            });
            
            let threatData;
            let responseStatus = 200;
            
            try {
                const response = await axios.post(
                    `${MONITOR_BASE_URL}/api/monitor`, 
                    clientLog, // This is the payload being forwarded
                    {
                        headers: { 'Content-Type': 'application/json' },
                        timeout: 2500 
                    }
                );
                
                responseStatus = response.status;
                // Extract threat data from response.data.threat
                threatData = response.data.threat || response.data;
                console.log('📥 Monitor response received:', response.status);
            } catch (error) {
                console.log('❌ Monitor request failed:', error.message);
                if (error.response && error.response.status === 403) {
                    // Extract threat data from 403 response
                    threatData = error.response.data.threat || error.response.data;
                    responseStatus = 403;
                    console.log('🚨 Threat detected but blocked by Monitor:', threatData);
                } else {
                    // Other error - create minimal threat data
                    threatData = {
                        threat_type: 'Connection Error',
                        severity: 'Medium',
                        score: 50,
                        action: 'block'
                    };
                }
            } 
            const riskScore = threatData.risk_score || threatData.score || 0; 
            
            // Auto-block high-risk threats or if monitor indicates block action
            if (riskScore >= 80 || threatData.severity === 'Critical' || threatData.action === 'block') {
                threatData.blocked = true;
                threatData.status = 'Blocked';
                console.log('🚨 AUTO-BLOCKING threat:', {
                    score: riskScore,
                    severity: threatData.severity,
                    action: threatData.action,
                    blocked: true,
                    status: 'Blocked'
                });
            } else {
                threatData.blocked = false;
                threatData.status = 'Pending';
            }
            
            console.log('🔍 Monitor response:', {
                status: responseStatus,
                threatData: threatData,
                score: riskScore,
                action: threatData.action,
                blocked: threatData.blocked,
                status: threatData.status
            });
            
            // 3. Trigger Email/Telegram Notification for Blocked/Critical Threats
            console.log('🚨 Checking email notification conditions:');
            console.log(`  - Risk Score: ${riskScore}`);
            console.log(`  - Action: ${threatData.action}`);
            console.log(`  - Blocked: ${threatData.blocked}`);
            console.log(`  - Severity: ${threatData.severity}`);
            
            // Production-safe logic: Check blocked status, action, or Critical severity
            const shouldTriggerEmail = (
                threatData.blocked === true ||
                threatData.action === "block" ||
                threatData.severity === "Critical"
            );
            
            console.log(`  - Should trigger email: ${shouldTriggerEmail}`);
            
            if (shouldTriggerEmail) {
                console.log(`✅ SECURITY THREAT BLOCKED (Score: ${riskScore}). TRIGGERING EMAIL NOTIFICATION...`);
                
                // Trigger notification in background (non-blocking)
                setImmediate(async () => {
                    try {
                        // Get site information for email
                        const Site = (await import('../models/siteModel.js')).default;
                        const threatSiteUrl = clientLog.site || "localhost:5173";
                        const site = await Site.findOne({
                            $or: [
                                { site: threatSiteUrl },
                                { url: threatSiteUrl },
                                { domain: threatSiteUrl }
                            ]
                        });
                        
                        if (site) {
                            // Transform threat data for notification service
                            const emailThreatData = {
                                siteId: site._id ? site._id.toString() : null,
                                type: threatData.threat_type || threatData.type || 'Unknown',
                                severity: riskScore >= 80 ? 'Critical' : riskScore >= 60 ? 'High' : 'Medium',
                                ip: clientLog.ip_address || clientLog.ip || 'Unknown',
                                payload: JSON.stringify(clientLog),
                                timestamp: new Date(),
                                site: threatSiteUrl,
                                blocked: threatData.blocked,
                                status: threatData.status,
                                action: threatData.action
                            };

                            const result = await emailNotificationService.sendThreatAlert(emailThreatData, site);
                            if (result.success) {
                                console.log(`? Email notification sent for threat: ${threatData.threat_type || threatData.type}`);
                            } else {
                                console.log(`? Email notification failed: ${result.reason || result.error}`);
                            }
                        } else {
                            console.log(`? No site found for email notification: ${threatSiteUrl}`);
                        }
                    } catch (notificationError) {
                        console.error('Error sending email/Telegram notification:', notificationError.message);
                    }
                });
            } else {
                console.log(`❌ EMAIL NOTIFICATION NOT TRIGGERED - Threat not blocked and not Critical`);
                console.log(`  - Blocked: ${threatData.blocked}, Action: ${threatData.action}, Severity: ${threatData.severity}`);
                console.log(`  - Need: blocked=true OR action='block' OR severity='Critical'`);
            }
            
            // 3. Automated Threat Response Processing
            if (riskScore >= 40 || threatData.severity === 'Critical' || threatData.severity === 'High') {
                console.log(`? THREAT RESPONSE: Processing ${threatData.severity} threat (Score: ${riskScore})`);
                
                try {
                    const threatResponseService = (await import('../services/threatResponseService.js')).default;
                    const response = await threatResponseService.processThreat(threatData);
                    
                    console.log(`[ThreatResponse] Actions taken: ${response.actions.join(', ')}`);
                    
                    // Update threat data with response information
                    threatData.responseActions = response.actions;
                    threatData.ipBlocked = response.ipBlocked;
                    threatData.rateLimited = response.rateLimited;
                    threatData.autoHealTriggered = response.autoHealTriggered;
                    
                    // Update MongoDB with response actions
                    if (threatData._id) {
                        const ThreatLog = (await import('../models/ThreatLog.js')).default;
                        await ThreatLog.updateOne(
                            { _id: threatData._id },
                            { 
                                $set: {
                                    responseActions: response.actions,
                                    ipBlocked: response.ipBlocked,
                                    rateLimited: response.rateLimited,
                                    autoHealTriggered: response.autoHealTriggered
                                }
                            }
                        );
                    }
                    
                } catch (responseError) {
                    console.error(`[ThreatResponse] Error processing threat response:`, responseError.message);
                }
            }

            // 4. Auto-Heal Check for Critical Threats (separate from response service)
            if (riskScore >= 80 && threatData.action === 'recover') {
                console.log(`? CRITICAL THREAT DETECTED (Score: ${riskScore}). Initiating auto-heal...`);
                
                try {
                  const Site = (await import('../models/siteModel.js')).default;
                  const { autoHealWebsite } = await import('../services/autoHealService.js');
                  
                  const threatSiteUrl = clientLog.site;
                  const site = await Site.findOne({ url: threatSiteUrl });
                  
                  if (site) {
                    console.log(`Found site for auto-heal: ${site.siteName} (${site._id})`);
                    setImmediate(async () => {
                      const healResult = await autoHealWebsite(site);
                      console.log(`[AutoHeal Result] ${healResult.message}`);
                    });
                  } else {
                    console.warn(`Site not found for URL: ${threatSiteUrl}`);
                  }
                } catch (healError) {
                  console.error(`[AutoHeal] Error during critical threat handling:`, healError.message);
                }
            }

            // 4. Respond to the client with Monitor's decision
            const clientStatus = responseStatus === 403 ? 403 : 200;
            const clientMessage = responseStatus === 403 ? 
                "Request blocked by ADAR security system" : 
                "Log received and analyzed";
                
            res.status(clientStatus).json({ 
                message: clientMessage, 
                threat: threatData,
                status: threatData.status || (threatData.blocked ? 'Blocked' : 'Pending'),
                blocked: threatData.blocked || false
            });

    } catch (error) {
      // Improved error logging to help debug Monitor connectivity issues
      console.error("Monitor service connection failed or responded with error:", error.message);
      if (error.response) {
        console.error('Monitor response status:', error.response.status);
        console.error('Monitor response data:', error.response.data);
      } else if (error.request) {
        console.error('No response received from Monitor service; request made:', error.request && error.request._header ? error.request._header : '<request>');
      }
      // On upstream 500 or connection failure
      res.status(502).json({ 
        message: "Log received, but analysis failed (Monitor service error or unreachable)", 
        error: error.message 
      });
    }
    });

// Fetch latest threats from Monitor service filtered by API-key site or JWT user's sites
  router.get('/threats', authenticate, async (req, res) => {
    const { page = 1, limit = 50 } = req.query;
    const skip = (page - 1) * limit;
    try {
      const Site = (await import('../models/siteModel.js')).default;
      let scopedSites = [];

      // If using API key, scope to that one site
      if (req.site && req.site.site) {
        scopedSites = [req.site.site];
      } else if (req.user) {
        const userId = req.user?.id || req.user?.userId;
        if (!userId) {
          return res.status(401).json({ error: 'Unauthorized' });
        }
        const userSites = await Site.find({ userId: userId });
        scopedSites = userSites.map(s => s.site);
      } else {
        return res.status(401).json({ error: 'Authentication required' });
      }

      const userSiteUrls = scopedSites.map(site => normalizeSiteUrl(site)).filter(url => url !== null);
      console.log('User sites for threat filtering:', userSiteUrls);

      try {
        // Fetch all threats from monitor
        console.log(`Fetching threats from: ${MONITOR_BASE_URL}/api/threats`);
        const response = await axios.get(`${MONITOR_BASE_URL}/api/threats`, { 
          timeout: 5000, // Increased timeout
          validateStatus: (status) => status < 500 // Don't throw for 4xx errors
        });
        
        console.log('Monitor service response status:', response.status);
        const allThreats = Array.isArray(response.data) ? response.data : [];
        console.log(`Retrieved ${allThreats.length} total threats from monitor`);

        // Check if DEMO_MODE is enabled
        if (process.env.DEMO_MODE === "true") {
          console.log("? DEMO_MODE enabled: returning all threats without filtering");
          console.log("DEMO_MODE enabled: returning all threats without filtering");
          var userThreats = allThreats;
        } else {
          // Filter threats to include those from scoped sites or with unknown/unspecified sites
          var userThreats = allThreats.filter(threat => {
            // Extract site from threat with multiple possible field names
            const threatSiteRaw = threat.site_url || threat.site || threat.domain || 'unknown';
            const threatSite = normalizeSiteUrl(threatSiteRaw);
            
            // Debug logging for first few threats to troubleshoot
            if (allThreats.indexOf(threat) < 5) {
              console.log('Threat filtering check:', {
                threatId: threat.id || threat._id,
                threatSiteRaw,
                threatSite,
                userSites: userSiteUrls,
                match: userSiteUrls.includes(threatSite)
              });
            }
            
            // If site is unknown, include it (assuming it's a system-wide threat)
            if (!threatSite || threatSite === 'unknown') {
              console.log('Including threat with unknown site:', { 
                id: threat.id || threat._id, 
                type: threat.threat_type || threat.type
              });
              return true;
            }
            
            // Check if threat site matches any of the user's sites
            const isIncluded = userSiteUrls.some(userSite => {
              const match = userSite === threatSite;
              if (match && allThreats.indexOf(threat) < 5) {
                console.log('✅ Threat matches user site:', {
                  threatId: threat.id || threat._id,
                  threatSite,
                  userSite,
                  type: threat.threat_type || threat.type
                });
              }
              return match;
            });
            
            return isIncluded;
          });
        }
        
        console.log(`Final result: ${userThreats.length} threats for user`);

        // ThreatLogs endpoint should only fetch data, not trigger notifications
        // Notifications are handled separately by the upload endpoint

        // Apply pagination
        const Site = (await import('../models/siteModel.js')).default;

// Get all user sites once
const sites = await Site.find({ userId: req.user?.id || req.user?.userId });

const paginatedThreats = userThreats.slice(skip, skip + limit).map(threat => {
  const threatSiteRaw = threat.site_url || threat.site || threat.domain;
  const normalizedThreat = normalizeSiteUrl(threatSiteRaw);

  // find matching site
  const matchedSite = sites.find(s => normalizeSiteUrl(s.site) === normalizedThreat);

  return {
    ...threat,
    website: matchedSite?.siteName || matchedSite?.site || "Unknown Site"
  };
});
        const totalPages = Math.ceil(userThreats.length / limit);

        // Disable caching so clients don't see 304 with stale results
        res.set({
          'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        });
        return res.json({
          threats: paginatedThreats,
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total: userThreats.length,
            totalPages
          }
        });
      } catch (e) {
          console.error('Error fetching threats from monitor:', e.message);
          if (e.response) {
            console.error('Monitor response status:', e.response.status);
            console.error('Monitor response data:', e.response.data);
          } else if (e.request) {
            console.error('No response received from Monitor service; request made:', e.request && e.request._header ? e.request._header : '<request>');
          }
          return res.status(502).json({ error: 'Failed to fetch logs from monitor service' });
      }
    } catch (outerErr) {
      console.error('Unexpected error in /api/logs/threats:', outerErr);
      return res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}
