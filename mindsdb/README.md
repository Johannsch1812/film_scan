# MindDB Integration

This directory contains all MindDB-related files for the astronomical data portal.

## Directory Structure

```
mindsdb/
├── README.md                    # This file
├── docs/                        # Documentation
│   ├── MINDSDB_INSTALLATION.md  # Complete installation guide
│   ├── MINDSDB_QUICKSTART.md    # Quick start guide
│   └── MINDSDB_SUMMARY.md       # Summary and overview
├── scripts/                     # Utility scripts
│   ├── run_mindsdb.sh          # Start MindDB service
│   ├── connect_mindsdb_to_postgres.py  # Connect to PostgreSQL
│   └── test_mindsdb_connection.py       # Test connection
└── (utils/mindsdb_client.py)    # Python client (in webportal/utils/)
```

## Quick Start

### 1. Install MindDB

```bash
~/.conda/envs/dataweb/bin/python -m pip install mindsdb
```

### 2. Start MindDB

```bash
cd /opt/astrodata/film_scan
./webportal/mindsdb/scripts/run_mindsdb.sh
```

Or directly:
```bash
~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio --port 47334
```

### 3. Connect to PostgreSQL

```bash
cd /opt/astrodata/film_scan
~/.conda/envs/dataweb/bin/python webportal/mindsdb/scripts/connect_mindsdb_to_postgres.py
```

### 4. Test Connection

```bash
cd /opt/astrodata/film_scan
~/.conda/envs/dataweb/bin/python webportal/mindsdb/scripts/test_mindsdb_connection.py
```

## Documentation

- **MINDSDB_QUICKSTART.md** - Start here for a 5-minute setup
- **MINDSDB_INSTALLATION.md** - Complete installation and configuration guide
- **MINDSDB_SUMMARY.md** - Overview and answers to common questions

## Integration

The MindDB client is available at `webportal/utils/mindsdb_client.py` and can be imported in your Flask app:

```python
from utils.mindsdb_client import MindsDBClient

client = MindsDBClient()
results = client.query_sql("SELECT * FROM astrodb.images LIMIT 10")
```

## What MindDB Does

MindDB unifies your separate functions:
- ❌ Name resolver (Sesame/SIMBAD)
- ❌ Coordinate search (cone/rectangle)
- ❌ Year filter
- ❌ TAP Service queries

Into one natural language interface:
- ✅ "Find images of M31 from 1950-1970"
- ✅ "Show observations near RA 10.5, Dec 41.2"
- ✅ "What data exists for NGC 224?"

## Service Management

### Start MindDB (background)
```bash
cd /opt/astrodata/film_scan
nohup ~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio --port 47334 > mindsdb.log 2>&1 &
```

### Stop MindDB
```bash
pkill -f "python -m mindsdb"
```

### Check if MindDB is running
```bash
curl http://localhost:47334/api/util/ping
```

## API Endpoints

- **HTTP API**: `http://localhost:47334`
- **MySQL API**: `http://localhost:47335`

## Next Steps

1. Read `docs/MINDSDB_QUICKSTART.md` for immediate setup
2. Follow `docs/MINDSDB_INSTALLATION.md` for detailed configuration
3. Integrate with web portal by adding `/api/mindsdb/query` endpoint to `app.py`
4. Set up natural language query models (see installation guide)

