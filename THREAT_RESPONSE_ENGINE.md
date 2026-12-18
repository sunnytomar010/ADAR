# ADAR Threat Response Engine Implementation

## Overview

The ADAR Threat Response Engine is a comprehensive automated security response system that extends the existing ADAR platform with intelligent threat response capabilities. It provides severity-based automated actions, file tampering detection, automated recovery workflows, and seamless integration with the existing monitoring and detection systems.

## Architecture

### System Components

```
Client Event → Backend /api/track → Event stored in database → Monitor analyzes event → 
Threat detected with severity score → Threat Response Engine decides action → 
Action executed → UI updated automatically
```

### New Modules Added

1. **ThreatResponseEngine** (`services/threatResponseEngine.js`)
   - Core threat processing and response logic
   - Severity-based action determination
   - IP blocking and rate limiting
   - File tampering detection with owner verification

2. **AutomatedRecoveryService** (`services/automatedRecoveryService.js`)
   - Automated recovery workflows
   - Backup restoration
   - Credential rotation
   - Recovery verification

3. **MonitorIntegrationService** (`services/monitorIntegrationService.js`)
   - Bridge between Python Monitor service and Threat Response Engine
   - Event transformation and communication
   - Health monitoring and heartbeat

4. **ThreatResponseMiddleware** (`middlewares/threatResponseMiddleware.js`)
   - Request analysis and threat detection
   - Real-time response enforcement
   - Integration with Express middleware pipeline

5. **ThreatResponseRoutes** (`routes/threatResponseRoutes.js`)
   - REST API endpoints for threat response management
   - Manual controls and monitoring
   - Status and statistics endpoints

## Automated Response Actions

### Severity-Based Response Matrix

| Severity | Actions | Description |
|----------|---------|-------------|
| **Low** | Log only | Threat recorded for analysis |
| **Medium** | Log + Rate Limit | Source IP rate limited, security event recorded |
| **High** | Log + IP Block + Notify | IP temporarily blocked, dashboard notification |
| **Critical** | Log + IP Block + Backup + Recovery | Full response including backup and recovery |

### Response Actions Detail

#### Rate Limiting
- Configurable thresholds per severity level
- Time-based windows with automatic reset
- Prevents brute force and DDoS attacks

#### IP Blocking
- Temporary blocking based on threat severity
- Automatic unblocking after timeout
- Manual override capabilities

#### Backup Triggering
- Emergency backup creation on critical threats
- Preventative backup on threshold breaches
- Integration with existing backup service

#### Dashboard Notifications
- Real-time Socket.IO updates
- Threat response status tracking
- Recovery progress notifications

## File Tampering Workflow

### Detection Process

1. **File Change Detection**
   - Monitor file system changes
   - Calculate file hashes
   - Compare against baseline

2. **Owner Verification**
   - Recent dashboard actions analysis
   - Maintenance mode status check
   - API key verification
   - Client script token validation

3. **Decision Logic**
   ```
   If verified owner action:
   - Update baseline hash
   - Do not raise threat
   
   If unverified change:
   - Classify as tampering
   - Trigger response engine
   ```

### Owner Verification Criteria

- **Dashboard Actions**: Recent legitimate admin actions
- **Maintenance Mode**: Site under maintenance
- **API Key**: Valid authentication credentials
- **Client Token**: Signed and recent client script token

At least 2 of 4 verification checks must pass for legitimate action confirmation.

## Automated Recovery Workflow

### Recovery Triggers

- Critical threat detection
- High volume of threats in time window
- Database-related threats
- Manual trigger

### Recovery Steps

1. **Confirm Anomaly Signals**
   - Analyze recent threat patterns
   - Verify recovery necessity
   - Prevent false positives

2. **Lock Site State**
   - Enable maintenance mode
   - Preserve current state
   - Prevent further changes

3. **Verify Clean Backup**
   - Locate latest clean backup
   - Verify backup integrity
   - Ensure backup is not compromised

4. **Trigger Backup Restore**
   - Restore from verified backup
   - Monitor restore progress
   - Validate restore completion

5. **Rotate Credentials**
   - Generate new secrets
   - Update environment files
   - Backup old credentials

6. **Restart Services**
   - Restart affected services
   - Verify service health
   - Restore normal operations

7. **Verify Recovery**
   - Test database connectivity
   - Check threat levels
   - Verify site accessibility

8. **Record Recovery Event**
   - Log recovery details
   - Update threat logs
   - Store recovery metrics

9. **Notify User**
   - Send dashboard notification
   - Update recovery status
   - Provide recovery summary

### Safety Mechanisms

- **Recovery Lock**: Prevents concurrent recoveries
- **Minimum Interval**: 30 minutes between recoveries
- **Loop Prevention**: Blocks repeated restore cycles
- **Maintenance Mode**: Prevents recovery during maintenance

## Database Schema Updates

### Enhanced ThreatLog Model

```javascript
{
  siteId: ObjectId,
  type: String,
  ip: String,
  payload: String,
  severity: String, // 'Low', 'Medium', 'High', 'Critical'
  actionTaken: String, // 'none', 'logged', 'rate_limited', 'blocked', 'backup_triggered', 'recovery_initiated', 'credentials_rotated'
  responseStatus: String, // 'pending', 'success', 'failed', 'partial'
  recoveryTriggered: Boolean,
  blockedUntil: Date,
  responseDetails: Mixed,
  createdAt: Date
}
```

## API Endpoints

### Threat Response Management

- `GET /api/threat-response/status` - Get system status
- `POST /api/threat-response/trigger-threat` - Manual threat trigger (testing)
- `GET /api/threat-response/threats` - Get threat logs with response data
- `GET /api/threat-response/statistics` - Get threat statistics
- `GET /api/threat-response/blocked-ips` - Get blocked IPs
- `POST /api/threat-response/block-ip` - Manual IP block
- `DELETE /api/threat-response/block-ip/:ip` - Manual IP unblock

### Recovery Management

- `POST /api/threat-response/recovery` - Manual recovery trigger
- `GET /api/threat-response/recovery-history` - Get recovery history

### Monitor Integration

- `GET /api/threat-response/monitor/status` - Monitor service status
- `POST /api/threat-response/monitor/subscribe` - Subscribe to monitor events
- `GET /api/threat-response/monitor/analytics` - Get threat analytics
- `POST /api/threat-response/monitor/retrain` - Request model retraining
- `POST /api/threat-response/monitor-webhook` - Monitor webhook endpoint

### Configuration

- `GET /api/threat-response/config` - Get configuration
- `PUT /api/threat-response/config` - Update configuration

## Integration Points

### Existing System Integration

1. **Backend Server Integration**
   - Middleware injection into Express pipeline
   - Socket.IO event handling
   - Existing route preservation

2. **Monitor Service Integration**
   - Event subscription and processing
   - Threat data transformation
   - Bidirectional communication

3. **Database Integration**
   - Enhanced ThreatLog schema
   - Existing model preservation
   - Migration compatibility

4. **Backup Service Integration**
   - Emergency backup triggering
   - Restore workflow integration
   - Existing backup preservation

### UI Integration

The existing dashboard remains unchanged but displays enhanced data:

- **Threat Logs Page**: Shows new fields (actionTaken, responseStatus, recoveryTriggered)
- **Real-time Updates**: Socket.IO events for threat responses
- **Recovery Notifications**: Automated recovery status updates
- **IP Blocking Status**: Visual indicators for blocked IPs

## Configuration

### Response Thresholds

```javascript
thresholds: {
  rateLimit: {
    medium: { requests: 20, window: 60000 },    // 20 requests/minute
    high: { requests: 50, window: 60000 },      // 50 requests/minute
    critical: { requests: 100, window: 60000 }   // 100 requests/minute
  },
  blockDuration: {
    medium: 300000,    // 5 minutes
    high: 1800000,      // 30 minutes
    critical: 7200000   // 2 hours
  }
}
```

### Environment Variables

```env
MONITOR_URL=http://localhost:8000
BACKEND_URL=http://localhost:5000
```

## Security Considerations

### Attack Prevention

- **Rate Limiting**: Prevents brute force attacks
- **IP Blocking**: Stops persistent attackers
- **Input Validation**: Detects injection attempts
- **File Monitoring**: Prevents unauthorized modifications

### Data Protection

- **Credential Rotation**: Automatic secret regeneration
- **Backup Encryption**: Secure backup storage
- **Audit Logging**: Complete action tracking
- **Access Control**: Role-based permissions

### Recovery Safety

- **Verification Steps**: Multi-stage recovery validation
- **Rollback Capability**: Recovery failure handling
- **Maintenance Windows**: Controlled recovery timing
- **Loop Prevention**: Avoids recovery cycles

## Monitoring and Logging

### Event Types

- `threatResponse` - Threat response executed
- `dashboardNotification` - Dashboard notification sent
- `recoveryCompleted` - Recovery workflow completed
- `recoveryFailed` - Recovery workflow failed
- `ipBlocked` - IP address blocked
- `emergencyBackup` - Emergency backup triggered

### Log Levels

- **Info**: Normal operations
- **Warn**: Security events, recovery actions
- **Error**: System failures, recovery failures
- **Debug**: Detailed troubleshooting information

## Testing

### Manual Testing

1. **Threat Simulation**
   ```bash
   curl -X POST http://localhost:5000/api/threat-response/trigger-threat \
     -H "Content-Type: application/json" \
     -d '{"siteId":"SITE_ID","type":"sql_injection","severity":"High","ip":"192.168.1.100"}'
   ```

2. **Manual Recovery**
   ```bash
   curl -X POST http://localhost:5000/api/threat-response/recovery \
     -H "Content-Type: application/json" \
     -d '{"siteId":"SITE_ID","reason":"manual_test"}'
   ```

3. **IP Blocking Test**
   ```bash
   curl -X POST http://localhost:5000/api/threat-response/block-ip \
     -H "Content-Type: application/json" \
     -d '{"ip":"192.168.1.100","severity":"High"}'
   ```

### Automated Testing

- Attack simulation scripts
- Load testing for rate limiting
- Recovery workflow testing
- Monitor integration testing

## Deployment

### Production Considerations

1. **Environment Configuration**
   - Set appropriate thresholds
   - Configure monitor URLs
   - Set up proper logging

2. **Service Dependencies**
   - Ensure Monitor service is running
   - Verify backup service availability
   - Test database connectivity

3. **Security Hardening**
   - Configure proper CORS origins
   - Set up SSL/TLS certificates
   - Implement proper authentication

4. **Monitoring Setup**
   - Configure health checks
   - Set up alerting
   - Monitor system resources

## Troubleshooting

### Common Issues

1. **Monitor Connection Failed**
   - Check Monitor service status
   - Verify network connectivity
   - Validate configuration

2. **Recovery Not Triggering**
   - Check severity thresholds
   - Verify backup availability
   - Review recovery locks

3. **IP Blocking Not Working**
   - Verify middleware installation
   - Check threshold configuration
   - Review blocked IP list

### Debug Commands

```bash
# Check system status
curl http://localhost:5000/api/threat-response/status

# Get recent threats
curl "http://localhost:5000/api/threat-response/threats?limit=10"

# Monitor service health
curl http://localhost:5000/api/threat-response/monitor/status
```

## Future Enhancements

### Planned Features

1. **Machine Learning Integration**
   - Adaptive threshold adjustment
   - Pattern recognition
   - Predictive threat analysis

2. **Advanced Recovery**
   - Selective file restoration
   - Point-in-time recovery
   - Multi-site coordination

3. **Enhanced Monitoring**
   - Performance metrics
   - Resource utilization
   - Custom dashboards

4. **Integration Expansion**
   - SIEM system integration
   - Cloud provider APIs
   - Third-party security tools

## Conclusion

The ADAR Threat Response Engine provides a comprehensive automated security response system that significantly enhances the existing ADAR platform without disrupting current functionality. It offers intelligent threat detection, automated response actions, and robust recovery mechanisms while maintaining the flexibility and extensibility of the original system architecture.

The implementation follows security best practices, includes comprehensive safety mechanisms, and provides extensive monitoring and logging capabilities. The modular design ensures easy maintenance and future enhancements while preserving the existing investment in the ADAR platform.
