"""
Utility functions for result app backend
"""


def extract_position_data(data):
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


def filter_results_by_ids(results, selected_ids):
    """Filter results by selected IDs"""
    if not selected_ids:
        return results
    return [r for r in results if str(r.get('id', '')) in [str(sid) for sid in selected_ids]]

