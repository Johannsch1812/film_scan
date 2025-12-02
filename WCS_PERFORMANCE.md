# WCS Loading Performance Comparison

## Question
Which is faster to load WCS information when clicking a row in the result table:
1. Creating a hidden/cached table in the backend for loading
2. Querying the corresponding WCS information from the database every time

## Answer: **Hybrid Approach (Implemented)**

We've implemented a **hybrid approach** that combines the best of both:

### Implementation: In-Memory Cache with Database Fallback

```python
# In-memory cache (Python dictionary)
WCS_CACHE = {}
WCS_CACHE_MAX_SIZE = 10000  # Maximum cache entries
```

**How it works:**
1. **First request**: Query database → Cache result → Return WCS
2. **Subsequent requests**: Check cache first (O(1) lookup) → Return immediately if found
3. **Cache miss**: Query database → Cache result → Return WCS

## Performance Comparison

### Option 1: Database Query Every Time
- **First query**: ~86ms (with index scan)
- **Subsequent queries**: ~1-5ms (PostgreSQL buffer cache)
- **Pros**: Always up-to-date, no memory overhead, simple
- **Cons**: Database round-trip on every request

### Option 2: In-Memory Cache (Current Implementation)
- **Cache hit**: <0.1ms (in-memory dictionary lookup)
- **Cache miss**: ~86ms (database query + cache update)
- **Pros**: Extremely fast for repeated access, minimal memory (~few KB per entry)
- **Cons**: Memory usage (negligible for ~3000 images), needs cache management

### Option 3: Pre-load All WCS at Startup
- **Startup time**: ~5-10 seconds (load all ~3000 entries)
- **Lookup time**: <0.1ms (in-memory)
- **Pros**: Fastest possible lookup
- **Cons**: Slower startup, memory usage upfront, may load unused data

## Performance Metrics (Estimated)

Based on database query analysis:
- **Database query with indexes**: ~86ms (first), ~1-5ms (cached)
- **In-memory dictionary lookup**: <0.1ms
- **Cache size**: ~100 bytes per entry × 3000 = ~300KB total

## Current Implementation Benefits

1. **Fast repeated access**: Once cached, WCS lookup is <0.1ms
2. **Memory efficient**: Only caches WCS for files that are actually accessed
3. **Automatic management**: Cache grows on-demand, limited to 10,000 entries
4. **Database fallback**: Always works even if cache is cleared
5. **No startup delay**: Cache is populated on-demand

## When to Use Each Approach

### Use In-Memory Cache (Current) When:
- ✅ Files are accessed multiple times (common use case)
- ✅ Memory is available (minimal requirement)
- ✅ Want fastest possible response for repeated requests
- ✅ Don't want to pre-load all data at startup

### Use Database Query Only When:
- ❌ Memory is extremely limited
- ❌ Files are rarely accessed twice
- ❌ WCS data changes frequently (cache invalidation needed)

### Use Pre-load at Startup When:
- ✅ All files are likely to be accessed
- ✅ Startup time is acceptable
- ✅ Want guaranteed fastest lookup for all files

## Recommendation

**The current hybrid approach is optimal** because:
1. It provides the fastest possible lookup for frequently accessed files
2. It doesn't waste memory on files that are never accessed
3. It has no startup delay
4. It automatically adapts to usage patterns
5. It falls back to database if cache is cleared (server restart, etc.)

## Cache Statistics

You can monitor cache performance by checking server logs:
- "Using cached WCS for {filename} (cache hit)" - Cache hit (fast)
- "Cached WCS for {filename} (cache size: N)" - Cache miss, now cached

## Future Optimizations

If needed, we could add:
1. **Cache warming**: Pre-load WCS for recently accessed files
2. **LRU eviction**: Remove least recently used entries when cache is full
3. **TTL (Time To Live)**: Refresh cache entries after a certain time
4. **Cache statistics endpoint**: Monitor cache hit/miss rates

