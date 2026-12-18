# ADAR Backend - DEMO_MODE Feature

## Overview

The `DEMO_MODE` environment variable allows the ADAR Backend to return **all threats** from the Monitor service without site-based filtering, making it perfect for demos, development, and testing scenarios.

## Problem Solved

During demos and development, the Backend's site-based filtering often caused the frontend ThreatLogs page to show **0 threats** even when the Monitor service contained threat data, because simulated threats didn't match the user's registered sites.

**Before DEMO_MODE:**
```
Retrieved 63 total threats from monitor
Filtered to 0 threats for user's sites  ❌
```

**After DEMO_MODE:**
```
Retrieved 63 total threats from monitor
🎭 DEMO_MODE enabled: returning all threats without filtering
Final result: 63 threats for user  ✅
```

## Configuration

Add to your Backend `.env` file:

```bash
# Demo Mode Configuration
DEMO_MODE=true    # Enable demo mode (return all threats)
# DEMO_MODE=false  # Disable demo mode (normal filtering)
```

## Implementation Details

### When `DEMO_MODE=true`:

1. **All threats returned**: No site-based filtering applied
2. **Enhanced logging**: Backend logs demo mode activation
3. **Same API response**: Frontend compatibility maintained
4. **Performance**: Faster response (no filtering overhead)

### When `DEMO_MODE=false` (Production):

1. **Normal filtering**: Only threats matching user's registered sites
2. **Security**: Multi-tenant isolation maintained
3. **Compliance**: Site-based access control enforced

## Code Implementation

### Environment Variable Check

```javascript
// Check if DEMO_MODE is enabled
if (process.env.DEMO_MODE === "true") {
  console.log("🎭 DEMO_MODE enabled: returning all threats without filtering");
  logger.info("DEMO_MODE enabled: returning all threats without filtering");
  var userThreats = allThreats;
} else {
  // Normal production filtering logic
  var userThreats = allThreats.filter(threat => {
    const threatSite = normalizeUrl(threat.site_url || threat.site || threat.domain || 'unknown');
    // ... filtering logic
  });
}
```

### Logging

The implementation includes comprehensive logging:

```javascript
console.log("🎭 DEMO_MODE enabled: returning all threats without filtering");
logger.info("DEMO_MODE enabled: returning all threats without filtering");
```

## API Response Format

The API response format remains **unchanged** regardless of DEMO_MODE:

```json
{
  "threats": [...],
  "pagination": {
    "page": 1,
    "limit": 50,
    "total": 63,
    "totalPages": 2
  }
}
```

## Usage Scenarios

### 1. Demo Presentations

```bash
# Enable for demos
DEMO_MODE=true
```
- Shows all detected threats
- Impresses stakeholders with comprehensive threat data
- No need to configure test sites

### 2. Development & Testing

```bash
# Enable during development
DEMO_MODE=true
```
- Test threat detection without site setup
- Verify Monitor service integration
- Debug threat data structure

### 3. Production Deployment

```bash
# Disable for production
DEMO_MODE=false
```
- Enforces multi-tenant security
- Site-based access control
- Compliance with data isolation

## Testing

Use the provided test script:

```bash
cd d:\WorkSpace\ADAR\Backend
node test_demo_mode.js
```

**Expected output with DEMO_MODE=true:**
```
🧪 Testing ADAR Backend Threats Endpoint
==========================================

📡 Fetching threats from /api/logs/threats...
✅ Request successful!
Status: 200
📊 Total threats returned: 63
🎭 DEMO_MODE Test Results:
✅ DEMO_MODE appears to be working - threats are being returned!
```

## Security Considerations

### Production Safety

- **Default Safe**: DEMO_MODE defaults to `false` if not set
- **Explicit Control**: Must be explicitly enabled via environment
- **Audit Trail**: Logged when enabled for security auditing

### Multi-tenant Isolation

- **Production Mode**: Each user sees only their site's threats
- **Demo Mode**: All threats visible (development/demo only)
- **Access Control**: Authentication still required in both modes

## Troubleshooting

### No Threats Showing

1. **Check DEMO_MODE setting**:
   ```bash
   echo $DEMO_MODE  # Should be "true" for demo
   ```

2. **Verify Monitor service**:
   ```bash
   curl http://localhost:8000/api/threats
   ```

3. **Check Backend logs**:
   ```bash
   # Look for demo mode activation message
   "🎭 DEMO_MODE enabled: returning all threats without filtering"
   ```

### Authentication Issues

1. **API Key**: Ensure `X-API-Key` header matches Backend configuration
2. **JWT Token**: Verify JWT is valid and not expired
3. **User Sites**: Check user has registered sites (production mode)

## Benefits

### For Demos
- **Immediate Results**: No setup required
- **Full Data**: Shows comprehensive threat landscape
- **Professional**: Demonstrates system capabilities

### For Development
- **Faster Testing**: No site configuration needed
- **Better Debugging**: See all threat data
- **Simplified Workflow**: Focus on core functionality

### For Production
- **Security**: Site-based isolation maintained
- **Performance**: Efficient filtering
- **Compliance**: Multi-tenant data protection

## Migration Guide

### Enabling Demo Mode

1. Add to Backend `.env`:
   ```bash
   DEMO_MODE=true
   ```

2. Restart Backend service:
   ```bash
   npm restart
   ```

3. Verify in logs:
   ```
   🎭 DEMO_MODE enabled: returning all threats without filtering
   ```

### Disabling Demo Mode

1. Update Backend `.env`:
   ```bash
   DEMO_MODE=false
   ```

2. Restart Backend service

3. Confirm normal filtering resumes

This feature provides the flexibility needed for effective demos and development while maintaining production security and multi-tenant isolation.
