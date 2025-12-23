# Webportal Versions

## Version 3 (v3) - Current Development

**Branch**: `v3`  
**Status**: Development  
**Features**:
- MindDB integration for natural language queries
- Unified query interface (name resolver, coordinate search, year filter, TAP service)
- Enhanced astronomical data portal

### New in v3
- MindDB client library (`utils/mindsdb_client.py`)
- MindDB documentation and scripts (`mindsdb/`)
- Natural language query support (in development)
- Integration with existing TAP and ADSQ services

## Version 2 (v2) - Previous

**Branch**: `master`  
**Status**: Stable  
**Features**:
- ALMA Archive Query Interface-inspired design
- Name resolver (Sesame/SIMBAD)
- Interactive sky view (Aladin Lite)
- Advanced query interface (cone, rectangle, proximity search)
- Year range filters
- TAP and ADSQ service integration

## Version 1 (v1) - Legacy

**Branch**: `archive-1`, `archive-2`  
**Status**: Archived  
**Location**: `backup/` directory

---

## Branch Strategy

- **v3**: Development branch for MindDB integration
- **master**: Stable v2 release
- **archive-1, archive-2**: Legacy versions

## Switching Versions

```bash
# Switch to v3 (development)
git checkout v3

# Switch to v2 (stable)
git checkout master
```

