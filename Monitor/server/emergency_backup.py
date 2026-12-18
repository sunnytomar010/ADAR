"""
Emergency Backup Integration for ADAR Monitor Service
Handles automated backup creation during security incidents
"""

import aiohttp
import asyncio
import logging
from datetime import datetime, timezone
from typing import Dict, Optional, Any, List
import os
import json

logger = logging.getLogger(__name__)

class EmergencyBackupService:
    """Service for triggering emergency backups for client websites during security incidents"""
    
    def __init__(self):
        self.backup_agent_url = os.getenv('BACKUP_AGENT_URL', 'http://localhost:5001')
        self.backend_url = os.getenv('BACKEND_URL', 'http://localhost:5000')
        self.timeout = aiohttp.ClientTimeout(total=60)  # 60 second timeout for backups
        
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
                        logger.info(f"[RECOVERY] Fetched {len(sites)} client websites from backend")
                        return sites
                    else:
                        logger.error(f"[RECOVERY] Failed to fetch websites: {response.status}")
                        return []
        except Exception as e:
            logger.error(f"[RECOVERY] Error fetching client websites: {e}")
            return []
    
    async def trigger_emergency_backup(self, threat_details: Dict[str, Any], site_id: Optional[str] = None) -> Dict[str, Any]:
        """
        Trigger emergency backup for client websites when critical threat is detected
        
        Args:
            threat_details: Details about the detected threat
            site_id: Optional specific site to backup (if None, backup all sites)
            
        Returns:
            Dict with backup operation result
        """
        logger.warning(f"[RECOVERY] Triggering emergency backup due to: {threat_details.get('threat_type', 'Unknown threat')}")
        
        # Fetch client websites from backend
        client_sites = await self.fetch_client_websites()
        
        if not client_sites:
            logger.error("[RECOVERY] No client websites found for backup")
            return {
                'success': False,
                'error': 'NO_CLIENT_SITES',
                'message': 'No client websites registered in system',
                'threat_details': threat_details
            }
        
        # Filter for specific site if provided
        if site_id:
            client_sites = [site for site in client_sites if site.get('_id') == site_id]
            if not client_sites:
                logger.error(f"[RECOVERY] Site {site_id} not found")
                return {
                    'success': False,
                    'error': 'SITE_NOT_FOUND',
                    'message': f'Site {site_id} not found in system',
                    'threat_details': threat_details
                }
        
        backup_results = []
        failed_sites = []
        
        # Backup each client website
        for site in client_sites:
            try:
                result = await self.backup_single_site(site, threat_details)
                backup_results.append(result)
                
                if not result.get('success'):
                    failed_sites.append(site.get('_id', 'unknown'))
                    
            except Exception as e:
                logger.error(f"[RECOVERY] Error backing up site {site.get('_id', 'unknown')}: {e}")
                failed_sites.append(site.get('_id', 'unknown'))
                backup_results.append({
                    'success': False,
                    'site_id': site.get('_id'),
                    'error': str(e)
                })
        
        # Prepare overall result
        successful_backups = [r for r in backup_results if r.get('success')]
        
        if successful_backups:
            logger.info(f"[RECOVERY] Emergency backup completed for {len(successful_backups)} sites")
            return {
                'success': True,
                'backed_up_sites': len(successful_backups),
                'failed_sites': len(failed_sites),
                'backup_results': backup_results,
                'threat_details': threat_details,
                'message': f'Emergency backup completed for {len(successful_backups)} client websites'
            }
        else:
            logger.error(f"[RECOVERY] All backup operations failed for {len(client_sites)} sites")
            return {
                'success': False,
                'error': 'ALL_BACKUPS_FAILED',
                'backed_up_sites': 0,
                'failed_sites': len(failed_sites),
                'backup_results': backup_results,
                'threat_details': threat_details,
                'message': 'All emergency backup operations failed'
            }
    
    async def backup_single_site(self, site: Dict[str, Any], threat_details: Dict[str, Any]) -> Dict[str, Any]:
        """
        Backup a single client website
        
        Args:
            site: Website document from MongoDB
            threat_details: Details about the detected threat
            
        Returns:
            Dict with backup operation result
        """
        site_id = site.get('_id', 'unknown')
        project_path = site.get('projectPath')
        user_id = site.get('userId', 'unknown')
        site_name = site.get('siteName', 'Unknown Site')
        
        if not project_path:
            logger.error(f"[RECOVERY] Site {site_id} missing projectPath")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'MISSING_PROJECT_PATH'
            }
        
        logger.info(f"[RECOVERY] Backing up client website: {site_name} ({project_path})")
        
        # Prepare backup request payload for client website
        backup_payload = {
            "projectPath": project_path,
            "projectId": site_id,
            "userId": user_id,
            "options": {
                "compressionLevel": 6,
                "excludePatterns": ["node_modules", ".git", "*.log", "temp", "vendor"],
                "cleanup": False,
                "emergency": True
            },
            "metadata": {
                "trigger": "security_incident",
                "threat_type": threat_details.get('threat_type', 'Unknown'),
                "severity": threat_details.get('severity', 'Unknown'),
                "ip_address": threat_details.get('ip', 'Unknown'),
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "reason": f"Emergency backup due to {threat_details.get('threat_type', 'security incident')}",
                "site_name": site_name,
                "client_website": True
            }
        }
        
        # Call Backup-Agent API
        backup_url = f"{self.backup_agent_url}/backup"
        
        try:
            logger.info(f"[RECOVERY] Calling Backup-Agent API for site {site_id}: {backup_url}")
            
            async with aiohttp.ClientSession(timeout=self.timeout) as session:
                headers = {
                    'Content-Type': 'application/json',
                    'User-Agent': 'ADAR-Monitor-Emergency-Backup/1.0'
                }
                
                async with session.post(backup_url, json=backup_payload, headers=headers) as response:
                    response_text = await response.text()
                    
                    logger.info(f"[BACKUP-AGENT] Response status for site {site_id}: {response.status}")
                    
                    if response.status == 200:
                        try:
                            result = await response.json()
                            backup_id = result.get('backupId', 'unknown')
                            
                            logger.info(f"[RECOVERY] Emergency backup created successfully for site {site_id}")
                            logger.info(f"[RECOVERY] backup_id={backup_id}, site={site_name}")
                            
                            return {
                                'success': True,
                                'site_id': site_id,
                                'site_name': site_name,
                                'project_path': project_path,
                                'backup_id': backup_id,
                                'message': f'Emergency backup created for {site_name}',
                                'details': result,
                                'threat_details': threat_details
                            }
                            
                        except json.JSONDecodeError as e:
                            logger.error(f"[BACKUP-AGENT] Invalid JSON response for site {site_id}: {e}")
                            logger.error(f"[BACKUP-AGENT] Response text: {response_text}")
                            return {
                                'success': False,
                                'site_id': site_id,
                                'error': 'INVALID_RESPONSE',
                                'message': 'Backup-Agent returned invalid JSON',
                                'response_text': response_text
                            }
                    else:
                        logger.error(f"[BACKUP-AGENT] Backup creation failed for site {site_id} with status {response.status}")
                        logger.error(f"[BACKUP-AGENT] Response: {response_text}")
                        
                        return {
                            'success': False,
                            'site_id': site_id,
                            'error': 'BACKUP_FAILED',
                            'message': f'Backup-Agent returned status {response.status}',
                            'response_text': response_text
                        }
                        
        except aiohttp.ClientError as e:
            logger.error(f"[RECOVERY] Network error calling Backup-Agent for site {site_id}: {e}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'NETWORK_ERROR',
                'message': f'Failed to connect to Backup-Agent: {str(e)}'
            }
        except asyncio.TimeoutError:
            logger.error(f"[RECOVERY] Timeout waiting for Backup-Agent for site {site_id}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'TIMEOUT',
                'message': 'Backup operation timed out'
            }
        except Exception as e:
            logger.error(f"[RECOVERY] Unexpected error during backup for site {site_id}: {e}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'UNKNOWN_ERROR',
                'message': f'Unexpected error: {str(e)}'
            }
    
    async def verify_backup_health(self) -> Dict[str, Any]:
        """
        Check Backup-Agent health status
        
        Returns:
            Dict with health check result
        """
        try:
            health_url = f"{self.backup_agent_url}/health"
            
            async with aiohttp.ClientSession(timeout=aiohttp.ClientTimeout(total=10)) as session:
                async with session.get(health_url) as response:
                    if response.status == 200:
                        result = await response.json()
                        logger.info(f"[BACKUP-AGENT] Health check passed: {result.get('status', 'unknown')}")
                        return {
                            'success': True,
                            'status': result.get('status', 'healthy'),
                            'details': result
                        }
                    else:
                        logger.warning(f"[BACKUP-AGENT] Health check failed with status {response.status}")
                        return {
                            'success': False,
                            'error': 'UNHEALTHY',
                            'message': f'Backup-Agent health check failed with status {response.status}'
                        }
                        
        except Exception as e:
            logger.error(f"[BACKUP-AGENT] Health check error: {e}")
            return {
                'success': False,
                'error': 'HEALTH_CHECK_FAILED',
                'message': f'Failed to check Backup-Agent health: {str(e)}'
            }

    async def trigger_auto_heal(self, site_id: str, restore_path: Optional[str] = None) -> Dict[str, Any]:
        """
        Trigger auto-heal (restore) for a client website
        
        Args:
            site_id: ID of the site to restore
            restore_path: Optional custom restore path
            
        Returns:
            Dict with restore operation result
        """
        logger.info(f"[RECOVERY] Triggering auto-heal for site {site_id}")
        
        # Fetch site information
        client_sites = await self.fetch_client_websites()
        site = next((s for s in client_sites if s.get('_id') == site_id), None)
        
        if not site:
            logger.error(f"[RECOVERY] Site {site_id} not found for auto-heal")
            return {
                'success': False,
                'error': 'SITE_NOT_FOUND',
                'message': f'Site {site_id} not found in system'
            }
        
        project_path = restore_path or site.get('projectPath')
        site_name = site.get('siteName', 'Unknown Site')
        
        if not project_path:
            logger.error(f"[RECOVERY] No restore path available for site {site_id}")
            return {
                'success': False,
                'error': 'NO_RESTORE_PATH',
                'message': 'No restore path available'
            }
        
        # Prepare restore payload
        restore_payload = {
            "projectId": site_id,
            "restorePath": project_path,
            "options": {
                "overwrite": True,
                "backupIntegrity": True
            },
            "metadata": {
                "trigger": "auto_heal",
                "site_name": site_name,
                "restore_reason": "Security incident recovery",
                "timestamp": datetime.now(timezone.utc).isoformat()
            }
        }
        
        # Call Backup-Agent restore API
        restore_url = f"{self.backup_agent_url}/restore"
        
        try:
            logger.info(f"[RECOVERY] Calling Backup-Agent restore API: {restore_url}")
            
            async with aiohttp.ClientSession(timeout=self.timeout) as session:
                headers = {
                    'Content-Type': 'application/json',
                    'User-Agent': 'ADAR-Monitor-Auto-Heal/1.0'
                }
                
                async with session.post(restore_url, json=restore_payload, headers=headers) as response:
                    response_text = await response.text()
                    
                    logger.info(f"[BACKUP-AGENT] Restore response status for site {site_id}: {response.status}")
                    
                    if response.status == 200:
                        try:
                            result = await response.json()
                            restore_id = result.get('restoreId', 'unknown')
                            
                            logger.info(f"[RECOVERY] Auto-heal completed successfully for site {site_id}")
                            logger.info(f"[RECOVERY] restore_id={restore_id}, site={site_name}")
                            
                            return {
                                'success': True,
                                'site_id': site_id,
                                'site_name': site_name,
                                'restore_path': project_path,
                                'restore_id': restore_id,
                                'message': f'Auto-heal completed for {site_name}',
                                'details': result
                            }
                            
                        except json.JSONDecodeError as e:
                            logger.error(f"[BACKUP-AGENT] Invalid JSON response for restore: {e}")
                            return {
                                'success': False,
                                'site_id': site_id,
                                'error': 'INVALID_RESPONSE',
                                'message': 'Backup-Agent returned invalid JSON for restore'
                            }
                    else:
                        logger.error(f"[BACKUP-AGENT] Restore failed for site {site_id} with status {response.status}")
                        logger.error(f"[BACKUP-AGENT] Response: {response_text}")
                        
                        return {
                            'success': False,
                            'site_id': site_id,
                            'error': 'RESTORE_FAILED',
                            'message': f'Backup-Agent restore returned status {response.status}',
                            'response_text': response_text
                        }
                        
        except Exception as e:
            logger.error(f"[RECOVERY] Error during auto-heal for site {site_id}: {e}")
            return {
                'success': False,
                'site_id': site_id,
                'error': 'AUTO_HEAL_ERROR',
                'message': f'Auto-heal failed: {str(e)}'
            }

async def handle_security_incident(threat_details: Dict[str, Any], site_id: Optional[str] = None) -> Dict[str, Any]:
    """
    Handle security incident by triggering emergency backup for client websites
    
    Args:
        threat_details: Details about the security threat
        site_id: Optional specific site to backup (if None, backup all sites)
        
    Returns:
        Dict with incident handling result
    """
    logger.warning(f"[MONITOR] Security incident detected: {threat_details.get('threat_type', 'Unknown')}")
    
    # Check if this is a critical threat that requires emergency backup
    severity = threat_details.get('severity', 'Low').lower()
    threat_type = threat_details.get('threat_type', '').lower()
    
    # Critical threats that trigger emergency backup
    critical_threats = ['critical', 'high', 'sql injection', 'ddos', 'xss', 'file tampering']
    
    if not any(ct in severity or ct in threat_type for ct in critical_threats):
        logger.info(f"[RECOVERY] Threat severity ({severity}) does not require emergency backup")
        return {
            'success': True,
            'action': 'no_backup_needed',
            'message': f'Threat severity {severity} does not require emergency backup',
            'threat_details': threat_details
        }
    
    # Verify Backup-Agent health first
    health_check = await emergency_backup_service.verify_backup_health()
    if not health_check.get('success'):
        logger.error(f"[RECOVERY] Backup-Agent is unhealthy, cannot create emergency backup")
        return {
            'success': False,
            'error': 'BACKUP_AGENT_UNHEALTHY',
            'message': 'Backup-Agent is not available for emergency backup',
            'health_check': health_check,
            'threat_details': threat_details
        }
    
    # Trigger emergency backup for client websites
    backup_result = await emergency_backup_service.trigger_emergency_backup(threat_details, site_id)
    
    if backup_result.get('success'):
        logger.info(f"[RECOVERY] Client websites secured - emergency backup completed")
        return {
            'success': True,
            'action': 'emergency_backup_created',
            'message': f'Security incident handled with emergency backup for {backup_result.get("backed_up_sites", 0)} client websites',
            'backup_result': backup_result,
            'threat_details': threat_details
        }
    else:
        logger.error(f"[RECOVERY] Failed to handle security incident: {backup_result.get('error')}")
        return {
            'success': False,
            'error': 'INCIDENT_HANDLING_FAILED',
            'message': 'Failed to handle security incident',
            'backup_result': backup_result,
            'threat_details': threat_details
        }
