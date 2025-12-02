# WCS Database Migration

This directory contains database migrations for storing World Coordinate System (WCS) information in the database.

## Overview

Instead of calculating WCS information every time a FITS file is requested, we store pre-calculated WCS parameters in a separate `wcs_info` table. This provides:

- **Performance**: No need to calculate WCS on-the-fly
- **Consistency**: Same WCS parameters for the same image
- **Flexibility**: Easy to update or recalculate WCS if needed
- **Separation**: WCS data is separate from image metadata

## Database Schema

The `wcs_info` table contains:

- `image_id`: Foreign key to `images.id`
- `crval1`, `crval2`: Reference coordinates (RA, DEC in degrees)
- `crpix1`, `crpix2`: Reference pixel coordinates (center of image)
- `cdelt1`, `cdelt2`: Pixel scales (degrees per pixel)
- `ctype1`, `ctype2`: Coordinate types (typically 'RA---TAN', 'DEC--TAN')
- `equinox`: Epoch/equinox (typically 2000.0)
- `naxis1`, `naxis2`: Image dimensions
- `pixel_scale_arcsec`: Pixel scale in arcseconds (for convenience)

## Running the Migration

**Note**: PostgreSQL is running in Docker, so the migration scripts use `docker exec` to connect.

### Option 1: Using Docker Exec (Recommended)

```bash
cd /opt/astrodata/film_scan/webportal/db_migrations
./run_migration.sh
```

This script will:
1. Automatically find the PostgreSQL Docker container
2. Create the WCS table using `docker exec`
3. Populate the table using Python

### Option 2: Using Python Only

If you prefer to use Python for everything (no docker exec needed):

```bash
cd /opt/astrodata/film_scan/webportal/db_migrations
./run_migration_python.sh
```

### Manual Steps (if needed)

#### Step 1: Create the WCS Table

Using Docker exec:
```bash
docker exec -i <container_id> psql -U postgres -d astrodb < create_wcs_table.sql
```

Or find container automatically:
```bash
CONTAINER_ID=$(docker ps | grep astro-postgres | awk '{print $1}')
docker exec -i $CONTAINER_ID psql -U postgres -d astrodb < create_wcs_table.sql
```

#### Step 2: Populate the WCS Table

```bash
cd /opt/astrodata/film_scan/webportal
~/.conda/envs/dataweb/bin/python db_migrations/populate_wcs_table.py
```

## How It Works

1. **Migration Script** (`populate_wcs_table.py`):
   - Queries all images with RA/DEC coordinates
   - Extracts header information from `hdr_json`
   - Calculates WCS parameters
   - Stores them in the `wcs_info` table

2. **FITS Serving** (`app.py`):
   - When a FITS file is requested, checks if it has WCS headers
   - If not, queries the `wcs_info` table for pre-calculated WCS
   - Adds WCS headers to the FITS file on-the-fly
   - Falls back to on-the-fly calculation if WCS not in database

## Updating WCS Information

To recalculate WCS for all images:

```bash
cd /opt/astrodata/film_scan/webportal
~/.conda/envs/dataweb/bin/python db_migrations/populate_wcs_table.py
```

The script uses `ON CONFLICT ... DO UPDATE`, so it will update existing WCS records.

## Querying WCS Information

You can query WCS information directly:

```sql
-- Get WCS for a specific image
SELECT w.*, i.fits_file
FROM wcs_info w
JOIN images i ON w.image_id = i.id
WHERE i.fits_file = 'path/to/file.fits';

-- Count images with WCS
SELECT COUNT(*) FROM wcs_info;

-- Find images without WCS
SELECT i.id, i.fits_file
FROM images i
LEFT JOIN wcs_info w ON i.id = w.image_id
WHERE w.id IS NULL
AND i.ra_deg IS NOT NULL AND i.dec_deg IS NOT NULL;
```

## Notes

- WCS is calculated based on:
  - RA/DEC from database (`ra_deg`, `dec_deg`)
  - Image dimensions from `hdr_json` (`NAXIS1`, `NAXIS2`)
  - Estimated pixel scale based on image size
- The migration script skips images that already have WCS in the database
- If an image doesn't have coordinates, it will be skipped
- The system falls back to on-the-fly calculation if WCS is not found in database

