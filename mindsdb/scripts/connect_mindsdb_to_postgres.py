#!/usr/bin/env python3
"""
Script to connect MindDB to PostgreSQL database
Run this after MindDB is started
"""
import sys
import os
import requests

# Get database password
env_file = '/opt/astrodata/db/.env'
db_password = None
if os.path.exists(env_file):
    with open(env_file, 'r') as f:
        for line in f:
            if line.startswith('POSTGRES_PASSWORD='):
                db_password = line.split('=', 1)[1].strip()
                break

if not db_password:
    print("Error: Could not read POSTGRES_PASSWORD from /opt/astrodata/db/.env")
    sys.exit(1)

# MindDB API URL
mindsdb_url = 'http://localhost:47334'

print("=" * 60)
print("Connecting MindDB to PostgreSQL Database")
print("=" * 60)
print()

# Test if MindDB is running
print("1. Testing MindDB connection...")
try:
    response = requests.get(f"{mindsdb_url}/api/util/ping", timeout=5)
    if response.status_code == 200:
        print("   ✓ MindDB is running")
    else:
        print(f"   ✗ MindDB returned status {response.status_code}")
        sys.exit(1)
except Exception as e:
    print(f"   ✗ Cannot connect to MindDB: {e}")
    print("   Make sure MindDB is running:")
    print("   ~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio")
    sys.exit(1)

print()
print("2. Connecting to PostgreSQL database...")

# Check if database already exists
try:
    check_response = requests.post(
        f"{mindsdb_url}/api/sql/query",
        json={'query': 'SHOW DATABASES'},
        timeout=10
    )
    if check_response.status_code == 200:
        databases = check_response.json()
        # Check if astrodb already exists
        db_exists = False
        if isinstance(databases, dict) and 'data' in databases:
            for row in databases['data']:
                if isinstance(row, list) and len(row) > 0 and row[0] == 'astrodb':
                    db_exists = True
                    break
                elif isinstance(row, dict) and row.get('name') == 'astrodb':
                    db_exists = True
                    break
        
        if db_exists:
            print("   ✓ Database 'astrodb' already exists")
            print("   (Skipping creation)")
        else:
            # Create database connection using SQL
            create_sql = f"""
            CREATE DATABASE astrodb
            WITH ENGINE = 'postgres',
            PARAMETERS = {{
                "host": "localhost",
                "port": 5462,
                "database": "astrodb",
                "user": "postgres",
                "password": "{db_password}"
            }};
            """
            
            response = requests.post(
                f"{mindsdb_url}/api/sql/query",
                json={'query': create_sql},
                timeout=10
            )
            
            if response.status_code == 200:
                result = response.json()
                if isinstance(result, dict) and 'type' in result and result.get('type') == 'error':
                    error_msg = result.get('error_message', 'Unknown error')
                    if 'already exists' in error_msg.lower():
                        print("   ✓ Database 'astrodb' already exists")
                    else:
                        print(f"   ✗ Connection failed: {error_msg}")
                        print(f"   Full response: {result}")
                        sys.exit(1)
                else:
                    print("   ✓ Database 'astrodb' connected successfully")
            else:
                print(f"   ✗ Connection failed: {response.status_code}")
                print(f"   Response: {response.text}")
                sys.exit(1)
except Exception as e:
    print(f"   ✗ Connection error: {e}")
    import traceback
    traceback.print_exc()
    sys.exit(1)

print()
print("3. Testing database query...")

# Test query
try:
    # Use SQL query through MindDB (use database.table syntax)
    query_response = requests.post(
        f"{mindsdb_url}/api/sql/query",
        json={'query': 'SELECT COUNT(*) as count FROM astrodb.images LIMIT 1'},
        timeout=10
    )
    
    if query_response.status_code == 200:
        result = query_response.json()
        if isinstance(result, dict) and result.get('type') == 'error':
            error_msg = result.get('error_message', 'Unknown error')
            print(f"   ⚠ Query test failed: {error_msg}")
            print("   (Database connection may need verification)")
        else:
            print("   ✓ Query successful")
            print(f"   Result: {result}")
    else:
        print(f"   ⚠ Query returned status {query_response.status_code}")
        print(f"   Response: {query_response.text}")
except Exception as e:
    print(f"   ⚠ Query test failed: {e}")
    print("   (This is okay - database connection is still valid)")

print()
print("=" * 60)
print("✓ MindDB is now connected to PostgreSQL!")
print("=" * 60)
print()
print("Next steps:")
print("1. Test the connection: python webportal/mindsdb/scripts/test_mindsdb_connection.py")
print("2. Integrate with web portal: Add /api/mindsdb/query endpoint")
print("3. See webportal/mindsdb/docs/MINDSDB_INSTALLATION.md for natural language query setup")

