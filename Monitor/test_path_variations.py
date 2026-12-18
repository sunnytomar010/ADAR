#!/usr/bin/env python3
"""
Test path matching with various path formats
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), 'server'))

async def test_path_variations():
    """Test path matching with different path formats"""
    from server.advanced_detection import get_site_id_from_path
    from server.database import connect_to_mongo, close_mongo_connection
    
    # Connect and load mappings
    await connect_to_mongo()
    from server.database import db
    threat_logs_collection = db["threat_logs"]
    from server.advanced_detection import load_project_ids_from_db
    await load_project_ids_from_db(threat_logs_collection)
    
    # Test various path formats that might occur during file monitoring
    test_paths = [
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/backend/server.js",  # Exact match
        "E:\\Work Space\\Interniship\\RealProject\\ShreeKalpa\\backend\\server.js",  # Windows backslashes
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/frontend/src/App.jsx",  # Different subdirectory
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/package.json",  # Root level file
        "/some/other/path/ShreeKalpa/config.js",  # Fuzzy match via project name
        "D:\\WorkSpace\\ADAR\\frontend\\src\\App.jsx",  # Different project entirely
    ]
    
    print("� Testing path variations:\n")
    for path in test_paths:
        site_id = get_site_id_from_path(path)
        status = "✅" if site_id else "❌"
        print(f"{status} {path}")
        print(f"   -> Site ID: {site_id}")
        print()
    
    await close_mongo_connection()

if __name__ == "__main__":
    import asyncio
    asyncio.run(test_path_variations())
