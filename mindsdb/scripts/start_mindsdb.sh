#!/bin/bash
# Start MindDB service in background for astronomical data portal

# Get database password
if [ -f /opt/astrodata/db/.env ]; then
    export POSTGRES_PASSWORD=$(cat /opt/astrodata/db/.env | grep POSTGRES_PASSWORD | cut -d'=' -f2)
else
    echo "Warning: /opt/astrodata/db/.env not found. Set POSTGRES_PASSWORD environment variable."
fi

# Change to project directory
cd /opt/astrodata/film_scan

# Check if MindDB is already running
if pgrep -f "python -m mindsdb" > /dev/null; then
    echo "MindDB is already running (PID: $(pgrep -f 'python -m mindsdb'))"
    echo "To stop it, run: pkill -f 'python -m mindsdb'"
    exit 1
fi

# Create log directory if it doesn't exist
LOG_DIR="/opt/astrodata/film_scan/webportal/mindsdb/logs"
mkdir -p "$LOG_DIR"

# Start MindDB in background
# Note: MindDB uses default port 47334 for HTTP API
# Port can be configured via environment variable MINDSDB_HTTP_PORT
echo "Starting MindDB on port 47334 in background..."
export MINDSDB_HTTP_PORT=${MINDSDB_HTTP_PORT:-47334}
nohup ~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio > "$LOG_DIR/mindsdb.log" 2>&1 &

# Get the PID
MINDDB_PID=$!

# Wait a moment to check if it started successfully
sleep 2

# Check if process is still running
if ps -p $MINDDB_PID > /dev/null; then
    echo "✓ MindDB started successfully (PID: $MINDDB_PID)"
    echo "  Log file: $LOG_DIR/mindsdb.log"
    echo "  API URL: http://localhost:47334"
    echo ""
    echo "To stop MindDB: pkill -f 'python -m mindsdb'"
    echo "To view logs: tail -f $LOG_DIR/mindsdb.log"
else
    echo "✗ MindDB failed to start. Check logs: $LOG_DIR/mindsdb.log"
    exit 1
fi

