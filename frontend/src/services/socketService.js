// services/socketService.js
import { io } from 'socket.io-client';
import { toast } from 'react-hot-toast';

/**
 * Enhanced Socket Service for ADAR Frontend
 * Handles real-time communication with backend
 */

class SocketService {
  constructor() {
    this.socket = null;
    this.connected = false;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.reconnectDelay = 1000;
    this.eventHandlers = new Map();
    this.userId = null;
    this.token = null;
  }

  /**
   * Connect to Socket.io server
   * @param {string} token - JWT authentication token
   * @param {string} userId - User ID for room joining
   */
  connect(token, userId = null) {
    try {
      this.token = token;
      this.userId = userId;

      const socketURL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:5000';
      
      this.socket = io(socketURL, {
        auth: {
          token: token
        },
        transports: ['websocket', 'polling'],
        timeout: 10000,
        reconnection: true,
        reconnectionAttempts: this.maxReconnectAttempts,
        reconnectionDelay: this.reconnectDelay
      });

      this.setupEventListeners();
      
      return this.socket;
    } catch (error) {
      console.error('Socket connection error:', error);
      return null;
    }
  }

  /**
   * Setup core socket event listeners
   */
  setupEventListeners() {
    if (!this.socket) return;

    // Connection events
    this.socket.on('connect', () => {
      console.log('✅ Socket connected');
      this.connected = true;
    });

    this.socket.on('disconnect', (reason) => {
      console.log('❌ Socket disconnected:', reason);
      this.connected = false;
    });

    this.socket.on('connect_error', (error) => {
      console.error('❌ Socket connection error:', error);
      this.connected = false;
    });

    // Security event listeners
    this.socket.on('threat_detected', (data) => {
      console.log('Threat detected:', data);
      this.handleThreatDetected(data);
    });

    this.socket.on('ip_blocked', (data) => {
      console.log('IP blocked:', data);
      this.handleIpBlocked(data);
    });

    this.socket.on('auto_recovery_triggered', (data) => {
      console.log('Auto recovery triggered:', data);
      this.handleAutoRecovery(data);
    });

    this.socket.on('backup_completed', (data) => {
      console.log('Backup completed:', data);
      this.handleBackupCompleted(data);
    });

    this.socket.on('attack_blocked', (data) => {
      console.log('Attack blocked:', data);
      this.handleAttackBlocked(data);
    });

    // System event listeners
    this.socket.on('system_alert', (data) => {
      console.log('System alert:', data);
      this.handleSystemAlert(data);
    });

    this.socket.on('user_notification', (data) => {
      console.log('User notification:', data);
      this.handleUserNotification(data);
    });
  }

  /**
   * Handle threat detection events
   * @param {Object} data - Threat data
   */
  handleThreatDetected(data) {
    const { threat_type, severity, ip, confidence, timestamp } = data;
    
    // Show appropriate toast based on severity
    const toastOptions = {
      duration: severity === 'CRITICAL' ? 10000 : 5000,
      position: 'top-right'
    };

    if (severity === 'CRITICAL') {
      toast.error(`🚨 Critical Threat: ${threat_type} from ${ip}`, toastOptions);
    } else if (severity === 'HIGH') {
      toast.error(`⚠️ High Severity Threat: ${threat_type}`, toastOptions);
    } else if (severity === 'MEDIUM') {
      toast.warning(`⚡ Medium Threat Detected: ${threat_type}`, toastOptions);
    } else {
      toast(`📊 Low Severity Threat: ${threat_type}`, toastOptions);
    }

    // Emit to custom handlers
    this.emit('threat_detected', data);
  }

  /**
   * Handle IP blocking events
   * @param {Object} data - IP block data
   */
  handleIpBlocked(data) {
    const { ip, reason, duration } = data;
    
    toast.error(`🛡️ IP Blocked: ${ip} - ${reason}`, {
      duration: 4000,
      position: 'top-right'
    });

    this.emit('ip_blocked', data);
  }

  /**
   * Handle auto-recovery events
   * @param {Object} data - Recovery data
   */
  handleAutoRecovery(data) {
    const { projectId, backupId, reason, status } = data;
    
    if (status === 'started') {
      toast.loading(`🔄 Auto-Recovery Started: ${reason}`, {
        id: `recovery-${projectId}`,
        duration: 0
      });
    } else if (status === 'completed') {
      toast.success(`✅ Auto-Recovery Completed`, {
        id: `recovery-${projectId}`,
        duration: 5000
      });
    } else if (status === 'failed') {
      toast.error(`❌ Auto-Recovery Failed`, {
        id: `recovery-${projectId}`,
        duration: 5000
      });
    }

    this.emit('auto_recovery_triggered', data);
  }

  /**
   * Handle backup completion events
   * @param {Object} data - Backup data
   */
  handleBackupCompleted(data) {
    const { projectId, success, message } = data;
    
    if (success) {
      toast.success(`💾 Backup Completed: ${projectId}`, {
        duration: 4000,
        position: 'top-right'
      });
    } else {
      toast.error(`❌ Backup Failed: ${message}`, {
        duration: 4000,
        position: 'top-right'
      });
    }

    this.emit('backup_completed', data);
  }

  /**
   * Handle attack blocking events
   * @param {Object} data - Attack block data
   */
  handleAttackBlocked(data) {
    const { attackType, ip, action } = data;
    
    toast(`🛡️ Attack Blocked: ${attackType} from ${ip}`, {
      duration: 3000,
      position: 'top-right'
    });

    this.emit('attack_blocked', data);
  }

  /**
   * Handle system alert events
   * @param {Object} data - Alert data
   */
  handleSystemAlert(data) {
    const { level, message, title } = data;
    
    const toastOptions = {
      duration: 6000,
      position: 'top-center'
    };

    if (level === 'critical') {
      toast.error(`🚨 ${title}: ${message}`, toastOptions);
    } else if (level === 'warning') {
      toast.warning(`⚠️ ${title}: ${message}`, toastOptions);
    } else {
      toast(`ℹ️ ${title}: ${message}`, toastOptions);
    }

    this.emit('system_alert', data);
  }

  /**
   * Handle user notification events
   * @param {Object} data - Notification data
   */
  handleUserNotification(data) {
    const { type, message, title } = data;
    
    toast(`${title}: ${message}`, {
      duration: 4000,
      position: 'bottom-right'
    });

    this.emit('user_notification', data);
  }

  /**
   * Emit custom event
   * @param {string} event - Event name
   * @param {Object} data - Event data
   */
  emit(event, data) {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      handlers.forEach(handler => {
        try {
          handler(data);
        } catch (error) {
          console.error(`Error in event handler for ${event}:`, error);
        }
      });
    }
  }

  /**
   * Add event listener
   * @param {string} event - Event name
   * @param {Function} handler - Event handler
   */
  on(event, handler) {
    if (!this.eventHandlers.has(event)) {
      this.eventHandlers.set(event, []);
    }
    this.eventHandlers.get(event).push(handler);
  }

  /**
   * Remove event listener
   * @param {string} event - Event name
   * @param {Function} handler - Event handler to remove
   */
  off(event, handler) {
    const handlers = this.eventHandlers.get(event);
    if (handlers) {
      const index = handlers.indexOf(handler);
      if (index > -1) {
        handlers.splice(index, 1);
      }
    }
  }

  /**
   * Remove all event listeners for an event
   * @param {string} event - Event name
   */
  removeAllListeners(event) {
    this.eventHandlers.delete(event);
  }

  /**
   * Join a room
   * @param {string} room - Room name
   */
  joinRoom(room) {
    if (this.socket && this.connected) {
      this.socket.emit('join', room);
    }
  }

  /**
   * Leave a room
   * @param {string} room - Room name
   */
  leaveRoom(room) {
    if (this.socket && this.connected) {
      this.socket.emit('leave', room);
    }
  }

  /**
   * Send custom event to server
   * @param {string} event - Event name
   * @param {Object} data - Event data
   */
  send(event, data) {
    if (this.socket && this.connected) {
      this.socket.emit(event, data);
    } else {
      console.warn('Socket not connected, cannot send event:', event);
    }
  }

  /**
   * Get connection status
   */
  isConnected() {
    return this.connected;
  }

  /**
   * Get socket instance
   */
  getSocket() {
    return this.socket;
  }

  /**
   * Disconnect from socket
   */
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
      this.connected = false;
      this.eventHandlers.clear();
    }
  }

  /**
   * Reconnect to socket
   */
  reconnect() {
    this.disconnect();
    if (this.token) {
      this.connect(this.token, this.userId);
    }
  }

  /**
   * Get connection statistics
   */
  getStats() {
    return {
      connected: this.connected,
      reconnectAttempts: this.reconnectAttempts,
      maxReconnectAttempts: this.maxReconnectAttempts,
      eventHandlersCount: this.eventHandlers.size,
      userId: this.userId
    };
  }
}

// Create singleton instance
const socketService = new SocketService();

export default socketService;
