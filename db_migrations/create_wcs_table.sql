-- Create WCS (World Coordinate System) table for storing WCS information
-- This table is linked to the images table via foreign key

-- Drop table if it exists (to handle partial creation)
DROP TABLE IF EXISTS wcs_info CASCADE;

-- Drop constraint if it exists (in case of orphaned constraint)
DO $$ 
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_constraint 
        WHERE conname = 'wcs_info_image_id_fkey'
    ) THEN
        ALTER TABLE IF EXISTS wcs_info DROP CONSTRAINT IF EXISTS wcs_info_image_id_fkey;
    END IF;
END $$;

CREATE TABLE wcs_info (
    id SERIAL PRIMARY KEY,
    image_id VARCHAR(255) NOT NULL UNIQUE,
    
    -- WCS reference values (coordinates at reference pixel)
    crval1 DOUBLE PRECISION NOT NULL,  -- RA at reference pixel (degrees)
    crval2 DOUBLE PRECISION NOT NULL,  -- DEC at reference pixel (degrees)
    
    -- Reference pixel (center of image, typically)
    crpix1 DOUBLE PRECISION NOT NULL,  -- X reference pixel (1-indexed)
    crpix2 DOUBLE PRECISION NOT NULL,  -- Y reference pixel (1-indexed)
    
    -- Pixel scale (degrees per pixel)
    cdelt1 DOUBLE PRECISION NOT NULL,  -- RA pixel scale (degrees/pixel, typically negative)
    cdelt2 DOUBLE PRECISION NOT NULL,  -- DEC pixel scale (degrees/pixel)
    
    -- Coordinate types
    ctype1 VARCHAR(20) NOT NULL DEFAULT 'RA---TAN',   -- RA coordinate type
    ctype2 VARCHAR(20) NOT NULL DEFAULT 'DEC--TAN',   -- DEC coordinate type
    
    -- Epoch/Equinox
    equinox DOUBLE PRECISION DEFAULT 2000.0,
    
    -- Image dimensions (for reference)
    naxis1 INTEGER,
    naxis2 INTEGER,
    
    -- Pixel scale in arcseconds (for convenience)
    pixel_scale_arcsec DOUBLE PRECISION,
    
    -- Metadata
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    
    -- Foreign key constraint
    CONSTRAINT wcs_info_image_id_fkey FOREIGN KEY (image_id) REFERENCES images(id) ON DELETE CASCADE
);

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS idx_wcs_info_image_id ON wcs_info(image_id);
CREATE INDEX IF NOT EXISTS idx_wcs_info_crval ON wcs_info(crval1, crval2);

-- Add comment
COMMENT ON TABLE wcs_info IS 'World Coordinate System information for FITS images';
COMMENT ON COLUMN wcs_info.crval1 IS 'RA coordinate at reference pixel (degrees)';
COMMENT ON COLUMN wcs_info.crval2 IS 'DEC coordinate at reference pixel (degrees)';
COMMENT ON COLUMN wcs_info.crpix1 IS 'X coordinate of reference pixel (1-indexed)';
COMMENT ON COLUMN wcs_info.crpix2 IS 'Y coordinate of reference pixel (1-indexed)';
COMMENT ON COLUMN wcs_info.cdelt1 IS 'RA pixel scale (degrees per pixel, typically negative)';
COMMENT ON COLUMN wcs_info.cdelt2 IS 'DEC pixel scale (degrees per pixel)';

