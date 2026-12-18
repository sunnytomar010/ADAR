// Monitor Integration Service for ADAR System
// Bridges the Python Monitor service with the Threat Response Engine

import { EventEmitter } from 'events';
import { createLogger } from './logger.js';
import threatResponseEngine from './threatResponseEngine.js';
import automatedRecoveryService from './automatedRecoveryService.js';
import axios from 'axios';

class MonitorIntegrationService extends EventEmitter {
  constructor() {
    super();
    this.logger = createLogger('monitor-integration');
    this.monitorUrl = process.env.MONITOR_URL || 'http://localhost:8000';
    this.isConnected = false;
    this.subscriptionActive = false;
    this.lastHeartbeat = null;
    this.heartbeatInterval = null;
    
    this.initializeMonitorIntegration();
  }

  async initializeMonitorIntegration() {
    try {
      await this.connectToMonitor();
      this.startHeartbeat();
      this.setupEventHandlers();
      this.logger.info('Monitor Integration Service initialized');
    } catch (error) {
      this.logger.error('Failed to initialize monitor integration:', error);
    }
  }

  async connectToMonitor() {
    try {
      const response = await axios.get(`${this.monitorUrl}/health`, {
        timeout: 5000
      });
      
      if (response.status === 200) {
        this.isConnected = true;
        this.logger.info('Connected to Monitor service');
        this.emit('monitorConnected');
      }
    } catch (error) {
      this.isConnected = false;
      this.logger.error('Failed to connect to Monitor service:', error.message);
      throw error;
    }
  }

  setupEventHandlers() {
    // Handle threat events from automated recovery service
    automatedRecoveryService.on('recoveryCompleted', (data) => {
      this.notifyMonitor('recovery_completed', data);
    });

    automatedRecoveryService.on('recoveryFailed', (data) => {
      this.notifyMonitor('recovery_failed', data);
    });

    // Handle threat response events
    threatResponseEngine.on('threatResponse', (data) => {
      this.notifyMonitor('threat_response', data);
    });
  }

  startHeartbeat() {
    this.heartbeatInterval = setInterval(async () => {
      try {
        await this.sendHeartbeat();
      } catch (error) {
        this.logger.error('Heartbeat failed:', error);
        this.isConnected = false;
      }
    }, 30000); // 30 seconds
  }

  async sendHeartbeat() {
    try {
      const response = await axios.get(`${this.monitorUrl}/api/heartbeat`, {
        timeout: 5000
      });

      if (response.status === 200) {
        this.lastHeartbeat = new Date();
        if (!this.isConnected) {
          this.isConnected = true;
          this.emit('monitorReconnected');
        }
      }
    } catch (error) {
      throw error;
    }
  }

  // Subscribe to threat events from monitor
  async subscribeToThreatEvents() {
    if (!this.isConnected) {
      throw new Error('Not connected to Monitor service');
    }

    try {
      const response = await axios.post(`${this.monitorUrl}/api/subscribe`, {
        endpoint: `${process.env.BACKEND_URL || 'http://localhost:5000'}/api/monitor-webhook`,
        events: ['threat_detected', 'anomaly_detected', 'attack_pattern']
      }, {
        timeout: 10000
      });

      if (response.status === 200) {
        this.subscriptionActive = true;
        this.logger.info('Subscribed to Monitor threat events');
        return response.data;
      }
    } catch (error) {
      this.logger.error('Failed to subscribe to Monitor events:', error);
      throw error;
    }
  }

  // Process threat data from Monitor service
  async processMonitorThreat(threatData) {
    try {
      this.logger.info('Processing threat from Monitor:', threatData);

      // Transform Monitor threat data to our format
      const transformedThreat = this.transformMonitorThreat(threatData);
      
      // Process through threat response engine
      const response = await threatResponseEngine.processThreat(transformedThreat);
      
      // If critical threat, notify recovery service
      if (transformedThreat.severity === 'Critical') {
        automatedRecoveryService.handleCriticalThreat(transformedThreat);
      }

      // Send response back to Monitor
      await this.notifyMonitor('threat_processed', {
        originalThreat: threatData,
        response: response,
        timestamp: new Date().toISOString()
      });

      return response;

    } catch (error) {
      this.logger.error('Error processing Monitor threat:', error);
      throw error;
    }
  }

  transformMonitorThreat(monitorThreat) {
    // Transform Monitor service threat data to our internal format
    return {
      siteId: monitorThreat.site_id || monitorThreat.siteId,
      ip: monitorThreat.ip_address || monitorThreat.ip,
      type: monitorThreat.threat_type || monitorThreat.type,
      severity: this.mapSeverity(monitorThreat.severity || monitorThreat.confidence),
      payload: {
        originalData: monitorThreat,
        source: 'monitor_service',
        confidence: monitorThreat.confidence,
        indicators: monitorThreat.indicators || []
      },
      timestamp: new Date(monitorThreat.timestamp || Date.now()),
      userAgent: monitorThreat.user_agent,
      method: monitorThreat.method,
      url: monitorThreat.url
    };
  }

  mapSeverity(monitorSeverity) {
    // Map Monitor confidence/severity to our severity levels
    if (typeof monitorSeverity === 'number') {
      if (monitorSeverity >= 0.9) return 'Critical';
      if (monitorSeverity >= 0.7) return 'High';
      if (monitorSeverity >= 0.5) return 'Medium';
      return 'Low';
    }
    
    if (typeof monitorSeverity === 'string') {
      const severityMap = {
        'critical': 'Critical',
        'high': 'High',
        'medium': 'Medium',
        'low': 'Low'
      };
      return severityMap[monitorSeverity.toLowerCase()] || 'Medium';
    }
    
    return 'Medium';
  }

  // Notify Monitor service about events
  async notifyMonitor(event, data) {
    if (!this.isConnected) {
      this.logger.warn('Cannot notify Monitor: not connected');
      return false;
    }

    try {
      const response = await axios.post(`${this.monitorUrl}/api/events`, {
        event: event,
        data: data,
        source: 'threat-response-engine',
        timestamp: new Date().toISOString()
      }, {
        timeout: 5000
      });

      if (response.status === 200) {
        this.logger.debug(`Notified Monitor of event: ${event}`);
        return true;
      }
    } catch (error) {
      this.logger.error(`Failed to notify Monitor of event ${event}:`, error);
      return false;
    }
    
    return false;
  }

  // Get threat analytics from Monitor
  async getThreatAnalytics(timeWindow = 3600000) { // Default 1 hour
    if (!this.isConnected) {
      throw new Error('Not connected to Monitor service');
    }

    try {
      const response = await axios.get(`${this.monitorUrl}/api/analytics`, {
        params: {
          time_window: timeWindow,
          include_details: true
        },
        timeout: 10000
      });

      if (response.status === 200) {
        return response.data;
      }
    } catch (error) {
      this.logger.error('Failed to get threat analytics:', error);
      throw error;
    }
  }

  // Get current threat status from Monitor
  async getCurrentThreatStatus() {
    if (!this.isConnected) {
      throw new Error('Not connected to Monitor service');
    }

    try {
      const response = await axios.get(`${this.monitorUrl}/api/status`, {
        timeout: 5000
      });

      if (response.status === 200) {
        return response.data;
      }
    } catch (error) {
      this.logger.error('Failed to get threat status:', error);
      throw error;
    }
  }

  // Request model retraining in Monitor
  async requestModelRetraining(reason = 'automatic') {
    if (!this.isConnected) {
      throw new Error('Not connected to Monitor service');
    }

    try {
      const response = await axios.post(`${this.monitorUrl}/api/retrain`, {
        reason: reason,
        requested_by: 'threat-response-engine',
        timestamp: new Date().toISOString()
      }, {
        timeout: 15000 // Longer timeout for retraining
      });

      if (response.status === 200) {
        this.logger.info('Model retraining requested from Monitor');
        return response.data;
      }
    } catch (error) {
      this.logger.error('Failed to request model retraining:', error);
      throw error;
    }
  }

  // Send threat feedback to Monitor for learning
  async sendThreatFeedback(threatId, feedback) {
    if (!this.isConnected) {
      throw new Error('Not connected to Monitor service');
    }

    try {
      const response = await axios.post(`${this.monitorUrl}/api/feedback`, {
        threat_id: threatId,
        feedback: feedback,
        source: 'threat-response-engine',
        timestamp: new Date().toISOString()
      }, {
        timeout: 5000
      });

      if (response.status === 200) {
        this.logger.debug(`Sent feedback for threat ${threatId}`);
        return response.data;
      }
    } catch (error) {
      this.logger.error('Failed to send threat feedback:', error);
      throw error;
    }
  }

  // Webhook endpoint for Monitor to send events
  async handleMonitorWebhook(req, res) {
    try {
      const { event, data } = req.body;
      
      this.logger.info(`Received webhook from Monitor: ${event}`);

      switch (event) {
        case 'threat_detected':
          await this.processMonitorThreat(data);
          break;
          
        case 'anomaly_detected':
          await this.processMonitorThreat({
            ...data,
            threat_type: 'anomaly'
          });
          break;
          
        case 'attack_pattern':
          await this.processMonitorThreat({
            ...data,
            threat_type: 'attack_pattern',
            severity: 'High'
          });
          break;
          
        case 'model_updated':
          this.logger.info('Monitor model updated');
          this.emit('modelUpdated', data);
          break;
          
        default:
          this.logger.warn(`Unknown webhook event: ${event}`);
      }

      res.status(200).json({ received: true });

    } catch (error) {
      this.logger.error('Error handling Monitor webhook:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  }

  // Health check
  async healthCheck() {
    return {
      connected: this.isConnected,
      subscriptionActive: this.subscriptionActive,
      lastHeartbeat: this.lastHeartbeat,
      monitorUrl: this.monitorUrl,
      uptime: process.uptime()
    };
  }

  // Reconnect to Monitor
  async reconnect() {
    try {
      this.logger.info('Attempting to reconnect to Monitor...');
      await this.connectToMonitor();
      
      if (this.subscriptionActive) {
        await this.subscribeToThreatEvents();
      }
      
      this.logger.info('Successfully reconnected to Monitor');
    } catch (error) {
      this.logger.error('Failed to reconnect to Monitor:', error);
      throw error;
    }
  }

  // Cleanup
  cleanup() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    this.isConnected = false;
    this.subscriptionActive = false;
    this.logger.info('Monitor Integration Service cleaned up');
  }
}

// Singleton instance
const monitorIntegrationService = new MonitorIntegrationService();

export default monitorIntegrationService;
