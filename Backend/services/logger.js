import winston from 'winston';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function createLogger(serviceName = 'backend') {
  const logDir = path.join(__dirname, '..', 'logs');

  const logger = winston.createLogger({
    level: process.env.LOG_LEVEL || 'info',
    format: winston.format.combine(
      winston.format.timestamp({
        format: 'YYYY-MM-DD HH:mm:ss zzz'
      }),
      winston.format.errors({ stack: true }),
      winston.format.json()
    ),
    defaultMeta: { service: serviceName },
    transports: [
      new winston.transports.Console({
        format: winston.format.combine(
          winston.format.colorize(),
          winston.format.simple()
        )
      }),
      new winston.transports.File({
        filename: path.join(logDir, 'combined.log'),
        maxsize: 5242880, // 5MB
        maxFiles: 5
      }),
      new winston.transports.File({
        filename: path.join(logDir, 'error.log'),
        level: 'error',
        maxsize: 5242880, // 5MB
        maxFiles: 5
      })
    ],
    exceptionHandlers: [
      new winston.transports.File({
        filename: path.join(logDir, 'exceptions.log'),
        maxsize: 5242880, // 5MB
        maxFiles: 3
      })
    ],
    rejectionHandlers: [
      new winston.transports.File({
        filename: path.join(logDir, 'rejections.log'),
        maxsize: 5242880, // 5MB
        maxFiles: 3
      })
    ]
  });

  // Add HTTP level for morgan bridge
  logger.http = (msg) => logger.log({ level: 'info', message: msg, channel: 'http' });

  // Add custom methods for different log levels
  logger.security = (msg, meta = {}) => logger.log({ level: 'warn', message: msg, channel: 'security', ...meta });
  logger.audit = (msg, meta = {}) => logger.log({ level: 'info', message: msg, channel: 'audit', ...meta });

  return logger;
}
