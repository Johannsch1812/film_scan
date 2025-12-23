# MindDB Integration - Webportal v3

## Overview

MindDB has been integrated into the webportal v3 to unify and replace the existing separate query functions:
- ✅ Name resolver (Sesame/SIMBAD)
- ✅ Coordinate search (cone/rectangle/proximity)
- ✅ Year filter
- ✅ TAP Service queries

## What Changed

### 1. New Endpoints

#### `/api/mindsdb/query` (POST)
Natural language query endpoint (placeholder for future NL-to-SQL)

**Request:**
```json
{
  "query": "Find images of M31 from 1950-1970",
  "dataset_id": "legacy_plate",
  "limit": 1000
}
```

**Response:**
```json
{
  "success": true,
  "count": 42,
  "results": [...],
  "query": "Find images of M31 from 1950-1970"
}
```

#### `/api/mindsdb/sql` (POST)
Direct SQL query endpoint

**Request:**
```json
{
  "query": "SELECT * FROM astrodb.images WHERE ra_deg BETWEEN 10 AND 11 LIMIT 10"
}
```

**Response:**
```json
{
  "success": true,
  "count": 10,
  "results": [...],
  "query": "SELECT * FROM astrodb.images WHERE ra_deg BETWEEN 10 AND 11 LIMIT 10"
}
```

#### `/api/mindsdb/status` (GET)
Check MindDB connection status

**Response:**
```json
{
  "enabled": true,
  "api_url": "http://localhost:47334",
  "running": true,
  "status": "connected"
}
```

### 2. Enhanced Existing Endpoint

#### `/api/query/<dataset_id>` (POST)
Now uses MindDB by default, with fallback to dataset handler

**New behavior:**
- Uses MindDB to translate structured queries to SQL
- Falls back to dataset handler if MindDB fails
- Can be disabled by setting `use_mindsdb: false` in request

**Request (unchanged format):**
```json
{
  "position_type": "cone",
  "center_ra": 10.6847,
  "center_dec": 41.2687,
  "radius_arcsec": 60,
  "year_min": 1950,
  "year_max": 1970,
  "use_mindsdb": true  // New optional parameter
}
```

**Response (unchanged format):**
```json
{
  "success": true,
  "count": 42,
  "results": [...],
  "query_engine": "mindsdb"  // New field indicating which engine was used
}
```

## Configuration

### Environment Variables

```bash
# Enable/disable MindDB (default: true)
MINDSDB_ENABLED=true

# MindDB API URL (default: http://localhost:47334)
MINDSDB_API_URL=http://localhost:47334
```

### In Code

```python
# app.py configuration
app.config['MINDSDB_ENABLED'] = os.getenv('MINDSDB_ENABLED', 'true').lower() == 'true'
app.config['MINDSDB_API_URL'] = os.getenv('MINDSDB_API_URL', 'http://localhost:47334')
```

## Architecture

```
User Query (Structured or Natural Language)
    ↓
Flask App (/api/query or /api/mindsdb/query)
    ↓
MindsDBQueryTranslator
    ↓
MindDB (SQL Translation & Execution)
    ↓
PostgreSQL (astrodb)
    ↓
Results (JSON/CSV/VOTable)
```

## Files Added

1. **`utils/mindsdb_query_translator.py`**
   - Translates structured queries to SQL
   - Executes queries through MindDB
   - Handles result formatting

2. **`utils/mindsdb_client.py`** (already existed)
   - Low-level MindDB API client
   - Connection management
   - SQL query execution

## Backward Compatibility

✅ **Fully backward compatible**

- Existing endpoints work unchanged
- Existing query format still supported
- Dataset handlers still work as fallback
- Can disable MindDB per-request with `use_mindsdb: false`

## Migration Path

### Phase 1: Current (v3)
- ✅ MindDB integrated
- ✅ Structured queries use MindDB
- ✅ Fallback to handlers if MindDB fails
- ⏳ Natural language queries (placeholder)

### Phase 2: Future
- Natural language to SQL translation
- AI-powered query understanding
- Unified query interface replacing separate functions

## Testing

### Test MindDB Status
```bash
curl http://localhost:5050/api/mindsdb/status
```

### Test SQL Query
```bash
curl -X POST http://localhost:5050/api/mindsdb/sql \
  -H "Content-Type: application/json" \
  -d '{"query": "SELECT COUNT(*) as count FROM astrodb.images LIMIT 1"}'
```

### Test Structured Query (with MindDB)
```bash
curl -X POST http://localhost:5050/api/query/legacy_plate \
  -H "Content-Type: application/json" \
  -d '{
    "position_type": "cone",
    "center_ra": 10.6847,
    "center_dec": 41.2687,
    "radius_arcsec": 60,
    "use_mindsdb": true
  }'
```

## Troubleshooting

### MindDB Not Running
- Check: `curl http://localhost:47334/api/util/ping`
- Start: `./webportal/mindsdb/scripts/run_mindsdb.sh`

### Database Not Connected
- Run: `python webportal/mindsdb/scripts/connect_mindsdb_to_postgres.py`

### Fallback to Handler
- If MindDB fails, queries automatically fall back to dataset handlers
- Check logs for: `WARNING: MindDB query failed, falling back to handler`

## Next Steps

1. **Train MindDB model** for natural language to SQL translation
2. **Enhance query translator** with better SQL generation
3. **Add query caching** for performance
4. **Implement name resolution** via MindDB
5. **Replace TAP/ADSQ services** with MindDB queries

