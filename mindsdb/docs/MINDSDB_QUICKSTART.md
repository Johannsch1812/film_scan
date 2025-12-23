# MindDB Quick Start Guide

## TL;DR - Do I Need Ollama?

**No, you don't need Ollama to start.** MindDB can work with cloud-based AI models (OpenAI, Anthropic) out of the box. Install Ollama later only if you need:
- Local/offline AI processing
- Complete data privacy
- To avoid API costs

## Quick Installation (5 minutes)

### Step 1: Install MindDB

```bash
cd /opt/astrodata/film_scan

# Install MindDB in existing conda environment
~/.conda/envs/dataweb/bin/python -m pip install mindsdb

# Verify installation
~/.conda/envs/dataweb/bin/python -c "import mindsdb; print(mindsdb.__version__)"
```

### Step 2: Start MindDB

```bash
# Start MindDB (runs on port 47334)
~/.conda/envs/dataweb/bin/python -m mindsdb --api http --no_studio

# Or use the provided script
cd /opt/astrodata/film_scan
./webportal/mindsdb/scripts/run_mindsdb.sh
```

### Step 3: Connect to Your Database

```python
# Test connection
cd /opt/astrodata/film_scan/webportal
python -c "from utils.mindsdb_client import test_connection; test_connection()"
```

## What MindDB Does for You

Instead of separate functions:
- ❌ Name resolver (Sesame/SIMBAD)
- ❌ Coordinate search (cone/rectangle)
- ❌ Year filter
- ❌ TAP Service queries

You get one unified interface:
- ✅ Natural language: "Find images of M31 from 1950-1970"
- ✅ Natural language: "Show observations near RA 10.5, Dec 41.2"
- ✅ Natural language: "What data exists for NGC 224?"

## Next Steps

1. **Install MindDB** (see above)
2. **Read full guide**: `webportal/mindsdb/docs/MINDSDB_INSTALLATION.md`
3. **Test connection**: Use `test_connection()` function
4. **Integrate with web portal**: Add `/api/mindsdb/query` endpoint

## When to Add Ollama

Add Ollama only if:
- You want to process queries locally (no cloud API calls)
- You have GPU resources available
- You need complete data privacy
- You want to avoid API costs

Otherwise, MindDB works great with cloud models (OpenAI, Anthropic) without Ollama!

