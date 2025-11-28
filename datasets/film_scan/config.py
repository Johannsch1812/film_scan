"""
Configuration for Film Scan dataset
"""
from ..base_handler import BaseDatasetHandler
import psycopg2
from pathlib import Path

# Dataset metadata
DATASET_NAME = "Film Scan FITS Archive"
DATASET_DESCRIPTION = "FITS images from scanned astronomical film plates"

# Frontend template
FRONTEND_TEMPLATE = "datasets/film_scan/view.html"

# Available sites (based on dir_type in database)
AVAILABLE_SITES = [
    {'id': 'flated', 'name': 'Flated Directories'},
    {'id': 'film_bag', 'name': 'Film Bag Directories'},
    {'id': 'other', 'name': 'Other Directories'}
]

# Result columns configuration
RESULT_COLUMNS = [
    {'key': 'id', 'label': 'ID', 'description': 'SHA256 hash of file content', 'sortable': True},
    {'key': 'rel_path', 'label': 'Path', 'description': 'Relative path to FITS file', 'sortable': True},
    {'key': 'dir_type', 'label': 'Type', 'description': 'Directory type', 'sortable': True},
    {'key': 'scan_date', 'label': 'Scan Date', 'description': 'Date extracted from filename', 'sortable': True},
    {'key': 'scan_time', 'label': 'Scan Time', 'description': 'Time extracted from filename', 'sortable': True},
    {'key': 'object', 'label': 'Object', 'description': 'Observed object', 'sortable': True},
    {'key': 'date_o', 'label': 'Date Obs', 'description': 'Observation date', 'sortable': True},
    {'key': 'ra_deg', 'label': 'RA (deg)', 'description': 'Right Ascension in degrees', 'sortable': True},
    {'key': 'dec_deg', 'label': 'Dec (deg)', 'description': 'Declination in degrees', 'sortable': True},
    {'key': 'tele_id', 'label': 'Telescope', 'description': 'Telescope ID', 'sortable': True},
    {'key': 'filter', 'label': 'Filter', 'description': 'Filter type', 'sortable': True},
    {'key': 'expo1', 'label': 'Exposure', 'description': 'Exposure time', 'sortable': True},
    {'key': 'observer', 'label': 'Observer', 'description': 'Observer name', 'sortable': True},
    {'key': 'size_bytes', 'label': 'Size (bytes)', 'description': 'File size in bytes', 'sortable': True},
]

HAS_IMAGES = True  # This dataset has FITS images

# Database configuration
DB_CONFIG = {
    'host': 'localhost',
    'port': 5462,
    'database': 'astrodb',
    'user': 'postgres',
    'password': 'Qct1SLcIQBSy9XNLmdgq9P10'
}

# Paths
PROJECT_ROOT = Path("/work/DATA/Film_Scan")
STAMP_DIR = PROJECT_ROOT / "stamp"


class DatasetHandler(BaseDatasetHandler):
    """Handler for Film Scan dataset"""
    
    def __init__(self):
        super().__init__('film_scan', config=__import__(__name__))
        self.db_config = DB_CONFIG
    
    def _get_db_connection(self):
        """Get PostgreSQL database connection"""
        return psycopg2.connect(**self.db_config)
    
    def query(self, position_type, position_data, site_constraints, 
              year_min, year_max, output_format, additional_filters):
        """
        Query film scan data from PostgreSQL database
        """
        conn = self._get_db_connection()
        cursor = conn.cursor()
        
        try:
            # Build SQL query
            query = "SELECT * FROM images WHERE 1=1"
            params = []
            
            # Site constraints (dir_type)
            if site_constraints:
                # Ensure all site constraints are strings, not dicts
                clean_sites = []
                for site in site_constraints:
                    if isinstance(site, dict):
                        site = site.get('value') or site.get('id') or str(site)
                    clean_sites.append(str(site))
                if clean_sites:
                    placeholders = ','.join(['%s'] * len(clean_sites))
                    query += f" AND dir_type IN ({placeholders})"
                    params.extend(clean_sites)
            
            # Year constraints (from scan_date or date_o)
            # scan_date is in YYYY-MM-DD format
            if year_min:
                query += " AND (scan_date >= %s OR (scan_date IS NULL AND date_o >= %s))"
                params.extend([f'{year_min}-01-01', f'{year_min}-01-01'])
            if year_max:
                query += " AND (scan_date <= %s OR (scan_date IS NULL AND date_o <= %s))"
                params.extend([f'{year_max}-12-31', f'{year_max}-12-31'])
            
            # Position constraints
            if position_type == 'rectangle' and position_data:
                min_ra = position_data.get('min_ra')
                max_ra = position_data.get('max_ra')
                min_dec = position_data.get('min_dec')
                max_dec = position_data.get('max_dec')
                
                print(f"DEBUG Position constraints: min_ra={min_ra}, max_ra={max_ra}, min_dec={min_dec}, max_dec={max_dec}", flush=True)
                
                if min_ra is not None and max_ra is not None:
                    query += " AND ra_deg BETWEEN %s AND %s"
                    params.extend([min_ra, max_ra])
                    print(f"DEBUG Applied RA constraint: {min_ra} to {max_ra}", flush=True)
                if min_dec is not None and max_dec is not None:
                    query += " AND dec_deg BETWEEN %s AND %s"
                    params.extend([min_dec, max_dec])
                    print(f"DEBUG Applied DEC constraint: {min_dec} to {max_dec}", flush=True)
            
            elif position_type == 'cone' and position_data:
                center_ra = position_data.get('center_ra')
                center_dec = position_data.get('center_dec')
                radius_deg = position_data.get('radius_arcsec', 0) / 3600.0  # Convert arcsec to degrees
                
                if center_ra is not None and center_dec is not None and radius_deg > 0:
                    # Use angular distance formula
                    query += """ AND (
                        acos(
                            sin(radians(%s)) * sin(radians(dec_deg)) +
                            cos(radians(%s)) * cos(radians(dec_deg)) *
                            cos(radians(ra_deg - %s))
                        ) * 180.0 / pi() <= %s
                    )"""
                    params.extend([center_dec, center_dec, center_ra, radius_deg])
            
            elif position_type == 'proximity' and position_data:
                positions = position_data.get('positions', [])
                # extract_position_data returns 'default_radius' key (from 'default_radius_arcsec' input)
                default_radius_arcsec = position_data.get('default_radius') or 60
                default_radius = default_radius_arcsec / 3600.0
                
                if positions:
                    # Build OR conditions for each position
                    proximity_conditions = []
                    for pos in positions:
                        # Handle both dict format {'ra': x, 'dec': y} and list format [ra, dec]
                        if isinstance(pos, dict):
                            pos_ra = pos.get('ra')
                            pos_dec = pos.get('dec')
                            pos_radius = (pos.get('radius_arcsec') or default_radius) / 3600.0
                        elif isinstance(pos, (list, tuple)) and len(pos) >= 2:
                            pos_ra = pos[0]
                            pos_dec = pos[1]
                            pos_radius = (pos[2] if len(pos) > 2 else default_radius) / 3600.0
                        else:
                            continue  # Skip invalid position format
                        
                        if pos_ra is not None and pos_dec is not None:
                            condition = """(
                                acos(
                                    sin(radians(%s)) * sin(radians(dec_deg)) +
                                    cos(radians(%s)) * cos(radians(dec_deg)) *
                                    cos(radians(ra_deg - %s))
                                ) * 180.0 / pi() <= %s
                            )"""
                            proximity_conditions.append(condition)
                            params.extend([pos_dec, pos_dec, pos_ra, pos_radius])
                    
                    if proximity_conditions:
                        query += " AND (" + " OR ".join(proximity_conditions) + ")"
            
            # Additional filters
            if additional_filters:
                print(f"DEBUG additional_filters type: {type(additional_filters)}, value: {additional_filters}", flush=True)
                
                # Handle nested dict structure: {'tele_id': {'value': '...'}}
                for key in ['object', 'tele_id', 'filter']:
                    if key in additional_filters:
                        filter_val = additional_filters[key]
                        print(f"DEBUG Filter {key}: type={type(filter_val)}, value={filter_val}", flush=True)
                        
                        # Extract value from dict if needed
                        if isinstance(filter_val, dict):
                            filter_val = filter_val.get('value') or filter_val.get('id') or str(filter_val)
                            print(f"DEBUG Extracted {key} value from dict: {filter_val}", flush=True)
                        
                        # Only apply if value is not empty
                        if filter_val and str(filter_val).strip():
                            if key == 'object':
                                query += " AND object ILIKE %s"
                                params.append(f"%{str(filter_val)}%")
                                print(f"DEBUG Applied object filter: {filter_val}", flush=True)
                            elif key == 'tele_id':
                                query += " AND tele_id = %s"
                                params.append(str(filter_val))
                                print(f"DEBUG Applied tele_id filter: {filter_val}", flush=True)
                            elif key == 'filter':
                                query += " AND filter = %s"
                                params.append(str(filter_val))
                                print(f"DEBUG Applied filter filter: {filter_val}", flush=True)
                        else:
                            print(f"DEBUG Skipping {key} filter (empty value)", flush=True)
            
            # Order by scan_date, scan_time (NULLS LAST to handle missing dates)
            query += " ORDER BY scan_date DESC NULLS LAST, scan_time DESC NULLS LAST"
            
            # Debug: Log query and params
            print(f"DEBUG Final query: {query}", flush=True)
            print(f"DEBUG Params count: {len(params)}", flush=True)
            print(f"DEBUG Params: {params}", flush=True)
            
            # Execute query
            # Ensure all params are scalar values (not dicts, lists, etc.)
            clean_params = []
            for i, p in enumerate(params):
                if isinstance(p, dict):
                    # This shouldn't happen - log error and convert
                    print(f"Warning: Parameter {i} is a dict: {p}", flush=True)
                    # Try to extract a meaningful value
                    if 'value' in p:
                        clean_params.append(p['value'])
                    elif 'id' in p:
                        clean_params.append(p['id'])
                    else:
                        clean_params.append(str(p))
                elif isinstance(p, list):
                    # Lists shouldn't be in params either
                    print(f"Warning: Parameter {i} is a list: {p}", flush=True)
                    clean_params.append(str(p))
                else:
                    clean_params.append(p)
            
            cursor.execute(query, clean_params)
            print(f"DEBUG Query executed, fetching results...", flush=True)
            
            # Fetch results
            columns = [desc[0] for desc in cursor.description]
            rows = cursor.fetchall()
            
            print(f"DEBUG Fetched {len(rows)} rows", flush=True)
            
            # Convert to list of dictionaries
            results = []
            for row in rows:
                result_dict = dict(zip(columns, row))
                # Add fits_file field for compatibility
                result_dict['fits_file'] = Path(result_dict['rel_path']).name
                results.append(result_dict)
            
            print(f"DEBUG Returning {len(results)} results", flush=True)
            return results
            
        except Exception as e:
            import traceback
            error_trace = traceback.format_exc()
            print(f"Database query error: {error_trace}", flush=True)
            raise
        finally:
            cursor.close()
            conn.close()
    
    def get_image_info(self, image_id):
        """
        Get image metadata for Aladin Lite
        image_id can be the SHA256 id or the rel_path
        """
        conn = self._get_db_connection()
        cursor = conn.cursor()
        
        try:
            # Try to find by id first, then by rel_path
            query = "SELECT ra_deg, dec_deg, rel_path FROM images WHERE id = %s OR rel_path = %s LIMIT 1"
            cursor.execute(query, (image_id, image_id))
            row = cursor.fetchone()
            
            if not row:
                # If not found, try to extract filename from image_id
                filename = Path(image_id).stem if '/' not in image_id else Path(image_id).name
                query = "SELECT ra_deg, dec_deg, rel_path FROM images WHERE rel_path LIKE %s LIMIT 1"
                cursor.execute(query, (f'%{filename}%',))
                row = cursor.fetchone()
            
            if row:
                ra, dec, rel_path = row
                
                # Get stamp filename
                fits_filename = Path(rel_path).stem + '.fits'
                stamp_path = STAMP_DIR / fits_filename
                
                return {
                    'ra': float(ra) if ra else 0.0,
                    'dec': float(dec) if dec else 0.0,
                    'fov': 0.1,  # 0.1 degree FOV for stamp images
                    'fits_url': f'/api/fits/film_scan/{fits_filename}',
                    'filename': fits_filename
                }
            else:
                # Return default values if not found
                return {
                    'ra': 0.0,
                    'dec': 0.0,
                    'fov': 0.1,
                    'fits_url': f'/api/fits/film_scan/{image_id}.fits',
                    'filename': f'{image_id}.fits'
                }
        finally:
            cursor.close()
            conn.close()
    
    def get_fits_path(self, filename):
        """Get full path to FITS stamp file"""
        # First try stamp directory
        stamp_path = STAMP_DIR / filename
        if stamp_path.exists():
            return str(stamp_path)
        
        # Fallback to original FITS file location
        # Extract base filename without extension
        base_name = Path(filename).stem
        
        # Try to find in database
        conn = self._get_db_connection()
        cursor = conn.cursor()
        
        try:
            query = "SELECT rel_path FROM images WHERE rel_path LIKE %s LIMIT 1"
            cursor.execute(query, (f'%{base_name}%',))
            row = cursor.fetchone()
            
            if row:
                rel_path = row[0]
                fits_path = PROJECT_ROOT / rel_path
                if fits_path.exists():
                    return str(fits_path)
        finally:
            cursor.close()
            conn.close()
        
        return None
    
    def get_frontend_config(self):
        """Get frontend configuration"""
        config = super().get_frontend_config()
        config.update({
            'sites': AVAILABLE_SITES,
            'columns': RESULT_COLUMNS,
            'has_images': HAS_IMAGES
        })
        return config

