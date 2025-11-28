"""
API routes for result app dropdown menu functionality
"""
from flask import Blueprint, request, jsonify
from result_app.backend.formatters import format_votable, format_url_list
from result_app.backend.utils import extract_position_data, filter_results_by_ids


def create_routes(dataset_registry, format_csv_func):
    """
    Create Blueprint with routes for result app functionality
    
    Args:
        dataset_registry: Dictionary of registered datasets
        format_csv_func: Function to format CSV (from app.py)
    """
    bp = Blueprint('result_app', __name__)
    
    @bp.route('/api/export/<dataset_id>', methods=['POST'])
    def export_data(dataset_id):
        """Export endpoint for save/download actions"""
        if dataset_id not in dataset_registry:
            return jsonify({'error': 'Dataset not found'}), 404
        
        data = request.get_json()
        dataset = dataset_registry[dataset_id]
        handler = dataset['handler']
        
        try:
            export_type = data.get('export_type', 'csv')  # csv, votable, url_list
            selected_ids = data.get('selected_ids', [])
            
            # Extract query parameters
            query_params = {
                'position_type': data.get('position_type', 'none'),
                'position_data': extract_position_data(data),
                'site_constraints': data.get('sites', []),
                'year_min': data.get('year_min'),
                'year_max': data.get('year_max'),
                'output_format': export_type,
                'additional_filters': data.get('filters', {})
            }
            
            # Get results
            results = handler.query(**query_params)
            
            # Filter by selected IDs if provided
            if selected_ids:
                results = filter_results_by_ids(results, selected_ids)
            
            # Format output based on export type
            if export_type == 'url_list':
                return format_url_list(results, dataset_id)
            elif export_type == 'csv':
                return format_csv_func(results, dataset_id)
            elif export_type == 'votable':
                return format_votable(results, dataset_id)
            else:
                return jsonify({'error': f'Unknown export type: {export_type}'}), 400
                
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    
    @bp.route('/api/aladin/<dataset_id>', methods=['POST'])
    def generate_aladin_url(dataset_id):
        """Generate Aladin Lite URL for opening results"""
        if dataset_id not in dataset_registry:
            return jsonify({'error': 'Dataset not found'}), 404
        
        data = request.get_json()
        dataset = dataset_registry[dataset_id]
        handler = dataset['handler']
        
        try:
            selected_ids = data.get('selected_ids', [])
            
            # Extract query parameters
            query_params = {
                'position_type': data.get('position_type', 'none'),
                'position_data': extract_position_data(data),
                'site_constraints': data.get('sites', []),
                'year_min': data.get('year_min'),
                'year_max': data.get('year_max'),
                'output_format': 'votable',
                'additional_filters': data.get('filters', {})
            }
            
            # Get results
            results = handler.query(**query_params)
            
            # Filter by selected IDs if provided
            if selected_ids:
                results = filter_results_by_ids(results, selected_ids)
            
            # Generate VOTable URL
            votable_url = request.host_url.rstrip('/') + f'/api/export/{dataset_id}'
            
            # Create Aladin Lite URL
            aladin_url = f"https://aladin.u-strasbg.fr/AladinLite/?votable={votable_url}"
            
            return jsonify({
                'success': True,
                'url': aladin_url,
                'votable_url': votable_url,
                'count': len(results)
            })
            
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    
    @bp.route('/api/topcat/<dataset_id>', methods=['POST'])
    def generate_topcat_url(dataset_id):
        """Generate Topcat JNLP file for opening results"""
        if dataset_id not in dataset_registry:
            return jsonify({'error': 'Dataset not found'}), 404
        
        data = request.get_json()
        dataset = dataset_registry[dataset_id]
        handler = dataset['handler']
        
        try:
            selected_ids = data.get('selected_ids', [])
            
            # Extract query parameters
            query_params = {
                'position_type': data.get('position_type', 'none'),
                'position_data': extract_position_data(data),
                'site_constraints': data.get('sites', []),
                'year_min': data.get('year_min'),
                'year_max': data.get('year_max'),
                'output_format': 'votable',
                'additional_filters': data.get('filters', {})
            }
            
            # Get results
            results = handler.query(**query_params)
            
            # Filter by selected IDs if provided
            if selected_ids:
                results = filter_results_by_ids(results, selected_ids)
            
            # Generate VOTable URL with query parameters
            from urllib.parse import urlencode, quote
            import json
            base_url = request.host_url.rstrip('/')
            
            params_list = []
            params_list.append(('export_type', 'votable'))
            params_list.append(('position_type', data.get('position_type', 'none')))
            
            # Add sites
            if data.get('sites'):
                params_list.append(('sites', json.dumps(data.get('sites'))))
            
            # Add year filters
            if data.get('year_min'):
                params_list.append(('year_min', str(data.get('year_min'))))
            if data.get('year_max'):
                params_list.append(('year_max', str(data.get('year_max'))))
            
            # Add filters
            if data.get('filters'):
                params_list.append(('filters', json.dumps(data.get('filters'))))
            
            # Add position data
            if data.get('position_type') == 'rectangle':
                if data.get('min_ra'): params_list.append(('min_ra', str(data.get('min_ra'))))
                if data.get('min_dec'): params_list.append(('min_dec', str(data.get('min_dec'))))
                if data.get('max_ra'): params_list.append(('max_ra', str(data.get('max_ra'))))
                if data.get('max_dec'): params_list.append(('max_dec', str(data.get('max_dec'))))
            elif data.get('position_type') == 'cone':
                if data.get('center_ra'): params_list.append(('center_ra', str(data.get('center_ra'))))
                if data.get('center_dec'): params_list.append(('center_dec', str(data.get('center_dec'))))
                if data.get('radius_arcsec'): params_list.append(('radius_arcsec', str(data.get('radius_arcsec'))))
            elif data.get('position_type') == 'proximity':
                if data.get('positions'): params_list.append(('positions', json.dumps(data.get('positions'))))
                if data.get('default_radius_arcsec'): params_list.append(('default_radius_arcsec', str(data.get('default_radius_arcsec'))))
            
            # Add selected IDs if provided
            if selected_ids:
                params_list.append(('selected_ids', json.dumps(selected_ids)))
            
            # Build URL with parameters
            params_str = urlencode(params_list, doseq=False, quote_via=quote)
            votable_url = f"{base_url}/api/export/{dataset_id}?{params_str}"
            
            # Generate JNLP file
            from result_app.backend.formatters import generate_topcat_jnlp
            jnlp_content = generate_topcat_jnlp(votable_url)
            
            from flask import Response
            return Response(
                jnlp_content,
                mimetype='application/x-java-jnlp-file',
                headers={
                    'Content-Disposition': f'attachment; filename=topcat_{dataset_id}.jnlp'
                }
            )
            
        except Exception as e:
            return jsonify({'error': str(e)}), 500
    
    return bp

