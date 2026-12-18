# ADAR Advanced Detection System Guide

## Overview

The ADAR Monitor has been enhanced with advanced security features while maintaining full backward compatibility with the existing system.

## 🚀 New Features

### 1. Behavioral Anomaly Detection
- **Machine Learning Model**: Isolation Forest for detecting abnormal request patterns
- **Features**: Payload size, request rate, endpoint frequency, user agent patterns
- **Real-time Detection**: Identifies potential zero-day attacks

### 2. Real-time File Tampering Detection
- **File System Monitoring**: Uses watchdog to monitor project directories
- **Integrity Checking**: SHA-256 hash verification for file changes
- **Event Types**: File creation, modification, deletion
- **AutoHeal Integration**: Triggers automatic recovery for critical changes

### 3. Self-Learning Attack Fingerprinting
- **Pattern Recognition**: Identifies repeat attackers
- **Fingerprint Generation**: Based on IP, user agent, payload patterns, endpoint
- **Severity Enhancement**: Automatically increases severity for repeat attacks
- **Attack Database**: Maintains statistics on attack patterns

### 4. Advanced Risk Scoring Engine
- **Cumulative Risk Tracking**: Tracks risk per IP over 24-hour windows
- **Multi-factor Scoring**: Combines threat type, severity, IP reputation, request patterns
- **AutoHeal Triggering**: Automatic recovery when cumulative risk exceeds threshold (100)
- **Risk Factors**: Detailed breakdown of risk contributors

### 5. Threat Correlation Engine
- **Pattern Correlation**: Identifies related attacks within 5-minute windows
- **Multi-vector Detection**: Identifies coordinated attacks using multiple vectors
- **Deduplication**: Prevents duplicate threat logging
- **Attack Chaining**: Links related events for comprehensive analysis

## 📡 API Endpoints

### Enhanced Detection Endpoints

#### Start File Monitoring
```http
POST /api/advanced/file-monitoring/start
Content-Type: application/json

{
  "project_paths": ["/path/to/project1", "/path/to/project2"],
  "enabled": true
}
```

#### Enhanced Threat Detection
```http
POST /api/advanced/detect/enhanced
Content-Type: application/json

{
  "ip": "192.168.1.100",
  "payload": "<script>alert('xss')</script>",
  "headers": {"User-Agent": "curl/7.68.0"},
  "request_rate": 15.5,
  "user_agent": "curl/7.68.0",
  "endpoint": "/api/login",
  "method": "POST"
}
```

#### Get Attack Fingerprints
```http
GET /api/advanced/fingerprints
```

#### Get Risk Scores
```http
GET /api/advanced/risk-scores
```

#### Train Behavioral Models
```http
POST /api/advanced/behavioral/train
```

#### Get Threat Correlations
```http
GET /api/advanced/correlations
```

#### Get System Status
```http
GET /api/advanced/status
```

## 🔧 Configuration

### Environment Variables

```bash
# File monitoring paths (comma-separated)
MONITOR_PROJECT_PATHS=/path/to/project1,/path/to/project2

# Detection thresholds
RATE_THRESHOLD=30
SIZE_Z_THRESHOLD=3.5

# Model retraining interval (seconds)
RETRAIN_INTERVAL=600
```

### Risk Scoring Weights

```python
risk_weights = {
    "SQL Injection": 40,
    "XSS": 30,
    "DDoS": 20,
    "Command Injection": 45,
    "Path Traversal": 25,
    "File Tampering": 80,
    "Behavioral Anomaly": 25,
    "Fingerprint Match": 35,
    "Multi-Vector Attack": 60
}
```

## 📊 Enhanced Threat Types

The system now detects these additional threat types:

- **File Tampering** - Critical severity, triggers AutoHeal
- **Behavioral Anomaly** - Medium severity, ML-detected patterns
- **Fingerprint Match** - Enhanced severity based on attack history
- **Multi-Vector Attack** - High severity, coordinated attacks

## 🔄 Integration with Existing System

### Backward Compatibility
- ✅ All existing `/api/monitor` endpoints work unchanged
- ✅ Existing threat logging format maintained
- ✅ Reports dashboard displays new threat types automatically
- ✅ AutoHeal workflow enhanced but compatible

### Enhanced Pipeline
```
Incoming Request
    ↓
Fast Pattern Detection (existing)
    ↓
Request Rate Monitoring (existing)
    ↓
Behavioral Anomaly Detection (NEW)
    ↓
Threat Correlation Engine (NEW)
    ↓
Risk Score Calculation (ENHANCED)
    ↓
Threat Logging (existing format + new fields)
    ↓
AutoHeal Trigger (enhanced logic)
    ↓
Reports Dashboard (automatic)
```

## 🚨 AutoHeal Integration

### Enhanced Triggers
- **File Tampering** - Immediate AutoHeal for critical files
- **Cumulative Risk** - AutoHeal when IP risk score > 100
- **Multi-vector Attacks** - AutoHeal for coordinated attacks
- **Repeat Attackers** - Enhanced AutoHeal for fingerprint matches

### Risk Score Thresholds
- **0-39**: Low risk - Monitor only
- **40-59**: Medium risk - Enhanced monitoring
- **60-79**: High risk - Consider blocking
- **80-99**: Critical risk - Block and prepare for AutoHeal
- **100+**: Emergency - Trigger AutoHeal automatically

## 📈 Performance Optimizations

### Async Processing
- Non-blocking threat detection
- Background model training
- Async file system monitoring

### Caching
- Known malicious IPs cached
- Attack fingerprint database in memory
- Risk scores tracked in memory

### Batch Operations
- Batch MongoDB writes when possible
- Efficient threat correlation
- Optimized ML model inference

## 🔍 Monitoring and Debugging

### System Status
Check all advanced detection components:
```bash
curl http://localhost:5000/api/advanced/status
```

### Logs
Advanced detection logs include:
- File tampering events
- Behavioral anomaly detections
- Fingerprint matches
- Risk score calculations
- Correlation events

### WebSocket Events
New real-time events:
- `enhanced_threat_detected` - Advanced detection results
- `behavioral_models_trained` - Model training completion
- `file_tampering_detected` - File system events

## 🛠️ Installation

### Dependencies
Add to requirements.txt:
```bash
watchdog==2.1.9
scikit-learn==1.3.0
numpy>=1.21.0
psutil==5.9.5
cryptography==41.0.4
```

### Setup
1. Install dependencies: `pip install -r requirements_advanced.txt`
2. Set environment variables for project paths
3. Restart the monitor service
4. Start file monitoring via API endpoint

## 🔒 Security Considerations

### File System Access
- Monitor only authorized project directories
- Skip sensitive files (.env, .key, etc.)
- Handle file permission errors gracefully

### Privacy Protection
- IP addresses truncated in fingerprints
- Payload patterns normalized
- No sensitive data stored in logs

### Performance Impact
- Minimal overhead for existing requests
- File monitoring uses efficient OS APIs
- ML models optimized for fast inference

## 📝 Troubleshooting

### Common Issues

**File monitoring not working**
- Check project paths are correct and accessible
- Verify file permissions
- Check watchdog installation

**High false positive rate**
- Adjust model contamination rate
- Update training data
- Review risk scoring weights

**Performance issues**
- Monitor memory usage
- Adjust correlation window size
- Optimize ML model complexity

### Debug Mode
Enable debug logging:
```bash
export LOG_LEVEL=DEBUG
python run.py
```

## 🎯 Best Practices

1. **Start with default settings** - Adjust thresholds based on your traffic patterns
2. **Monitor system performance** - Watch memory and CPU usage
3. **Review threat correlations** - Identify attack patterns specific to your environment
4. **Update models regularly** - Retrain behavioral models with new data
5. **Test file monitoring** - Verify file tampering detection works with your project structure

## 📚 API Documentation

Detailed API documentation is available at:
- `/docs` - Interactive API documentation
- `/api/advanced/status` - Component status and health
- `/api/advanced/detect/enhanced` - Full-featured detection endpoint

## 🔄 Migration Guide

### From Basic Monitor
No changes required - the enhanced system is fully backward compatible.

### Enable Advanced Features
1. Install additional dependencies
2. Configure project paths
3. Start file monitoring
4. Train behavioral models
5. Monitor enhanced dashboard

### Custom Configuration
Modify risk weights, thresholds, and detection parameters in the advanced detection module.
