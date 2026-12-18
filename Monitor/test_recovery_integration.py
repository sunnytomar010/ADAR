#!/usr/bin/env python3
"""
Comprehensive test to verify recovery state integration
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), 'server'))

async def test_recovery_integration():
    """Test the complete recovery state integration"""
    from server.advanced_detection import get_site_id_from_path, is_recovering, should_ignore_file, is_duplicate_event
    from server.database import connect_to_mongo, close_mongo_connection
    
    # Connect and load mappings
    await connect_to_mongo()
    from server.database import db
    threat_logs_collection = db["threat_logs"]
    from server.advanced_detection import load_project_ids_from_db
    await load_project_ids_from_db(threat_logs_collection)
    
    print("🧪 Testing Recovery State Integration\n")
    
    # Test 1: Site ID extraction for project files
    print("1️⃣ Site ID Extraction Test:")
    project_files = [
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/backend/server.js",
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/frontend/src/App.jsx",
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/.env",
    ]
    
    for file_path in project_files:
        site_id = get_site_id_from_path(file_path)
        status = "✅" if site_id else "❌"
        print(f"   {status} {file_path} -> {site_id}")
    
    # Test 2: Recovery state checking
    print("\n2️⃣ Recovery State Test:")
    site_id = "69f4afbb89bf095ccfbbea9e"  # ShreeKalpa project
    recovering = is_recovering(site_id)
    print(f"   Site {site_id} recovery state: {recovering}")
    
    # Test 3: Backup file filtering
    print("\n3️⃣ Backup File Filtering Test:")
    test_files = [
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/.env.backup",
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/backup.zip",
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/config.bak",
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/server.js",
        "E:/Work Space/Interniship/RealProject/ShreeKalpa/.~temp.txt",
    ]
    
    for file_path in test_files:
        should_ignore = should_ignore_file(file_path)
        status = "🚫" if should_ignore else "✅"
        print(f"   {status} {os.path.basename(file_path)} -> {'IGNORED' if should_ignore else 'ALLOWED'}")
    
    # Test 4: Duplicate event prevention
    print("\n4️⃣ Duplicate Event Prevention Test:")
    test_file = "E:/Work Space/Interniship/RealProject/ShreeKalpa/test.txt"
    
    first_check = is_duplicate_event(test_file)
    second_check = is_duplicate_event(test_file)
    
    print(f"   First event check: {first_check} (should be False)")
    print(f"   Second event check: {second_check} (should be True)")
    
    # Test 5: Complete workflow simulation
    print("\n5️⃣ Complete Workflow Simulation:")
    print("   Simulating file event during recovery...")
    
    event_file = "E:/Work Space/Interniship/RealProject/ShreeKalpa/backend/server.js"
    
    # Step 1: Get site ID
    event_site_id = get_site_id_from_path(event_file)
    print(f"   📍 Site ID: {event_site_id}")
    
    # Step 2: Check if should ignore file
    ignore_file = should_ignore_file(event_file)
    print(f"   🚫 Should ignore file: {ignore_file}")
    
    # Step 3: Check duplicate
    is_dup = is_duplicate_event(event_file)
    print(f"   🔄 Is duplicate: {is_dup}")
    
    # Step 4: Check recovery state
    if event_site_id:
        recovery_state = is_recovering(event_site_id)
        print(f"   🔄 Recovery state: {recovery_state}")
        
        # Final decision
        if ignore_file or is_dup or recovery_state:
            print("   🛡️ EVENT BLOCKED (backup file OR duplicate OR recovering)")
        else:
            print("   ⚠️ EVENT WOULD BE LOGGED (real threat)")
    else:
        print("   ❌ No site ID found - event would be ignored")
    
    await close_mongo_connection()
    
    print("\n✅ Recovery integration test completed!")

if __name__ == "__main__":
    import asyncio
    asyncio.run(test_recovery_integration())
