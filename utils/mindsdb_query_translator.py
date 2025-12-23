"""
MindDB Query Translator
Translates structured query parameters to SQL using MindDB
Replaces name resolver, coordinate search, year filter logic
"""
from typing import Dict, Any, Optional, List
from utils.mindsdb_client import MindsDBClient


class MindsDBQueryTranslator:
    """
    Translates structured query parameters to SQL queries
    Unifies: name resolver, coordinate search, year filter, TAP service
    """
    
    def __init__(self, api_url: str = None):
        """
        Initialize query translator
        
        Args:
            api_url: MindDB API URL (optional, defaults to environment variable)
        """
        self.client = MindsDBClient(api_url=api_url)
    
    def translate_to_sql(self, dataset_id: str, query_params: Dict[str, Any]) -> str:
        """
        Translate structured query parameters to SQL
        
        Args:
            dataset_id: Dataset identifier (e.g., 'legacy_plate')
            query_params: Query parameters dict with:
                - position_type: 'none', 'cone', 'rectangle', 'proximity'
                - position_data: Dict with position-specific data
                - year_min: Minimum year
                - year_max: Maximum year
                - additional_filters: Additional filters
                
        Returns:
            SQL query string
        """
        # Base query
        sql_parts = ["SELECT * FROM astrodb.images WHERE 1=1"]
        
        # Position constraints
        position_type = query_params.get('position_type', 'none')
        position_data = query_params.get('position_data', {})
        
        if position_type == 'cone' and position_data:
            center_ra = position_data.get('center_ra')
            center_dec = position_data.get('center_dec')
            radius_arcsec = position_data.get('radius_arcsec')
            
            if center_ra is not None and center_dec is not None and radius_arcsec is not None:
                # Convert arcsec to degrees for calculation
                radius_deg = radius_arcsec / 3600.0
                # Simple cone search using angular distance
                # Using approximate formula: sqrt((ra_diff*cos(dec))^2 + dec_diff^2)
                sql_parts.append(f"""
                    AND (
                        SQRT(
                            POWER((ra_deg - {center_ra}) * COS(RADIANS({center_dec})), 2) +
                            POWER(dec_deg - {center_dec}, 2)
                        ) <= {radius_deg}
                    )
                """)
        
        elif position_type == 'rectangle' and position_data:
            min_ra = position_data.get('min_ra')
            max_ra = position_data.get('max_ra')
            min_dec = position_data.get('min_dec')
            max_dec = position_data.get('max_dec')
            
            if min_ra is not None:
                sql_parts.append(f"AND ra_deg >= {min_ra}")
            if max_ra is not None:
                sql_parts.append(f"AND ra_deg <= {max_ra}")
            if min_dec is not None:
                sql_parts.append(f"AND dec_deg >= {min_dec}")
            if max_dec is not None:
                sql_parts.append(f"AND dec_deg <= {max_dec}")
        
        elif position_type == 'proximity' and position_data:
            positions = position_data.get('positions', [])
            default_radius = position_data.get('default_radius_arcsec', 60)  # Default 1 arcmin
            
            if positions:
                # Build OR conditions for multiple positions
                conditions = []
                for pos in positions:
                    ra = pos.get('ra')
                    dec = pos.get('dec')
                    radius = pos.get('radius_arcsec', default_radius)
                    if ra is not None and dec is not None:
                        radius_deg = radius / 3600.0
                        conditions.append(f"""
                            SQRT(
                                POWER((ra_deg - {ra}) * COS(RADIANS({dec})), 2) +
                                POWER(dec_deg - {dec}, 2)
                            ) <= {radius_deg}
                        """)
                
                if conditions:
                    sql_parts.append(f"AND ({' OR '.join(conditions)})")
        
        # Year constraints
        year_min = query_params.get('year_min')
        year_max = query_params.get('year_max')
        
        if year_min is not None or year_max is not None:
            year_conditions = []
            if year_min is not None:
                year_conditions.append(f"(EXTRACT(YEAR FROM date_o::date) >= {year_min} OR EXTRACT(YEAR FROM scan_date::date) >= {year_min})")
            if year_max is not None:
                year_conditions.append(f"(EXTRACT(YEAR FROM date_o::date) <= {year_max} OR EXTRACT(YEAR FROM scan_date::date) <= {year_max})")
            
            if year_conditions:
                sql_parts.append(f"AND ({' AND '.join(year_conditions)})")
        
        # Additional filters
        additional_filters = query_params.get('additional_filters', {})
        for key, value in additional_filters.items():
            if value is not None:
                sql_parts.append(f"AND {key} = '{value}'")
        
        # Ensure we have valid coordinates
        if position_type != 'none':
            sql_parts.append("AND ra_deg IS NOT NULL AND dec_deg IS NOT NULL")
        
        # Limit results
        sql_parts.append("LIMIT 1000")
        
        return " ".join(sql_parts)
    
    def execute_query(self, sql_query: str) -> List[Dict[str, Any]]:
        """
        Execute SQL query through MindDB
        
        Args:
            sql_query: SQL query string
            
        Returns:
            List of result dictionaries
        """
        try:
            result = self.client.query_sql(sql_query)
            
            # Check for errors
            if isinstance(result, dict) and result.get('type') == 'error':
                raise Exception(result.get('error_message', 'Unknown error'))
            
            # MindDB returns results in table format with column_names
            if isinstance(result, dict) and result.get('type') == 'table':
                column_names = result.get('column_names', [])
                data = result.get('data', [])
                
                # Convert to list of dicts
                formatted_results = []
                for row in data:
                    if isinstance(row, list) and column_names:
                        row_dict = {}
                        for i, col_name in enumerate(column_names):
                            if i < len(row):
                                # Handle column name - could be string or list
                                col_key = col_name if isinstance(col_name, str) else (
                                    col_name[0] if isinstance(col_name, list) and len(col_name) > 0 else f'col_{i}'
                                )
                                row_dict[col_key] = row[i]
                        formatted_results.append(row_dict)
                    elif isinstance(row, dict):
                        formatted_results.append(row)
                return formatted_results
            
            # If already a list of dicts
            if isinstance(result, list):
                if result and isinstance(result[0], dict):
                    return result
                # If list of lists, try to convert
                if result and isinstance(result[0], list):
                    # Can't convert without column names
                    return result
            
            return result if isinstance(result, list) else []
        except Exception as e:
            raise Exception(f"Query execution failed: {str(e)}")
    
    def resolve_name_to_coords(self, object_name: str) -> Dict[str, Any]:
        """
        Resolve astronomical object name to coordinates using MindDB
        This replaces the separate name resolver endpoint
        
        Args:
            object_name: Astronomical object name (e.g., "M31", "NGC 224")
            
        Returns:
            Dict with 'success', 'ra', 'dec', 'name'
        """
        # For now, we'll still use the existing name resolver
        # In the future, this could use MindDB's AI capabilities
        # to resolve names directly from the database or external services
        
        # This is a placeholder - actual implementation would:
        # 1. Query MindDB with natural language: "What are the coordinates of {object_name}?"
        # 2. Or use MindDB to query SIMBAD/Sesame services
        # 3. Return coordinates
        
        # For now, return error to fall back to existing resolver
        return {
            'success': False,
            'error': 'Name resolution via MindDB not yet implemented. Use /api/name-resolver'
        }

