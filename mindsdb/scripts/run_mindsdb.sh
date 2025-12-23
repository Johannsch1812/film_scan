#!/bin/bash
# Start MindDB service for astronomical data portal

# Get database password
if [ -f /opt/astrodata/db/.env ]; then
    export POSTGRES_PASSWORD=$(cat /opt/astrodata/db/.env | grep POSTGRES_PASSWORD | cut -d'=' -f2)
else
    echo "Warning: /opt/astrodata/db/.env not found. Set POSTGRES_PASSWORD environment variable."
fi

# Start MindDB using the correct Python path
# Note: MindDB uses default port 47334 for HTTP API
# Port can be configured via environment variable MINDSDB_HTTP_PORT
cd /opt/astrodata/film_scan
export MINDSDB_HTTP_PORT=${MINDSDB_HTTP_PORT:-47334}
echo "Starting MindDB on port ${MINDSDB_HTTP_PORT}..."
~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio

