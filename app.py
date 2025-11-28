"""
Flask application for webportal v2
ALMA Archive Query Interface-inspired astronomical data portal
"""
from flask import Flask, render_template, jsonify, request, send_file
from flask_cors import CORS
import os
from pathlib import Path
import importlib.util

app = Flask(__name__)
CORS(app)

# Configuration
app.config['UPLOAD_FOLDER'] = os.path.join(os.path.dirname(__file__), 'static', 'fits')
app.config['DATASETS_FOLDER'] = os.path.join(os.path.dirname(__file__), 'datasets')
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024  # 100MB

# Ensure directories exist
os.makedirs(app.config['UPLOAD_FOLDER'], exist_ok=True)
os.makedirs(app.config['DATASETS_FOLDER'], exist_ok=True)

# Dataset registry - loaded at startup
DATASET_REGISTRY = {}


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
    """Main portal page - shows dataset selection"""
    datasets = [
        {
            'id': ds['id'],
            'name': ds['name'],
            'description': ds['description']
        }
        for ds in DATASET_REGISTRY.values()
    ]
    return render_template('base/index.html', datasets=datasets)


@app.route('/query')
def query_page():
    """Main query interface page (ALMA-like)"""
    datasets = [
        {
            'id': ds['id'],
            'name': ds['name'],
            'description': ds['description']
        }
        for ds in DATASET_REGISTRY.values()
    ]
    return render_template('query/index.html', datasets=datasets)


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
    Name resolver service (Sesame-like)
    Resolves astronomical object names to coordinates
    """
    data = request.get_json()
    object_name = data.get('name', '').strip()
    
    if not object_name:
        return jsonify({'error': 'Object name required'}), 400
    
    try:
        # Use Sesame name resolver service
        import requests
        sesame_url = f"http://cds.u-strasbg.fr/cgi-bin/nph-sesame/-oxp/SNV"
        params = {'name': object_name}
        response = requests.get(sesame_url, params=params, timeout=5)
        
        if response.status_code == 200:
            # Parse XML response (simplified)
            # In production, use proper XML parsing
            return jsonify({
                'success': True,
                'name': object_name,
                'ra': None,  # Parse from XML
                'dec': None,  # Parse from XML
                'raw_response': response.text[:500]  # For debugging
            })
        else:
            return jsonify({'error': 'Name resolver service unavailable'}), 503
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/query/<dataset_id>', methods=['POST'])
def query_data(dataset_id):
    """
    Generic query endpoint - delegates to dataset-specific handler
    """
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    data = request.get_json()
    dataset = DATASET_REGISTRY[dataset_id]
    handler = dataset['handler']
    
    try:
        # Extract common query parameters
        query_params = {
            'position_type': data.get('position_type', 'none'),
            'position_data': _extract_position_data(data),
            'site_constraints': data.get('sites', []),
            'year_min': data.get('year_min'),
            'year_max': data.get('year_max'),
            'output_format': data.get('format', 'json'),
            'additional_filters': data.get('filters', {})
        }
        
        # Delegate to dataset handler
        results = handler.query(**query_params)
        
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
                'results': results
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


if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5050, debug=True)
