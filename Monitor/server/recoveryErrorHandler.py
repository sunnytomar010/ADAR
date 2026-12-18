"""
Recovery Error Handler for ADAR Monitor
Comprehensive error handling and recovery strategies for failed auto-heal operations
"""

import asyncio
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, Any, Optional, List
from enum import Enum
from .recoveryLogger import recovery_logger, RecoveryEventType
from .autoHealService import AutoHealService

class RecoveryErrorType(Enum):
    """Types of recovery errors"""
    NO_BACKUP_FOUND = "no_backup_found"
    BACKUP_CORRUPTED = "backup_corrupted"
    NETWORK_ERROR = "network_error"
    BACKUP_AGENT_UNHEALTHY = "backup_agent_unhealthy"
    RESTORE_TIMEOUT = "restore_timeout"
    INSUFFICIENT_PERMISSIONS = "insufficient_permissions"
    DISK_SPACE_FULL = "disk_space_full"
    BACKUP_INTEGRITY_FAILED = "backup_integrity_failed"
    UNKNOWN_ERROR = "unknown_error"

class RecoveryRetryStrategy(Enum):
    """Retry strategies for failed recovery"""
    IMMEDIATE_RETRY = "immediate_retry"
    DELAYED_RETRY = "delayed_retry"
    FALLBACK_BACKUP = "fallback_backup"
    MANUAL_INTERVENTION = "manual_intervention"
    ALTERNATIVE_RESTORE = "alternative_restore"

class RecoveryErrorHandler:
    """Handles errors in automated recovery operations with retry strategies"""
    
    def __init__(self):
        self.logger = logging.getLogger('recovery_error_handler')
        self.auto_heal_service = AutoHealService()
        self.retry_attempts = {}  # Track retry attempts per site
        self.max_retry_attempts = 3
        self.retry_delay_seconds = 30
        self.fallback_backup_limit = 3  # Number of fallback backups to try
        
    async def handle_recovery_error(self, site_id: str, error_details: Dict[str, Any], threat_details: Dict[str, Any]) -> Dict[str, Any]:
        """
        Handle recovery error with appropriate retry strategy
        
        Args:
            site_id: ID of the website
            error_details: Details about the error
            threat_details: Original threat details
            
        Returns:
            Dict with error handling result
        """
        error_type = self._classify_error(error_details)
        retry_count = self.retry_attempts.get(site_id, 0)
        
        self.logger.error(f"[RECOVERY_ERROR] Handling {error_type.value} for site {site_id} (attempt {retry_count + 1})")
        
        # Log the error
        recovery_logger.log_recovery_failed(site_id, threat_details, {
            'error': error_type.value,
            'message': error_details.get('message', 'Unknown error'),
            'auto_heal_attempted': True,
            'retry_count': retry_count
        })
        
        # Determine retry strategy
        strategy = self._determine_retry_strategy(error_type, retry_count)
        
        try:
            if strategy == RecoveryRetryStrategy.IMMEDIATE_RETRY:
                return await self._immediate_retry(site_id, threat_details, error_details)
            elif strategy == RecoveryRetryStrategy.DELAYED_RETRY:
                return await self._delayed_retry(site_id, threat_details, error_details)
            elif strategy == RecoveryRetryStrategy.FALLBACK_BACKUP:
                return await self._fallback_backup_restore(site_id, threat_details, error_details)
            elif strategy == RecoveryRetryStrategy.ALTERNATIVE_RESTORE:
                return await self._alternative_restore(site_id, threat_details, error_details)
            else:
                return await self._manual_intervention(site_id, threat_details, error_details)
                
        except Exception as e:
            self.logger.error(f"[RECOVERY_ERROR] Error in retry strategy {strategy.value}: {e}")
            return await self._manual_intervention(site_id, threat_details, {
                'error': 'retry_strategy_failed',
                'message': f'Retry strategy {strategy.value} failed: {str(e)}'
            })
    
    def _classify_error(self, error_details: Dict[str, Any]) -> RecoveryErrorType:
        """Classify the type of recovery error"""
        error_code = error_details.get('error', '').lower()
        message = error_details.get('message', '').lower()
        status_code = error_details.get('status', 0)
        
        if 'no_backup_found' in error_code or 'no safe backup' in message:
            return RecoveryErrorType.NO_BACKUP_FOUND
        elif 'backup_corrupted' in error_code or 'integrity_failed' in message:
            return RecoveryErrorType.BACKUP_CORRUPTED
        elif 'network_error' in error_code or 'connection' in message:
            return RecoveryErrorType.NETWORK_ERROR
        elif 'backup_agent_unhealthy' in error_code:
            return RecoveryErrorType.BACKUP_AGENT_UNHEALTHY
        elif 'timeout' in error_code:
            return RecoveryErrorType.RESTORE_TIMEOUT
        elif 'permission' in message or 'access denied' in message:
            return RecoveryErrorType.INSUFFICIENT_PERMISSIONS
        elif 'disk' in message and 'full' in message:
            return RecoveryErrorType.DISK_SPACE_FULL
        elif 'integrity' in message and 'failed' in message:
            return RecoveryErrorType.BACKUP_INTEGRITY_FAILED
        else:
            return RecoveryErrorType.UNKNOWN_ERROR
    
    def _determine_retry_strategy(self, error_type: RecoveryErrorType, retry_count: int) -> RecoveryRetryStrategy:
        """Determine appropriate retry strategy based on error type and retry count"""
        
        if retry_count >= self.max_retry_attempts:
            return RecoveryRetryStrategy.MANUAL_INTERVENTION
        
        if error_type == RecoveryErrorType.NETWORK_ERROR:
            return RecoveryRetryStrategy.IMMEDIATE_RETRY if retry_count < 2 else RecoveryRetryStrategy.DELAYED_RETRY
        
        elif error_type == RecoveryErrorType.BACKUP_AGENT_UNHEALTHY:
            return RecoveryRetryStrategy.DELAYED_RETRY
        
        elif error_type == RecoveryErrorType.RESTORE_TIMEOUT:
            return RecoveryRetryStrategy.DELAYED_RETRY
        
        elif error_type == RecoveryErrorType.NO_BACKUP_FOUND:
            return RecoveryRetryStrategy.FALLBACK_BACKUP
        
        elif error_type == RecoveryErrorType.BACKUP_CORRUPTED:
            return RecoveryRetryStrategy.FALLBACK_BACKUP
        
        elif error_type == RecoveryErrorType.BACKUP_INTEGRITY_FAILED:
            return RecoveryRetryStrategy.FALLBACK_BACKUP
        
        elif error_type == RecoveryErrorType.INSUFFICIENT_PERMISSIONS:
            return RecoveryRetryStrategy.ALTERNATIVE_RESTORE
        
        elif error_type == RecoveryErrorType.DISK_SPACE_FULL:
            return RecoveryRetryStrategy.MANUAL_INTERVENTION
        
        else:  # UNKNOWN_ERROR
            return RecoveryRetryStrategy.IMMEDIATE_RETRY if retry_count < 1 else RecoveryRetryStrategy.DELAYED_RETRY
    
    async def _immediate_retry(self, site_id: str, threat_details: Dict[str, Any], error_details: Dict[str, Any]) -> Dict[str, Any]:
        """Immediate retry of auto-heal operation"""
        self.retry_attempts[site_id] = self.retry_attempts.get(site_id, 0) + 1
        
        self.logger.info(f"[RECOVERY_RETRY] Immediate retry for site {site_id} (attempt {self.retry_attempts[site_id]})")
        
        # Wait a brief moment before retry
        await asyncio.sleep(2)
        
        # Retry auto-heal
        result = await self.auto_heal_service.trigger_auto_heal(site_id, threat_details)
        
        if result.get('success'):
            # Reset retry count on success
            self.retry_attempts[site_id] = 0
            self.logger.info(f"[RECOVERY_RETRY] Immediate retry successful for site {site_id}")
            
            return {
                'success': True,
                'strategy': RecoveryRetryStrategy.IMMEDIATE_RETRY.value,
                'retry_count': self.retry_attempts[site_id],
                'result': result,
                'message': 'Recovery successful on immediate retry'
            }
        else:
            return await self.handle_recovery_error(site_id, result, threat_details)
    
    async def _delayed_retry(self, site_id: str, threat_details: Dict[str, Any], error_details: Dict[str, Any]) -> Dict[str, Any]:
        """Delayed retry of auto-heal operation"""
        self.retry_attempts[site_id] = self.retry_attempts.get(site_id, 0) + 1
        
        delay = self.retry_delay_seconds * (self.retry_attempts[site_id])  # Exponential backoff
        
        self.logger.info(f"[RECOVERY_RETRY] Delayed retry for site {site_id} in {delay}s (attempt {self.retry_attempts[site_id]})")
        
        # Wait for delay
        await asyncio.sleep(delay)
        
        # Check Backup-Agent health before retry
        health_check = await self.auto_heal_service.verify_backup_health()
        if not health_check.get('success'):
            self.logger.error(f"[RECOVERY_RETRY] Backup-Agent still unhealthy, cannot retry")
            return await self._manual_intervention(site_id, threat_details, {
                'error': 'backup_agent_still_unhealthy',
                'message': 'Backup-Agent health check failed after delay'
            })
        
        # Retry auto-heal
        result = await self.auto_heal_service.trigger_auto_heal(site_id, threat_details)
        
        if result.get('success'):
            # Reset retry count on success
            self.retry_attempts[site_id] = 0
            self.logger.info(f"[RECOVERY_RETRY] Delayed retry successful for site {site_id}")
            
            return {
                'success': True,
                'strategy': RecoveryRetryStrategy.DELAYED_RETRY.value,
                'retry_count': self.retry_attempts[site_id],
                'delay_seconds': delay,
                'result': result,
                'message': 'Recovery successful on delayed retry'
            }
        else:
            return await self.handle_recovery_error(site_id, result, threat_details)
    
    async def _fallback_backup_restore(self, site_id: str, threat_details: Dict[str, Any], error_details: Dict[str, Any]) -> Dict[str, Any]:
        """Try restoring from fallback backup"""
        self.logger.info(f"[RECOVERY_FALLBACK] Trying fallback backup for site {site_id}")
        
        # Get available backups for the site
        try:
            # This would need to be implemented in Backup-Agent to get all backups
            # For now, we'll simulate getting a list of backups
            fallback_backups = await self._get_fallback_backups(site_id)
            
            if not fallback_backups:
                self.logger.error(f"[RECOVERY_FALLBACK] No fallback backups available for site {site_id}")
                return await self._manual_intervention(site_id, threat_details, {
                    'error': 'no_fallback_backups',
                    'message': 'No fallback backups available'
                })
            
            # Try each fallback backup
            for i, backup_info in enumerate(fallback_backups):
                self.logger.info(f"[RECOVERY_FALLBACK] Trying fallback backup {i+1}/{len(fallback_backups)}: {backup_info.get('backup_id')}")
                
                try:
                    # Modify threat details to include fallback backup info
                    modified_threat_details = threat_details.copy()
                    modified_threat_details['fallback_backup'] = backup_info
                    
                    # Try restore with fallback backup
                    result = await self.auto_heal_service.trigger_auto_heal(site_id, modified_threat_details)
                    
                    if result.get('success'):
                        self.logger.info(f"[RECOVERY_FALLBACK] Fallback backup restore successful for site {site_id}")
                        
                        return {
                            'success': True,
                            'strategy': RecoveryRetryStrategy.FALLBACK_BACKUP.value,
                            'fallback_backup_used': backup_info.get('backup_id'),
                            'fallback_attempt': i + 1,
                            'result': result,
                            'message': f'Recovery successful using fallback backup {backup_info.get("backup_id")}'
                        }
                        
                except Exception as e:
                    self.logger.warning(f"[RECOVERY_FALLBACK] Fallback backup {backup_info.get('backup_id')} failed: {e}")
                    continue
            
            # All fallback backups failed
            self.logger.error(f"[RECOVERY_FALLBACK] All fallback backups failed for site {site_id}")
            return await self._manual_intervention(site_id, threat_details, {
                'error': 'all_fallback_backups_failed',
                'message': 'All fallback backups failed'
            })
            
        except Exception as e:
            self.logger.error(f"[RECOVERY_FALLBACK] Error in fallback backup process: {e}")
            return await self._manual_intervention(site_id, threat_details, {
                'error': 'fallback_process_error',
                'message': f'Fallback backup process error: {str(e)}'
            })
    
    async def _alternative_restore(self, site_id: str, threat_details: Dict[str, Any], error_details: Dict[str, Any]) -> Dict[str, Any]:
        """Try alternative restore method"""
        self.logger.info(f"[RECOVERY_ALTERNATIVE] Trying alternative restore for site {site_id}")
        
        # Alternative restore strategies could include:
        # 1. Restore to alternative location
        # 2. Use different restore options
        # 3. Manual file restoration
        
        try:
            # Get website info
            client_sites = await self.auto_heal_service.fetch_client_websites()
            site = next((s for s in client_sites if s.get('_id') == site_id), None)
            
            if not site:
                return await self._manual_intervention(site_id, threat_details, {
                    'error': 'site_not_found',
                    'message': 'Website not found for alternative restore'
                })
            
            # Try restore to alternative location
            original_path = site.get('projectPath')
            alt_restore_path = f"{original_path}_recovered_{int(datetime.now().timestamp())}"
            
            # Modify restore payload for alternative restore
            alt_restore_payload = {
                "projectId": site_id,
                "restorePath": alt_restore_path,
                "options": {
                    "overwrite": False,  # Don't overwrite, create alternative
                    "backupIntegrity": True,
                    "alternativeRestore": True
                },
                "metadata": {
                    "trigger": "auto_heal_alternative",
                    "original_path": original_path,
                    "alternative_restore": True,
                    **threat_details
                }
            }
            
            # Call Backup-Agent with alternative restore
            restore_url = f"{self.auto_heal_service.backup_agent_url}/restore"
            
            async with aiohttp.ClientSession() as session:
                async with session.post(restore_url, json=alt_restore_payload) as response:
                    if response.status == 200:
                        result = await response.json()
                        restore_id = result.get('restoreId', 'unknown')
                        
                        self.logger.info(f"[RECOVERY_ALTERNATIVE] Alternative restore successful for site {site_id}")
                        
                        return {
                            'success': True,
                            'strategy': RecoveryRetryStrategy.ALTERNATIVE_RESTORE.value,
                            'restore_id': restore_id,
                            'original_path': original_path,
                            'alternative_path': alt_restore_path,
                            'result': result,
                            'message': f'Alternative restore successful to {alt_restore_path}'
                        }
                    else:
                        response_text = await response.text()
                        self.logger.error(f"[RECOVERY_ALTERNATIVE] Alternative restore failed: {response.status}")
                        
                        return await self._manual_intervention(site_id, threat_details, {
                            'error': 'alternative_restore_failed',
                            'message': f'Alternative restore failed with status {response.status}',
                            'response_text': response_text
                        })
                        
        except Exception as e:
            self.logger.error(f"[RECOVERY_ALTERNATIVE] Error in alternative restore: {e}")
            return await self._manual_intervention(site_id, threat_details, {
                'error': 'alternative_restore_error',
                'message': f'Alternative restore error: {str(e)}'
            })
    
    async def _manual_intervention(self, site_id: str, threat_details: Dict[str, Any], error_details: Dict[str, Any]) -> Dict[str, Any]:
        """Require manual intervention for recovery"""
        self.logger.error(f"[RECOVERY_MANUAL] Manual intervention required for site {site_id}")
        
        # Create manual intervention alert
        alert_data = {
            "site_id": site_id,
            "threat_type": threat_details.get('threat_type', 'Unknown'),
            "severity": threat_details.get('severity', 'Unknown'),
            "error_details": error_details,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "requires_manual_intervention": True,
            "suggested_actions": self._get_suggested_actions(error_details)
        }
        
        # Log manual intervention requirement
        recovery_logger.log_recovery_failed(site_id, threat_details, {
            'error': 'manual_intervention_required',
            'message': 'Automated recovery failed, manual intervention required',
            'alert_data': alert_data
        })
        
        # In production, this would:
        # 1. Send alert to administrators
        # 2. Create ticket in helpdesk system
        # 3. Notify client if appropriate
        # 4. Log to monitoring system
        
        return {
            'success': False,
            'strategy': RecoveryRetryStrategy.MANUAL_INTERVENTION.value,
            'requires_manual_intervention': True,
            'site_id': site_id,
            'error_details': error_details,
            'threat_details': threat_details,
            'alert_data': alert_data,
            'message': 'Automated recovery failed, manual intervention required',
            'suggested_actions': alert_data['suggested_actions']
        }
    
    async def _get_fallback_backups(self, site_id: str) -> List[Dict[str, Any]]:
        """Get list of fallback backups for a site"""
        try:
            # This would call Backup-Agent to get all backups for the site
            # For now, return empty list (would be implemented in production)
            
            # Example implementation:
            # async with aiohttp.ClientSession() as session:
            #     async with session.get(f"{self.auto_heal_service.backup_agent_url}/backup/list/{site_id}") as response:
            #         if response.status == 200:
            #             backups = await response.json()
            #             return backups.get('backups', [])[:self.fallback_backup_limit]
            
            return []  # Placeholder
            
        except Exception as e:
            self.logger.error(f"[RECOVERY_FALLBACK] Error getting fallback backups: {e}")
            return []
    
    def _get_suggested_actions(self, error_details: Dict[str, Any]) -> List[str]:
        """Get suggested actions for manual intervention"""
        error_type = error_details.get('error', '').lower()
        
        if 'no_backup_found' in error_type:
            return [
                "Create initial backup for the website",
                "Check backup configuration",
                "Verify backup storage location"
            ]
        elif 'backup_corrupted' in error_type or 'integrity' in error_type:
            return [
                "Verify backup integrity",
                "Check backup storage for corruption",
                "Create new baseline backup"
            ]
        elif 'network' in error_type:
            return [
                "Check network connectivity to Backup-Agent",
                "Verify Backup-Agent service status",
                "Check firewall settings"
            ]
        elif 'permission' in error_type:
            return [
                "Check file system permissions",
                "Verify backup directory access",
                "Check user account permissions"
            ]
        elif 'disk' in error_type:
            return [
                "Check available disk space",
                "Clean up old backups",
                "Expand storage capacity"
            ]
        else:
            return [
                "Check system logs for detailed error information",
                "Verify Backup-Agent service status",
                "Check network connectivity",
                "Review threat detection logs"
            ]
    
    def reset_retry_count(self, site_id: str):
        """Reset retry count for a site"""
        if site_id in self.retry_attempts:
            del self.retry_attempts[site_id]
        self.logger.info(f"[RECOVERY_RETRY] Reset retry count for site {site_id}")
    
    def get_retry_status(self, site_id: str) -> Dict[str, Any]:
        """Get retry status for a site"""
        return {
            'site_id': site_id,
            'retry_count': self.retry_attempts.get(site_id, 0),
            'max_retry_attempts': self.max_retry_attempts,
            'remaining_attempts': self.max_retry_attempts - self.retry_attempts.get(site_id, 0)
        }

# Global error handler instance
recovery_error_handler = RecoveryErrorHandler()
