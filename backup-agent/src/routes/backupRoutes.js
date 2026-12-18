const express = require('express');
const rateLimit = require('express-rate-limit');
const BackupController = require('../controllers/backupController');

const router = express.Router();

// Rate limiting for backup operations
const backupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 backup requests per windowMs
  message: {
    success: false,
    error: 'Too many backup requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false
});

// Rate limiting for read operations
const readLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 read requests per windowMs
  message: {
    success: false,
    error: 'Too many requests, please try again later'
  },
  standardHeaders: true,
  legacyHeaders: false
});

/**
 * @route   POST /backup
 * @desc    Create a new backup
 * @access  Public
 * @body    {
 *   "projectPath": "string",
 *   "projectId": "string", 
 *   "userId": "string",
 *   "options": {
 *     "compressionLevel": "number",
 *     "excludePatterns": ["string"],
 *     "cleanup": "boolean"
 *   }
 * }
 */
router.post('/', backupLimiter, BackupController.handleBackup);

/**
 * @route   POST /backup/validate
 * @desc    Validate backup request before performing backup
 * @access  Public
 * @body    {
 *   "projectPath": "string"
 * }
 */
router.post('/validate', readLimiter, BackupController.validateBackupRequest);

/**
 * @route   GET /backup/:backupId
 * @desc    Get backup information
 * @access  Public
 * @param   backupId - Backup ID
 */
router.get('/:backupId', readLimiter, BackupController.getBackupInfo);

/**
 * @route   GET /backup
 * @desc    List backups for a project
 * @access  Public
 * @query   projectId - Project ID
 */
router.get('/', readLimiter, BackupController.listBackups);

/**
 * @route   GET /backup/latest/:projectId
 * @desc    Get latest backup for a project
 * @access  Public
 * @param   projectId - Project ID
 */
router.get('/latest/:projectId', readLimiter, BackupController.getLatestBackup);

/**
 * @route   GET /backup/latest
 * @desc    Get latest backup overall (no projectId required)
 * @access  Public
 */
router.get('/latest', readLimiter, BackupController.getLatestBackupOverall);

/**
 * @route   POST /backup/sync-pending
 * @desc    Sync pending manifests to backend
 * @access  Public
 */
router.post('/sync-pending', backupLimiter, BackupController.syncPendingManifests);

module.exports = router;
