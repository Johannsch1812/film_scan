#!/bin/bash
# Production run script for webportal
# Uses gunicorn for production deployment

# Activate virtual environment if it exists
if [ -d "venv" ]; then
    source venv/bin/activate
fi

# Set production environment variables
export FLASK_ENV=production

# Run with gunicorn
# Adjust workers based on CPU cores: (2 x CPU cores) + 1
# For 2 cores: 5 workers, for 4 cores: 9 workers
exec gunicorn \
    --workers 4 \
    --bind 127.0.0.1:5050 \
    --timeout 120 \
    --access-logfile - \
    --error-logfile - \
    --log-level info \
    app:app

