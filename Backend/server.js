import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import http from 'http';
import morgan from 'morgan';
import session from 'express-session';
import passport from './configuration/passport-setup.js';
import connectDB from './connections/db.js';
import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import backupRoutes from './routes/backupRoutes.js';
import databaseBackupRoutes from './routes/databaseBackupRoutes.js';
import { startAutoBackupScheduler } from './services/scheduler.js';
import databaseBackupService from './services/databaseBackupService.js';
import threatResponseOrchestrator from './services/threatResponseOrchestrator.js';
import threatResponseEngine from './services/threatResponseEngine.js';
import automatedRecoveryService from './services/automatedRecoveryService.js';
import monitorIntegrationService from './services/monitorIntegrationService.js';
import ThreatResponseMiddleware, { setThreatMiddleware } from './middlewares/threatResponseMiddleware.js';
import threatResponseRoutes, { setThreatMiddlewareInstance } from './routes/threatResponseRoutes.js';
import siteRoutes from "./routes/siteRoutes.js";
import integrityRoutes from "./routes/integrityRoutes.js";
import restoreRoutes from "./routes/restoreRoutes.js";
import autoHealRoutes from "./routes/autoHealRoutes.js";
import axios from 'axios';
import { protectionMiddleware } from './middlewares/protectionMiddleware.js';
import { startMonitorSubscription, threatEvents } from './services/protectionManager.js';
import { createLogger } from './services/logger.js';
import logsRouter from './routes/logRoutes.js';
import reportsRouter from './routes/reports.js';
import userStatsRouter from './routes/userStatsRoutes.js';
import authRoutes from './routes/authRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import emailNotificationRoutes from './routes/emailNotificationRoutes.js';
import setupMiddleware from './middleware.js';
import telegramRoutes from "./routes/telegramRoutes.js";
import { sendTelegramNotification } from './utils/telegram.js';
import NotificationSettings from './models/NotificationSettings.js';
import clientRoutes from "./routes/clientRoutes.js";
import systemRoutes from "./routes/systemRoutes.js";
import downloadRoutes from "./routes/downloadRoutes.js";
import securityRoutes from "./routes/securityRoutes.js";
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import UserStats from './models/userStats.js';
import Site from './models/siteModel.js';
import trackRoutes from "./routes/trackRoutes.js";
import dataIsolationRoutes from "./routes/dataIsolationRoutes.js";
import backupScriptRoutes from "./routes/backupScriptRoutes.js";
import restoreScriptRoutes from "./routes/restoreScriptRoutes.js";
import monitorRoutes from "./routes/monitorRoutes.js";
import recoveryRoutes from "./routes/recoveryRoutes.js";

// Ensure .env is loaded from this file's directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

// Warn if critical env vars are missing
if (!process.env.MONGO_URI) {
  console.warn('⚠️  MONGO_URI not found in environment. Ensure Backend/.env exists and contains MONGO_URI');
}
if (!process.env.JWT_SECRET) {
  console.warn('⚠️  JWT_SECRET not set; falling back to default may cause token verification mismatches');
}
// Twilio-related checks for WhatsApp notifications
if (!process.env.TWILIO_ACCOUNT_SID) {
  console.warn('⚠️  TWILIO_ACCOUNT_SID not set; WhatsApp notifications will not work');
}
if (!process.env.TWILIO_AUTH_TOKEN) {
  console.warn('⚠️  TWILIO_AUTH_TOKEN not set; WhatsApp notifications will not work');
}
if (!process.env.TWILIO_WHATSAPP_FROM) {
  console.warn('⚠️  TWILIO_WHATSAPP_FROM not set; falling back to sandbox default if available');
}
if (!process.env.TWILIO_CONTENT_SID) {
  console.warn('? TWILIO_CONTENT_SID not set; ensure a valid WhatsApp Content SID is configured');
}

// Email notification configuration checks
if (!process.env.SMTP_HOST) {
  console.warn('? SMTP_HOST not set; email notifications will not work');
}
if (!process.env.SMTP_USER) {
  console.warn('? SMTP_USER not set; email notifications will not work');
}
if (!process.env.SMTP_PASS) {
  console.warn('? SMTP_PASS not set; email notifications will not work');
}

// Set max listeners to prevent warnings
process.setMaxListeners(20);

// Initialize Express app
const app = express();

const PORT = process.env.PORT || 5000;
const MONITOR_BASE = process.env.MONITOR_BASE || 'http://localhost:8000';
const logger = createLogger();
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret';

// Connect to MongoDB
connectDB();

// Create HTTP server for Socket.IO
const server = http.createServer(app);

// Socket.IO for real-time alerts to frontend
const io = new Server(server, {
  cors: {
    origin: "*", // Allow all origins for development
    methods: ['GET', 'POST'],
    credentials: true
  },
  transports: ['websocket', 'polling'], // Ensure both transports are available
  allowEIO3: true // Enable Engine.IO v3
});

io.on('connection', (socket) => {
  logger.info('Frontend connected to Socket.IO');

  // Authenticate user on connection
  const token = socket.handshake.auth?.token || socket.handshake.headers?.authorization?.split(' ')[1];
  if (!token) {
    logger.warn('Socket.IO connection rejected: No token');
    socket.disconnect();
    return;
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const userId = decoded.id || decoded.userId;
    if (!userId) {
      logger.warn('Socket.IO connection rejected: Invalid token');
      socket.disconnect();
      return;
    }

    // Join user-specific room
    socket.join(userId);
    logger.info(`User ${userId} joined Socket.IO room`);

    socket.on('disconnect', () => {
      logger.info(`User ${userId} disconnected from Socket.IO`);
    });
  } catch (error) {
    logger.warn('Socket.IO connection rejected: JWT verification failed', error.message);
    socket.disconnect();
  }
});

// ------------------------------------------------------------------

// Core middleware
app.use(cors({
  origin: [
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:8000',
    'http://127.0.0.1:8000',
    // Allow any localhost port for development
    /^http:\/\/localhost:\d+$/,
    /^http:\/\/127\.0\.0\.1:\d+$/
  ],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-API-Key', 'x-api-key']
}));
app.use(express.json());
// Custom Morgan format with local timezone instead of UTC
app.use(morgan(function (tokens, req, res) {
  const localDate = new Date();
  const localDateString = localDate.toLocaleDateString('en-US', { 
    day: '2-digit', 
    month: 'short', 
    year: 'numeric' 
  }).replace(/,/g, '');
  const localTimeString = localDate.toLocaleTimeString('en-US', { 
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
  const timezone = localDate.toLocaleTimeString('en-US', { timeZoneName: 'short' }).split(' ')[2] || 'Local';
  
  const logMessage = [
    tokens['remote-addr'](req, res),
    '- -',
    `[${localDateString}:${localTimeString} ${timezone}]`,
    `"${tokens.method(req, res)} ${tokens.url(req, res)} HTTP/${tokens['http-version'](req, res)}"`,
    tokens.status(req, res),
    tokens.res(req, res, 'content-length') || '-',
    `"${tokens.referrer(req, res) || '-'}"`,
    `"${tokens['user-agent'](req, res)}"`
  ].join(' ');
  
  logger.http(logMessage);
}));
// Disable ETag to avoid 304 caching on dynamic endpoints like /api/logs/threats
app.set('etag', false);

// Session and Passport setup
app.use(session({
  secret: process.env.SESSION_SECRET || 'a_long_default_secret_for_safety',
  resave: false,
  saveUninitialized: false,
  cookie: {
    maxAge: 24 * 60 * 60 * 1000,
    secure: process.env.NODE_ENV === 'production'
  }
}));
app.use(passport.initialize());
app.use(passport.session());

// Forward inbound request metadata to the Monitor service (fire-and-forget)
// Skip logs API (it already posts enriched data) and avoid empty-body noise
app.use((req, res, next) => {
  try {
    // Do not forward for logs endpoints to prevent duplicates
    if (req.path && req.path.startsWith('/api/logs')) return next();

    const forwardedFor = req.headers['x-forwarded-for'] || req.ip || '';
    const ua = req.headers['user-agent'] || '';

    // Only forward if body is a non-empty plain object
    const body = req.body;
    const isObject = body && typeof body === 'object' && !Array.isArray(body);
    if (!isObject || Object.keys(body).length === 0) return next();

    // Post asynchronously; do not block response path
    setImmediate(() => {
      axios.post(`${MONITOR_BASE}/api/monitor`, body, {
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': Array.isArray(forwardedFor) ? forwardedFor.join(',') : forwardedFor,
          'user-agent': ua,
        },
        timeout: 1500,
      }).catch(() => {/* swallow monitor errors to avoid impacting main API */});
    });
  } catch (_) { /* ignore */ }
  next();
});

// Additional middleware
setupMiddleware(app);

// Register monitor and recovery routes FIRST (before any protection middleware)
app.use("/api/monitor", monitorRoutes);
app.use("/api/recovery", recoveryRoutes);

// serve client SDK
app.use(express.static("public"));

// serve downloads folder with authentication
app.use("/downloads", (req, res, next) => {
  // Check if user is authenticated
  const authHeader = req.header('Authorization');
  const apiKey = req.header('X-API-Key');
  
  let token = null;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.split(' ')[1];
  } else if (apiKey) {
    token = apiKey;
  }
  
  // For development, allow access without authentication
  if (process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_DOWNLOADS === 'true') {
    console.log('Development mode: Allowing download without authentication');
    return next();
  }
  
  if (!token) {
    console.log('No token provided for download');
    return res.status(401).json({ error: 'Authentication required' });
  }
  
  // For API key authentication
  if (token === process.env.API_KEY) {
    console.log('API key authentication successful');
    return next();
  }
  
  // For JWT authentication
  try {
    const jwt = require('jsonwebtoken');
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret');
    if (decoded.id || decoded.userId) {
      console.log('JWT authentication successful for user:', decoded.id || decoded.userId);
      return next();
    }
  } catch (jwtError) {
    console.log('JWT verification failed:', jwtError.message);
  }
  
  console.log('Authentication failed for token:', token ? token.substring(0, 20) + '...' : 'none');
  res.status(401).json({ error: 'Invalid authentication' });
}, express.static("downloads"));

app.use("/api/track", trackRoutes);
// Routes
app.use('/api/backup', backupRoutes);
app.use('/api/database', databaseBackupRoutes);
app.use("/api/sites", siteRoutes);
app.use("/api/integrity", integrityRoutes);
app.use("/api/restore", restoreRoutes);
app.use("/api/autoheal", autoHealRoutes);
app.use("/api/security", securityRoutes);
app.use('/api/threat-response', threatResponseRoutes);
app.use('/api/logs', logsRouter(MONITOR_BASE));
app.use('/api/reports', reportsRouter(MONITOR_BASE));
app.use('/api/user', userStatsRouter);
app.use('/api/auth', authRoutes); // This must come after passport.session()
app.use('/api/notifications', telegramRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/notifications', emailNotificationRoutes);
app.use('/api/clients', clientRoutes);
app.use("/api/system", systemRoutes);
app.use("/api/download", downloadRoutes);
app.use(protectionMiddleware);
// Protection statistics and management
app.get('/api/protection/stats', (req, res) => {
  const { getProtectionStats } = require('./middlewares/protectionMiddleware.js');
  getProtectionStats(req, res);
});
app.post('/api/protection/clear', (req, res) => {
  const { clearExpiredEntries } = require('./middlewares/protectionMiddleware.js');
  clearExpiredEntries(req, res);
});
app.post('/api/protection/unblock', (req, res) => {
  const { unblockIP } = require('./middlewares/protectionMiddleware.js');
  unblockIP(req, res);
});
// Enforce protection decisions (block malicious IPs) - after notification routes to allow them
app.use(protectionMiddleware);
// Health check endpoint
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '1.0.0'
  });
});

// Root route
app.get('/', (req, res) => {
  res.json({ message: 'ADAR Backend API is running', version: '1.0.0' });
});

// 404 handler - must be after all routes
app.use(notFoundHandler);

// Global error handler - must be last
app.use(errorHandler);

// Initialize Threat Response Middleware
const threatMiddleware = setThreatMiddleware(io);
setThreatMiddlewareInstance(threatMiddleware);

// Setup threat response event handlers
threatResponseEngine.on('threatResponse', (data) => {
  io.emit('threatResponse', data);
  logger.info('Threat response executed:', data);
});

threatResponseEngine.on('dashboardNotification', (data) => {
  io.emit('notification', data);
  logger.info('Dashboard notification sent:', data);
});

automatedRecoveryService.on('recoveryCompleted', (data) => {
  io.emit('recoveryCompleted', data);
  logger.info('Automated recovery completed:', data);
});

automatedRecoveryService.on('recoveryFailed', (data) => {
  io.emit('recoveryFailed', data);
  logger.warn('Automated recovery failed:', data);
});

// Make io available to controllers
app.set('io', io);
global.io = io;

// Start server
server.listen(PORT, () => {
  console.log(`ADAR Backend server running on port ${PORT}`);
  // Start automatic backup scheduler
  startAutoBackupScheduler();
  // Subscribe to Monitor WebSocket to receive protection/recovery actions
  startMonitorSubscription(MONITOR_BASE);
  
  // Initialize threat response systems
  logger.info('Threat Response Engine initialized');
  logger.info('Automated Recovery Service initialized');
  logger.info('Monitor Integration Service initialized');
  // When protection layer receives threats, forward to dashboard via Socket.IO
  threatEvents.on('threat', async (data) => {
    // Determine owning user by site URL
    try {
      const Site = (await import('./models/siteModel.js')).default;
      const site = await Site.findOne({ site: data.site_url || data.site });
      if (site && site.userId) {
        io.to(site.userId).emit('threat', data);
      } else {
        console.warn('Threat event without valid site/user:', data);
      }
    } catch (error) {
      console.error('Error emitting threat to user room:', error);
    }
    // Send Telegram notification if enabled
    try {
      const settings = await NotificationSettings.findOne();
      if (settings && settings.telegramEnabled && settings.telegramChatId) {
        const message = `🚨 Threat Detected: ${data.threat_type} from ${data.ip} - ${data.payload}`;
        await sendTelegramNotification(message, settings.telegramChatId);
      }
    } catch (error) {
      console.error('Failed to send Telegram alert:', error);
    }
  });
});