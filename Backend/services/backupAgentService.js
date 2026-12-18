import axios from 'axios';
import { createLogger } from './logger.js';

const logger = createLogger('backup-agent-service');
const BACKUP_AGENT_URL = process.env.BACKUP_AGENT_URL || 'http://localhost:5001';
const BACKUP_AGENT_API_KEY = process.env.BACKUP_AGENT_API_KEY || process.env.API_KEY || 'adar-test-key-123';

class BackupAgentService {
  constructor() {
    this.client = axios.create({
      baseURL: BACKUP_AGENT_URL,
      timeout: 120000, // 120 seconds timeout (2 minutes) for large projects
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': BACKUP_AGENT_API_KEY,
      },
    });

    // Request interceptor for logging
    this.client.interceptors.request.use(
      (config) => {
        logger.info(`Backup-Agent API Call: ${config.method?.toUpperCase()} ${config.url}`);
        return config;
      },
      (error) => {
        logger.error('Backup-Agent request error:', error);
        return Promise.reject(error);
      }
    );

    // Response interceptor for logging
    this.client.interceptors.response.use(
      (response) => {
        logger.info(`Backup-Agent Response: ${response.status} ${response.config.url}`);
        return response;
      },
      (error) => {
        logger.error('Backup-Agent response error:', {
          status: error.response?.status,
          url: error.config?.url,
          message: error.message,
          data: error.response?.data,
        });
        return Promise.reject(error);
      }
    );
  }

  /**
   * Create a backup via Backup-Agent
   * @param {Object} options - Backup options
   * @param {string} options.projectId - Project identifier
   * @param {string} options.projectPath - Project path to backup
   * @param {string} options.userId - User identifier
   * @param {Object} options.backupConfig - Backup configuration (optional)
   * @returns {Promise<Object>} Backup result
   */
  async createBackup(options) {
    try {
      const response = await this.client.post('/backup', {
        projectId: options.projectId,
        projectPath: options.projectPath,
        userId: options.userId || 'system',
        backupConfig: options.backupConfig || {
          incremental: false,
          compression: true,
          encryption: true,
        },
        timestamp: new Date().toISOString(),
      });

      return {
        success: true,
        message: 'Backup created successfully',
        data: response.data,
      };
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          message: 'Backup-Agent service is not running',
          error: 'SERVICE_UNAVAILABLE',
        };
      }

      return {
        success: false,
        message: error.response?.data?.message || 'Failed to create backup',
        error: error.response?.data?.error || 'BACKUP_ERROR',
        details: error.response?.data,
      };
    }
  }

  /**
   * Restore a backup via Backup-Agent
   * @param {Object} options - Restore options
   * @param {string} options.projectId - Project identifier
   * @param {string} options.backupId - Backup identifier to restore
   * @param {string} options.targetPath - Target path for restore
   * @param {string} options.recoveryType - Type of recovery ('manual' | 'auto-heal')
   * @returns {Promise<Object>} Restore result
   */
  async restoreBackup(options) {
    try {
      const response = await this.client.post('/restore', {
        projectId: options.projectId,
        backupId: options.backupId,
        restorePath: options.targetPath,
        recoveryType: options.recoveryType || 'manual',
        timestamp: new Date().toISOString(),
      });

      return {
        success: true,
        message: 'Restore initiated successfully',
        data: response.data,
      };
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          message: 'Backup-Agent service is not running',
          error: 'SERVICE_UNAVAILABLE',
        };
      }

      return {
        success: false,
        message: error.response?.data?.message || 'Failed to restore backup',
        error: error.response?.data?.error || 'RESTORE_ERROR',
        details: error.response?.data,
      };
    }
  }

  /**
   * Get backup list from Backup-Agent
   * @param {string} projectId - Project identifier
   * @returns {Promise<Object>} Backup list result
   */
  async getBackupList(projectId) {
      if (!projectId) {
        throw new Error("projectId cannot be undefined");
      }
      
      logger.info("Backup-Agent API Request", {
        method: 'GET',
        endpoint: `/backup?projectId=${projectId}`,
        projectId: projectId
      });
      
      try {
        // Use the correct /backup endpoint with projectId parameter
        const response = await this.client.get(`/backup?projectId=${projectId}`);

        return {
          success: true,
          message: 'Backup list retrieved successfully',
          data: {
            data: response.data.data,
            count: response.data.count
          },
        };
      } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          message: 'Backup-Agent service is not running',
          error: 'SERVICE_UNAVAILABLE',
        };
      }

      return {
        success: false,
        message: error.response?.data?.message || 'Failed to retrieve backup list',
        error: error.response?.data?.error || 'LIST_ERROR',
        details: error.response?.data,
      };
    }
  }

  /**
   * Get latest stable backup for a project
   * @param {string} projectId - Project identifier
   * @returns {Promise<Object>} Latest stable backup result
   */
  async getLatestStableBackup(projectId) {
    try {
      // Use the correct /backup endpoint with projectId parameter
      const response = await this.client.get(`/backup?projectId=${projectId}`);

      if (!response.data.success || !response.data.data || !response.data.data.length) {
        return {
          success: false,
          message: 'No backups found',
          error: 'NO_BACKUPS',
        };
      }

      // Get the latest backup from the list
      const backups = response.data.data;
      const latestBackup = backups.sort(
        (a, b) => new Date(b.createdAt || b.timestamp) - new Date(a.createdAt || a.timestamp)
      )[0];

      return {
        success: true,
        message: 'Latest stable backup retrieved successfully',
        data: latestBackup,
      };
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          message: 'Backup-Agent service is not running',
          error: 'SERVICE_UNAVAILABLE',
        };
      }

      if (error.response?.status === 404) {
        return {
          success: false,
          message: 'No stable backup found',
          error: 'NO_STABLE_BACKUP',
        };
      }

      return {
        success: false,
        message: error.response?.data?.message || 'Failed to retrieve latest stable backup',
        error: error.response?.data?.error || 'LATEST_STABLE_ERROR',
        details: error.response?.data,
      };
    }
  }

  /**
   * Check Backup-Agent health
   * @returns {Promise<Object>} Health check result
   */
  async healthCheck() {
    try {
      const response = await this.client.get('/health');

      return {
        success: true,
        message: 'Backup-Agent is healthy',
        data: response.data,
      };
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          message: 'Backup-Agent service is not running',
          error: 'SERVICE_UNAVAILABLE',
        };
      }

      return {
        success: false,
        message: 'Backup-Agent health check failed',
        error: 'HEALTH_CHECK_ERROR',
        details: error.response?.data,
      };
    }
  }

  /**
   * Delete a backup via Backup-Agent
   * @param {string} projectId - Project identifier (not used in current API)
   * @param {string} backupId - Backup identifier to delete
   * @returns {Promise<Object>} Delete result
   */
  async deleteBackup(projectId, backupId) {
    try {
      // Use the correct /backup/:backupId endpoint
      const response = await this.client.delete(`/backup/${backupId}`);

      return {
        success: true,
        message: 'Backup deleted successfully',
        data: response.data,
      };
    } catch (error) {
      if (error.code === 'ECONNREFUSED') {
        return {
          success: false,
          message: 'Backup-Agent service is not running',
          error: 'SERVICE_UNAVAILABLE',
        };
      }

      return {
        success: false,
        message: error.response?.data?.message || 'Failed to delete backup',
        error: error.response?.data?.error || 'DELETE_ERROR',
        details: error.response?.data,
      };
    }
  }
}

export default new BackupAgentService();
