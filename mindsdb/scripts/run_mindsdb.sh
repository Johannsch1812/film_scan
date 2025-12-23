#!/bin/bash
# Start MindDB service for astronomical data portal

# Get database password
if [ -f /opt/astrodata/db/.env ]; then
    export POSTGRES_PASSWORD=$(cat /opt/astrodata/db/.env | grep POSTGRES_PASSWORD | cut -d'=' -f2)
else
    echo "Warning: /opt/astrodata/db/.env not found. Set POSTGRES_PASSWORD environment variable."
fi

# Start MindDB using the correct Python path
cd /opt/astrodata/film_scan
echo "Starting MindDB on port 47334..."
~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio --port 47334

