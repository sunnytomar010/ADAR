import { sendToMonitor } from "../services/monitorService.js";
import { createLogger } from "../services/logger.js";
import ThreatLog from "../models/ThreatLog.js";

const logger = createLogger('track-controller');

/**
 * Handle tracking requests from external websites
 * POST /api/track
 */
export const trackClient = async (req, res) => {
  try {
    // Debug: Log incoming request
    logger.info('Incoming track request', {
      headers: req.headers,
      bodyExists: !!req.body,
      bodyKeys: req.body ? Object.keys(req.body) : null,
      contentType: req.get('Content-Type'),
      origin: req.get('Origin'),
      userAgent: req.get('User-Agent')
    });

    const { event, payload, metadata } = req.body || {};
    const site = req.site;
    const domain = req.domain;

    // Debug: Log extracted data
    logger.info('Extracted request data', {
      event,
      payloadExists: !!payload,
      payloadType: typeof payload,
      metadata,
      siteExists: !!site,
      domain,
      siteId: site?._id
    });

    // Validate required fields
    if (!event || !payload) {
      logger.warn('Missing required fields', { event, payloadExists: !!payload });
      return res.status(400).json({
        success: false,
        error: 'Event and payload are required',
        code: 'MISSING_DATA'
      });
    }

    // Special handling for batch_events
    if (event === 'batch_events' && payload.events && Array.isArray(payload.events)) {
      logger.info('Processing batch events', {
        eventCount: payload.events.length,
        batchId: payload.batchId,
        siteId: site._id
      });

      // Process each event in the batch
      const processedEvents = [];
      for (const eventData of payload.events) {
        try {
          const trackData = {
            siteId: site._id,
            userId: site.userId,
            domain,
            siteName: site.siteName,
            siteUrl: metadata?.site_url || metadata?.pageUrl || window?.location?.origin || 'unknown',
            event: eventData.event,
            payload: eventData.payload,
            metadata: {
              ...metadata,
              ...eventData,
              ip: req.ip,
              userAgent: req.get('User-Agent'),
              timestamp: new Date().toISOString(),
              apiKey: site.apiKey.substring(0, 10) + '...',
              batchId: payload.batchId
            }
          };

          // Analyze for threats
          let isThreat;
          try {
            isThreat = await analyzeForThreats(trackData);
            if (isThreat.detected) {
              logger.warn('Threat detected in batch event', {
                siteId: site._id,
                event: eventData.event,
                threatType: isThreat.type,
                severity: isThreat.severity
              });
              
              // Save threat to database
              await saveThreat({
                siteId: site._id,
                userId: site.userId,
                domain,
                apiKey: site.apiKey,
                threatType: isThreat.type,
                severity: isThreat.severity,
                payload: JSON.stringify(eventData.payload),
                metadata: trackData.metadata,
                ip: req.ip,
                userAgent: req.get('User-Agent')
              });
            }
          } catch (threatError) {
            logger.error('Threat analysis failed for batch event', threatError);
            isThreat = { detected: false };
          }

          processedEvents.push({
            event: eventData.event,
            threatDetected: isThreat.detected,
            threatType: isThreat.type || null,
            processed: true
          });

          // Send to monitor (non-blocking)
          try {
            await sendToMonitor({
              ...trackData,
              threatType: isThreat.type,
              severity: isThreat.severity,
              isThreat: isThreat.detected
            });
          } catch (monitorError) {
            logger.warn('Monitor service unavailable for batch event', monitorError);
          }

        } catch (eventError) {
          logger.error('Error processing batch event', {
            event: eventData.event,
            error: eventError.message
          });
          processedEvents.push({
            event: eventData.event,
            error: eventError.message,
            processed: false
          });
        }
      }

      // Return batch processing results
      logger.info('Batch processing completed', {
        totalEvents: payload.events.length,
        processedEvents: processedEvents.length,
        threatsDetected: processedEvents.filter(e => e.threatDetected).length
      });

      return res.json({
        success: true,
        message: 'Batch events processed successfully',
        data: {
          batchId: payload.batchId,
          totalEvents: payload.events.length,
          processedEvents: processedEvents.length,
          threatsDetected: processedEvents.filter(e => e.threatDetected).length,
          events: processedEvents
        }
      });
    }

    // Handle single events (non-batch)
    const trackData = {
      siteId: site._id,
      userId: site.userId,
      domain,
      siteName: site.siteName,
      siteUrl: metadata?.site_url || metadata?.pageUrl || 'unknown',
      event,
      payload,
      metadata: {
        ...metadata,
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        timestamp: new Date().toISOString(),
        apiKey: site.apiKey.substring(0, 10) + '...'
      }
    };

    // Determine if this is a potential threat
    let isThreat;
    try {
      isThreat = await analyzeForThreats(trackData);
      logger.info('Threat analysis completed', { threatDetected: isThreat.detected });
    } catch (threatError) {
      logger.error('Threat analysis failed', threatError);
      // Continue without threat analysis if it fails
      isThreat = { detected: false };
    }
    
    if (isThreat.detected) {
      // Save threat to database
      try {
        await saveThreat({
          siteId: site._id,
          userId: site.userId,
          domain,
          apiKey: site.apiKey,
          threatType: isThreat.type,
          severity: isThreat.severity,
          payload: JSON.stringify(payload),
          metadata: trackData.metadata,
          ip: req.ip,
          userAgent: req.get('User-Agent')
        });
      } catch (dbError) {
        logger.error('Failed to save threat', dbError);
        // Continue even if DB save fails
      }

      // Send to monitor for advanced analysis (non-blocking)
      try {
        await sendToMonitor({
          ...trackData,
          threatType: isThreat.type,
          severity: isThreat.severity,
          isThreat: true
        });
      } catch (monitorError) {
        logger.warn('Monitor service unavailable', monitorError);
        // Continue even if monitor fails
      }

      logger.warn('Threat detected and logged', {
        siteId: site._id,
        domain,
        threatType: isThreat.type,
        severity: isThreat.severity,
        ip: req.ip
      });

      res.json({
        success: true,
        message: 'Threat detected and processed',
        threatDetected: true,
        threatInfo: {
          type: isThreat.type,
          severity: isThreat.severity
        }
      });
    } else {
      // Send normal activity to monitor (non-blocking)
      try {
        await sendToMonitor(trackData);
      } catch (monitorError) {
        logger.warn('Monitor service unavailable', monitorError);
        // Continue even if monitor fails
      }
      
      logger.info('Activity tracked', {
        siteId: site._id,
        domain,
        event,
        ip: req.ip
      });

      res.json({
        success: true,
        message: 'Activity tracked successfully',
        threatDetected: false
      });
    }

  } catch (error) {
    logger.error('Track client error', {
      error: error.message,
      stack: error.stack,
      body: req.body,
      headers: req.headers
    });
    res.status(500).json({
      success: false,
      error: 'Tracking failed',
      code: 'TRACK_ERROR',
      message: error.message
    });
  }
};

/**
 * Analyze payload for potential threats
 */
async function analyzeForThreats(trackData) {
  const { event, payload } = trackData;
  
  // Handle null/undefined payload
  if (!payload) {
    return { detected: false };
  }
  
  // For batch_events, analyze each event individually
  if (event === 'batch_events' && payload.events && Array.isArray(payload.events)) {
    for (const singleEvent of payload.events) {
      if (!singleEvent || !singleEvent.payload) continue;
      
      const eventThreat = analyzeSingleEvent(singleEvent.event, singleEvent.payload);
      if (eventThreat.detected) {
        return eventThreat;
      }
    }
    return { detected: false };
  }
  
  // Analyze single event
  return analyzeSingleEvent(event, payload);
}

/**
 * Analyze a single event for threats
 */
function analyzeSingleEvent(event, payload) {
  if (!payload) return { detected: false };
  
  const payloadStr = typeof payload === 'string' ? payload : JSON.stringify(payload);
  const payloadLower = payloadStr.toLowerCase();

  // SQL Injection patterns
  const sqlPatterns = [
    /(\bunion\b.*\bselect\b)|(\bselect\b.*\bfrom\b)|(\binsert\b.*\binto\b)|(\bupdate\b.*\bset\b)|(\bdelete\b.*\bfrom\b)/i,
    /(\bor\b.*1\s*=\s*1)|(\band\b.*1\s*=\s*1)/i,
    /(\bdrop\b.*\btable\b)|(\btruncate\b.*\btable\b)/i,
    /(\bexec\b)|(\bexecute\b)|(\bsp_executesql\b)/i,
    /(\bxp_cmdshell\b)|(\bcmd\b.*\bexec\b)/i,
    /(\bwaitfor\b.*\bdelay\b)/i,
    /(\bcast\b.*\bas\b.*\bint\b)/i,
    /(\bconvert\b.*\bint\b)/i,
    /(\bsubstring\b.*\bfrom\b)/i,
    /(\bchar\b)|(\bascii\b)|(\bconcat\b)/i
  ];

  // XSS patterns
  const xssPatterns = [
    /<script[^>]*>.*?<\/script>/gi,
    /javascript:/gi,
    /on\w+\s*=\s*["'][^"']*["']/gi,
    /<iframe[^>]*>.*?<\/iframe>/gi,
    /<object[^>]*>.*?<\/object>/gi,
    /<embed[^>]*>.*?<\/embed>/gi,
    /<link[^>]*>.*?<\/link>/gi,
    /<meta[^>]*>.*?<\/meta>/gi,
    /expression\s*\(/gi,
    /@import/gi,
    /vbscript:/gi
  ];

  // Command injection patterns
  const commandPatterns = [
    /[;&|`$(){}[\]]/gi,
    /\bcat\b|\bls\b|\bdir\b|\bcd\b|\bmkdir\b|\brm\b|\bchmod\b/gi,
    /\bwget\b|\bcurl\b|\bnc\b|\bnetcat\b/gi,
    /\bwhoami\b|\bid\b|\bsu\b|\bsudo\b/gi,
    /\bps\b|\bkill\b|\bkillall\b/gi,
    /\bping\b|\bnslookup\b|\bdig\b/gi
  ];

  // Check for SQL Injection
  for (const pattern of sqlPatterns) {
    if (pattern.test(payloadStr)) {
      return {
        detected: true,
        type: 'SQL_INJECTION',
        severity: 'HIGH',
        pattern: pattern.toString()
      };
    }
  }

  // Check for XSS
  for (const pattern of xssPatterns) {
    if (pattern.test(payloadStr)) {
      return {
        detected: true,
        type: 'XSS',
        severity: 'HIGH',
        pattern: pattern.toString()
      };
    }
  }

  // Check for Command Injection
  for (const pattern of commandPatterns) {
    if (pattern.test(payloadStr)) {
      return {
        detected: true,
        type: 'COMMAND_INJECTION',
        severity: 'CRITICAL',
        pattern: pattern.toString()
      };
    }
  }

  // Check for suspicious large payloads
  if (payloadStr.length > 10000) {
    return {
      detected: true,
      type: 'LARGE_PAYLOAD',
      severity: 'MEDIUM',
      size: payloadStr.length
    };
  }

  // Check for brute force patterns (multiple rapid requests)
  if (event === 'login_attempt' || event === 'auth_failure') {
    return {
      detected: true,
      type: 'BRUTE_FORCE_ATTEMPT',
      severity: 'MEDIUM'
    };
  }

  return { detected: false };
}

/**
 * Save threat to database
 */
async function saveThreat(threatData) {
  try {
    const threat = new ThreatLog({
      siteId: threatData.siteId,
      type: threatData.threatType,
      ip: threatData.ip,
      payload: threatData.payload,
      severity: threatData.severity,
      actionTaken: 'logged',
      responseStatus: 'pending',
      blocked: false,
      status: 'Pending',
      recoveryTriggered: false,
      responseDetails: {
        domain: threatData.domain,
        apiKey: threatData.apiKey,
        userAgent: threatData.userAgent,
        metadata: threatData.metadata
      },
      notificationSent: false
    });

    await threat.save();
    return threat;
  } catch (error) {
    logger.error('Error saving threat', error);
    throw error;
  }
}
