import express from 'express';
import { authenticate } from '../middlewares/auth.js';
import emailNotificationService from '../services/emailNotificationService.js';
import Site from '../models/siteModel.js';

const router = express.Router();

// Send test email
router.post('/send-test-email', authenticate, async (req, res) => {
  try {
    const { recipientEmail, siteId } = req.body;

    if (!recipientEmail) {
      return res.status(400).json({
        success: false,
        error: 'Recipient email is required'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recipientEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid email format'
      });
    }

    // If siteId is provided, verify it exists and user has access
    if (siteId) {
      const site = await Site.findById(siteId);
      if (!site) {
        return res.status(404).json({
          success: false,
          error: 'Site not found'
        });
      }
    }

    const result = await emailNotificationService.sendTestEmail(recipientEmail, siteId);

    if (result.success) {
      res.status(200).json({
        success: true,
        message: 'Test email sent successfully',
        messageId: result.messageId,
        recipient: result.recipient
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error
      });
    }
  } catch (error) {
    console.error('Error sending test email:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send test email'
    });
  }
});

// Get email notification service status
router.get('/status', authenticate, async (req, res) => {
  try {
    const status = emailNotificationService.getStatus();
    res.status(200).json({
      success: true,
      status: status
    });
  } catch (error) {
    console.error('Error getting email service status:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get email service status'
    });
  }
});

// Send threat alert email (called by Monitor service)
router.post('/send-threat-alert', async (req, res) => {
  try {
    const { threat_type, severity, ip, payload, site, timestamp } = req.body;

    // Validate required fields
    if (!threat_type || !severity || !ip) {
      return res.status(400).json({
        success: false,
        error: 'Missing required fields: threat_type, severity, ip'
      });
    }

    // Prepare threat data for email service
    const threatData = {
      type: threat_type,
      severity: severity,
      ip: ip,
      payload: payload || '',
      site: site || 'Unknown',
      timestamp: timestamp || new Date().toISOString(),
      // Add additional fields that email service expects
      threat_type: threat_type,
      createdAt: timestamp || new Date()
    };

    // Send email notification
    const result = await emailNotificationService.sendThreatAlert(threatData);

    if (result.success) {
      res.status(200).json({
        success: true,
        message: 'Threat alert email sent successfully',
        messageId: result.messageId,
        recipient: result.recipient
      });
    } else {
      res.status(500).json({
        success: false,
        error: result.error || result.reason || 'Failed to send threat alert'
      });
    }
  } catch (error) {
    console.error('Error sending threat alert email:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to send threat alert email'
    });
  }
});

export default router;
