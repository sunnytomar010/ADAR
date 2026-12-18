#!/usr/bin/env python3
"""
Test with the correct project path
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), 'server'))

async def test_correct_path():
    """Test with the exact project path from database"""
    from server.advanced_detection import get_site_id_from_path, is_recovering
    from server.database import connect_to_mongo, close_mongo_connection
    
    # Connect and load mappings
    await connect_to_mongo()
    from server.database import db
    threat_logs_collection = db["threat_logs"]
    from server.advanced_detection import load_project_ids_from_db
    await load_project_ids_from_db(threat_logs_collection)
    
    # Test with the exact project path from database
    exact_path = "E:/Work Space/Interniship/RealProject/ShreeKalpa/backend/server.js"
    
    print(f"Testing exact path: {exact_path}")
    site_id = get_site_id_from_path(exact_path)
    print(f"Extracted site ID: {site_id}")
    
    if site_id:
        recovering = is_recovering(site_id)
        print(f"Recovery state for {site_id}: {recovering}")
    else:
        print("No site ID found - this is the problem!")
    
    await close_mongo_connection()

if __name__ == "__main__":
    import asyncio
    asyncio.run(test_correct_path())
