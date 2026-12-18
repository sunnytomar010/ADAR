import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import { getMySites, getMyThreatLogs, getMyNotifications } from '../controller/dataIsolationController.js';

const router = express.Router();

// All routes require JWT authentication
router.use(authenticate);

// Get user's own sites
router.get('/sites', getMySites);

// Get threat logs for user's sites only
router.get('/threat-logs', getMyThreatLogs);

// Get notifications for user's sites only
router.get('/notifications', getMyNotifications);

export default router;
