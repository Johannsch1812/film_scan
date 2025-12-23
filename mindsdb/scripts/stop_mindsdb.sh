#!/bin/bash
# Stop MindDB service

echo "Stopping MindDB..."

# Find and kill MindDB process
if pgrep -f "python -m mindsdb" > /dev/null; then
    pkill -f "python -m mindsdb"
    sleep 1
    
    # Check if it's still running
    if pgrep -f "python -m mindsdb" > /dev/null; then
        echo "MindDB is still running, forcing kill..."
        pkill -9 -f "python -m mindsdb"
        sleep 1
    fi
    
    if ! pgrep -f "python -m mindsdb" > /dev/null; then
        echo "✓ MindDB stopped successfully"
    else
        echo "✗ Failed to stop MindDB"
        exit 1
    fi
else
    echo "MindDB is not running"
fi

