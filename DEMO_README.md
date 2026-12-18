# ADAR Demo Setup - Modular Architecture

## 🎯 Overview

The ADAR demo has been refactored into separate modules for better clarity, modularity, and demonstration flow.

## 📁 File Structure

```
ADAR/
├── adar_demo_attacks.py      # Attack simulation module
├── adar_auto_recovery.py     # Automated recovery module  
├── demo_setup.py             # Main controller (legacy)
├── test_api_keys.py          # API authentication test
└── DEMO_README.md           # This documentation
```

## 🚀 Quick Start

### Step 1: Run Attack Simulations
```bash
python adar_demo_attacks.py
```
**What it does:**
- Simulates normal traffic
- Launches DDoS attacks
- Tests SQL injection attempts
- Performs XSS attacks
- Detects anomalies

**Expected Output:**
- All requests should return status 200
- Threat logs should appear in dashboard
- Check http://localhost:5173 for results

### Step 2: Run Automated Recovery
```bash
python adar_auto_recovery.py
```
**What it does:**
- Sends critical threats to trigger auto-recovery
- Attempts manual recovery trigger
- Checks recovery status
- Analyzes threat logs

**Expected Output:**
- Recovery processes should initiate
- System should stabilize
- Recovery events should be logged

## 🛠️ Module Details

### Attack Simulation Module (`adar_demo_attacks.py`)

**Purpose:** Generate various attack patterns and normal traffic

**Endpoints Used:**
- `POST /api/logs/upload` - All attack simulations

**Features:**
- CLI support for specific attacks: `python adar_demo_attacks.py --type=sql`
- Multiple attack types: normal, ddos, sql, xss, anomaly
- Detailed logging and progress tracking

**CLI Options:**
```bash
python adar_demo_attacks.py --type=normal    # Normal traffic only
python adar_demo_attacks.py --type=ddos      # DDoS attack only  
python adar_demo_attacks.py --type=sql       # SQL injection only
python adar_demo_attacks.py --type=xss       # XSS attack only
python adar_demo_attacks.py --type=anomaly   # Anomaly detection only
```

### Automated Recovery Module (`adar_auto_recovery.py`)

**Purpose:** Trigger and demonstrate automated recovery processes

**Endpoints Used:**
- `POST /api/monitor` - Critical threats for auto-recovery
- `POST /api/recovery/trigger` - Manual recovery trigger
- `GET /api/recovery/status` - Recovery status check
- `GET /api/logs/threats` - Threat log analysis

**Features:**
- Multi-wave critical threat delivery
- Manual recovery testing
- Comprehensive status reporting
- CLI support: `python adar_auto_recovery.py --manual`

**CLI Options:**
```bash
python adar_auto_recovery.py              # Full recovery demo
python adar_auto_recovery.py --manual     # Manual recovery only
```

## 🔧 API Configuration

**Base URL:** `http://localhost:5000/api`
**API Key:** `adar-test-key-123`
**Demo Site:** `http://localhost:5173/`

## 📊 Expected Demo Flow

1. **Start Services**
   ```bash
   # Backend
   cd Backend && npm start
   
   # Frontend  
   cd frontend && npm run dev
   ```

2. **Run Attack Simulation**
   ```bash
   python adar_demo_attacks.py
   ```

3. **Verify Threats in Dashboard**
   - Navigate to http://localhost:5173
   - Check Threat Logs tab
   - Verify attack detection

4. **Run Automated Recovery**
   ```bash
   python adar_auto_recovery.py
   ```

5. **Monitor Recovery Process**
   - Check System Activity tab
   - Verify recovery events
   - Confirm system stabilization

## 🐛 Troubleshooting

### Issue: "Authentication required" (401 Error)
**Solution:** Check if backend is running and API key is correct
```bash
python test_api_keys.py  # Test endpoint authentication
```

### Issue: "Insufficient anomaly signals" 
**Solution:** Run attack simulation first to generate threats
```bash
python adar_demo_attacks.py
python adar_auto_recovery.py
```

### Issue: Recovery not triggering
**Solution:** Ensure sufficient critical threats are delivered
- The recovery module now sends multiple waves
- Wait for threat processing before triggering recovery

## 🎯 Benefits of Modular Architecture

✅ **Clean Separation of Concerns**
- Attacks and recovery are independent
- Easier to debug and maintain
- Clear demo storytelling

✅ **Better Demo Control**
- Run specific components as needed
- Pause between steps for explanation
- Professional presentation flow

✅ **Enhanced Modularity**
- Each module can be used independently
- Easy to extend with new features
- Better code organization

✅ **Improved Debugging**
- Isolate issues to specific modules
- Test components separately
- Clear error reporting

## 🔄 Legacy Support

The original `demo_setup.py` is preserved for backward compatibility but will be deprecated in favor of the new modular approach.

## 📈 Next Steps

1. **Enhanced CLI Arguments**
   - Add more granular control options
   - Support for configuration files
   - Batch execution modes

2. **Real-time Monitoring**
   - WebSocket integration for live updates
   - Progress indicators
   - Interactive dashboard

3. **Advanced Scenarios**
   - Multi-site attack simulations
   - Complex recovery workflows
   - Performance testing modes

---

**Status:** ✅ **Modular Demo Architecture Complete**

The ADAR demo now provides clear separation between attack simulation and automated recovery, improving both development workflow and demonstration quality.
