#!/usr/bin/env python3
"""
Python-based migration script to create WCS table and populate it
This version executes SQL directly using psycopg2 (no psql needed)
"""
import os
import sys
import psycopg2

def get_db_connection():
    """Get database connection"""
    db_password = os.getenv('POSTGRES_PASSWORD')
    if not db_password:
        # Try to read from .env file
        env_file = '/opt/astrodata/db/.env'
        if os.path.exists(env_file):
            with open(env_file, 'r') as f:
                for line in f:
                    if line.startswith('POSTGRES_PASSWORD='):
                        db_password = line.split('=', 1)[1].strip()
                        break
    
    if not db_password:
        raise ValueError("POSTGRES_PASSWORD not found in environment or .env file")
    
    return psycopg2.connect(
        host='localhost',
        port=5462,
        database='astrodb',
        user='postgres',
        password=db_password
    )

def create_wcs_table(conn):
    """Create WCS table by executing SQL file"""
    sql_file = os.path.join(os.path.dirname(__file__), 'create_wcs_table.sql')
    
    with open(sql_file, 'r') as f:
        sql = f.read()
    
    cursor = conn.cursor()
    try:
        # Execute SQL statements
        cursor.execute(sql)
        conn.commit()
        print("✓ WCS table created successfully")
    except Exception as e:
        conn.rollback()
        # Check if table already exists (non-fatal)
        if 'already exists' in str(e).lower():
            print("✓ WCS table already exists, skipping creation")
        else:
            raise
    finally:
        cursor.close()

def main():
    """Main migration function"""
    print("Starting WCS table migration...")
    
    conn = get_db_connection()
    try:
        # Step 1: Create WCS table
        print("\nStep 1: Creating WCS table...")
        create_wcs_table(conn)
        
        # Step 2: Populate WCS table
        print("\nStep 2: Populating WCS table...")
        from populate_wcs_table import main as populate_main
        populate_main()
        
    except Exception as e:
        print(f"\nError during migration: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
    finally:
        conn.close()

if __name__ == '__main__':
    main()

