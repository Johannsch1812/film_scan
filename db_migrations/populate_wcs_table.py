#!/usr/bin/env python3
"""
Script to populate WCS table from existing FITS files
This calculates WCS information for all images in the database
"""
import os
import sys
import psycopg2
from psycopg2.extras import RealDictCursor
import json
from pathlib import Path

# Add parent directory to path to import utils
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from utils.wcs_generator import get_wcs_from_database_metadata, generate_wcs_from_header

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

def find_fits_file(image_id, rel_path, fits_file):
    """Find the actual FITS file path"""
    # Try various locations
    possible_paths = [
        Path("/work/DATA/Film_Scan/stamp") / os.path.basename(rel_path or fits_file or ''),
        Path("/opt/astrodata/film_scan/stamp") / os.path.basename(rel_path or fits_file or ''),
        Path("/opt/astrodata/film_scan/webportal/static/fits/legacy_plate") / os.path.basename(rel_path or fits_file or ''),
    ]
    
    for path in possible_paths:
        if path.exists():
            return str(path)
    
    return None

def calculate_wcs_for_image(conn, image_id, ra_deg, dec_deg, hdr_json, rel_path, fits_file):
    """Calculate and store WCS information for a single image"""
    cursor = conn.cursor()
    
    try:
        # Check if wcs_info table exists
        cursor.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name = 'wcs_info'
            )
        """)
        table_exists = cursor.fetchone()[0]
        
        if not table_exists:
            raise Exception("wcs_info table does not exist. Please run create_wcs_table.sql first.")
        
        # Check if WCS already exists
        cursor.execute("SELECT id FROM wcs_info WHERE image_id = %s", (image_id,))
        if cursor.fetchone():
            print(f"  WCS already exists for {image_id}, skipping...")
            return True
        
        # Get WCS parameters from metadata
        wcs_params = get_wcs_from_database_metadata(hdr_json, ra_deg, dec_deg)
        
        if not wcs_params['ra'] or not wcs_params['dec']:
            print(f"  Cannot determine coordinates for {image_id}, skipping...")
            return False
        
        # Calculate WCS values
        naxis1 = wcs_params['naxis1'] or 14000  # Default for plate images
        naxis2 = wcs_params['naxis2'] or 15400
        pixel_scale_arcsec = wcs_params['pixel_scale_arcsec'] or 1.0
        pixel_scale_deg = pixel_scale_arcsec / 3600.0
        
        # Reference pixel (center of image)
        crpix1 = naxis1 / 2.0
        crpix2 = naxis2 / 2.0
        
        # Reference values (coordinates at center)
        crval1 = wcs_params['ra']
        crval2 = wcs_params['dec']
        
        # Pixel scales (negative for RA)
        cdelt1 = -pixel_scale_deg
        cdelt2 = pixel_scale_deg
        
        # Get epoch from header if available
        equinox = 2000.0
        if hdr_json and isinstance(hdr_json, dict):
            epoch = hdr_json.get('EPOCH', hdr_json.get('EQUINOX', 2000.0))
            if epoch and epoch != -999:
                equinox = float(epoch)
        
        # Insert WCS information
        cursor.execute("""
            INSERT INTO wcs_info (
                image_id, crval1, crval2, crpix1, crpix2,
                cdelt1, cdelt2, ctype1, ctype2, equinox,
                naxis1, naxis2, pixel_scale_arcsec
            ) VALUES (
                %s, %s, %s, %s, %s,
                %s, %s, %s, %s, %s,
                %s, %s, %s
            )
            ON CONFLICT (image_id) DO UPDATE SET
                crval1 = EXCLUDED.crval1,
                crval2 = EXCLUDED.crval2,
                crpix1 = EXCLUDED.crpix1,
                crpix2 = EXCLUDED.crpix2,
                cdelt1 = EXCLUDED.cdelt1,
                cdelt2 = EXCLUDED.cdelt2,
                equinox = EXCLUDED.equinox,
                naxis1 = EXCLUDED.naxis1,
                naxis2 = EXCLUDED.naxis2,
                pixel_scale_arcsec = EXCLUDED.pixel_scale_arcsec,
                updated_at = CURRENT_TIMESTAMP
        """, (
            image_id, crval1, crval2, crpix1, crpix2,
            cdelt1, cdelt2, 'RA---TAN', 'DEC--TAN', equinox,
            naxis1, naxis2, pixel_scale_arcsec
        ))
        
        conn.commit()
        return True
        
    except Exception as e:
        conn.rollback()
        print(f"  Error processing {image_id}: {e}")
        return False
    finally:
        cursor.close()

def main():
    """Main function to populate WCS table"""
    print("Starting WCS table population...")
    
    conn = get_db_connection()
    cursor = conn.cursor(cursor_factory=RealDictCursor)
    
    # First, check if wcs_info table exists
    try:
        cursor.execute("""
            SELECT EXISTS (
                SELECT FROM information_schema.tables 
                WHERE table_schema = 'public' 
                AND table_name = 'wcs_info'
            )
        """)
        table_exists = cursor.fetchone()['exists']
        
        if not table_exists:
            print("\nERROR: wcs_info table does not exist!")
            print("Please run the SQL migration first:")
            print("  docker exec <container_id> psql -U postgres -d astrodb < create_wcs_table.sql")
            print("Or run: ./run_migration.sh")
            return
    except Exception as e:
        print(f"Error checking for wcs_info table: {e}")
        return
    
    try:
        # Get all images with coordinates
        cursor.execute("""
            SELECT id, ra_deg, dec_deg, hdr_json, rel_path
            FROM images
            WHERE ra_deg IS NOT NULL AND dec_deg IS NOT NULL
            ORDER BY id
        """)
        
        images = cursor.fetchall()
        total = len(images)
        print(f"Found {total} images with coordinates")
        
        success_count = 0
        skip_count = 0
        error_count = 0
        
        for i, image in enumerate(images, 1):
            image_id = image['id']
            print(f"[{i}/{total}] Processing {image_id}...", end=' ')
            
            # Parse hdr_json if it's a string
            hdr_json = image['hdr_json']
            if isinstance(hdr_json, str):
                try:
                    hdr_json = json.loads(hdr_json)
                except:
                    hdr_json = None
            
            result = calculate_wcs_for_image(
                conn, image_id,
                image['ra_deg'], image['dec_deg'],
                hdr_json, image['rel_path'], image['rel_path']  # Use rel_path for both parameters
            )
            
            if result:
                success_count += 1
                print("✓")
            else:
                skip_count += 1
                print("✗")
        
        print(f"\nCompleted:")
        print(f"  Success: {success_count}")
        print(f"  Skipped: {skip_count}")
        print(f"  Errors: {error_count}")
        
    except Exception as e:
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        cursor.close()
        conn.close()

if __name__ == '__main__':
    main()

