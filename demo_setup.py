#!/usr/bin/env python3
"""
ADAR Demo Setup Script - Main Controller
Orchestrates attack simulations and automated recovery modules
"""

import asyncio
import aiohttp
import time
import sys
import json
import subprocess
from datetime import datetime


class ADARDemo:

    def __init__(self):
        self.base_url = "http://localhost:5000/api"
        self.frontend_url = "http://localhost:5173"
        self.demo_site = "http://localhost:5178/"

    def print_header(self, title):
        print("\n" + "=" * 60)
        print(f"🛡️ ADAR DEMO: {title}")
        print("=" * 60)

    def print_step(self, step, description):
        print(f"\n📍 Step {step}: {description}")
        print("-" * 40)

    async def check_service_health(self, url, name):

        try:
            async with aiohttp.ClientSession() as session:
                async with session.get(f"{url}/health") as response:

                    if response.status == 200:
                        print(f"✅ {name} is healthy")
                        return True
                    else:
                        print(f"❌ {name} returned {response.status}")
                        return False

        except Exception as e:
            print(f"❌ {name} not reachable: {e}")
            return False

    async def wait_for_services(self):

        self.print_header("Service Health Check")

        services = [
            (self.base_url, "Backend"),
            (self.frontend_url, "Frontend")
        ]

        attempts = 0

        while attempts < 20:

            all_ok = True

            for url, name in services:
                if not await self.check_service_health(url, name):
                    all_ok = False

            if all_ok:
                print("🎉 All services ready")
                return True

            attempts += 1
            print("⏳ Waiting for services...")
            await asyncio.sleep(2)

        return False

    async def send_request(self, session, endpoint, method="POST", data=None):

        url = f"{self.base_url}{endpoint}"

        try:

            if data is None:
                data = {}

            # 🔧 Always attach site
            if "site" not in data:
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

    async def demo_normal_traffic(self):

        self.print_step(1, "Normal Traffic")

        payloads = [
            {"eventType": "normal_request", "data": "User browsing"},
            {"eventType": "normal_request", "data": "Loading dashboard"},
            {"eventType": "normal_request", "data": "API fetch"}
        ]

        async with aiohttp.ClientSession() as session:

            for p in payloads:

                res = await self.send_request(session, "/logs/upload", "POST", p)

                print("Request status:", res.get("status"))

                await asyncio.sleep(0.5)

        print("✅ Normal traffic complete")

    async def demo_ddos(self):

        self.print_step(2, "DDoS Attack Simulation")

        payload = {
            "eventType": "ddos_attack",
            "data": "A" * 6000
        }

        async with aiohttp.ClientSession() as session:

            tasks = []

            for _ in range(50):
                tasks.append(self.send_request(session, "/logs/upload", "POST", payload))

            results = await asyncio.gather(*tasks)

            success = sum(1 for r in results if r.get("status") == 200)
            blocked = sum(1 for r in results if r.get("status") in [403, 429])

            print("Successful:", success)
            print("Blocked:", blocked)

    async def demo_sql(self):

        self.print_step(3, "SQL Injection")

        payloads = [
            {"eventType": "sql_injection", "data": "' OR 1=1 --"},
            {"eventType": "sql_injection", "data": "'; DROP TABLE users; --"},
            {"eventType": "sql_injection", "data": "UNION SELECT * FROM passwords"}
        ]

        async with aiohttp.ClientSession() as session:

            for p in payloads:

                res = await self.send_request(session, "/logs/upload", "POST", p)

                print("SQL test status:", res.get("status"))

                await asyncio.sleep(0.5)

    async def demo_xss(self):

        self.print_step(4, "XSS Attack")

        payloads = [
            {"eventType": "xss_attack", "data": "<script>alert(1)</script>"},
            {"eventType": "xss_attack", "data": "<img src=x onerror=alert(1)>"},
            {"eventType": "xss_attack", "data": "javascript:alert(1)"}
        ]

        async with aiohttp.ClientSession() as session:

            for p in payloads:

                res = await self.send_request(session, "/logs/upload", "POST", p)

                print("XSS status:", res.get("status"))

                await asyncio.sleep(0.5)

    async def demo_anomaly(self):

        self.print_step(5, "Anomaly Detection")

        payloads = [
            {"eventType": "normal_request", "data": "hello"},
            {"eventType": "anomaly", "data": "X" * 10000},
            {"eventType": "normal_request", "data": "hello"},
            {"eventType": "anomaly", "data": "Y" * 15000}
        ]

        async with aiohttp.ClientSession() as session:

            for p in payloads:

                res = await self.send_request(session, "/logs/upload", "POST", p)

                print("Anomaly test:", res.get("status"))

                await asyncio.sleep(0.5)

    async def demo_automated_recovery(self):

        self.print_step(6, "Automated Recovery Trigger")

        # Send critical threats that should trigger automated recovery
        critical_payloads = [
            {
                "eventType": "critical_sql_injection", 
                "data": "'; DROP TABLE users; --",
                "severity": "Critical",
                "threat_type": "SQL Injection"
            },
            {
                "eventType": "file_tampering", 
                "data": "/etc/passwd modification detected",
                "severity": "Critical", 
                "threat_type": "File Tampering"
            },
            {
                "eventType": "database_attack", 
                "data": "MongoDB injection attempt with admin privileges",
                "severity": "Critical",
                "threat_type": "Database Attack"
            },
            {
                "eventType": "system_compromise", 
                "data": "Root access attempt detected",
                "severity": "Critical",
                "threat_type": "System Compromise"
            }
        ]

        async with aiohttp.ClientSession() as session:

            for i, payload in enumerate(critical_payloads):
                print(f"Sending critical threat {i+1}/{len(critical_payloads)}: {payload['threat_type']}")
                
                # Send to monitor endpoint for threat detection
                res = await self.send_request(session, "/monitor", "POST", payload)
                print(f"Critical threat status: {res.get('status')}")
                
                await asyncio.sleep(1)  # Small delay between threats

        print("✅ Critical threats sent - Automated recovery should be triggered")
        await asyncio.sleep(5)  # Wait for recovery to initiate

    async def trigger_manual_recovery(self):

        self.print_step(7, "Manual Recovery Trigger")

        async with aiohttp.ClientSession() as session:

            # Trigger manual recovery for testing using demo site URL
            manual_payload = {
                "siteId": self.demo_site,
                "reason": "Manual recovery test for demo",
                "trigger": "manual_demo"
            }

            print("Triggering manual recovery for testing...")
            res = await self.send_request(session, "/recovery/trigger", "POST", manual_payload)
            
            if res.get("status") == 200:
                try:
                    result = json.loads(res["text"])
                    print("✅ Manual recovery triggered successfully!")
                    print(f"  Recovery ID: {result.get('requestId', 'Unknown')}")
                    print(f"  Status: {result.get('status', 'Unknown')}")
                except:
                    print("Manual recovery triggered (response parsing failed)")
            else:
                print(f"❌ Manual recovery trigger failed: {res.get('status')}")
                print(f"Response: {res.get('text', 'No response')}")

            await asyncio.sleep(3)  # Wait for recovery to process

    async def check_recovery_status(self):

        self.print_step(8, "Recovery Status Check")

        async with aiohttp.ClientSession() as session:

            # Check recovery service status
            res = await self.send_request(session, "/recovery/status", "GET")
            
            if res.get("status") == 200:
                try:
                    recovery_data = json.loads(res["text"])
                    print("Recovery Service Status:")
                    print(f"  Is Recovering: {recovery_data.get('isRecovering', 'Unknown')}")
                    print(f"  Last Recovery: {recovery_data.get('lastRecoveryTime', 'Never')}")
                    print(f"  Recovery History: {len(recovery_data.get('recoveryHistory', []))} events")
                    
                    # Show recent recovery events
                    history = recovery_data.get('recoveryHistory', [])
                    if history:
                        print("\nRecent Recovery Events:")
                        for event in history[-3:]:  # Show last 3 events
                            print(f"  - {event.get('timestamp', 'Unknown')}: {event.get('trigger', 'Unknown')} ({event.get('success', 'Unknown')})")
                except:
                    print("Cannot parse recovery status")
            else:
                print("Recovery service not reachable")

    async def check_logs(self):

        self.print_step(9, "Threat Logs")

        async with aiohttp.ClientSession() as session:

            res = await self.send_request(session, "/logs/threats", "GET")

            if res.get("status") == 200:

                try:

                    logs = json.loads(res["text"])

                    print("Total threats:", len(logs))

                    # Show critical threats that should trigger recovery
                    critical_threats = [log for log in logs if log.get('severity') == 'Critical']
                    print("Critical threats:", len(critical_threats))

                    for log in logs[:5]:

                        print(
                            log.get("timestamp"),
                            log.get("threat_type", 'Unknown'),
                            log.get("severity", 'Unknown')
                        )

                except:
                    print("Cannot parse logs")

    async def run_demo(self):

        self.print_header("ADAR SECURITY DEMO")

        if not await self.wait_for_services():
            print("Services not ready")
            return

        await self.demo_normal_traffic()
        await asyncio.sleep(2)

        await self.demo_ddos()
        await asyncio.sleep(2)

        await self.demo_sql()
        await asyncio.sleep(2)

        await self.demo_xss()
        await asyncio.sleep(2)

        await self.demo_anomaly()
        await asyncio.sleep(2)

        await self.demo_automated_recovery()
        await asyncio.sleep(3)

        await self.trigger_manual_recovery()
        await asyncio.sleep(2)

        await self.check_recovery_status()
        await asyncio.sleep(2)

        await self.check_logs()

        print("\n🎉 Demo finished")
        print("Dashboard:", self.frontend_url)


def main():

    demo = ADARDemo()

    try:
        asyncio.run(demo.run_demo())

    except KeyboardInterrupt:
        print("Stopped by user")
        sys.exit(0)


if __name__ == "__main__":
    main()