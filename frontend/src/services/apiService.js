// services/apiService.js
import axios from 'axios';
import { toast } from 'react-hot-toast';

/**
 * Enhanced API Service for ADAR Frontend
 * Handles all HTTP communication with backend
 */

class ApiService {
  constructor() {
    this.baseURL = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
    this.token = null;
    
    // Create axios instance with default configuration
    this.api = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Content-Type': 'application/json'
      },
      timeout: 30000 // 30 seconds timeout
    });

    this.setupInterceptors();
  }

  /**
   * Setup request and response interceptors
   */
  setupInterceptors() {
    // Request interceptor to add auth token
    this.api.interceptors.request.use(
      (config) => {
        const token = this.getToken();
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => {
        console.error('Request error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for error handling
    this.api.interceptors.response.use(
      (response) => response,
      (error) => {
        this.handleApiError(error);
        return Promise.reject(error);
      }
    );
  }

  /**
   * Handle API errors with user-friendly messages
   * @param {Object} error - Error object
   */
  handleApiError(error) {
    let message = 'An error occurred';
    let status = 0;

    if (error.response) {
      // Server responded with error status
      status = error.response.status;
      message = error.response.data?.error || error.response.data?.message || 'Server error';
      
      switch (status) {
        case 401:
          message = 'Authentication required. Please login again.';
          this.clearToken();
          window.location.href = '/login';
          break;
        case 403:
          message = 'Access denied. You do not have permission to perform this action.';
          break;
        case 404:
          message = 'Resource not found.';
          break;
        case 429:
          message = 'Too many requests. Please try again later.';
          break;
        case 500:
          message = 'Server error. Please try again later.';
          break;
        default:
          message = `Error: ${message}`;
      }
    } else if (error.request) {
      // Network error
      message = 'Network error. Please check your connection.';
    } else {
      // Other error
      message = error.message || 'An unexpected error occurred.';
    }

    // Show error toast
    toast.error(message, {
      duration: 5000,
      position: 'top-right'
    });

    console.error('API Error:', error);
  }

  /**
   * Set authentication token
   * @param {string} token - JWT token
   */
  setToken(token) {
    this.token = token;
    localStorage.setItem('token', token);
  }

  /**
   * Get authentication token
   */
  getToken() {
    if (!this.token) {
      this.token = localStorage.getItem('token');
    }
    return this.token;
  }

  /**
   * Clear authentication token
   */
  clearToken() {
    this.token = null;
    localStorage.removeItem('token');
  }

  /**
   * Check if user is authenticated
   */
  isAuthenticated() {
    return !!this.getToken();
  }

  // ==================== AUTHENTICATION ====================

  /**
   * User login
   * @param {Object} credentials - Login credentials
   */
  async login(credentials) {
    const response = await this.api.post('/auth/login', credentials);
    if (response.data.token) {
      this.setToken(response.data.token);
    }
    return response.data;
  }

  /**
   * User logout
   */
  async logout() {
    try {
      await this.api.post('/auth/logout');
    } finally {
      this.clearToken();
    }
  }

  /**
   * Get current user profile
   */
  async getUserProfile() {
    const response = await this.api.get('/auth/user');
    return response.data;
  }

  // ==================== SITES MANAGEMENT ====================

  /**
   * Get all protected sites
   */
  async getSites() {
    const response = await this.api.get('/sites');
    return response.data;
  }

  /**
   * Create new protected site
   * @param {Object} siteData - Site configuration
   */
  async createSite(siteData) {
    const response = await this.api.post('/sites', siteData);
    return response.data;
  }

  /**
   * Update site configuration
   * @param {string} siteId - Site ID
   * @param {Object} siteData - Updated site data
   */
  async updateSite(siteId, siteData) {
    const response = await this.api.put(`/sites/${siteId}`, siteData);
    return response.data;
  }

  /**
   * Delete site
   * @param {string} siteId - Site ID
   */
  async deleteSite(siteId) {
    const response = await this.api.delete(`/sites/${siteId}`);
    return response.data;
  }

  // ==================== BACKUP OPERATIONS ====================

  /**
   * Create backup
   * @param {Object} backupConfig - Backup configuration
   */
  async createBackup(backupConfig) {
    const response = await this.api.post('/backup/create', backupConfig);
    return response.data;
  }

  /**
   * Restore from backup
   * @param {Object} restoreConfig - Restore configuration
   */
  async restoreBackup(restoreConfig) {
    const response = await this.api.post('/backup/restore', restoreConfig);
    return response.data;
  }

  /**
   * Get backup list for a project
   * @param {string} projectId - Project ID
   */
  async getBackups(projectId) {
    const response = await this.api.get(`/backup/list/${projectId}`);
    return response.data;
  }

  /**
   * Get backup status
   * @param {string} backupId - Backup ID
   */
  async getBackupStatus(backupId) {
    const response = await this.api.get(`/backup/status/${backupId}`);
    return response.data;
  }

  /**
   * Delete backup
   * @param {string} backupId - Backup ID
   */
  async deleteBackup(backupId) {
    const response = await this.api.delete(`/backup/${backupId}`);
    return response.data;
  }

  // ==================== SECURITY OPERATIONS ====================

  /**
   * Get threat logs
   * @param {Object} filters - Filter options
   */
  async getThreats(filters = {}) {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null) {
        params.append(key, filters[key]);
      }
    });

    const response = await this.api.get(`/security/threats?${params}`);
    return response.data;
  }

  /**
   * Get system statistics
   */
  async getSystemStats() {
    const response = await this.api.get('/monitor/stats');
    return response.data;
  }

  /**
   * Get recovery history
   * @param {Object} filters - Filter options
   */
  async getRecoveryHistory(filters = {}) {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null) {
        params.append(key, filters[key]);
      }
    });

    const response = await this.api.get(`/recovery/history?${params}`);
    return response.data;
  }

  /**
   * Block IP address
   * @param {string} ip - IP address to block
   * @param {Object} options - Block options
   */
  async blockIP(ip, options = {}) {
    const response = await this.api.post('/security/block-ip', { ip, ...options });
    return response.data;
  }

  /**
   * Unblock IP address
   * @param {string} ip - IP address to unblock
   */
  async unblockIP(ip) {
    const response = await this.api.post('/security/unblock-ip', { ip });
    return response.data;
  }

  /**
   * Get blocked IPs list
   */
  async getBlockedIPs() {
    const response = await this.api.get('/security/blocked-ips');
    return response.data;
  }

  // ==================== MONITORING ====================

  /**
   * Get attack analytics
   * @param {Object} filters - Filter options
   */
  async getAttackAnalytics(filters = {}) {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null) {
        params.append(key, filters[key]);
      }
    });

    const response = await this.api.get(`/monitor/analytics?${params}`);
    return response.data;
  }

  /**
   * Get system health status
   */
  async getSystemHealth() {
    const response = await this.api.get('/monitor/health');
    return response.data;
  }

  /**
   * Get user activity logs
   * @param {Object} filters - Filter options
   */
  async getUserActivity(filters = {}) {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null) {
        params.append(key, filters[key]);
      }
    });

    const response = await this.api.get(`/monitor/activity?${params}`);
    return response.data;
  }

  // ==================== NOTIFICATIONS ====================

  /**
   * Get user notifications
   * @param {Object} filters - Filter options
   */
  async getNotifications(filters = {}) {
    const params = new URLSearchParams();
    Object.keys(filters).forEach(key => {
      if (filters[key] !== undefined && filters[key] !== null) {
        params.append(key, filters[key]);
      }
    });

    const response = await this.api.get(`/notifications?${params}`);
    return response.data;
  }

  /**
   * Mark notification as read
   * @param {string} notificationId - Notification ID
   */
  async markNotificationRead(notificationId) {
    const response = await this.api.put(`/notifications/${notificationId}/read`);
    return response.data;
  }

  /**
   * Delete notification
   * @param {string} notificationId - Notification ID
   */
  async deleteNotification(notificationId) {
    const response = await this.api.delete(`/notifications/${notificationId}`);
    return response.data;
  }

  // ==================== REPORTS ====================

  /**
   * Generate security report
   * @param {Object} reportConfig - Report configuration
   */
  async generateReport(reportConfig) {
    const response = await this.api.post('/reports/generate', reportConfig);
    return response.data;
  }

  /**
   * Get available reports
   */
  async getReports() {
    const response = await this.api.get('/reports');
    return response.data;
  }

  /**
   * Download report
   * @param {string} reportId - Report ID
   */
  async downloadReport(reportId) {
    const response = await this.api.get(`/reports/${reportId}/download`, {
      responseType: 'blob'
    });
    return response.data;
  }

  // ==================== UTILITIES ====================

  /**
   * Check API health
   */
  async healthCheck() {
    try {
      const response = await this.api.get('/health');
      return {
        status: 'healthy',
        ...response.data
      };
    } catch (error) {
      return {
        status: 'unhealthy',
        error: error.message
      };
    }
  }

  /**
   * Get API version information
   */
  async getVersion() {
    const response = await this.api.get('/version');
    return response.data;
  }

  /**
   * Upload file
   * @param {FormData} formData - File data
   */
  async uploadFile(formData) {
    const response = await this.api.post('/upload', formData, {
      headers: {
        'Content-Type': 'multipart/form-data'
      }
    });
    return response.data;
  }

  /**
   * Download file
   * @param {string} fileId - File ID
   */
  async downloadFile(fileId) {
    const response = await this.api.get(`/files/${fileId}`, {
      responseType: 'blob'
    });
    return response.data;
  }
}

// Create singleton instance
const apiService = new ApiService();

export default apiService;
