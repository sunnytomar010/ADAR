import os
import time
import logging
from typing import Dict, Optional, Any
from datetime import datetime, timedelta

import asyncio

try:
    import httpx
except Exception:
    httpx = None

# Configuration
GEO_PROVIDER = os.getenv("GEO_PROVIDER", "ipapi").lower()
GEO_TIMEOUT = float(os.getenv("GEO_TIMEOUT", "2.5"))
ENABLE_GEO_LOOKUP = os.getenv("ENABLE_GEO_LOOKUP", "true").lower() == "true"
CACHE_TTL_SECONDS = int(os.getenv("GEO_CACHE_TTL", "3600"))  # 1 hour default

# Localhost IPs to skip
LOCALHOST_IPS = {
    "127.0.0.1",
    "localhost", 
    "::1",
    "0.0.0.0"
}

# In-memory cache for IP geolocation
ip_cache = {}

logger = logging.getLogger(__name__)


def is_localhost(ip: str) -> bool:
    """Check if IP is localhost/local network"""
    return ip.lower() in LOCALHOST_IPS


def get_cached_geo(ip: str) -> Optional[Dict[str, Any]]:
    """Get geolocation data from cache if valid"""
    if ip in ip_cache:
        cache_entry = ip_cache[ip]
        if time.time() - cache_entry["timestamp"] < CACHE_TTL_SECONDS:
            logger.info(f"Geo lookup cache hit for IP: {ip}")
            return cache_entry["data"]
        else:
            # Cache expired, remove it
            del ip_cache[ip]
    return None


def cache_geo_data(ip: str, data: Dict[str, Any]) -> None:
    """Cache geolocation data with timestamp"""
    ip_cache[ip] = {
        "data": data,
        "timestamp": time.time()
    }


async def get_ip_info(ip: str) -> Optional[Dict[str, Any]]:
    """
    Get IP geolocation information with caching and error handling.
    
    Args:
        ip: IP address to lookup
        
    Returns:
        Dict with geolocation data or None if lookup fails
    """
    # Check if geolocation is disabled
    if not ENABLE_GEO_LOOKUP:
        logger.info("Geo lookup disabled via environment variable")
        return {}
    
    # Skip localhost IPs
    if is_localhost(ip):
        logger.info(f"Geo lookup skipped for localhost: {ip}")
        return {
            "country": "Local",
            "city": "Localhost",
            "country_name": "Local",
            "is_local": True
        }
    
    # Check cache first
    cached_data = get_cached_geo(ip)
    if cached_data:
        return cached_data
    
    # Check if httpx is available
    if httpx is None:
        logger.warning("httpx not available, skipping geo lookup")
        return {}
    
    try:
        url = f"https://ipapi.co/{ip}/json/"
        logger.info(f"Geo lookup request for IP: {ip}")
        
        async with httpx.AsyncClient(timeout=GEO_TIMEOUT) as client:
            response = await client.get(url)
            
            if response.status_code == 429:
                logger.warning(f"Geo lookup failed: 429 rate limit for IP: {ip}")
                return {}
            elif response.status_code != 200:
                logger.warning(f"Geo lookup failed: HTTP {response.status_code} for IP: {ip}")
                return {}
            
            # Parse JSON response safely
            try:
                geo_data = response.json()
            except Exception as e:
                logger.error(f"Geo lookup failed: Invalid JSON response for IP: {ip} - {e}")
                return {}
            
            # Validate response data
            if not geo_data or not isinstance(geo_data, dict):
                logger.warning(f"Geo lookup failed: Empty or invalid response for IP: {ip}")
                return {}
            
            # Cache the successful response
            cache_geo_data(ip, geo_data)
            logger.info(f"Geo lookup success for IP: {ip}")
            
            return geo_data
            
    except asyncio.TimeoutError:
        logger.warning(f"Geo lookup failed: Timeout for IP: {ip}")
        return {}
    except Exception as e:
        logger.error(f"Geo lookup failed: Unexpected error for IP: {ip} - {e}")
        return {}


async def get_geo_location(ip: str) -> Optional[str]:
    """
    Return a simple 'City, Country' string or None.
    Uses ipapi.co JSON by default if httpx is available. Safe fallbacks.
    
    Args:
        ip: IP address to lookup
        
    Returns:
        Formatted location string or None
    """
    try:
        geo_data = await get_ip_info(ip)
        
        if not geo_data:
            return None
        
        # Handle localhost case
        if geo_data.get("is_local"):
            return "Localhost, Local"
        
        # Extract location data safely
        city = (geo_data.get("city") or "").strip()
        country = (geo_data.get("country_name") or "").strip()
        
        parts = [p for p in [city, country] if p]
        return ", ".join(parts) if parts else None
        
    except Exception as e:
        logger.error(f"Error formatting geo location for IP {ip}: {e}")
        return None


async def get_geo_location_structured(ip: str) -> Dict[str, Any]:
    """
    Return structured geolocation data for enhanced threat detection.
    
    Args:
        ip: IP address to lookup
        
    Returns:
        Dict with structured location information
    """
    try:
        geo_data = await get_ip_info(ip)
        
        if not geo_data:
            return {}
        
        # Handle localhost case
        if geo_data.get("is_local"):
            return {
                "country": "Local",
                "city": "Localhost",
                "country_name": "Local",
                "region": "Local",
                "latitude": None,
                "longitude": None,
                "is_local": True
            }
        
        return {
            "country": geo_data.get("country"),
            "city": geo_data.get("city"),
            "country_name": geo_data.get("country_name"),
            "region": geo_data.get("region"),
            "latitude": geo_data.get("latitude"),
            "longitude": geo_data.get("longitude"),
            "is_local": False
        }
        
    except Exception as e:
        logger.error(f"Error getting structured geo location for IP {ip}: {e}")
        return {}


def clear_geo_cache() -> None:
    """Clear the geolocation cache"""
    global ip_cache
    ip_cache.clear()
    logger.info("Geo lookup cache cleared")


def get_cache_stats() -> Dict[str, Any]:
    """Get cache statistics"""
    current_time = time.time()
    valid_entries = 0
    expired_entries = 0
    
    for ip, entry in ip_cache.items():
        if current_time - entry["timestamp"] < CACHE_TTL_SECONDS:
            valid_entries += 1
        else:
            expired_entries += 1
    
    return {
        "total_entries": len(ip_cache),
        "valid_entries": valid_entries,
        "expired_entries": expired_entries,
        "cache_ttl_seconds": CACHE_TTL_SECONDS
    }
