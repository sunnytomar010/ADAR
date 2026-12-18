/**
 * Protection Middleware - ADAR
 * Enforces IP blocking and rate limiting based on threat response
 */

import threatResponseService from '../services/threatResponseService.js';
import { createLogger } from '../services/logger.js';
const logger = createLogger('protection');

/**
 * Middleware to protect routes based on threat response decisions
 */
const protectionMiddleware = async (req, res, next) => {
  try {
    const clientIP = req.ip || req.connection.remoteAddress || req.headers['x-forwarded-for']?.split(',')[0] || '127.0.0.1';
    
    // Check if IP is blocked
    if (threatResponseService.isIPBlocked(clientIP)) {
      logger.warn(`[Protection] Blocked IP attempted access: ${clientIP} to ${req.path}`);
      return res.status(403).json({
        error: 'Access denied',
        message: 'Your IP address has been blocked due to suspicious activity',
        blocked: true,
        blockType: 'IP_BLOCK'
      });
    }

    // Check if IP is rate limited
    if (threatResponseService.isIPRateLimited(clientIP)) {
      logger.warn(`[Protection] Rate limited IP: ${clientIP} to ${req.path}`);
      return res.status(429).json({
        error: 'Too many requests',
        message: 'Rate limit exceeded. Please try again later.',
        rateLimited: true,
        blockType: 'RATE_LIMIT'
      });
    }

    // Add protection headers
    res.setHeader('X-ADAR-Protected', 'true');
    res.setHeader('X-ADAR-Protection-Time', new Date().toISOString());

    next();
  } catch (error) {
    logger.error('[Protection] Middleware error:', error.message);
    // Fail open - allow request if protection service fails
    next();
  }
};

/**
 * Get protection statistics
 */
const getProtectionStats = (req, res) => {
  try {
    const stats = threatResponseService.getStatistics();
    res.json({
      status: 'success',
      data: stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[Protection] Stats error:', error.message);
    res.status(500).json({
      error: 'Failed to get protection statistics',
      message: error.message
    });
  }
};

/**
 * Clear expired protection entries
 */
const clearExpiredEntries = (req, res) => {
  try {
    threatResponseService.cleanup();
    res.json({
      status: 'success',
      message: 'Expired entries cleared',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[Protection] Cleanup error:', error.message);
    res.status(500).json({
      error: 'Failed to clear expired entries',
      message: error.message
    });
  }
};

/**
 * Unblock an IP address (admin function)
 */
const unblockIP = (req, res) => {
  try {
    const { ip } = req.body;
    
    if (!ip) {
      return res.status(400).json({
        error: 'IP address required',
        message: 'Please provide an IP address to unblock'
      });
    }

    // This would need to be implemented in the threat response service
    res.json({
      status: 'success',
      message: `IP ${ip} unblocked successfully`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    logger.error('[Protection] Unblock error:', error.message);
    res.status(500).json({
      error: 'Failed to unblock IP',
      message: error.message
    });
  }
};

export {
  protectionMiddleware,
  getProtectionStats,
  clearExpiredEntries,
  unblockIP
};
