"""
Temporary preview server for results page on port 5051
"""
from flask import Flask, render_template, jsonify, request
from flask_cors import CORS
import requests

app = Flask(__name__)
CORS(app)

# Proxy API calls to main server on port 5050
MAIN_SERVER = 'http://localhost:5050'

@app.route('/')
def results_page():
    """Serve the results page"""
    # Mock dataset data for preview
    dataset = {
        'id': 'legacy_plate',
        'name': 'Legacy Plate Early Release',
        'description': 'Historical astronomical plate data'
    }
    return render_template('datasets/legacy_plate/results.html', dataset=dataset)

@app.route('/dataset/<dataset_id>')
def dataset_view(dataset_id):
    """Redirect to main server for dataset view"""
    return f'<script>window.location.href = "{MAIN_SERVER}/dataset/{dataset_id}";</script>'

@app.route('/api/query/<dataset_id>', methods=['POST'])
def proxy_query(dataset_id):
    """Proxy query requests to main server"""
    try:
        response = requests.post(
            f'{MAIN_SERVER}/api/query/{dataset_id}',
            json=request.get_json(),
            headers={'Content-Type': 'application/json'}
        )
        return response.content, response.status_code, response.headers.items()
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/image/<dataset_id>/<path:image_id>')
def proxy_image(dataset_id, image_id):
    """Proxy image requests to main server"""
    try:
        response = requests.get(f'{MAIN_SERVER}/api/image/{dataset_id}/{image_id}')
        return response.content, response.status_code, response.headers.items()
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/fits/<dataset_id>/<path:filename>')
def proxy_fits(dataset_id, filename):
    """Proxy FITS file requests to main server"""
    try:
        response = requests.get(f'{MAIN_SERVER}/api/fits/{dataset_id}/{filename}')
        return response.content, response.status_code, response.headers.items()
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# Serve static files
@app.route('/static/<path:filename>')
def static_files(filename):
    """Proxy static files to main server"""
    try:
        response = requests.get(f'{MAIN_SERVER}/static/{filename}')
        return response.content, response.status_code, response.headers.items()
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    print("Starting preview server on http://localhost:5051")
    print("Results page: http://localhost:5051/?position_type=none&format=json")
    app.run(debug=True, port=5051, use_reloader=False)

