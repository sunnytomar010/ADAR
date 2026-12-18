#!/usr/bin/env python3
"""
Check the Monitor service directly for latest threats
"""

import requests
import json
from datetime import datetime

def check_monitor_threats():
    print("🔍 Checking Monitor service for latest threats...")
    
    try:
        # Get threats from Monitor service
        response = requests.get("http://localhost:8000/api/reports/threat-stats", timeout=10)
        
        if response.status_code == 200:
            stats = response.json()
            print(f"📊 Monitor stats: {stats}")
            
            # Try to get recent threats
            response = requests.get("http://localhost:8000/api/test/threat-logs", timeout=10)
            if response.status_code == 200:
                threats = response.json()
                print(f"📋 Found {len(threats)} threat logs in Monitor")
                
                # Show latest threat
                if threats:
                    latest = threats[0]
                    print(f"\n--- Latest Threat ---")
                    print(f"Type: {latest.get('threat_type', 'Unknown')}")
                    print(f"Severity: {latest.get('severity', 'Unknown')}")
                    timestamp = latest.get('timestamp', 'Unknown')
                    print(f"Raw Timestamp: {timestamp}")
                    
                    # Parse and display in IST
                    if timestamp and timestamp != 'Unknown':
                        try:
                            dt = datetime.fromisoformat(timestamp.replace('Z', '+00:00'))
                            ist_time = dt.strftime('%d %b %Y, %I:%M:%S %p IST')
                            print(f"IST Time: {ist_time}")
                            
                            if '25 Apr 2026' in ist_time:
                                print("✅ Correct date (25 Apr 2026)")
                            else:
                                print(f"❌ Wrong date (should be 25 Apr 2026)")
                                
                        except Exception as e:
                            print(f"❌ Error parsing timestamp: {e}")
                else:
                    print("❌ No threats found in Monitor")
            else:
                print(f"❌ Failed to get Monitor threats: {response.status_code}")
                
        else:
            print(f"❌ Failed to get Monitor stats: {response.status_code}")
            
    except Exception as e:
        print(f"❌ Error: {e}")

if __name__ == "__main__":
    check_monitor_threats()
