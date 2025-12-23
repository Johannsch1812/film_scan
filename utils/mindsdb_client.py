"""
MindDB client for natural language queries
Unifies name resolver, coordinate search, year filter, and TAP service
"""
import os
import requests
from typing import Dict, Any, Optional, List
import json


class MindsDBClient:
    """
    Client for interacting with MindDB API
    Enables natural language queries to astronomical database
    """
    
    def __init__(self, api_url: str = None):
        """
        Initialize MindDB client
        
        Args:
            api_url: MindDB API URL (default: http://localhost:47334)
        """
        self.api_url = api_url or os.getenv('MINDSDB_API_URL', 'http://localhost:47334')
        self.database_name = os.getenv('MINDSDB_DATABASE', 'astrodb')
    
    def _make_request(self, method: str, endpoint: str, data: Dict = None) -> Dict[str, Any]:
        """
        Make HTTP request to MindDB API
        
        Args:
            method: HTTP method (GET, POST, etc.)
            endpoint: API endpoint
            data: Request data
            
        Returns:
            Response JSON
        """
        url = f"{self.api_url}{endpoint}"
        try:
            if method == 'GET':
                response = requests.get(url, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, timeout=30)
            else:
                raise ValueError(f"Unsupported method: {method}")
            
            response.raise_for_status()
            return response.json()
        except requests.exceptions.RequestException as e:
            raise Exception(f"MindDB API error: {str(e)}")
    
    def ping(self) -> bool:
        """Check if MindDB is running"""
        try:
            response = self._make_request('GET', '/api/util/ping')
            return response.get('status') == 'ok'
        except:
            return False
    
    def connect_database(self, host: str = 'localhost', port: int = 5462,
                        database: str = 'astrodb', user: str = 'postgres',
                        password: str = None) -> bool:
        """
        Connect MindDB to PostgreSQL database
        
        Args:
            host: PostgreSQL host
            port: PostgreSQL port
            database: Database name
            user: Database user
            password: Database password
            
        Returns:
            True if successful
        """
        if not password:
            # Try to read from .env file
            env_file = '/opt/astrodata/db/.env'
            if os.path.exists(env_file):
                with open(env_file, 'r') as f:
                    for line in f:
                        if line.startswith('POSTGRES_PASSWORD='):
                            password = line.split('=', 1)[1].strip()
                            break
        
        if not password:
            raise ValueError("Database password required")
        
        try:
            # First check if database already exists
            check_response = self._make_request('POST', '/api/sql/query', {
                'query': 'SHOW DATABASES'
            })
            
            # Check if database exists
            db_exists = False
            if isinstance(check_response, dict) and 'data' in check_response:
                for row in check_response['data']:
                    if isinstance(row, list) and len(row) > 0 and row[0] == self.database_name:
                        db_exists = True
                        break
                    elif isinstance(row, dict) and row.get('name') == self.database_name:
                        db_exists = True
                        break
            
            if db_exists:
                return True
            
            # Create database connection using SQL
            create_sql = f"""
            CREATE DATABASE {self.database_name}
            WITH ENGINE = 'postgres',
            PARAMETERS = {{
                "host": "{host}",
                "port": {port},
                "database": "{database}",
                "user": "{user}",
                "password": "{password}"
            }};
            """
            
            response = self._make_request('POST', '/api/sql/query', {
                'query': create_sql
            })
            
            # Check for errors
            if isinstance(response, dict) and response.get('type') == 'error':
                error_msg = response.get('error_message', 'Unknown error')
                if 'already exists' in error_msg.lower():
                    return True
                raise Exception(f"Failed to create database: {error_msg}")
            
            return True
        except Exception as e:
            # Database might already exist
            if 'already exists' in str(e).lower():
                return True
            raise
    
    def query_natural_language(self, query: str, dataset_id: str = 'legacy_plate',
                              limit: int = 1000) -> Dict[str, Any]:
        """
        Execute natural language query
        
        Examples:
        - "Find all images of M31 from 1950 to 1970"
        - "Show observations near RA 10.5, Dec 41.2 within 1 arcminute"
        - "What data do we have for NGC 224 between 1960 and 1980?"
        - "Find images in a rectangle from RA 10 to 11 and Dec 40 to 42"
        
        Args:
            query: Natural language query
            dataset_id: Dataset identifier
            limit: Maximum number of results
            
        Returns:
            Query results
        """
        # For now, this is a placeholder
        # In full implementation, you would:
        # 1. Use MindDB's ML model to translate NL to SQL
        # 2. Execute SQL query
        # 3. Return results
        
        # TODO: Implement NL to SQL translation using MindDB
        # This requires training a model or using MindDB's built-in capabilities
        
        raise NotImplementedError(
            "Natural language query requires MindDB model setup. "
            "See MINDB_INSTALLATION.md for setup instructions."
        )
    
    def query_sql(self, sql_query: str, database: str = None) -> List[Dict[str, Any]]:
        """
        Execute SQL query through MindDB
        
        Args:
            sql_query: SQL query string
            database: Database name (defaults to self.database_name)
                      Note: Use database.table syntax in SQL (e.g., astrodb.images)
            
        Returns:
            Query results as list of dictionaries or error dict
        """
        try:
            # MindDB API expects SQL in the request body
            response = self._make_request('POST', '/api/sql/query', {
                'query': sql_query
            })
            
            # Check for errors first
            if isinstance(response, dict) and response.get('type') == 'error':
                return response  # Return error dict so caller can check
            
            # Parse response format - MindDB returns data in different formats
            # For table format, return the full structure (not just data) so column_names are preserved
            if isinstance(response, dict):
                if 'type' in response and response['type'] == 'table':
                    # Table format - return full structure to preserve column_names
                    return response
                elif 'data' in response:
                    return response['data']
                elif 'rows' in response:
                    return response['rows']
                elif 'result' in response:
                    return response['result']
            elif isinstance(response, list):
                return response
            
            return response
        except Exception as e:
            raise Exception(f"SQL query failed: {str(e)}")
    
    def create_query_model(self, model_name: str, training_data: List[Dict] = None):
        """
        Create a machine learning model for natural language to SQL translation
        
        Args:
            model_name: Name for the model
            training_data: Optional training examples
        """
        # This would create a model that learns to translate:
        # "Find images of M31 from 1950-1970" 
        # -> "SELECT * FROM images WHERE object_name = 'M31' AND year >= 1950 AND year <= 1970"
        
        # TODO: Implement model creation
        raise NotImplementedError("Model creation requires MindDB ML setup")


def test_connection():
    """Test MindDB connection"""
    client = MindsDBClient()
    
    print("Testing MindDB connection...")
    if client.ping():
        print("✓ MindDB is running on http://localhost:47334")
    else:
        print("✗ MindDB is not responding")
        print("  Make sure MindDB is running: ~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio")
        return False
    
    print()
    print("Connecting to PostgreSQL database...")
    try:
        client.connect_database()
        print("✓ Database 'astrodb' connected successfully")
    except Exception as e:
        print(f"✗ Database connection failed: {e}")
        print("  Note: If database already exists, this is normal")
        # Continue anyway to test query
    
    print()
    print("Testing SQL query...")
    try:
        # First verify database exists
        show_db_result = client.query_sql("SHOW DATABASES")
        print(f"  Available databases: {show_db_result}")
        
        # Test query using astrodb.images syntax
        results = client.query_sql("SELECT COUNT(*) as count FROM astrodb.images LIMIT 1")
        
        # Check if result is an error
        if isinstance(results, dict) and results.get('type') == 'error':
            error_msg = results.get('error_message', 'Unknown error')
            print(f"✗ SQL query failed: {error_msg}")
            print("  Note: Database connection may need to be created first")
            print("  Run: python webportal/mindsdb/scripts/connect_mindsdb_to_postgres.py")
            return False
        else:
            print(f"✓ SQL query successful")
            print(f"  Results: {results}")
    except Exception as e:
        print(f"✗ SQL query failed: {e}")
        print("  Note: Make sure database is connected first:")
        print("  Run: python webportal/mindsdb/scripts/connect_mindsdb_to_postgres.py")
        return False
    
    return True


if __name__ == '__main__':
    test_connection()

