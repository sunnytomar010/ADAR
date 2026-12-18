// services/alertService.js
import { createLogger } from './logger.js';
import loggingService from './loggingService.js';
import autoRecoveryService from './autoRecoveryService.js';

const logger = createLogger('alert-service');

/**
 * Real-time Alert Service
 * Handles system alerts and notifications
 */

class AlertService {
  constructor() {
    this.io = null;
    this.alertQueue = [];
    this.alertHistory = [];
    this.maxHistorySize = 1000;
    this.alertSubscribers = new Map();
    this.alertLevels = {
      INFO: 'info',
      WARNING: 'warning',
      ERROR: 'error',
      CRITICAL: 'critical'
    };
  }

  /**
   * Initialize alert service with Socket.io instance
   * @param {Object} io - Socket.io instance
   */
  initialize(io) {
    this.io = io;
    logger.info('Alert service initialized with Socket.io');
    
    // Setup alert processing interval
    setInterval(() => this.processAlertQueue(), 1000);
  }

  /**
   * Create and send a real-time alert
   * @param {Object} alertData - Alert data
   * @param {string} alertData.level - Alert level (info, warning, error, critical)
   * @param {string} alertData.title - Alert title
   * @param {string} alertData.message - Alert message
   * @param {string} alertData.type - Alert type (threat, recovery, system, backup)
   * @param {Object} alertData.metadata - Additional alert metadata
   * @param {string} alertData.userId - Target user ID (optional, null for broadcast)
   */
  async createAlert(alertData) {
    try {
      const alert = {
        id: this.generateAlertId(),
        timestamp: new Date(),
        level: alertData.level || 'info',
        title: alertData.title,
        message: alertData.message,
        type: alertData.type || 'system',
        metadata: alertData.metadata || {},
        userId: alertData.userId || null,
        read: false,
        acknowledged: false
      };

      // Add to queue for processing
      this.alertQueue.push(alert);
      
      // Log the alert
      logger.info(`Alert created: ${alert.level.toUpperCase()} - ${alert.title}`, alert);

      return alert;
    } catch (error) {
      logger.error('Failed to create alert:', error);
      throw error;
    }
  }

  /**
   * Process alert queue and send real-time notifications
   */
  async processAlertQueue() {
    if (this.alertQueue.length === 0 || !this.io) return;

    const alerts = this.alertQueue.splice(0, 10); // Process up to 10 alerts at a time
    
    for (const alert of alerts) {
      await this.sendAlert(alert);
    }
  }

  /**
   * Send alert to appropriate recipients
   * @param {Object} alert - Alert object
   */
  async sendAlert(alert) {
    try {
      // Add to history
      this.alertHistory.push(alert);
      if (this.alertHistory.length > this.maxHistorySize) {
        this.alertHistory.shift();
      }

      // Determine target audience
      const target = alert.userId ? alert.userId : 'all';

      // Send via Socket.io
      if (alert.userId) {
        // Send to specific user
        this.io.to(alert.userId).emit('alert', alert);
        logger.info(`Alert sent to user ${alert.userId}: ${alert.title}`);
      } else {
        // Broadcast to all connected clients
        this.io.emit('alert', alert);
        logger.info(`Alert broadcast to all: ${alert.title}`);
      }

      // Handle specific alert types
      await this.handleAlertType(alert);

    } catch (error) {
      logger.error('Failed to send alert:', error);
    }
  }

  /**
   * Handle specific alert types with custom logic
   * @param {Object} alert - Alert object
   */
  async handleAlertType(alert) {
    switch (alert.type) {
      case 'threat':
        await this.handleThreatAlert(alert);
        break;
      case 'recovery':
        await this.handleRecoveryAlert(alert);
        break;
      case 'backup':
        await this.handleBackupAlert(alert);
        break;
      case 'system':
        await this.handleSystemAlert(alert);
        break;
      default:
        // Generic alert handling
        break;
    }
  }

  /**
   * Handle threat alerts
   * @param {Object} alert - Threat alert
   */
  async handleThreatAlert(alert) {
    const { threatType, severity, ip, confidence } = alert.metadata;
    
    // Emit specific threat event
    this.io.emit('threat_detected', {
      threat_type: threatType,
      severity: severity,
      ip: ip,
      confidence: confidence,
      timestamp: alert.timestamp,
      alertId: alert.id
    });

    // Log threat
    await loggingService.logThreat({
      ip: ip,
      threatType: threatType,
      severity: severity.toUpperCase(),
      score: confidence * 100,
      payload: alert.metadata.payload || '',
      endpoint: alert.metadata.endpoint || '',
      method: alert.metadata.method || 'POST',
      userAgent: alert.metadata.userAgent || '',
      headers: alert.metadata.headers || {},
      action: this.determineThreatAction(severity, confidence),
      siteUrl: alert.metadata.siteUrl || '',
      ipReputation: alert.metadata.ipReputation || {},
      geoLocation: alert.metadata.geoLocation || {}
    });

    // Trigger auto-recovery if needed
    if (severity === 'critical' || severity === 'high') {
      await autoRecoveryService.processThreat({
        ip: ip,
        threatType: threatType,
        severity: severity.toUpperCase(),
        score: confidence * 100,
        projectId: alert.metadata.projectId,
        threatId: alert.id,
        payload: alert.metadata.payload || '',
        endpoint: alert.metadata.endpoint || ''
      });
    }
  }

  /**
   * Handle recovery alerts
   * @param {Object} alert - Recovery alert
   */
  async handleRecoveryAlert(alert) {
    const { projectId, backupId, status, reason } = alert.metadata;
    
    // Emit specific recovery event
    this.io.emit('auto_recovery_triggered', {
      projectId: projectId,
      backupId: backupId,
      status: status,
      reason: reason,
      timestamp: alert.timestamp,
      alertId: alert.id
    });

    // Log recovery
    if (status === 'started') {
      await loggingService.logRecovery({
        projectId: projectId,
        backupId: backupId,
        triggerReason: reason,
        triggerType: 'auto',
        metadata: {
          alertId: alert.id,
          triggeredBy: 'alert-service'
        }
      });
    }
  }

  /**
   * Handle backup alerts
   * @param {Object} alert - Backup alert
   */
  async handleBackupAlert(alert) {
    const { projectId, backupId, status, action } = alert.metadata;
    
    // Emit specific backup event
    this.io.emit('backup_completed', {
      projectId: projectId,
      backupId: backupId,
      status: status,
      action: action,
      timestamp: alert.timestamp,
      alertId: alert.id
    });
  }

  /**
   * Handle system alerts
   * @param {Object} alert - System alert
   */
  async handleSystemAlert(alert) {
    // Emit specific system event
    this.io.emit('system_alert', {
      level: alert.level,
      title: alert.title,
      message: alert.message,
      timestamp: alert.timestamp,
      alertId: alert.id
    });
  }

  /**
   * Determine threat action based on severity and confidence
   * @param {string} severity - Threat severity
   * @param {number} confidence - Confidence score (0-1)
   */
  determineThreatAction(severity, confidence) {
    if (severity === 'critical' && confidence > 0.8) {
      return 'recover';
    } else if (severity === 'high' && confidence > 0.7) {
      return 'block';
    } else if (severity === 'medium' && confidence > 0.6) {
      return 'throttle';
    } else {
      return 'allow';
    }
  }

  /**
   * Create threat alert
   * @param {Object} threatData - Threat data
   */
  async createThreatAlert(threatData) {
    return await this.createAlert({
      level: this.getAlertLevelFromSeverity(threatData.severity),
      title: `Threat Detected: ${threatData.threatType}`,
      message: `${threatData.threatType} detected from IP ${threatData.ip}`,
      type: 'threat',
      metadata: threatData
    });
  }

  /**
   * Create recovery alert
   * @param {Object} recoveryData - Recovery data
   */
  async createRecoveryAlert(recoveryData) {
    return await this.createAlert({
      level: 'warning',
      title: 'Auto-Recovery Triggered',
      message: `Auto-recovery started for project ${recoveryData.projectId}`,
      type: 'recovery',
      metadata: recoveryData
    });
  }

  /**
   * Create backup alert
   * @param {Object} backupData - Backup data
   */
  async createBackupAlert(backupData) {
    const level = backupData.success ? 'info' : 'error';
    const title = backupData.success ? 'Backup Completed' : 'Backup Failed';
    
    return await this.createAlert({
      level: level,
      title: title,
      message: backupData.message || `Backup ${backupData.success ? 'completed' : 'failed'} for project ${backupData.projectId}`,
      type: 'backup',
      metadata: backupData
    });
  }

  /**
   * Create system alert
   * @param {Object} systemData - System data
   */
  async createSystemAlert(systemData) {
    return await this.createAlert({
      level: systemData.level || 'info',
      title: systemData.title || 'System Alert',
      message: systemData.message,
      type: 'system',
      metadata: systemData
    });
  }

  /**
   * Get alert level from threat severity
   * @param {string} severity - Threat severity
   */
  getAlertLevelFromSeverity(severity) {
    switch (severity?.toUpperCase()) {
      case 'CRITICAL':
        return 'critical';
      case 'HIGH':
        return 'error';
      case 'MEDIUM':
        return 'warning';
      case 'LOW':
        return 'info';
      default:
        return 'info';
    }
  }

  /**
   * Generate unique alert ID
   */
  generateAlertId() {
    return `alert_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get alert history
   * @param {Object} filters - Filter options
   */
  getAlertHistory(filters = {}) {
    let filtered = [...this.alertHistory];

    // Apply filters
    if (filters.level) {
      filtered = filtered.filter(alert => alert.level === filters.level);
    }
    if (filters.type) {
      filtered = filtered.filter(alert => alert.type === filters.type);
    }
    if (filters.userId) {
      filtered = filtered.filter(alert => alert.userId === filters.userId);
    }
    if (filters.startDate) {
      filtered = filtered.filter(alert => new Date(alert.timestamp) >= new Date(filters.startDate));
    }
    if (filters.endDate) {
      filtered = filtered.filter(alert => new Date(alert.timestamp) <= new Date(filters.endDate));
    }

    // Sort by timestamp (newest first)
    filtered.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    // Apply pagination
    const page = parseInt(filters.page) || 1;
    const limit = parseInt(filters.limit) || 50;
    const startIndex = (page - 1) * limit;
    const endIndex = startIndex + limit;

    return {
      alerts: filtered.slice(startIndex, endIndex),
      total: filtered.length,
      page: page,
      limit: limit,
      pages: Math.ceil(filtered.length / limit)
    };
  }

  /**
   * Mark alert as read
   * @param {string} alertId - Alert ID
   * @param {string} userId - User ID
   */
  markAlertRead(alertId, userId) {
    const alert = this.alertHistory.find(a => a.id === alertId);
    if (alert) {
      alert.read = true;
      alert.readAt = new Date();
      alert.readBy = userId;
      
      // Notify user
      if (this.io && userId) {
        this.io.to(userId).emit('alert_read', { alertId, read: true });
      }
    }
  }

  /**
   * Acknowledge alert
   * @param {string} alertId - Alert ID
   * @param {string} userId - User ID
   */
  acknowledgeAlert(alertId, userId) {
    const alert = this.alertHistory.find(a => a.id === alertId);
    if (alert) {
      alert.acknowledged = true;
      alert.acknowledgedAt = new Date();
      alert.acknowledgedBy = userId;
      
      // Notify user
      if (this.io && userId) {
        this.io.to(userId).emit('alert_acknowledged', { alertId, acknowledged: true });
      }
    }
  }

  /**
   * Get alert statistics
   */
  getAlertStats() {
    const total = this.alertHistory.length;
    const unread = this.alertHistory.filter(a => !a.read).length;
    const unacknowledged = this.alertHistory.filter(a => !a.acknowledged).length;
    
    const byLevel = {};
    const byType = {};
    
    this.alertHistory.forEach(alert => {
      byLevel[alert.level] = (byLevel[alert.level] || 0) + 1;
      byType[alert.type] = (byType[alert.type] || 0) + 1;
    });

    return {
      total,
      unread,
      unacknowledged,
      byLevel,
      byType,
      queueSize: this.alertQueue.length
    };
  }

  /**
   * Clear alert history
   */
  clearHistory() {
    this.alertHistory = [];
    logger.info('Alert history cleared');
  }

  /**
   * Get service status
   */
  getStatus() {
    return {
      initialized: !!this.io,
      queueSize: this.alertQueue.length,
      historySize: this.alertHistory.length,
      maxHistorySize: this.maxHistorySize,
      subscribers: this.alertSubscribers.size
    };
  }
}

// Create singleton instance
const alertService = new AlertService();

export default alertService;
