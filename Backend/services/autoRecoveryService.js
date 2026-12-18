// services/autoRecoveryService.js
import enhancedBackupAgentService from './enhancedBackupAgentService.js';
import loggingService from './loggingService.js';
import { createLogger } from './logger.js';
import { blockIp } from './protectionManager.js';

const logger = createLogger('auto-recovery-service');

/**
 * Auto-Recovery Service
 * Handles automated recovery triggered by threat detection
 */

class AutoRecoveryService {
  constructor() {
    this.activeRecoveries = new Map(); // projectId -> recovery info
    this.recoveryThresholds = {
      CRITICAL: 0.9,    // 90% confidence
      HIGH: 0.8,        // 80% confidence
      MEDIUM: 0.7,      // 70% confidence (manual review required)
      LOW: 0.6          // 60% confidence (no auto-recovery)
    };
    this.cooldownPeriod = 5 * 60 * 1000; // 5 minutes between recoveries for same project
  }

  /**
   * Check if auto-recovery should be triggered based on threat data
   * @param {Object} threatData - Threat detection data
   * @param {string} threatData.ip - Source IP
   * @param {string} threatData.threatType - Type of threat
   * @param {string} threatData.severity - Threat severity
   * @param {number} threatData.score - Confidence score (0-1)
   * @param {string} threatData.projectId - Target project ID
   * @param {Object} threatData.metadata - Additional threat metadata
   */
  async shouldTriggerRecovery(threatData) {
    try {
      // Check if recovery is already in progress for this project
      if (this.activeRecoveries.has(threatData.projectId)) {
        logger.info(`Recovery already in progress for project: ${threatData.projectId}`);
        return false;
      }

      // Check cooldown period
      const lastRecovery = this.activeRecoveries.get(threatData.projectId);
      if (lastRecovery && (Date.now() - lastRecovery.startTime) < this.cooldownPeriod) {
        logger.info(`Recovery cooldown active for project: ${threatData.projectId}`);
        return false;
      }

      // Check severity and confidence thresholds
      const threshold = this.recoveryThresholds[threatData.severity.toUpperCase()];
      if (!threshold) {
        logger.warn(`Unknown severity level: ${threatData.severity}`);
        return false;
      }

      const confidence = threatData.score / 100; // Convert score to 0-1 scale
      if (confidence < threshold) {
        logger.info(`Confidence too low for auto-recovery: ${confidence} < ${threshold}`);
        return false;
      }

      // Check for specific threat types that should trigger recovery
      const recoveryTriggeringThreats = [
        'SQL_INJECTION',
        'XSS',
        'COMMAND_INJECTION',
        'FILE_INCLUSION',
        'CODE_INJECTION',
        'DDoS_ATTACK',
        'BRUTE_FORCE',
        'DATA_BREACH'
      ];

      if (!recoveryTriggeringThreats.includes(threatData.threatType)) {
        logger.info(`Threat type does not trigger auto-recovery: ${threatData.threatType}`);
        return false;
      }

      logger.info(`Auto-recovery criteria met for project: ${threatData.projectId}`);
      return true;
    } catch (error) {
      logger.error('Error checking recovery criteria:', error);
      return false;
    }
  }

  /**
   * Trigger automated recovery for a project
   * @param {Object} recoveryData - Recovery trigger data
   * @param {string} recoveryData.projectId - Project ID
   * @param {string} recoveryData.threatId - Associated threat ID
   * @param {string} recoveryData.threatType - Type of threat
   * @param {string} recoveryData.severity - Threat severity
   * @param {string} recoveryData.reason - Recovery reason
   * @param {Object} recoveryData.metadata - Additional metadata
   */
  async triggerAutoRecovery(recoveryData) {
    try {
      logger.info(`Starting auto-recovery for project: ${recoveryData.projectId}`);

      // Mark recovery as active
      this.activeRecoveries.set(recoveryData.projectId, {
        startTime: Date.now(),
        threatId: recoveryData.threatId,
        threatType: recoveryData.threatType,
        status: 'starting'
      });

      // Log recovery start
      const logResult = await loggingService.logRecovery({
        projectId: recoveryData.projectId,
        backupId: 'latest', // Will be determined by backup-agent
        triggerReason: recoveryData.reason || `Auto-recovery triggered by ${recoveryData.threatType}`,
        triggerType: 'auto',
        metadata: {
          threatId: recoveryData.threatId,
          threatType: recoveryData.threatType,
          severity: recoveryData.severity,
          triggeredBy: 'auto-recovery-service',
          ...recoveryData.metadata
        }
      });

      if (!logResult.success) {
        throw new Error(`Failed to log recovery: ${logResult.error}`);
      }

      const recoveryId = logResult.recoveryId;

      // Get latest backup for the project
      const backupResult = await enhancedBackupAgentService.getLatestBackup(recoveryData.projectId);
      
      if (!backupResult.success || !backupResult.data) {
        throw new Error(`No backup available for project: ${recoveryData.projectId}`);
      }

      const latestBackup = backupResult.data;
      const targetPath = recoveryData.targetPath || `/var/www/${recoveryData.projectId}`;

      // Trigger restore operation
      const restoreResult = await enhancedBackupAgentService.restoreBackup({
        projectId: recoveryData.projectId,
        backupId: latestBackup.backupId,
        targetPath: targetPath,
        options: {
          autoRecovery: true,
          threatId: recoveryData.threatId,
          preserveConfig: true,
          verifyIntegrity: true
        }
      });

      if (!restoreResult.success) {
        throw new Error(`Restore failed: ${restoreResult.error}`);
      }

      // Update recovery status
      await loggingService.updateRecoveryStatus(recoveryId, 'completed', {
        backupId: latestBackup.backupId,
        targetPath: targetPath,
        restoreResult: restoreResult.data,
        startTime: Date.now()
      });

      // Clear active recovery
      this.activeRecoveries.delete(recoveryData.projectId);

      logger.info(`Auto-recovery completed successfully for project: ${recoveryData.projectId}`);

      return {
        success: true,
        recoveryId,
        backupId: latestBackup.backupId,
        targetPath,
        duration: Date.now() - this.activeRecoveries.get(recoveryData.projectId)?.startTime
      };

    } catch (error) {
      logger.error(`Auto-recovery failed for project: ${recoveryData.projectId}`, error);

      // Update recovery status to failed
      const activeRecovery = this.activeRecoveries.get(recoveryData.projectId);
      if (activeRecovery && recoveryData.recoveryId) {
        await loggingService.updateRecoveryStatus(recoveryData.recoveryId, 'failed', {
          error: error.message,
          startTime: activeRecovery.startTime
        });
      }

      // Clear active recovery
      this.activeRecoveries.delete(recoveryData.projectId);

      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Process threat detection and potentially trigger recovery
   * @param {Object} threatData - Threat detection data
   */
  async processThreat(threatData) {
    try {
      logger.info(`Processing threat for potential auto-recovery: ${threatData.threatType}`);

      // First, log the threat
      await loggingService.logThreat(threatData);

      // Check if recovery should be triggered
      const shouldRecover = await this.shouldTriggerRecovery(threatData);

      if (shouldRecover) {
        // Block the malicious IP immediately
        blockIp(threatData.ip, 60 * 60 * 1000); // Block for 1 hour

        // Trigger auto-recovery
        const recoveryResult = await this.triggerAutoRecovery({
          projectId: threatData.projectId,
          threatId: threatData.threatId || 'unknown',
          threatType: threatData.threatType,
          severity: threatData.severity,
          reason: `High severity ${threatData.threatType} detected from IP ${threatData.ip}`,
          metadata: {
            sourceIp: threatData.ip,
            confidence: threatData.score,
            payload: threatData.payload,
            endpoint: threatData.endpoint
          }
        });

        return {
          threatLogged: true,
          recoveryTriggered: true,
          recoveryResult,
          ipBlocked: true
        };
      } else {
        // Just log the threat and potentially block IP based on severity
        let ipBlocked = false;
        if (threatData.severity === 'CRITICAL' || threatData.severity === 'HIGH') {
          blockIp(threatData.ip, 30 * 60 * 1000); // Block for 30 minutes
          ipBlocked = true;
        }

        return {
          threatLogged: true,
          recoveryTriggered: false,
          reason: 'Recovery criteria not met',
          ipBlocked
        };
      }

    } catch (error) {
      logger.error('Error processing threat for auto-recovery:', error);
      return {
        threatLogged: false,
        recoveryTriggered: false,
        error: error.message
      };
    }
  }

  /**
   * Get active recovery status
   * @param {string} projectId - Project ID
   */
  getActiveRecovery(projectId) {
    return this.activeRecoveries.get(projectId);
  }

  /**
   * Get all active recoveries
   */
  getAllActiveRecoveries() {
    return Array.from(this.activeRecoveries.entries()).map(([projectId, recovery]) => ({
      projectId,
      ...recovery
    }));
  }

  /**
   * Cancel active recovery
   * @param {string} projectId - Project ID
   */
  async cancelRecovery(projectId) {
    try {
      const activeRecovery = this.activeRecoveries.get(projectId);
      if (!activeRecovery) {
        return {
          success: false,
          error: 'No active recovery found for this project'
        };
      }

      // Clear active recovery
      this.activeRecoveries.delete(projectId);

      logger.info(`Recovery cancelled for project: ${projectId}`);

      return {
        success: true,
        message: 'Recovery cancelled successfully'
      };
    } catch (error) {
      logger.error('Error cancelling recovery:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Update recovery thresholds
   * @param {Object} newThresholds - New threshold values
   */
  updateThresholds(newThresholds) {
    this.recoveryThresholds = { ...this.recoveryThresholds, ...newThresholds };
    logger.info('Recovery thresholds updated:', this.recoveryThresholds);
  }

  /**
   * Get recovery statistics
   */
  async getRecoveryStats() {
    try {
      const stats = await loggingService.getRecoveryHistory();
      
      if (!stats.success) {
        throw new Error(stats.error);
      }

      const recentRecoveries = stats.data.filter(r => 
        new Date(r.startTime) > new Date(Date.now() - 24 * 60 * 60 * 1000)
      );

      return {
        success: true,
        data: {
          totalRecoveries: stats.data.length,
          recent24h: recentRecoveries.length,
          activeRecoveries: this.activeRecoveries.size,
          averageRecoveryTime: this.calculateAverageRecoveryTime(stats.data),
          successRate: this.calculateSuccessRate(stats.data),
          thresholds: this.recoveryThresholds
        }
      };
    } catch (error) {
      logger.error('Error getting recovery stats:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Calculate average recovery time
   * @param {Array} recoveries - Recovery history
   */
  calculateAverageRecoveryTime(recoveries) {
    const completedRecoveries = recoveries.filter(r => r.status === 'completed' && r.duration);
    if (completedRecoveries.length === 0) return 0;

    const totalTime = completedRecoveries.reduce((sum, r) => sum + r.duration, 0);
    return Math.round(totalTime / completedRecoveries.length);
  }

  /**
   * Calculate recovery success rate
   * @param {Array} recoveries - Recovery history
   */
  calculateSuccessRate(recoveries) {
    if (recoveries.length === 0) return 0;
    const successful = recoveries.filter(r => r.status === 'completed').length;
    return ((successful / recoveries.length) * 100).toFixed(2);
  }
}

// Create singleton instance
const autoRecoveryService = new AutoRecoveryService();

export default autoRecoveryService;
