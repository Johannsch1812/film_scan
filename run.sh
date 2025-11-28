#!/bin/bash
# Run script for webportal v2
# Uses the specified Python interpreter

PYTHON="/Users/jasch/opt/miniforge3/envs/webportal/bin/python"

if [ ! -f "$PYTHON" ]; then
    echo "Error: Python interpreter not found at $PYTHON"
    exit 1
fi

cd "$(dirname "$0")"
exec "$PYTHON" app.py

