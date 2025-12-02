"""
Legacy Plate dataset configuration for v2
"""
from ..base_handler import BaseDatasetHandler
import requests
import os
from pathlib import Path

DATASET_NAME = "Legacy Plate Early Release"
DATASET_DESCRIPTION = "Historical astronomical plate data from multiple observatories"

AVAILABLE_SITES = [
    {'id': 'naoc', 'name': 'National Astronomical Observatories of China'},
    {'id': 'pmo', 'name': 'Purple Mountain Observatory'},
    {'id': 'qdo', 'name': 'Qingdao Observatory'},
    {'id': 'shao', 'name': 'Shanghai Astronomical Observatory'},
    {'id': 'ynao', 'name': 'Yunnan Astronomical Observatory'}
]

RESULT_COLUMNS = [
    {'key': 'id', 'label': 'ID', 'sortable': True},
    {'key': 'fits_file', 'label': 'FITS File', 'sortable': True},
    {'key': 'ra', 'label': 'RA (deg)', 'sortable': True},
    {'key': 'dec', 'label': 'Dec (deg)', 'sortable': True},
    {'key': 'telescop', 'label': 'Telescope', 'sortable': True},
    {'key': 'year', 'label': 'Year', 'sortable': True}
]

HAS_IMAGES = True

# ADSQ service URL
ADSQ_SERVICE_URL = os.getenv('ADSQ_SERVICE_URL', 'http://localhost:5052')

class DatasetHandler(BaseDatasetHandler):
    def __init__(self):
        super().__init__('legacy_plate', __import__(__name__))
        self.adsq_url = ADSQ_SERVICE_URL
    
    def query(self, position_type, position_data, site_constraints, 
              year_min, year_max, output_format, additional_filters):
        """
        Query legacy plate data using ADSQ service
        """
        try:
            # Build SQL query parts
            query_parts = ["SELECT * FROM images WHERE 1=1"]
            
            # Safety check: prevent queries without any constraints (would return too many results)
            has_position_constraints = False
            has_year_constraints = year_min is not None or year_max is not None
            
            # If position constraints are specified, only return records with valid coordinates
            if position_type in ['cone', 'rectangle', 'proximity'] and position_data:
                query_parts.append("AND ra_deg IS NOT NULL AND dec_deg IS NOT NULL")
                has_position_constraints = True
            
            # Year constraints (extract year from date_o or scan_date)
            if year_min:
                query_parts.append(f"AND (EXTRACT(YEAR FROM date_o::date) >= {year_min} OR EXTRACT(YEAR FROM scan_date::date) >= {year_min})")
            if year_max:
                query_parts.append(f"AND (EXTRACT(YEAR FROM date_o::date) <= {year_max} OR EXTRACT(YEAR FROM scan_date::date) <= {year_max})")
            
            # Position constraints
            if position_type == 'rectangle' and position_data:
                min_ra = position_data.get('min_ra')
                max_ra = position_data.get('max_ra')
                min_dec = position_data.get('min_dec')
                max_dec = position_data.get('max_dec')
                
                # Convert string values to float if needed (from JSON)
                try:
                    if min_ra is not None and not isinstance(min_ra, (int, float)):
                        min_ra = float(min_ra) if min_ra != '' else None
                    if max_ra is not None and not isinstance(max_ra, (int, float)):
                        max_ra = float(max_ra) if max_ra != '' else None
                    if min_dec is not None and not isinstance(min_dec, (int, float)):
                        min_dec = float(min_dec) if min_dec != '' else None
                    if max_dec is not None and not isinstance(max_dec, (int, float)):
                        max_dec = float(max_dec) if max_dec != '' else None
                except (ValueError, TypeError):
                    pass
                
                # Debug logging
                print(f"DEBUG Rectangle query: min_ra={min_ra}, max_ra={max_ra}, min_dec={min_dec}, max_dec={max_dec}", flush=True)
                
                # Apply RA constraint
                ra_constraint_applied = False
                if min_ra is not None and max_ra is not None:
                    # Normalize RA to 0-360 range
                    # If negative, add 360
                    original_min_ra = min_ra
                    original_max_ra = max_ra
                    if min_ra < 0:
                        min_ra = min_ra + 360
                    if max_ra < 0:
                        max_ra = max_ra + 360
                    
                    # Normalize values > 360 to 0-360 range
                    if min_ra >= 360:
                        min_ra = min_ra % 360
                    if max_ra >= 360:
                        max_ra = max_ra % 360
                    
                    print(f"DEBUG RA normalized: {original_min_ra}->{min_ra}, {original_max_ra}->{max_ra}", flush=True)
                    
                    # Handle RA range that crosses 0/360 boundary
                    if min_ra > max_ra:
                        # Range crosses boundary (e.g., 358-2), use OR condition
                        query_parts.append(f"AND (ra_deg >= {min_ra} OR ra_deg <= {max_ra})")
                        print(f"DEBUG Added RA OR condition: ra_deg >= {min_ra} OR ra_deg <= {max_ra}", flush=True)
                    else:
                        query_parts.append(f"AND ra_deg BETWEEN {min_ra} AND {max_ra}")
                        print(f"DEBUG Added RA BETWEEN condition: {min_ra} to {max_ra}", flush=True)
                    ra_constraint_applied = True
                else:
                    print(f"DEBUG RA constraint NOT applied: min_ra={min_ra}, max_ra={max_ra}", flush=True)
                
                # Apply DEC constraint - CRITICAL: must be applied if provided
                if min_dec is not None and max_dec is not None:
                    # Ensure min_dec <= max_dec (swap if needed)
                    if min_dec > max_dec:
                        min_dec, max_dec = max_dec, min_dec
                        print(f"DEBUG Swapped DEC values: min_dec={min_dec}, max_dec={max_dec}", flush=True)
                    query_parts.append(f"AND dec_deg BETWEEN {min_dec} AND {max_dec}")
                    print(f"DEBUG Added DEC BETWEEN condition: {min_dec} to {max_dec}", flush=True)
                else:
                    print(f"WARNING: Rectangle query missing DEC constraints! min_dec={min_dec}, max_dec={max_dec}", flush=True)
                    print(f"WARNING: This will return results with only RA constraint applied!", flush=True)
                    # If RA constraint is applied but DEC is missing, this is a problem
                    if ra_constraint_applied:
                        print(f"ERROR: Query will return too many results - DEC constraint is missing!", flush=True)
            
            elif position_type == 'cone' and position_data:
                center_ra = position_data.get('center_ra')
                center_dec = position_data.get('center_dec')
                radius_arcsec = position_data.get('radius_arcsec')
                
                # Use default radius of 60 arcsec if not specified
                if radius_arcsec is None or radius_arcsec == 0:
                    radius_arcsec = 60
                
                if center_ra is not None and center_dec is not None:
                    radius_deg = radius_arcsec / 3600.0  # Convert arcsec to degrees
                    # Use angular distance formula (great circle distance)
                    query_parts.append(f"""AND (
                        acos(
                            GREATEST(-1, LEAST(1,
                                sin(radians({center_dec})) * sin(radians(dec_deg)) +
                                cos(radians({center_dec})) * cos(radians(dec_deg)) *
                                cos(radians(ra_deg - {center_ra}))
                            ))
                        ) * 180.0 / pi() <= {radius_deg}
                    )""")
            
            elif position_type == 'proximity' and position_data:
                positions = position_data.get('positions', [])
                default_radius = position_data.get('default_radius_arcsec', 60) / 3600.0  # Default 60 arcsec
                
                if positions:
                    proximity_conditions = []
                    for pos in positions:
                        pos_ra = pos.get('ra')
                        pos_dec = pos.get('dec')
                        pos_radius = pos.get('radius_arcsec', default_radius * 3600) / 3600.0
                        
                        if pos_ra is not None and pos_dec is not None:
                            condition = f"""(
                                acos(
                                    GREATEST(-1, LEAST(1,
                                        sin(radians({pos_dec})) * sin(radians(dec_deg)) +
                                        cos(radians({pos_dec})) * cos(radians(dec_deg)) *
                                        cos(radians(ra_deg - {pos_ra}))
                                    ))
                                ) * 180.0 / pi() <= {pos_radius}
                            )"""
                            proximity_conditions.append(condition)
                    
                    if proximity_conditions:
                        query_parts.append("AND (" + " OR ".join(proximity_conditions) + ")")
            
            # Safety check: if no constraints at all, limit to a small number to prevent huge results
            if not has_position_constraints and not has_year_constraints:
                print(f"WARNING: Query has NO constraints! position_type={position_type}, position_data={position_data}", flush=True)
                print(f"WARNING: This will return many results. Limiting to 100 for safety.", flush=True)
                query_parts.append("LIMIT 100")
            else:
                # Add limit
                query_parts.append("LIMIT 1000")
            
            # Build final query
            adql_query = " ".join(query_parts)
            print(f"DEBUG Final query: {adql_query[:200]}...", flush=True)
            
            # Query ADSQ service
            response = requests.get(
                f"{self.adsq_url}/adsq/query",
                params={'query': adql_query, 'format': 'json'},
                timeout=30
            )
            
            if response.status_code != 200:
                raise Exception(f"ADSQ service error: {response.status_code} - {response.text}")
            
            result_data = response.json()
            
            # Extract results from ADSQ response
            if 'results' in result_data:
                results = result_data['results']
            elif 'data' in result_data:
                results = result_data['data']
            elif isinstance(result_data, list):
                results = result_data
            else:
                results = []
            
            # Format results - map column names for compatibility
            formatted_results = []
            for row in results:
                if isinstance(row, dict):
                    result_dict = dict(row)
                    # Map ra_deg/dec_deg to ra/dec for compatibility
                    if 'ra_deg' in result_dict:
                        result_dict['ra'] = result_dict['ra_deg']
                    if 'dec_deg' in result_dict:
                        result_dict['dec'] = result_dict['dec_deg']
                    # Map rel_path to fits_file if needed
                    if 'rel_path' in result_dict and 'fits_file' not in result_dict:
                        result_dict['fits_file'] = result_dict['rel_path']
                    formatted_results.append(result_dict)
            
            return formatted_results
            
        except Exception as e:
            print(f"Query error: {e}", flush=True)
            raise
    
    def get_image_info(self, image_id):
        """Get image metadata for Aladin Lite using ADSQ service"""
        try:
            # Sanitize image_id to prevent SQL injection
            # Only allow alphanumeric, underscore, and hyphen
            import re
            safe_id = re.sub(r'[^a-zA-Z0-9_-]', '', str(image_id))
            if not safe_id:
                return None
            
            # Query ADSQ service for image info
            adql_query = f"SELECT ra_deg, dec_deg, rel_path FROM images WHERE id = '{safe_id}' LIMIT 1"
            
            response = requests.get(
                f"{self.adsq_url}/adsq/query",
                params={'query': adql_query, 'format': 'json'},
                timeout=10
            )
            
            if response.status_code != 200:
                return None
            
            result_data = response.json()
            
            # Extract result
            if 'results' in result_data and len(result_data['results']) > 0:
                row = result_data['results'][0]
            elif 'data' in result_data and len(result_data['data']) > 0:
                row = result_data['data'][0]
            else:
                return None
            
            if row:
                return {
                    'ra': row.get('ra_deg', 0) if row.get('ra_deg') else 0,
                    'dec': row.get('dec_deg', 0) if row.get('dec_deg') else 0,
                    'fov': 0.1,
                    'fits_url': f'/static/fits/legacy_plate/{row.get("rel_path", "")}',
                    'filename': row.get('rel_path', '')
                }
            return None
        except Exception as e:
            print(f"Error getting image info: {e}", flush=True)
            return None
    
    def get_fits_path(self, filename):
        """Get full path to FITS stamp file"""
        # First, try to find stamp file
        # Stamp files are typically stored in a "stamp" directory
        # Try common locations for stamp files
        
        # Option 1: Check if filename is already a full path
        if os.path.isabs(filename):
            if os.path.exists(filename):
                return filename
        
        # Option 2: Look for stamp directory relative to common data locations
        # Common locations: /work/DATA/Film_Scan/stamp, /opt/astrodata/film_scan/stamp, etc.
        possible_stamp_dirs = [
            Path("/work/DATA/Film_Scan/stamp"),
            Path("/opt/astrodata/film_scan/stamp"),
            Path(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "stamp"),
            Path(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "static", "fits", "legacy_plate", "stamp"),
        ]
        
        # Extract base filename (remove directory path if present)
        base_filename = os.path.basename(filename)
        
        # Try to find stamp file
        for stamp_dir in possible_stamp_dirs:
            if stamp_dir.exists() and stamp_dir.is_dir():
                stamp_path = stamp_dir / base_filename
                if stamp_path.exists():
                    return str(stamp_path)
        
        # Option 3: Try original FITS file location (from rel_path)
        # The filename might be a relative path like "v0/02-flated/8114-2025-06-12_15_12_42-flated.fits"
        possible_data_dirs = [
            Path("/work/DATA/Film_Scan"),
            Path("/opt/astrodata/film_scan"),
        ]
        
        for data_dir in possible_data_dirs:
            if data_dir.exists():
                # Try as-is
                full_path = data_dir / filename
                if full_path.exists():
                    return str(full_path)
                
                # Try with stamp subdirectory
                stamp_path = data_dir / "stamp" / base_filename
                if stamp_path.exists():
                    return str(stamp_path)
        
        # Option 4: Fallback to base handler's method (static/fits folder)
        fits_path = super().get_fits_path(base_filename)
        if fits_path:
            return fits_path
        
        # Option 5: Try static/fits/legacy_plate/stamp
        static_stamp_path = Path(self.fits_folder) / "stamp" / base_filename
        if static_stamp_path.exists():
            return str(static_stamp_path)
        
        return None

