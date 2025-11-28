# Astronomical Data Portal

A modular web portal for querying and visualizing astronomical datasets. Designed with reusability in mind - the backend is shared across all datasets, while each dataset has its own frontend implementation.

## Architecture

### Backend (Shared)
- **Flask Application** (`app.py`): Main application with generic API endpoints
- **Dataset Registry**: Automatically loads datasets from `datasets/` folder
- **Base Handler** (`datasets/base_handler.py`): Abstract base class for dataset handlers

### Frontend (Dataset-Specific)
- **Base Template** (`templates/base/index.html`): Dataset selection page
- **Dataset Templates** (`templates/datasets/<dataset_id>/view.html`): Dataset-specific views
- **Shared Utilities** (`static/js/utils/`): Reusable JavaScript components
  - `query-builder.js`: Dynamic form generation
  - `aladin-viewer.js`: Aladin Lite integration
  - `table-renderer.js`: Sortable results table
- **Dataset Scripts** (`static/js/datasets/<dataset_id>.js`): Dataset-specific logic

## Adding a New Dataset

To add a new dataset, create a new folder in `datasets/`:

```
datasets/
  your_dataset/
    config.py          # Dataset configuration and handler
  legacy_plate/        # Example dataset
    config.py
```

### 1. Create `config.py`

```python
from ..base_handler import BaseDatasetHandler

DATASET_NAME = "Your Dataset Name"
DATASET_DESCRIPTION = "Description of your dataset"
FRONTEND_TEMPLATE = "datasets/your_dataset/view.html"

AVAILABLE_SITES = [
    {'id': 'site1', 'name': 'Site 1'},
    # ...
]

RESULT_COLUMNS = [
    {'key': 'id', 'label': 'ID', 'sortable': True},
    # ...
]

HAS_IMAGES = True  # Set to False if no FITS images

class DatasetHandler(BaseDatasetHandler):
    def __init__(self):
        super().__init__('your_dataset', config=__import__(__name__))
    
    def query(self, position_type, position_data, site_constraints, 
              year_min, year_max, output_format, additional_filters):
        # Implement your query logic
        # Return list of result dictionaries
        pass
    
    def get_image_info(self, image_id):
        # Return image metadata for Aladin Lite
        return {
            'ra': 123.456,
            'dec': 45.678,
            'fov': 0.5,
            'fits_url': f'/api/fits/your_dataset/{image_id}.fits',
            'filename': f'{image_id}.fits'
        }
```

### 2. Create Frontend Template

Create `templates/datasets/your_dataset/view.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
    <!-- Include Aladin Lite if needed -->
    <link rel="stylesheet" href="https://aladin.u-strasbg.fr/AladinLite/api/v3/latest/aladin.min.css" />
    <script type="text/javascript" src="https://aladin.u-strasbg.fr/AladinLite/api/v3/latest/aladin.min.js"></script>
    
    <link rel="stylesheet" href="{{ url_for('static', filename='css/base.css') }}">
    <link rel="stylesheet" href="{{ url_for('static', filename='css/datasets/your_dataset.css') }}">
</head>
<body>
    <!-- Your dataset-specific UI -->
    
    <!-- Include shared utilities -->
    <script src="{{ url_for('static', filename='js/utils/query-builder.js') }}"></script>
    <script src="{{ url_for('static', filename='js/utils/aladin-viewer.js') }}"></script>
    <script src="{{ url_for('static', filename='js/utils/table-renderer.js') }}"></script>
    
    <!-- Include dataset-specific script -->
    <script src="{{ url_for('static', filename='js/datasets/your_dataset.js') }}"></script>
</body>
</html>
```

### 3. Create Dataset-Specific JavaScript

Create `static/js/datasets/your_dataset.js`:

```javascript
// Use shared utilities and add dataset-specific logic
let queryBuilder, tableRenderer, aladinViewer;

document.addEventListener('DOMContentLoaded', async () => {
    // Initialize components
    queryBuilder = new QueryBuilder('your_dataset');
    await queryBuilder.loadConfig();
    queryBuilder.buildForm('queryForm');
    
    // ... rest of initialization
});
```

### 4. Add Dataset-Specific CSS (Optional)

Create `static/css/datasets/your_dataset.css` for custom styling.

## Installation

1. Install dependencies:
```bash
pip install -r requirements.txt
```

2. Create necessary directories:
```bash
mkdir -p static/fits
```

3. Run the application:
```bash
python app.py
```

4. Open http://localhost:5050 in your browser

## API Endpoints

### Generic Endpoints (Work for all datasets)

- `GET /` - Dataset selection page
- `GET /dataset/<dataset_id>` - Dataset-specific view
- `GET /api/datasets` - List all datasets
- `GET /api/dataset/<dataset_id>/config` - Get dataset configuration
- `POST /api/query/<dataset_id>` - Query dataset
- `GET /api/fits/<dataset_id>/<filename>` - Serve FITS file
- `GET /api/image/<dataset_id>/<image_id>` - Get image metadata

## File Structure

```
webportal/
├── app.py                          # Main Flask application
├── requirements.txt                # Python dependencies
├── README.md                       # This file
├── datasets/                       # Dataset implementations
│   ├── __init__.py
│   ├── base_handler.py            # Base handler class
│   └── legacy_plate/              # Example dataset
│       └── config.py
├── templates/                      # HTML templates
│   ├── base/
│   │   └── index.html             # Dataset selection
│   └── datasets/
│       └── legacy_plate/
│           └── view.html          # Dataset view
└── static/                         # Static files
    ├── css/
    │   ├── base.css               # Shared styles
    │   └── datasets/
    │       └── legacy_plate.css
    ├── js/
    │   ├── utils/                 # Shared utilities
    │   │   ├── query-builder.js
    │   │   ├── aladin-viewer.js
    │   │   └── table-renderer.js
    │   └── datasets/
    │       └── legacy_plate.js
    └── fits/                      # FITS files storage
        └── <dataset_id>/
```

## Features

- **Modular Architecture**: Easy to add new datasets
- **Shared Backend**: Common API endpoints for all datasets
- **Aladin Lite Integration**: Display FITS images interactively
- **Flexible Querying**: Support for rectangle, cone, proximity, and no position constraints
- **Multiple Output Formats**: JSON, CSV, VOTable
- **Sortable Results**: Client-side table sorting
- **Responsive Design**: Modern, clean UI

## Future Enhancements

- Database integration (SQLAlchemy)
- Authentication and user management
- Advanced filtering options
- Export to additional formats
- Caching layer
- API rate limiting

