import dotenv from 'dotenv';
dotenv.config();

import nodemailer from 'nodemailer';
import { createLogger } from './logger.js';
import NotificationSettings from '../models/NotificationSettings.js';
import User from '../models/User.js';
import Site from '../models/siteModel.js';
import ThreatLog from '../models/ThreatLog.js';
import { EventEmitter } from 'events';
// Telegram service coming soon
// import telegramService from './telegramNotificationService.js';

const logger = createLogger('email-notification-service');

class EmailNotificationService extends EventEmitter {
  constructor() {
    super();
    this.transporter = null;
    this.rateLimitStore = new Map(); // IP/email -> last sent time
    this.isConfigured = false;
    this.initializeTransporter();
  }

  initializeTransporter() {
    try {
      // Check if email configuration is available
      const emailConfig = {
        host: process.env.SMTP_HOST,
        port: parseInt(process.env.SMTP_PORT) || 587,
        secure: process.env.SMTP_SECURE === 'true', // true for 465, false for other ports
        auth: {
          user: process.env.SMTP_USER,
          pass: process.env.SMTP_PASS
        },
        // Gmail-specific settings
        tls: {
          rejectUnauthorized: false // Allow self-signed certificates for development
        },
        debug: process.env.NODE_ENV === 'development', // Enable debug in development
        logger: process.env.NODE_ENV === 'development' // Enable logging in development
      };

      // Validate required configuration
      if (!emailConfig.host || !emailConfig.auth.user || !emailConfig.auth.pass) {
        logger.warn('Email configuration incomplete. Email notifications will be disabled.');
        this.isConfigured = false;
        return;
      }

      // Check for placeholder password
      if (emailConfig.auth.pass === 'REPLACE_WITH_GOOGLE_APP_PASSWORD') {
        logger.warn('SMTP_PASS is set to placeholder value. Please replace with a real Google App Password.');
        this.isConfigured = false;
        return;
      }

      this.transporter = nodemailer.createTransport(emailConfig);
      this.isConfigured = true;
      logger.info('Email notification service initialized successfully');

      // Verify connection with detailed error handling
      this.transporter.verify((error, success) => {
        if (error) {
          logger.error('Email transporter verification failed:', error);
          
          // Provide specific guidance for common Gmail errors
          if (error.code === 'EAUTH') {
            logger.error('Gmail authentication failed. Please ensure:');
            logger.error('1. 2-Step Verification is enabled on your Gmail account');
            logger.error('2. You are using a Google App Password (not your regular password)');
            logger.error('3. The app password is correctly set in SMTP_PASS environment variable');
          } else if (error.code === 'ECONNECTION') {
            logger.error('Gmail connection failed. Please check:');
            logger.error('1. Internet connectivity');
            logger.error('2. SMTP host and port settings');
            logger.error('3. Firewall or network restrictions');
          }
          
          this.isConfigured = false;
        } else {
          logger.info('Email transporter is ready to send messages');
          logger.info(`Configured to send from: ${emailConfig.auth.user}`);
        }
      });

    } catch (error) {
      logger.error('Failed to initialize email transporter:', error);
      this.isConfigured = false;
    }
  }

  async sendThreatAlert(threatData, siteObject = null, directEmail = null) {
    try {
      logger.info('🚀 Email notification triggered for threat:', {
        type: threatData.type,
        severity: threatData.severity,
        siteId: threatData.siteId,
        site: threatData.site
      });

      // Check if email service is configured
      if (!this.isConfigured) {
        logger.warn('Email service not configured, skipping threat alert');
        return { success: false, reason: 'Email service not configured' };
      }

      // Get site information (handle null siteId for fallback)
      let site = siteObject;
      if (!site && threatData.siteId) {
        site = await Site.findById(threatData.siteId);
      }
      
      if (!site && !threatData.siteId) {
        logger.info('No siteId provided, using fallback email configuration');
      } else if (!site) {
        logger.warn(`Site not found for threat: ${threatData.siteId}, using fallback email`);
      }

      // Get notification settings
      const settings = await this.getNotificationSettings(threatData.siteId, site);
      logger.info('📋 Notification settings retrieved:', {
        emailEnabled: settings.emailEnabled,
        telegramEnabled: settings.telegramEnabled,
        alertSeverity: settings.alertSeverity,
        hasSite: !!site,
        siteUserId: site?.userId
      });

      if (!settings.emailEnabled) {
        logger.info('❌ Email notifications disabled for user, skipping');
        return { success: false, reason: 'Email notifications disabled' };
      }

      // Check severity filter (bypass for recovery completion notifications)
      const severity = threatData.severity || 'Low';
      const notificationType = threatData.type || 'threat';
      
      let shouldSend;
      if (notificationType === 'recovery_completed') {
        shouldSend = true; // Always send recovery completion notifications
        logger.info(`✅ Recovery completion notification bypassing severity filter`);
      } else {
        shouldSend = this.shouldSendForSeverity(severity, settings.alertSeverity);
      }
      
      logger.info(`🔍 Severity check: type=${notificationType}, severity=${severity}, threshold=${settings.alertSeverity}, shouldSend=${shouldSend}`);
      
      if (!shouldSend) {
        logger.info(`❌ Threat severity ${severity} below notification threshold ${settings.alertSeverity}`);
        return { success: false, reason: 'Severity below threshold' };
      }

      // Rate limiting disabled for testing

      // Get recipient email
      let recipientEmail;
      if (directEmail) {
        recipientEmail = directEmail;
        logger.info(`Using direct email: ${recipientEmail}`);
      } else {
        recipientEmail = await this.getRecipientEmail(site);
      }
      
      if (!recipientEmail) {
        const siteInfo = site ? `site: ${site._id}` : 'no site provided';
        logger.error(`No recipient email found for ${siteInfo}`);
        return { success: false, reason: 'No recipient email' };
      }

      // Generate email content
      let emailContent;
      if (threatData.type === 'recovery_completed') {
        emailContent = this.generateRecoveryCompletionEmail(threatData, site);
      } else {
        emailContent = this.generateThreatAlertEmail(threatData, site);
      }

      // Send email
      const mailOptions = {
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: recipientEmail,
        subject: emailContent.subject,
        html: emailContent.html,
        text: emailContent.text
      };

      const result = await this.transporter.sendMail(mailOptions);
      
      // Rate limiting disabled for testing

      // Log notification
      await this.logNotification({
        siteId: site ? site._id : null,
        type: 'email',
        threatId: threatData._id,
        recipient: recipientEmail,
        severity: severity,
        status: 'sent',
        messageId: result.messageId
      });

      // Add recovery completion specific logging
      if (threatData.type === 'recovery_completed') {
        logger.info("Recovery completion email sent", {
          siteId: site ? site._id : null,
          siteName: site ? site.name : 'Unknown',
          backupId: threatData.backupId,
          recipient: recipientEmail
        });
      } else {
        logger.info(`Threat alert email sent to ${recipientEmail} for site ${site ? site.name : 'global'}`);
      }
      
      // Emit notification sent event
      this.emit('notificationSent', {
        type: 'email',
        siteId: site ? site._id : null,
        threatId: threatData._id,
        recipient: recipientEmail
      });

      return { 
        success: true, 
        messageId: result.messageId,
        recipient: recipientEmail
      };

    } catch (error) {
      logger.error('Failed to send threat alert email:', error);
      
      // Log failed notification
      await this.logNotification({
        siteId: threatData.siteId,
        type: 'email',
        threatId: threatData._id,
        severity: threatData.severity,
        status: 'failed',
        error: error.message
      });

      return { success: false, error: error.message };
    }
  }

  generateThreatAlertEmail(threatData, site) {
    const dashboardUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const severity = threatData.severity || 'Low';
    const timestamp = new Date(threatData.timestamp || threatData.createdAt || Date.now()).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }) + " IST";
    
    const siteName = site ? (site.name || site.site || threatData.site || 'Unknown Site') : (threatData.site || 'Unknown Site');
    const subject = `? ADAR Security Alert - ${severity} Threat Blocked on ${siteName}`;
    
    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ADAR Security Alert</title>
    <style>
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            background-color: #f8f9fa;
        }
        .container {
            background-color: white;
            border-radius: 8px;
            padding: 30px;
            box-shadow: 0 2px 10px rgba(0,0,0,0.1);
        }
        .header {
            text-align: center;
            padding-bottom: 20px;
            border-bottom: 2px solid #e9ecef;
        }
        .logo {
            font-size: 24px;
            font-weight: bold;
            color: #053196;
            margin-bottom: 10px;
        }
        .alert-badge {
            display: inline-block;
            padding: 6px 12px;
            border-radius: 20px;
            font-size: 14px;
            font-weight: 600;
            text-transform: uppercase;
            margin-bottom: 20px;
        }
        .severity-critical {
            background-color: #dc3545;
            color: white;
        }
        .severity-high {
            background-color: #fd7e14;
            color: white;
        }
        .severity-medium {
            background-color: #ffc107;
            color: #212529;
        }
        .details {
            background-color: #f8f9fa;
            border-radius: 6px;
            padding: 20px;
            margin: 20px 0;
        }
        .detail-row {
            display: flex;
            justify-content: space-between;
            padding: 8px 0;
            border-bottom: 1px solid #e9ecef;
        }
        .detail-row:last-child {
            border-bottom: none;
        }
        .detail-label {
            font-weight: 600;
            color: #6c757d;
        }
        .detail-value {
            font-weight: 500;
            color: #333;
        }
        .action-section {
            background-color: #e7f3ff;
            border-left: 4px solid #0066cc;
            padding: 20px;
            margin: 20px 0;
        }
        .cta-button {
            display: inline-block;
            background-color: #053196;
            color: white;
            text-decoration: none;
            padding: 12px 24px;
            border-radius: 6px;
            font-weight: 600;
            margin: 20px 0;
        }
        .cta-button:hover {
            background-color: #042075;
        }
        .footer {
            text-align: center;
            padding-top: 20px;
            border-top: 1px solid #e9ecef;
            font-size: 12px;
            color: #6c757d;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">? ADAR Security System</div>
            <h1>Security Alert</h1>
            <div class="alert-badge severity-${severity.toLowerCase()}">${severity} Severity</div>
        </div>

        <p>A security threat has been detected on your website and requires your immediate attention.</p>

        <div class="details">
            <h3>Threat Details</h3>
            <div class="detail-row">
                <span class="detail-label">Website:</span>
                <span class="detail-value">${siteName}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Threat Type:</span>
                <span class="detail-value">${this.formatThreatType(threatData.type)}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Severity:</span>
                <span class="detail-value">${severity}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Status:</span>
                <span class="detail-value">${threatData.status || 'Blocked'}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Action Taken:</span>
                <span class="detail-value">Request blocked by ADAR security engine</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Source IP:</span>
                <span class="detail-value">${threatData.ip}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Detected At:</span>
                <span class="detail-value">${timestamp}</span>
            </div>
            ${threatData.payload ? `
            <div class="detail-row">
                <span class="detail-label">Additional Info:</span>
                <span class="detail-value">${this.formatPayload(threatData.payload)}</span>
            </div>
            ` : ''}
        </div>

        <div class="action-section">
            <h3>Recommended Action</h3>
            <p>Log in to your ADAR dashboard immediately to review the threat and take appropriate action. Based on the severity level, you may need to:</p>
            <ul>
                ${this.getRecommendedActions(severity)}
            </ul>
        </div>

        <div style="text-align: center;">
            <a href="${dashboardUrl}/dashboard" class="cta-button">Open ADAR Dashboard</a>
        </div>

        <div class="footer">
            <p>This is an automated security alert from the ADAR (Anomaly Detection and Response) system.</p>
            <p>If you believe this is a false positive, please review the threat details in your dashboard.</p>
        </div>
    </div>
</body>
</html>`;

    const text = `
ADAR SECURITY ALERT - ${severity} THREAT BLOCKED

A security threat has been detected on your website.

THREAT DETAILS:
Website: ${siteName}
Threat Type: ${this.formatThreatType(threatData.type)}
Severity: ${severity}
Status: ${threatData.status || 'Blocked'}
Action Taken: Request blocked by ADAR security engine
Source IP: ${threatData.ip}
Detected At: ${timestamp}
${threatData.payload ? `Additional Info: ${this.formatPayload(threatData.payload)}` : ''}

RECOMMENDED ACTION:
Log in to your ADAR dashboard immediately to review the threat and take appropriate action.
${this.getRecommendedActionsText(severity)}

Dashboard URL: ${dashboardUrl}/dashboard

This is an automated security alert from the ADAR (Anomaly Detection and Response) system.
If you believe this is a false positive, please review the threat details in your dashboard.
`;

    return { subject, html, text };
  }

  generateRecoveryCompletionEmail(recoveryData, site) {
    const dashboardUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
    const timestamp = new Date(recoveryData.timestamp || Date.now()).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }) + " IST";
    
    const siteName = site ? (site.name || site.site || recoveryData.site || 'Unknown Site') : (recoveryData.site || 'Unknown Site');
    const subject = `✅ ADAR Alert: Website Automatically Recovered`;
    
    const html = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>ADAR Recovery Completed</title>
    <style>
        body {
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
            line-height: 1.6;
            color: #333;
            max-width: 600px;
            margin: 0 auto;
            padding: 20px;
            background-color: #f8f9fa;
        }
        .container {
            background-color: white;
            border-radius: 10px;
            padding: 30px;
            box-shadow: 0 0 20px rgba(0,0,0,0.1);
        }
        .header {
            text-align: center;
            margin-bottom: 30px;
            padding-bottom: 20px;
            border-bottom: 2px solid #28a745;
        }
        .logo {
            font-size: 24px;
            font-weight: bold;
            color: #28a745;
            margin-bottom: 10px;
        }
        .success-badge {
            display: inline-block;
            background-color: #28a745;
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            font-size: 14px;
            font-weight: bold;
            text-transform: uppercase;
            margin-bottom: 20px;
        }
        .detail-section {
            background-color: #f8f9fa;
            border-radius: 8px;
            padding: 20px;
            margin: 20px 0;
        }
        .detail-row {
            display: flex;
            justify-content: space-between;
            margin-bottom: 10px;
            padding-bottom: 10px;
            border-bottom: 1px solid #e9ecef;
        }
        .detail-row:last-child {
            border-bottom: none;
            margin-bottom: 0;
            padding-bottom: 0;
        }
        .detail-label {
            font-weight: 600;
            color: #6c757d;
        }
        .detail-value {
            font-weight: 500;
            color: #333;
        }
        .cta-button {
            display: inline-block;
            background-color: #28a745;
            color: white;
            padding: 12px 30px;
            text-decoration: none;
            border-radius: 5px;
            font-weight: bold;
            margin: 20px 0;
        }
        .footer {
            margin-top: 30px;
            padding-top: 20px;
            border-top: 1px solid #e9ecef;
            text-align: center;
            color: #6c757d;
            font-size: 14px;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <div class="logo">✅ ADAR Security System</div>
            <h1>Recovery Completed</h1>
            <div class="success-badge">SYSTEM RECOVERED</div>
        </div>

        <p>Your website has been automatically recovered from a security incident and is now secure and operational.</p>

        <div class="detail-section">
            <h3>Recovery Summary</h3>
            <div class="detail-row">
                <span class="detail-label">Site:</span>
                <span class="detail-value">${siteName}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Recovery Trigger:</span>
                <span class="detail-value">${recoveryData.recoveryTrigger || 'Critical Threat'}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Backup Used:</span>
                <span class="detail-value">${recoveryData.backupId || 'N/A'}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Recovery Time:</span>
                <span class="detail-value">${timestamp}</span>
            </div>
            <div class="detail-row">
                <span class="detail-label">Duration:</span>
                <span class="detail-value">${recoveryData.duration ? `${Math.round(recoveryData.duration / 1000)} seconds` : 'N/A'}</span>
            </div>
        </div>

        <div style="text-align: center;">
            <a href="${dashboardUrl}/dashboard" class="cta-button">View Recovery Details</a>
        </div>

        <div class="footer">
            <p>This is an automated recovery notification from the ADAR (Anomaly Detection and Response) system.</p>
            <p>Your system is now secure and operational. No further action is required.</p>
        </div>
    </div>
</body>
</html>`;

    const text = `
ADAR RECOVERY COMPLETED

Your website has been automatically recovered from a security incident.

RECOVERY SUMMARY:
Website: ${siteName}
Recovery Trigger: ${recoveryData.recoveryTrigger || 'Critical Threat'}
Backup Used: ${recoveryData.backupId || 'N/A'}
Recovery Time: ${timestamp}
${recoveryData.duration ? `Duration: ${Math.round(recoveryData.duration / 1000)} seconds` : ''}

Your system is now secure and operational.

Dashboard URL: ${dashboardUrl}/dashboard

This is an automated recovery notification from the ADAR (Anomaly Detection and Response) system.
Your system is now secure and operational. No further action is required.
`;

    return { subject, html, text };
  }

  formatThreatType(type) {
    const typeMap = {
      'sql_injection': 'SQL Injection Attack',
      'xss': 'Cross-Site Scripting (XSS)',
      'file_tampering': 'File Tampering',
      'brute_force': 'Brute Force Attack',
      'ddos': 'DDoS Attack',
      'anomaly': 'Suspicious Activity',
      'malware': 'Malware Detection',
      'unauthorized_access': 'Unauthorized Access'
    };
    return typeMap[type] || type.replace(/_/g, ' ').toUpperCase();
  }

  formatPayload(payload) {
    if (typeof payload === 'string') {
      return payload.length > 200 ? payload.substring(0, 200) + '...' : payload;
    }
    if (typeof payload === 'object') {
      return JSON.stringify(payload, null, 2).substring(0, 200) + '...';
    }
    return String(payload);
  }

  getRecommendedActions(severity) {
    const actions = {
      'Critical': `
        <li>Initiate immediate backup recovery</li>
        <li>Block the malicious IP address</li>
        <li>Rotate system credentials</li>
        <li>Review all recent activity logs</li>
      `,
      'High': `
        <li>Block the malicious IP address</li>
        <li>Review affected systems</li>
        <li>Consider temporary security measures</li>
        <li>Monitor for additional threats</li>
      `,
      'Medium': `
        <li>Review the threat details</li>
        <li>Monitor the source IP</li>
        <li>Update security rules if needed</li>
        <li>Check system integrity</li>
      `
    };
    return actions[severity] || actions['Medium'];
  }

  getRecommendedActionsText(severity) {
    const actions = {
      'Critical': `
- Initiate immediate backup recovery
- Block the malicious IP address
- Rotate system credentials
- Review all recent activity logs`,
      'High': `
- Block the malicious IP address
- Review affected systems
- Consider temporary security measures
- Monitor for additional threats`,
      'Medium': `
- Review the threat details
- Monitor the source IP
- Update security rules if needed
- Check system integrity`
    };
    return actions[severity] || actions['Medium'];
  }

  shouldSendForSeverity(threatSeverity, alertSeverity) {
    const severityLevels = {
      'Low': 1,
      'Medium': 2,
      'High': 3,
      'Critical': 4
    };

    const threatLevel = severityLevels[threatSeverity] || 1;
    
    // Parse alert severity setting
    const alertThreshold = this.parseAlertSeverity(alertSeverity);
    
    return threatLevel >= alertThreshold;
  }

  parseAlertSeverity(alertSeverity) {
    if (alertSeverity.includes('Critical')) return 4;
    if (alertSeverity.includes('High')) return 3;
    if (alertSeverity.includes('Medium')) return 2;
    return 2; // Default to Medium
  }

  isRateLimited(siteId) {
    // Bypass rate limiting in demo mode
    if (process.env.DEMO_MODE === "true") {
      logger.info('Demo mode enabled: bypassing email rate limiting');
      return false;
    }

    const lastSent = this.rateLimitStore.get(siteId);
    if (!lastSent) return false;

    const rateLimitMinutes = parseInt(process.env.EMAIL_RATE_LIMIT_MINUTES) || 5;
    const timeSinceLastSent = Date.now() - lastSent;
    
    return timeSinceLastSent < (rateLimitMinutes * 60 * 1000);
  }

  updateRateLimit(siteId) {
    this.rateLimitStore.set(siteId, Date.now());
  }

  async getNotificationSettings(siteId, siteObject = null) {
    try {
      // Try to get user-specific settings from site
      if (siteObject && siteObject.userId) {
        const user = await User.findById(siteObject.userId);
        if (user) {
          logger.info(`Found user settings for userId: ${siteObject.userId}`);
          return {
            emailEnabled: user.emailEnabled !== false, // Default to true
            whatsAppEnabled: false, // Not implemented yet
            telegramEnabled: user.telegramEnabled || false,
            alertSeverity: user.alertSeverity || 'Medium - Important events only',
            backupNotification: 'Daily backup reports'
          };
        }
      }

      // Fallback: try site-based settings for backward compatibility
      if (siteId) {
        const settings = await NotificationSettings.findOne({ siteId });
        if (settings) {
          logger.info(`Using legacy site-based settings for siteId: ${siteId}`);
          return settings;
        }
      }

      // Return default settings if no settings found
      logger.info('Using default notification settings');
      return {
        emailEnabled: true,
        whatsAppEnabled: false,
        telegramEnabled: false,
        alertSeverity: 'Medium - Important events only',
        backupNotification: 'Daily backup reports'
      };
    } catch (error) {
      logger.error('Error getting notification settings:', error);
      return {
        emailEnabled: true,
        alertSeverity: 'Medium - Important events only'
      };
    }
  }

  async getRecipientEmail(site) {
    // If no site provided, use global admin email as fallback
    if (!site) {
      const globalEmail = process.env.ADMIN_EMAIL || process.env.DEFAULT_NOTIFICATION_EMAIL;
      if (globalEmail) {
        logger.info(`Using global admin email (no site provided): ${globalEmail}`);
        return globalEmail;
      }
      return null;
    }

    // Priority 1: Try to get user email via userId (dynamic resolution)
    if (site.userId) {
      try {
        const User = (await import('../models/userModel.js')).default;
        const user = await User.findById(site.userId);
        if (user && user.email) {
          logger.info(`Dynamic email resolution: using user email from userId: ${user.email}`);
          return user.email;
        }
      } catch (error) {
        logger.warn(`Failed to fetch user email for userId ${site.userId}: ${error.message}`);
      }
    }

    // Priority 2: Try site owner email (fallback)
    if (site.ownerEmail) {
      logger.info(`Using site owner email (fallback): ${site.ownerEmail}`);
      return site.ownerEmail;
    }

    // Priority 3: Try other email fields in order of preference
    const emailFields = [
      'adminEmail',
      'contactEmail',
      'email'
    ];

    for (const field of emailFields) {
      if (site[field]) {
        logger.info(`Using site email field ${field}: ${site[field]}`);
        return site[field];
      }
    }

    // Priority 4: Final fallback to global admin email
    const globalEmail = process.env.ADMIN_EMAIL || process.env.DEFAULT_NOTIFICATION_EMAIL;
    if (globalEmail) {
      logger.warn(`Using global admin email for site ${site._id}: no user email found`);
      return globalEmail;
    }

    return null;
  }

  async logNotification(notificationData) {
    try {
      // Create notification log entry
      const notification = new (await import('../models/Notification.js')).default({
        siteId: notificationData.siteId,
        message: `${notificationData.type.toUpperCase()} notification sent for ${notificationData.severity} threat`,
        createdAt: new Date()
      });

      await notification.save();
      logger.info('Notification logged successfully');
    } catch (error) {
      logger.error('Failed to log notification:', error);
    }
  }

  // Public method to send test email
  async sendTestEmail(recipientEmail, siteId = null) {
    try {
      if (!this.isConfigured) {
        return { success: false, error: 'Email service not configured' };
      }

      const site = siteId ? await Site.findById(siteId) : { name: 'Test Site' };
      const siteName = site ? site.name : 'Test Site';
      
      const mailOptions = {
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: recipientEmail,
        subject: '? ADAR Test Notification',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
            <h2 style="color: #053196;">ADAR Test Notification</h2>
            <p>This is a test email from the ADAR security system.</p>
            <p>If you received this email, your notification system is working correctly.</p>
            <div style="background-color: #f8f9fa; padding: 15px; border-radius: 5px; margin: 20px 0;">
              <p><strong>Site:</strong> ${siteName}</p>
              <p><strong>Test Time:</strong> ${new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }) + " IST"}</p>
            </div>
            <p>You can now configure your notification preferences in the ADAR dashboard.</p>
          </div>
        `,
        text: `
ADAR Test Notification

This is a test email from the ADAR security system.
If you received this email, your notification system is working correctly.

Site: ${siteName}
Test Time: ${new Date().toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }) + " IST"}

You can now configure your notification preferences in the ADAR dashboard.
        `
      };

      const result = await this.transporter.sendMail(mailOptions);
      logger.info(`Test email sent to ${recipientEmail}`);
      
      return { 
        success: true, 
        messageId: result.messageId,
        recipient: recipientEmail
      };

    } catch (error) {
      logger.error('Failed to send test email:', error);
      return { success: false, error: error.message };
    }
  }

  // Get service status
  getStatus() {
    return {
      configured: this.isConfigured,
      rateLimitedSites: this.rateLimitStore.size,
      transporter: this.transporter ? 'active' : 'inactive'
    };
  }
}

// Singleton instance
const emailNotificationService = new EmailNotificationService();

export default emailNotificationService;
