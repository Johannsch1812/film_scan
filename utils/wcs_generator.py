"""
WCS (World Coordinate System) Generator for FITS files
Generates WCS headers based on FITS header information
"""
from astropy.io import fits
from astropy.wcs import WCS
from astropy.coordinates import SkyCoord
import numpy as np
import os
import tempfile
import shutil


def generate_wcs_from_header(fits_path, ra_deg=None, dec_deg=None, 
                              pixel_scale_arcsec=None, center_pixel=None):
    """
    Generate WCS headers for a FITS file based on header information
    
    Args:
        fits_path: Path to FITS file
        ra_deg: RA in degrees (if None, will try to extract from header)
        dec_deg: DEC in degrees (if None, will try to extract from header)
        pixel_scale_arcsec: Pixel scale in arcseconds (if None, will estimate)
        center_pixel: (x, y) center pixel coordinates (if None, uses image center)
    
    Returns:
        Path to FITS file with WCS headers (may be original or temporary file)
    """
    try:
        # Open FITS file
        with fits.open(fits_path, mode='readonly') as hdul:
            hdr = hdul[0].header
            data = hdul[0].data
            
            # Get image dimensions
            naxis1 = hdr.get('NAXIS1', data.shape[1] if data is not None else None)
            naxis2 = hdr.get('NAXIS2', data.shape[0] if data is not None else None)
            
            if naxis1 is None or naxis2 is None:
                raise ValueError("Cannot determine image dimensions")
            
            # Extract or use provided coordinates
            if ra_deg is None:
                # Try to get RA from header (various formats)
                ra_str = hdr.get('RA', hdr.get('RA_OBJ', hdr.get('CRVAL1', None)))
                if ra_str:
                    # Try to parse RA string (HH:MM:SS or decimal)
                    try:
                        if isinstance(ra_str, str) and ':' in ra_str:
                            # Parse HH:MM:SS format
                            parts = ra_str.split(':')
                            ra_deg = float(parts[0]) * 15 + float(parts[1]) * 0.25 + float(parts[2]) * 0.00416667
                        else:
                            ra_deg = float(ra_str)
                    except (ValueError, TypeError, IndexError):
                        ra_deg = None
            
            if dec_deg is None:
                # Try to get DEC from header
                dec_str = hdr.get('DEC', hdr.get('DEC_OBJ', hdr.get('CRVAL2', None)))
                if dec_str:
                    # Try to parse DEC string (DD:MM:SS or decimal)
                    try:
                        if isinstance(dec_str, str) and ':' in dec_str:
                            # Parse DD:MM:SS format
                            parts = dec_str.split(':')
                            sign = 1 if parts[0][0] != '-' else -1
                            dec_deg = sign * (abs(float(parts[0])) + float(parts[1]) / 60.0 + float(parts[2]) / 3600.0)
                        else:
                            dec_deg = float(dec_str)
                    except (ValueError, TypeError, IndexError):
                        dec_deg = None
            
            # If still no coordinates, can't generate WCS
            if ra_deg is None or dec_deg is None:
                raise ValueError(f"Cannot determine coordinates: RA={ra_deg}, DEC={dec_deg}")
            
            # Determine pixel scale
            if pixel_scale_arcsec is None:
                # Try to get from header
                pixel_scale_arcsec = hdr.get('PIXSCALE', hdr.get('CDELT1', None))
                if pixel_scale_arcsec:
                    # If CDELT1 is in degrees, convert to arcsec
                    if abs(pixel_scale_arcsec) < 1:
                        pixel_scale_arcsec = abs(pixel_scale_arcsec) * 3600.0
                    else:
                        pixel_scale_arcsec = abs(pixel_scale_arcsec)
                else:
                    # Estimate pixel scale based on image size and typical plate scale
                    # For plate images, typical scale is 10-20 arcsec/pixel
                    # Estimate based on image size (larger images = smaller scale)
                    if naxis1 > 10000:
                        pixel_scale_arcsec = 1.0  # 1 arcsec/pixel for large images
                    elif naxis1 > 5000:
                        pixel_scale_arcsec = 2.0  # 2 arcsec/pixel
                    else:
                        pixel_scale_arcsec = 5.0  # 5 arcsec/pixel default
            
            # Determine center pixel
            if center_pixel is None:
                center_pixel = (naxis1 / 2.0, naxis2 / 2.0)
            
            # Convert pixel scale to degrees
            pixel_scale_deg = pixel_scale_arcsec / 3600.0
            
            # Create WCS object
            w = WCS(naxis=2)
            w.wcs.crpix = [center_pixel[0], center_pixel[1]]  # Reference pixel (center)
            w.wcs.crval = [ra_deg, dec_deg]  # Reference value (coordinates at center)
            w.wcs.cdelt = [-pixel_scale_deg, pixel_scale_deg]  # Pixel scale (negative for RA)
            w.wcs.ctype = ["RA---TAN", "DEC--TAN"]  # TAN projection (tangent plane)
            w.wcs.cunit = ["deg", "deg"]
            
            # Set epoch (try to get from header, default to J2000)
            epoch = hdr.get('EPOCH', hdr.get('EQUINOX', 2000.0))
            if epoch and epoch != -999:
                w.wcs.equinox = float(epoch)
            else:
                w.wcs.equinox = 2000.0
            
            # Update header with WCS keywords
            hdr.update(w.to_header())
            
            # Create a temporary file with updated header
            temp_fd, temp_path = tempfile.mkstemp(suffix='.fits', prefix='wcs_')
            os.close(temp_fd)
            
            # Write updated FITS file
            hdul.writeto(temp_path, overwrite=True)
            
            return temp_path
            
    except Exception as e:
        raise ValueError(f"Error generating WCS: {str(e)}")


def add_wcs_to_fits(fits_path, ra_deg=None, dec_deg=None, 
                    pixel_scale_arcsec=None, output_path=None):
    """
    Add WCS headers to a FITS file and optionally save to a new file
    
    Args:
        fits_path: Path to input FITS file
        ra_deg: RA in degrees
        dec_deg: DEC in degrees
        pixel_scale_arcsec: Pixel scale in arcseconds
        output_path: Path to save output (if None, overwrites original)
    
    Returns:
        Path to FITS file with WCS headers
    """
    temp_path = generate_wcs_from_header(fits_path, ra_deg, dec_deg, pixel_scale_arcsec)
    
    if output_path:
        shutil.copy2(temp_path, output_path)
        os.unlink(temp_path)
        return output_path
    else:
        # Overwrite original
        shutil.copy2(temp_path, fits_path)
        os.unlink(temp_path)
        return fits_path


def get_wcs_from_database_metadata(hdr_json, ra_deg=None, dec_deg=None):
    """
    Extract WCS parameters from database metadata (hdr_json)
    
    Args:
        hdr_json: Dictionary or JSON string with FITS header information
        ra_deg: RA in degrees (from database)
        dec_deg: DEC in degrees (from database)
    
    Returns:
        Dictionary with WCS parameters: ra, dec, pixel_scale, naxis1, naxis2
    """
    import json
    
    if isinstance(hdr_json, str):
        hdr_json = json.loads(hdr_json)
    
    # Extract image dimensions
    naxis1 = hdr_json.get('NAXIS1', None)
    naxis2 = hdr_json.get('NAXIS2', None)
    
    # Extract coordinates if not provided
    if ra_deg is None:
        ra_str = hdr_json.get('RA', None)
        if ra_str and isinstance(ra_str, str) and ':' in ra_str:
            # Parse HH:MM:SS
            parts = ra_str.split(':')
            try:
                ra_deg = float(parts[0]) * 15 + float(parts[1]) * 0.25 + float(parts[2]) * 0.00416667
            except (ValueError, IndexError):
                ra_deg = None
        elif ra_str:
            try:
                ra_deg = float(ra_str)
            except (ValueError, TypeError):
                ra_deg = None
    
    if dec_deg is None:
        dec_str = hdr_json.get('DEC', None)
        if dec_str and isinstance(dec_str, str) and ':' in dec_str:
            # Parse DD:MM:SS
            parts = dec_str.split(':')
            try:
                sign = 1 if parts[0][0] != '-' else -1
                dec_deg = sign * (abs(float(parts[0])) + float(parts[1]) / 60.0 + float(parts[2]) / 3600.0)
            except (ValueError, IndexError):
                dec_deg = None
        elif dec_str:
            try:
                dec_deg = float(dec_str)
            except (ValueError, TypeError):
                dec_deg = None
    
    # Estimate pixel scale
    pixel_scale_arcsec = None
    if naxis1 and naxis1 > 10000:
        pixel_scale_arcsec = 1.0
    elif naxis1 and naxis1 > 5000:
        pixel_scale_arcsec = 2.0
    else:
        pixel_scale_arcsec = 5.0
    
    return {
        'ra': ra_deg,
        'dec': dec_deg,
        'pixel_scale_arcsec': pixel_scale_arcsec,
        'naxis1': naxis1,
        'naxis2': naxis2
    }

