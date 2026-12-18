import express from 'express';
import { createBackup, getBackups, removeBackup, getLatestStableBackup, getLatestBackup, healthCheck, receiveManifest, getBackupStatus, getBackupHistory, getRecoveryLogs, restoreBackup } from '../controller/backupController.js';
import { authenticate } from '../middlewares/auth.js';
import { verifyAgent } from '../middlewares/verifyAgent.js';

const router = express.Router();

// POST /api/backup/create - Create a new backup (user authenticated)
router.post('/create', authenticate, createBackup);

// POST /api/backup/restore - Restore from a backup (user authenticated)
router.post('/restore', authenticate, restoreBackup);

// POST /api/backup/manifest - Receive manifest from backup-agent (agent authenticated)
router.post('/manifest', verifyAgent, receiveManifest);

// GET /api/backup/health - Check Backup-Agent health
router.get('/health', healthCheck);

// GET /api/backup/latest - Get latest backup for authenticated user
router.get('/latest', authenticate, getLatestBackup);

// GET /api/backup/history - Get backup history for authenticated user
router.get('/history', authenticate, getBackupHistory);

// GET /api/backup/:site - List backups for a site
router.get('/:site', authenticate, getBackups);

// DELETE /api/backup/:site/:id - Delete a backup
router.delete('/:site/:id', authenticate, removeBackup);

// GET /api/backup/latest-stable/:site - Get latest stable backup
router.get('/latest-stable/:site', authenticate, getLatestStableBackup);

// GET /api/backup/status/:projectId - Get backup status for a project (STEP 8)
router.get('/status/:projectId', authenticate, getBackupStatus);

// GET /api/backup/recovery-logs - Get recovery logs for authenticated user
router.get('/recovery-logs', authenticate, getRecoveryLogs);

export default router;
