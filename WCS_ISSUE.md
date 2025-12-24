# WCS Pixel Scale Calculation Issue

## Problem

The current WCS calculation assigns **incorrect default pixel scale values** because:

1. **No CDELT in original FITS headers** - The original FITS files don't contain `CDELT1`, `CDELT2`, or `PIXSCALE` keywords
2. **No corner coordinates** - There are no corner coordinates stored that could be used to calculate pixel scale
3. **Arbitrary defaults** - The code assigns pixel scale based only on image size:
   - `NAXIS1 > 10000`: 1.0 arcsec/pixel
   - `NAXIS1 > 5000`: 2.0 arcsec/pixel  
   - Otherwise: 5.0 arcsec/pixel

**These defaults are likely incorrect** and result in inaccurate WCS transformations.

## Example

For a plate with:
- `FOCALEN`: 2100 mm
- `SZ_PLA`: 12.7*10 (12.7 x 10 inches)
- `NAXIS1`: 8960 pixels
- `NAXIS2`: 9720 pixels

**Current calculation**: 2.0 arcsec/pixel (incorrect - based only on image size)

**Correct calculation** (from telescope parameters):
- Plate scale: 206265 / 2100 = 98.22 arcsec/mm
- Plate size: 12.7 × 10 inches = 322.58 × 254 mm
- Pixel size: 322.58 / 8960 = 0.036 mm/pixel (X-axis)
- Pixel scale: 0.036 × 98.22 = **3.54 arcsec/pixel** (X-axis)
- Pixel scale: **~3.05 arcsec/pixel** (average)

**Error**: The default value (2.0) is off by ~50%!

## Solution

Calculate pixel scale from available telescope parameters:

1. **Plate scale** = 206265 / `FOCALEN` (arcsec/mm)
2. **Plate dimensions** = Parse `SZ_PLA` (typically in inches, convert to mm)
3. **Pixel size** = Plate dimension / `NAXIS` (mm/pixel)
4. **Pixel scale** = Pixel size × Plate scale (arcsec/pixel)

### Required Metadata

The following fields are available in `hdr_json`:
- `FOCALEN`: Focal length in mm ✅
- `SZ_PLA`: Plate size (e.g., "12.7*10") ✅
- `NAXIS1`, `NAXIS2`: Image dimensions ✅

### Implementation

Update `get_wcs_from_database_metadata()` in `utils/wcs_generator.py` to:
1. Extract `FOCALEN` and `SZ_PLA` from `hdr_json`
2. Calculate plate scale from focal length
3. Parse plate size and convert to mm
4. Calculate pixel scale from plate dimensions and pixel count
5. Fall back to current defaults only if telescope parameters are unavailable

## Impact

- **Current**: WCS coordinates may be inaccurate by 50% or more
- **After fix**: WCS coordinates will be accurate based on actual telescope/plate parameters
- **Corner coordinates**: Can be accurately calculated once pixel scale is correct

