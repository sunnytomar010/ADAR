#!/usr/bin/env python3
"""
Debug script to check monitor's project mapping and recovery state
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), 'server'))

async def debug_monitor():
    """Debug monitor configuration"""
    from server.advanced_detection import PROJECTS, get_site_id_from_path, is_recovering
    from server.database import connect_to_mongo, close_mongo_connection
    
    print("🔍 Monitor Debug Information\n")
    
    # Connect to database
    await connect_to_mongo()
    from server.database import client, db
    threat_logs_collection = db["threat_logs"]
    
    # Load project mappings
    from server.advanced_detection import load_project_ids_from_db
    await load_project_ids_from_db(threat_logs_collection)
    
    print(f"📋 PROJECTS mapping loaded: {len(PROJECTS)} entries")
    for project_path, site_id in PROJECTS.items():
        print(f"  {project_path} -> {site_id}")
    
    # Test site ID extraction
    test_paths = [
        "E:\\Work Space\\Interniship\\RealProject\\ShreeKalpa\\backend\\server.js",
        "D:\\WorkSpace\\ADAR\\frontend\\src\\App.jsx",
        "/var/www/html/index.html",
        "C:\\temp\\test.txt"
    ]
    
    print("\n🎯 Site ID extraction tests:")
    for path in test_paths:
        site_id = get_site_id_from_path(path)
        print(f"  {path} -> {site_id}")
        
        # Test recovery state if site ID found
        if site_id:
            recovering = is_recovering(site_id)
            print(f"    Recovery state: {recovering}")
    
    # Check database directly for sites
    print("\n🗄️ Sites in database:")
    sites_collection = db["sites"]
    cursor = sites_collection.find({})
    async for site in cursor:
        print(f"  Name: {site.get('name', 'N/A')}")
        print(f"  Site: {site.get('site', 'N/A')}")
        print(f"  ProjectPath: {site.get('projectPath', 'N/A')}")
        print(f"  ID: {site.get('_id')}")
        print("---")
    
    await close_mongo_connection()

if __name__ == "__main__":
    import asyncio
    asyncio.run(debug_monitor())
