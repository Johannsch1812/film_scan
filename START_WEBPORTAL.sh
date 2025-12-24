#!/bin/bash
# Simple script to start the webportal on port 5050

cd /opt/astrodata/film_scan/webportal

# Start gunicorn with the correct Python environment
.venv/bin/python -m gunicorn \
    --workers 4 \
    --bind 0.0.0.0:5050 \
    --timeout 120 \
    --access-logfile /tmp/webportal_access.log \
    --error-logfile /tmp/webportal_error.log \
    --log-level info \
    app:app

