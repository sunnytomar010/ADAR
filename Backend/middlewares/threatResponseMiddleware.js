// Threat Response Middleware for ADAR System
// Integrates automated threat response with incoming requests

import threatResponseEngine from '../services/threatResponseEngine.js';
import { createLogger } from '../services/logger.js';
import { Server } from 'socket.io';

const logger = createLogger('threat-response-middleware');

class ThreatResponseMiddleware {
  constructor(io) {
    this.io = io;
    this.setupEventListeners();
  }

  setupEventListeners() {
    // Listen for threat response events and emit to dashboard
    threatResponseEngine.on('threatResponse', (data) => {
      this.emitToDashboard('threatResponse', data);
    });

    threatResponseEngine.on('dashboardNotification', (data) => {
      this.emitToDashboard('notification', data);
    });

    threatResponseEngine.on('ipBlocked', (data) => {
      this.emitToDashboard('ipBlocked', data);
      logger.warn(`IP ${data.ip} blocked until ${data.unblockTime}`);
    });

    threatResponseEngine.on('emergencyBackupTriggered', (data) => {
      this.emitToDashboard('emergencyBackup', data);
      logger.warn('Emergency backup triggered due to critical threat');
    });
  }

  emitToDashboard(event, data) {
    if (this.io) {
      this.io.emit(event, data);
    }
  }

  // Main middleware function
  middleware() {
    return async (req, res, next) => {
      try {
        const clientIP = this.getClientIP(req);
        
        // Check if IP is blocked
        if (threatResponseEngine.isIPBlocked(clientIP)) {
          logger.warn(`Blocked IP attempted access: ${clientIP}`);
          return res.status(403).json({
            error: 'Access denied',
            reason: 'IP address blocked due to security concerns'
          });
        }

        // Check rate limiting
        const threatSeverity = this.estimateThreatSeverity(req);
        if (threatResponseEngine.isRateLimited(clientIP, threatSeverity)) {
          logger.warn(`Rate limited request from: ${clientIP}`);
          return res.status(429).json({
            error: 'Too many requests',
            reason: 'Rate limit exceeded due to suspicious activity'
          });
        }

        // Analyze request for threats
        const threatData = await this.analyzeRequest(req, clientIP);
        
        if (threatData.isThreat) {
          // Process threat through response engine
          const response = await threatResponseEngine.processThreat(threatData);
          
          // If response indicates blocking, deny request
          if (response.actions?.some(a => a.action === 'block_ip' && a.status === 'success')) {
            return res.status(403).json({
              error: 'Access denied',
              reason: 'Threat detected and response initiated'
            });
          }
        }

        // Continue with request
        next();

      } catch (error) {
        logger.error('Error in threat response middleware:', error);
        // Don't block requests due to middleware errors
        next();
      }
    };
  }

  getClientIP(req) {
    return req.ip || 
           req.connection.remoteAddress || 
           req.socket.remoteAddress ||
           (req.connection.socket ? req.connection.socket.remoteAddress : null) ||
           req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
           req.headers['x-real-ip'] ||
           'unknown';
  }

  estimateThreatSeverity(req) {
    // Basic threat severity estimation based on request characteristics
    let severity = 'Low';
    
    const suspiciousPatterns = [
      /<script/i,
      /javascript:/i,
      /on\w+\s*=/i,
      /union\s+select/i,
      /drop\s+table/i,
      /insert\s+into/i,
      /delete\s+from/i,
      /exec\s*\(/i,
      /eval\s*\(/i
    ];

    const requestString = JSON.stringify({
      url: req.url,
      query: req.query,
      body: req.body,
      headers: req.headers
    });

    // Check for suspicious patterns
    const patternMatches = suspiciousPatterns.filter(pattern => pattern.test(requestString));
    
    if (patternMatches.length >= 3) {
      severity = 'Critical';
    } else if (patternMatches.length >= 2) {
      severity = 'High';
    } else if (patternMatches.length >= 1) {
      severity = 'Medium';
    }

    // Check for large payloads
    const contentLength = parseInt(req.headers['content-length']) || 0;
    if (contentLength > 1000000) { // 1MB
      severity = 'High';
    } else if (contentLength > 100000) { // 100KB
      severity = 'Medium';
    }

    return severity;
  }

  async analyzeRequest(req, clientIP) {
    const threatData = {
      ip: clientIP,
      method: req.method,
      url: req.url,
      userAgent: req.headers['user-agent'],
      timestamp: new Date(),
      isThreat: false,
      severity: 'Low',
      type: 'unknown',
      payload: {},
      headers: req.headers,
      siteId: this.getSiteId(req)
    };

    try {
      // Analyze for different threat types
      const sqlInjection = this.detectSQLInjection(req);
      const xss = this.detectXSS(req);
      const pathTraversal = this.detectPathTraversal(req);
      const commandInjection = this.detectCommandInjection(req);
      const largePayload = this.detectLargePayload(req);
      const fileTampering = this.detectFileTampering(req);

      if (sqlInjection.detected) {
        threatData.isThreat = true;
        threatData.type = 'sql_injection';
        threatData.severity = sqlInjection.severity;
        threatData.payload = sqlInjection.payload;
      } else if (xss.detected) {
        threatData.isThreat = true;
        threatData.type = 'xss';
        threatData.severity = xss.severity;
        threatData.payload = xss.payload;
      } else if (pathTraversal.detected) {
        threatData.isThreat = true;
        threatData.type = 'path_traversal';
        threatData.severity = pathTraversal.severity;
        threatData.payload = pathTraversal.payload;
      } else if (commandInjection.detected) {
        threatData.isThreat = true;
        threatData.type = 'command_injection';
        threatData.severity = commandInjection.severity;
        threatData.payload = commandInjection.payload;
      } else if (largePayload.detected) {
        threatData.isThreat = true;
        threatData.type = 'large_payload';
        threatData.severity = largePayload.severity;
        threatData.payload = largePayload.payload;
      } else if (fileTampering.detected) {
        threatData.isThreat = true;
        threatData.type = 'file_tampering';
        threatData.severity = fileTampering.severity;
        threatData.payload = fileTampering.payload;
      }

    } catch (error) {
      logger.error('Error analyzing request for threats:', error);
    }

    return threatData;
  }

  detectSQLInjection(req) {
    const sqlPatterns = [
      /union\s+select/i,
      /drop\s+table/i,
      /insert\s+into/i,
      /delete\s+from/i,
      /update\s+set/i,
      /exec\s*\(/i,
      /sp_executesql/i,
      /xp_cmdshell/i,
      /';\s*--/i,
      /'\s*or\s*['"]?\d+['"]?\s*=\s*['"]?\d+['"]?/i,
      /\bor\s+1\s*=\s*1\b/i
    ];

    const requestString = JSON.stringify({
      url: req.url,
      query: req.query,
      body: req.body
    });

    const matches = sqlPatterns.filter(pattern => pattern.test(requestString));
    
    return {
      detected: matches.length > 0,
      severity: matches.length >= 3 ? 'Critical' : matches.length >= 2 ? 'High' : 'Medium',
      payload: {
        patterns: matches.map(m => m.toString()),
        matches: matches.length
      }
    };
  }

  detectXSS(req) {
    const xssPatterns = [
      /<script[^>]*>.*?<\/script>/gi,
      /javascript:/i,
      /on\w+\s*=\s*["'][^"']*["']/i,
      /<iframe[^>]*>/i,
      /<object[^>]*>/i,
      /<embed[^>]*>/i,
      /<link[^>]*>/i,
      /<meta[^>]*>/i,
      /expression\s*\(/i,
      /@import/i
    ];

    const requestString = JSON.stringify({
      url: req.url,
      query: req.query,
      body: req.body
    });

    const matches = xssPatterns.filter(pattern => pattern.test(requestString));
    
    return {
      detected: matches.length > 0,
      severity: matches.length >= 3 ? 'Critical' : matches.length >= 2 ? 'High' : 'Medium',
      payload: {
        patterns: matches.map(m => m.toString()),
        matches: matches.length
      }
    };
  }

  detectPathTraversal(req) {
    const pathPatterns = [
      /\.\.[\/\\]/i,
      /%2e%2e[\/\\]/i,
      /\.\.%2f/i,
      /\.\.%5c/i,
      /\/etc\/passwd/i,
      /\/windows\/system32/i,
      /c:\\windows/i
    ];

    const requestString = JSON.stringify({
      url: req.url,
      query: req.query,
      body: req.body
    });

    const matches = pathPatterns.filter(pattern => pattern.test(requestString));
    
    return {
      detected: matches.length > 0,
      severity: matches.length >= 2 ? 'High' : 'Medium',
      payload: {
        patterns: matches.map(m => m.toString()),
        matches: matches.length
      }
    };
  }

  detectCommandInjection(req) {
    const commandPatterns = [
      /;\s*(ls|dir|whoami|pwd|cat|type|netstat|ipconfig)\b/i,
      /\|\s*(ls|dir|whoami|pwd|cat|type|netstat|ipconfig)\b/i,
      /&&\s*(ls|dir|whoami|pwd|cat|type|netstat|ipconfig)\b/i,
      /`[^`]*`/,
      /\$\(.*\)/,
      /\/bin\/sh/i,
      /cmd\.exe/i,
      /powershell/i
    ];

    const requestString = JSON.stringify({
      url: req.url,
      query: req.query,
      body: req.body
    });

    const matches = commandPatterns.filter(pattern => pattern.test(requestString));
    
    return {
      detected: matches.length > 0,
      severity: matches.length >= 2 ? 'High' : 'Medium',
      payload: {
        patterns: matches.map(m => m.toString()),
        matches: matches.length
      }
    };
  }

  detectLargePayload(req) {
    const contentLength = parseInt(req.headers['content-length']) || 0;
    const bodySize = JSON.stringify(req.body || {}).length;
    const totalSize = Math.max(contentLength, bodySize);

    const detected = totalSize > 50000; // 50KB threshold
    let severity = 'Low';
    
    if (totalSize > 1000000) { // 1MB
      severity = 'Critical';
    } else if (totalSize > 500000) { // 500KB
      severity = 'High';
    } else if (totalSize > 100000) { // 100KB
      severity = 'Medium';
    }

    return {
      detected,
      severity,
      payload: {
        contentLength,
        bodySize,
        totalSize
      }
    };
  }

  detectFileTampering(req) {
    // Check for file-related operations that could indicate tampering
    const filePatterns = [
      /file/i,
      /upload/i,
      /download/i,
      /delete/i,
      /modify/i,
      /edit/i,
      /write/i
    ];

    const requestString = JSON.stringify({
      url: req.url,
      method: req.method,
      query: req.query,
      body: req.body
    });

    const hasFileOperation = filePatterns.some(pattern => pattern.test(requestString));
    const isWriteMethod = ['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method);

    const detected = hasFileOperation && isWriteMethod;

    return {
      detected,
      severity: detected ? 'High' : 'Low',
      payload: {
        method: req.method,
        url: req.url,
        hasFileOperation,
        isWriteMethod
      }
    };
  }

  getSiteId(req) {
    // Extract site ID from request - this depends on your authentication/authorization setup
    return req.body?.siteId || 
           req.query?.siteId || 
           req.params?.siteId || 
           req.headers['x-site-id'] ||
           null;
  }

  // Manual trigger for testing
  async triggerManualThreat(threatData) {
    logger.info('Manual threat trigger:', threatData);
    return await threatResponseEngine.processThreat(threatData);
  }

  // Get current status
  getStatus() {
    return threatResponseEngine.getStatus();
  }
}

// Global middleware instance
let middlewareInstance = null;

// Function to set middleware instance (called from server.js)
export const setThreatMiddleware = (io) => {
  middlewareInstance = new ThreatResponseMiddleware(io);
  return middlewareInstance;
};

export default ThreatResponseMiddleware;
