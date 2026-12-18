# ADAR Backup Agent

A production-ready **Backup & Restore Microservice** for the ADAR (Auto Data Backup And Recovery System). This Node.js-based microservice runs locally on the user's machine and provides robust backup and restore capabilities with auto-scheduling and versioning.

## 🚀 Features

- **Local Backup Storage** - Store project backups locally with compression
- **Manifest Generation** - Generate detailed manifests with file hashes and metadata
- **Backend Integration** - Send manifests to ADAR backend for centralized management
- **Restore Operations** - Restore projects from local backups with integrity verification
- **Auto-Backup Scheduler** - Configurable cron-based automatic backups
- **Versioning System** - Maintain backup history with unique IDs
- **Comprehensive Logging** - Detailed logging with Winston
- **Error Handling** - Robust error handling and recovery mechanisms
- **Security** - Rate limiting, input validation, and security headers
- **Performance** - Optimized file scanning, compression, and parallel processing

## 📋 Requirements

- Node.js >= 16.0.0
- npm or yarn
- Sufficient disk space for backups

## 🛠️ Installation

1. **Clone and install dependencies:**
   ```bash
   cd backup-agent
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start the service:**
   ```bash
   # Development
   npm run dev
   
   # Production
   npm start
   ```

The service will start on `http://localhost:5001`

## ⚙️ Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 5001 | Server port |
| `NODE_ENV` | development | Environment mode |
| `ADAR_BACKEND_URL` | http://localhost:5000 | ADAR backend URL |
| `ADAR_API_KEY` | - | API key for backend authentication |
| `BACKUP_DIR` | ./backups | Local backup storage directory |
| `MAX_BACKUP_SIZE_GB` | 10 | Maximum backup size in GB |
| `COMPRESSION_LEVEL` | 6 | ZIP compression level (0-9) |
| `AUTO_BACKUP_ENABLED` | true | Enable auto-backup scheduler |
| `AUTO_BACKUP_SCHEDULE` | 0 2 * * * | Cron schedule (daily at 2 AM) |
| `BACKUP_RETENTION_DAYS` | 30 | Backup retention period |
| `EXCLUDE_PATTERNS` | node_modules,.git,dist,build,*.log,*.tmp,temp | File patterns to exclude |

## 📡 API Endpoints

### Backup Operations

#### Create Backup
```http
POST /backup
Content-Type: application/json

{
  "projectPath": "/path/to/project",
  "projectId": "project-123",
  "userId": "user-456",
  "options": {
    "compressionLevel": 6,
    "excludePatterns": ["node_modules", ".git"],
    "cleanup": true
  }
}
```

#### List Backups
```http
GET /backup?projectId=project-123
```

#### Get Backup Info
```http
GET /backup/backup-id-123
```

#### Validate Backup Request
```http
POST /backup/validate
Content-Type: application/json

{
  "projectPath": "/path/to/project"
}
```

#### Sync Pending Manifests
```http
POST /backup/sync-pending
```

### Restore Operations

#### Restore Backup
```http
POST /restore
Content-Type: application/json

{
  "backupId": "backup-id-123",
  "restorePath": "/path/to/restore",
  "projectId": "project-123",
  "userId": "user-456",
  "options": {
    "overwrite": true,
    "preserveStructure": true
  }
}
```

#### Get Restore Info
```http
GET /restore/backup-id-123
```

#### Validate Restore Request
```http
POST /restore/validate
Content-Type: application/json

{
  "backupId": "backup-id-123",
  "restorePath": "/path/to/restore"
}
```

#### Preview Restore
```http
GET /restore/backup-id-123/preview
```

### System Endpoints

#### Health Check
```http
GET /health
```

#### API Information
```http
GET /api
```

## 📁 Project Structure

```
backup-agent/
├── src/
│   ├── controllers/          # API controllers
│   │   ├── backupController.js
│   │   └── restoreController.js
│   ├── services/            # Business logic
│   │   ├── backupService.js
│   │   ├── restoreService.js
│   │   └── manifestService.js
│   ├── utils/               # Utility functions
│   │   ├── fileScanner.js
│   │   ├── zipManager.js
│   │   ├── hashService.js
│   │   └── logger.js
│   ├── routes/              # API routes
│   │   ├── backupRoutes.js
│   │   └── restoreRoutes.js
│   ├── config/              # Configuration
│   │   └── config.js
│   ├── jobs/                # Scheduled jobs
│   │   └── autoBackupJob.js
│   └── index.js             # Main application
├── backups/                 # Local backup storage
├── manifests/               # Local manifest storage
├── logs/                    # Log files
├── package.json
└── README.md
```

## 🔧 How It Works

### Backup Process

1. **Directory Validation** - Validates project path and permissions
2. **File Scanning** - Recursively scans files with exclusion patterns
3. **Hash Generation** - Generates SHA-256 hashes for all files
4. **ZIP Creation** - Creates compressed archive with configurable level
5. **Manifest Generation** - Creates detailed manifest with metadata
6. **Backend Sync** - Sends manifest to ADAR backend with retry logic
7. **Local Storage** - Saves backup and manifest locally
8. **Cleanup** - Removes old backups based on retention policy

### Restore Process

1. **Manifest Retrieval** - Gets manifest from local storage or backend
2. **Backup Location** - Locates backup file
3. **Integrity Check** - Validates backup file integrity
4. **Extraction** - Extracts to temporary directory
5. **Verification** - Verifies file hashes and integrity
6. **Final Restore** - Moves files to target location
7. **Cleanup** - Removes temporary files

### Auto-Backup

- Configurable cron schedule
- Change detection to avoid unnecessary backups
- Parallel processing for multiple projects
- Automatic cleanup of old backups
- Detailed logging and monitoring

## 🔒 Security Features

- **Input Validation** - Validates all input parameters
- **Path Security** - Prevents directory traversal attacks
- **Rate Limiting** - Configurable rate limits per endpoint
- **Security Headers** - Helmet middleware for security headers
- **API Key Authentication** - Optional API key for backend communication
- **CORS Configuration** - Configurable CORS policies

## 📊 Monitoring & Logging

- **Structured Logging** - Winston-based logging with JSON format
- **Log Rotation** - Daily log rotation with compression
- **Error Tracking** - Comprehensive error logging with context
- **Performance Metrics** - Request timing and operation metrics
- **Health Checks** - Detailed health endpoint with system metrics

## 🚀 Performance Optimizations

- **Parallel Processing** - Parallel hash generation and file operations
- **Stream Processing** - Streaming ZIP creation and extraction
- **Memory Management** - Efficient memory usage for large files
- **Compression** - Configurable compression levels
- **Caching** - Intelligent caching for repeated operations
- **Exclusion Patterns** - Skip unnecessary files and directories

## 🧪 Development

### Running Tests
```bash
npm test
```

### Code Linting
```bash
npm run lint
```

### Development Mode
```bash
npm run dev
```

### Viewing Logs
```bash
npm run logs
```

## 🔄 Integration

### Frontend Integration

The backup agent provides REST APIs that can be easily integrated with any frontend framework:

```javascript
// Example: Create backup
const response = await fetch('http://localhost:5001/backup', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    projectPath: '/path/to/project',
    projectId: 'project-123',
    userId: 'user-456'
  })
});

const result = await response.json();
```

### Backend Integration

The agent sends manifests to the ADAR backend via HTTP POST requests. The backend should:

1. Store manifests in MongoDB
2. Provide endpoints for manifest retrieval
3. Handle authentication and authorization
4. Provide backup management UI

## 🐛 Troubleshooting

### Common Issues

1. **Permission Denied** - Ensure the service has read/write permissions
2. **Disk Space** - Monitor available disk space for backups
3. **Network Issues** - Check backend connectivity and API key
4. **Large Projects** - Increase timeout values for large backups

### Debug Mode

Enable debug logging by setting:
```bash
LOG_LEVEL=debug
```

### Health Check

Monitor service health:
```bash
curl http://localhost:5001/health
```

## 📝 License

MIT License - see LICENSE file for details

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests
5. Submit a pull request

## 📞 Support

For support and issues, please contact the ADAR development team.
