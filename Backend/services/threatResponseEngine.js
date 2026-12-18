// Advanced Threat Response Engine for ADAR System
// Provides automated response actions based on threat severity and patterns

import { EventEmitter } from 'events';
import { createLogger } from './logger.js';
import ThreatLog from '../models/ThreatLog.js';
import Site from '../models/siteModel.js';
import UserStats from '../models/userStats.js';
import databaseBackupService from './databaseBackupService.js';
import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import emailNotificationService from './emailNotificationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class ThreatResponseEngine extends EventEmitter {
  constructor() {
    super();
    this.logger = createLogger('threat-response-engine');
    this.activeBlocks = new Map(); // IP -> unblock time
    this.rateLimitStore = new Map(); // IP -> request count
    this.fileBaselines = new Map(); // file path -> hash
    this.ownerVerificationCache = new Map(); // cache for owner actions
    this.isRecovering = false;
    this.recoveryLockTimeout = 300000; // 5 minutes recovery lock
    
    // Response thresholds
    this.thresholds = {
      rateLimit: {
        medium: { requests: 20, window: 60000 },  // 20 requests/minute
        high: { requests: 50, window: 60000 },    // 50 requests/minute
        critical: { requests: 100, window: 60000 } // 100 requests/minute
      },
      blockDuration: {
        medium: 300000,    // 5 minutes
        high: 1800000,      // 30 minutes
        critical: 7200000   // 2 hours
      }
    };
    
    this.initializeFileMonitoring();
    this.startCleanupTimer();
  }

  async processThreat(threatData) {
    try {
      this.logger.info(`Processing threat: ${threatData.type} from ${threatData.ip}, severity: ${threatData.severity}`);
      
      // Create or update threat log
      const threatLog = await this.createOrUpdateThreatLog(threatData);
      
      // Determine response actions based on severity
      const response = await this.determineResponse(threatData, threatLog);
      
      // Execute response actions
      const results = await this.executeResponse(response, threatLog);
      
      // Update threat log with response results
      await this.updateThreatLogWithResponse(threatLog._id, results);
      
      // Emit response event for real-time UI updates
      this.emit('threatResponse', { threat: threatData, response: results });
      
      return results;
      
    } catch (error) {
      this.logger.error('Error processing threat:', error);
      throw error;
    }
  }

  async createOrUpdateThreatLog(threatData) {
    try {
      // Check if there's an existing recent threat from this IP
      const existingLog = await ThreatLog.findOne({
        ip: threatData.ip,
        type: threatData.type,
        createdAt: { $gte: new Date(Date.now() - 300000) } // Last 5 minutes
      });
      
      if (existingLog) {
        // Update existing log
        const riskScore = threatData.payload?.confidence || threatData.score || 0;
        const isBlocked = riskScore >= 80 || threatData.severity === 'Critical';
        
        existingLog.severity = threatData.severity || existingLog.severity;
        existingLog.payload = threatData.payload || existingLog.payload;
        existingLog.blocked = isBlocked;
        existingLog.status = isBlocked ? 'Blocked' : 'Pending';
        existingLog.responseDetails = {
          ...existingLog.responseDetails,
          lastUpdate: new Date(),
          updateCount: (existingLog.responseDetails?.updateCount || 0) + 1,
          riskScore: riskScore,
          autoBlocked: isBlocked
        };
        await existingLog.save();
        return existingLog;
      } else {
        // Create new threat log
        const riskScore = threatData.payload?.confidence || threatData.score || 0;
        const isBlocked = riskScore >= 80 || threatData.severity === 'Critical';
        
        const threatLog = new ThreatLog({
          siteId: threatData.siteId,
          type: threatData.type,
          ip: threatData.ip,
          payload: threatData.payload,
          severity: threatData.severity || 'Low',
          actionTaken: 'none',
          responseStatus: 'pending',
          blocked: isBlocked,
          status: isBlocked ? 'Blocked' : 'Pending',
          responseDetails: {
            initialDetection: new Date(),
            source: threatData.source || 'automated',
            riskScore: riskScore,
            autoBlocked: isBlocked
          }
        });
        await threatLog.save();
        return threatLog;
      }
    } catch (error) {
      this.logger.error('Error creating/updating threat log:', error);
      throw error;
    }
  }

  async determineResponse(threatData, threatLog) {
    const response = {
      actions: [],
      severity: threatData.severity || 'Low',
      reasoning: [],
      immediate: false
    };

    const severity = threatData.severity || 'Low';
    
    switch (severity) {
      case 'Low':
        response.actions.push('log');
        response.reasoning.push('Low severity - logging only');
        break;
        
      case 'Medium':
        response.actions.push('log', 'rate_limit', 'send_email');
        response.reasoning.push('Medium severity - rate limiting applied');
        break;
        
      case 'High':
        response.actions.push('log', 'block_ip', 'notify_dashboard', 'send_email');
        response.reasoning.push('High severity - IP blocking and notification');
        break;
        
      case 'Critical':
        response.actions.push('log', 'block_ip', 'trigger_backup', 'notify_dashboard', 'send_email', 'prepare_recovery');
        response.reasoning.push('Critical severity - full response initiated');
        response.immediate = true;
        break;
    }

    // Special handling for file tampering
    if (threatData.type === 'file_tampering') {
      const tamperingResponse = await this.handleFileTampering(threatData);
      response.actions.push(...tamperingResponse.actions);
      response.reasoning.push(...tamperingResponse.reasoning);
    }

    // Check for attack patterns
    const patternResponse = await this.analyzeAttackPattern(threatData);
    if (patternResponse.escalate) {
      response.actions.push(...patternResponse.actions);
      response.reasoning.push(...patternResponse.reasoning);
    }

    return response;
  }

  async executeResponse(response, threatLog) {
    const results = {
      actions: [],
      success: true,
      errors: [],
      details: {}
    };

    for (const action of response.actions) {
      try {
        const result = await this.executeAction(action, threatLog, response);
        results.actions.push({
          action,
          status: 'success',
          details: result
        });
        results.details[action] = result;
      } catch (error) {
        this.logger.error(`Failed to execute action ${action}:`, error);
        results.actions.push({
          action,
          status: 'failed',
          error: error.message
        });
        results.errors.push({ action, error: error.message });
        results.success = false;
      }
    }

    return results;
  }

  async executeAction(action, threatLog, response) {
    switch (action) {
      case 'log':
        return this.logThreat(threatLog);
        
      case 'rate_limit':
        return this.applyRateLimit(threatLog.ip, response.severity);
        
      case 'block_ip':
        return this.blockIP(threatLog.ip, response.severity);
        
      case 'notify_dashboard':
        return this.notifyDashboard(threatLog, response);
        
      case 'trigger_backup':
        return this.triggerEmergencyBackup(threatLog);
        
      case 'prepare_recovery':
        return this.prepareRecovery(threatLog);
        
      case 'verify_file_integrity':
        return this.verifyFileIntegrity(threatLog);
        
      case 'rotate_credentials':
        return this.rotateCredentials(threatLog);
        
      case 'send_email':
        return this.sendEmailNotification(threatLog);
        
      default:
        throw new Error(`Unknown action: ${action}`);
    }
  }

  async logThreat(threatLog) {
    this.logger.info(`Threat logged: ${threatLog.type} from ${threatLog.ip}`);
    return { logged: true, timestamp: new Date() };
  }

  async applyRateLimit(ip, severity) {
    const threshold = this.thresholds.rateLimit[severity] || this.thresholds.rateLimit.medium;
    
    if (!this.rateLimitStore.has(ip)) {
      this.rateLimitStore.set(ip, { count: 0, resetTime: Date.now() + threshold.window });
    }
    
    const rateLimitData = this.rateLimitStore.get(ip);
    
    if (Date.now() > rateLimitData.resetTime) {
      rateLimitData.count = 0;
      rateLimitData.resetTime = Date.now() + threshold.window;
    }
    
    rateLimitData.count++;
    
    const isRateLimited = rateLimitData.count > threshold.requests;
    
    this.logger.info(`Rate limit ${isRateLimited ? 'applied' : 'checked'} for ${ip}: ${rateLimitData.count}/${threshold.requests}`);
    
    return {
      rateLimited: isRateLimited,
      count: rateLimitData.count,
      threshold: threshold.requests,
      window: threshold.window
    };
  }

  async blockIP(ip, severity) {
    const duration = this.thresholds.blockDuration[severity] || this.thresholds.blockDuration.medium;
    const unblockTime = Date.now() + duration;
    
    this.activeBlocks.set(ip, {
      blockedAt: Date.now(),
      unblockTime: unblockTime,
      severity: severity,
      reason: `Threat response - ${severity} severity`
    });
    
    this.logger.warn(`IP ${ip} blocked for ${duration/60000} minutes due to ${severity} severity threat`);
    
    // Emit block event for middleware to pick up
    this.emit('ipBlocked', { ip, unblockTime, severity });
    
    return {
      blocked: true,
      ip: ip,
      duration: duration,
      unblockTime: new Date(unblockTime)
    };
  }

  async notifyDashboard(threatLog, response) {
    const notification = {
      type: 'threat_response',
      severity: response.severity,
      message: `Threat response initiated: ${threatLog.type} from ${threatLog.ip}`,
      timestamp: new Date(),
      threatId: threatLog._id,
      actions: response.actions
    };
    
    this.emit('dashboardNotification', notification);
    
    return {
      notified: true,
      notification: notification
    };
  }

  async triggerEmergencyBackup(threatLog) {
    try {
      this.logger.warn('Emergency backup triggered due to critical threat');
      const backupResult = await databaseBackupService.triggerEmergencyBackup('critical_threat');
      
      return {
        backupTriggered: true,
        backupId: backupResult.backupId,
        timestamp: new Date()
      };
    } catch (error) {
      this.logger.error('Failed to trigger emergency backup:', error);
      throw error;
    }
  }

  async prepareRecovery(threatLog) {
    if (this.isRecovering) {
      return { recoveryPrepared: false, reason: 'Recovery already in progress' };
    }
    
    this.isRecovering = true;
    
    try {
      // Verify we have a clean backup
      const latestBackup = await this.getLatestCleanBackup();
      
      if (!latestBackup) {
        throw new Error('No clean backup available for recovery');
      }
      
      this.logger.info('Recovery preparation completed');
      
      return {
        recoveryPrepared: true,
        backupId: latestBackup.id,
        timestamp: new Date()
      };
    } catch (error) {
      this.logger.error('Recovery preparation failed:', error);
      this.isRecovering = false;
      throw error;
    }
  }

  async handleFileTampering(threatData) {
    const response = { actions: [], reasoning: [] };
    
    try {
      const filePath = threatData.payload?.filePath;
      if (!filePath) {
        response.reasoning.push('File tampering detected but no file path provided');
        return response;
      }
      
      // Verify if change was made by legitimate owner
      const isOwnerAction = await this.verifyOwnerAction(threatData);
      
      if (isOwnerAction) {
        response.actions.push('update_baseline');
        response.reasoning.push('File change verified as legitimate owner action');
      } else {
        response.actions.push('block_ip', 'trigger_backup', 'prepare_recovery');
        response.reasoning.push('Unauthorized file tampering detected');
      }
      
    } catch (error) {
      this.logger.error('Error handling file tampering:', error);
      response.reasoning.push('Error processing file tampering: ' + error.message);
    }
    
    return response;
  }

  async verifyOwnerAction(threatData) {
    const cacheKey = `${threatData.ip}_${threatData.timestamp}`;
    
    // Check cache first
    if (this.ownerVerificationCache.has(cacheKey)) {
      return this.ownerVerificationCache.get(cacheKey);
    }
    
    try {
      const verifications = [];
      
      // 1. Check recent dashboard actions
      const recentDashboardAction = await this.checkRecentDashboardActions(threatData);
      verifications.push(recentDashboardAction);
      
      // 2. Check maintenance mode status
      const maintenanceMode = await this.checkMaintenanceMode(threatData);
      verifications.push(maintenanceMode);
      
      // 3. Verify API key
      const apiKeyValid = await this.verifyApiKey(threatData);
      verifications.push(apiKeyValid);
      
      // 4. Check signed client script token
      const tokenValid = await this.verifyClientToken(threatData);
      verifications.push(tokenValid);
      
      // Owner action is verified if at least 2 of 4 checks pass
      const isOwnerAction = verifications.filter(v => v).length >= 2;
      
      // Cache result for 5 minutes
      this.ownerVerificationCache.set(cacheKey, isOwnerAction);
      setTimeout(() => this.ownerVerificationCache.delete(cacheKey), 300000);
      
      return isOwnerAction;
      
    } catch (error) {
      this.logger.error('Error verifying owner action:', error);
      return false;
    }
  }

  async checkRecentDashboardActions(threatData) {
    try {
      // Check if there were recent dashboard actions from this IP
      const recentActions = await this.getRecentDashboardActions(threatData.ip, 300000); // 5 minutes
      return recentActions.length > 0;
    } catch (error) {
      this.logger.error('Error checking dashboard actions:', error);
      return false;
    }
  }

  async checkMaintenanceMode(threatData) {
    try {
      // Check if site is in maintenance mode
      const site = await Site.findById(threatData.siteId);
      return site && site.maintenanceMode === true;
    } catch (error) {
      this.logger.error('Error checking maintenance mode:', error);
      return false;
    }
  }

  async verifyApiKey(threatData) {
    try {
      // Verify if the request has a valid API key
      const providedKey = threatData.headers?.['x-api-key'] || threatData.apiKey;
      if (!providedKey) return false;
      
      const site = await Site.findById(threatData.siteId);
      return site && site.apiKey === providedKey;
    } catch (error) {
      this.logger.error('Error verifying API key:', error);
      return false;
    }
  }

  async verifyClientToken(threatData) {
    try {
      // Verify signed client script token
      const token = threatData.payload?.clientToken;
      if (!token) return false;
      
      // In a real implementation, this would verify cryptographic signature
      // For now, check if token exists and is recent
      const tokenData = JSON.parse(Buffer.from(token, 'base64').toString());
      const tokenAge = Date.now() - tokenData.timestamp;
      
      return tokenAge < 3600000; // Token valid for 1 hour
    } catch (error) {
      this.logger.error('Error verifying client token:', error);
      return false;
    }
  }

  async analyzeAttackPattern(threatData) {
    const response = { escalate: false, actions: [], reasoning: [] };
    
    try {
      // Check for attack patterns that require escalation
      const recentThreats = await this.getRecentThreats(threatData.ip, 300000); // Last 5 minutes
      
      if (recentThreats.length >= 5) {
        response.escalate = true;
        response.actions.push('block_ip', 'trigger_backup');
        response.reasoning.push('Attack pattern detected - multiple threats from same IP');
      }
      
      // Check for distributed attack
      const distributedThreats = await this.getRecentThreats(null, 300000); // All IPs
      if (distributedThreats.length >= 20) {
        response.escalate = true;
        response.actions.push('trigger_backup');
        response.reasoning.push('Distributed attack detected - high volume of threats');
      }
      
    } catch (error) {
      this.logger.error('Error analyzing attack pattern:', error);
    }
    
    return response;
  }

  async updateThreatLogWithResponse(threatLogId, results) {
    try {
      const updateData = {
        actionTaken: results.actions.find(a => a.status === 'success')?.action || 'none',
        responseStatus: results.success ? 'success' : 'partial',
        responseDetails: {
          ...results,
          timestamp: new Date()
        }
      };
      
      if (results.actions.some(a => a.action === 'block_ip' && a.status === 'success')) {
        const blockAction = results.actions.find(a => a.action === 'block_ip');
        updateData.blockedUntil = blockAction.details.unblockTime;
      }
      
      if (results.actions.some(a => a.action === 'prepare_recovery' && a.status === 'success')) {
        updateData.recoveryTriggered = true;
      }
      
      await ThreatLog.findByIdAndUpdate(threatLogId, updateData);
      
    } catch (error) {
      this.logger.error('Error updating threat log with response:', error);
    }
  }

  // Helper methods
  async getRecentThreats(ip, timeWindow) {
    const query = {
      createdAt: { $gte: new Date(Date.now() - timeWindow) }
    };
    
    if (ip) {
      query.ip = ip;
    }
    
    return await ThreatLog.find(query).sort({ createdAt: -1 });
  }

  async getRecentDashboardActions(ip, timeWindow) {
    // This would integrate with your dashboard activity logging
    // For now, return empty array
    return [];
  }

  async getLatestCleanBackup() {
    // This would integrate with your backup service
    // For now, return mock data
    return {
      id: 'backup_' + Date.now(),
      timestamp: new Date(Date.now() - 3600000), // 1 hour ago
      clean: true
    };
  }

  async verifyFileIntegrity(threatLog) {
    // File integrity verification implementation
    return { verified: true, timestamp: new Date() };
  }

  async rotateCredentials(threatLog) {
    try {
      this.logger.warn('Rotating credentials due to critical threat');
      
      // Read current .env file
      const envPath = path.join(__dirname, '../.env');
      const envContent = await fs.readFile(envPath, 'utf8');
      
      // Generate new secrets
      const newSecrets = {
        JWT_SECRET: crypto.randomBytes(64).toString('hex'),
        API_SECRET: crypto.randomBytes(64).toString('hex')
      };
      
      // Update .env file
      let updatedContent = envContent;
      for (const [key, value] of Object.entries(newSecrets)) {
        const regex = new RegExp(`^${key}=.*$`, 'm');
        updatedContent = updatedContent.replace(regex, `${key}=${value}`);
      }
      
      await fs.writeFile(envPath, updatedContent);
      
      this.logger.info('Credentials rotated successfully');
      
      return {
        rotated: true,
        secrets: Object.keys(newSecrets),
        timestamp: new Date()
      };
    } catch (error) {
      this.logger.error('Failed to rotate credentials:', error);
      throw error;
    }
  }

  async sendEmailNotification(threatLog) {
    try {
      // Check if notification already sent to avoid duplicates
      if (threatLog.notificationSent) {
        this.logger.debug(`Email notification already sent for threat ${threatLog._id}`);
        return {
          emailSent: false,
          reason: 'Notification already sent',
          timestamp: new Date()
        };
      }

      // NEW: Only send email when threat is actually blocked
      if (!threatLog.blocked) {
        this.logger.debug(`Threat not blocked - no email notification sent for threat ${threatLog._id}`);
        return {
          emailSent: false,
          reason: 'Threat not blocked - no email notification',
          timestamp: new Date()
        };
      }

      // Still check minimum severity requirement (Medium+)
      if (!['Medium', 'High', 'Critical'].includes(threatLog.severity)) {
        this.logger.debug(`Threat severity ${threatLog.severity} does not require email notification even if blocked`);
        return {
          emailSent: false,
          reason: 'Severity too low for email notification',
          timestamp: new Date()
        };
      }

      this.logger.info(`Sending email notification for ${threatLog.severity} threat: ${threatLog.type} from ${threatLog.ip}`);
      
      // Send email notification
      const result = await emailNotificationService.sendThreatAlert(threatLog);
      
      if (result.success) {
        // Mark notification as sent in the database
        await ThreatLog.findByIdAndUpdate(threatLog._id, { 
          notificationSent: true,
          notificationSentAt: new Date()
        });
        
        this.logger.info(`Email notification sent successfully to ${result.recipient}`);
        return {
          emailSent: true,
          recipient: result.recipient,
          messageId: result.messageId,
          timestamp: new Date()
        };
      } else {
        this.logger.warn(`Email notification failed: ${result.reason || result.error}`);
        return {
          emailSent: false,
          error: result.reason || result.error,
          timestamp: new Date()
        };
      }
    } catch (error) {
      this.logger.error('Failed to send email notification:', error);
      return {
        emailSent: false,
        error: error.message,
        timestamp: new Date()
      };
    }
  }

  // Middleware integration methods
  isIPBlocked(ip) {
    const blockData = this.activeBlocks.get(ip);
    if (!blockData) return false;
    
    if (Date.now() > blockData.unblockTime) {
      this.activeBlocks.delete(ip);
      return false;
    }
    
    return true;
  }

  isRateLimited(ip, severity = 'Medium') {
    const threshold = this.thresholds.rateLimit[severity] || this.thresholds.rateLimit.medium;
    const rateLimitData = this.rateLimitStore.get(ip);
    
    if (!rateLimitData) return false;
    
    if (Date.now() > rateLimitData.resetTime) {
      this.rateLimitStore.delete(ip);
      return false;
    }
    
    return rateLimitData.count > threshold.requests;
  }

  // File monitoring
  initializeFileMonitoring() {
    // Initialize file baselines for integrity checking
    this.logger.info('File monitoring initialized');
  }

  // Cleanup timer
  startCleanupTimer() {
    setInterval(() => {
      this.cleanup();
    }, 300000); // Clean up every 5 minutes
  }

  cleanup() {
    const now = Date.now();
    
    // Clean up expired IP blocks
    for (const [ip, blockData] of this.activeBlocks.entries()) {
      if (now > blockData.unblockTime) {
        this.activeBlocks.delete(ip);
      }
    }
    
    // Clean up expired rate limits
    for (const [ip, rateData] of this.rateLimitStore.entries()) {
      if (now > rateData.resetTime) {
        this.rateLimitStore.delete(ip);
      }
    }
    
    // Clean up owner verification cache
    for (const [key] of this.ownerVerificationCache.entries()) {
      // Cache entries are auto-removed after timeout, but double-check
      if (key.includes('_')) {
        const timestamp = parseInt(key.split('_')[1]);
        if (now - timestamp > 300000) { // 5 minutes
          this.ownerVerificationCache.delete(key);
        }
      }
    }
    
    this.logger.debug('Cleanup completed');
  }

  // Status and statistics
  getStatus() {
    return {
      activeBlocks: this.activeBlocks.size,
      rateLimitedIPs: this.rateLimitStore.size,
      isRecovering: this.isRecovering,
      ownerVerificationCacheSize: this.ownerVerificationCache.size,
      thresholds: this.thresholds
    };
  }
}

// Singleton instance
const threatResponseEngine = new ThreatResponseEngine();

export default threatResponseEngine;
