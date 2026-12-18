import aiohttp
import asyncio
import os
import logging
from datetime import datetime, timezone
from typing import Dict, Optional, Any

logger = logging.getLogger(__name__)

class BackupIntegration:
    """Integration service for Monitor to communicate with Backup-Agent"""
    
    def __init__(self):
        self.backup_agent_url = os.getenv('BACKUP_AGENT_URL', 'http://localhost:5001')
        self.backend_url = os.getenv('BACKEND_URL', 'http://localhost:5000')
        self.timeout = aiohttp.ClientTimeout(total=30)
        
    async def _make_request(self, method: str, url: str, data: Optional[Dict] = None) -> Dict[str, Any]:
        """Make HTTP request with error handling"""
        try:
            async with aiohttp.ClientSession(timeout=self.timeout) as session:
                async with session.request(method, url, json=data) as response:
                    result = await response.json()
                    
                    if response.status >= 400:
                        logger.error(f"HTTP {response.status} from {url}: {result}")
                        return {
                            'success': False,
                            'error': f'HTTP {response.status}',
                            'message': result.get('message', 'Request failed'),
                            'details': result
                        }
                    
                    return {
                        'success': True,
                        'data': result,
                        'status': response.status
                    }
                    
        except aiohttp.ClientError as e:
            logger.error(f"Network error calling {url}: {e}")
            return {
                'success': False,
                'error': 'NETWORK_ERROR',
                'message': f'Failed to connect to service: {str(e)}'
            }
        except asyncio.TimeoutError:
            logger.error(f"Timeout calling {url}")
            return {
                'success': False,
                'error': 'TIMEOUT',
                'message': 'Request timed out'
            }
        except Exception as e:
            logger.error(f"Unexpected error calling {url}: {e}")
            return {
                'success': False,
                'error': 'UNKNOWN_ERROR',
                'message': f'Unexpected error: {str(e)}'
            }
    
    async def trigger_auto_heal(self, project_id: str, target_path: str = "/var/www/html") -> Dict[str, Any]:
        """
        Trigger auto-heal by restoring latest stable backup
        
        Args:
            project_id: Project identifier
            target_path: Target path for restore
            
        Returns:
            Dict with success status and details
        """
        logger.info(f"Triggering auto-heal for project: {project_id}")
        
        # First, get latest stable backup from backend
        latest_backup_url = f"{self.backend_url}/api/backup/latest-stable/{project_id}"
        latest_result = await self._make_request('GET', latest_backup_url)
        
        if not latest_result['success']:
            logger.error(f"Failed to get latest stable backup for project {project_id}: {latest_result}")
            return {
                'success': False,
                'error': 'NO_STABLE_BACKUP',
                'message': 'No stable backup available for auto-heal',
                'details': latest_result
            }
        
        latest_backup_data = latest_result['data']
        backup_id = latest_backup_data.get('data', {}).get('backupId')
        
        if not backup_id:
            logger.error(f"No backup ID found in latest stable backup response: {latest_backup_data}")
            return {
                'success': False,
                'error': 'INVALID_BACKUP_DATA',
                'message': 'Invalid backup data received',
                'details': latest_backup_data
            }
        
        # Now trigger restore via Backup-Agent
        restore_url = f"{self.backup_agent_url}/restore"
        restore_data = {
            'projectId': project_id,
            'backupId': backup_id,
            'targetPath': target_path,
            'recoveryType': 'auto-heal',
            'timestamp': datetime.now(timezone.utc).isoformat() + 'Z'
        }
        
        logger.info(f"Restoring backup {backup_id} for project {project_id}")
        restore_result = await self._make_request('POST', restore_url, restore_data)
        
        if restore_result['success']:
            logger.info(f"Auto-heal triggered successfully for project: {project_id}")
            return {
                'success': True,
                'message': 'Auto-heal initiated successfully',
                'data': {
                    'projectId': project_id,
                    'backupId': backup_id,
                    'recoveryType': 'auto-heal',
                    'targetPath': target_path,
                    'restoreResponse': restore_result['data']
                }
            }
        else:
            logger.error(f"Failed to trigger auto-heal for project {project_id}: {restore_result}")
            return {
                'success': False,
                'error': 'AUTO_HEAL_FAILED',
                'message': 'Failed to trigger auto-heal',
                'details': restore_result
            }
    
    async def get_backup_health(self) -> Dict[str, Any]:
        """Check Backup-Agent health"""
        health_url = f"{self.backup_agent_url}/health"
        return await self._make_request('GET', health_url)
    
    async def get_latest_stable_backup(self, project_id: str) -> Dict[str, Any]:
        """Get latest stable backup from backend"""
        latest_url = f"{self.backend_url}/api/backup/latest-stable/{project_id}"
        return await self._make_request('GET', latest_url)

# Global instance
backup_integration = BackupIntegration()

async def handle_critical_threat(project_id: str, threat_details: Dict[str, Any]) -> Dict[str, Any]:
    """
    Handle critical threat by triggering auto-heal
    
    Args:
        project_id: Project identifier
        threat_details: Details about the threat
        
    Returns:
        Dict with auto-heal result
    """
    logger.warning(f"Critical threat detected for project {project_id}: {threat_details.get('threat_type', 'Unknown')}")
    
    # Log the threat and check for backup availability
    try:
        # Check if auto-heal is enabled (can be configured via environment)
        auto_heal_enabled = os.getenv('AUTO_HEAL_ENABLED', 'true').lower() == 'true'
        
        if not auto_heal_enabled:
            logger.info("Auto-heal is disabled, skipping recovery")
            return {
                'success': False,
                'error': 'AUTO_HEAL_DISABLED',
                'message': 'Auto-heal is disabled',
                'threat_details': threat_details
            }
        
        # Check if backup is available before triggering auto-heal
        backup_check = await backup_integration.get_latest_stable_backup(project_id)
        
        if not backup_check.get('success') or not backup_check.get('data'):
            logger.warning(f"No stable backup available for project {project_id}, skipping auto-heal")
            return {
                'success': False,
                'error': 'NO_BACKUP_AVAILABLE',
                'message': 'No stable backup available for auto-heal',
                'threat_details': threat_details
            }
        
        # Trigger auto-heal
        heal_result = await backup_integration.trigger_auto_heal(project_id)
        
        if heal_result['success']:
            logger.info(f"Auto-heal successfully triggered for project {project_id}")
            return {
                'success': True,
                'message': 'Critical threat handled and auto-heal triggered',
                'threat_details': threat_details,
                'heal_result': heal_result
            }
        else:
            logger.error(f"Failed to trigger auto-heal for project {project_id}: {heal_result}")
            return {
                'success': False,
                'error': 'HEAL_FAILED',
                'message': 'Failed to trigger auto-heal for critical threat',
                'threat_details': threat_details,
                'heal_result': heal_result
            }
            
    except Exception as e:
        logger.error(f"Error handling critical threat for project {project_id}: {e}")
        return {
            'success': False,
            'error': 'HANDLER_ERROR',
            'message': f'Error handling critical threat: {str(e)}',
            'threat_details': threat_details
        }
