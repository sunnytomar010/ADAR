require('dotenv').config();
const path = require('path');

const config = {
  // Server Configuration
  port: process.env.PORT || 5001,
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // ADAR Backend Configuration
  adarBackend: {
    url: process.env.ADAR_BACKEND_URL || 'http://localhost:5000',
    apiKey: process.env.ADAR_API_KEY || '',
    endpoints: {
      backup: '/api/backup/manifest',
      manifest: '/api/backup/manifest',
      health: '/api/health'
    }
  },
  
  // Directory Configuration
  directories: {
    backup: path.resolve(process.env.BACKUP_DIR || './backups'),
    manifest: path.resolve(process.env.MANIFEST_DIR || './manifests'),
    logs: path.resolve(process.env.LOGS_DIR || './logs')
  },
  
  // Backup Configuration
  backup: {
    maxBackupSizeGB: parseInt(process.env.MAX_BACKUP_SIZE_GB) || 10,
    compressionLevel: parseInt(process.env.COMPRESSION_LEVEL) || 6,
    excludePatterns: (process.env.EXCLUDE_PATTERNS || 'node_modules,.git,dist,build,*.log,*.tmp,temp').split(','),
    retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS) || 30
  },
  
  // Auto Backup Configuration
  autoBackup: {
    enabled: process.env.AUTO_BACKUP_ENABLED === 'true',
    schedule: process.env.AUTO_BACKUP_SCHEDULE || '0 2 * * *', // Daily at 2 AM
    retentionDays: parseInt(process.env.BACKUP_RETENTION_DAYS) || 30
  },
  
  // Security Configuration
  security: {
    jwtSecret: process.env.JWT_SECRET || 'default_jwt_secret_change_in_production',
    rateLimit: {
      windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000, // 15 minutes
      maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100
    }
  },
  
  // Logging Configuration
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    maxSize: '20m',
    maxFiles: '14d'
  }
};

// Validate required configuration
const validateConfig = () => {
  const requiredFields = [
    'port',
    'adarBackend.url'
  ];
  
  for (const field of requiredFields) {
    const value = field.split('.').reduce((obj, key) => obj?.[key], config);
    if (!value) {
      throw new Error(`Missing required configuration: ${field}`);
    }
  }
  
  return true;
};

module.exports = {
  config,
  validateConfig
};
