// Database Backup Routes for ADAR System
// REST API endpoints for MongoDB backup and restore operations

import express from 'express';
import databaseBackupController from '../controller/databaseBackupController.js';
import { authenticate } from '../middlewares/auth.js';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(authenticate);

// Backup Operations
router.post('/backup', databaseBackupController.createBackup);
router.get('/backups', databaseBackupController.listBackups);
router.get('/backup/status', databaseBackupController.getBackupStatus);
router.post('/backup/emergency', databaseBackupController.emergencyBackup);
router.post('/backup/test-config', databaseBackupController.testConfiguration);

// Restore Operations
router.post('/restore', databaseBackupController.restoreFromBackup);
router.get('/restore/status', databaseBackupController.getRestoreStatus);
router.get('/restore/backups', databaseBackupController.listAvailableBackups);
router.post('/restore/emergency', databaseBackupController.emergencyRestore);

// Validation and Verification
router.post('/backup/validate/:backupId', databaseBackupController.validateBackup);

// Logs and Monitoring
router.get('/logs', databaseBackupController.getOperationLogs);

export default router;
