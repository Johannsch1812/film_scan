#!/bin/bash
# Restart MindDB service

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Restarting MindDB..."
"$SCRIPT_DIR/stop_mindsdb.sh"
sleep 2
"$SCRIPT_DIR/start_mindsdb.sh"

