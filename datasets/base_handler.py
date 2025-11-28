"""
Base handler class for dataset-specific implementations
All dataset handlers should inherit from this class
"""
from abc import ABC, abstractmethod
import os


class BaseDatasetHandler(ABC):
    """Base class for dataset handlers"""
    
    def __init__(self, dataset_id, config):
        self.dataset_id = dataset_id
        self.config = config
        self.fits_folder = os.path.join(
            os.path.dirname(os.path.dirname(__file__)),
            'static', 'fits', dataset_id
        )
        os.makedirs(self.fits_folder, exist_ok=True)
    
    @abstractmethod
    def query(self, position_type, position_data, site_constraints, 
              year_min, year_max, output_format, additional_filters):
        """
        Execute query based on parameters
        
        Args:
            position_type: 'none', 'rectangle', 'cone', or 'proximity'
            position_data: Dict with position-specific parameters
            site_constraints: List of site IDs
            year_min: Minimum year
            year_max: Maximum year
            output_format: 'json', 'csv', or 'votable'
            additional_filters: Dict with dataset-specific filters
        
        Returns:
            List of result dictionaries
        """
        pass
    
    @abstractmethod
    def get_image_info(self, image_id):
        """
        Get image metadata for Aladin Lite
        
        Args:
            image_id: Image identifier
        
        Returns:
            Dict with keys: ra, dec, fov, fits_url, filename
        """
        pass
    
    def get_fits_path(self, filename):
        """Get full path to FITS file"""
        fits_path = os.path.join(self.fits_folder, filename)
        if os.path.exists(fits_path):
            return fits_path
        return None
    
    def get_frontend_config(self):
        """
        Get dataset-specific configuration for frontend
        Override this to provide custom configuration
        """
        return {
            'sites': getattr(self.config, 'AVAILABLE_SITES', []),
            'columns': getattr(self.config, 'RESULT_COLUMNS', []),
            'has_images': getattr(self.config, 'HAS_IMAGES', True)
        }
    
    def format_votable(self, results):
        """
        Format results as VOTable XML
        Note: This is now handled by app.py _format_votable function
        Override this if you need custom VOTable formatting
        """
        from flask import jsonify
        return jsonify(results)

