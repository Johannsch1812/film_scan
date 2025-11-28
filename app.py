"""
Main Flask application for Astronomical Data Portal
Shared backend for multiple datasets
"""
from flask import Flask, render_template, jsonify, request, send_file
from flask_cors import CORS
import os
from pathlib import Path
import importlib.util
from result_app.backend.routes import create_routes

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
    # Import base_handler first so it's available for relative imports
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
                # Set __package__ to enable relative imports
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
    """Main portal page - redirects to Film Scan dataset"""
    if 'film_scan' in DATASET_REGISTRY:
        return dataset_view('film_scan')
    elif 'legacy_plate' in DATASET_REGISTRY:
        return dataset_view('legacy_plate')
    # Fallback if dataset not found
    datasets = [
        {
            'id': ds['id'],
            'name': ds['name'],
            'description': ds['description']
        }
        for ds in DATASET_REGISTRY.values()
    ]
    return render_template('base/index.html', datasets=datasets)


@app.route('/dataset/<dataset_id>')
def dataset_view(dataset_id):
    """Render dataset-specific view"""
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    dataset = DATASET_REGISTRY[dataset_id]
    template = dataset['config'].FRONTEND_TEMPLATE
    
    return render_template(template, dataset=dataset)


@app.route('/results/<dataset_id>')
def results_view(dataset_id):
    """Render results page for a dataset"""
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    dataset = DATASET_REGISTRY[dataset_id]
    # Use results template if it exists, otherwise fall back to view template
    results_template = f"datasets/{dataset_id}/results.html"
    
    try:
        return render_template(results_template, dataset=dataset)
    except:
        # Fallback to view template if results template doesn't exist
        return render_template(dataset['config'].FRONTEND_TEMPLATE, dataset=dataset)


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
        import traceback
        error_trace = traceback.format_exc()
        print(f"Error in query_data for {dataset_id}: {error_trace}", flush=True)
        # In production, you might want to hide traceback from users
        return jsonify({'error': str(e), 'traceback': error_trace}), 500


@app.route('/api/fits/<dataset_id>/<path:filename>')
def serve_fits(dataset_id, filename):
    """Serve FITS files for a specific dataset"""
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    dataset = DATASET_REGISTRY[dataset_id]
    handler = dataset['handler']
    
    fits_path = handler.get_fits_path(filename)
    if fits_path and os.path.exists(fits_path):
        response = send_file(fits_path, mimetype='application/fits')
        # Add CORS headers for Aladin Lite
        response.headers['Access-Control-Allow-Origin'] = '*'
        response.headers['Access-Control-Allow-Methods'] = 'GET, HEAD, OPTIONS'
        response.headers['Access-Control-Allow-Headers'] = 'Content-Type'
        return response
    return jsonify({'error': 'FITS file not found'}), 404


@app.route('/api/image/<dataset_id>/<image_id>')
def get_image_info(dataset_id, image_id):
    """Get image metadata for Aladin Lite"""
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    dataset = DATASET_REGISTRY[dataset_id]
    handler = dataset['handler']
    
    try:
        image_info = handler.get_image_info(image_id)
        return jsonify(image_info)
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/dataset/<dataset_id>/config')
def get_dataset_config(dataset_id):
    """Get dataset-specific configuration for frontend"""
    if dataset_id not in DATASET_REGISTRY:
        return jsonify({'error': 'Dataset not found'}), 404
    
    dataset = DATASET_REGISTRY[dataset_id]
    handler = dataset['handler']
    
    config = handler.get_frontend_config()
    return jsonify(config)


def _extract_position_data(data):
    """Extract position constraint data from request"""
    from result_app.backend.utils import extract_position_data
    return extract_position_data(data)


def _format_csv(results, dataset_id):
    """Format results as CSV"""
    import csv
    import io
    
    if not results:
        return '', 204
    
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=results[0].keys())
    writer.writeheader()
    writer.writerows(results)
    
    from flask import Response
    return Response(
        output.getvalue(),
        mimetype='text/csv',
        headers={'Content-Disposition': f'attachment; filename={dataset_id}_results.csv'}
    )


# Register result app routes (after _format_csv is defined)
result_app_bp = create_routes(DATASET_REGISTRY, _format_csv)
app.register_blueprint(result_app_bp)


if __name__ == '__main__':
    # host='0.0.0.0' makes the server accessible from other machines on the network
    # host='127.0.0.1' (default) only allows access from the same machine
    # For development with SSH port forwarding, use '127.0.0.1' (more secure)
    # For production or direct network access, use '0.0.0.0'
    app.run(debug=True, host='127.0.0.1', port=5050)  # Accessible via SSH tunnel
    # To allow direct network access: app.run(debug=True, host='0.0.0.0', port=5050)

