"""
Legacy Plate dataset configuration for v2
"""
from ..base_handler import BaseDatasetHandler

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

class DatasetHandler(BaseDatasetHandler):
    def __init__(self):
        super().__init__('legacy_plate', __import__(__name__))
    
    def query(self, position_type, position_data, site_constraints, 
              year_min, year_max, output_format, additional_filters):
        """
        Execute query - returns mock data for preview
        In production, connect to your actual database
        """
        # Mock data for preview
        mock_results = [
            {
                'id': 'LP001',
                'fits_file': 'plate_001.fits',
                'ra': 10.6847,
                'dec': 41.2687,
                'telescop': 'NAOC',
                'year': 1985
            },
            {
                'id': 'LP002',
                'fits_file': 'plate_002.fits',
                'ra': 83.6331,
                'dec': 22.0144,
                'telescop': 'PMO',
                'year': 1990
            },
            {
                'id': 'LP003',
                'fits_file': 'plate_003.fits',
                'ra': 201.3651,
                'dec': -43.0192,
                'telescop': 'SHAO',
                'year': 1995
            }
        ]
        
        # Apply filters (simplified for preview)
        filtered = mock_results
        
        if year_min:
            filtered = [r for r in filtered if r.get('year', 0) >= year_min]
        if year_max:
            filtered = [r for r in filtered if r.get('year', 0) <= year_max]
        
        return filtered
    
    def get_image_info(self, image_id):
        """Get image metadata for Aladin Lite"""
        # Mock image info
        return {
            'ra': 10.6847,
            'dec': 41.2687,
            'fov': 0.1,
            'fits_url': f'/api/fits/legacy_plate/{image_id}',
            'filename': image_id
        }

