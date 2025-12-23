"""
Flask application for webportal v3
ALMA Archive Query Interface-inspired astronomical data portal
Enhanced with MindDB integration for unified natural language queries
"""
from flask import Flask, render_template, jsonify, request, send_file, redirect
from flask_cors import CORS
import os
from pathlib import Path
import importlib.util
import sys

app = Flask(__name__)
CORS(app)

# Configuration
app.config['UPLOAD_FOLDER'] = os.path.join(os.path.dirname(__file__), 'static', 'fits')
app.config['DATASETS_FOLDER'] = os.path.join(os.path.dirname(__file__), 'datasets')
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024  # 100MB

# TAP and ADSQ service URLs
app.config['TAP_SERVICE_URL'] = os.getenv('TAP_SERVICE_URL', 'http://localhost:5051')
app.config['ADSQ_SERVICE_URL'] = os.getenv('ADSQ_SERVICE_URL', 'http://localhost:5052')

# MindDB configuration
app.config['MINDSDB_API_URL'] = os.getenv('MINDSDB_API_URL', 'http://localhost:47334')
app.config['MINDSDB_ENABLED'] = os.getenv('MINDSDB_ENABLED', 'true').lower() == 'true'

# Ensure directories exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['DATASETS_FOLDER'], exist_ok=True)

# Dataset registry - loaded at startup
DATASET_REGISTRY = {}

# WCS cache - in-memory cache for WCS information
# Key: (dataset_id, filename), Value: WCS tuple (crval1, crval2, crpix1, crpix2, cdelt1, cdelt2, ctype1, ctype2, equinox)
WCS_CACHE = {}
WCS_CACHE_MAX_SIZE = 10000  # Maximum number of entries to cache


def load_datasets():
    """Load all available datasets from the datasets folder"""
    import sys
    from datasets import base_handler
    sys.modules['datasets.base_handler'] = base_handler
    
    datasets_path = Path(app.config['DATASETS_FOLDER'])
    
    for dataset_dir in datasets_path.iterdir():
        if dataset_dir.is_dir() and (dataset_dir / 'config.py').exists():
            try:
                # Import dataset configuration
                module_name = f"datasets.{dataset_dir.name}.config"
                spec = importlib.util.spec_from_file_location(
                    module_name,
                    dataset_dir / 'config.py'
                )
                config_module = importlib.util.module_from_spec(spec)
                config_module.__package__ = f"datasets.{dataset_dir.name}"
                spec.loader.exec_module(config_module)
                
                dataset_id = dataset_dir.name
                DATASET_REGISTRY[dataset_id] = {
                    'id': dataset_id,
                    'name': config_module.DATASET_NAME,
                    'description': getattr(config_module, 'DATASET_DESCRIPTION', ''),
                    'handler': config_module.DatasetHandler(),
                    'config': config_module
                }
                print(f"Loaded dataset: {dataset_id}")
            except Exception as e:
                print(f"Error loading dataset {dataset_dir.name}: {e}")
                import traceback
                traceback.print_exc()


# Load datasets at startup
with app.app_context():
    load_datasets()


@app.route('/')
def index():
    """Main query interface page (ALMA-like) - v3 with unified query"""
    datasets = [
        {
            'id': ds['id'],
            'name': ds['name'],
            'description': ds['description']
        }
        for ds in DATASET_REGISTRY.values()
    ]
    # Use v3 template with unified query interface
    return render_template('query/index_v3.html', datasets=datasets)


@app.route('/datasets')
def datasets_page():
    """Dataset selection page - moved from root to /datasets"""
    datasets = [
        {
            'id': ds['id'],
            'name': ds['name'],
            'description': ds['description']
        }
        for ds in DATASET_REGISTRY.values()
    ]
    return render_template('base/index.html', datasets=datasets)


@app.route('/api/datasets')
def list_datasets():
    """List all available datasets"""
    datasets = [
        {
            'id': ds['id'],
            'name': ds['name'],
            'description': ds['description']
        }
        for ds in DATASET_REGISTRY.values()
    ]
    return jsonify(datasets)


@app.route('/api/name-resolver', methods=['POST'])
def name_resolver():
    """
    Name resolver service - supports SIMBAD and Sesame
    Resolves astronomical object names to coordinates
    """
    data = request.get_json()
    object_name = data.get('name', '').strip()
    resolver_type = data.get('resolver', 'sesame').lower()  # Default to Sesame
    
    if not object_name:
        return jsonify({'error': 'Object name required'}), 400
    
    try:
        import requests
        import xml.etree.ElementTree as ET
        import re
        
        if resolver_type == 'sesame':
            # Use Sesame resolver (default)
            try:
                result = _resolve_with_sesame(object_name)
                # Check if Sesame succeeded
                if hasattr(result, 'get_json'):
                    data = result.get_json()
                    if data.get('success', False):
                        return result
                    # Sesame failed, try SIMBAD as fallback
                    return _resolve_with_simbad(object_name)
                else:
                    # Unexpected result format, try SIMBAD
                    return _resolve_with_simbad(object_name)
            except Exception as e:
                # Sesame raised an exception, try SIMBAD as fallback
                return _resolve_with_simbad(object_name)
        else:
            # Use SIMBAD resolver
            return _resolve_with_simbad(object_name)
            
    except Exception as e:
        return jsonify({'error': str(e)}), 500


def _resolve_with_simbad(object_name):
    """Resolve object name using SIMBAD service"""
    import requests
    import xml.etree.ElementTree as ET
    
    try:
        simbad_url = "http://simbad.u-strasbg.fr/simbad/sim-id"
        params = {
            'Ident': object_name,
            'output.format': 'VOTable'
        }
        response = requests.get(simbad_url, params=params, timeout=10)
        
        if response.status_code == 200:
            # Parse VOTable XML
            try:
                root = ET.fromstring(response.content)
                
                # Find field indices for RA_d and DEC_d
                ra_index = None
                dec_index = None
                field_index = 0
                
                # Try VOTable 1.2 namespace first
                for field in root.iter('{http://www.ivoa.net/xml/VOTable/v1.2}FIELD'):
                    name = field.get('name', '')
                    if name == 'RA_d':
                        ra_index = field_index
                    elif name == 'DEC_d':
                        dec_index = field_index
                    field_index += 1
                
                # If not found, try VOTable 1.4 namespace
                if ra_index is None or dec_index is None:
                    field_index = 0
                    for field in root.iter('{http://www.ivoa.net/xml/VOTable/v1.4}FIELD'):
                        name = field.get('name', '')
                        if name == 'RA_d':
                            ra_index = field_index
                        elif name == 'DEC_d':
                            dec_index = field_index
                        field_index += 1
                
                # Extract values from first data row
                if ra_index is not None and dec_index is not None:
                    # Try VOTable 1.2 namespace
                    for tr in root.iter('{http://www.ivoa.net/xml/VOTable/v1.2}TR'):
                        tds = tr.findall('{http://www.ivoa.net/xml/VOTable/v1.2}TD')
                        if len(tds) > max(ra_index, dec_index):
                            ra_text = tds[ra_index].text if tds[ra_index].text else ''
                            dec_text = tds[dec_index].text if tds[dec_index].text else ''
                            
                            try:
                                # Remove leading zeros and parse
                                ra = float(ra_text.strip())
                                dec = float(dec_text.strip())
                                
                                if ra is not None and dec is not None:
                                    return jsonify({
                                        'success': True,
                                        'name': object_name,
                                        'ra': ra,
                                        'dec': dec,
                                        'resolver': 'simbad'
                                    })
                            except (ValueError, IndexError):
                                pass
                        break
                    
                    # Try VOTable 1.4 namespace if 1.2 didn't work
                    for tr in root.iter('{http://www.ivoa.net/xml/VOTable/v1.4}TR'):
                        tds = tr.findall('{http://www.ivoa.net/xml/VOTable/v1.4}TD')
                        if len(tds) > max(ra_index, dec_index):
                            ra_text = tds[ra_index].text if tds[ra_index].text else ''
                            dec_text = tds[dec_index].text if tds[dec_index].text else ''
                            
                            try:
                                ra = float(ra_text.strip())
                                dec = float(dec_text.strip())
                                
                                if ra is not None and dec is not None:
                                    return jsonify({
                                        'success': True,
                                        'name': object_name,
                                        'ra': ra,
                                        'dec': dec,
                                        'resolver': 'simbad'
                                    })
                            except (ValueError, IndexError):
                                pass
                        break
                
                # Parsing failed
                return jsonify({
                    'success': False,
                    'error': 'Could not extract coordinates from SIMBAD response'
                })
                    
            except (ET.ParseError, ValueError, IndexError) as e:
                return jsonify({
                    'success': False,
                    'error': f'Could not parse SIMBAD response: {str(e)}'
                })
        else:
            return jsonify({
                'success': False,
                'error': 'SIMBAD service unavailable'
            }), 503
    except Exception as e:
        return jsonify({
            'success': False,
            'error': str(e)
        }), 500


def _parse_natural_language_query(query: str, limit: int = 1000) -> str:
    """
    Parse natural language query and convert to SQL
    Supports patterns like:
    - "find images of [object name]"
    - "show images of [object name]"
    - "images of [object name]"
    - "find images near RA [ra], Dec [dec]"
    - "show images from [year] to [year]"
    """
    import re
    import requests
    
    query_lower = query.lower().strip()
    
    # Pattern 1: Find/show images of [object name]
    # Examples: "find images of Centauro A", "show images of M31"
    object_pattern = r'(?:find|show|get|search for|look for)\s+(?:images?|observations?|data)\s+(?:of|for)\s+(.+?)(?:\s+from|\s+to|\s+near|\s+between|$)'
    match = re.search(object_pattern, query_lower)
    if match:
        object_name = match.group(1).strip()
        # Remove trailing words that might be part of date/year filters
        object_name = re.sub(r'\s+(?:from|to|between|in|during|after|before).*$', '', object_name).strip()
        
        if object_name:
            # Resolve object name to coordinates
            try:
                # Use internal name resolver
                resolver_result = _resolve_with_sesame(object_name)
                if resolver_result and hasattr(resolver_result, 'get_json'):
                    result_data = resolver_result.get_json()
                    if result_data.get('success') and result_data.get('ra') and result_data.get('dec'):
                        ra = result_data['ra']
                        dec = result_data['dec']
                        # Search within 1 degree radius (cone search)
                        radius_deg = 1.0
                        # Build SQL query with cone search
                        sql = f"""
                        SELECT * FROM astrodb.images 
                        WHERE ra_deg BETWEEN {ra - radius_deg} AND {ra + radius_deg}
                        AND dec_deg BETWEEN {dec - radius_deg} AND {dec + radius_deg}
                        LIMIT {limit}
                        """
                        return sql.strip()
                # If Sesame failed, try SIMBAD
                resolver_result = _resolve_with_simbad(object_name)
                if resolver_result and hasattr(resolver_result, 'get_json'):
                    result_data = resolver_result.get_json()
                    if result_data.get('success') and result_data.get('ra') and result_data.get('dec'):
                        ra = result_data['ra']
                        dec = result_data['dec']
                        radius_deg = 1.0
                        sql = f"""
                        SELECT * FROM astrodb.images 
                        WHERE ra_deg BETWEEN {ra - radius_deg} AND {ra + radius_deg}
                        AND dec_deg BETWEEN {dec - radius_deg} AND {dec + radius_deg}
                        LIMIT {limit}
                        """
                        return sql.strip()
            except Exception as e:
                # Name resolution failed
                pass
    
    # Pattern 2: Find images near coordinates
    # Example: "find images near RA 10.5, Dec 41.2"
    coord_pattern = r'(?:ra|right ascension)\s*:?\s*([0-9.]+).*?(?:dec|declination)\s*:?\s*([+-]?[0-9.]+)'
    match = re.search(coord_pattern, query_lower)
    if match:
        ra = float(match.group(1))
        dec = float(match.group(2))
        radius_deg = 1.0
        sql = f"""
        SELECT * FROM astrodb.images 
        WHERE ra_deg BETWEEN {ra - radius_deg} AND {ra + radius_deg}
        AND dec_deg BETWEEN {dec - radius_deg} AND {dec + radius_deg}
        LIMIT {limit}
        """
        return sql.strip()
    
    # Pattern 3: Year range
    # Example: "find images from 1950 to 1970"
    year_pattern = r'(?:from|between)\s+(\d{4})\s+(?:to|and)\s+(\d{4})'
    match = re.search(year_pattern, query_lower)
    if match:
        year_min = int(match.group(1))
        year_max = int(match.group(2))
        sql = f"""
        SELECT * FROM astrodb.images 
        WHERE EXTRACT(YEAR FROM date_o::date) BETWEEN {year_min} AND {year_max}
        LIMIT {limit}
        """
        return sql.strip()
    
    # Pattern 4: Count queries
    # Example: "count images", "how many images"
    if re.search(r'(?:count|how many|number of)', query_lower):
        sql = "SELECT COUNT(*) as count FROM astrodb.images"
        return sql.strip()
    
    # Default: return all images (with limit)
    if re.search(r'(?:all|list|show|get)\s+(?:images?|observations?|data)', query_lower):
        sql = f"SELECT * FROM astrodb.images LIMIT {limit}"
        return sql.strip()
    
    return None


def _parse_natural_language_query(query: str, limit: int = 1000) -> str:
    """
    Parse natural language query and convert to SQL
    Supports patterns like:
    - "find images of [object name]"
    - "show images of [object name]"
    - "images of [object name]"
    - "query: find images of [object name]"
    - "find images near RA [ra], Dec [dec]"
    - "show images from [year] to [year]"
    """
    import re
    
    # Remove "query:" prefix if present (from frontend)
    query_clean = re.sub(r'^query:\s*', '', query, flags=re.IGNORECASE).strip()
    query_lower = query_clean.lower().strip()
    
    # Pattern 1: Find/show images of [object name]
    # Examples: "find images of Centauro A", "show images of M31"
    object_pattern = r'(?:find|show|get|search for|look for)\s+(?:images?|observations?|data)\s+(?:of|for)\s+(.+?)(?:\s+from|\s+to|\s+near|\s+between|$)'
    match = re.search(object_pattern, query_lower)
    if match:
        object_name = match.group(1).strip()
        # Remove trailing words that might be part of date/year filters
        object_name = re.sub(r'\s+(?:from|to|between|in|during|after|before).*$', '', object_name).strip()
        
        if object_name:
            # Resolve object name to coordinates
            try:
                # Use internal name resolver
                resolver_result = _resolve_with_sesame(object_name)
                if resolver_result and hasattr(resolver_result, 'get_json'):
                    result_data = resolver_result.get_json()
                    if result_data.get('success') and result_data.get('ra') and result_data.get('dec'):
                        ra = result_data['ra']
                        dec = result_data['dec']
                        # Search within 1 degree radius (cone search)
                        radius_deg = 1.0
                        # Build SQL query with cone search
                        sql = f"""
                        SELECT * FROM astrodb.images 
                        WHERE ra_deg BETWEEN {ra - radius_deg} AND {ra + radius_deg}
                        AND dec_deg BETWEEN {dec - radius_deg} AND {dec + radius_deg}
                        LIMIT {limit}
                        """
                        return sql.strip()
                # If Sesame failed, try SIMBAD
                resolver_result = _resolve_with_simbad(object_name)
                if resolver_result and hasattr(resolver_result, 'get_json'):
                    result_data = resolver_result.get_json()
                    if result_data.get('success') and result_data.get('ra') and result_data.get('dec'):
                        ra = result_data['ra']
                        dec = result_data['dec']
                        radius_deg = 1.0
                        sql = f"""
                        SELECT * FROM astrodb.images 
                        WHERE ra_deg BETWEEN {ra - radius_deg} AND {ra + radius_deg}
                        AND dec_deg BETWEEN {dec - radius_deg} AND {dec + radius_deg}
                        LIMIT {limit}
                        """
                        return sql.strip()
            except Exception as e:
                # Name resolution failed
                pass
    
    # Pattern 2: Find images near coordinates
    # Example: "find images near RA 10.5, Dec 41.2"
    coord_pattern = r'(?:ra|right ascension)\s*:?\s*([0-9.]+).*?(?:dec|declination)\s*:?\s*([+-]?[0-9.]+)'
    match = re.search(coord_pattern, query_lower)
    if match:
        ra = float(match.group(1))
        dec = float(match.group(2))
        radius_deg = 1.0
        sql = f"""
        SELECT * FROM astrodb.images 
        WHERE ra_deg BETWEEN {ra - radius_deg} AND {ra + radius_deg}
        AND dec_deg BETWEEN {dec - radius_deg} AND {dec + radius_deg}
        LIMIT {limit}
        """
        return sql.strip()
    
    # Pattern 3: Year range
    # Example: "find images from 1950 to 1970"
    year_pattern = r'(?:from|between)\s+(\d{4})\s+(?:to|and)\s+(\d{4})'
    match = re.search(year_pattern, query_lower)
    if match:
        year_min = int(match.group(1))
        year_max = int(match.group(2))
        sql = f"""
        SELECT * FROM astrodb.images 
        WHERE EXTRACT(YEAR FROM date_o::date) BETWEEN {year_min} AND {year_max}
        LIMIT {limit}
        """
        return sql.strip()
    
    # Pattern 4: Count queries
    # Example: "count images", "how many images"
    if re.search(r'(?:count|how many|number of)', query_lower):
        sql = "SELECT COUNT(*) as count FROM astrodb.images"
        return sql.strip()
    
    # Default: return all images (with limit)
    if re.search(r'(?:all|list|show|get)\s+(?:images?|observations?|data)', query_lower):
        sql = f"SELECT * FROM astrodb.images LIMIT {limit}"
        return sql.strip()
    
    return None


def _resolve_with_sesame(object_name):
    """Resolve object name using Sesame service"""
    import requests
    import xml.etree.ElementTree as ET
    import re
    
    try:
        # Try HTTPS first, fallback to HTTP
        sesame_urls = [
            "https://cds.u-strasbg.fr/cgi-bin/nph-sesame/-oxp/SNV",
            "http://cds.u-strasbg.fr/cgi-bin/nph-sesame/-oxp/SNV"
        ]
        
        response = None
        last_error = None
        
        for sesame_url in sesame_urls:
            try:
                params = {'name': object_name}
                response = requests.get(sesame_url, params=params, timeout=10)
                if response.status_code == 200:
                    break
            except (requests.exceptions.RequestException, 
                    requests.exceptions.ConnectionError,
                    requests.exceptions.Timeout,
                    requests.exceptions.SSLError,
                    Exception) as e:
                last_error = e
                continue
        
        if response is None or response.status_code != 200:
            # If all attempts failed, return error to trigger SIMBAD fallback
            return jsonify({
                'success': False,
                'error': f'Sesame service unavailable: {str(last_error) if last_error else "Connection failed"}'
            })
        
        if response.status_code == 200:
            # Parse XML response
            try:
                root = ET.fromstring(response.content)
                ra = None
                dec = None
                
                # Look for coordinates in Sesame XML - try multiple paths
                # Path 1: Resolver -> Target -> jpos
                for resolver in root.findall('.//Resolver'):
                    for target in resolver.findall('Target'):
                        jpos = target.find('jpos')
                        if jpos is not None and jpos.text:
                            coord_text = jpos.text.strip()
                            # Parse "RA Dec" format (space-separated)
                            parts = coord_text.split()
                            if len(parts) >= 2:
                                try:
                                    ra = float(parts[0])
                                    dec = float(parts[1])
                                    break
                                except ValueError:
                                    pass
                        if ra is not None:
                            break
                    if ra is not None:
                        break
                
                # Path 2: Direct Target -> jpos
                if ra is None or dec is None:
                    for target in root.findall('.//Target'):
                        jpos = target.find('jpos')
                        if jpos is not None and jpos.text:
                            coord_text = jpos.text.strip()
                            parts = coord_text.split()
                            if len(parts) >= 2:
                                try:
                                    ra = float(parts[0])
                                    dec = float(parts[1])
                                    break
                                except ValueError:
                                    pass
                
                if ra is not None and dec is not None:
                    return jsonify({
                        'success': True,
                        'name': object_name,
                        'ra': ra,
                        'dec': dec,
                        'resolver': 'sesame'
                    })
                else:
                    # Try regex fallback as last resort
                    content = response.text
                    # Look for patterns like "10.684708 41.268750" or "10.684708 +41.268750"
                    coord_match = re.search(r'(\d+\.?\d*)\s+([+-]?\d+\.?\d*)', content)
                    if coord_match:
                        try:
                            ra = float(coord_match.group(1))
                            dec = float(coord_match.group(2))
                            return jsonify({
                                'success': True,
                                'name': object_name,
                                'ra': ra,
                                'dec': dec,
                                'resolver': 'sesame'
                            })
                        except ValueError:
                            pass
                    
                    return jsonify({
                        'success': False,
                        'error': 'Could not extract coordinates from resolver response'
                    })
            except ET.ParseError as e:
                return jsonify({
                    'success': False,
                    'error': f'Could not parse resolver response: {str(e)}'
                })
        else:
            return jsonify({'error': 'Name resolver service unavailable'}), 503
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/query/<dataset_id>', methods=['POST'])
def query_data(dataset_id):
    """
    Generic query endpoint - uses MindDB if enabled, otherwise delegates to dataset handler
    """
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    data = request.get_json()
    
    # Check if MindDB should be used
    use_mindsdb = app.config.get('MINDSDB_ENABLED', True) and data.get('use_mindsdb', True)
    
    try:
        # Debug logging
        print(f"DEBUG /api/query/{dataset_id} received:", flush=True)
        print(f"  use_mindsdb: {use_mindsdb}", flush=True)
        print(f"  position_type: {data.get('position_type')}", flush=True)
        
        # Extract position data
        position_data = _extract_position_data(data)
        
        # Extract common query parameters
        query_params = {
            'position_type': data.get('position_type', 'none'),
            'position_data': position_data,
            'site_constraints': data.get('sites', []),
            'year_min': data.get('year_min'),
            'year_max': data.get('year_max'),
            'output_format': data.get('format', 'json'),
            'additional_filters': data.get('filters', {})
        }
        
        # Use MindDB if enabled
        if use_mindsdb:
            try:
                from utils.mindsdb_query_translator import MindsDBQueryTranslator
                translator = MindsDBQueryTranslator()
                
                # Translate to SQL
                sql_query = translator.translate_to_sql(dataset_id, query_params)
                print(f"DEBUG MindDB SQL: {sql_query}", flush=True)
                
                # Execute query
                results = translator.execute_query(sql_query)
                
                # Convert results to dict format if needed
                if results and isinstance(results[0], list):
                    # Table format - need to get column names
                    # For now, return as-is (this is a limitation)
                    results = [{'row': row} for row in results]
                
                print(f"DEBUG MindDB query returned {len(results)} results", flush=True)
                
            except Exception as mindsdb_error:
                print(f"WARNING: MindDB query failed, falling back to handler: {mindsdb_error}", flush=True)
                # Fall back to dataset handler
                dataset = DATASET_REGISTRY[dataset_id]
                handler = dataset['handler']
                results = handler.query(**query_params)
        else:
            # Use dataset handler (legacy mode)
            dataset = DATASET_REGISTRY[dataset_id]
            handler = dataset['handler']
            results = handler.query(**query_params)
        
        print(f"DEBUG Query returned {len(results)} results", flush=True)
        if len(results) >= 1000:
            print(f"WARNING: Query hit LIMIT 1000 - there may be more results!", flush=True)
        
        # Format output
        output_format = query_params['output_format']
        if output_format == 'csv':
            return _format_csv(results, dataset_id)
        elif output_format == 'votable':
            from result_app.backend.formatters import format_votable
            return format_votable(results, dataset_id)
        else:
            return jsonify({
                'success': True,
                'count': len(results),
                'results': results,
                'query_engine': 'mindsdb' if use_mindsdb else 'handler'
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


def _extract_position_data(data):
    """Extract position constraint data from request"""
    position_type = data.get('position_type', 'none')
    
    if position_type == 'rectangle':
        return {
            'min_ra': data.get('min_ra'),
            'min_dec': data.get('min_dec'),
            'max_ra': data.get('max_ra'),
            'max_dec': data.get('max_dec')
        }
    elif position_type == 'cone':
        return {
            'center_ra': data.get('center_ra'),
            'center_dec': data.get('center_dec'),
            'radius_arcsec': data.get('radius_arcsec')
        }
    elif position_type == 'proximity':
        return {
            'positions': data.get('positions', []),
            'default_radius': data.get('default_radius_arcsec')
        }
    return {}


def _format_csv(results, dataset_id):
    """Format results as CSV"""
    if not results:
        return '', 204
    
    import csv
    import io
    
    output = io.StringIO()
    if results:
        writer = csv.DictWriter(output, fieldnames=results[0].keys())
        writer.writeheader()
        writer.writerows(results)
    
    from flask import Response
    return Response(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': f'attachment; filename={dataset_id}_results.csv'}
    )


# TAP Service Integration
@app.route('/api/tap/capabilities', methods=['GET'])
def tap_capabilities():
    """Proxy TAP capabilities endpoint"""
    try:
        import requests
        response = requests.get(f"{app.config['TAP_SERVICE_URL']}/tap", timeout=5)
        response.raise_for_status()
        return jsonify(response.json())
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/tap/tables', methods=['GET'])
def tap_tables():
    """Proxy TAP tables endpoint"""
    try:
        import requests
        response = requests.get(f"{app.config['TAP_SERVICE_URL']}/tap/tables", timeout=5)
        response.raise_for_status()
        return jsonify(response.json())
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/tap/query', methods=['GET', 'POST'])
def tap_query():
    """Proxy TAP query endpoint"""
    try:
        import requests
        
        if request.method == 'POST':
            data = request.get_json()
            query = data.get('query', '')
            format_type = data.get('format', 'json')
            maxrec = data.get('maxrec', 2000)
        else:
            query = request.args.get('QUERY', '')
            format_type = request.args.get('FORMAT', 'json')
            maxrec = request.args.get('MAXREC', 2000)
        
        if not query:
            return jsonify({'error': 'QUERY parameter is required'}), 400
        
        params = {
            'QUERY': query,
            'FORMAT': format_type,
            'MAXREC': maxrec
        }
        
        response = requests.get(f"{app.config['TAP_SERVICE_URL']}/tap/sync", params=params, timeout=30)
        response.raise_for_status()
        
        if format_type == 'json':
            return jsonify(response.json())
        elif format_type == 'csv':
            from flask import Response
            return Response(response.text, mimetype='text/csv')
        else:  # votable
            from flask import Response
            return Response(response.text, mimetype='application/x-votable+xml')
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ADSQ Service Integration
@app.route('/api/adsq/info', methods=['GET'])
def adsq_info():
    """Proxy ADSQ info endpoint"""
    try:
        import requests
        response = requests.get(f"{app.config['ADSQ_SERVICE_URL']}/adsq", timeout=5)
        response.raise_for_status()
        return jsonify(response.json())
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/adsq/tables', methods=['GET'])
def adsq_tables():
    """Proxy ADSQ tables endpoint"""
    try:
        import requests
        response = requests.get(f"{app.config['ADSQ_SERVICE_URL']}/adsq/tables", timeout=5)
        response.raise_for_status()
        return jsonify(response.json())
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/adsq/query', methods=['GET', 'POST'])
def adsq_query():
    """Proxy ADSQ query endpoint"""
    try:
        import requests
        
        if request.method == 'POST':
            data = request.get_json()
            query = data.get('query', '')
            format_type = data.get('format', 'json')
        else:
            query = request.args.get('query', '')
            format_type = request.args.get('format', 'json')
        
        if not query:
            return jsonify({'error': 'query parameter is required'}), 400
        
        params = {
            'query': query,
            'format': format_type
        }
        
        response = requests.get(f"{app.config['ADSQ_SERVICE_URL']}/adsq/query", params=params, timeout=30)
        response.raise_for_status()
        
        if format_type == 'json':
            return jsonify(response.json())
        elif format_type == 'csv':
            from flask import Response
            return Response(response.text, mimetype='text/csv')
        else:
            return jsonify(response.json())
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# MindDB Integration Endpoints
@app.route('/api/mindsdb/query', methods=['POST'])
def mindsdb_natural_language_query():
    """
    Natural language query endpoint using MindDB
    Unifies name resolver, coordinate search, year filter, and TAP service
    """
    if not app.config.get('MINDSDB_ENABLED', True):
        return jsonify({'error': 'MindDB is not enabled'}), 503
    
    data = request.get_json()
    query = data.get('query', '').strip()
    dataset_id = data.get('dataset_id', 'legacy_plate')
    limit = data.get('limit', 1000)
    
    if not query:
        return jsonify({'error': 'Query is required'}), 400
    
    try:
        from utils.mindsdb_client import MindsDBClient
        from utils.mindsdb_query_translator import MindsDBQueryTranslator
        import re
        
        mindsdb_url = app.config.get('MINDSDB_API_URL', 'http://localhost:47334')
        client = MindsDBClient(api_url=mindsdb_url)
        translator = MindsDBQueryTranslator(api_url=mindsdb_url)
        
        # Check if it's already SQL
        if query.strip().upper().startswith('SELECT'):
            # Direct SQL query
            results = translator.execute_query(query)
        else:
            # Natural language query - parse and convert to SQL
            sql_query = _parse_natural_language_query(query, limit)
            if sql_query:
                results = translator.execute_query(sql_query)
            else:
                return jsonify({
                    'error': 'Could not parse natural language query',
                    'hint': 'Try queries like: "find images of M31" or "show images near RA 10.5, Dec 41.2"',
                    'example_sql': 'SELECT * FROM astrodb.images WHERE ra_deg BETWEEN 10 AND 11 LIMIT 10'
                }), 400
        
        # Check for errors
        if isinstance(results, dict) and results.get('type') == 'error':
            return jsonify({
                'error': results.get('error_message', 'Query failed'),
                'details': results
            }), 400
        
        return jsonify({
            'success': True,
            'count': len(results) if isinstance(results, list) else 0,
            'results': results,
            'query': query
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/mindsdb/sql', methods=['POST'])
def mindsdb_sql_query():
    """
    Direct SQL query endpoint using MindDB
    """
    if not app.config.get('MINDSDB_ENABLED', True):
        return jsonify({'error': 'MindDB is not enabled'}), 503
    
    data = request.get_json()
    sql_query = data.get('query', '').strip()
    
    if not sql_query:
        return jsonify({'error': 'SQL query is required'}), 400
    
    if not sql_query.upper().startswith('SELECT'):
        return jsonify({'error': 'Only SELECT queries are allowed'}), 400
    
    try:
        from utils.mindsdb_client import MindsDBClient
        from utils.mindsdb_query_translator import MindsDBQueryTranslator
        
        mindsdb_url = app.config.get('MINDSDB_API_URL', 'http://localhost:47334')
        client = MindsDBClient(api_url=mindsdb_url)
        translator = MindsDBQueryTranslator(api_url=mindsdb_url)
        
        # Execute query through translator for proper formatting
        results = translator.execute_query(sql_query)
        
        # Check for errors
        if isinstance(results, dict) and results.get('type') == 'error':
            return jsonify({
                'error': results.get('error_message', 'Query failed'),
                'details': results
            }), 400
        
        # Results should already be formatted as list of dicts by translator
        # But handle edge case where it's still in table format
        if isinstance(results, dict) and results.get('type') == 'table':
            column_names = results.get('column_names', [])
            data = results.get('data', [])
            # Convert to list of dicts
            if column_names and data:
                formatted_results = []
                for row in data:
                    if isinstance(row, list):
                        row_dict = {}
                        for i, col_name in enumerate(column_names):
                            col_key = col_name if isinstance(col_name, str) else (
                                col_name[0] if isinstance(col_name, list) and len(col_name) > 0 else f'col_{i}'
                            )
                            row_dict[col_key] = row[i] if i < len(row) else None
                        formatted_results.append(row_dict)
                results = formatted_results
        
        response_data = {
            'success': True,
            'count': len(results) if isinstance(results, list) else 0,
            'results': results,
            'query': sql_query
        }
        
        return jsonify(response_data)
    except Exception as e:
        import traceback
        print(f"Error in mindsdb_sql_query: {e}", flush=True)
        print(traceback.format_exc(), flush=True)
        return jsonify({'error': str(e)}), 500


@app.route('/api/mindsdb/status', methods=['GET'])
def mindsdb_status():
    """Check MindDB connection status"""
    try:
        from utils.mindsdb_client import MindsDBClient
        
        mindsdb_url = app.config.get('MINDSDB_API_URL', 'http://localhost:47334')
        client = MindsDBClient(api_url=mindsdb_url)
        is_running = client.ping()
        
        return jsonify({
            'enabled': app.config.get('MINDSDB_ENABLED', True),
            'api_url': app.config.get('MINDSDB_API_URL', 'http://localhost:47334'),
            'running': is_running,
            'status': 'connected' if is_running else 'disconnected'
        })
    except Exception as e:
        return jsonify({
            'enabled': app.config.get('MINDSDB_ENABLED', True),
            'running': False,
            'status': 'error',
            'error': str(e)
        }), 503


@app.route('/api/fits/<dataset_id>/<path:filename>', methods=['GET', 'HEAD', 'OPTIONS'])
def serve_fits(dataset_id, filename):
    """Serve FITS files for a specific dataset with CORS support and WCS generation"""
    # Handle CORS preflight request
    if request.method == 'OPTIONS':
        response = jsonify({})
        response.headers['Access-Control-Allow-Origin'] = '*'
        response.headers['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Range, Accept'
        response.headers['Access-Control-Max-Age'] = '3600'
        return response
    
    if dataset_id not in DATASET_REGISTRY:
        response = jsonify({'error': 'Dataset not found'})
        response.headers['Access-Control-Allow-Origin'] = '*'
        return response, 404
    
    dataset = DATASET_REGISTRY[dataset_id]
    handler = dataset['handler']
    
    # Get FITS file path from handler
    fits_path = handler.get_fits_path(filename)
    if not fits_path or not os.path.exists(fits_path):
        # If not found via handler, try static path
        static_fits_path = os.path.join(app.config['UPLOAD_FOLDER'], dataset_id, filename)
        if os.path.exists(static_fits_path):
            fits_path = static_fits_path
        else:
            response = jsonify({'error': 'FITS file not found'})
            response.headers['Access-Control-Allow-Origin'] = '*'
            return response, 404
    
    # Check if WCS headers exist, if not, try to get from database and add them
    try:
        from astropy.io import fits as pyfits
        from astropy.wcs import WCS
        
        # Quick check if WCS exists in file
        with pyfits.open(fits_path, mode='readonly') as hdul:
            hdr = hdul[0].header
            has_wcs = 'CTYPE1' in hdr and 'CTYPE2' in hdr
        
        # If no WCS, try to get from database
        if not has_wcs:
            try:
                import psycopg2
                
                # Get database connection info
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
                
                if db_password:
                    conn = psycopg2.connect(
                        host='localhost',
                        port=5462,
                        database='astrodb',
                        user='postgres',
                        password=db_password
                    )
                    cursor = conn.cursor()
                    
                    # Check cache first (fastest option - O(1) lookup)
                    cache_key = (dataset_id, filename)
                    if cache_key in WCS_CACHE:
                        wcs_row = WCS_CACHE[cache_key]
                        print(f"Using cached WCS for {filename} (cache hit)", flush=True)
                    else:
                        # Query for WCS information from wcs_info table
                        base_filename = os.path.basename(filename)
                        cursor.execute("""
                            SELECT w.crval1, w.crval2, w.crpix1, w.crpix2, 
                                   w.cdelt1, w.cdelt2, w.ctype1, w.ctype2, w.equinox
                            FROM wcs_info w
                            JOIN images i ON w.image_id = i.id
                            WHERE i.rel_path = %s OR i.rel_path LIKE %s
                            LIMIT 1
                        """, (filename, f'%{base_filename}'))
                        
                        wcs_row = cursor.fetchone()
                        
                        # Cache the result if found (and cache not too large)
                        if wcs_row and len(WCS_CACHE) < WCS_CACHE_MAX_SIZE:
                            WCS_CACHE[cache_key] = wcs_row
                            print(f"Cached WCS for {filename} (cache size: {len(WCS_CACHE)})", flush=True)
                    
                    if wcs_row:
                        # WCS found in database - add to FITS file
                        # wcs_row: (crval1, crval2, crpix1, crpix2, cdelt1, cdelt2, ctype1, ctype2, equinox)
                        try:
                            # Create WCS object from database values
                            w = WCS(naxis=2)
                            w.wcs.crval = [wcs_row[0], wcs_row[1]]  # crval1, crval2
                            w.wcs.crpix = [wcs_row[2], wcs_row[3]]  # crpix1, crpix2
                            w.wcs.cdelt = [wcs_row[4], wcs_row[5]]  # cdelt1, cdelt2
                            w.wcs.ctype = [wcs_row[6] or 'RA---TAN', wcs_row[7] or 'DEC--TAN']
                            w.wcs.equinox = wcs_row[8] or 2000.0
                            
                            # Update FITS header with WCS
                            with pyfits.open(fits_path, mode='update') as hdul:
                                hdul[0].header.update(w.to_header())
                                # Create temporary file with updated header
                                import tempfile
                                temp_fd, temp_fits_path = tempfile.mkstemp(suffix='.fits', prefix='wcs_')
                                os.close(temp_fd)
                                hdul.writeto(temp_fits_path, overwrite=True)
                                fits_path = temp_fits_path
                            
                            print(f"Added WCS to {filename} from database (RA={wcs_row[0]:.6f}, DEC={wcs_row[1]:.6f})", flush=True)
                        except Exception as wcs_error:
                            print(f"Error adding WCS from database (non-fatal): {wcs_error}", flush=True)
                    else:
                        # No WCS in database - try to generate it (fallback)
                        cursor.execute("""
                            SELECT ra_deg, dec_deg, hdr_json 
                            FROM images 
                            WHERE rel_path = %s OR rel_path LIKE %s
                            LIMIT 1
                        """, (filename, f'%{base_filename}'))
                        
                        row = cursor.fetchone()
                        if row and row[0] and row[1]:
                            ra_deg = row[0]
                            dec_deg = row[1]
                            
                            # Generate WCS using utility
                            utils_path = os.path.join(os.path.dirname(__file__), 'utils')
                            if utils_path not in sys.path:
                                sys.path.insert(0, utils_path)
                            
                            from wcs_generator import generate_wcs_from_header
                            
                            temp_fits_path = generate_wcs_from_header(
                                fits_path, 
                                ra_deg=ra_deg, 
                                dec_deg=dec_deg
                            )
                            fits_path = temp_fits_path
                            print(f"Generated WCS for {filename} (RA={ra_deg:.6f}, DEC={dec_deg:.6f})", flush=True)
                    
                    cursor.close()
                    conn.close()
            except Exception as db_error:
                print(f"Database query error (non-fatal): {db_error}", flush=True)
    
    except Exception as e:
        print(f"Error checking/adding WCS (non-fatal): {e}", flush=True)
        # Continue with original file
    
    # Serve the FITS file
    response = send_file(fits_path, mimetype='application/fits')
    
    # Add CORS headers for Aladin Lite
    response.headers['Access-Control-Allow-Origin'] = '*'
    response.headers['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
    response.headers['Access-Control-Allow-Headers'] = 'Content-Type, Range, Accept'
    response.headers['Access-Control-Expose-Headers'] = 'Content-Length, Content-Range'
    
    # Note: Temporary files created for WCS generation will be cleaned up
    # by the OS automatically (typically after 10 days of no access)
    # For production, consider implementing a background cleanup task
    
    return response


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5050, debug=True)
