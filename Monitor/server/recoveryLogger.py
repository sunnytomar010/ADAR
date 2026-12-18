"""
Recovery Logger for ADAR Monitor
Comprehensive logging for automated recovery (auto-heal) events
"""

import logging
import json
from datetime import datetime, timezone
from typing import Dict, Any, Optional
from enum import Enum

class RecoveryEventType(Enum):
    """Recovery event types"""
    THREAT_DETECTED = "threat_detected"
    AUTO_HEAL_TRIGGERED = "auto_heal_triggered"
    BACKUP_QUERIED = "backup_queried"
    RESTORE_STARTED = "restore_started"
    RESTORE_COMPLETED = "restore_completed"
    RESTORE_FAILED = "restore_failed"
    INTEGRITY_VERIFIED = "integrity_verified"
    INTEGRITY_FAILED = "integrity_failed"
    RECOVERY_COMPLETED = "recovery_completed"
    RECOVERY_FAILED = "recovery_failed"
    SYSTEM_HEALTH_CHECK = "system_health_check"

class RecoveryLogger:
    """Enhanced logging service for automated recovery events"""
    
    def __init__(self):
        self.logger = logging.getLogger('recovery_logger')
        self.setup_logger()
        
    def setup_logger(self):
        """Setup recovery logger with specific formatting"""
        handler = logging.StreamHandler()
        formatter = logging.Formatter(
            '[%(asctime)s] [RECOVERY] %(levelname)s: %(message)s',
            datefmt='%Y-%m-%d %H:%M:%S'
        )
        handler.setFormatter(formatter)
        self.logger.addHandler(handler)
        self.logger.setLevel(logging.INFO)
    
    def log_threat_detected(self, threat_details: Dict[str, Any], site_id: Optional[str] = None):
        """Log threat detection event"""
        event_data = {
            "event_type": RecoveryEventType.THREAT_DETECTED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "threat_type": threat_details.get("threat_type", "Unknown"),
            "severity": threat_details.get("severity", "Unknown"),
            "ip_address": threat_details.get("ip", "Unknown"),
            "user_agent": threat_details.get("user_agent", "Unknown"),
            "endpoint": threat_details.get("endpoint", "Unknown"),
            "method": threat_details.get("method", "Unknown"),
            "site_id": site_id,
            "payload_preview": threat_details.get("payload", "")[:100] + "..." if threat_details.get("payload") else None
        }
        
        self.logger.info(f"Threat detected: {threat_details.get('threat_type')} ({threat_details.get('severity')}) - Site: {site_id}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_auto_heal_triggered(self, site_id: str, threat_details: Dict[str, Any], backup_info: Dict[str, Any]):
        """Log auto-heal trigger event"""
        event_data = {
            "event_type": RecoveryEventType.AUTO_HEAL_TRIGGERED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "threat_type": threat_details.get("threat_type", "Unknown"),
            "severity": threat_details.get("severity", "Unknown"),
            "backup_id": backup_info.get("backup_id", "Unknown"),
            "backup_created_date": backup_info.get("created_date", "Unknown"),
            "backup_size": backup_info.get("size", "Unknown"),
            "backup_integrity": backup_info.get("integrity", "Unknown"),
            "trigger_reason": f"Automated recovery due to {threat_details.get('threat_type', 'security incident')}"
        }
        
        self.logger.warning(f"Auto-heal triggered for site {site_id} - Restoring from backup: {backup_info.get('backup_id')}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_backup_queried(self, site_id: str, backup_info: Dict[str, Any]):
        """Log backup query event"""
        event_data = {
            "event_type": RecoveryEventType.BACKUP_QUERIED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "backup_id": backup_info.get("backup_id", "Unknown"),
            "backup_created_date": backup_info.get("created_date", "Unknown"),
            "backup_size": backup_info.get("size", "Unknown"),
            "backup_integrity": backup_info.get("integrity", "Unknown"),
            "query_success": backup_info.get("success", False)
        }
        
        if backup_info.get("success"):
            self.logger.info(f"Latest safe backup found for site {site_id}: {backup_info.get('backup_id')}")
        else:
            self.logger.error(f"No safe backup found for site {site_id}: {backup_info.get('message', 'Unknown error')}")
        
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_restore_started(self, site_id: str, backup_id: str, restore_path: str):
        """Log restore start event"""
        event_data = {
            "event_type": RecoveryEventType.RESTORE_STARTED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "backup_id": backup_id,
            "restore_path": restore_path,
            "restore_status": "in_progress"
        }
        
        self.logger.info(f"Restore started for site {site_id} - Backup: {backup_id} -> Path: {restore_path}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_restore_completed(self, site_id: str, restore_id: str, backup_id: str, restore_details: Dict[str, Any]):
        """Log successful restore completion"""
        event_data = {
            "event_type": RecoveryEventType.RESTORE_COMPLETED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "restore_id": restore_id,
            "backup_id": backup_id,
            "restore_duration": restore_details.get("duration", "Unknown"),
            "files_restored": restore_details.get("files_restored", "Unknown"),
            "restore_size": restore_details.get("size", "Unknown"),
            "restore_status": "completed"
        }
        
        self.logger.info(f"Restore completed for site {site_id} - Restore ID: {restore_id} - Files: {restore_details.get('files_restored', 'Unknown')}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_restore_failed(self, site_id: str, backup_id: str, error_details: Dict[str, Any]):
        """Log failed restore event"""
        event_data = {
            "event_type": RecoveryEventType.RESTORE_FAILED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "backup_id": backup_id,
            "error_type": error_details.get("error", "Unknown"),
            "error_message": error_details.get("message", "Unknown error"),
            "response_status": error_details.get("status", "Unknown"),
            "response_text": error_details.get("response_text", "Unknown"),
            "restore_status": "failed"
        }
        
        self.logger.error(f"Restore failed for site {site_id} - Error: {error_details.get('error', 'Unknown')}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_integrity_verified(self, site_id: str, restore_id: str, integrity_details: Dict[str, Any]):
        """Log backup integrity verification"""
        event_data = {
            "event_type": RecoveryEventType.INTEGRITY_VERIFIED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "restore_id": restore_id,
            "integrity_status": "verified",
            "checksum_verified": integrity_details.get("checksum_verified", False),
            "file_count_verified": integrity_details.get("file_count_verified", False),
            "integrity_score": integrity_details.get("integrity_score", "Unknown")
        }
        
        self.logger.info(f"Backup integrity verified for site {site_id} - Score: {integrity_details.get('integrity_score', 'Unknown')}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_integrity_failed(self, site_id: str, restore_id: str, integrity_details: Dict[str, Any]):
        """Log failed integrity verification"""
        event_data = {
            "event_type": RecoveryEventType.INTEGRITY_FAILED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "restore_id": restore_id,
            "integrity_status": "failed",
            "checksum_verified": integrity_details.get("checksum_verified", False),
            "file_count_verified": integrity_details.get("file_count_verified", False),
            "integrity_score": integrity_details.get("integrity_score", 0),
            "failure_reason": integrity_details.get("failure_reason", "Unknown")
        }
        
        self.logger.error(f"Backup integrity failed for site {site_id} - Reason: {integrity_details.get('failure_reason', 'Unknown')}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_recovery_completed(self, site_id: str, restore_id: str, recovery_summary: Dict[str, Any]):
        """Log complete recovery process"""
        event_data = {
            "event_type": RecoveryEventType.RECOVERY_COMPLETED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "restore_id": restore_id,
            "total_duration": recovery_summary.get("total_duration", "Unknown"),
            "threat_type": recovery_summary.get("threat_type", "Unknown"),
            "severity": recovery_summary.get("severity", "Unknown"),
            "backup_id": recovery_summary.get("backup_id", "Unknown"),
            "files_restored": recovery_summary.get("files_restored", "Unknown"),
            "integrity_verified": recovery_summary.get("integrity_verified", False),
            "recovery_status": "completed"
        }
        
        self.logger.info(f"Recovery completed for site {site_id} - Duration: {recovery_summary.get('total_duration', 'Unknown')}s")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_recovery_failed(self, site_id: str, threat_details: Dict[str, Any], failure_details: Dict[str, Any]):
        """Log failed recovery process"""
        event_data = {
            "event_type": RecoveryEventType.RECOVERY_FAILED.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "site_id": site_id,
            "threat_type": threat_details.get("threat_type", "Unknown"),
            "severity": threat_details.get("severity", "Unknown"),
            "failure_type": failure_details.get("error", "Unknown"),
            "failure_message": failure_details.get("message", "Unknown error"),
            "recovery_status": "failed",
            "auto_heal_attempted": failure_details.get("auto_heal_attempted", False)
        }
        
        self.logger.error(f"Recovery failed for site {site_id} - Error: {failure_details.get('error', 'Unknown')}")
        self._write_structured_log(event_data)
        
        return event_data
    
    def log_system_health_check(self, component: str, health_status: Dict[str, Any]):
        """Log system health check"""
        event_data = {
            "event_type": RecoveryEventType.SYSTEM_HEALTH_CHECK.value,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "component": component,
            "health_status": health_status.get("status", "Unknown"),
            "response_time": health_status.get("response_time", "Unknown"),
            "uptime": health_status.get("uptime", "Unknown"),
            "memory_usage": health_status.get("memory", "Unknown"),
            "health_details": health_status.get("details", {})
        }
        
        if health_status.get("success"):
            self.logger.info(f"Health check passed for {component} - Status: {health_status.get('status', 'Unknown')}")
        else:
            self.logger.warning(f"Health check failed for {component} - Error: {health_status.get('message', 'Unknown')}")
        
        self._write_structured_log(event_data)
        
        return event_data
    
    def _write_structured_log(self, event_data: Dict[str, Any]):
        """Write structured log entry"""
        try:
            # In production, this would write to a database or log file
            # For now, we'll just log the structured data
            log_entry = json.dumps(event_data, indent=2, default=str)
            
            # Write to recovery log file (in production)
            # self._write_to_file(log_entry)
            
            # Store in memory for debugging
            if not hasattr(self, '_log_buffer'):
                self._log_buffer = []
            
            self._log_buffer.append(event_data)
            
            # Keep only last 1000 entries in memory
            if len(self._log_buffer) > 1000:
                self._log_buffer = self._log_buffer[-1000:]
                
        except Exception as e:
            self.logger.error(f"Failed to write structured log: {e}")
    
    def get_recent_logs(self, limit: int = 50) -> list:
        """Get recent log entries"""
        if hasattr(self, '_log_buffer'):
            return self._log_buffer[-limit:]
        return []
    
    def get_logs_by_site(self, site_id: str, limit: int = 50) -> list:
        """Get log entries for a specific site"""
        if hasattr(self, '_log_buffer'):
            site_logs = [log for log in self._log_buffer if log.get('site_id') == site_id]
            return site_logs[-limit:]
        return []
    
    def get_logs_by_event_type(self, event_type: str, limit: int = 50) -> list:
        """Get log entries by event type"""
        if hasattr(self, '_log_buffer'):
            type_logs = [log for log in self._log_buffer if log.get('event_type') == event_type]
            return type_logs[-limit:]
        return []

# Global recovery logger instance
recovery_logger = RecoveryLogger()
