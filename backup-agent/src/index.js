const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const fs = require('fs-extra');
const { config, validateConfig } = require('./config/config');
const { logger, logApi } = require('./utils/logger');
const backupRoutes = require('./routes/backupRoutes');
const restoreRoutes = require('./routes/restoreRoutes');

// Import and start auto-backup scheduler
require('./jobs/autoBackupJob');

class BackupAgentServer {
  constructor() {
    this.app = express();
    this.server = null;
  }

  /**
   * Initialize the Express application
   */
  async initialize() {
    try {
      // Validate configuration
      validateConfig();

      // Ensure required directories exist
      await this.ensureDirectories();

      // Setup middleware
      this.setupMiddleware();

      // Setup routes
      this.setupRoutes();

      // Setup error handling
      this.setupErrorHandling();

      logger.info('Backup Agent initialized successfully', {
        port: config.port,
        nodeEnv: config.nodeEnv,
        backupDir: config.directories.backup,
        manifestDir: config.directories.manifest
      });

    } catch (error) {
      logger.error('Failed to initialize Backup Agent', { error: error.message });
      throw error;
    }
  }

  /**
   * Ensure required directories exist
   */
  async ensureDirectories() {
    const directories = Object.values(config.directories);
    
    for (const dir of directories) {
      await fs.ensureDir(dir);
    }

    // Create temp directory for restores
    const tempDir = require('path').join(config.directories.backup, 'temp');
    await fs.ensureDir(tempDir);
  }

  /**
   * Setup Express middleware
   */
  setupMiddleware() {
    // Security middleware
    this.app.use(helmet({
      contentSecurityPolicy: false, // Disable CSP for API
      crossOriginEmbedderPolicy: false
    }));

    // CORS middleware
    this.app.use(cors({
      origin: process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',') : '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-API-Key'],
      credentials: true
    }));

    // Compression middleware
    this.app.use(compression());

    // Body parsing middleware
    this.app.use(express.json({ limit: '50mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '50mb' }));

    // Request logging middleware
    this.app.use((req, res, next) => {
      const startTime = Date.now();
      
      res.on('finish', () => {
        const responseTime = Date.now() - startTime;
        logApi(req.method, req.path, res.statusCode, responseTime, {
          ip: req.ip,
          userAgent: req.get('User-Agent')
        });
      });

      next();
    });
  }

  /**
   * Setup API routes
   */
  setupRoutes() {
    // Health check endpoint
    this.app.get('/health', (req, res) => {
      res.status(200).json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        version: '1.0.0',
        uptime: process.uptime(),
        memory: process.memoryUsage(),
        config: {
          nodeEnv: config.nodeEnv,
          autoBackupEnabled: config.autoBackup.enabled,
          backupRetentionDays: config.backup.retentionDays
        }
      });
    });

    // API info endpoint
    this.app.get('/api', (req, res) => {
      res.status(200).json({
        name: 'ADAR Backup Agent',
        version: '1.0.0',
        description: 'Production-ready Backup & Restore Microservice for ADAR system',
        endpoints: {
          backup: {
            'POST /backup': 'Create a new backup',
            'GET /backup': 'List backups for a project',
            'GET /backup/:backupId': 'Get backup information',
            'POST /backup/validate': 'Validate backup request',
            'POST /backup/sync-pending': 'Sync pending manifests'
          },
          restore: {
            'POST /restore': 'Restore files from backup',
            'GET /restore/:backupId': 'Get restore information',
            'POST /restore/validate': 'Validate restore request',
            'GET /restore/:backupId/preview': 'Preview restore operation'
          },
          system: {
            'GET /health': 'Health check',
            'GET /api': 'API information'
          }
        }
      });
    });

    // API routes
    this.app.use('/backup', backupRoutes);
    this.app.use('/restore', restoreRoutes);
    
    // Additional API routes for backward compatibility
    this.app.get('/api/backups/latest', async (req, res) => {
      try {
        const BackupController = require('./controllers/backupController');
        await BackupController.getLatestBackupOverall(req, res);
      } catch (error) {
        res.status(500).json({
          success: false,
          error: error.message
        });
      }
    });

    // 404 handler
    this.app.use('*', (req, res) => {
      res.status(404).json({
        success: false,
        error: 'Endpoint not found',
        message: `Cannot ${req.method} ${req.originalUrl}`,
        availableEndpoints: [
          'GET /health',
          'GET /api',
          'POST /backup',
          'GET /backup',
          'GET /backup/:backupId',
          'POST /backup/validate',
          'POST /backup/sync-pending',
          'POST /restore',
          'GET /restore/:backupId',
          'POST /restore/validate',
          'GET /restore/:backupId/preview'
        ]
      });
    });
  }

  /**
   * Setup error handling
   */
  setupErrorHandling() {
    // Global error handler
    this.app.use((error, req, res, next) => {
      logger.error('Unhandled error', {
        error: error.message,
        stack: error.stack,
        method: req.method,
        path: req.path,
        body: req.body
      });

      // Don't expose internal errors in production
      const message = config.nodeEnv === 'production' 
        ? 'Internal server error' 
        : error.message;

      res.status(500).json({
        success: false,
        error: message,
        message: 'An unexpected error occurred'
      });
    });

    // Handle unhandled promise rejections
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Promise Rejection', {
        reason: reason.toString(),
        promise: promise.toString()
      });
    });

    // Handle uncaught exceptions
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', {
        error: error.message,
        stack: error.stack
      });
      
      // Graceful shutdown
      this.gracefulShutdown();
    });

    // Handle SIGTERM
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, starting graceful shutdown');
      this.gracefulShutdown();
    });

    // Handle SIGINT
    process.on('SIGINT', () => {
      logger.info('SIGINT received, starting graceful shutdown');
      this.gracefulShutdown();
    });
  }

  /**
   * Start the server
   */
  async start() {
    try {
      await this.initialize();

      this.server = this.app.listen(config.port, () => {
        logger.info(`Backup Agent server started successfully`, {
          port: config.port,
          nodeEnv: config.nodeEnv,
          pid: process.pid
        });

        console.log(`
╔══════════════════════════════════════════════════════════════╗
║                    ADAR BACKUP AGENT                        ║
║                 Production-Ready Microservice                ║
╠══════════════════════════════════════════════════════════════╣
║ Server: http://localhost:${config.port}                           ║
║ Health: http://localhost:${config.port}/health                   ║
║ API:    http://localhost:${config.port}/api                      ║
║                                                                ║
║ Status: Running                                                ║
║ Environment: ${config.nodeEnv.padEnd(12)}                    ║
║ PID: ${process.pid.toString().padEnd(55)} ║
╚══════════════════════════════════════════════════════════════╝
        `);
      });

      return this.server;

    } catch (error) {
      logger.error('Failed to start server', { error: error.message });
      throw error;
    }
  }

  /**
   * Graceful shutdown
   */
  async gracefulShutdown() {
    logger.info('Starting graceful shutdown');

    if (this.server) {
      this.server.close((error) => {
        if (error) {
          logger.error('Error during server shutdown', { error: error.message });
          process.exit(1);
        } else {
          logger.info('Server closed successfully');
          process.exit(0);
        }
      });

      // Force close after 30 seconds
      setTimeout(() => {
        logger.error('Forced shutdown after timeout');
        process.exit(1);
      }, 30000);
    } else {
      process.exit(0);
    }
  }
}

// Start the server if this file is run directly
if (require.main === module) {
  const server = new BackupAgentServer();
  server.start().catch((error) => {
    console.error('Failed to start Backup Agent:', error.message);
    process.exit(1);
  });
}

module.exports = BackupAgentServer;
