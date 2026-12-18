"""
Auto-Heal Service for ADAR Monitor
Triggers automated recovery (restore) instead of creating emergency backups during attacks
"""

import aiohttp
import asyncio
import logging
from datetime import datetime, timezone
from typing import Dict, Optional, Any, List
import os
import json

logger = logging.getLogger(__name__)

class AutoHealService:
    """Service for triggering automated recovery (auto-heal) during security incidents"""
    
    def __init__(self):
        self.backup_agent_url = os.getenv('BACKUP_AGENT_URL', 'http://localhost:5001')
        self.backend_url = os.getenv('BACKEND_URL', 'http://localhost:5000')
        self.timeout = aiohttp.ClientTimeout(total=120)  # 2 minutes timeout for restore
        
    async def fetch_client_websites(self) -> List[Dict[str, Any]]:
        """
        Fetch all registered client websites from backend
        
        Returns:
            List of website documents from MongoDB
        """
        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{self.backend_url}/api/sites") as response:
                    if response.status == 200:
                        sites = await response.json()
                        logger.info(f"[AUTO-HEAL] Fetched {len(sites)} client websites from backend")
                        return sites
                    else:
                        logger.error(f"[AUTO-HEAL] Failed to fetch websites: {response.status}")
                        return []
        except Exception as e:
            logger.error(f"[AUTO-HEAL] Error fetching client websites: {e}")
            return []
    
    async def get_latest_safe_backup(self, site_id: str) -> Dict[str, Any]:
        """
        Get latest safe backup for a specific website
        
        Args:
            site_id: ID of the website
            
        Returns:
            Dict with latest backup information
        """
        try:
            logger.info(f"[AUTO-HEAL] Getting latest safe backup for site: {site_id}")
            
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{self.backup_agent_url}/backup/latest/{site_id}") as response:
                    if response.status == 200:
                        backup_info = await response.json()
                        logger.info(f"[AUTO-HEAL] Latest safe backup found: {backup_info.get('backupId', 'unknown')}")
                        return {
                            'success': True,
                            'backup_id': backup_info.get('backupId'),
                            'backup_path': backup_info.get('backupPath'),
                            'created_date': backup_info.get('createdDate'),
                            'size': backup_info.get('size'),
                            'integrity': backup_info.get('integrity'),
                            'site_id': site_id
                        }
                    else:
                        logger.error(f"[AUTO-HEAL] No backup found for site {site_id}: {response.status}")
                        return {
                            'success': False,
                            'error': 'NO_BACKUP_FOUND',
                            'message': f'No safe backup found for site {site_id}'
                        }
                        
        except Exception as e:
            logger.error(f"[AUTO-HEAL] Error getting latest backup for site {site_id}: {e}")
            return {
                'success': False,
                'error': 'BACKUP_QUERY_FAILED',
                'message': f'Failed to query backup: {str(e)}'
            }
    
    async def trigger_auto_heal(self, site_id: str, threat_details: Dict[str, Any]) -> Dict[str, Any]:
        """
        Trigger automated recovery (auto-heal) for a client website
        
        Args:
            site_id: ID of the website to restore
            threat_details: Details about the detected threat
            
        Returns:
            Dict with auto-heal operation result
        """
        logger.warning(f"[AUTO-HEAL] Triggering automated recovery for site {site_id} due to: {threat_details.get('threat_type', 'Unknown threat')}")
        
        # Step 1: Get website information
        client_sites = await self.fetch_client_websites()
        site = next((s for s in client_sites if s.get('_id') == site_id), None)
        
        if not site:
            logger.error(f"[AUTO-HEAL] Site {site_id} not found in system")
            return {
                'success': False,
                'error': 'SITE_NOT_FOUND',
                'message': f'Site {site_id} not found in system',
                'threat_details': threat_details
            }
        
        site_name = site.get('siteName', 'Unknown Site')
        project_path = site.get('projectPath')
        
        if not project_path:
            logger.error(f"[AUTO-HEAL] Site {site_id} missing projectPath")
            return {
                'success': False,
                'error': 'MISSING_PROJECT_PATH',
                'message': f'Site {site_id} missing projectPath',
                'threat_details': threat_details
            }
        
        # Step 2: Get latest safe backup
        latest_backup = await self.get_latest_safe_backup(site_id)
        
        if not latest_backup.get('success'):
            logger.error(f"[AUTO-HEAL] No safe backup available for site {site_id}")
            return {
                'success': False,
                'error': 'NO_SAFE_BACKUP',
                'message': 'No safe backup available for auto-heal',
                'site_id': site_id,
                'site_name': site_name,
                'threat_details': threat_details
            }
        
        # Step 3: Trigger restore operation
        restore_payload = {
            "projectId": site_id,
            "restorePath": project_path,
            "options": {
                "overwrite": True,
                "backupIntegrity": True,
                "autoHeal": True
            },
            "metadata": {
                "trigger": "auto_heal",
                "threat_type": threat_details.get('threat_type', 'Unknown'),
                "severity": threat_details.get('severity', 'Unknown'),
                "ip_address": threat_details.get('ip', 'Unknown'),
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "restore_reason": f"Automated recovery due to {threat_details.get('threat_type', 'security incident')}",
                "site_name": site_name,
                "backup_id": latest_backup['backup_id'],
                "threat_details": threat_details
            }
        }
        
        # Call Backup-Agent restore API
        restore_url = f"{self.backup_agent_url}/restore"
        
        try:
            logger.info(f"[AUTO-HEAL] Calling Backup-Agent restore API for site {site_id}")
            logger.info(f"[AUTO-HEAL] Restoring from backup: {latest_backup['backup_id']}")
            
            async with aiohttp.ClientSession(timeout=self.timeout) as session:
                headers = {
                    'Content-Type': 'application/json',
                    'User-Agent': 'ADAR-Monitor-Auto-Heal/1.0'
                }
                
                async with session.post(restore_url, json=restore_payload, headers=headers) as response:
                    response_text = await response.text()
                    
                    logger.info(f"[AUTO-HEAL] Restore response status for site {site_id}: {response.status}")
                    
                    if response.status == 200:
                        try:
                            result = await response.json()
                            restore_id = result.get('restoreId', 'unknown')
                            
                            logger.info(f"[AUTO-HEAL] Automated recovery completed successfully for site {site_id}")
                            logger.info(f"[AUTO-HEAL] restore_id={restore_id}, backup_id={latest_backup['backup_id']}")
                            
                            return {
                                'success': True,
                                'site_id': site_id,
                                'site_name': site_name,
                                'project_path': project_path,
                                'restore_id': restore_id,
                                'backup_id': latest_backup['backup_id'],
                                'backup_created_date': latest_backup.get('created_date'),
                                'message': f'Automated recovery completed for {site_name}',
                                'restore_details': result,
                                'threat_details': threat_details
                            }
                            
                        except json.JSONDecodeError as e:
                            logger.error(f"[AUTO-HEAL] Invalid JSON response for restore: {e}")
                            logger.error(f"[AUTO-HEAL] Response text: {response_text}")
                            return {
                                'success': False,
                                'site_id': site_id,
                                'error': 'INVALID_RESPONSE',
                                'message': 'Backup-Agent returned invalid JSON for restore',
                                'response_text': response_text
                            }
                    else:
                        logger.error(f"[AUTO-HEAL] Restore failed for site {site_id} with status {response.status}")
                        logger.error(f"[AUTO-HEAL] Response: {response_text}")
                        
                        return {
                            'success': False,
                            'site_id': site_id,
                            'error': 'RESTORE_FAILED',
                            'message': f'Backup-Agent restore returned status {response.status}',
                            'response_text': response_text,
                            'threat_details': threat_details
                        }
                        
        except aiohttp.ClientError as e:
            logger.error(f"[AUTO-HEAL] Network error calling Backup-Agent for site {site_id}: {e}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'NETWORK_ERROR',
                'message': f'Failed to connect to Backup-Agent: {str(e)}',
                'threat_details': threat_details
            }
        except asyncio.TimeoutError:
            logger.error(f"[AUTO-HEAL] Timeout waiting for Backup-Agent restore for site {site_id}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'TIMEOUT',
                'message': 'Restore operation timed out',
                'threat_details': threat_details
            }
        except Exception as e:
            logger.error(f"[AUTO-HEAL] Unexpected error during auto-heal for site {site_id}: {e}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'UNKNOWN_ERROR',
                'message': f'Unexpected error: {str(e)}',
                'threat_details': threat_details
            }
    
    async def trigger_batch_auto_heal(self, threat_details: Dict[str, Any]) -> Dict[str, Any]:
        """
        Trigger automated recovery for all client websites (for system-wide threats)
        
        Args:
            threat_details: Details about the detected threat
            
        Returns:
            Dict with batch auto-heal operation result
        """
        logger.warning(f"[AUTO-HEAL] Triggering batch automated recovery due to: {threat_details.get('threat_type', 'Unknown threat')}")
        
        # Fetch all client websites
        client_sites = await self.fetch_client_websites()
        
        if not client_sites:
            logger.error("[AUTO-HEAL] No client websites found for auto-heal")
            return {
                'success': False,
                'error': 'NO_CLIENT_SITES',
                'message': 'No client websites registered in system',
                'threat_details': threat_details
            }
        
        heal_results = []
        failed_sites = []
        
        # Trigger auto-heal for each site
        for site in client_sites:
            site_id = site.get('_id')
            try:
                result = await self.trigger_auto_heal(site_id, threat_details)
                heal_results.append(result)
                
                if not result.get('success'):
                    failed_sites.append(site_id)
                    
            except Exception as e:
                logger.error(f"[AUTO-HEAL] Error during auto-heal for site {site_id}: {e}")
                failed_sites.append(site_id)
                heal_results.append({
                    'success': False,
                    'site_id': site_id,
                    'error': str(e)
                })
        
        # Prepare overall result
        successful_heals = [r for r in heal_results if r.get('success')]
        
        if successful_heals:
            logger.info(f"[AUTO-HEAL] Batch automated recovery completed for {len(successful_heals)} sites")
            return {
                'success': True,
                'healed_sites': len(successful_heals),
                'failed_sites': len(failed_sites),
                'heal_results': heal_results,
                'threat_details': threat_details,
                'message': f'Automated recovery completed for {len(successful_heals)} client websites'
            }
        else:
            logger.error(f"[AUTO-HEAL] All auto-heal operations failed for {len(client_sites)} sites")
            return {
                'success': False,
                'error': 'ALL_AUTO_HEALS_FAILED',
                'healed_sites': 0,
                'failed_sites': len(failed_sites),
                'heal_results': heal_results,
                'threat_details': threat_details,
                'message': 'All automated recovery operations failed'
            }
    
    async def verify_backup_health(self) -> Dict[str, Any]:
        """
        Check Backup-Agent health status
        
        Returns:
            Dict with health check result
        """
        try:
            health_url = f"{self.backup_agent_url}/health"
            
            async with aiohttp.ClientSession() as session:
                async with session.get(health_url) as response:
                    if response.status == 200:
                        result = await response.json()
                        logger.info(f"[AUTO-HEAL] Backup-Agent health check passed: {result.get('status', 'unknown')}")
                        return {
                            'success': True,
                            'status': result.get('status', 'healthy'),
                            'details': result
                        }
                    else:
                        logger.warning(f"[AUTO-HEAL] Backup-Agent health check failed with status {response.status}")
                        return {
                            'success': False,
                            'error': 'UNHEALTHY',
                            'message': f'Backup-Agent health check failed with status {response.status}'
                        }
                        
        except Exception as e:
            logger.error(f"[AUTO-HEAL] Backup-Agent health check error: {e}")
            return {
                'success': False,
                'error': 'HEALTH_CHECK_FAILED',
                'message': f'Failed to check Backup-Agent health: {str(e)}'
            }

# Global instance
auto_heal_service = AutoHealService()

async def handle_security_incident(threat_details: Dict[str, Any], site_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Handle security incident by triggering automated recovery (auto-heal) for client websites
    
    Args:
        threat_details: Details about the security threat
        site_id: Optional specific site to heal (if None, heal all sites)
        
    Returns:
        Dict with incident handling result
    """
    logger.warning(f"[AUTO-HEAL] Security incident detected: {threat_details.get('threat_type', 'Unknown')}")
    
    # Check if this is a critical threat that requires automated recovery
    severity = threat_details.get('severity', 'Low').lower()
    threat_type = threat_details.get('threat_type', '').lower()
    
    # Critical threats that trigger auto-heal
    critical_threats = ['critical', 'high', 'sql injection', 'ddos', 'xss', 'file tampering']
    
    if not any(ct in severity or ct in threat_type for ct in critical_threats):
        logger.info(f"[AUTO-HEAL] Threat severity ({severity}) does not require automated recovery")
        return {
            'success': True,
            'action': 'no_auto_heal_needed',
            'message': f'Threat severity {severity} does not require automated recovery',
            'threat_details': threat_details
        }
    
    # Verify Backup-Agent health first
    health_check = await auto_heal_service.verify_backup_health()
    if not health_check.get('success'):
        logger.error(f"[AUTO-HEAL] Backup-Agent is unhealthy, cannot perform automated recovery")
        return {
            'success': False,
            'error': 'BACKUP_AGENT_UNHEALTHY',
            'message': 'Backup-Agent is not available for automated recovery',
            'health_check': health_check,
            'threat_details': threat_details
        }
    
    # Trigger automated recovery
    if site_id:
        # Heal specific site
        heal_result = await auto_heal_service.trigger_auto_heal(site_id, threat_details)
    else:
        # Heal all sites
        heal_result = await auto_heal_service.trigger_batch_auto_heal(threat_details)
    
    if heal_result.get('success'):
        logger.info(f"[AUTO-HEAL] Client websites secured - automated recovery completed")
        return {
            'success': True,
            'action': 'auto_heal_completed',
            'message': f'Security incident handled with automated recovery for {heal_result.get("healed_sites", 0)} client websites',
            'heal_result': heal_result,
            'threat_details': threat_details
        }
    else:
        logger.error(f"[AUTO-HEAL] Failed to handle security incident: {heal_result.get('error')}")
        
        # Import here to avoid circular import
        from .recoveryErrorHandler import recovery_error_handler
        
        # Handle the error with retry strategies
        error_result = await recovery_error_handler.handle_recovery_error(
            site_id if site_id else 'unknown', 
            heal_result, 
            threat_details
        )
        
        return {
            'success': error_result.get('success', False),
            'error': 'INCIDENT_HANDLING_FAILED',
            'message': 'Failed to handle security incident',
            'heal_result': heal_result,
            'error_handling_result': error_result,
            'threat_details': threat_details
        }
