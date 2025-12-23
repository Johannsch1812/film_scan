#!/usr/bin/env python3
"""
Test script to connect MindDB to PostgreSQL database
"""
import sys
import os

# Add webportal to path (go up from scripts/ to webportal/)
webportal_path = os.path.dirname(os.path.dirname(os.path.dirname(__file__)))
sys.path.insert(0, webportal_path)

from utils.mindsdb_client import MindsDBClient, test_connection

if __name__ == '__main__':
    print("=" * 60)
    print("Testing MindDB Connection to PostgreSQL")
    print("=" * 60)
    print()
    
    success = test_connection()
    
    print()
    if success:
        print("✓ All tests passed! MindDB is ready to use.")
        print()
        print("Next steps:")
        print("1. MindDB is running on http://localhost:47334")
        print("2. Database 'astrodb' is connected")
        print("3. You can now integrate with the web portal")
    else:
        print("✗ Some tests failed. Check the errors above.")
        sys.exit(1)

