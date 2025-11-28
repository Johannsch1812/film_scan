# Webportal v2

ALMA Archive Query Interface-inspired astronomical data portal.

## Features

Inspired by the [ALMA Science Archive Query Interface](https://almascience.nrao.edu/aq/), this v2 webportal includes:

- **Name Resolver**: Resolve astronomical object names (e.g., "M31", "NGC 224") to coordinates using Sesame service
- **Interactive Sky View**: Aladin Lite integration for visualizing search areas and results
- **Advanced Query Interface**: 
  - Cone search
  - Rectangle search
  - Proximity search
  - Year range filters
- **Real-time Visualization**: See your search area on the sky map as you build your query
- **Results Display**: Sortable table with query results
- **Data Export**: Download results in CSV, VOTable formats (coming soon)

## Directory Structure

```
v2/
├── app.py                 # Main Flask application
├── datasets/              # Dataset handlers
│   └── base_handler.py    # Base class for dataset handlers
├── static/                # Static files
│   ├── css/
│   │   ├── base.css       # Base styles
│   │   └── query.css      # Query interface styles
│   └── js/
│       ├── utils/         # Utility classes
│       │   ├── aladin-viewer.js
│       │   └── name-resolver.js
│       └── query/         # Query interface logic
│           └── query-handler.js
├── templates/             # HTML templates
│   ├── base/
│   │   └── index.html     # Dataset selection page
│   └── query/
│       └── index.html      # Main query interface
├── result_app/            # Result app module (for exports)
└── README.md              # This file
```

## Setup

Python interpreter: `/Users/jasch/opt/miniforge3/envs/webportal/bin/python`

Install dependencies:
```bash
cd v2
uv sync
```

Run the application:
```bash
# Using the run script (recommended)
./run.sh

# Or directly with Python
/Users/jasch/opt/miniforge3/envs/webportal/bin/python app.py
```

The application will be available at `http://localhost:5050`

## Usage

1. **Start the application**: Run `./run.sh` or use Python directly
2. **Select a dataset**: Visit `http://localhost:5050/` to see available datasets
3. **Query interface**: Click "Query Dataset" or go to `http://localhost:5050/query?dataset=<dataset_id>`
4. **Build your query**:
   - Enter an object name and click "Resolve" to get coordinates
   - Select position constraints (Cone, Rectangle, etc.)
   - Add additional filters (year range, etc.)
   - Watch the sky view update in real-time
5. **Submit query**: Click "Submit Query" to execute and see results

## API Endpoints

- `GET /` - Dataset selection page
- `GET /query` - Main query interface
- `GET /api/datasets` - List all datasets
- `POST /api/name-resolver` - Resolve object name to coordinates
- `POST /api/query/<dataset_id>` - Execute query

## Migration from v1

All v1 code has been moved to the `../v1/` directory. You can reference it when needed.

## Future Enhancements

- [ ] Complete name resolver XML parsing
- [ ] VOTable export functionality
- [ ] Advanced filtering options
- [ ] Results table with sorting and pagination
- [ ] FITS image preview in results
- [ ] ADQL query support
- [ ] TAP service implementation
