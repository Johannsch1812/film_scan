/**
 * Query Handler v3 - Unified Query Interface with MindDB
 * Replaces separate query boxes with single unified query box
 */
class QueryHandlerV3 {
    constructor() {
        this.aladinViewer = null;
        this.currentDataset = 'legacy_plate';
        this.queryMode = 'sql'; // 'sql' or 'natural'
        this.mindsdbStatus = 'unknown';
        this.logger = typeof webportalLogger !== 'undefined' ? webportalLogger : null;
        this.init();
    }
    
    async init() {
        // Get dataset from URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        this.currentDataset = urlParams.get('dataset') || 'legacy_plate';
        
        // Initialize Aladin Lite
        this.aladinViewer = new AladinViewer('aladinContainer');
        await this.initAladin();
        
        // Check MindDB status
        await this.checkMindsdbStatus();
        
        // Set up event listeners
        this.attachEventListeners();
        
        // Set up example query clicks
        this.setupExampleQueries();
        
        if (this.logger) {
            this.logger.info('QUERY_HANDLER_V3', 'QueryHandler v3 initialized');
        }
    }
    
    async initAladin() {
        try {
            let attempts = 0;
            const maxAttempts = 50;
            while (typeof A === 'undefined' && attempts < maxAttempts) {
                await new Promise(resolve => setTimeout(resolve, 100));
                attempts++;
            }
            
            if (typeof A === 'undefined') {
                console.warn('Aladin Lite not available');
                return;
            }
            
            await this.aladinViewer.init(1.0, "0 0");
        } catch (error) {
            console.error('Error initializing Aladin:', error);
        }
    }
    
    async checkMindsdbStatus() {
        try {
            const response = await fetch('/api/mindsdb/status');
            const data = await response.json();
            
            this.mindsdbStatus = data.running ? 'connected' : 'disconnected';
            this.updateMindsdbStatusUI(data);
        } catch (error) {
            console.error('Error checking MindDB status:', error);
            this.mindsdbStatus = 'disconnected';
            this.updateMindsdbStatusUI({ running: false, status: 'error' });
        }
    }
    
    updateMindsdbStatusUI(status) {
        const statusEl = document.getElementById('mindsdbStatus');
        if (!statusEl) return;
        
        if (status.running) {
            statusEl.className = 'mindsdb-status connected';
            statusEl.innerHTML = `
                <span class="status-indicator online"></span>
                <span>MindDB Connected</span>
            `;
        } else {
            statusEl.className = 'mindsdb-status disconnected';
            statusEl.innerHTML = `
                <span class="status-indicator offline"></span>
                <span>MindDB Disconnected</span>
            `;
        }
    }
    
    attachEventListeners() {
        // Query mode toggle
        document.getElementById('sqlModeBtn').addEventListener('click', () => {
            this.setQueryMode('sql');
        });
        
        document.getElementById('naturalModeBtn').addEventListener('click', () => {
            this.setQueryMode('natural');
        });
        
        // Submit query
        document.getElementById('submitQuery').addEventListener('click', () => {
            this.handleSubmitQuery();
        });
        
        // Clear query
        document.getElementById('clearQuery').addEventListener('click', () => {
            this.handleClearQuery();
        });
        
        // Format SQL (placeholder)
        document.getElementById('formatQuery').addEventListener('click', () => {
            this.handleFormatQuery();
        });
        
        // Enter key to submit (Ctrl+Enter or Cmd+Enter)
        document.getElementById('unifiedQuery').addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                this.handleSubmitQuery();
            }
        });
    }
    
    setQueryMode(mode) {
        this.queryMode = mode;
        
        // Update UI
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        
        if (mode === 'sql') {
            document.getElementById('sqlModeBtn').classList.add('active');
            document.getElementById('unifiedQuery').placeholder = 
                'Enter SQL query...\n\nExamples:\nSELECT * FROM astrodb.images WHERE ra_deg BETWEEN 10 AND 11 LIMIT 10\nSELECT COUNT(*) FROM astrodb.images';
        } else {
            document.getElementById('naturalModeBtn').classList.add('active');
            document.getElementById('unifiedQuery').placeholder = 
                'Enter natural language query...\n\nExamples:\nFind images of M31 from 1950 to 1970\nShow observations near RA 10.5, Dec 41.2\nCount all images in the database';
        }
    }
    
    setupExampleQueries() {
        document.querySelectorAll('.example-item').forEach(item => {
            item.addEventListener('click', () => {
                const query = item.getAttribute('data-query');
                if (query) {
                    document.getElementById('unifiedQuery').value = query;
                    // Scroll to top of textarea
                    document.getElementById('unifiedQuery').scrollTop = 0;
                }
            });
        });
    }
    
    async handleSubmitQuery() {
        const queryInput = document.getElementById('unifiedQuery');
        const query = queryInput.value.trim();
        
        if (!query) {
            alert('Please enter a query');
            return;
        }
        
        if (this.logger) {
            this.logger.info('QUERY_V3', 'Submitting query', { mode: this.queryMode, query: query.substring(0, 100) });
        }
        
        // Disable submit button
        const submitBtn = document.getElementById('submitQuery');
        const originalText = submitBtn.innerHTML;
        submitBtn.disabled = true;
        submitBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Executing...';
        
        try {
            let results;
            
        if (this.queryMode === 'sql') {
            // SQL query via MindDB
            results = await this.executeSQLQuery(query);
        } else {
            // Natural language query via MindDB
            results = await this.executeNaturalLanguageQuery(query);
        }
            
            // Display results
            this.displayResults(results);
            
            // Update Aladin viewer if results have coordinates
            this.updateAladinViewer(results);
            
        } catch (error) {
            console.error('Query error:', error);
            alert('Query failed: ' + error.message);
        } finally {
            submitBtn.disabled = false;
            submitBtn.innerHTML = originalText;
        }
    }
    
    async executeSQLQuery(query) {
        const response = await fetch('/api/mindsdb/sql', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                query: query
            })
        });
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Query failed');
        }
        
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        // Handle different result formats from MindDB
        let results = data.results || [];
        
        // If results are in table format (list of lists), convert to list of objects
        if (Array.isArray(results) && results.length > 0) {
            // Check if first element is an array (table format with column names)
            if (Array.isArray(results[0]) && typeof results[0][0] !== 'object') {
                // This is table format - we need column names
                const columnNames = data.column_names || [];
                
                if (columnNames.length > 0) {
                    // Convert to list of objects using column names
                    results = results.map(row => {
                        const obj = {};
                        columnNames.forEach((colName, i) => {
                            // Handle column name - could be string or array
                            const colKey = typeof colName === 'string' ? colName : 
                                          (Array.isArray(colName) && colName.length > 0 ? colName[0] : `col_${i}`);
                            obj[colKey] = i < row.length ? row[i] : null;
                        });
                        return obj;
                    });
                } else {
                    // No column names - use generic names
                    const columnCount = results[0] ? results[0].length : 0;
                    const genericNames = Array.from({length: columnCount}, (_, i) => `column_${i}`);
                    results = results.map(row => {
                        const obj = {};
                        genericNames.forEach((colName, i) => {
                            obj[colName] = i < row.length ? row[i] : null;
                        });
                        return obj;
                    });
                }
            }
        }
        
        return results;
    }
    
    async executeNaturalLanguageQuery(query) {
        // Natural language query via MindDB
        // For now, if it looks like SQL, execute it directly
        // Otherwise, send to natural language endpoint
        if (query.trim().toUpperCase().startsWith('SELECT')) {
            // User entered SQL in natural language mode - execute as SQL
            return await this.executeSQLQuery(query);
        }
        
        // Send to natural language endpoint
        const response = await fetch('/api/mindsdb/query', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                query: query,
                dataset_id: this.currentDataset
            })
        });
        
        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Natural language query failed');
        }
        
        const data = await response.json();
        
        if (data.error) {
            throw new Error(data.error);
        }
        
        // Handle results (same format as SQL)
        let results = data.results || [];
        
        // If results are in table format, convert to list of objects
        if (Array.isArray(results) && results.length > 0) {
            if (Array.isArray(results[0]) && typeof results[0][0] !== 'object') {
                const columnNames = data.column_names || [];
                if (columnNames.length > 0) {
                    results = results.map(row => {
                        const obj = {};
                        columnNames.forEach((colName, i) => {
                            const colKey = typeof colName === 'string' ? colName : 
                                          (Array.isArray(colName) && colName.length > 0 ? colName[0] : `col_${i}`);
                            obj[colKey] = i < row.length ? row[i] : null;
                        });
                        return obj;
                    });
                }
            }
        }
        
        return results;
    }
    
    displayResults(results) {
        const resultsPanel = document.getElementById('resultsPanel');
        const resultsContainer = document.getElementById('resultsContainer');
        
        if (!results || results.length === 0) {
            resultsContainer.innerHTML = '<p class="text-muted">No results found</p>';
            resultsPanel.classList.remove('hidden');
            return;
        }
        
        // Convert results to table format
        let html = '<table class="results-table"><thead><tr>';
        
        // Get column names from first result
        const columns = Object.keys(results[0]);
        columns.forEach(col => {
            html += `<th>${col}</th>`;
        });
        html += '</tr></thead><tbody>';
        
        // Add rows
        results.forEach(row => {
            html += '<tr>';
            columns.forEach(col => {
                const value = row[col];
                html += `<td>${value !== null && value !== undefined ? value : ''}</td>`;
            });
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        resultsContainer.innerHTML = html;
        resultsPanel.classList.remove('hidden');
        
        // Scroll to results
        resultsPanel.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    
    updateAladinViewer(results) {
        if (!this.aladinViewer || !results || results.length === 0) return;
        
        // Extract coordinates from results
        const coords = results
            .filter(r => r.ra_deg !== null && r.dec_deg !== null)
            .map(r => ({ ra: r.ra_deg, dec: r.dec_deg }))
            .slice(0, 100); // Limit to 100 points
        
        if (coords.length > 0) {
            // Center on first coordinate
            const first = coords[0];
            this.aladinViewer.setTarget(first.ra, first.dec);
            
            // Add markers for all coordinates
            coords.forEach(coord => {
                this.aladinViewer.addMarker(coord.ra, coord.dec);
            });
        }
    }
    
    handleClearQuery() {
        document.getElementById('unifiedQuery').value = '';
        document.getElementById('resultsPanel').classList.add('hidden');
    }
    
    handleFormatQuery() {
        const queryInput = document.getElementById('unifiedQuery');
        const query = queryInput.value.trim();
        
        if (!query) {
            alert('Please enter a SQL query to format');
            return;
        }
        
        // Simple SQL formatting (basic indentation)
        // For full formatting, would need a SQL formatter library
        try {
            // Step 1: Uppercase keywords
            let formatted = query.replace(/\b(SELECT|FROM|WHERE|AND|OR|ORDER BY|GROUP BY|LIMIT|JOIN|INNER JOIN|LEFT JOIN|RIGHT JOIN|BETWEEN|AS|COUNT|SUM|AVG|MAX|MIN|DISTINCT|HAVING|UNION|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|TABLE|INDEX|DATABASE)\b/gi, (match) => {
                return match.toUpperCase();
            });
            
            // Step 2: Add line breaks before major clauses (but preserve existing structure)
            formatted = formatted
                .replace(/\s+FROM\s+/gi, '\nFROM ')
                .replace(/\s+WHERE\s+/gi, '\nWHERE ')
                .replace(/\s+ORDER BY\s+/gi, '\nORDER BY ')
                .replace(/\s+GROUP BY\s+/gi, '\nGROUP BY ')
                .replace(/\s+HAVING\s+/gi, '\nHAVING ')
                .replace(/\s+LIMIT\s+/gi, '\nLIMIT ')
                .replace(/\s+JOIN\s+/gi, '\nJOIN ')
                .replace(/\s+INNER JOIN\s+/gi, '\nINNER JOIN ')
                .replace(/\s+LEFT JOIN\s+/gi, '\nLEFT JOIN ')
                .replace(/\s+RIGHT JOIN\s+/gi, '\nRIGHT JOIN ')
                .replace(/\s+AND\s+/gi, '\n  AND ')
                .replace(/\s+OR\s+/gi, '\n  OR ');
            
            // Step 3: Clean up multiple spaces (but preserve newlines)
            formatted = formatted
                .replace(/[ \t]+/g, ' ')  // Multiple spaces/tabs to single space
                .replace(/[ \t]*\n[ \t]*/g, '\n')  // Clean up around newlines
                .trim();
            
            queryInput.value = formatted;
            
            // Show success feedback
            const btn = document.getElementById('formatQuery');
            const originalText = btn.innerHTML;
            btn.innerHTML = '<i class="fas fa-check"></i> Formatted!';
            btn.classList.add('btn-success');
            btn.classList.remove('btn-light');
            setTimeout(() => {
                btn.innerHTML = originalText;
                btn.classList.remove('btn-success');
                btn.classList.add('btn-light');
            }, 1500);
        } catch (error) {
            console.error('Formatting error:', error);
            alert('Error formatting SQL query: ' + error.message);
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.queryHandler = new QueryHandlerV3();
});

