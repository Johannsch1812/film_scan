# Webportal Preview

The webportal is now running! Here's what you can access:

## Access Points

1. **Main Page (Dataset Selection)**: http://localhost:5050/
   - Shows all available datasets
   - Click on a dataset to open its query interface

2. **Legacy Plate Dataset**: http://localhost:5050/dataset/legacy_plate
   - Query interface for Legacy Plate Early Release data
   - Features:
     - Position constraints (Rectangle, Cone, Proximity, None)
     - Site filters (Naoc, Pmo, Qdo, Shao, Ynao)
     - Year range filters
     - Output format selection (HTML, CSV, VOTable)
     - Aladin Lite integration for FITS image viewing

3. **API Endpoints**:
   - `GET /api/datasets` - List all datasets
   - `GET /api/dataset/<dataset_id>/config` - Get dataset configuration
   - `POST /api/query/<dataset_id>` - Query dataset
   - `GET /api/fits/<dataset_id>/<filename>` - Serve FITS files
   - `GET /api/image/<dataset_id>/<image_id>` - Get image metadata

## Features

### Main Page
- Clean, modern UI with gradient header
- Grid layout showing all available datasets
- Each dataset card shows name, description, and "Open Dataset" button

### Dataset Query Page
- **Query Form**:
  - Dynamic form generation based on dataset configuration
  - Position constraint selection (Rectangle, Cone, Proximity, None)
  - Site multi-select dropdown
  - Year range inputs
  - Output format selector

- **Results Display**:
  - Sortable table with all result columns
  - "View Image" button for each row (if FITS images available)
  - Result count display

- **Aladin Lite Viewer**:
  - Interactive sky map
  - Loads FITS images when "View Image" is clicked
  - Shows image overlay on sky map
  - Centered on image coordinates

## Architecture

- **Backend**: Shared Flask application with generic API endpoints
- **Frontend**: Dataset-specific templates with shared utilities
- **Modular**: Easy to add new datasets without modifying core code

## Next Steps

1. Connect to your actual database in the dataset handler's `query()` method
2. Add FITS files to `static/fits/<dataset_id>/` directory
3. Customize the frontend for each dataset as needed
4. Add more datasets by creating new folders in `datasets/`

## Running the Server

```bash
# Using the run script
./run.sh

# Or directly
/Users/jasch/opt/miniforge3/envs/webportal/bin/python app.py
```

The server runs on http://localhost:5050 by default.

