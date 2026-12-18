#!/usr/bin/env python3
"""
ADAR Attack Simulation Module
Simulates different types of attacks and normal traffic
"""

import asyncio
import aiohttp
import time
import sys
import argparse
from datetime import datetime


class AttackSimulator:

    def __init__(self):
        self.base_url = "http://localhost:5000/api"
        self.demo_site = "http://localhost:5174/"

    def print_header(self, title):
        print("\n" + "=" * 60)
        print(f"🚨 ADAR ATTACK SIMULATION: {title}")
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
            
            # Always attach site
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
        """Simulate normal user traffic"""
        self.print_step(1, "Normal Traffic")
        
        payloads = [
            {"eventType": "normal_request", "data": "User browsing the website"},
            {"eventType": "normal_request", "data": "Loading dashboard page"},
            {"eventType": "normal_request", "data": "API call for user data"},
            {"eventType": "normal_request", "data": "Fetching configuration"},
            {"eventType": "normal_request", "data": "User profile access"}
        ]
        
        async with aiohttp.ClientSession() as session:
            for i, p in enumerate(payloads):
                print(f"  Sending normal request {i+1}/{len(payloads)}")
                res = await self.send_request(session, "/logs/upload", "POST", p)
                print(f"  Request status: {res.get('status')}")
                await asyncio.sleep(0.5)
        
        print("✅ Normal traffic simulation completed")

    async def demo_ddos(self):
        """Simulate DDoS attack"""
        self.print_step(2, "DDoS Attack Simulation")
        
        payload = {
            "eventType": "ddos_attack",
            "data": "A" * 6000  # Large payload to simulate DDoS
        }
        
        print("  Launching 50 concurrent requests...")
        async with aiohttp.ClientSession() as session:
            tasks = []
            
            for i in range(50):
                tasks.append(self.send_request(session, "/logs/upload", "POST", payload))
            
            results = await asyncio.gather(*tasks)
            
            success = sum(1 for r in results if r.get("status") == 200)
            blocked = sum(1 for r in results if r.get("status") in [403, 429])
            errors = sum(1 for r in results if "error" in r)
            
            print(f"  Results: {success} successful, {blocked} blocked, {errors} errors")
        
        print("✅ DDoS attack simulation completed")

    async def demo_sql(self):
        """Simulate SQL injection attacks"""
        self.print_step(3, "SQL Injection Attacks")
        
        payloads = [
            {"eventType": "sql_injection", "data": "' OR 1=1 --"},
            {"eventType": "sql_injection", "data": "'; DROP TABLE users; --"},
            {"eventType": "sql_injection", "data": "UNION SELECT * FROM passwords"},
            {"eventType": "sql_injection", "data": "'; INSERT INTO admin VALUES ('hacker', 'pass'); --"},
            {"eventType": "sql_injection", "data": "' OR '1'='1' AND password LIKE '%' --"}
        ]
        
        async with aiohttp.ClientSession() as session:
            for i, p in enumerate(payloads):
                print(f"  SQL injection attempt {i+1}/{len(payloads)}: {p['data'][:30]}...")
                res = await self.send_request(session, "/logs/upload", "POST", p)
                print(f"  SQL test status: {res.get('status')}")
                await asyncio.sleep(0.5)
        
        print("✅ SQL injection attacks completed")

    async def demo_xss(self):
        """Simulate XSS attacks"""
        self.print_step(4, "XSS Attack Simulation")
        
        payloads = [
            {"eventType": "xss_attack", "data": "<script>alert('XSS')</script>"},
            {"eventType": "xss_attack", "data": "<img src=x onerror=alert(1)>"},
            {"eventType": "xss_attack", "data": "javascript:alert('XSS')"},
            {"eventType": "xss_attack", "data": "<svg onload=alert(1)>"},
            {"eventType": "xss_attack", "data": "'\"><script>alert(1)</script>"}
        ]
        
        async with aiohttp.ClientSession() as session:
            for i, p in enumerate(payloads):
                print(f"  XSS attempt {i+1}/{len(payloads)}: {p['data'][:30]}...")
                res = await self.send_request(session, "/logs/upload", "POST", p)
                print(f"  XSS status: {res.get('status')}")
                await asyncio.sleep(0.5)
        
        print("✅ XSS attack simulation completed")

    async def demo_anomaly(self):
        """Simulate anomaly detection scenarios"""
        self.print_step(5, "Anomaly Detection")
        
        payloads = [
            {"eventType": "normal_request", "data": "Regular user activity"},
            {"eventType": "anomaly", "data": "X" * 10000},  # Unusually large payload
            {"eventType": "normal_request", "data": "Normal API call"},
            {"eventType": "anomaly", "data": "Y" * 15000},  # Another anomaly
            {"eventType": "anomaly", "data": "Z" * 20000},  # Extreme anomaly
            {"eventType": "normal_request", "data": "Back to normal"}
        ]
        
        async with aiohttp.ClientSession() as session:
            for i, p in enumerate(payloads):
                anomaly_type = "ANOMALY" if "anomaly" in p["eventType"] else "NORMAL"
                data_preview = p["data"][:30] + "..." if len(p["data"]) > 30 else p["data"]
                print(f"  {anomaly_type} request {i+1}/{len(payloads)}: {data_preview}")
                
                res = await self.send_request(session, "/logs/upload", "POST", p)
                print(f"  Request status: {res.get('status')}")
                await asyncio.sleep(0.5)
        
        print("✅ Anomaly detection simulation completed")

    async def run_specific_attack(self, attack_type):
        """Run a specific attack type"""
        attack_methods = {
            "normal": self.demo_normal_traffic,
            "ddos": self.demo_ddos,
            "sql": self.demo_sql,
            "xss": self.demo_xss,
            "anomaly": self.demo_anomaly
        }
        
        if attack_type in attack_methods:
            self.print_header(f"SPECIFIC ATTACK: {attack_type.upper()}")
            await attack_methods[attack_type]()
        else:
            print(f"❌ Unknown attack type: {attack_type}")
            print(f"Available types: {', '.join(attack_methods.keys())}")

    async def run(self):
        """Run all attack simulations"""
        self.print_header("COMPLETE ATTACK SIMULATION")
        
        print("🎯 This simulation will generate various attack patterns")
        print("📊 Check the ADAR dashboard to see threat detection in action")
        print("⚠️  These are simulated attacks for demonstration purposes\n")
        
        await self.demo_normal_traffic()
        await asyncio.sleep(2)
        
        await self.demo_ddos()
        await asyncio.sleep(2)
        
        await self.demo_sql()
        await asyncio.sleep(2)
        
        await self.demo_xss()
        await asyncio.sleep(2)
        
        await self.demo_anomaly()
        
        print("\n🎉 All attack simulations completed!")
        print("📈 Check dashboard at http://localhost:5173 for threat logs")
        print("🔄 Next step: Run automated recovery module")


def main():
    parser = argparse.ArgumentParser(description="ADAR Attack Simulation Module")
    parser.add_argument("--type", choices=["normal", "ddos", "sql", "xss", "anomaly"], 
                       help="Run specific attack type only")
    
    args = parser.parse_args()
    
    simulator = AttackSimulator()
    
    try:
        if args.type:
            asyncio.run(simulator.run_specific_attack(args.type))
        else:
            asyncio.run(simulator.run())
    except KeyboardInterrupt:
        print("\n⏹️  Attack simulation stopped by user")
        sys.exit(0)
    except Exception as e:
        print(f"❌ Error during attack simulation: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
