# Webportal Integration with TAP, ADSQ, and Aladin Lite

This document describes the integration of the webportal with TAP (Table Access Protocol), ADSQ (Astronomical Data Service Query), and Aladin Lite visualization.

## Overview

The webportal now supports three query methods:
1. **Dataset Handler** - Original dataset-specific queries
2. **TAP Service** - Standard IVOA TAP protocol queries
3. **ADSQ Service** - ADQL (Astronomical Data Query Language) queries

All query results can be visualized in Aladin Lite, which is integrated into the query interface.

## Features

### TAP Service Integration
- Proxy endpoints to TAP service running on port 5051
- Support for TAP capabilities, table discovery, and queries
- Multiple output formats: JSON, CSV, VOTable
- Results automatically visualized in Aladin Lite

### ADSQ Service Integration
- Proxy endpoints to ADSQ service running on port 5052
- Support for ADQL queries
- Multiple output formats: JSON, CSV
- Results automatically visualized in Aladin Lite

### Aladin Lite Integration
- Interactive sky visualization
- Automatic marker placement for query results
- Support for FITS image overlay
- Cone and rectangle search visualization
- Name resolver integration (Sesame service)

## API Endpoints

### TAP Service Proxies

- `GET /api/tap/capabilities` - Get TAP service capabilities
- `GET /api/tap/tables` - List available tables
- `GET /api/tap/query?QUERY=<sql>&FORMAT=<format>&MAXREC=<max>` - Execute TAP query
- `POST /api/tap/query` - Execute TAP query (POST method)

### ADSQ Service Proxies

- `GET /api/adsq/info` - Get ADSQ service information
- `GET /api/adsq/tables` - List available tables
- `GET /api/adsq/query?query=<adql>&format=<format>` - Execute ADSQ query
- `POST /api/adsq/query` - Execute ADSQ query (POST method)

## Usage

### In the Web Interface

1. Navigate to the query page: `http://localhost:5050/query`
2. Select query service:
   - **Dataset Handler**: Use the form-based query interface
   - **TAP Service**: Enter SQL queries directly
   - **ADSQ Service**: Enter ADQL queries directly
3. When using TAP or ADSQ:
   - Enter your SQL/ADQL query in the text area
   - Click "Submit Query"
   - Results will be displayed in a table
   - Results with RA/Dec coordinates will be automatically visualized in Aladin Lite

### Example Queries

#### TAP Query (SQL)
```sql
SELECT * FROM images LIMIT 10
```

#### ADSQ Query (ADQL)
```sql
SELECT * FROM images WHERE naxis > 0 LIMIT 10
```

#### With Position Constraints
```sql
SELECT * FROM images 
WHERE center_ra BETWEEN 0 AND 1 
AND center_dec BETWEEN 0 AND 1
LIMIT 20
```

## JavaScript API

### TAPClient

```javascript
const tapClient = new TAPClient('/api/tap');

// Get capabilities
const capabilities = await tapClient.getCapabilities();

// List tables
const tables = await tapClient.getTables();

// Execute query
const results = await tapClient.query('SELECT * FROM images LIMIT 10', 'json');
```

### ADSQClient

```javascript
const adsqClient = new ADSQClient('/api/adsq');

// Get service info
const info = await adsqClient.getInfo();

// List tables
const tables = await adsqClient.getTables();

// Execute query
const results = await adsqClient.query('SELECT * FROM images LIMIT 10', 'json');
```

### AladinViewer

```javascript
const aladinViewer = new AladinViewer('aladinContainer');
aladinViewer.init(1.0, "0 0");

// Add marker
aladinViewer.addMarker(ra, dec, 'Label');

// Draw cone search
aladinViewer.drawCone(ra, dec, radiusArcsec);

// Draw rectangle
aladinViewer.drawRectangle(minRA, minDec, maxRA, maxDec);

// Load FITS image
aladinViewer.loadFITS(fitsUrl, ra, dec, fov);
```

## Configuration

Service URLs are configured in `app.py`:

```python
app.config['TAP_SERVICE_URL'] = os.getenv('TAP_SERVICE_URL', 'http://localhost:5051')
app.config['ADSQ_SERVICE_URL'] = os.getenv('ADSQ_SERVICE_URL', 'http://localhost:5052')
```

You can override these with environment variables:
```bash
export TAP_SERVICE_URL=http://other-host:5051
export ADSQ_SERVICE_URL=http://other-host:5052
```

## Result Visualization

When query results contain RA and Dec coordinates, they are automatically:
1. Plotted as markers in Aladin Lite
2. The view is centered on the results
3. The field of view is adjusted to show all results

The system automatically detects RA/Dec columns by looking for:
- Column names containing "ra" (case-insensitive)
- Column names containing "dec" (case-insensitive)

## Files Added/Modified

### New Files
- `static/js/utils/tap-client.js` - TAP service client
- `static/js/utils/adsq-client.js` - ADSQ service client

### Modified Files
- `app.py` - Added TAP/ADSQ proxy endpoints
- `templates/query/index.html` - Added query service selection UI
- `static/js/query/query-handler.js` - Added TAP/ADSQ query handling and Aladin visualization

## Testing

To test the integration:

1. Ensure TAP and ADSQ services are running:
   ```bash
   # TAP on port 5051
   # ADSQ on port 5052
   ```

2. Start the webportal:
   ```bash
   cd /opt/astrodata/film_scan/webportal
   ~/.conda/envs/dataweb/bin/python app.py
   ```

3. Navigate to `http://localhost:5050/query`

4. Test TAP query:
   - Select "TAP Service"
   - Enter: `SELECT * FROM images LIMIT 5`
   - Click "Submit Query"

5. Test ADSQ query:
   - Select "ADSQ Service"
   - Enter: `SELECT * FROM images LIMIT 5`
   - Click "Submit Query"

6. Verify results appear in both the table and Aladin Lite visualization

## Troubleshooting

### TAP/ADSQ queries fail
- Check that TAP and ADSQ services are running
- Verify service URLs in `app.py` configuration
- Check service logs: `/tmp/tap_service.log` and `/tmp/adsq_service.log`

### Aladin Lite not showing results
- Check browser console for JavaScript errors
- Verify results contain RA/Dec columns
- Ensure Aladin Lite library loaded (check Network tab)

### Results not appearing
- Check browser console for errors
- Verify query syntax is correct
- Check that tables exist in the database

