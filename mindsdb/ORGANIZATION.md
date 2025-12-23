# MindDB Files Organization

All MindDB-related files have been organized under `webportal/mindsdb/` for better structure and maintainability.

## Directory Structure

```
webportal/mindsdb/
├── README.md                          # Main entry point and overview
├── ORGANIZATION.md                    # This file - organization notes
├── docs/                              # All documentation
│   ├── MINDSDB_INSTALLATION.md        # Complete installation guide
│   ├── MINDSDB_QUICKSTART.md         # Quick start (5 minutes)
│   └── MINDSDB_SUMMARY.md            # Summary and Q&A
└── scripts/                           # Utility scripts
    ├── run_mindsdb.sh                 # Start MindDB service
    ├── connect_mindsdb_to_postgres.py # Connect to PostgreSQL
    └── test_mindsdb_connection.py     # Test connection
```

## Related Files (Outside mindsdb/)

- `webportal/utils/mindsdb_client.py` - Python client library (stays in utils/)
- `webportal/requirements.txt` - Contains mindsdb-sdk dependency

## Migration Notes

All files were moved from the project root to `webportal/mindsdb/`:
- ✅ Documentation files → `docs/`
- ✅ Scripts → `scripts/`
- ✅ All paths updated in scripts and documentation
- ✅ Old duplicate file removed

## Usage

All scripts should be run from the project root (`/opt/astrodata/film_scan`):

```bash
# Start MindDB
./webportal/mindsdb/scripts/run_mindsdb.sh

# Connect to database
~/.conda/envs/dataweb/bin/python webportal/mindsdb/scripts/connect_mindsdb_to_postgres.py

# Test connection
~/.conda/envs/dataweb/bin/python webportal/mindsdb/scripts/test_mindsdb_connection.py
```

