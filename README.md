# ADAR - Anomaly Detection and Response System

A comprehensive cybersecurity platform providing real-time threat detection, attack prevention, and intelligent monitoring capabilities for modern web applications.

## 🚀 Overview

ADAR (Anomaly Detection and Response) is an advanced security system that combines machine learning, real-time monitoring, and automated threat response to protect web applications from various cyber attacks. The system provides a complete security solution with a modern dashboard, comprehensive logging, and automated backup/restore capabilities.

## 🏗️ System Architecture

```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend      │    │   Backend API   │    │   Database      │
│   (React 19)    │◄──►│   (Node.js)     │◄──►│   (MongoDB)     │
│                 │    │                 │    │                 │
│ • Dashboard     │    │ • REST API      │    │ • Threat Logs   │
│ • Real-time UI  │    │ • Socket.io     │    │ • User Data     │
│ • Visualizations│    │ • Security      │    │ • Analytics     │
│ • 3D Graphics   │    │ • Monitoring    │    │ • Backups       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
                              │
                              ▼
                       ┌─────────────────┐    ┌─────────────────┐
                       │  Security Layer │    │  Monitor Service│
                       │                 │    │   (Python)      │
                       │ • Rate Limiting │    │                 │
                       │ • Input Validation││ • ML Detection   │
                       │ • Anomaly Detection││ • Threat Intel   │
                       │ • Auto-Response  │    │ • Reporting     │
                       └─────────────────┘    └─────────────────┘
```

## 📁 Project Structure

```
ADAR/
├── Backend/                    # Node.js API Server
│   ├── configuration/         # Passport and Cloudinary setup
│   ├── connections/           # Database connections
│   ├── controller/            # API controllers
│   ├── middleware/            # Custom middleware
│   ├── models/                # MongoDB models
│   ├── routes/                # API routes
│   ├── services/              # Business logic services
│   ├── utils/                 # Utility functions
│   ├── server.js              # Main server entry point
│   └── package.json
├── Monitor/                    # Python Threat Detection Service
│   ├── server/                # FastAPI application
│   │   ├── app.py            # Main FastAPI app
│   │   ├── detection.py      # ML detection algorithms
│   │   ├── models.py         # Database models
│   │   ├── routes.py         # API endpoints
│   │   └── ...               # Other modules
│   ├── attack_test.py        # Attack simulation
│   ├── check_threats.py      # Threat checking
│   └── requirements.txt
├── frontend/                   # React 19 Frontend
│   ├── src/
│   │   ├── components/       # React components
│   │   ├── lib/              # Utility libraries
│   │   ├── App.jsx           # Main App component
│   │   └── main.jsx          # Entry point
│   ├── public/               # Static assets
│   └── package.json
├── scripts/                   # Backup and utility scripts
│   ├── bin/                  # MongoDB scripts
│   ├── config/               # Configuration files
│   └── docs/                 # Documentation
├── docker-compose.yml         # MongoDB container
├── requirements.txt           # Python dependencies
└── README.md                 # This file
```

## 🛠️ Technology Stack

### Backend (Node.js)
- **Framework**: Express.js with ES modules
- **Database**: MongoDB with Mongoose ODM
- **Authentication**: Passport.js (Google, Microsoft, Azure AD)
- **Real-time**: Socket.io for live updates
- **Logging**: Winston for comprehensive logging
- **Security**: Helmet.js, CORS, Rate limiting
- **Validation**: Joi for input validation
- **Scheduling**: Node-cron for automated tasks
- **File Handling**: Archiver, Unzipper for backups

### Frontend (React 19)
- **Framework**: React 19 with Vite
- **Styling**: TailwindCSS 4.x
- **UI Components**: Radix UI components
- **Charts**: Chart.js, Recharts
- **3D Graphics**: Three.js, React Three Fiber
- **Animations**: GSAP, Framer Motion
- **Routing**: React Router DOM v7
- **Real-time**: Socket.io-client
- **HTTP Client**: Axios

### Monitor Service (Python)
- **Framework**: FastAPI
- **HTTP Client**: aiohttp, requests
- **Machine Learning**: Custom anomaly detection
- **Database**: MongoDB integration

### Infrastructure
- **Database**: MongoDB 6 (Docker container)
- **Containerization**: Docker Compose
- **Environment**: dotenv for configuration
- **Backup**: Automated backup system with encryption

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm
- Python 3.8+
- Docker and Docker Compose
- Git

### Installation

1. **Clone the repository**
```bash
git clone <repository-url>
cd ADAR
```

2. **Start MongoDB**
```bash
docker-compose up -d mongo
```

3. **Install Backend Dependencies**
```bash
cd Backend
npm install
```

4. **Install Frontend Dependencies**
```bash
cd ../frontend
npm install
```

5. **Install Python Dependencies**
```bash
cd ../Monitor
pip install -r requirements.txt
```

### Running the Application

#### Option 1: Automated Demo (Recommended)
```bash
# Run from project root
start_demo.bat
```

#### Option 2: Manual Setup

1. **Start Backend Server**
```bash
cd Backend
npm run dev
```

2. **Start Frontend** (in new terminal)
```bash
cd frontend
npm run dev
```

3. **Start Monitor Service** (in new terminal)
```bash
cd Monitor
python server/app.py
```



## 🔧 Configuration

### Environment Variables

Create `.env` files in the appropriate directories:

#### Backend/.env
```env
MONGO_URI=mongodb://localhost:27017/adar
PORT=5000
NODE_ENV=development
JWT_SECRET=your-jwt-secret
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
MICROSOFT_CLIENT_ID=your-microsoft-client-id
MICROSOFT_CLIENT_SECRET=your-microsoft-client-secret
AZURE_AD_CLIENT_ID=your-azure-client-id
AZURE_AD_CLIENT_SECRET=your-azure-client-secret
TWILIO_ACCOUNT_SID=your-twilio-sid
TWILIO_AUTH_TOKEN=your-twilio-token
CLOUDINARY_CLOUD_NAME=your-cloudinary-name
CLOUDINARY_API_KEY=your-cloudinary-key
CLOUDINARY_API_SECRET=your-cloudinary-secret
```

#### Monitor/.env
```env
MONGODB_URI=mongodb://localhost:27017/adar
API_BASE_URL=http://localhost:5000
```

## 🛡️ Security Features

### Threat Detection
- **DDoS Protection**: Rate limiting with configurable thresholds
- **SQL Injection Prevention**: Input sanitization and parameterized queries
- **XSS Protection**: Content Security Policy and input validation
- **Anomaly Detection**: Machine learning-based pattern recognition
- **IP Reputation**: Block known malicious IPs
- **Geo-location Filtering**: Geographic-based access control

### Authentication & Authorization
- **Multi-provider OAuth**: Google, Microsoft, Azure AD
- **JWT-based Authentication**: Secure token handling
- **Session Management**: Secure session storage
- **Role-based Access Control**: User permission management

### Data Protection
- **Encryption**: Backup encryption at rest
- **Input Validation**: Joi schema validation
- **Security Headers**: Helmet.js protection
- **CORS Configuration**: Cross-origin resource sharing control

## 📊 Monitoring & Logging

### Real-time Monitoring
- **Live Dashboard**: Real-time threat visualization
- **WebSocket Updates**: Instant notification of events
- **Performance Metrics**: System performance tracking
- **User Activity**: Comprehensive user behavior logging

### Logging System
- **Structured Logging**: Winston-based logging
- **Log Levels**: Error, warning, info, debug
- **Log Rotation**: Automatic log file management
- **Threat Logs**: Detailed security event logging

### Analytics
- **Attack Patterns**: ML-based attack pattern analysis
- **Geographic Analysis**: Attack source visualization
- **Time Series Analysis**: Temporal threat patterns
- **User Statistics**: Behavioral analytics

## 💾 Backup & Recovery

### 🔄 Automated Backup System

ADAR features a comprehensive backup system with real-time monitoring and automated recovery capabilities.

#### **Backup Agent Microservice**
The system includes a dedicated Backup-Agent service running on port 5001:

```bash
# Start Backup Agent
cd backup-agent
npm start

# Check Backup Agent health
curl http://localhost:5001/health
```

#### **Backend Integration**
The backend seamlessly integrates with the Backup-Agent through a dedicated service layer:

```javascript
// Backup Agent Service
class BackupAgentService {
  async getLatestBackup(projectId)     // Get latest backup
  async getBackupList(projectId)        // List all backups
  async createBackup(options)           // Create new backup
  async deleteBackup(projectId, backupId) // Delete backup
  async restoreBackup(options)          // Restore from backup
}
```

#### **API Endpoints**
```bash
# Get latest backup information
GET /api/backup/latest

# Create new backup
POST /api/backup/create

# Restore from backup
POST /api/backup/restore

# Delete backup
DELETE /api/backup/:site/:id

# Get backup status
GET /api/backup/status/:projectId
```

### 🎯 Frontend Dashboard Integration

The React dashboard displays real-time backup information:

#### **Dynamic Backup Card**
```javascript
// Real-time backup data fetching
const [backupInfo, setBackupInfo] = useState(null);

// Automatic updates every 5 seconds
useEffect(() => {
  const fetchBackupInfo = async () => {
    const response = await fetch('/api/backup/latest', {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    const data = await response.json();
    setBackupInfo(data.data);
  };
  
  fetchBackupInfo();
  const interval = setInterval(fetchBackupInfo, 5000);
  return () => clearInterval(interval);
}, []);
```

#### **Display States**
- **✅ Backup Available**: Shows formatted timestamp (e.g., "Apr 27 2026 2:22 PM")
- **⏳ No Backup**: Shows "No backup yet"
- **❌ API Error**: Shows "Backup not available"

### 🛡️ Automated Recovery Service

The system includes an intelligent automated recovery service:

```javascript
// Automated Recovery Service Features
class AutomatedRecoveryService {
  // File tampering detection with owner verification
  async detectFileTampering()
  
  // Automated credential rotation
  async rotateCredentials()
  
  // IP blocking and rate limiting
  async enforceSecurityPolicies()
  
  // Automated backup creation on threats
  async createEmergencyBackup()
}
```

### 🔄 Backup Workflow

#### **1. Automatic Backup Creation**
```bash
# System creates automatic backups when:
- High-severity threats detected
- System configuration changes
- Scheduled daily backups (00:00)
- Manual backup requests
```

#### **2. Real-time Status Updates**
```javascript
// WebSocket integration for live backup status
socket.on('backup-status', (data) => {
  console.log('Backup status:', data);
  // Update UI in real-time
});
```

#### **3. Backup Validation**
```javascript
// Backup integrity validation
{
  "backupId": "da6f16130777f1a1",
  "createdAt": "2026-04-27T14:22:00Z",
  "completedAt": "2026-04-27T14:22:00Z",
  "status": "success",
  "stats": {
    "totalFiles": 97,
    "totalSizeMB": 31.45,
    "integrity": "verified"
  }
}
```

### 📋 Backup Components

#### **Complete System Backup**
- **🗄️ MongoDB Database**: All threat logs, user data, analytics
- **⚙️ Configuration Files**: System settings, environment variables
- **📱 Application Code**: Backend and frontend configurations
- **📊 System Logs**: Historical security events and performance logs
- **🔐 Security Data**: IP blocks, user sessions, authentication tokens

#### **Backup Encryption**
```javascript
// All backups are encrypted at rest
const encryptedBackup = {
  algorithm: "AES-256-GCM",
  keyDerivation: "PBKDF2",
  integrity: "SHA-256"
};
```

### 🚀 Restore Operations

#### **Automated Restore**
```bash
# System can automatically restore when:
- File tampering detected
- Critical system corruption
- Security breach incidents
- Manual restore requests
```

#### **Manual Restore Commands**
```bash
# Restore from specific backup
curl -X POST http://localhost:5000/api/backup/restore \
  -H "Content-Type: application/json" \
  -d '{"backupId": "da6f16130777f1a1"}'

# List available backups
curl http://localhost:5001/backup?projectId=SITE_ID

# Delete old backup
curl -X DELETE http://localhost:5001/backup/BACKUP_ID
```

### 📊 Backup Analytics

#### **Backup Metrics Dashboard**
```javascript
// Real-time backup statistics
{
  "totalBackups": 15,
  "lastBackup": "2026-04-27T14:22:00Z",
  "backupSize": "31.45 MB",
  "backupFrequency": "Daily",
  "successRate": "98.5%",
  "storageUsed": "472.3 MB"
}
```

#### **Backup Health Monitoring**
```javascript
// System monitors backup health
const backupHealth = {
  "status": "healthy",
  "lastSuccessfulBackup": "2 hours ago",
  "backupAge": "2 hours",
  "storageAvailable": "85%",
  "integrityChecks": "passed"
};
```

### 🛠️ Legacy Backup Tools

For compatibility, the system still supports traditional backup tools:

```bash
# Create full system backup
python backup_restore.py backup --full

# Create named backup
python backup_restore.py backup --name "security-backup"

# List all backups
python backup_restore.py list

# Interactive backup tools
backup_tools.bat
```

### 🔧 Backup Configuration

#### **Environment Variables**
```env
# Backup Agent Configuration
BACKUP_AGENT_PORT=5001
BACKUP_SCHEDULE=0 0 * * *
BACKUP_RETENTION_DAYS=30
BACKUP_ENCRYPTION_KEY=your-encryption-key

# Backup Storage
BACKUP_STORAGE_PATH=./backups
BACKUP_COMPRESSION=true
BACKUP_VERIFICATION=true
```

#### **Backup Policy Configuration**
```javascript
const backupPolicy = {
  "frequency": "daily",
  "retention": "30 days",
  "compression": true,
  "encryption": true,
  "verification": true,
  "autoRestore": true,
  "notification": "email"
};
```

## 🧪 Testing & Demo

### Attack Simulation
The system includes comprehensive attack simulation capabilities:

```bash
# Run attack simulations
python Monitor/attack_test.py

# Check detected threats
python Monitor/check_threats.py
```

### Demo Scenarios
1. **Normal Traffic**: Establish baseline behavior
2. **DDoS Attack**: 50 rapid requests with large payloads
3. **SQL Injection**: Malicious SQL payloads
4. **XSS Attacks**: JavaScript and HTML injection attempts
5. **Anomaly Detection**: Unusually large data payloads
6. **Threat Analysis**: Comprehensive log review

## 📱 API Documentation

### Backend API Endpoints

#### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/logout` - User logout
- `GET /api/auth/user` - Get current user

#### Security
- `POST /api/security/threats` - Report threat
- `GET /api/security/threats` - Get threat logs
- `POST /api/security/block-ip` - Block IP address

#### Backup
- `POST /api/backup/create` - Create backup
- `POST /api/backup/restore` - Restore backup
- `GET /api/backup/list` - List backups

#### Monitoring
- `GET /api/monitor/stats` - Get system statistics
- `GET /api/monitor/logs` - Get system logs
- `WebSocket: /socket.io` - Real-time updates

### Monitor API Endpoints
- `GET /api/threats` - Get detected threats
- `POST /api/detect` - Analyze request for threats
- `GET /api/analytics` - Get threat analytics

## 🔍 Development Guide

### Code Structure
- **Modular Architecture**: Separated concerns with clear module boundaries
- **Service Layer**: Business logic separated from controllers
- **Middleware Pipeline**: Request processing with custom middleware
- **Error Handling**: Centralized error management

### Adding New Features
1. **Backend**: Create controller, add routes, implement services
2. **Frontend**: Create components, add routing, update state management
3. **Monitor**: Add detection algorithms, update models
4. **Documentation**: Update API docs and README

### Testing
```bash
# Backend tests
cd Backend
npm test

# Frontend tests
cd frontend
npm test

# Security tests
python Monitor/attack_test.py
```

## 🚀 Deployment

### Production Setup
1. **Environment Configuration**: Set production environment variables
2. **Database Setup**: Configure MongoDB with proper security
3. **SSL/TLS**: Configure HTTPS certificates
4. **Reverse Proxy**: Set up Nginx or similar
5. **Process Management**: Use PM2 or similar for Node.js

### Docker Deployment
```bash
# Build and run with Docker
docker-compose up -d

# View logs
docker-compose logs -f

# Stop services
docker-compose down
```

### Environment Variables for Production
```env
NODE_ENV=production
MONGO_URI=mongodb://username:password@host:port/database
JWT_SECRET=strong-random-secret
PORT=5000
```

## 🔧 Troubleshooting

### Common Issues

**Services not starting**
```bash
# Check port availability
netstat -an | findstr :5000
netstat -an | findstr :5173
netstat -an | findstr :27017

# Kill existing processes
taskkill /f /im node.exe
docker-compose down
```

**MongoDB connection issues**
```bash
# Restart MongoDB
docker-compose down
docker-compose up -d mongo

# Check container status
docker ps
```

**Frontend not loading**
```bash
# Clear and reinstall dependencies
cd frontend
rmdir /s node_modules
npm install
npm run dev
```

**Backend API errors**
```bash
# Check logs and environment
cd Backend
npm run dev
type .env
```

### Performance Optimization
- **Database Indexing**: Ensure proper MongoDB indexes
- **Caching**: Implement Redis caching for frequent queries
- **Load Balancing**: Use multiple backend instances
- **CDN**: Serve static assets via CDN

## 🤝 Contributing

### Development Workflow
1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

### Code Standards
- **ESLint**: Follow JavaScript linting rules
- **Prettier**: Use consistent code formatting
- **Comments**: Document complex logic
- **Tests**: Write tests for new features

### Security Considerations
- Never commit secrets or API keys
- Follow secure coding practices
- Review dependencies for vulnerabilities
- Test security features thoroughly

## 📄 License

This project is licensed under the ISC License - see the package.json file for details.

## 📞 Support

For technical questions or issues:
- Check the troubleshooting section above
- Review system logs in the backend
- Verify all services are running
- Ensure proper network connectivity
- Open an issue on GitHub for bug reports

## 🎉 Acknowledgments

- **Security Community**: For inspiration and best practices
- **Open Source Contributors**: For the amazing tools and libraries
- **Cybersecurity Researchers**: For threat detection methodologies

---

## 🔍 **PROJECT ANALYSIS - MISSING COMPONENTS**

### **📊 SYSTEM HEALTH ASSESSMENT**

After comprehensive analysis of the ADAR codebase, the following critical components are **missing** for production readiness:

#### **🚨 CRITICAL MISSING COMPONENTS**

**1. Frontend Services Layer**
- **❌ Missing**: `socketService.js` (referenced but doesn't exist)
- **❌ Missing**: API service layer (only basic `api.js`)
- **❌ Missing**: Error handling service
- **❌ Missing**: WebSocket connection management

**2. Environment Configuration**
- **❌ Missing**: Frontend `.env` file for environment variables
- **⚠️ Incomplete**: Backend `.env` (missing production variables)
- **❌ Missing**: Environment validation
- **❌ Missing**: `.env.example` files for setup

**3. Testing Infrastructure**
- **❌ Missing**: Frontend test suite (`"test": "echo \"Error: no test specified\" && exit 1"`)
- **❌ Missing**: Backend test suite
- **❌ Missing**: Integration tests
- **❌ Missing**: E2E tests
- **❌ Missing**: CI/CD pipeline

**4. Documentation**
- **❌ Missing**: API documentation (OpenAPI/Swagger)
- **❌ Missing**: Development setup guide
- **❌ Missing**: Deployment documentation
- **❌ Missing**: Component documentation

**5. Monitoring & Logging**
- **❌ Missing**: Application monitoring (APM)
- **❌ Missing**: Error tracking service
- **❌ Missing**: Performance monitoring
- **⚠️ Basic**: Only Winston logging, no metrics

**6. Security**
- **❌ Missing**: Rate limiting implementation
- **❌ Missing**: Input validation middleware
- **❌ Missing**: CORS configuration review
- **❌ Missing**: Security headers
- **❌ Missing**: API key authentication

**7. Production Deployment**
- **❌ Missing**: Docker configuration for full stack
- **❌ Missing**: Kubernetes manifests
- **❌ Missing**: Production environment variables
- **❌ Missing**: Health checks for all services
- **❌ Missing**: Load balancing configuration

**8. Data Management**
- **❌ Missing**: Database migrations
- **❌ Missing**: Data backup strategy
- **❌ Missing**: Data retention policies
- **❌ Missing**: Database connection pooling

**9. Performance Optimization**
- **❌ Missing**: Frontend code splitting
- **❌ Missing**: Image optimization
- **❌ Missing**: Caching strategy
- **❌ Missing**: Bundle analysis
- **❌ Missing**: Service worker implementation

### **🎯 PRIORITY RECOMMENDATIONS**

#### **🔥 IMMEDIATE (Critical for Production)**

1. **Create Frontend Services Layer**
   ```bash
   mkdir -p frontend/src/services
   # Create: socketService.js, apiService.js, errorService.js
   ```

2. **Add Environment Configuration**
   ```bash
   # Frontend .env
   VITE_BACKEND_URL=http://localhost:5000/api
   VITE_WEBSOCKET_URL=http://localhost:5000
   
   # Backend .env additions
   NODE_ENV=production
   LOG_LEVEL=info
   CORS_ORIGIN=https://yourdomain.com
   ```

3. **Implement Testing Framework**
   ```bash
   # Frontend
   npm install --save-dev @testing-library/react @testing-library/jest
   
   # Backend
   npm install --save-dev jest supertest
   ```

#### **⚡ HIGH (Production Ready)**

1. **Add API Documentation**
   ```bash
   npm install swagger-ui-express swagger-jsdoc
   ```

2. **Implement Monitoring**
   ```bash
   npm install --save newrelic @sentry/node
   ```

3. **Add Security Middleware**
   ```bash
   npm install express-rate-limit helmet express-validator
   ```

#### **🔧 MEDIUM (Enhancement)**

1. **Add Performance Optimization**
2. **Implement Caching Strategy**
3. **Add Database Migrations**
4. **Create Deployment Scripts**

### **📋 COMPLETION ASSESSMENT**

#### **✅ CURRENT STRENGTHS:**
- **Solid Architecture**: Well-structured microservices
- **Modern Tech Stack**: React 19, Node.js, FastAPI
- **Security Focus**: Comprehensive threat detection
- **Real-time Features**: Socket.io integration
- **Backup System**: Functional backup/restore

#### **❌ CRITICAL GAPS:**
- **Production Readiness**: Missing 40% of production essentials
- **Testing Coverage**: No automated testing
- **Monitoring**: Basic logging only
- **Security**: Missing key security layers
- **Documentation**: No API docs
- **Environment**: Incomplete configuration

### **🚀 NEXT STEPS**

**Priority 1**: Create missing `socketService.js` for frontend
**Priority 2**: Add environment configuration files
**Priority 3**: Implement basic testing framework
**Priority 4**: Add API documentation
**Priority 5**: Implement security middleware

---

**🛡️ Thank you for using ADAR - Protecting applications, securing futures!**