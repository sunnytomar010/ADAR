/**
 * Website Management Routes for ADAR Backend
 * Handles website registration, initial backup creation, and scheduled backup management
 */

const express = require('express');
const router = express.Router();
const WebsiteBackupService = require('../services/websiteBackupService');
const { ObjectId } = require('mongodb');

// Initialize backup service
const backupService = new WebsiteBackupService();

/**
 * Register a new website and trigger initial backup
 * POST /api/websites
 */
router.post('/', async (req, res) => {
    try {
        const { siteName, projectPath, userId, domain, backupInterval } = req.body;
        
        // Validate required fields
        if (!siteName || !projectPath || !userId) {
            return res.status(400).json({
                success: false,
                error: 'MISSING_FIELDS',
                message: 'siteName, projectPath, and userId are required'
            });
        }
        
        // Generate unique site ID
        const siteId = `site_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
        
        const websiteConfig = {
            _id: siteId,
            siteName,
            projectPath,
            userId,
            domain: domain || null,
            backupInterval: backupInterval || null,
            status: 'registering',
            createdAt: new Date(),
            updatedAt: new Date()
        };
        
        // Insert website into database
        const db = req.app.locals.db;
        const result = await db.collection('websites').insertOne(websiteConfig);
        
        if (result.acknowledged) {
            // Trigger initial backup
            const backupResult = await backupService.triggerInitialBackup(websiteConfig);
            
            if (backupResult.success) {
                // Schedule periodic backups if interval is specified
                if (backupInterval) {
                    await backupService.scheduleBackup(siteId, backupInterval);
                }
                
                return res.status(201).json({
                    success: true,
                    message: 'Website registered and initial backup created successfully',
                    website: {
                        _id: siteId,
                        siteName,
                        projectPath,
                        userId,
                        domain,
                        backupInterval,
                        initialBackupId: backupResult.backupId,
                        status: 'active'
                    },
                    backup: backupResult
                });
            } else {
                // Website registered but backup failed
                return res.status(201).json({
                    success: true,
                    message: 'Website registered but initial backup failed',
                    website: websiteConfig,
                    backup: backupResult,
                    warning: 'Initial backup failed - please check backup configuration'
                });
            }
        } else {
            throw new Error('Failed to register website');
        }
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error registering website:', error);
        return res.status(500).json({
            success: false,
            error: 'REGISTRATION_FAILED',
            message: 'Failed to register website',
            details: error.message
        });
    }
});

/**
 * Get all websites for a user
 * GET /api/websites?userId=user_123
 */
router.get('/', async (req, res) => {
    try {
        const { userId } = req.query;
        
        const db = req.app.locals.db;
        let query = {};
        
        if (userId) {
            query.userId = userId;
        }
        
        const websites = await db.collection('websites')
            .find(query)
            .sort({ createdAt: -1 })
            .toArray();
        
        return res.status(200).json({
            success: true,
            websites: websites.map(site => ({
                ...site,
                _id: site._id.toString()
            }))
        });
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error fetching websites:', error);
        return res.status(500).json({
            success: false,
            error: 'FETCH_FAILED',
            message: 'Failed to fetch websites',
            details: error.message
        });
    }
});

/**
 * Get website by ID
 * GET /api/websites/:siteId
 */
router.get('/:siteId', async (req, res) => {
    try {
        const { siteId } = req.params;
        
        const db = req.app.locals.db;
        const website = await db.collection('websites').findOne({ _id: siteId });
        
        if (!website) {
            return res.status(404).json({
                success: false,
                error: 'WEBSITE_NOT_FOUND',
                message: 'Website not found'
            });
        }
        
        return res.status(200).json({
            success: true,
            website: {
                ...website,
                _id: website._id.toString()
            }
        });
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error fetching website:', error);
        return res.status(500).json({
            success: false,
            error: 'FETCH_FAILED',
            message: 'Failed to fetch website',
            details: error.message
        });
    }
});

/**
 * Update website backup schedule
 * PUT /api/websites/:siteId/backup-schedule
 */
router.put('/:siteId/backup-schedule', async (req, res) => {
    try {
        const { siteId } = req.params;
        const { backupInterval } = req.body;
        
        if (!backupInterval) {
            return res.status(400).json({
                success: false,
                error: 'MISSING_INTERVAL',
                message: 'backupInterval is required'
            });
        }
        
        // Validate backup interval
        const validIntervals = ['6h', '12h', '24h'];
        if (!validIntervals.includes(backupInterval)) {
            return res.status(400).json({
                success: false,
                error: 'INVALID_INTERVAL',
                message: 'backupInterval must be one of: 6h, 12h, 24h'
            });
        }
        
        // Update backup schedule
        const scheduleResult = await backupService.scheduleBackup(siteId, backupInterval);
        
        if (scheduleResult.success) {
            return res.status(200).json({
                success: true,
                message: 'Backup schedule updated successfully',
                backupInterval: backupInterval
            });
        } else {
            return res.status(500).json({
                success: false,
                error: 'SCHEDULE_FAILED',
                message: 'Failed to update backup schedule',
                details: scheduleResult.error
            });
        }
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error updating backup schedule:', error);
        return res.status(500).json({
            success: false,
            error: 'SCHEDULE_FAILED',
            message: 'Failed to update backup schedule',
            details: error.message
        });
    }
});

/**
 * Cancel backup schedule for a website
 * DELETE /api/websites/:siteId/backup-schedule
 */
router.delete('/:siteId/backup-schedule', async (req, res) => {
    try {
        const { siteId } = req.params;
        
        const cancelResult = await backupService.cancelScheduledBackup(siteId);
        
        if (cancelResult.success) {
            return res.status(200).json({
                success: true,
                message: 'Backup schedule cancelled successfully'
            });
        } else {
            return res.status(400).json({
                success: false,
                error: 'CANCEL_FAILED',
                message: 'Failed to cancel backup schedule',
                details: cancelResult.error
            });
        }
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error cancelling backup schedule:', error);
        return res.status(500).json({
            success: false,
            error: 'CANCEL_FAILED',
            message: 'Failed to cancel backup schedule',
            details: error.message
        });
    }
});

/**
 * Get backup history for a website
 * GET /api/websites/:siteId/backup-history
 */
router.get('/:siteId/backup-history', async (req, res) => {
    try {
        const { siteId } = req.params;
        const { limit = 10 } = req.query;
        
        const historyResult = await backupService.getBackupHistory(siteId, parseInt(limit));
        
        if (historyResult.success) {
            return res.status(200).json({
                success: true,
                backupHistory: historyResult.logs
            });
        } else {
            return res.status(500).json({
                success: false,
                error: 'HISTORY_FAILED',
                message: 'Failed to fetch backup history',
                details: historyResult.error
            });
        }
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error fetching backup history:', error);
        return res.status(500).json({
            success: false,
            error: 'HISTORY_FAILED',
            message: 'Failed to fetch backup history',
            details: error.message
        });
    }
});

/**
 * Trigger manual backup for a website
 * POST /api/websites/:siteId/backup
 */
router.post('/:siteId/backup', async (req, res) => {
    try {
        const { siteId } = req.params;
        
        // Get website info
        const db = req.app.locals.db;
        const website = await db.collection('websites').findOne({ _id: siteId });
        
        if (!website) {
            return res.status(404).json({
                success: false,
                error: 'WEBSITE_NOT_FOUND',
                message: 'Website not found'
            });
        }
        
        // Trigger manual backup
        const backupResult = await backupService.performScheduledBackup(siteId);
        
        if (backupResult.success) {
            return res.status(200).json({
                success: true,
                message: 'Manual backup created successfully',
                backup: backupResult
            });
        } else {
            return res.status(500).json({
                success: false,
                error: 'BACKUP_FAILED',
                message: 'Failed to create manual backup',
                details: backupResult.error
            });
        }
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error creating manual backup:', error);
        return res.status(500).json({
            success: false,
            error: 'BACKUP_FAILED',
            message: 'Failed to create manual backup',
            details: error.message
        });
    }
});

/**
 * Delete a website
 * DELETE /api/websites/:siteId
 */
router.delete('/:siteId', async (req, res) => {
    try {
        const { siteId } = req.params;
        
        // Cancel scheduled backup first
        await backupService.cancelScheduledBackup(siteId);
        
        // Delete website from database
        const db = req.app.locals.db;
        const result = await db.collection('websites').deleteOne({ _id: siteId });
        
        if (result.deletedCount > 0) {
            return res.status(200).json({
                success: true,
                message: 'Website deleted successfully'
            });
        } else {
            return res.status(404).json({
                success: false,
                error: 'WEBSITE_NOT_FOUND',
                message: 'Website not found'
            });
        }
        
    } catch (error) {
        console.error('[WEBSITE_ROUTES] Error deleting website:', error);
        return res.status(500).json({
            success: false,
            error: 'DELETE_FAILED',
            message: 'Failed to delete website',
            details: error.message
        });
    }
});

module.exports = router;
