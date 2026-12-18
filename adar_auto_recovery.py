#!/usr/bin/env python3
"""
ADAR Automated Recovery Module
Triggers and demonstrates automated recovery independently
"""

import asyncio
import aiohttp
import time
import sys
import json
import argparse
from datetime import datetime


class RecoveryDemo:

    def __init__(self):
        self.base_url = "http://localhost:5000/api"
        self.demo_site = "http://localhost:5174/"

    def print_header(self, title):
        print("\n" + "=" * 60)
        print(f"🛡️ ADAR AUTOMATED RECOVERY: {title}")
        print("=" * 60)

    def print_step(self, step, description):
        print(f"\n📍 Step {step}: {description}")
        print("-" * 40)

    async def send_request(self, session, endpoint, method="POST", data=None):
        """Send request to ADAR backend"""
        url = f"{self.base_url}{endpoint}"
        
        try:
            if data is None:
                data = {}
            
            # Always attach site for relevant endpoints
            if "site" not in data and endpoint in ["/recovery/trigger"]:
                data["site"] = self.demo_site
            
            headers = {
                "Content-Type": "application/json",
                "X-API-Key": "adar-test-key-123"
            }
            
            async with session.request(method, url, json=data, headers=headers) as response:
                return {
                    "status": response.status,
                    "text": await response.text()
                }
        
        except Exception as e:
            return {"error": str(e)}

    async def demo_automated_recovery(self):
        """Send critical threats that should trigger automated recovery"""
        self.print_step(1, "Critical Threats (Auto-Recovery Trigger)")
        
        # Send multiple waves of threats to ensure sufficient anomaly signals
        critical_payloads = [
            {
                "eventType": "critical_sql_injection", 
                "data": "'; DROP TABLE users; --",
                "severity": "Critical",
                "threat_type": "SQL Injection",
                "ip": "192.168.1.100",
                "user_agent": "MaliciousBot/1.0"
            },
            {
                "eventType": "file_tampering", 
                "data": "/etc/passwd modification detected",
                "severity": "Critical", 
                "threat_type": "File Tampering",
                "ip": "192.168.1.101",
                "user_agent": "FileSystemAttacker/2.0"
            },
            {
                "eventType": "database_attack", 
                "data": "MongoDB injection attempt with admin privileges",
                "severity": "Critical",
                "threat_type": "Database Attack",
                "ip": "192.168.1.102",
                "user_agent": "DBExploiter/3.0"
            },
            {
                "eventType": "system_compromise", 
                "data": "Root access attempt detected",
                "severity": "Critical",
                "threat_type": "System Compromise",
                "ip": "192.168.1.103",
                "user_agent": "RootKit/4.0"
            },
            {
                "eventType": "command_injection",
                "data": "; rm -rf /",
                "severity": "Critical",
                "threat_type": "Command Injection",
                "ip": "192.168.1.104",
                "user_agent": "ShellInjector/1.5"
            },
            {
                "eventType": "privilege_escalation",
                "data": "sudo su - root attempt",
                "severity": "Critical",
                "threat_type": "Privilege Escalation",
                "ip": "192.168.1.105",
                "user_agent": "PrivEscalator/2.5"
            }
        ]
        
        print("🚨 Sending critical threats to trigger automated recovery...")
        print("📊 Sending multiple waves to ensure sufficient anomaly signals...")
        
        async with aiohttp.ClientSession() as session:
            # Send first wave
            for i, payload in enumerate(critical_payloads):
                print(f"\n  📡 Wave 1 - Critical threat {i+1}/{len(critical_payloads)}")
                print(f"     Type: {payload['threat_type']}")
                print(f"     Severity: {payload['severity']}")
                print(f"     IP: {payload['ip']}")
                
                # Send to monitor endpoint for threat detection and recovery trigger
                res = await self.send_request(session, "/monitor", "POST", payload)
                
                if res.get("status") == 200:
                    print(f"     ✅ Critical threat delivered successfully")
                else:
                    print(f"     ⚠️  Threat delivery status: {res.get('status')}")
                
                await asyncio.sleep(0.5)  # Small delay between threats
            
            print("\n  ⏳ Waiting 3 seconds before second wave...")
            await asyncio.sleep(3)
            
            # Send second wave with slightly different data
            for i, payload in enumerate(critical_payloads):
                print(f"\n  📡 Wave 2 - Critical threat {i+1}/{len(critical_payloads)}")
                print(f"     Type: {payload['threat_type']} (repeat)")
                
                # Modify data slightly for second wave
                modified_payload = payload.copy()
                modified_payload["data"] = payload["data"] + " [WAVE 2]"
                modified_payload["ip"] = f"192.168.1.{106 + i}"
                
                res = await self.send_request(session, "/monitor", "POST", modified_payload)
                
                if res.get("status") == 200:
                    print(f"     ✅ Critical threat delivered successfully")
                else:
                    print(f"     ⚠️  Threat delivery status: {res.get('status')}")
                
                await asyncio.sleep(0.5)
        
        print("\n✅ All critical threats sent - Automated recovery should be triggered")
        print("⏳ Waiting 8 seconds for recovery process to initiate...")
        await asyncio.sleep(8)

    async def trigger_manual_recovery(self):
        """Trigger manual recovery for testing"""
        self.print_step(2, "Manual Recovery Trigger")
        
        async with aiohttp.ClientSession() as session:
            # Trigger manual recovery for testing
            manual_payload = {
                "siteId": self.demo_site,
                "reason": "Manual recovery test for demo",
                "trigger": "manual_demo",
                "priority": "high"
            }
            
            print("🔧 Triggering manual recovery for testing...")
            res = await self.send_request(session, "/recovery/trigger", "POST", manual_payload)
            
            if res.get("status") == 200:
                try:
                    result = json.loads(res["text"])
                    print("✅ Manual recovery triggered successfully!")
                    print(f"   📋 Recovery ID: {result.get('requestId', 'Unknown')}")
                    print(f"   📊 Status: {result.get('status', 'Unknown')}")
                    print(f"   ⏰ Timestamp: {result.get('timestamp', 'Unknown')}")
                except json.JSONDecodeError:
                    print("✅ Manual recovery triggered (response parsing failed)")
                    print(f"   Raw response: {res.get('text', 'No response')}")
            else:
                print(f"❌ Manual recovery trigger failed: {res.get('status')}")
                print(f"   Response: {res.get('text', 'No response')}")
            
            print("⏳ Waiting 3 seconds for recovery to process...")
            await asyncio.sleep(3)

    async def check_recovery_status(self):
        """Check recovery service status"""
        self.print_step(3, "Recovery Status Check")
        
        async with aiohttp.ClientSession() as session:
            print("🔍 Checking recovery service status...")
            res = await self.send_request(session, "/recovery/status", "GET")
            
            if res.get("status") == 200:
                try:
                    recovery_data = json.loads(res["text"])
                    print("📊 Recovery Service Status:")
                    print(f"   🔄 Is Recovering: {recovery_data.get('isRecovering', 'Unknown')}")
                    print(f"   📅 Last Recovery: {recovery_data.get('lastRecoveryTime', 'Never')}")
                    print(f"   📈 Recovery History: {len(recovery_data.get('recoveryHistory', []))} events")
                    
                    # Show recent recovery events
                    history = recovery_data.get('recoveryHistory', [])
                    if history:
                        print("\n📜 Recent Recovery Events:")
                        for event in history[-3:]:  # Show last 3 events
                            timestamp = event.get('timestamp', 'Unknown')
                            trigger = event.get('trigger', 'Unknown')
                            success = event.get('success', 'Unknown')
                            print(f"   • {timestamp}: {trigger} ({success})")
                    else:
                        print("   ℹ️  No recovery history found")
                    
                    # Show current recovery status if active
                    if recovery_data.get('isRecovering'):
                        current_recovery = recovery_data.get('currentRecovery', {})
                        if current_recovery:
                            print("\n🔄 Current Recovery Process:")
                            print(f"   📋 Recovery ID: {current_recovery.get('requestId', 'Unknown')}")
                            print(f"   📊 Progress: {current_recovery.get('progress', 'Unknown')}")
                            print(f"   ⏱️  Started: {current_recovery.get('startTime', 'Unknown')}")
                
                except json.JSONDecodeError:
                    print("❌ Cannot parse recovery status response")
            else:
                print("❌ Recovery service not reachable")
                print(f"   Status: {res.get('status')}")
                print(f"   Response: {res.get('text', 'No response')}")

    async def check_logs(self):
        """Check threat logs"""
        self.print_step(4, "Threat Logs Analysis")
        
        async with aiohttp.ClientSession() as session:
            print("📋 Fetching threat logs...")
            res = await self.send_request(session, "/logs/threats", "GET")
            
            if res.get("status") == 200:
                try:
                    logs_data = json.loads(res["text"])
                    threats = logs_data.get("threats", [])
                    
                    print(f"📊 Total threats in logs: {len(threats)}")
                    
                    # Analyze threat types
                    threat_types = {}
                    severity_counts = {"Critical": 0, "High": 0, "Medium": 0, "Low": 0}
                    
                    for threat in threats:
                        # Count threat types
                        threat_type = threat.get("threat_type", "Unknown")
                        threat_types[threat_type] = threat_types.get(threat_type, 0) + 1
                        
                        # Count severities
                        severity = threat.get("severity", "Low")
                        if severity in severity_counts:
                            severity_counts[severity] += 1
                    
                    print("\n🎯 Threat Analysis:")
                    print("   📈 Threat Types:")
                    for threat_type, count in threat_types.items():
                        print(f"      • {threat_type}: {count}")
                    
                    print("\n   ⚠️  Severity Distribution:")
                    for severity, count in severity_counts.items():
                        if count > 0:
                            print(f"      • {severity}: {count}")
                    
                    # Show critical threats that should trigger recovery
                    critical_threats = [threat for threat in threats if threat.get('severity') == 'Critical']
                    print(f"\n🚨 Critical threats (recovery triggers): {len(critical_threats)}")
                    
                    if critical_threats:
                        print("   Recent critical threats:")
                        for threat in critical_threats[-5:]:  # Show last 5
                            timestamp = threat.get('timestamp', 'Unknown')
                            threat_type = threat.get('threat_type', 'Unknown')
                            ip = threat.get('ip', 'Unknown')
                            print(f"      • {timestamp} - {threat_type} from {ip}")
                    
                    # Show recovery-related events
                    recovery_events = [threat for threat in threats if 'recovery' in threat.get('threat_type', '').lower()]
                    print(f"\n🔄 Recovery-related events: {len(recovery_events)}")
                    
                    if recovery_events:
                        print("   Recent recovery events:")
                        for event in recovery_events[-3:]:  # Show last 3
                            timestamp = event.get('timestamp', 'Unknown')
                            event_type = event.get('threat_type', 'Unknown')
                            print(f"      • {timestamp} - {event_type}")
                
                except json.JSONDecodeError:
                    print("❌ Cannot parse threat logs response")
            else:
                print("❌ Cannot fetch threat logs")
                print(f"   Status: {res.get('status')}")
                print(f"   Response: {res.get('text', 'No response')}")

    async def run_manual_only(self):
        """Run manual recovery only"""
        self.print_header("MANUAL RECOVERY ONLY")
        
        print("🎯 This will trigger manual recovery without sending threats")
        print("📋 Useful for testing recovery system independently\n")
        
        await self.trigger_manual_recovery()
        await asyncio.sleep(2)
        await self.check_recovery_status()
        await asyncio.sleep(1)
        await self.check_logs()

    async def run(self):
        """Run complete automated recovery demo"""
        self.print_header("COMPLETE AUTOMATED RECOVERY DEMO")
        
        print("🎯 This demo will trigger automated recovery through critical threats")
        print("📊 Check the ADAR dashboard to see recovery process in action")
        print("⚠️  This will trigger actual recovery processes\n")
        
        await self.demo_automated_recovery()
        await asyncio.sleep(3)
        
        await self.trigger_manual_recovery()
        await asyncio.sleep(2)
        
        await self.check_recovery_status()
        await asyncio.sleep(1)
        
        await self.check_logs()
        
        print("\n🎉 Automated recovery demo completed!")
        print("📈 Check dashboard at http://localhost:5173 for recovery logs")
        print("🔄 System should now be stabilized and secure")


def main():
    parser = argparse.ArgumentParser(description="ADAR Automated Recovery Module")
    parser.add_argument("--manual", action="store_true", 
                       help="Run manual recovery only (skip critical threats)")
    
    args = parser.parse_args()
    
    recovery_demo = RecoveryDemo()
    
    try:
        if args.manual:
            asyncio.run(recovery_demo.run_manual_only())
        else:
            asyncio.run(recovery_demo.run())
    except KeyboardInterrupt:
        print("\n⏹️  Recovery demo stopped by user")
        sys.exit(0)
    except Exception as e:
        print(f"❌ Error during recovery demo: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
