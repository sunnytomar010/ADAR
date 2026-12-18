import Site from '../models/siteModel.js';
import ThreatLog from '../models/ThreatLog.js';
import Notification from '../models/Notification.js';

/**
 * Get sites owned by the authenticated user
 */
export const getMySites = async (req, res) => {
  try {
    const userId = req.user.id;
    const sites = await Site.find({ userId }).sort({ createdAt: -1 });
    res.json(sites);
  } catch (error) {
    console.error('Get My Sites Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Get threat logs for sites owned by the authenticated user
 */
export const getMyThreatLogs = async (req, res) => {
  try {
    const userId = req.user.id;
    // First, get user's site IDs
    const userSites = await Site.find({ userId }).select('_id');
    const siteIds = userSites.map(site => site._id);

    // Fetch threat logs using $in operator
    const threatLogs = await ThreatLog.find({ siteId: { $in: siteIds } })
      .populate('siteId', 'site')
      .sort({ createdAt: -1 });

    res.json(threatLogs);
  } catch (error) {
    console.error('Get My Threat Logs Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};

/**
 * Get notifications for sites owned by the authenticated user
 */
export const getMyNotifications = async (req, res) => {
  try {
    const userId = req.user.id;
    // First, get user's site IDs
    const userSites = await Site.find({ userId }).select('_id');
    const siteIds = userSites.map(site => site._id);

    // Fetch notifications using $in operator
    const notifications = await Notification.find({ siteId: { $in: siteIds } })
      .populate('siteId', 'site')
      .sort({ createdAt: -1 });

    res.json(notifications);
  } catch (error) {
    console.error('Get My Notifications Error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
};
