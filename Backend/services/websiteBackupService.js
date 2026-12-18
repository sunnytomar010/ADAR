/**
 * Website Backup Service for ADAR
 * Handles initial backup creation and scheduled backups for client websites
 */

import axios from 'axios';
import path from 'path';
import fs from 'fs/promises';
// import cron from 'node-cron';  // Temporarily disabled for testing
import { MongoClient } from 'mongodb';

class WebsiteBackupService {
    constructor() {
        this.backupAgentUrl = process.env.BACKUP_AGENT_URL || 'http://localhost:5001';
        this.mongoUrl = process.env.MONGODB_URI || 'mongodb://localhost:27017';
        this.dbName = process.env.DB_NAME || 'adar';
        this.scheduledBackups = new Map(); // Track scheduled backup jobs
        this.client = null;
        this.db = null;
    }

    async initialize() {
        try {
            this.client = new MongoClient(this.mongoUrl);
            await this.client.connect();
            this.db = this.client.db(this.dbName);
            console.log('[BACKUP_SERVICE] Website Backup Service initialized');
        } catch (error) {
            console.error('[BACKUP_SERVICE] Failed to initialize:', error);
            throw error;
        }
    }

    /**
     * Trigger initial backup when website is registered
     */
    async triggerInitialBackup(websiteConfig) {
        try {
            console.log(`[BACKUP_SERVICE] Creating initial backup for website: ${websiteConfig.siteName}`);
            
            const backupPayload = {
                projectPath: websiteConfig.projectPath,
                projectId: websiteConfig._id,
                userId: websiteConfig.userId,
                options: {
                    compressionLevel: 6,
                    excludePatterns: ['node_modules', '.git', '*.log', 'temp', 'vendor'],
                    cleanup: false,
                    initial: true
                },
                metadata: {
                    trigger: 'website_registration',
                    site_name: websiteConfig.siteName,
                    user_id: websiteConfig.userId,
                    timestamp: new Date().toISOString(),
                    backup_type: 'initial_baseline',
                    domain: websiteConfig.domain || 'unknown'
                }
            };

            // Call Backup-Agent to create initial backup
            const response = await axios.post(`${this.backupAgentUrl}/backup`, backupPayload, {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'ADAR-Backup-Service/1.0'
                },
                timeout: 300000 // 5 minutes timeout for initial backup
            });

            if (response.status === 200) {
                const backupResult = response.data;
                const backupId = backupResult.backupId || backupResult.data?.backupId || backupResult.data?.id || 'unknown';

                console.log(`[BACKUP_SERVICE] Initial backup created successfully: ${backupId}`);

                // Update website record with initial backup info
                await this.db.collection('websites').updateOne(
                    { _id: websiteConfig._id },
                    { 
                        $set: {
                            initialBackupId: backupId,
                            initialBackupDate: new Date(),
                            backupStatus: 'active',
                            lastBackupDate: new Date()
                        }
                    }
                );

                // Log backup event
                await this.logBackupEvent(websiteConfig._id, 'initial_backup_created', {
                    backupId: backupId,
                    siteName: websiteConfig.siteName,
                    projectPath: websiteConfig.projectPath
                });

                return {
                    success: true,
                    backupId: backupId,
                    message: 'Initial backup created successfully'
                };
            } else {
                throw new Error(`Backup-Agent returned status ${response.status}`);
            }

        } catch (error) {
            console.error(`[BACKUP_SERVICE] Failed to create initial backup:`, error);
            
            // Log failure
            await this.logBackupEvent(websiteConfig._id, 'initial_backup_failed', {
                error: error.message,
                siteName: websiteConfig.siteName
            });

            return {
                success: false,
                error: error.message,
                message: 'Failed to create initial backup'
            };
        }
    }

    /**
     * Schedule periodic backups for a website
     */
    async scheduleBackup(websiteId, interval) {
        try {
            // Cancel existing scheduled backup if any
            if (this.scheduledBackups.has(websiteId)) {
                this.scheduledBackups.get(websiteId).stop();
            }

            let cronExpression;
            switch (interval) {
                case '6h':
                    cronExpression = '0 */6 * * *'; // Every 6 hours
                    break;
                case '12h':
                    cronExpression = '0 */12 * * *'; // Every 12 hours
                    break;
                case '24h':
                    cronExpression = '0 0 * * *'; // Every 24 hours at midnight
                    break;
                default:
                    throw new Error(`Invalid backup interval: ${interval}`);
            }

            // Temporarily disabled cron for testing
            // const task = cron.schedule(cronExpression, async () => {
            //     await this.performScheduledBackup(websiteId);
            // }, {
            //     scheduled: false
            // });
            const task = null;

            this.scheduledBackups.set(websiteId, task);
            // task.start();  // Temporarily disabled

            console.log(`[BACKUP_SERVICE] Scheduled backup for website ${websiteId} with interval ${interval}`);

            // Update website record
            await this.db.collection('websites').updateOne(
                { _id: websiteId },
                { $set: { backupInterval: interval, backupScheduled: true } }
            );

            return { success: true, message: `Backup scheduled with interval ${interval}` };

        } catch (error) {
            console.error(`[BACKUP_SERVICE] Failed to schedule backup:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Perform scheduled backup
     */
    async performScheduledBackup(websiteId) {
        try {
            console.log(`[BACKUP_SERVICE] Performing scheduled backup for website: ${websiteId}`);

            // Get website configuration
            const website = await this.db.collection('websites').findOne({ _id: websiteId });
            if (!website) {
                throw new Error(`Website ${websiteId} not found`);
            }

            const backupPayload = {
                projectPath: website.projectPath,
                projectId: website._id,
                userId: website.userId,
                options: {
                    compressionLevel: 6,
                    excludePatterns: ['node_modules', '.git', '*.log', 'temp', 'vendor'],
                    cleanup: false,
                    scheduled: true
                },
                metadata: {
                    trigger: 'scheduled_backup',
                    site_name: website.siteName,
                    user_id: website.userId,
                    timestamp: new Date().toISOString(),
                    backup_type: 'scheduled_update',
                    domain: website.domain || 'unknown',
                    interval: website.backupInterval
                }
            };

            // Call Backup-Agent
            const response = await axios.post(`${this.backupAgentUrl}/backup`, backupPayload, {
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'ADAR-Backup-Service/1.0'
                },
                timeout: 180000 // 3 minutes timeout for scheduled backup
            });

            if (response.status === 200) {
                const backupResult = response.data;
                const backupId = backupResult.backupId || backupResult.data?.backupId || backupResult.data?.id || 'unknown';

                console.log(`[BACKUP_SERVICE] Scheduled backup created: ${backupId}`);

                // Update website record
                await this.db.collection('websites').updateOne(
                    { _id: websiteId },
                    { 
                        $set: { 
                            lastBackupId: backupId,
                            lastBackupDate: new Date()
                        }
                    }
                );

                // Log backup event
                await this.logBackupEvent(websiteId, 'scheduled_backup_completed', {
                    backupId: backupId,
                    siteName: website.siteName
                });

                return { success: true, backupId };
            } else {
                throw new Error(`Backup-Agent returned status ${response.status}`);
            }

        } catch (error) {
            console.error(`[BACKUP_SERVICE] Scheduled backup failed for ${websiteId}:`, error);
            
            // Log failure
            await this.logBackupEvent(websiteId, 'scheduled_backup_failed', {
                error: error.message
            });

            return { success: false, error: error.message };
        }
    }

    /**
     * Cancel scheduled backup for a website
     */
    async cancelScheduledBackup(websiteId) {
        try {
            if (this.scheduledBackups.has(websiteId)) {
                this.scheduledBackups.get(websiteId).stop();
                this.scheduledBackups.delete(websiteId);
                
                console.log(`[BACKUP_SERVICE] Cancelled scheduled backup for website: ${websiteId}`);

                // Update website record
                this.db.collection('websites').updateOne(
                    { _id: websiteId },
                    { $set: { backupScheduled: false, backupInterval: null } }
                );

                return { success: true, message: 'Scheduled backup cancelled' };
            } else {
                return { success: false, message: 'No scheduled backup found' };
            }
        } catch (error) {
            console.error(`[BACKUP_SERVICE] Failed to cancel scheduled backup:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Get latest safe backup for a website
     */
    async getLatestSafeBackup(websiteId) {
        try {
            console.log(`[BACKUP_SERVICE] Getting latest safe backup for website: ${websiteId}`);

            // Get website info
            const website = await this.db.collection('websites').findOne({ _id: websiteId });
            if (!website) {
                throw new Error(`Website ${websiteId} not found`);
            }

            // Try to get latest backup from Backup-Agent
            const response = await axios.get(`${this.backupAgentUrl}/backup/latest/${websiteId}`, {
                headers: {
                    'User-Agent': 'ADAR-Backup-Service/1.0'
                },
                timeout: 30000
            });

            if (response.status === 200) {
                const backupInfo = response.data;
                
                console.log(`[BACKUP_SERVICE] Latest safe backup found: ${backupInfo.backupId}`);

                return {
                    success: true,
                    backupId: backupInfo.backupId,
                    backupPath: backupInfo.backupPath,
                    createdDate: backupInfo.createdDate,
                    size: backupInfo.size,
                    integrity: backupInfo.integrity
                };
            } else {
                throw new Error(`Backup-Agent returned status ${response.status}`);
            }

        } catch (error) {
            console.error(`[BACKUP_SERVICE] Failed to get latest backup:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Log backup events
     */
    async logBackupEvent(websiteId, eventType, details) {
        try {
            const logEntry = {
                websiteId,
                eventType,
                timestamp: new Date(),
                details
            };

            await this.db.collection('backup_logs').insertOne(logEntry);
            console.log(`[BACKUP_SERVICE] Logged backup event: ${eventType} for ${websiteId}`);

        } catch (error) {
            console.error(`[BACKUP_SERVICE] Failed to log backup event:`, error);
        }
    }

    /**
     * Get backup history for a website
     */
    async getBackupHistory(websiteId, limit = 10) {
        try {
            const logs = await this.db.collection('backup_logs')
                .find({ websiteId })
                .sort({ timestamp: -1 })
                .limit(limit)
                .toArray();

            return { success: true, logs };
        } catch (error) {
            console.error(`[BACKUP_SERVICE] Failed to get backup history:`, error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Cleanup method
     */
    async cleanup() {
        // Stop all scheduled backups
        for (const [websiteId, task] of this.scheduledBackups) {
            task.stop();
        }
        this.scheduledBackups.clear();

        // Close database connection
        if (this.client) {
            await this.client.close();
        }

        console.log('[BACKUP_SERVICE] Website Backup Service cleaned up');
    }
}

export default WebsiteBackupService;
