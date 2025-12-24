/**
 * Query Handler v3 - Unified Query Interface with MindDB
 * Replaces separate query boxes with single unified query box
 */
class QueryHandlerV3 {
    constructor() {
        this.aladinViewer = null;
        this.currentDataset = 'legacy_plate';
        this.queryMode = 'natural'; // 'sql' or 'natural' - default to natural language
        this.mindsdbStatus = 'unknown';
        this.logger = typeof webportalLogger !== 'undefined' ? webportalLogger : null;
        this.columnVisibility = {}; // Track column visibility
        this.allColumns = []; // Store all available columns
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
        
        // Set default query mode to natural language
        this.setQueryMode('natural');
        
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
        
        // Columns button - use event delegation since button might be in hidden panel
        document.addEventListener('click', (e) => {
            if (e.target.closest('#columnsBtn')) {
                e.stopPropagation();
                e.preventDefault();
                this.toggleColumnsPopup();
            }
        });
        
        // Close columns popup - use event delegation
        document.addEventListener('click', (e) => {
            if (e.target.closest('#closeColumnsPopup')) {
                e.stopPropagation();
                e.preventDefault();
                this.hideColumnsPopup();
            }
        });
        
        // Close popup when clicking outside
        document.addEventListener('click', (e) => {
            const popup = document.getElementById('columnsPopup');
            const btn = document.getElementById('columnsBtn');
            if (popup && !popup.classList.contains('hidden')) {
                if (!popup.contains(e.target) && !btn?.contains(e.target)) {
                    this.hideColumnsPopup();
                }
            }
        });
        
        // Enter key to submit (Ctrl+Enter or Cmd+Enter)
        document.getElementById('unifiedQuery').addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                e.preventDefault();
                this.handleSubmitQuery();
            }
        });
    }
    
    toggleColumnsPopup() {
        const popup = document.getElementById('columnsPopup');
        if (popup) {
            popup.classList.toggle('hidden');
            if (!popup.classList.contains('hidden')) {
                this.updateColumnsPopup();
            }
        }
    }
    
    hideColumnsPopup() {
        const popup = document.getElementById('columnsPopup');
        if (popup) {
            popup.classList.add('hidden');
        }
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
            let resultCount;
            
            if (this.queryMode === 'sql') {
                // SQL query via MindDB
                const result = await this.executeSQLQuery(query);
                // Check if result has a 'results' property (object) or is already an array
                results = (result && typeof result === 'object' && 'results' in result) ? result.results : result;
                resultCount = (result && typeof result === 'object' && 'count' in result) ? result.count : (Array.isArray(results) ? results.length : 0);
            } else {
                // Natural language query via MindDB
                const result = await this.executeNaturalLanguageQuery(query);
                // Check if result has a 'results' property (object) or is already an array
                results = (result && typeof result === 'object' && 'results' in result) ? result.results : result;
                resultCount = (result && typeof result === 'object' && 'count' in result) ? result.count : (Array.isArray(results) ? results.length : 0);
            }
            
            // Ensure results is an array
            if (!Array.isArray(results)) {
                console.error('Results is not an array after extraction:', typeof results, results);
                throw new Error('Invalid results format: expected array');
            }
            
            console.log('DEBUG handleSubmitQuery - results count:', results.length, 'resultCount:', resultCount);
            console.log('DEBUG handleSubmitQuery - first result keys:', results.length > 0 ? Object.keys(results[0]).slice(0, 10) : 'no results');
            
            // Display results
            this.displayResults(results, resultCount);
            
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
        
        // If results are in table format (list of lists), convert to list of objects FIRST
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
        
        // Map columns for compatibility with v2 format (AFTER converting table format)
        // v2 maps ra_deg -> ra and dec_deg -> dec, and rel_path -> fits_file
        if (Array.isArray(results) && results.length > 0) {
            results = results.map(row => {
                if (typeof row === 'object' && row !== null) {
                    const mappedRow = {...row};
                    // Map ra_deg to ra (for compatibility with v2)
                    if ('ra_deg' in mappedRow && !('ra' in mappedRow)) {
                        mappedRow['ra'] = mappedRow['ra_deg'];
                    }
                    // Map dec_deg to dec (for compatibility with v2)
                    if ('dec_deg' in mappedRow && !('dec' in mappedRow)) {
                        mappedRow['dec'] = mappedRow['dec_deg'];
                    }
                    // Map rel_path to fits_file (for compatibility with v2)
                    if ('rel_path' in mappedRow && !('fits_file' in mappedRow)) {
                        mappedRow['fits_file'] = mappedRow['rel_path'];
                    }
                    return mappedRow;
                }
                return row;
            });
        }
        
        // Return both results and count
        return {
            results: results,
            count: data.count || results.length
        };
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
        
        // If results are in table format, convert to list of objects FIRST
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
        
        // Map columns for compatibility with v2 format (AFTER converting table format)
        // v2 maps ra_deg -> ra and dec_deg -> dec, and rel_path -> fits_file
        if (Array.isArray(results) && results.length > 0) {
            results = results.map(row => {
                if (typeof row === 'object' && row !== null) {
                    const mappedRow = {...row};
                    // Map ra_deg to ra (for compatibility with v2)
                    if ('ra_deg' in mappedRow && !('ra' in mappedRow)) {
                        mappedRow['ra'] = mappedRow['ra_deg'];
                    }
                    // Map dec_deg to dec (for compatibility with v2)
                    if ('dec_deg' in mappedRow && !('dec' in mappedRow)) {
                        mappedRow['dec'] = mappedRow['dec_deg'];
                    }
                    // Map rel_path to fits_file (for compatibility with v2)
                    if ('rel_path' in mappedRow && !('fits_file' in mappedRow)) {
                        mappedRow['fits_file'] = mappedRow['rel_path'];
                    }
                    return mappedRow;
                }
                return row;
            });
        }
        
        // Return both results and count
        return {
            results: results,
            count: data.count || results.length
        };
    }
    
    displayResults(results, count) {
        const resultsPanel = document.getElementById('resultsPanel');
        const resultsContainer = document.getElementById('resultsContainer');
        
        if (!resultsPanel || !resultsContainer) return;
        
        resultsPanel.classList.remove('hidden');
        
        if (!results || results.length === 0) {
            resultsContainer.innerHTML = '<p style="padding: 2rem; text-align: center; color: #666;">No results found.</p>';
            return;
        }
        
        // Ensure results are properly formatted (array of objects)
        if (!Array.isArray(results)) {
            console.error('Results is not an array:', typeof results, results);
            resultsContainer.innerHTML = '<p style="padding: 2rem; text-align: center; color: #666;">Invalid results format.</p>';
            return;
        }
        
        // Debug: Log first result structure
        if (results.length > 0) {
            const firstResult = results[0];
            const firstKeys = Object.keys(firstResult);
            console.log('DEBUG displayResults - First result keys:', firstKeys.length, firstKeys.slice(0, 15));
            console.log('DEBUG displayResults - Has ra:', 'ra' in firstResult, 'Has dec:', 'dec' in firstResult);
            console.log('DEBUG displayResults - Has ra_deg:', 'ra_deg' in firstResult, 'Has dec_deg:', 'dec_deg' in firstResult);
            
            // If mapping didn't happen, do it now as a fallback
            if (!('ra' in firstResult) && 'ra_deg' in firstResult) {
                console.warn('WARNING: Mapping not applied, applying now in displayResults');
                results = results.map(row => {
                    const mapped = {...row};
                    if ('ra_deg' in mapped && !('ra' in mapped)) mapped['ra'] = mapped['ra_deg'];
                    if ('dec_deg' in mapped && !('dec' in mapped)) mapped['dec'] = mapped['dec_deg'];
                    if ('rel_path' in mapped && !('fits_file' in mapped)) mapped['fits_file'] = mapped['rel_path'];
                    return mapped;
                });
                console.log('DEBUG displayResults - After mapping, first result keys:', Object.keys(results[0]).slice(0, 15));
            }
        }
        
        // Initialize column visibility if not exists
        if (!this.columnVisibility) {
            this.columnVisibility = {};
        }
        
        // Column ranking (lower number = higher priority, shown first)
        // MUST MATCH query-handler.js EXACTLY
        const columnRanks = {
            // Most important: coordinates (rank 1-4)
            'ra': 1,
            'dec': 2,
            'ra_deg': 3,
            'dec_deg': 4,
            
            // Observation info (rank 5-9)
            'object': 5,
            'date_o': 6,
            'observer': 7,
            'expo1': 8,
            'observat': 9,
            
            // Technical/Instrument info (rank 10-16)
            'tele_id': 10,
            'filter': 11,
            'platetyp': 12,
            'country': 13,
            'cd_pla': 14,
            'sz_pla': 15,
            'epoch': 16,
            
            // File/Data info (rank 17-21)
            'size_bytes': 17,
            'mtime_iso': 18,
            'scan_date': 19,
            'scan_time': 20,
            'dir_type': 21,
            
            // FITS header technical (rank 22-28)
            'bitpix': 22,
            'naxis': 23,
            'naxis1': 24,
            'naxis2': 25,
            'bscale': 26,
            'bzero': 27,
            'multiexp': 28,
            
            // Additional metadata (rank 29+)
            'aperture': 29,
            'band': 30,
            'focalen': 31,
            'sta_pla': 32,
            'timesys': 33,
            'date_b1': 34,
            'date_e1': 35
        };
        
        // Column display names (for custom labels)
        // MUST MATCH query-handler.js EXACTLY
        const columnDisplayNames = {
            'ra': 'RA',
            'dec': 'DEC',
            'ra_deg': 'ra_deg',
            'dec_deg': 'dec_deg'
        };
        
        // Format number to 3 decimal places
        const formatNumber = (value) => {
            if (value === null || value === undefined || value === '') {
                return '';
            }
            const num = parseFloat(value);
            if (isNaN(num)) {
                return value; // Return as-is if not a number
            }
            return num.toFixed(3);
        };
        
        // Get all keys and filter out hidden columns
        const allKeys = results.length > 0 ? Object.keys(results[0]) : [];
        console.log('DEBUG displayResults - allKeys:', allKeys.length, allKeys.slice(0, 10));
        
        const hiddenColumns = ['id', 'dec_str', 'ra_str', 'rel_path', 'hdr_json', 'sha256', 'ra_deg', 'dec_deg', 'fits_file'];
        const displayKeys = allKeys.filter(key => !hiddenColumns.includes(key.toLowerCase()));
        
        // Debug: Check if we have keys
        console.log('DEBUG displayResults - displayKeys:', displayKeys.length, displayKeys.slice(0, 10));
        if (displayKeys.length === 0) {
            console.error('ERROR: No display keys found! All keys:', allKeys, 'Hidden:', hiddenColumns);
            resultsContainer.innerHTML = `<p style="padding: 2rem; text-align: center; color: #d32f2f;">
                <strong>Error:</strong> No columns to display.<br>
                All keys: ${allKeys.join(', ')}<br>
                Check browser console for details.
            </p>`;
            return;
        }
        
        // Store all columns for column visibility management
        this.allColumns = displayKeys;
        
        // Initialize column visibility (all visible by default if not set)
        if (!this.columnVisibility) {
            this.columnVisibility = {};
        }
        // Force all columns to be visible
        displayKeys.forEach(key => {
            this.columnVisibility[key] = true;
        });
        
        // Sort display keys by rank (unranked columns go to the end)
        // Create a copy to avoid mutating the original array
        const sortedKeys = [...displayKeys].sort((a, b) => {
            const rankA = columnRanks[a.toLowerCase()] || 999;
            const rankB = columnRanks[b.toLowerCase()] || 999;
            if (rankA !== rankB) {
                return rankA - rankB;
            }
            // If same rank, sort alphabetically
            return a.localeCompare(b);
        });
        
        // Debug: Log sorted keys
        console.log('Display keys:', displayKeys.length, 'Sorted keys:', sortedKeys.length, sortedKeys.slice(0, 10));
        if (sortedKeys.length === 0) {
            console.error('ERROR: sortedKeys is empty! displayKeys:', displayKeys);
        }
        
        // Store original results for filtering
        this.originalResults = results;
        this.currentFilters = {};
        
        // Create results table with horizontal scroll wrapper
        // Render all columns but use CSS to hide/show based on visibility
        const resultCount = count !== undefined ? count : results.length;
        let html = `<p style="margin-bottom: 1rem; color: #666; font-size: 0.9rem;"><strong>Found ${resultCount} result(s)</strong></p>`;
        html += '<div class="results-table-wrapper">';
        html += '<table class="results-table" id="resultsTable"><thead>';
        
        // Header row with select-all checkbox (checked by default)
        html += '<tr>';
        html += '<th class="row-select-header"><input type="checkbox" id="selectAllRows" title="Select all rows" checked></th>';
        if (sortedKeys.length === 0) {
            console.error('WARNING: sortedKeys is empty when building header!');
            html += '<th colspan="100">No columns to display</th>';
        } else {
            sortedKeys.forEach((key, index) => {
                const isVisible = this.columnVisibility[key] !== false;
                const displayStyle = isVisible ? '' : 'display: none;';
                const displayName = columnDisplayNames[key] || key;
                // Debug first few columns
                if (index < 3) {
                    console.log(`DEBUG header - key: ${key}, isVisible: ${isVisible}, displayStyle: "${displayStyle}"`);
                }
                html += `<th data-column="${key}" style="${displayStyle}">${displayName}</th>`;
            });
        }
        html += '</tr>';
        
        // Filter row with input boxes under each column
        html += '<tr class="filter-row">';
        html += '<th class="row-select-header"></th>'; // Empty cell for checkbox column
        if (sortedKeys.length === 0) {
            html += '<th></th>';
        } else {
            sortedKeys.forEach(key => {
                const isVisible = this.columnVisibility[key] !== false;
                const displayStyle = isVisible ? '' : 'display: none;';
                html += `<th data-column="${key}" style="${displayStyle}">`;
                html += `<input type="text" class="column-filter" data-column="${key}" placeholder="Filter..." style="width: 100%; padding: 4px; font-size: 0.85em; border: 1px solid #ddd; border-radius: 3px;">`;
                html += `</th>`;
            });
        }
        html += '</tr>';
        html += '</thead><tbody>';
        
        // Data rows (all columns, sorted by rank)
        results.forEach((row, rowIndex) => {
            // Get FITS file and coordinates for this row
            const fitsFile = row.fits_file || row.rel_path || '';
            const raValue = row.ra || row.ra_deg || '';
            const decValue = row.dec || row.dec_deg || '';
            const escapedFitsFile = fitsFile ? String(fitsFile).replace(/"/g, '&quot;').replace(/'/g, '&#39;') : '';
            
            // Make entire row clickable if it has a FITS file
            const rowClass = fitsFile ? 'clickable-row' : '';
            const rowStyle = fitsFile ? 'cursor: pointer;' : '';
            const rowTitle = fitsFile ? 'Click anywhere on this row to view FITS image in Sky View' : '';
            html += `<tr class="${rowClass}" style="${rowStyle}" data-fits-file="${escapedFitsFile}" data-ra="${raValue}" data-dec="${decValue}" title="${rowTitle}">`;
            
            // Row checkbox (checked by default)
            html += `<td class="row-select-cell"><input type="checkbox" class="row-checkbox" data-row-index="${rowIndex}" checked></td>`;
            if (sortedKeys.length === 0) {
                console.error('WARNING: sortedKeys is empty when building row!');
                html += '<td colspan="100">No columns to display</td>';
            } else {
                sortedKeys.forEach((key, colIndex) => {
                    const value = row[key];
                    let displayValue = value !== null && value !== undefined ? value : '';
                    // Format numbers to 3 decimal places
                    if (displayValue !== '' && !isNaN(parseFloat(displayValue)) && isFinite(displayValue)) {
                        displayValue = formatNumber(displayValue);
                    }
                    const isVisible = this.columnVisibility[key] !== false;
                    const displayStyle = isVisible ? '' : 'display: none;';
                    
                    // Debug first row, first few columns
                    if (rowIndex === 0 && colIndex < 3) {
                        console.log(`DEBUG row - key: ${key}, value: ${displayValue}, isVisible: ${isVisible}, displayStyle: "${displayStyle}"`);
                    }
                    
                    // Make fits_file column visually distinct
                    if (key.toLowerCase() === 'fits_file' && displayValue) {
                        const combinedStyle = displayStyle ? `${displayStyle} color: #ff9800; text-decoration: underline; font-weight: 500;` : 'color: #ff9800; text-decoration: underline; font-weight: 500;';
                        html += `<td data-column="${key}" style="${combinedStyle}" class="fits-file-cell" data-fits-file="${escapedFitsFile}" data-ra="${raValue}" data-dec="${decValue}">${displayValue}</td>`;
                    } else {
                        html += `<td data-column="${key}" style="${displayStyle}">${displayValue}</td>`;
                    }
                });
            }
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        html += '</div>';
        
        // Debug: Log HTML snippet to verify columns are being generated
        const headerMatch = html.match(/<thead>([\s\S]*?)<\/thead>/);
        if (headerMatch) {
            const headerHtml = headerMatch[1];
            const thCount = (headerHtml.match(/<th/g) || []).length;
            console.log('DEBUG displayResults - Header TH count:', thCount, 'Expected:', sortedKeys.length + 1);
            if (thCount !== sortedKeys.length + 1) {
                console.error('ERROR: Header TH count mismatch!', thCount, 'vs', sortedKeys.length + 1);
            }
        }
        
        resultsContainer.innerHTML = html;
        
        // Debug: Verify table was created correctly
        const table = document.getElementById('resultsTable');
        if (table) {
            const headerCells = table.querySelectorAll('thead tr:first-child th');
            const dataCells = table.querySelectorAll('tbody tr:first-child td');
            console.log('DEBUG displayResults - After render: Header cells:', headerCells.length, 'Data cells:', dataCells.length);
            if (headerCells.length > 1) {
                console.log('DEBUG displayResults - First few header cells:', Array.from(headerCells).slice(1, 6).map(th => th.textContent));
            }
        } else {
            console.error('ERROR: Table not found after innerHTML assignment!');
        }
        
        // Attach filter input handlers
        const filterInputs = document.querySelectorAll('.column-filter');
        filterInputs.forEach(input => {
            input.addEventListener('input', (e) => {
                const column = e.target.getAttribute('data-column');
                const filterValue = e.target.value.trim().toLowerCase();
                this.currentFilters[column] = filterValue;
                this.applyFilters();
            });
            
            // Also filter on Enter key
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
                    e.preventDefault();
                    const column = e.target.getAttribute('data-column');
                    const filterValue = e.target.value.trim().toLowerCase();
                    this.currentFilters[column] = filterValue;
                    this.applyFilters();
                }
            });
        });
        
        // Attach select-all checkbox handler
        const selectAllCheckbox = document.getElementById('selectAllRows');
        if (selectAllCheckbox) {
            // Set checked state based on current row checkboxes
            const rowCheckboxes = document.querySelectorAll('.row-checkbox');
            const allChecked = rowCheckboxes.length > 0 && Array.from(rowCheckboxes).every(cb => cb.checked);
            selectAllCheckbox.checked = allChecked;
            
            selectAllCheckbox.addEventListener('change', (e) => {
                const isChecked = e.target.checked;
                rowCheckboxes.forEach(cb => {
                    cb.checked = isChecked;
                });
            });
        }
        
        // Attach row click handlers
        this.attachRowClickHandlers();
        
        // Update columns popup if it exists
        this.updateColumnsPopup();
        
        // Attach export handlers
        this.attachExportHandlers(results);
        
        // Scroll to results
        resultsPanel.scrollIntoView({ behavior: 'smooth' });
    }
    
    applyFilters() {
        if (!this.originalResults || this.originalResults.length === 0) {
            return;
        }
        
        // Filter results based on current filter values
        let filteredResults = this.originalResults.filter(row => {
            // Check each column filter
            for (const [column, filterValue] of Object.entries(this.currentFilters)) {
                if (!filterValue) continue; // Skip empty filters
                
                const cellValue = row[column];
                if (cellValue === null || cellValue === undefined) {
                    // If filter is set and cell is empty, exclude this row
                    return false;
                }
                
                // Convert to string and check if it contains the filter value (case-insensitive)
                const cellStr = String(cellValue).toLowerCase();
                if (!cellStr.includes(filterValue)) {
                    return false;
                }
            }
            return true;
        });
        
        // Update the table body with filtered results
        const tbody = document.querySelector('#resultsTable tbody');
        if (!tbody) return;
        
        // Clear existing rows
        tbody.innerHTML = '';
        
        // Re-render filtered rows
        const sortedKeys = this.allColumns ? this.allColumns.sort((a, b) => {
            const columnRanks = {
                'ra': 1, 'dec': 2, 'ra_deg': 3, 'dec_deg': 4, 'object': 5, 'date_o': 6, 'observer': 7, 'expo1': 8, 'observat': 9,
                'tele_id': 10, 'filter': 11, 'platetyp': 12, 'country': 13, 'cd_pla': 14, 'sz_pla': 15, 'epoch': 16,
                'size_bytes': 17, 'mtime_iso': 18, 'scan_date': 19, 'scan_time': 20, 'dir_type': 21,
                'bitpix': 22, 'naxis': 23, 'naxis1': 24, 'naxis2': 25, 'bscale': 26, 'bzero': 27, 'multiexp': 28,
                'aperture': 29, 'band': 30, 'focalen': 31, 'sta_pla': 32, 'timesys': 33, 'date_b1': 34, 'date_e1': 35
            };
            const rankA = columnRanks[a.toLowerCase()] || 999;
            const rankB = columnRanks[b.toLowerCase()] || 999;
            if (rankA !== rankB) {
                return rankA - rankB;
            }
            return a.localeCompare(b);
        }) : [];
        
        const formatNumber = (value) => {
            if (value === null || value === undefined || value === '') {
                return '';
            }
            const num = parseFloat(value);
            if (isNaN(num)) {
                return value;
            }
            return num.toFixed(3);
        };
        
        filteredResults.forEach((row, rowIndex) => {
            const fitsFile = row.fits_file || row.rel_path || '';
            const raValue = row.ra || row.ra_deg || '';
            const decValue = row.dec || row.dec_deg || '';
            const escapedFitsFile = fitsFile ? String(fitsFile).replace(/"/g, '&quot;').replace(/'/g, '&#39;') : '';
            
            const rowClass = fitsFile ? 'clickable-row' : '';
            const rowStyle = fitsFile ? 'cursor: pointer;' : '';
            const rowTitle = fitsFile ? 'Click anywhere on this row to view FITS image in Sky View' : '';
            let rowHtml = `<tr class="${rowClass}" style="${rowStyle}" data-fits-file="${escapedFitsFile}" data-ra="${raValue}" data-dec="${decValue}" title="${rowTitle}">`;
            
            rowHtml += `<td class="row-select-cell"><input type="checkbox" class="row-checkbox" data-row-index="${rowIndex}" checked></td>`;
            
            sortedKeys.forEach(key => {
                const value = row[key];
                let displayValue = value !== null && value !== undefined ? value : '';
                if (displayValue !== '' && !isNaN(parseFloat(displayValue)) && isFinite(displayValue)) {
                    displayValue = formatNumber(displayValue);
                }
                const isVisible = this.columnVisibility[key] !== false;
                const displayStyle = isVisible ? '' : 'display: none;';
                rowHtml += `<td data-column="${key}" style="${displayStyle}">${displayValue}</td>`;
            });
            
            rowHtml += '</tr>';
            tbody.insertAdjacentHTML('beforeend', rowHtml);
        });
        
        // Update result count
        const resultCountElement = document.querySelector('#resultsContainer p strong');
        if (resultCountElement) {
            const totalCount = this.originalResults.length;
            const filteredCount = filteredResults.length;
            if (filteredCount < totalCount) {
                resultCountElement.textContent = `Found ${filteredCount} of ${totalCount} result(s)`;
            } else {
                resultCountElement.textContent = `Found ${totalCount} result(s)`;
            }
        }
        
        // Re-attach row click handlers
        this.attachRowClickHandlers();
        
        // Update select-all checkbox
        const selectAllCheckbox = document.getElementById('selectAllRows');
        if (selectAllCheckbox) {
            const rowCheckboxes = document.querySelectorAll('.row-checkbox');
            const allChecked = rowCheckboxes.length > 0 && Array.from(rowCheckboxes).every(cb => cb.checked);
            selectAllCheckbox.checked = allChecked;
            
            // Re-attach select-all handler
            selectAllCheckbox.onchange = null; // Remove old handler
            selectAllCheckbox.addEventListener('change', (e) => {
                const isChecked = e.target.checked;
                rowCheckboxes.forEach(cb => {
                    cb.checked = isChecked;
                });
            });
        }
    }
    
    attachRowClickHandlers() {
        const resultsContainer = document.getElementById('resultsContainer');
        if (!resultsContainer) return;
        
        const self = this;
        
        // Remove any existing click handler to avoid duplicates
        if (this._resultsContainerClickHandler) {
            resultsContainer.removeEventListener('click', this._resultsContainerClickHandler);
        }
        
        // Create a named function for the click handler
        this._resultsContainerClickHandler = function(e) {
            // Don't trigger on checkbox clicks or filter inputs
            if (e.target.type === 'checkbox' || e.target.closest('input[type="checkbox"]') || 
                e.target.classList.contains('column-filter') || e.target.closest('.column-filter') ||
                e.target.closest('.filter-row')) {
                return;
            }
            
            // Find the clicked row (tr element)
            const row = e.target.closest('tr.clickable-row');
            
            if (row) {
                e.preventDefault();
                e.stopPropagation();
                
                const fitsFile = row.getAttribute('data-fits-file');
                const raStr = row.getAttribute('data-ra') || '';
                const decStr = row.getAttribute('data-dec') || '';
                const ra = raStr && raStr !== '' && !isNaN(parseFloat(raStr)) ? parseFloat(raStr) : null;
                const dec = decStr && decStr !== '' && !isNaN(parseFloat(decStr)) ? parseFloat(decStr) : null;
                
                if (fitsFile && fitsFile !== '') {
                    self.loadFITSImage(fitsFile, ra, dec);
                }
            } else {
                // Also check for direct FITS file cell clicks (backup)
                const cell = e.target.closest('.fits-file-cell');
                if (cell) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    const fitsFile = cell.getAttribute('data-fits-file');
                    const raStr = cell.getAttribute('data-ra') || '';
                    const decStr = cell.getAttribute('data-dec') || '';
                    const ra = raStr && raStr !== '' && !isNaN(parseFloat(raStr)) ? parseFloat(raStr) : null;
                    const dec = decStr && decStr !== '' && !isNaN(parseFloat(decStr)) ? parseFloat(decStr) : null;
                    
                    if (fitsFile && fitsFile !== '') {
                        self.loadFITSImage(fitsFile, ra, dec);
                    }
                }
            }
        };
        
        // Attach click handler
        resultsContainer.addEventListener('click', this._resultsContainerClickHandler);
    }
    
    async loadFITSImage(fitsFile, ra, dec) {
        if (!this.aladinViewer) {
            alert('Sky View is not available. Please refresh the page.');
            return;
        }
        
        try {
            // Construct FITS file URL
            const fitsUrl = `/api/fits/${this.currentDataset}/${encodeURIComponent(fitsFile)}`;
            
            // Load FITS image in Aladin viewer
            await this.aladinViewer.loadFITS(fitsUrl, ra, dec, 0.1);
        } catch (error) {
            console.error('Error loading FITS image:', error);
            alert('Failed to load FITS image: ' + error.message);
        }
    }
    
    updateColumnsPopup() {
        const checkboxList = document.getElementById('columnsCheckboxList');
        if (!checkboxList || this.allColumns.length === 0) return;
        
        // Column ranking for sorting (same as in displayResults)
        const columnRanks = {
            'ra': 1, 'dec': 2, 'ra_deg': 3, 'dec_deg': 4, 'object': 5, 'date_o': 6, 'observer': 7, 'expo1': 8, 'observat': 9,
            'tele_id': 10, 'filter': 11, 'platetyp': 12, 'country': 13, 'cd_pla': 14, 'sz_pla': 15, 'epoch': 16,
            'size_bytes': 17, 'mtime_iso': 18, 'scan_date': 19, 'scan_time': 20, 'dir_type': 21,
            'bitpix': 22, 'naxis': 23, 'naxis1': 24, 'naxis2': 25, 'bscale': 26, 'bzero': 27, 'multiexp': 28,
            'aperture': 29, 'band': 30, 'focalen': 31, 'sta_pla': 32, 'timesys': 33, 'date_b1': 34, 'date_e1': 35
        };
        
        // Sort columns by rank
        const sortedColumns = [...this.allColumns].sort((a, b) => {
            const rankA = columnRanks[a.toLowerCase()] || 999;
            const rankB = columnRanks[b.toLowerCase()] || 999;
            if (rankA !== rankB) {
                return rankA - rankB;
            }
            return a.localeCompare(b);
        });
        
        let html = '';
        sortedColumns.forEach(column => {
            const isVisible = this.columnVisibility[column] !== false;
            html += `
                <div class="column-checkbox-item">
                    <label>
                        <input type="checkbox" data-column="${column}" ${isVisible ? 'checked' : ''} />
                        <span>${column}</span>
                    </label>
                </div>
            `;
        });
        
        checkboxList.innerHTML = html;
        
        // Attach event listeners to checkboxes
        checkboxList.querySelectorAll('input[type="checkbox"]').forEach(checkbox => {
            checkbox.addEventListener('change', (e) => {
                const column = e.target.dataset.column;
                this.columnVisibility[column] = e.target.checked;
                this.updateTableVisibility();
            });
        });
    }
    
    updateTableVisibility() {
        const table = document.getElementById('resultsTable');
        if (!table) return;
        
        // Update header visibility (both header row and filter row)
        const headers = table.querySelectorAll('thead th');
        headers.forEach(th => {
            const column = th.dataset.column;
            if (column && this.columnVisibility[column] === false) {
                th.style.display = 'none';
            } else {
                th.style.display = '';
            }
        });
        
        // Update filter input visibility
        const filterInputs = table.querySelectorAll('.column-filter');
        filterInputs.forEach(input => {
            const column = input.getAttribute('data-column');
            if (column && this.columnVisibility[column] === false) {
                input.closest('th').style.display = 'none';
            } else {
                input.closest('th').style.display = '';
            }
        });
        
        // Update cell visibility
        const rows = table.querySelectorAll('tbody tr');
        rows.forEach(row => {
            const cells = row.querySelectorAll('td');
            cells.forEach(td => {
                const column = td.dataset.column;
                if (column && this.columnVisibility[column] === false) {
                    td.style.display = 'none';
                } else {
                    td.style.display = '';
                }
            });
        });
    }
    
    attachExportHandlers(results) {
        const exportCSV = document.getElementById('exportCSV');
        const exportVOTable = document.getElementById('exportVOTable');
        const exportTOPCAT = document.getElementById('exportTOPCAT');
        
        if (exportCSV) {
            exportCSV.addEventListener('click', () => {
                this.exportResults(results, 'csv');
            });
        }
        
        if (exportVOTable) {
            exportVOTable.addEventListener('click', () => {
                this.exportResults(results, 'votable');
            });
        }
        
        if (exportTOPCAT) {
            exportTOPCAT.addEventListener('click', () => {
                this.exportResults(results, 'topcat');
            });
        }
    }
    
    exportResults(results, format) {
        // Get selected rows only
        const selectedCheckboxes = document.querySelectorAll('.row-checkbox:checked');
        const selectedIndices = Array.from(selectedCheckboxes).map(cb => parseInt(cb.dataset.rowIndex));
        const selectedResults = selectedIndices.map(idx => results[idx]).filter(r => r !== undefined);
        const dataToExport = selectedResults.length > 0 ? selectedResults : results;
        
        if (format === 'csv') {
            this.exportToCSV(dataToExport);
        } else if (format === 'votable') {
            this.exportToVOTable(dataToExport);
        } else if (format === 'topcat') {
            this.exportToVOTable(dataToExport); // TOPCAT uses VOTable format
        }
    }
    
    exportToCSV(results) {
        if (!results || results.length === 0) {
            alert('No results to export');
            return;
        }
        
        const columns = Object.keys(results[0]);
        const visibleColumns = columns.filter(col => this.columnVisibility[col] !== false);
        
        // CSV header
        let csv = visibleColumns.join(',') + '\n';
        
        // CSV rows
        results.forEach(row => {
            const values = visibleColumns.map(col => {
                const value = row[col];
                // Escape quotes and wrap in quotes if contains comma or quote
                if (value === null || value === undefined) return '';
                const str = String(value);
                if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                    return '"' + str.replace(/"/g, '""') + '"';
                }
                return str;
            });
            csv += values.join(',') + '\n';
        });
        
        // Download
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `query_results_${Date.now()}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
    }
    
    exportToVOTable(results) {
        if (!results || results.length === 0) {
            alert('No results to export');
            return;
        }
        
        const columns = Object.keys(results[0]);
        const visibleColumns = columns.filter(col => this.columnVisibility[col] !== false);
        
        // VOTable XML
        let xml = '<?xml version="1.0"?>\n';
        xml += '<VOTABLE version="1.4" xmlns="http://www.ivoa.net/xml/VOTable/v1.4">\n';
        xml += '  <RESOURCE>\n';
        xml += '    <TABLE>\n';
        
        // Field definitions
        visibleColumns.forEach(col => {
            const sampleValue = results[0][col];
            let datatype = 'char';
            let arraysize = '*';
            
            if (typeof sampleValue === 'number') {
                if (Number.isInteger(sampleValue)) {
                    datatype = 'int';
                } else {
                    datatype = 'double';
                }
                arraysize = undefined;
            }
            
            xml += `      <FIELD name="${col}" datatype="${datatype}"${arraysize ? ` arraysize="${arraysize}"` : ''} />\n`;
        });
        
        // Data rows
        xml += '      <DATA>\n';
        xml += '        <TABLEDATA>\n';
        results.forEach(row => {
            xml += '          <TR>\n';
            visibleColumns.forEach(col => {
                const value = row[col];
                const escapedValue = value !== null && value !== undefined ? String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
                xml += `            <TD>${escapedValue}</TD>\n`;
            });
            xml += '          </TR>\n';
        });
        xml += '        </TABLEDATA>\n';
        xml += '      </DATA>\n';
        xml += '    </TABLE>\n';
        xml += '  </RESOURCE>\n';
        xml += '</VOTABLE>\n';
        
        // Download
        const blob = new Blob([xml], { type: 'application/xml' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `query_results_${Date.now()}.xml`;
        a.click();
        window.URL.revokeObjectURL(url);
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

