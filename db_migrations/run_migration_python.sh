#!/bin/bash
# Alternative migration script using Python for SQL execution
# Use this if docker exec doesn't work or you prefer Python

set -e

echo "Running WCS table migration (Python-based)..."

cd "$(dirname "$0")/.."
~/.conda/envs/dataweb/bin/python db_migrations/run_migration_python.py

echo "Migration completed!"

