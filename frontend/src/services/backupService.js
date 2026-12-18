import apiService from './apiService.js';

class BackupService {
  /**
   * Create a backup for a site
   * @param {Object} backupData - Backup configuration
   * @returns {Promise<Object>} Backup response
   */
  async createBackup(backupData) {
    const response = await apiService.api.post('/backup/create', backupData);
    return response.data;
  }

  /**
   * Restore from a backup
   * @param {Object} restoreData - Restore configuration
   * @returns {Promise<Object>} Restore response
   */
  async restoreBackup(restoreData) {
    const response = await apiService.api.post('/backup/restore', restoreData);
    return response.data;
  }

  /**
   * Get backup history for user
   * @returns {Promise<Array>} Array of backup records
   */
  async getBackupHistory() {
    const response = await apiService.api.get('/backup/history');
    return response.data;
  }

  /**
   * Get recovery logs
   * @returns {Promise<Array>} Array of recovery log entries
   */
  async getRecoveryLogs() {
    const response = await apiService.api.get('/backup/recovery-logs');
    return response.data;
  }

  /**
   * Get backup status
   * @param {string} backupId - Backup ID
   * @returns {Promise<Object>} Backup status
   */
  async getBackupStatus(backupId) {
    const response = await apiService.api.get(`/backup/status/${backupId}`);
    return response.data;
  }

  /**
   * Cancel ongoing backup
   * @param {string} backupId - Backup ID
   * @returns {Promise<Object>} Cancel response
   */
  async cancelBackup(backupId) {
    const response = await apiService.api.post(`/backup/cancel/${backupId}`);
    return response.data;
  }

  /**
   * Get backup agent configuration
   * @returns {Promise<Object>} Agent configuration
   */
  async getBackupAgentConfig() {
    const response = await apiService.api.get('/backup/agent-config');
    return response.data;
  }

  /**
   * Update backup agent configuration
   * @param {Object} configData - Configuration data
   * @returns {Promise<Object>} Updated configuration
   */
  async updateBackupAgentConfig(configData) {
    const response = await apiService.api.put('/backup/agent-config', configData);
    return response.data;
  }
}

export default new BackupService();
