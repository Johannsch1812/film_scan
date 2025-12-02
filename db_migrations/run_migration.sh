#!/bin/bash
# Script to run WCS table migration
# PostgreSQL is running in Docker container

set -e

echo "Running WCS table migration..."

# Get Docker container ID for PostgreSQL
CONTAINER_ID=$(docker ps | grep astro-postgres | awk '{print $1}' | head -1)

if [ -z "$CONTAINER_ID" ]; then
    echo "Error: PostgreSQL container not found!"
    echo "Looking for container with 'astro-postgres' in name..."
    exit 1
fi

echo "Using PostgreSQL container: $CONTAINER_ID"

# Run SQL migration using docker exec
echo "Creating WCS table..."
SQL_FILE="$(dirname "$0")/create_wcs_table.sql"
docker exec -i $CONTAINER_ID psql -U postgres -d astrodb < "$SQL_FILE"

# Run Python script to populate table
echo "Populating WCS table..."
cd "$(dirname "$0")/.."
~/.conda/envs/dataweb/bin/python db_migrations/populate_wcs_table.py

echo "Migration completed!"

