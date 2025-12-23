# MindDB Installation and Deployment Guide

## Overview

MindDB can unify your current separate functions (name resolver, coordinate search, year filter, TAP Service) into a single AI-powered natural language interface. Users can query your astronomical database using natural language like:

- "Find all images of M31 from 1950 to 1970"
- "Show me observations near RA 10.5, Dec 41.2 within 1 arcminute"
- "What data do we have for NGC 224 between 1960 and 1980?"

## Do You Need Ollama?

**Short answer: It depends on your requirements.**

### When you DON'T need Ollama:
- ✅ You want to use cloud-based AI models (OpenAI, Anthropic, etc.)
- ✅ You have internet connectivity
- ✅ You're okay with queries going to external services
- ✅ Faster setup and easier maintenance

### When you DO need Ollama:
- ✅ You want to run AI models locally (privacy, offline capability)
- ✅ You want to avoid API costs
- ✅ You have GPU resources available
- ✅ You need complete data privacy

**Recommendation for your use case:** Start WITHOUT Ollama using cloud models (OpenAI/Anthropic), then add Ollama later if you need local processing.

## Installation Steps

### Option 1: Install MindDB in Existing Conda Environment (Recommended)

```bash
# Use your existing conda environment
cd /opt/astrodata/film_scan

# Install MindDB using the correct Python path
~/.conda/envs/dataweb/bin/python -m pip install mindsdb

# Verify installation
~/.conda/envs/dataweb/bin/python -c "import mindsdb; print(mindsdb.__version__)"
```

### Option 2: Install MindDB in a Separate Environment (Alternative)

If you prefer a separate environment instead of using the existing conda environment:

```bash
cd /opt/astrodata/film_scan

# Create a dedicated environment for MindDB
python3 -m venv mindsdb_env
source mindsdb_env/bin/activate

# Install MindDB
pip install --upgrade pip setuptools wheel
pip install mindsdb

# Verify installation
python -c "import mindsdb; print(mindsdb.__version__)"
```

**Note:** Option 1 (using existing conda environment) is recommended to match your existing setup.

## Running MindDB

### Basic Start (with GUI)
```bash
# Start MindDB using the correct Python path
# Default: HTTP API on port 47334, MySQL API on port 47335
~/.conda/envs/dataweb/bin/python -m mindsdb
```

### Production Start (without GUI, background)
```bash
# Start without GUI
~/.conda/envs/dataweb/bin/python -m mindsdb --no_studio

# Or run in background
cd /opt/astrodata/film_scan
nohup ~/.conda/envs/dataweb/bin/python -m mindsdb --no_studio > mindsdb.log 2>&1 &
```

### Custom Configuration
```bash
# Start with only HTTP API (for web portal integration)
~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio

# Custom port
~/.conda/envs/dataweb/bin/python -m mindsdb --api http --port 47334 --no_studio
```

## Connecting MindDB to Your PostgreSQL Database

Once MindDB is running, you need to connect it to your PostgreSQL database:

### Method 1: Using MindDB HTTP API

```python
import requests

# Connect to PostgreSQL
response = requests.post('http://localhost:47334/api/databases', json={
    'name': 'astrodb',
    'engine': 'postgres',
    'parameters': {
        'host': 'localhost',
        'port': 5462,
        'database': 'astrodb',
        'user': 'postgres',
        'password': 'YOUR_PASSWORD'  # Read from /opt/astrodata/db/.env
    }
})
```

### Method 2: Using MindDB Python SDK

```python
from mindsdb import MindsDB

mdb = MindsDB(api='http://localhost:47334')

# Connect to PostgreSQL
mdb.databases.create(
    name='astrodb',
    engine='postgres',
    connection_args={
        'host': 'localhost',
        'port': 5462,
        'database': 'astrodb',
        'user': 'postgres',
        'password': 'YOUR_PASSWORD'
    }
)
```

## Installing Ollama (Optional - Only if needed)

### Step 1: Install Ollama

```bash
# Download and install Ollama
curl -fsSL https://ollama.com/install.sh | sh

# Or on RHEL/CentOS (your system)
# Download from: https://ollama.com/download
# Or use the install script
bash <(curl -fsSL https://ollama.com/install.sh)
```

### Step 2: Start Ollama Service

```bash
# Start Ollama (runs on port 11434 by default)
ollama serve

# Or run as background service
nohup ollama serve > ollama.log 2>&1 &
```

### Step 3: Pull a Model

```bash
# Pull a model (e.g., llama2, mistral, codellama)
ollama pull llama2

# Or a smaller model for faster responses
ollama pull mistral:7b
```

### Step 4: Connect Ollama to MindDB

```python
from mindsdb import MindsDB

mdb = MindsDB(api='http://localhost:47334')

# Create Ollama handler
mdb.handlers.create(
    name='ollama',
    engine='ollama',
    connection_args={
        'base_url': 'http://localhost:11434',
        'model': 'llama2'  # or 'mistral:7b'
    }
)
```

## Integration with Your Web Portal

### Step 1: Add MindDB Client to Web Portal

Add to `webportal/requirements.txt`:
```
mindsdb-sdk>=0.1.0
```

### Step 2: Create MindDB Integration Module

Create `webportal/utils/mindsdb_client.py`:

```python
"""
MindDB client for natural language queries
"""
import os
import requests
from typing import Dict, Any, Optional

class MindsDBClient:
    def __init__(self, api_url: str = None):
        self.api_url = api_url or os.getenv('MINDSDB_API_URL', 'http://localhost:47334')
    
    def query(self, natural_language_query: str, dataset_id: str = 'legacy_plate') -> Dict[str, Any]:
        """
        Execute natural language query
        
        Example queries:
        - "Find all images of M31 from 1950 to 1970"
        - "Show observations near RA 10.5, Dec 41.2 within 1 arcminute"
        - "What data do we have for NGC 224 between 1960 and 1980?"
        """
        # This will be implemented to translate NL to SQL via MindDB
        pass
    
    def create_ml_model(self, model_name: str, training_query: str):
        """Create a machine learning model for query understanding"""
        pass
```

### Step 3: Add MindDB Endpoint to Flask App

Add to `webportal/app.py`:

```python
@app.route('/api/mindsdb/query', methods=['POST'])
def mindsdb_query():
    """Natural language query endpoint"""
    data = request.get_json()
    query = data.get('query', '').strip()
    
    if not query:
        return jsonify({'error': 'Query required'}), 400
    
    try:
        from utils.mindsdb_client import MindsDBClient
        client = MindsDBClient()
        results = client.query(query)
        return jsonify(results)
    except Exception as e:
        return jsonify({'error': str(e)}), 500
```

## Service Management Scripts

Scripts are located in `webportal/mindsdb/scripts/`:

### `run_mindsdb.sh`

Start MindDB service:
```bash
cd /opt/astrodata/film_scan
./webportal/mindsdb/scripts/run_mindsdb.sh
```

### Create `run_ollama.sh` (if using Ollama):

```bash
#!/bin/bash
# Start Ollama service

ollama serve
```

## Testing MindDB Installation

### Quick Test

```bash
# Test MindDB is running
curl http://localhost:47334/api/util/ping

# Connect to database (uses provided script)
cd /opt/astrodata/film_scan
~/.conda/envs/dataweb/bin/python webportal/mindsdb/scripts/connect_mindsdb_to_postgres.py

# Test full connection
~/.conda/envs/dataweb/bin/python webportal/mindsdb/scripts/test_mindsdb_connection.py
```

### Manual Test

```bash
# Test database connection via API
curl -X POST http://localhost:47334/api/databases \
  -H "Content-Type: application/json" \
  -d '{
    "name": "astrodb",
    "engine": "postgres",
    "parameters": {
      "host": "localhost",
      "port": 5462,
      "database": "astrodb",
      "user": "postgres",
      "password": "YOUR_PASSWORD"
    }
  }'
```

## Next Steps

1. **Install MindDB** (start without Ollama)
2. **Connect to PostgreSQL** database
3. **Create integration module** in web portal
4. **Test with simple queries**
5. **Add Ollama later** if you need local AI models

## Resources

- MindDB Documentation: https://docs.mindsdb.com/
- MindDB GitHub: https://github.com/mindsdb/mindsdb
- Ollama Documentation: https://docs.ollama.com/
- MindDB + PostgreSQL: https://docs.mindsdb.com/integrations/data-integrations/postgresql

