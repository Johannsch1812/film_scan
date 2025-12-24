#!/bin/bash
# Test MindDB API endpoints

MINDSDB_URL="http://localhost:47334"

echo "=========================================="
echo "Testing MindDB API Endpoints"
echo "=========================================="
echo ""

# Test 1: Ping
echo "1. Testing ping endpoint..."
PING_RESPONSE=$(curl -s "$MINDSDB_URL/api/util/ping")
if [ "$PING_RESPONSE" == '{"status":"ok"}' ]; then
    echo "   ✓ Ping successful"
else
    echo "   ✗ Ping failed: $PING_RESPONSE"
    exit 1
fi
echo ""

# Test 2: Show Databases
echo "2. Testing SHOW DATABASES..."
DB_RESPONSE=$(curl -s -X POST "$MINDSDB_URL/api/sql/query" \
    -H "Content-Type: application/json" \
    -d '{"query": "SHOW DATABASES"}')
if echo "$DB_RESPONSE" | grep -q "astrodb"; then
    echo "   ✓ Database 'astrodb' found"
    echo "$DB_RESPONSE" | python3 -m json.tool 2>/dev/null | grep -A 5 "astrodb" || echo "$DB_RESPONSE"
else
    echo "   ⚠ Database 'astrodb' not found or error:"
    echo "$DB_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$DB_RESPONSE"
fi
echo ""

# Test 3: Query Images Table
echo "3. Testing query on astrodb.images..."
QUERY_RESPONSE=$(curl -s -X POST "$MINDSDB_URL/api/sql/query" \
    -H "Content-Type: application/json" \
    -d '{"query": "SELECT COUNT(*) as count FROM astrodb.images LIMIT 1"}')
if echo "$QUERY_RESPONSE" | grep -q "count\|data"; then
    echo "   ✓ Query successful"
    echo "$QUERY_RESPONSE" | python3 -m json.tool 2>/dev/null | head -15 || echo "$QUERY_RESPONSE"
else
    echo "   ✗ Query failed:"
    echo "$QUERY_RESPONSE" | python3 -m json.tool 2>/dev/null || echo "$QUERY_RESPONSE"
fi
echo ""

echo "=========================================="
echo "✓ All tests completed"
echo "=========================================="

