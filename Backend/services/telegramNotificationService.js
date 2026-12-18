import axios from "axios";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

// Simple rate limiting for Telegram notifications
const telegramRateLimit = {
  lastSent: 0,
  cooldownMs: 30000, // 30 seconds between messages
  pendingThreats: [],
  summaryTimer: null
};

/**
 * Send Telegram alert for threat notifications
 * @param {string} message - The message to send
 * @param {Object} options - Additional options
 * @returns {Promise<boolean>} - Success status
 */
const sendTelegramAlert = async (message, options = {}) => {
  // Check if Telegram is enabled
  if (!process.env.TELEGRAM_ENABLED || process.env.TELEGRAM_ENABLED !== 'true') {
    console.log("Telegram notifications are disabled");
    return false;
  }

  // Validate required configuration
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;

  if (!token || token === 'YOUR_TELEGRAM_BOT_TOKEN') {
    console.warn("Telegram bot token not configured. Please set TELEGRAM_BOT_TOKEN in .env");
    return false;
  }

  if (!chatId || chatId === 'YOUR_TELEGRAM_CHAT_ID') {
    console.warn("Telegram chat ID not configured. Please set TELEGRAM_CHAT_ID in .env");
    return false;
  }

  try {
    const url = `https://api.telegram.org/bot${token}/sendMessage`;

    const payload = {
      chat_id: chatId,
      text: message,
      parse_mode: "Markdown",
      ...options
    };

    const response = await axios.post(url, payload, {
      timeout: 10000 // 10 second timeout
    });

    if (response.data && response.data.ok) {
      console.log("Telegram alert sent successfully");
      return true;
    } else {
      console.error("Telegram API error:", response.data);
      return false;
    }

  } catch (error) {
    console.error("Telegram notification failed:", error.message);
    
    // Provide more detailed error information
    if (error.response) {
      console.error("Telegram API response:", error.response.data);
    }
    
    return false;
  }
};

/**
 * Send formatted threat alert to Telegram with rate limiting
 * @param {Object} threatData - Threat information
 * @param {Object} siteInfo - Site information (optional)
 * @returns {Promise<boolean>} - Success status
 */
const sendThreatAlert = async (threatData, siteInfo = null) => {
  const now = Date.now();
  const timeSinceLastMessage = now - telegramRateLimit.lastSent;
  
  // Add threat to pending list
  telegramRateLimit.pendingThreats.push({
    ...threatData,
    timestamp: new Date().toISOString(),
    siteName: siteInfo?.siteName || threatData.site || 'Unknown Site'
  });
  
  // Clear existing timer
  if (telegramRateLimit.summaryTimer) {
    clearTimeout(telegramRateLimit.summaryTimer);
  }
  
  // If enough time has passed, send immediately
  if (timeSinceLastMessage > telegramRateLimit.cooldownMs) {
    const threat = telegramRateLimit.pendingThreats.pop();
    telegramRateLimit.lastSent = now;
    
    // Send single threat alert
    return await sendSingleThreatAlert(threat);
  } else {
    // Schedule summary message
    telegramRateLimit.summaryTimer = setTimeout(async () => {
      await sendThreatSummary();
    }, telegramRateLimit.cooldownMs - timeSinceLastMessage);
    
    return true; // Will be sent in summary
  }
};

/**
 * Send a single threat alert immediately
 */
const sendSingleThreatAlert = async (threatData) => {
  const siteName = threatData.siteName || 'Unknown Site';
  const siteUrl = threatData.site || 'Unknown';
  const threatType = threatData.type || 'Unknown';
  const severity = threatData.severity || 'Medium';
  const ip = threatData.ip || 'Unknown';
  const timestamp = threatData.timestamp || new Date().toISOString();

  // Format severity with emoji
  const severityEmoji = {
    'Critical': '??',
    'High': '??',
    'Medium': '??',
    'Low': '??'
  }[severity] || '??';

  const message = `?? *ADAR Security Alert*

${severityEmoji} *Severity*: ${severity}

? *Site*: ${siteName}
? *URL*: ${siteUrl}

? *Threat*: ${threatType}
? *IP Address*: ${ip}

? *Time*: ${new Date(timestamp).toLocaleString()}

---

? [View Dashboard](${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard)`;

  return await sendTelegramAlert(message);
};

/**
 * Send summary threat alert to Telegram from pending threats
 * @returns {Promise<boolean>} - Success status
 */
const sendThreatSummary = async () => {
  if (telegramRateLimit.pendingThreats.length === 0) {
    return true; // No threats to report
  }
  
  const threats = [...telegramRateLimit.pendingThreats];
  telegramRateLimit.pendingThreats = [];
  telegramRateLimit.lastSent = Date.now();
  
  // Group threats by type and site
  const threatStats = {};
  threats.forEach(threat => {
    const key = `${threat.siteName || 'Unknown'}|${threat.type || 'Unknown'}`;
    if (!threatStats[key]) {
      threatStats[key] = {
        siteName: threat.siteName || 'Unknown',
        siteUrl: threat.site || 'Unknown',
        type: threat.type || 'Unknown',
        count: 0,
        severities: []
      };
    }
    threatStats[key].count++;
    threatStats[key].severities.push(threat.severity || 'Medium');
  });
  
  // Create summary message
  const totalThreats = threats.length;
  const siteNames = [...new Set(threats.map(t => t.siteName))].join(', ');
  
  // Format threat types as bullet points
  const typeList = Object.values(threatStats)
    .sort((a, b) => b.count - a.count)
    .slice(0, 5) // Limit to top 5 types
    .map(stat => `? ${stat.type}: ${stat.count}`)
    .join('\n');

  const message = `?? *ADAR Security Summary*

? *Sites Affected*: ${siteNames}
? *Total Threats*: ${totalThreats}
? *Time Range*: Last 30 seconds

*Top Threat Types*:
${typeList}

---

? [View Dashboard](${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard)`;

  return await sendTelegramAlert(message);
};

/**
 * Test Telegram connection
 * @returns {Promise<boolean>} - Connection status
 */
const testTelegramConnection = async () => {
  const message = `?? *ADAR Test Message*

Telegram notifications are working correctly!

? *Time*: ${new Date().toLocaleString()}
? *Service*: ADAR Security System`;

  return await sendTelegramAlert(message);
};

export default {
  sendTelegramAlert,
  sendThreatAlert,
  sendThreatSummary,
  testTelegramConnection
};
