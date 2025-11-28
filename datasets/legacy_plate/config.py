"""
Configuration for Legacy Plate Early Release dataset
"""
from ..base_handler import BaseDatasetHandler

# Dataset metadata
DATASET_NAME = "Legacy Plate Early Release"
DATASET_DESCRIPTION = "Historical astronomical plate data"

# Frontend template
FRONTEND_TEMPLATE = "datasets/legacy_plate/view.html"

# Available sites
AVAILABLE_SITES = [
    {'id': 'naoc', 'name': 'Naoc - National Astronomical Observatories (formerly Beijing Astronomical Observatory)'},
    {'id': 'pmo', 'name': 'Pmo - Purple Mountain Observatory'},
    {'id': 'qdo', 'name': 'Qdo - Qingdao Observatory'},
    {'id': 'shao', 'name': 'Shao - Shanghai Astronomical Observatory'},
    {'id': 'ynao', 'name': 'Ynao - Yunnan Astronomical Observatory'}
]

# Result columns configuration with descriptions
RESULT_COLUMNS = [
    {'key': 'id', 'label': 'id', 'description': '', 'sortable': True},
    {'key': 'telescop', 'label': 'telescop', 'description': 'Telescope aperture unit cm', 'sortable': True},
    {'key': 'sz_pla', 'label': 'sz_pla', 'description': 'Plate size unit cm', 'sortable': False},
    {'key': 'cd_pla', 'label': 'cd_pla', 'description': 'Plate number', 'sortable': True},
    {'key': 'qua_pla', 'label': 'qua_pla', 'description': 'Plate classification', 'sortable': True},
    {'key': 'object', 'label': 'object', 'description': 'Observation target', 'sortable': True},
    {'key': 'date_o', 'label': 'date_o', 'description': 'Observation date', 'sortable': True},
    {'key': 'start_o', 'label': 'start_o', 'description': 'Observation start time', 'sortable': True},
    {'key': 'stop_o', 'label': 'stop_o', 'description': 'Observation end time', 'sortable': True},
    {'key': 'exp_o', 'label': 'exp_o', 'description': 'Exposure duration', 'sortable': True},
    {'key': 'filter_o', 'label': 'filter_o', 'description': 'Filter type', 'sortable': True},
    {'key': 'observer', 'label': 'observer', 'description': 'Observer', 'sortable': True},
    {'key': 'filename', 'label': 'filename', 'description': 'Plate name', 'sortable': True},
    {'key': 'imagetyp', 'label': 'imagetyp', 'description': 'Plate type', 'sortable': True},
    {'key': 'ra', 'label': 'ra', 'description': 'Plate center pointing Right Ascension', 'sortable': True},
    {'key': 'dec', 'label': 'dec', 'description': 'Plate center pointing Declination', 'sortable': True}
]

HAS_IMAGES = True  # This dataset has FITS images


class DatasetHandler(BaseDatasetHandler):
    """Handler for Legacy Plate dataset"""
    
    def __init__(self):
        super().__init__('legacy_plate', config=__import__(__name__))
    
    def query(self, position_type, position_data, site_constraints, 
              year_min, year_max, output_format, additional_filters):
        """
        Query legacy plate data
        TODO: Implement actual database query
        """
        # Mock data - replace with actual database query
        results = [
            {
                'id': 332,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351001',
                'fits_file': 'BJ8103SD1351001.fits'
            },
            {
                'id': 1401,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351002',
                'fits_file': 'BJ8103SD1351002.fits'
            },
            {
                'id': 2303,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351003',
                'fits_file': 'BJ8103SD1351003.fits'
            },
            {
                'id': 3077,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351004',
                'fits_file': 'BJ8103SD1351004.fits'
            },
            {
                'id': 3397,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351005',
                'fits_file': 'BJ8103SD1351005.fits'
            },
            {
                'id': 3703,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351006',
                'fits_file': 'BJ8103SD1351006.fits'
            },
            {
                'id': 5546,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351007',
                'fits_file': 'BJ8103SD1351007.fits'
            },
            {
                'id': 6420,
                'telescop': 40,
                'card': 0,
                'input_id': 0,
                'input_ra': 213.916000,
                'input_dec': 56.833000,
                'ra': 213.916000,
                'dec': 56.833000,
                'filename': 'BJ8103SD1351008',
                'fits_file': 'BJ8103SD1351008.fits'
            }
        ]
        
        # Apply filters (simplified - implement actual filtering)
        if site_constraints:
            # Filter by site
            pass
        
        if year_min or year_max:
            # Filter by year
            pass
        
        return results
    
    def get_image_info(self, image_id):
        """Get image metadata for Aladin Lite"""
        # TODO: Query database for actual image info
        return {
            'ra': 213.916,
            'dec': 29.483,
            'fov': 0.5,  # degrees
            'fits_url': f'/api/fits/legacy_plate/{image_id}.fits',
            'filename': f'{image_id}.fits'
        }
    
    def get_frontend_config(self):
        """Get frontend configuration"""
        config = super().get_frontend_config()
        config.update({
            'sites': AVAILABLE_SITES,
            'columns': RESULT_COLUMNS,
            'has_images': HAS_IMAGES
        })
        return config

