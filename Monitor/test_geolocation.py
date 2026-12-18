#!/usr/bin/env python3
"""
Test script for the improved geolocation system in ADAR Monitor.
This script demonstrates the fault-tolerant geolocation functionality.
"""

import asyncio
import sys
import os

# Add the server directory to Python path
sys.path.append(os.path.join(os.path.dirname(__file__), 'server'))

from geo_enrichment import (
    get_ip_info, 
    get_geo_location, 
    get_geo_location_structured,
    clear_geo_cache,
    get_cache_stats,
    is_localhost
)

async def test_geolocation():
    """Test the improved geolocation system"""
    
    print("=== ADAR Monitor Geolocation System Test ===\n")
    
    # Test 1: Localhost handling
    print("1. Testing localhost handling...")
    localhost_ips = ["127.0.0.1", "localhost", "::1", "0.0.0.0"]
    
    for ip in localhost_ips:
        print(f"Testing {ip}:")
        print(f"  is_localhost: {is_localhost(ip)}")
        
        geo_info = await get_ip_info(ip)
        print(f"  get_ip_info: {geo_info}")
        
        geo_loc = await get_geo_location(ip)
        print(f"  get_geo_location: {geo_loc}")
        
        geo_structured = await get_geo_location_structured(ip)
        print(f"  get_geo_location_structured: {geo_structured}")
        print()
    
    # Test 2: Cache functionality
    print("2. Testing cache functionality...")
    test_ip = "8.8.8.8"  # Google DNS
    
    # Clear cache first
    clear_geo_cache()
    print(f"Cache cleared. Stats: {get_cache_stats()}")
    
    # First lookup (should hit API)
    print(f"\nFirst lookup for {test_ip}:")
    geo_info1 = await get_ip_info(test_ip)
    print(f"Result: {geo_info1}")
    print(f"Cache stats after first lookup: {get_cache_stats()}")
    
    # Second lookup (should hit cache)
    print(f"\nSecond lookup for {test_ip} (should be cached):")
    geo_info2 = await get_ip_info(test_ip)
    print(f"Result: {geo_info2}")
    print(f"Cache stats after second lookup: {get_cache_stats()}")
    
    # Test 3: Error handling
    print("\n3. Testing error handling...")
    invalid_ips = ["invalid_ip", "999.999.999.999", ""]
    
    for ip in invalid_ips:
        print(f"Testing invalid IP '{ip}':")
        try:
            geo_info = await get_ip_info(ip)
            print(f"  Result: {geo_info}")
        except Exception as e:
            print(f"  Error: {e}")
    
    # Test 4: Environment toggle test
    print("\n4. Testing environment toggle...")
    original_setting = os.getenv("ENABLE_GEO_LOOKUP", "true")
    
    # Disable geolocation
    os.environ["ENABLE_GEO_LOOKUP"] = "false"
    print("Geolocation disabled via environment")
    geo_info = await get_ip_info(test_ip)
    print(f"Result with geolocation disabled: {geo_info}")
    
    # Re-enable geolocation
    os.environ["ENABLE_GEO_LOOKUP"] = original_setting
    print("Geolocation re-enabled")
    
    print("\n=== Test Complete ===")
    print("\nKey improvements demonstrated:")
    print("1. Localhost IPs are handled without API calls")
    print("2. Caching prevents repeated API calls")
    print("3. Error handling prevents crashes")
    print("4. Environment toggle allows disabling")
    print("5. Structured data provides rich information")
    print("6. Fault-tolerant design ensures service stability")

if __name__ == "__main__":
    asyncio.run(test_geolocation())
