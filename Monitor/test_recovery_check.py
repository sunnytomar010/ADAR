#!/usr/bin/env python3
"""
Test script to verify recovery state checking functionality
"""

import sys
import os
sys.path.append(os.path.join(os.path.dirname(__file__), 'server'))

from server.advanced_detection import is_recovering, should_ignore_file, is_duplicate_event

def test_recovery_check():
    """Test recovery state checking"""
    print("Testing recovery state checking...")
    
    # Test with a sample site ID
    site_id = "507f1f77bcf86cd799439011"  # Sample MongoDB ObjectId
    
    try:
        recovering = is_recovering(site_id)
        print(f"✅ Recovery check for site {site_id}: {recovering}")
        return True
    except Exception as e:
        print(f"❌ Recovery check failed: {e}")
        return False

def test_backup_file_filtering():
    """Test backup file filtering"""
    print("\nTesting backup file filtering...")
    
    test_files = [
        "/path/to/.env.backup",
        "/path/to/backup.zip", 
        "/path/to/config.bak",
        "/path/to/normal.js",
        "/path/to/.~temp.txt",
        "/path/to/temp~"
    ]
    
    expected_results = [True, True, True, False, True, True]
    
    for file_path, expected in zip(test_files, expected_results):
        result = should_ignore_file(file_path)
        status = "✅" if result == expected else "❌"
        print(f"{status} {file_path} -> {result} (expected: {expected})")

def test_duplicate_prevention():
    """Test duplicate event prevention"""
    print("\nTesting duplicate event prevention...")
    
    file_path = "/test/path/file.txt"
    
    # First call should return False (not duplicate)
    first_call = is_duplicate_event(file_path)
    print(f"First call: {first_call} (should be False)")
    
    # Immediate second call should return True (duplicate)
    second_call = is_duplicate_event(file_path)
    print(f"Second call: {second_call} (should be True)")
    
    # Wait 2 seconds and call again should return False
    import time
    time.sleep(2)
    third_call = is_duplicate_event(file_path)
    print(f"Third call (after 2s): {third_call} (should be False)")

if __name__ == "__main__":
    print("🧪 Testing Monitor Recovery State Integration\n")
    
    # Test all functionality
    test_recovery_check()
    test_backup_file_filtering() 
    test_duplicate_prevention()
    
    print("\n✅ All tests completed!")
