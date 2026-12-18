const express = require('express');
const rateLimit = require('express-rate-limit');
const RestoreController = require('../controllers/restoreController');

const router = express.Router();

// Rate limiting for restore operations
const restoreLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // Limit each IP to 10 restore requests per windowMs
  message: {
    success: false,
    error: 'Too many restore requests, please try again later'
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
 * @route   POST /restore
 * @desc    Restore files from backup
 * @access  Public
 * @body    {
 *   "backupId": "string",
 *   "restorePath": "string",
 *   "projectId": "string",
 *   "userId": "string",
 *   "options": {
 *     "overwrite": "boolean",
 *     "preserveStructure": "boolean"
 *   }
 * }
 */
router.post('/', restoreLimiter, RestoreController.handleRestore);

/**
 * @route   POST /restore/validate
 * @desc    Validate restore request before performing restore
 * @access  Public
 * @body    {
 *   "backupId": "string",
 *   "restorePath": "string"
 * }
 */
router.post('/validate', readLimiter, RestoreController.validateRestoreRequest);

/**
 * @route   GET /restore/:backupId
 * @desc    Get restore information
 * @access  Public
 * @param   backupId - Backup ID
 */
router.get('/:backupId', readLimiter, RestoreController.getRestoreInfo);

/**
 * @route   GET /restore/:backupId/preview
 * @desc    Preview restore operation (file list without actual restore)
 * @access  Public
 * @param   backupId - Backup ID
 */
router.get('/:backupId/preview', readLimiter, RestoreController.previewRestore);

module.exports = router;
