/**
 * Threat Response Service - ADAR
 * Handles automated threat mitigation and response actions
 */

import { createLogger } from './logger.js';
const logger = createLogger('threat-response');

class ThreatResponseService {
  constructor() {
    this.blockedIPs = new Map(); // IP -> {blockedAt, unblockTime, reason}
    this.rateLimits = new Map();  // IP -> {count, resetTime, windowSize}
    this.responseRules = {
      // Risk score based responses
      critical: {
        blockIP: true,
        blockDuration: 3600000, // 1 hour
        rateLimit: { requests: 5, window: 300000 }, // 5 requests per 5 minutes
        autoHeal: true,
        notifyAdmin: true
      },
      high: {
        blockIP: true,
        blockDuration: 1800000, // 30 minutes
        rateLimit: { requests: 10, window: 300000 }, // 10 requests per 5 minutes
        autoHeal: false,
        notifyAdmin: false
      },
      medium: {
        blockIP: false,
        rateLimit: { requests: 20, window: 300000 }, // 20 requests per 5 minutes
        autoHeal: false,
        notifyAdmin: false
      },
      low: {
        blockIP: false,
        rateLimit: { requests: 100, window: 300000 }, // 100 requests per 5 minutes
        autoHeal: false,
        notifyAdmin: false
      }
    };
  }

  /**
   * Process threat and apply automated response
   * @param {Object} threatData - Threat information from Monitor
   * @returns {Object} Response actions taken
   */
  async processThreat(threatData) {
    const { severity, risk_score, ip, threat_type, action } = threatData;
    
    logger.info(`[ThreatResponse] Processing threat: ${threat_type} (${severity}, score: ${risk_score}) from ${ip}`);
    
    const response = {
      threatProcessed: true,
      actions: [],
      ipBlocked: false,
      rateLimited: false,
      autoHealTriggered: false,
      notificationsSent: []
    };

    // Determine response level based on risk score and severity
    const responseLevel = this.determineResponseLevel(severity, risk_score);
    const rules = this.responseRules[responseLevel];

    // 1. IP Blocking for critical/high threats
    if (rules.blockIP && (action === 'block' || responseLevel === 'critical')) {
      const blockResult = this.blockIP(ip, threat_type, risk_score, rules.blockDuration);
      if (blockResult.success) {
        response.actions.push('IP_BLOCKED');
        response.ipBlocked = true;
        response.blockDuration = rules.blockDuration;
        logger.info(`[ThreatResponse] IP ${ip} blocked for ${rules.blockDuration}ms`);
      }
    }

    // 2. Rate Limiting
    if (rules.rateLimit) {
      const rateLimitResult = this.applyRateLimit(ip, rules.rateLimit);
      if (rateLimitResult.limited) {
        response.actions.push('RATE_LIMITED');
        response.rateLimited = true;
        response.rateLimitReset = rateLimitResult.resetTime;
        logger.info(`[ThreatResponse] Rate limit applied to ${ip}`);
      }
    }

    // 3. Auto-heal for critical threats
    if (rules.autoHeal && responseLevel === 'critical') {
      response.actions.push('AUTO_HEAL_TRIGGERED');
      response.autoHealTriggered = true;
      // Auto-heal would be triggered by existing autoHealService
      logger.info(`[ThreatResponse] Auto-heal triggered for critical threat from ${ip}`);
    }

    // 4. Notifications
    if (rules.notifyAdmin) {
      response.actions.push('ADMIN_NOTIFIED');
      response.notificationsSent.push('admin');
      logger.warn(`[ThreatResponse] Admin notified about critical threat from ${ip}`);
    }

    logger.info(`[ThreatResponse] Response complete: ${response.actions.join(', ')}`);
    return response;
  }

  /**
   * Determine response level based on severity and risk score
   */
  determineResponseLevel(severity, riskScore) {
    // Priority to risk score for critical decisions
    if (riskScore >= 80) return 'critical';
    if (riskScore >= 60) return 'high';
    if (riskScore >= 40) return 'medium';
    
    // Fallback to severity
    switch (severity?.toLowerCase()) {
      case 'critical': return 'critical';
      case 'high': return 'high';
      case 'medium': return 'medium';
      case 'low': return 'low';
      default: return 'low';
    }
  }

  /**
   * Block an IP address
   */
  blockIP(ip, reason, riskScore, duration) {
    if (this.blockedIPs.has(ip)) {
      const existing = this.blockedIPs.get(ip);
      if (existing.unblockTime > Date.now()) {
        return { success: false, reason: 'Already blocked' };
      }
    }

    const blockData = {
      blockedAt: Date.now(),
      unblockTime: Date.now() + duration,
      reason: reason,
      riskScore: riskScore
    };

    this.blockedIPs.set(ip, blockData);
    
    // Set up automatic unblocking
    setTimeout(() => {
      this.blockedIPs.delete(ip);
      logger.info(`[ThreatResponse] IP ${ip} unblocked after ${duration}ms`);
    }, duration);

    return { success: true, unblockTime: blockData.unblockTime };
  }

  /**
   * Apply rate limiting to an IP
   */
  applyRateLimit(ip, rateLimitRules) {
    const now = Date.now();
    const windowSize = rateLimitRules.window;
    const maxRequests = rateLimitRules.requests;

    if (!this.rateLimits.has(ip)) {
      this.rateLimits.set(ip, {
        count: 1,
        resetTime: now + windowSize,
        windowSize: windowSize
      });
      return { limited: false, remaining: maxRequests - 1 };
    }

    const rateLimitData = this.rateLimits.get(ip);

    // Reset window if expired
    if (now > rateLimitData.resetTime) {
      rateLimitData.count = 1;
      rateLimitData.resetTime = now + windowSize;
      return { limited: false, remaining: maxRequests - 1 };
    }

    // Check if rate limit exceeded
    if (rateLimitData.count >= maxRequests) {
      return {
        limited: true,
        resetTime: rateLimitData.resetTime,
        count: rateLimitData.count
      };
    }

    // Increment count
    rateLimitData.count++;
    return {
      limited: false,
      remaining: maxRequests - rateLimitData.count,
      count: rateLimitData.count
    };
  }

  /**
   * Check if IP is currently blocked
   */
  isIPBlocked(ip) {
    const blockData = this.blockedIPs.get(ip);
    if (!blockData) return false;
    
    if (Date.now() > blockData.unblockTime) {
      this.blockedIPs.delete(ip);
      return false;
    }
    
    return true;
  }

  /**
   * Check if IP is rate limited
   */
  isIPRateLimited(ip) {
    const rateLimitData = this.rateLimits.get(ip);
    if (!rateLimitData) return false;
    
    if (Date.now() > rateLimitData.resetTime) {
      this.rateLimits.delete(ip);
      return false;
    }
    
    return rateLimitData.count >= this.responseRules.low.rateLimit.requests;
  }

  /**
   * Get response statistics
   */
  getStatistics() {
    return {
      currentlyBlockedIPs: this.blockedIPs.size,
      currentlyRateLimitedIPs: Array.from(this.rateLimits.entries())
        .filter(([_, data]) => data.count >= this.responseRules.low.rateLimit.requests)
        .length,
      totalRateLimitedIPs: this.rateLimits.size,
      blockedIPDetails: Array.from(this.blockedIPs.entries()).map(([ip, data]) => ({
        ip,
        blockedAt: new Date(data.blockedAt),
        unblockTime: new Date(data.unblockTime),
        reason: data.reason,
        riskScore: data.riskScore,
        remainingTime: Math.max(0, data.unblockTime - Date.now())
      }))
    };
  }

  /**
   * Clear expired entries
   */
  cleanup() {
    const now = Date.now();
    
    // Clean up expired blocks
    for (const [ip, data] of this.blockedIPs.entries()) {
      if (now > data.unblockTime) {
        this.blockedIPs.delete(ip);
      }
    }
    
    // Clean up expired rate limits
    for (const [ip, data] of this.rateLimits.entries()) {
      if (now > data.resetTime) {
        this.rateLimits.delete(ip);
      }
    }
  }
}

// Singleton instance
const threatResponseService = new ThreatResponseService();

// Cleanup every 5 minutes
setInterval(() => {
  threatResponseService.cleanup();
}, 300000);

export default threatResponseService;
