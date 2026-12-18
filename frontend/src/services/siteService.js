import apiService from './apiService.js';

class SiteService {
  /**
   * Create a new site configuration
   * @param {Object} siteData - Site configuration data
   * @returns {Promise<Object>} Created site data
   */
  async createSite(siteData) {
    const response = await apiService.api.post('/sites', siteData);
    console.log("Backend response:", response.data);
    return response.data.data; // Backend returns { success: true, data: newSite }
  }

  /**
   * Get all sites for authenticated user
   * @returns {Promise<Array>} Array of sites
   */
  async getSites() {
    const response = await apiService.api.get('/sites');
    return response.data.data; // Backend returns { success: true, data: sites }
  }

  /**
   * Update site configuration
   * @param {string} siteId - Site ID
   * @param {Object} updateData - Data to update
   * @returns {Promise<Object>} Updated site data
   */
  async updateSite(siteId, updateData) {
    const response = await apiService.api.put(`/sites/${siteId}`, updateData);
    return response.data;
  }

  /**
   * Delete a site
   * @param {string} siteId - Site ID
   * @returns {Promise<Object>} Delete response
   */
  async deleteSite(siteId) {
    const response = await apiService.api.delete(`/sites/${siteId}`);
    return response.data;
  }

  /**
   * Generate new API key for a site
   * @param {string} siteId - Site ID
   * @returns {Promise<Object>} Updated site with new API key
   */
  async regenerateApiKey(siteId) {
    const response = await apiService.api.post(`/sites/${siteId}/regenerate-key`);
    return response.data;
  }

  /**
   * Update site recovery settings
   * @param {string} siteId - Site ID
   * @param {Object} recoverySettings - Recovery configuration
   * @returns {Promise<Object>} Updated site data
   */
  async updateRecoverySettings(siteId, recoverySettings) {
    const response = await apiService.api.put(`/sites/${siteId}/recovery`, recoverySettings);
    return response.data;
  }

  /**
   * Test monitor integration
   * @param {string} apiKey - Site API key
   * @returns {Promise<Object>} Test response
   */
  async testMonitorIntegration(apiKey) {
    const response = await apiService.api.post('/sites/test-monitor', { apiKey });
    return response.data;
  }

  /**
   * Check backup agent health
   * @returns {Promise<Object>} Health status
   */
  async checkBackupAgentHealth() {
    const response = await apiService.api.get('/backup/health');
    return response.data;
  }
}

export default new SiteService();
