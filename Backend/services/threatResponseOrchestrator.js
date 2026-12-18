// Threat Response Orchestrator for ADAR System
// Integrates threat detection with automated backup and recovery workflows

import { EventEmitter } from 'events';
import databaseBackupService from './databaseBackupService.js';
import { createLogger } from './logger.js';
import { threatEvents } from './protectionManager.js';

class ThreatResponseOrchestrator extends EventEmitter {
  constructor() {
    super();
    this.isHandlingThreat = false;
    this.threatHistory = new Map();
    this.logger = createLogger('threat-response');
    this.responseThresholds = {
      criticalThreats: 3,      // Number of critical threats before emergency backup
      highThreats: 10,         // Number of high threats before backup
      timeWindow: 300000,      // 5 minutes in milliseconds
      databaseCorruptionIndicators: [
        'connection_refused',
        'authentication_failed',
        'database_locked',
        'data_corruption_detected'
      ]
    };
    
    this.initializeThreatMonitoring();
  }

  initializeThreatMonitoring() {
    // Subscribe to threat events from protection manager
    threatEvents.on('threat', (threat) => {
      this.handleThreatEvent(threat);
    });

    this.logger.info('Threat Response Orchestrator initialized');
  }

  async handleThreatEvent(threat) {
    if (this.isHandlingThreat) {
      this.logger.warn('Threat response already in progress, queuing new threat');
      return;
    }

    try {
      this.isHandlingThreat = true;
      
      this.logger.warn(`Processing threat event: ${threat.threat_type}, severity: ${threat.severity}, action: ${threat.action}`);
      
      // Record threat in history
      this.recordThreat(threat);
      
      // Analyze threat pattern and determine response
      const responsePlan = await this.analyzeThreatAndPlanResponse(threat);
      
      if (responsePlan.shouldAct) {
        await this.executeResponsePlan(responsePlan);
      }

      this.emit('threatProcessed', { threat, responsePlan });
      
    } catch (error) {
      this.logger.error('Error in threat response orchestration:', error);
      this.emit('threatResponseError', { threat, error });
    } finally {
      this.isHandlingThreat = false;
    }
  }

  recordThreat(threat) {
    const now = Date.now();
    const key = `${threat.ip}_${threat.threat_type}`;
    
    // Initialize or update threat history for this IP/type
    if (!this.threatHistory.has(key)) {
      this.threatHistory.set(key, []);
    }
    
    const history = this.threatHistory.get(key);
    history.push({
      timestamp: now,
      threat: { ...threat }
    });
    
    // Clean old entries outside time window
    const cutoff = now - this.responseThresholds.timeWindow;
    this.threatHistory.set(key, history.filter(entry => entry.timestamp > cutoff));
    
    this.logger.debug(`Threat recorded for ${key}: ${history.length} threats in time window`);
  }

  async analyzeThreatAndPlanResponse(threat) {
    const responsePlan = {
      shouldAct: false,
      actions: [],
      severity: threat.severity,
      reasoning: []
    };

    // 1. Immediate critical threat handling
    if (threat.severity === 'Critical') {
      responsePlan.shouldAct = true;
      responsePlan.actions.push('emergency_backup');
      responsePlan.reasoning.push('Critical severity threat detected');
    }

    // 2. Pattern-based threat analysis
    const threatPattern = this.analyzeThreatPattern(threat);
    if (threatPattern.isAttackCampaign) {
      responsePlan.shouldAct = true;
      responsePlan.actions.push('emergency_backup');
      responsePlan.reasoning.push('Attack campaign detected');
    }

    // 3. Database-specific threat indicators
    if (this.isDatabaseRelatedThreat(threat)) {
      responsePlan.shouldAct = true;
      responsePlan.actions.push('database_integrity_check');
      responsePlan.reasoning.push('Database-related threat detected');
      
      if (threat.severity === 'High' || threat.severity === 'Critical') {
        responsePlan.actions.push('emergency_backup');
      }
    }

    // 4. Recovery action triggers
    if (threat.action === 'recover') {
      responsePlan.shouldAct = true;
      responsePlan.actions.push('damage_assessment');
      responsePlan.reasoning.push('Recovery action requested by detection system');
    }

    // 5. Threshold-based response
    const thresholdBreached = this.checkThreatThresholds(threat);
    if (thresholdBreached.breached) {
      responsePlan.shouldAct = true;
      responsePlan.actions.push('preventative_backup');
      responsePlan.reasoning.push(`Threshold breached: ${thresholdBreached.reason}`);
    }

    this.logger.info(`Threat analysis complete. Actions: ${responsePlan.actions.join(', ')}`);
    return responsePlan;
  }

  analyzeThreatPattern(threat) {
    const key = `${threat.ip}_${threat.threat_type}`;
    const history = this.threatHistory.get(key) || [];
    
    const isAttackCampaign = history.length >= 5; // 5+ similar threats
    const isEscalating = history.length >= 3 && this.isSeverityEscalating(history);
    const isDistributed = this.isDistributedAttack(threat.ip);
    
    return {
      isAttackCampaign,
      isEscalating,
      isDistributed,
      threatCount: history.length,
      timeSpan: history.length > 0 ? Date.now() - history[0].timestamp : 0
    };
  }

  isSeverityEscalating(history) {
    if (history.length < 3) return false;
    
    const severities = ['Low', 'Medium', 'High', 'Critical'];
    const recentThreats = history.slice(-3);
    
    for (let i = 1; i < recentThreats.length; i++) {
      const prevSeverity = severities.indexOf(recentThreats[i-1].threat.severity);
      const currSeverity = severities.indexOf(recentThreats[i].threat.severity);
      
      if (currSeverity > prevSeverity) {
        return true;
      }
    }
    
    return false;
  }

  isDistributedAttack(ip) {
    // Simple heuristic: check if multiple IPs are involved in similar attacks
    // In a real implementation, this would analyze patterns across all IPs
    return false;
  }

  isDatabaseRelatedThreat(threat) {
    const dbIndicators = [
      'database',
      'mongodb',
      'sql',
      'injection',
      'authentication',
      'connection'
    ];
    
    const threatText = `${threat.threat_type} ${threat.payload || ''}`.toLowerCase();
    return dbIndicators.some(indicator => threatText.includes(indicator));
  }

  checkThreatThresholds(threat) {
    const now = Date.now();
    const cutoff = now - this.responseThresholds.timeWindow;
    
    // Count threats by severity in time window
    let criticalCount = 0;
    let highCount = 0;
    
    for (const [key, history] of this.threatHistory.entries()) {
      for (const entry of history) {
        if (entry.timestamp > cutoff) {
          if (entry.threat.severity === 'Critical') criticalCount++;
          else if (entry.threat.severity === 'High') highCount++;
        }
      }
    }
    
    if (criticalCount >= this.responseThresholds.criticalThreats) {
      return { breached: true, reason: `Critical threshold: ${criticalCount} critical threats` };
    }
    
    if (highCount >= this.responseThresholds.highThreats) {
      return { breached: true, reason: `High threshold: ${highCount} high threats` };
    }
    
    return { breached: false };
  }

  async executeResponsePlan(responsePlan) {
    this.logger.info(`Executing threat response plan: ${responsePlan.actions.join(', ')}`);
    
    for (const action of responsePlan.actions) {
      try {
        await this.executeResponseAction(action, responsePlan);
      } catch (error) {
        this.logger.error(`Failed to execute response action ${action}:`, error);
        // Continue with other actions even if one fails
      }
    }
  }

  async executeResponseAction(action, responsePlan) {
    switch (action) {
      case 'emergency_backup':
        this.logger.warn('Executing emergency backup due to critical threat');
        await databaseBackupService.triggerEmergencyBackup('critical_threat');
        this.emit('emergencyBackupTriggered', { reason: 'critical_threat', responsePlan });
        break;

      case 'preventative_backup':
        this.logger.info('Executing preventative backup due to threat threshold');
        await databaseBackupService.performBackup('threat_threshold');
        this.emit('preventativeBackupTriggered', { reason: 'threat_threshold', responsePlan });
        break;

      case 'database_integrity_check':
        this.logger.info('Performing database integrity check');
        // This would integrate with your existing integrity service
        const integrityResult = await this.performDatabaseIntegrityCheck();
        if (!integrityResult.healthy) {
          this.logger.error('Database integrity check failed, triggering emergency backup');
          await databaseBackupService.triggerEmergencyBackup('integrity_failure');
        }
        this.emit('integrityCheckCompleted', integrityResult);
        break;

      case 'damage_assessment':
        this.logger.info('Performing damage assessment');
        const assessment = await this.performDamageAssessment();
        if (assessment.requiresRestore) {
          this.logger.warn('Damage assessment indicates restore may be necessary');
          // Note: Actual restore would require human confirmation
          this.emit('restoreRecommended', assessment);
        }
        this.emit('damageAssessmentCompleted', assessment);
        break;

      default:
        this.logger.warn(`Unknown response action: ${action}`);
    }
  }

  async performDatabaseIntegrityCheck() {
    // This would integrate with your existing integrity service
    // For now, return a placeholder result
    try {
      // Simulate integrity check
      this.logger.info('Checking database integrity...');
      
      // In real implementation, this would:
      // 1. Check database connectivity
      // 2. Verify critical collections exist
      // 3. Check data consistency
      // 4. Validate indexes
      
      return {
        healthy: true,
        checks: {
          connectivity: 'pass',
          collections: 'pass',
          consistency: 'pass',
          indexes: 'pass'
        },
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      this.logger.error('Database integrity check failed:', error);
      return {
        healthy: false,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  async performDamageAssessment() {
    // Assess potential damage from recent threats
    try {
      this.logger.info('Assessing damage from recent threats...');
      
      const recentThreats = this.getRecentThreats(300000); // Last 5 minutes
      const criticalThreats = recentThreats.filter(t => t.severity === 'Critical');
      const databaseThreats = recentThreats.filter(t => this.isDatabaseRelatedThreat(t));
      
      const requiresRestore = criticalThreats.length > 0 || databaseThreats.length > 5;
      
      return {
        requiresRestore,
        assessment: {
          totalThreats: recentThreats.length,
          criticalThreats: criticalThreats.length,
          databaseThreats: databaseThreats.length,
          timeWindow: '5 minutes'
        },
        recommendation: requiresRestore ? 'Consider database restore' : 'Monitor closely',
        timestamp: new Date().toISOString()
      };
    } catch (error) {
      this.logger.error('Damage assessment failed:', error);
      return {
        requiresRestore: false,
        error: error.message,
        timestamp: new Date().toISOString()
      };
    }
  }

  getRecentThreats(timeWindow) {
    const now = Date.now();
    const cutoff = now - timeWindow;
    const recentThreats = [];
    
    for (const [key, history] of this.threatHistory.entries()) {
      for (const entry of history) {
        if (entry.timestamp > cutoff) {
          recentThreats.push(entry.threat);
        }
      }
    }
    
    return recentThreats;
  }

  // Manual trigger for testing
  async manualTriggerBackup(reason = 'manual_test') {
    this.logger.info(`Manual backup trigger: ${reason}`);
    return await databaseBackupService.performBackup('manual', { reason });
  }

  // Get threat response statistics
  getResponseStatistics() {
    const now = Date.now();
    const lastHour = now - 3600000;
    const last24Hours = now - 86400000;
    
    let hourCount = 0;
    let dayCount = 0;
    let totalThreats = 0;
    
    for (const [key, history] of this.threatHistory.entries()) {
      totalThreats += history.length;
      
      for (const entry of history) {
        if (entry.timestamp > lastHour) hourCount++;
        if (entry.timestamp > last24Hours) dayCount++;
      }
    }
    
    return {
      threatsInLastHour: hourCount,
      threatsInLast24Hours: dayCount,
      totalActiveThreats: totalThreats,
      isCurrentlyHandling: this.isHandlingThreat,
      activeIPs: this.threatHistory.size,
      thresholds: this.responseThresholds
    };
  }

  cleanup() {
    this.threatHistory.clear();
    this.logger.info('Threat Response Orchestrator cleaned up');
  }
}

// Singleton instance
const threatResponseOrchestrator = new ThreatResponseOrchestrator();

export default threatResponseOrchestrator;
