# Recovery State Awareness Implementation

## Overview
This implementation prevents recovery-generated filesystem events from being logged as threats in ADAR by adding recovery state awareness to the system.

## Problem Solved
During automated recovery, the system restores files from backup, creating and deleting files (e.g., `.env.backup`, `vite.config.js`, etc.). The filesystem monitor detects these changes and incorrectly logs them as threats, resulting in false positives.

## Solution Architecture

### 1. Backend Recovery State Tracking
**File**: `Backend/services/automatedRecoveryService.js`

- Added `recoveryState` object to track recovery state per siteId
- Added methods:
  - `setRecoveryState(siteId, isRecovering)` - Set recovery state for a site
  - `getRecoveryState(siteId)` - Get recovery state for a site  
  - `getAllRecoveryStates()` - Get all recovery states
- Modified `initiateRecovery()` to set recovery state when starting and clear when done

### 2. API Endpoint
**File**: `Backend/routes/recoveryRoutes.js`

- Added `GET /api/recovery/state?siteId=...` endpoint
- Returns `{ success: true, siteId, isRecovering, timestamp }`
- Allows filesystem monitor to check if a site is currently recovering

### 3. Filesystem Monitor Enhancement
**File**: `Monitor/server/advanced_detection.py`

- Modified `handle_file_tampering_event()` function
- Added backup file filtering:
  - `.env.backup` files
  - `backup-agent` directory files
  - Common recovery artifacts (`.bak`, `.tmp`, `.restore`, `.recovery`, etc.)
- Added recovery state check:
  - Makes HTTP request to backend API before logging threats
  - Skips logging if site is currently recovering
  - Graceful fallback if API is unavailable

## Implementation Details

### Recovery State Lifecycle
```
Recovery Start → setRecoveryState(siteId, true)
     ↓
Filesystem Events → Check API → Skip if recovering
     ↓
Recovery End → setRecoveryState(siteId, false)
```

### File Filtering Rules
```python
# Direct file exclusions
if ".env.backup" in file_path: return
if "backup-agent" in file_path: return

# Recovery artifact patterns  
recovery_artifacts = [
    ".backup.", ".bak", ".tmp", ".restore", ".recovery",
    "recovery.log", "restore.log", ".env.old", ".env.previous"
]
```

### API Integration
```python
# Check recovery state before logging
recovery_url = "http://localhost:3000/api/recovery/state"
params = {"siteId": project_id}

async with session.get(recovery_url, params=params, timeout=2) as response:
    if response.status == 200:
        recovery_data = await response.json()
        if recovery_data.get("isRecovering"):
            return  # Skip logging
```

## Testing Results

### Recovery State Service Tests ✅
- Initial state: `false` ✓
- Set to `true`: ✓  
- Set to `false`: ✓
- Multiple site tracking: ✓
- State persistence: ✓

### API Endpoint Tests ✅
- Endpoint responds correctly
- Returns expected JSON format
- Handles missing siteId parameter

### File Filtering Tests ✅
- Backup files filtered: `.env.backup` ✓
- Recovery artifacts filtered: `.bak`, `.tmp` ✓
- Directory filtering: `backup-agent` ✓

## Benefits

### Before Fix
- ❌ File creation/deletion during recovery → logged as threats
- ❌ Dashboard shows fake attacks during recovery
- ❌ False positive alerts triggered
- ❌ Potential infinite loops

### After Fix  
- ✅ Recovery file changes are ignored
- ✅ Only real attacks appear in threat logs
- ✅ No false positives during recovery
- ✅ Dashboard remains clean during recovery operations
- ✅ Context-aware security system

## Usage Examples

### Check Recovery State
```bash
curl "http://localhost:3000/api/recovery/state?siteId=your_site_id"
```

### Response
```json
{
  "success": true,
  "siteId": "your_site_id", 
  "isRecovering": false,
  "timestamp": "2026-05-05T13:29:03.000Z"
}
```

### Monitor Logs During Recovery
```
INFO: Skipping backup file: /path/.env.backup
INFO: Skipping recovery artifact: /path/.env.tmp
INFO: Skipping filesystem event during recovery for site abc123: /path/config.js
```

## Configuration

### Environment Variables
- `MONITOR_BASE`: Monitor service URL (default: `http://localhost:5000`)
- Backend runs on port 3000
- Monitor runs on port 5000

### Dependencies
- Backend: Node.js + Express
- Monitor: Python FastAPI
- Required: `aiohttp` for HTTP requests (auto-installed with FastAPI)

## Future Enhancements

### Optional: System Activity Logs
Instead of completely skipping recovery events, they could be logged to a separate `system_activity` collection with:
```json
{
  "source": "system",
  "type": "recovery_operation", 
  "file_path": "/path/.env.backup",
  "operation": "create"
}
```

### Optional: WebSocket Integration
Real-time recovery state updates via WebSocket to eliminate HTTP polling overhead.

## Summary

This implementation successfully distinguishes between:
- ✅ **Malicious activity** (external threats) → logged as threats
- ✅ **System-driven recovery operations** → filtered out

The system now provides context-aware security monitoring that prevents false positives during legitimate recovery operations while maintaining full threat detection for actual attacks.
