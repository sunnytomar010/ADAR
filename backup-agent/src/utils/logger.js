const winston = require('winston');
const DailyRotateFile = require('winston-daily-rotate-file');
const path = require('path');
const fs = require('fs-extra');
const { config } = require('../config/config');

// Ensure logs directory exists
fs.ensureDirSync(config.directories.logs);

// Custom format for log messages
const customFormat = winston.format.combine(
  winston.format.timestamp({
    format: 'YYYY-MM-DD HH:mm:ss'
  }),
  winston.format.errors({ stack: true }),
  winston.format.json(),
  winston.format.printf(({ timestamp, level, message, stack, ...meta }) => {
    let log = `${timestamp} [${level.toUpperCase()}]: ${message}`;
    
    if (Object.keys(meta).length > 0) {
      log += ` ${JSON.stringify(meta)}`;
    }
    
    if (stack) {
      log += `\n${stack}`;
    }
    
    return log;
  })
);

// Create logger instance
const logger = winston.createLogger({
  level: config.logging.level,
  format: customFormat,
  transports: [
    // Console transport for development
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.simple()
      )
    }),
    
    // File transport for all logs
    new DailyRotateFile({
      filename: path.join(config.directories.logs, 'app-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      zippedArchive: true
    }),
    
    // Separate file for error logs
    new DailyRotateFile({
      filename: path.join(config.directories.logs, 'error-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      level: 'error',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      zippedArchive: true
    })
  ],
  
  // Handle uncaught exceptions and rejections
  exceptionHandlers: [
    new DailyRotateFile({
      filename: path.join(config.directories.logs, 'exceptions-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      zippedArchive: true
    })
  ],
  
  rejectionHandlers: [
    new DailyRotateFile({
      filename: path.join(config.directories.logs, 'rejections-%DATE%.log'),
      datePattern: 'YYYY-MM-DD',
      maxSize: config.logging.maxSize,
      maxFiles: config.logging.maxFiles,
      zippedArchive: true
    })
  ]
});

// Helper methods for structured logging
const logBackup = (operation, projectId, backupId, details = {}) => {
  logger.info(`Backup ${operation}`, {
    operation,
    projectId,
    backupId,
    ...details
  });
};

const logRestore = (operation, projectId, backupId, details = {}) => {
  logger.info(`Restore ${operation}`, {
    operation,
    projectId,
    backupId,
    ...details
  });
};

const logError = (error, context = {}) => {
  logger.error('Error occurred', {
    error: error.message,
    stack: error.stack,
    ...context
  });
};

const logApi = (method, endpoint, statusCode, responseTime, details = {}) => {
  logger.info('API Request', {
    method,
    endpoint,
    statusCode,
    responseTime,
    ...details
  });
};

module.exports = {
  logger,
  logBackup,
  logRestore,
  logError,
  logApi
};
