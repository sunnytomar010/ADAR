#!/usr/bin/env python3
"""
Test API endpoints to verify authentication
"""

import asyncio
import aiohttp
import json

async def test_endpoints():
    base_url = "http://localhost:5000/api"
    api_key = "adar-test-key-123"
    
    headers = {
        "Content-Type": "application/json",
        "X-API-Key": api_key
    }
    
    endpoints_to_test = [
        ("/logs/threats", "GET"),
        ("/recovery/status", "GET"),
        ("/logs/upload", "POST", {"eventType": "test", "data": "test", "site": "http://localhost:5173/"}),
        ("/monitor", "POST", {"eventType": "test", "data": "test", "site": "http://localhost:5173/"})
    ]
    
    async with aiohttp.ClientSession() as session:
        print("🔍 Testing API endpoints...")
        
        for endpoint_data in endpoints_to_test:
            if len(endpoint_data) == 2:
                endpoint, method = endpoint_data
                data = None
            else:
                endpoint, method, data = endpoint_data
            
            url = f"{base_url}{endpoint}"
            
            try:
                if method == "GET":
                    async with session.get(url, headers=headers) as response:
                        status = response.status
                        text = await response.text()
                else:
                    async with session.post(url, json=data, headers=headers) as response:
                        status = response.status
                        text = await response.text()
                
                print(f"  {method} {endpoint}: {status}")
                if status != 200:
                    print(f"    Error: {text[:100]}...")
                
            except Exception as e:
                print(f"  {method} {endpoint}: ERROR - {e}")

if __name__ == "__main__":
    asyncio.run(test_endpoints())
