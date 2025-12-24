/**
 * Query Handler for ALMA-like query interface
 */
class QueryHandler {
    constructor() {
        this.aladinViewer = null;
        this.nameResolver = new NameResolver();
        this.tapClient = new TAPClient();
        this.currentDataset = null;
        this.columnVisibility = {}; // Store column visibility state
        this.allColumns = []; // Store all available columns
        this.logger = typeof webportalLogger !== 'undefined' ? webportalLogger : null;
        if (this.logger) {
            this.logger.info('QUERY_HANDLER', 'QueryHandler initialized');
        }
        this.init();
    }
    
    async init() {
        // Get dataset from URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        this.currentDataset = urlParams.get('dataset') || 'legacy_plate';
        
        // Initialize Aladin Lite (wait for A to be available)
        this.aladinViewer = new AladinViewer('aladinContainer');
        
        // Wait for Aladin Lite to load and initialize
        const initAladin = async () => {
            try {
                // Wait for A to be defined
                let attempts = 0;
                const maxAttempts = 50; // 5 seconds max
                while (typeof A === 'undefined' && attempts < maxAttempts) {
                    await new Promise(resolve => setTimeout(resolve, 100));
                    attempts++;
                }
                
                if (typeof A === 'undefined') {
                    // Aladin Lite (A) not available after waiting. Continuing without viewer.
                    return;
                }
                
                // Initialize Aladin viewer (async)
                // Note: CORS warnings for survey properties are expected and non-critical
                // Aladin Lite handles these gracefully by falling back to working URLs
                await this.aladinViewer.init(1.0, "0 0");
                // Aladin Lite viewer initialized successfully
                
                // Suppress CORS warnings and non-critical errors in console (they're handled by Aladin Lite)
                const originalError = console.error;
                const originalWarn = console.warn;
                
                console.error = function(...args) {
                    const message = args.join(' ');
                    // Filter out CORS warnings for Aladin Lite survey properties
                    if (message.includes('CORS') && (
                        message.includes('irsa.ipac.caltech.edu') ||
                        message.includes('Access-Control-Allow-Origin') ||
                        message.includes('blocked by CORS policy')
                    )) {
                        // Suppress CORS warnings - Aladin Lite handles these gracefully
                        return;
                    }
                    // Filter out network errors for Aladin Lite survey properties (CORS-related)
                    if (message.includes('irsa.ipac.caltech.edu') && (
                        message.includes('ERR_FAILED') ||
                        message.includes('net::') ||
                        message.includes('Failed to fetch') ||
                        message.includes('properties')
                    )) {
                        // Suppress network errors for survey properties - Aladin Lite falls back to other CDNs
                        return;
                    }
                    // Filter out WebGL mipmap warnings (non-critical GPU warnings)
                    if (message.includes('GL_INVALID_OPERATION') || 
                        message.includes('glGenerateMipmap') ||
                        message.includes('WebGL-') ||
                        message.includes('Texture format does not support mipmap')) {
                        // Suppress WebGL warnings - they're non-critical GPU driver messages
                        return;
                    }
                    originalError.apply(console, args);
                };
                
                console.warn = function(...args) {
                    const message = args.join(' ');
                    // Filter out CORS warnings
                    if (message.includes('CORS') || message.includes('Access-Control-Allow-Origin')) {
                        return;
                    }
                    // Filter out network errors for Aladin Lite survey properties
                    if (message.includes('irsa.ipac.caltech.edu') && (
                        message.includes('ERR_FAILED') ||
                        message.includes('net::') ||
                        message.includes('Failed to fetch')
                    )) {
                        return;
                    }
                    // Filter out WebGL warnings
                    if (message.includes('GL_INVALID_OPERATION') || 
                        message.includes('glGenerateMipmap') ||
                        message.includes('WebGL-') ||
                        message.includes('Texture format does not support mipmap')) {
                        return;
                    }
                    // Filter out Aladin Lite API compatibility warnings
                    if (message.includes('setView is not a function') && message.includes('circle')) {
                        // This is expected - A.circle() may not work in all Aladin Lite versions
                        return;
                    }
                    originalWarn.apply(console, args);
                };
            } catch (error) {
                console.error('Error initializing Aladin Lite:', error);
                // Continue without Aladin Lite - user can still use the query interface
            }
        };
        
        // Start initialization
        initAladin();
        
        // Attach event listeners
        this.attachEventListeners();
        
        // Initialize position table visibility based on current selection
        const selectedPositionType = document.querySelector('input[name="positionType"]:checked')?.value;
        if (selectedPositionType) {
            this.handlePositionTypeChange(selectedPositionType);
        } else {
            // If no radio is checked, check if table should be visible by default
            const positionTable = document.getElementById('positionTable');
            if (positionTable && !positionTable.classList.contains('hidden')) {
                // Table is visible in HTML, so it's meant to be shown
                // Just ensure radius input is hidden if it exists
                const coneRadiusInput = document.getElementById('coneRadiusInput');
                if (coneRadiusInput) {
                    coneRadiusInput.classList.add('hidden');
                }
            }
        }
    }
    
    attachEventListeners() {
        // Name resolver button
        const resolveBtn = document.getElementById('resolveBtn');
        if (resolveBtn) {
            resolveBtn.addEventListener('click', () => this.handleNameResolve());
        }
        
        // Position type radio buttons
        document.querySelectorAll('input[name="positionType"]').forEach(radio => {
            radio.addEventListener('change', (e) => this.handlePositionTypeChange(e.target.value));
        });
        
        // Query service radio buttons
        document.querySelectorAll('input[name="queryService"]').forEach(radio => {
            radio.addEventListener('change', (e) => this.handleQueryServiceChange(e.target.value));
        });
        
        // Submit query button
        const submitBtn = document.getElementById('submitQuery');
        if (submitBtn) {
            submitBtn.addEventListener('click', () => this.handleSubmitQuery());
        }
        
        // Reset button
        const resetBtn = document.getElementById('resetQuery');
        if (resetBtn) {
            resetBtn.addEventListener('click', () => this.handleReset());
        }
        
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
        
        // Enter key on source name input
        const sourceNameInput = document.getElementById('sourceName');
        if (sourceNameInput) {
            sourceNameInput.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.handleNameResolve();
                }
            });
        }
        
        // Update visualization when position inputs change
        const positionInputs = ['centerRA', 'centerDec', 'rangeRA', 'rangeDec', 'radius', 'radiusUnit'];
        positionInputs.forEach(id => {
            const input = document.getElementById(id);
            if (input) {
                input.addEventListener('input', () => this.updateAladinVisualization());
                input.addEventListener('change', () => {
                    this.updateAladinVisualization();
                    // Update placeholder when unit changes
                    if (id === 'radiusUnit') {
                        this.updateRadiusPlaceholder();
                    }
                });
            }
        });
    }
    
    async handleNameResolve() {
        const sourceNameInput = document.getElementById('sourceName');
        const name = sourceNameInput.value.trim();
        
        if (this.logger) {
            this.logger.interaction('CLICK', 'resolveBtn', { sourceName: name });
        }
        
        if (!name) {
            if (this.logger) {
                this.logger.warn('NAME_RESOLVE', 'Empty source name provided');
            }
            alert('Please enter an object name');
            return;
        }
        
        const startTime = Date.now();
        if (this.logger) {
            this.logger.info('NAME_RESOLVE', `Resolving source name: ${name}`);
        }
        
        try {
            const result = await this.nameResolver.resolve(name);
            const duration = Date.now() - startTime;
            
            if (this.logger) {
                this.logger.info('NAME_RESOLVE', `Name resolution completed: ${name}`, {
                    success: result.success,
                    ra: result.ra,
                    dec: result.dec,
                    duration: duration,
                    resolver: result.resolver
                });
            }
            
            this.nameResolver.displayResolvedInfo('resolvedCoords', result);
            
            if (result.success && result.ra !== null && result.dec !== null) {
                // Update position inputs
                document.getElementById('centerRA').value = result.ra;
                document.getElementById('centerDec').value = result.dec;
                
                // Center Aladin on resolved coordinates
                this.aladinViewer.setTarget(result.ra, result.dec);
                this.aladinViewer.setFov(0.1);
                
                // Switch to cone search
                document.querySelector('input[name="positionType"][value="cone"]').checked = true;
                this.handlePositionTypeChange('cone');
                
                // Set default radius if not already set (1 arcmin = 1/60 deg)
                const radiusInput = document.getElementById('radius');
                const radiusUnitSelect = document.getElementById('radiusUnit');
                if (radiusInput && !radiusInput.value) {
                    // Default is 1 arcmin = 1/60 deg (since deg is the default unit)
                    radiusInput.value = 1/60; // Default 1 arcmin in degrees
                }
                if (radiusUnitSelect) {
                    radiusUnitSelect.value = 'deg'; // Ensure deg is selected
                }
            } else {
                if (this.logger) {
                    this.logger.warn('NAME_RESOLVE', `Name resolution failed for: ${name}`, result);
                }
            }
        } catch (error) {
            if (this.logger) {
                this.logger.error('NAME_RESOLVE', `Name resolution error for: ${name}`, null, error);
            }
            throw error;
        }
    }
    
    handlePositionTypeChange(positionType) {
        const positionTable = document.getElementById('positionTable');
        const coneRadiusInput = document.getElementById('coneRadiusInput');
        const rangeRow = document.getElementById('rangeRow');
        const radiusRow = document.getElementById('radiusRow');
        
        // Hide position table for "none"
        if (positionType === 'none') {
            if (positionTable) positionTable.classList.add('hidden');
            if (coneRadiusInput) coneRadiusInput.classList.add('hidden');
            if (rangeRow) rangeRow.classList.add('hidden');
            if (radiusRow) radiusRow.classList.add('hidden');
        } else {
            // Show table for all other position types
            if (positionTable) positionTable.classList.remove('hidden');
            
            if (positionType === 'cone') {
                // Show radius input and radius row for cone search
                if (coneRadiusInput) {
                    coneRadiusInput.classList.remove('hidden');
                }
                if (rangeRow) {
                    rangeRow.classList.add('hidden');
                }
                if (radiusRow) {
                    radiusRow.classList.remove('hidden');
                }
            } else {
                // Show range row for rectangle and other types
                if (coneRadiusInput) {
                    coneRadiusInput.classList.add('hidden');
                }
                if (rangeRow) {
                    rangeRow.classList.remove('hidden');
                }
                if (radiusRow) {
                    radiusRow.classList.add('hidden');
                }
            }
        }
        
        // Update Aladin visualization
        this.updateAladinVisualization();
    }
    
    updateRadiusPlaceholder() {
        const radiusInput = document.getElementById('radius');
        const radiusUnitSelect = document.getElementById('radiusUnit');
        if (radiusInput && radiusUnitSelect) {
            const unit = radiusUnitSelect.value;
            radiusInput.placeholder = unit === 'deg' ? 'deg' : 'arcsec';
        }
    }
    
    updateAladinVisualization() {
        const positionType = document.querySelector('input[name="positionType"]:checked').value;
        
        // Remove existing overlays
        if (this.aladinViewer && this.aladinViewer.aladin) {
            try {
                this.aladinViewer.aladin.removeAllOverlays();
            } catch (e) {
                // Ignore errors
            }
        }
        
        if (positionType === 'cone') {
            const ra = parseFloat(document.getElementById('centerRA').value);
            const dec = parseFloat(document.getElementById('centerDec').value);
            const radius = parseFloat(document.getElementById('radius').value);
            const radiusUnit = document.getElementById('radiusUnit').value;
            
            if (!isNaN(ra) && !isNaN(dec) && !isNaN(radius)) {
                this.aladinViewer.setTarget(ra, dec);
                // Convert radius to degrees for FOV
                let radiusDeg = radius;
                if (radiusUnit === 'arcsec') {
                    radiusDeg = radius / 3600.0; // Convert arcsec to deg
                }
                this.aladinViewer.setFov(radiusDeg * 2.5); // Show area slightly larger than radius
                // Draw cone with radius in arcsec (for visualization)
                const radiusArcsec = radiusUnit === 'deg' ? radius * 3600 : radius;
                this.aladinViewer.drawCone(ra, dec, radiusArcsec);
            }
        } else if (positionType === 'rectangle') {
            const centerRA = parseFloat(document.getElementById('centerRA').value);
            const centerDec = parseFloat(document.getElementById('centerDec').value);
            const rangeRA = parseFloat(document.getElementById('rangeRA').value);
            const rangeDec = parseFloat(document.getElementById('rangeDec').value);
            
            if (!isNaN(centerRA) && !isNaN(centerDec) && !isNaN(rangeRA) && !isNaN(rangeDec)) {
                // For rectangle, treat Range as half-widths
                const minRA = centerRA - rangeRA / 2;
                const maxRA = centerRA + rangeRA / 2;
                const minDec = centerDec - rangeDec / 2;
                const maxDec = centerDec + rangeDec / 2;
                
                this.aladinViewer.setTarget(centerRA, centerDec);
                this.aladinViewer.setFov(Math.max(rangeRA, rangeDec) * 1.2);
                this.aladinViewer.drawRectangle(minRA, minDec, maxRA, maxDec);
            }
        }
    }
    
    getQueryData() {
        const positionType = document.querySelector('input[name="positionType"]:checked').value;
        
        const queryData = {
            position_type: positionType,
            year_min: document.getElementById('yearMin').value || null,
            year_max: document.getElementById('yearMax').value || null
        };
        
        if (positionType === 'cone') {
            // For Cone search, use the same center coordinates for both RA and DEC
            const centerRA = parseFloat(document.getElementById('centerRA').value) || null;
            const centerDec = parseFloat(document.getElementById('centerDec').value) || null;
            
            // Use RA center for both RA and DEC (as requested)
            queryData.center_ra = centerRA;
            queryData.center_dec = centerRA !== null ? centerRA : centerDec; // Use RA if available, otherwise DEC
            
            // If DEC is provided separately, use it; otherwise use the same as RA
            if (centerDec !== null && !isNaN(centerDec)) {
                queryData.center_dec = centerDec;
            } else if (centerRA !== null && !isNaN(centerRA)) {
                // Use RA value for DEC as well when DEC is not provided
                queryData.center_dec = centerRA;
            }
            
            const radius = parseFloat(document.getElementById('radius').value);
            const radiusUnit = document.getElementById('radiusUnit').value;
            
            // Convert to arcsec (backend expects arcsec)
            if (!isNaN(radius)) {
                if (radiusUnit === 'deg') {
                    queryData.radius_arcsec = radius * 3600; // Convert deg to arcsec
                } else {
                    queryData.radius_arcsec = radius; // Already in arcsec
                }
            } else {
                queryData.radius_arcsec = null;
            }
        } else if (positionType === 'rectangle') {
            const centerRAEl = document.getElementById('centerRA');
            const centerDecEl = document.getElementById('centerDec');
            const rangeRAEl = document.getElementById('rangeRA');
            const rangeDecEl = document.getElementById('rangeDec');
            
            const centerRA = centerRAEl ? parseFloat(centerRAEl.value) : NaN;
            const centerDec = centerDecEl ? parseFloat(centerDecEl.value) : NaN;
            const rangeRA = rangeRAEl ? parseFloat(rangeRAEl.value) : NaN;
            const rangeDec = rangeDecEl ? parseFloat(rangeDecEl.value) : NaN;
            
            // Convert center + range to min/max
            // Only set values if they are valid numbers
            if (!isNaN(centerRA) && !isNaN(rangeRA) && centerRAEl.value.trim() !== '' && rangeRAEl.value.trim() !== '') {
                queryData.min_ra = centerRA - rangeRA / 2;
                queryData.max_ra = centerRA + rangeRA / 2;
            }
            
            if (!isNaN(centerDec) && !isNaN(rangeDec) && centerDecEl.value.trim() !== '' && rangeDecEl.value.trim() !== '') {
                queryData.min_dec = centerDec - rangeDec / 2;
                queryData.max_dec = centerDec + rangeDec / 2;
            }
            
            // Only warn if RA is set but DEC is not (or vice versa)
            const hasRA = !isNaN(queryData.min_ra) && !isNaN(queryData.max_ra);
            const hasDEC = !isNaN(queryData.min_dec) && !isNaN(queryData.max_dec);
            
            // Note: Partial constraints are handled gracefully by the backend
        }
        
        return queryData;
    }
    
    handleQueryServiceChange(service) {
        const sqlQueryGroup = document.getElementById('sqlQueryGroup');
        const positionGroup = document.querySelector('.form-group label')?.textContent.includes('Position') 
            ? document.querySelector('.form-group label').closest('.form-group')
            : document.querySelectorAll('.form-group')[1];
        
        if (service === 'tap') {
            if (sqlQueryGroup) sqlQueryGroup.classList.remove('hidden');
            if (positionGroup) positionGroup.style.display = 'none';
        } else {
            if (sqlQueryGroup) sqlQueryGroup.classList.add('hidden');
            if (positionGroup) positionGroup.style.display = '';
        }
    }
    
    async handleSubmitQuery() {
        const queryService = document.querySelector('input[name="queryService"]:checked')?.value || 'dataset';
        
        if (this.logger) {
            this.logger.interaction('CLICK', 'submitQuery', { queryService: queryService });
        }
        
        if (queryService === 'tap') {
            await this.handleTAPQuery();
        } else {
            await this.handleDatasetQuery();
        }
    }
    
    async handleDatasetQuery() {
        const queryData = this.getQueryData();
        
        if (this.logger) {
            this.logger.query('DATASET_QUERY', queryData);
        }
        
        const startTime = Date.now();
        const url = `/api/query/${this.currentDataset}`;
        
        try {
            const response = await fetch(url, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(queryData)
            });
            
            const duration = Date.now() - startTime;
            const responseData = await response.json();
            
            if (this.logger) {
                this.logger.apiCall('POST', url, queryData, responseData, response.status, duration);
            }
            
            if (!response.ok) {
                throw new Error(`Query failed: ${response.statusText}`);
            }
            
            if (responseData.success) {
                if (this.logger) {
                    this.logger.query('DATASET_QUERY', queryData, responseData.results);
                }
                this.displayResults(responseData.results, responseData.count);
                this.visualizeResultsInAladin(responseData.results);
            } else {
                if (this.logger) {
                    this.logger.query('DATASET_QUERY', queryData, null, new Error(responseData.error || 'Unknown error'));
                }
                alert(`Query error: ${responseData.error || 'Unknown error'}`);
            }
        } catch (error) {
            const duration = Date.now() - startTime;
            if (this.logger) {
                this.logger.query('DATASET_QUERY', queryData, null, error);
                this.logger.apiCall('POST', url, queryData, null, null, duration);
            }
            // Query error (logged via logger)
            alert(`Error: ${error.message}`);
        }
    }
    
    async handleTAPQuery() {
        const adqlQuery = document.getElementById('sqlQuery').value.trim();
        
        if (!adqlQuery) {
            if (this.logger) {
                this.logger.warn('TAP_QUERY', 'Empty ADQL query provided');
            }
            alert('Please enter an ADQL query');
            return;
        }
        
        if (this.logger) {
            this.logger.query('TAP_QUERY', { adqlQuery: adqlQuery });
        }
        
        const startTime = Date.now();
        
        try {
            const result = await this.tapClient.query(adqlQuery, 'json');
            const duration = Date.now() - startTime;
            
            // TAP returns data in different formats
            let results = [];
            let count = 0;
            
            if (result.data) {
                // TAP JSON format with data array
                results = result.data;
                count = result.data.length;
            } else if (Array.isArray(result)) {
                results = result;
                count = result.length;
            } else if (result.results) {
                results = result.results;
                count = result.count || results.length;
            } else {
                results = [result];
                count = 1;
            }
            
            if (this.logger) {
                this.logger.query('TAP_QUERY', { adqlQuery: adqlQuery }, results);
                this.logger.info('TAP_QUERY', `TAP query completed`, {
                    resultCount: count,
                    duration: duration
                });
            }
            
            this.displayResults(results, count);
            this.visualizeResultsInAladin(results);
        } catch (error) {
            const duration = Date.now() - startTime;
            if (this.logger) {
                this.logger.query('TAP_QUERY', { adqlQuery: adqlQuery }, null, error);
                this.logger.error('TAP_QUERY', `TAP query error after ${duration}ms`, null, error);
            }
            // TAP query error (logged via logger)
            alert(`TAP Query Error: ${error.message}`);
        }
    }
    
    visualizeResultsInAladin(results) {
        if (!results || results.length === 0 || !this.aladinViewer || !this.aladinViewer.aladin) {
            return;
        }
        
        // Clear existing overlays
        try {
            this.aladinViewer.aladin.removeAllOverlays();
        } catch (e) {
            // Ignore
        }
        
        // Try to find RA/Dec columns (case-insensitive)
        const firstResult = results[0];
        const raKey = Object.keys(firstResult).find(k => 
            k.toLowerCase().includes('ra') && 
            (k.toLowerCase().includes('center') || k.toLowerCase().includes('ra'))
        );
        const decKey = Object.keys(firstResult).find(k => 
            k.toLowerCase().includes('dec') && 
            (k.toLowerCase().includes('center') || k.toLowerCase().includes('dec'))
        );
        
        if (!raKey || !decKey) {
            // Could not find RA/Dec columns in results (non-critical)
            return;
        }
        
        // Extract coordinates and add markers
        const coordinates = [];
        results.forEach((row, index) => {
            const ra = parseFloat(row[raKey]);
            const dec = parseFloat(row[decKey]);
            
            if (!isNaN(ra) && !isNaN(dec)) {
                coordinates.push({ ra, dec, index });
                
                // Add marker for each result (skip for now - Aladin Lite v3 marker API is different)
                // TODO: Implement proper marker visualization for v3
                // For now, we'll just center on the results without individual markers
                // try {
                //     await this.aladinViewer.addMarker(ra, dec, `Result ${index + 1}`);
                // } catch (e) {
                //     console.warn('Could not add marker:', e);
                // }
            }
        });
        
        // Center Aladin on results if we have coordinates
        if (coordinates.length > 0) {
            const avgRA = coordinates.reduce((sum, c) => sum + c.ra, 0) / coordinates.length;
            const avgDec = coordinates.reduce((sum, c) => sum + c.dec, 0) / coordinates.length;
            
            this.aladinViewer.setTarget(avgRA, avgDec);
            
            // Calculate appropriate FOV
            if (coordinates.length > 1) {
                const ras = coordinates.map(c => c.ra);
                const decs = coordinates.map(c => c.dec);
                const raRange = Math.max(...ras) - Math.min(...ras);
                const decRange = Math.max(...decs) - Math.min(...decs);
                const maxRange = Math.max(raRange, decRange);
                const fov = Math.max(0.1, maxRange * 1.5); // Add 50% padding
                this.aladinViewer.setFov(fov);
            } else {
                this.aladinViewer.setFov(0.1);
            }
        }
    }
    
    displayResults(results, count) {
        if (this.logger) {
            this.logger.info('DISPLAY_RESULTS', `Displaying ${count} results`, {
                resultCount: count,
                columnCount: results.length > 0 ? Object.keys(results[0]).length : 0,
                sampleColumns: results.length > 0 ? Object.keys(results[0]).slice(0, 10) : []
            });
        }
        const resultsPanel = document.getElementById('resultsPanel');
        const resultsContainer = document.getElementById('resultsContainer');
        
        if (!resultsPanel || !resultsContainer) return;
        
        resultsPanel.classList.remove('hidden');
        
        if (!results || results.length === 0) {
            resultsContainer.innerHTML = '<p style="padding: 2rem; text-align: center; color: #666;">No results found.</p>';
            return;
        }
        
        // Column ranking (lower number = higher priority, shown first)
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
        const hiddenColumns = ['id', 'dec_str', 'ra_str', 'rel_path', 'hdr_json', 'sha256', 'ra_deg', 'dec_deg'];
        const displayKeys = allKeys.filter(key => !hiddenColumns.includes(key.toLowerCase()));
        
        // Store all columns for column visibility management
        this.allColumns = displayKeys;
        
        // Initialize column visibility (all visible by default if not set)
        displayKeys.forEach(key => {
            if (this.columnVisibility[key] === undefined) {
                this.columnVisibility[key] = true;
            }
        });
        
        // Sort display keys by rank (unranked columns go to the end)
        const sortedKeys = displayKeys.sort((a, b) => {
            const rankA = columnRanks[a.toLowerCase()] || 999;
            const rankB = columnRanks[b.toLowerCase()] || 999;
            if (rankA !== rankB) {
                return rankA - rankB;
            }
            // If same rank, sort alphabetically
            return a.localeCompare(b);
        });
        
        // Create results table with horizontal scroll wrapper
        // Render all columns but use CSS to hide/show based on visibility
        let html = `<p style="margin-bottom: 1rem; color: #666; font-size: 0.9rem;"><strong>Found ${count} result(s)</strong></p>`;
        html += '<div class="results-table-wrapper">';
        html += '<table class="results-table" id="resultsTable"><thead><tr>';
        
        // Header row with select-all checkbox (checked by default)
        html += '<th class="row-select-header"><input type="checkbox" id="selectAllRows" title="Select all rows" checked></th>';
        sortedKeys.forEach(key => {
            const isVisible = this.columnVisibility[key] !== false;
            const displayStyle = isVisible ? '' : 'display: none;';
            const displayName = columnDisplayNames[key] || key;
            html += `<th data-column="${key}" style="${displayStyle}">${displayName}</th>`;
        });
        html += '</tr></thead><tbody>';
        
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
            
            // First row attributes logged via logger if needed
            // Row checkbox (checked by default)
            html += `<td class="row-select-cell"><input type="checkbox" class="row-checkbox" data-row-index="${rowIndex}" checked></td>`;
            sortedKeys.forEach(key => {
                const value = row[key];
                let displayValue = value !== null && value !== undefined ? value : '';
                // Format numbers to 3 decimal places
                if (displayValue !== '' && !isNaN(parseFloat(displayValue)) && isFinite(displayValue)) {
                    displayValue = formatNumber(displayValue);
                }
                const isVisible = this.columnVisibility[key] !== false;
                const displayStyle = isVisible ? '' : 'display: none;';
                
                // Make fits_file column visually distinct
                if (key.toLowerCase() === 'fits_file' && displayValue) {
                    const combinedStyle = displayStyle ? `${displayStyle} color: #4a90e2; text-decoration: underline; font-weight: 500;` : 'color: #4a90e2; text-decoration: underline; font-weight: 500;';
                    html += `<td data-column="${key}" style="${combinedStyle}" class="fits-file-cell" data-fits-file="${escapedFitsFile}" data-ra="${raValue}" data-dec="${decValue}">${displayValue}</td>`;
                } else {
                    html += `<td data-column="${key}" style="${displayStyle}">${displayValue}</td>`;
                }
            });
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        html += '</div>';
        resultsContainer.innerHTML = html;
        
        // Debug: Verify clickable rows were created
        const clickableRows = document.querySelectorAll('tr.clickable-row');
        // Created clickable rows (logged via logger if needed)
        if (clickableRows.length > 0) {
            const firstRow = clickableRows[0];
            // First clickable row attributes (logged via logger if needed)
        }
        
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
        
        // Attach row click handlers - make entire rows clickable to load FITS images
        // Use a single event listener on the results container for better performance
        // Note: resultsContainer is already declared above, so we reuse it
        if (resultsContainer) {
            // Store reference to 'this' for use in event handler
            const self = this;
            
            // Remove any existing click handler to avoid duplicates
            // We'll use a named function so we can remove it
            if (this._resultsContainerClickHandler) {
                resultsContainer.removeEventListener('click', this._resultsContainerClickHandler);
            }
            
            // Create a named function for the click handler
            this._resultsContainerClickHandler = function(e) {
                if (self.logger) {
                    self.logger.debug('ROW_CLICK', 'Results container clicked', {
                        target: e.target.tagName,
                        targetClass: e.target.className,
                        targetType: e.target.type
                    });
                }
                
                // Results container clicked (logged via logger)
                
                // Don't trigger on checkbox clicks
                if (e.target.type === 'checkbox' || e.target.closest('input[type="checkbox"]')) {
                    if (self.logger) {
                        self.logger.debug('ROW_CLICK', 'Checkbox click ignored');
                    }
                    // Checkbox click ignored
                    return;
                }
                
                // Find the clicked row (tr element)
                const row = e.target.closest('tr.clickable-row');
                
                if (row) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    // Get FITS file and coordinates from row data attributes
                    const fitsFile = row.getAttribute('data-fits-file');
                    const raStr = row.getAttribute('data-ra') || '';
                    const decStr = row.getAttribute('data-dec') || '';
                    const ra = raStr && raStr !== '' && !isNaN(parseFloat(raStr)) ? parseFloat(raStr) : null;
                    const dec = decStr && decStr !== '' && !isNaN(parseFloat(decStr)) ? parseFloat(decStr) : null;
                    
                    if (self.logger) {
                        self.logger.interaction('CLICK', 'resultRow', {
                            fitsFile: fitsFile,
                            ra: ra,
                            dec: dec,
                            hasDataFitsFile: row.hasAttribute('data-fits-file'),
                            hasDataRa: row.hasAttribute('data-ra'),
                            hasDataDec: row.hasAttribute('data-dec')
                        });
                    }
                    
                    // Clickable row found (logged via logger)
                    
                    if (fitsFile && fitsFile !== '') {
                        self.loadFITSImage(fitsFile, ra, dec);
                    } else {
                        if (self.logger) {
                            self.logger.warn('ROW_CLICK', 'Row clicked but no FITS file found', {
                                fitsFile: fitsFile
                            });
                        }
                        // Row clicked but no FITS file found (non-critical)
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
                        
                        if (self.logger) {
                            self.logger.interaction('CLICK', 'fitsFileCell', {
                                fitsFile: fitsFile,
                                ra: ra,
                                dec: dec
                            });
                        }
                        
                        // FITS file cell clicked directly (logged via logger)
                        
                        if (fitsFile && fitsFile !== '') {
                            self.loadFITSImage(fitsFile, ra, dec);
                        }
                    } else {
                        if (self.logger) {
                            self.logger.debug('ROW_CLICK', 'Click was not on a clickable row or FITS cell');
                        }
                        // Click was not on a clickable row or FITS cell
                    }
                }
            };
            
            // Attach click handler with proper binding
            resultsContainer.addEventListener('click', this._resultsContainerClickHandler);
            // Row click event listener attached
        }
        
        // Also attach directly to cells as backup
        const fitsFileCells = document.querySelectorAll('.fits-file-cell');
        // Found FITS file cells (logged via logger if needed)
        if (fitsFileCells.length > 0) {
            // Store reference to 'this' for use in event handler
            const self = this;
            
            // Attach direct listeners as backup
            fitsFileCells.forEach((cell, index) => {
                cell.addEventListener('click', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    // Direct click on FITS cell (logged via logger)
                    
                    const fitsFile = cell.getAttribute('data-fits-file');
                    const raStr = cell.getAttribute('data-ra') || '';
                    const decStr = cell.getAttribute('data-dec') || '';
                    const ra = raStr && raStr !== '' && !isNaN(parseFloat(raStr)) ? parseFloat(raStr) : null;
                    const dec = decStr && decStr !== '' && !isNaN(parseFloat(decStr)) ? parseFloat(decStr) : null;
                    
                    // Direct handler - FITS file (logged via logger)
                    
                    if (fitsFile && fitsFile !== '') {
                        self.loadFITSImage(fitsFile, ra, dec);
                    }
                });
            });
        }
        
        // Update columns popup if it exists
        this.updateColumnsPopup();
        
        // Attach export handlers
        this.attachExportHandlers(results);
        
        // Scroll to results
        resultsPanel.scrollIntoView({ behavior: 'smooth' });
    }
    
    async loadFITSImage(fitsFile, ra, dec) {
        if (this.logger) {
            this.logger.interaction('CLICK', 'loadFITSImage', {
                fitsFile: fitsFile,
                ra: ra,
                dec: dec,
                dataset: this.currentDataset
            });
        }
        
        if (!this.aladinViewer) {
            if (this.logger) {
                this.logger.error('LOAD_FITS', 'Aladin viewer not initialized', {
                    fitsFile: fitsFile
                });
            }
            // Aladin viewer not initialized (logged via logger)
            alert('Sky View is not available. Please refresh the page.');
            return;
        }
        
        const startTime = Date.now();
        
        try {
            // Construct FITS file URL
            // The fits_file column contains paths like "v0/02-flated/8114-2025-06-12_15_12_42-flated.fits"
            // We need to construct the full URL to serve the FITS file
            const fitsUrl = `/api/fits/${this.currentDataset}/${encodeURIComponent(fitsFile)}`;
            
            if (this.logger) {
                this.logger.info('LOAD_FITS', `Loading FITS image: ${fitsFile}`, {
                    fitsUrl: fitsUrl,
                    ra: ra,
                    dec: dec
                });
            }
            
            // Loading FITS image (logged via logger)
            
            // Verify the file exists first
            try {
                const headStartTime = Date.now();
                const response = await fetch(fitsUrl, { method: 'HEAD' });
                const headDuration = Date.now() - headStartTime;
                
                if (this.logger) {
                    this.logger.apiCall('HEAD', fitsUrl, null, null, response.status, headDuration);
                }
                
                if (!response.ok) {
                    if (this.logger) {
                        this.logger.error('LOAD_FITS', `FITS file not found: ${fitsFile}`, {
                            status: response.status,
                            statusText: response.statusText
                        });
                    }
                    // FITS file not found (logged via logger)
                    alert(`FITS file not found: ${fitsFile}\nStatus: ${response.status}`);
                    return;
                }
                // FITS file exists, loading in Aladin Lite
            } catch (fetchError) {
                if (this.logger) {
                    this.logger.warn('LOAD_FITS', 'Error checking FITS file (may be CORS issue)', {
                        error: fetchError.message
                    });
                }
                // Error checking FITS file (logged via logger, may be CORS issue)
                // Continue anyway - might be CORS issue
            }
            
            // Use coordinates from the row if available, otherwise use default
            const targetRA = ra !== null && !isNaN(ra) ? ra : 0;
            const targetDec = dec !== null && !isNaN(dec) ? dec : 0;
            
            // Load FITS image in Aladin Lite
            // Checking Aladin viewer (logged via logger)
            
            if (this.aladinViewer && this.aladinViewer.aladin) {
                // Aladin viewer is ready, loading FITS
                
                if (this.logger) {
                    this.logger.aladin('loadFITS', {
                        fitsUrl: fitsUrl,
                        ra: targetRA,
                        dec: targetDec,
                        fov: 0.1
                    });
                }
                
                // Load FITS overlay (method will handle setting target and FOV)
                await this.aladinViewer.loadFITS(fitsUrl, targetRA, targetDec, 0.1);
                
                const duration = Date.now() - startTime;
                
                // Scroll to Sky View
                const skyViewContainer = document.getElementById('aladinContainer');
                if (skyViewContainer) {
                    skyViewContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                
                if (this.logger) {
                    this.logger.info('LOAD_FITS', `FITS image loaded successfully: ${fitsFile}`, {
                        duration: duration,
                        ra: targetRA,
                        dec: targetDec
                    });
                }
                
                // FITS image loading initiated (logged via logger)
            } else {
                if (this.logger) {
                    this.logger.error('LOAD_FITS', 'Aladin instance not available', {
                        aladinViewer: !!this.aladinViewer,
                        aladin: !!(this.aladinViewer && this.aladinViewer.aladin)
                    });
                }
                // Aladin instance not available (logged via logger)
                alert('Unable to load FITS image. Sky View may not be initialized.');
            }
        } catch (error) {
            const duration = Date.now() - startTime;
            if (this.logger) {
                this.logger.error('LOAD_FITS', `Error loading FITS image: ${fitsFile}`, {
                    duration: duration,
                    error: error.message
                }, error);
            }
            // Error loading FITS image (logged via logger)
            alert(`Error loading FITS image: ${error.message}\n\nPlease check the browser console (F12) for details.`);
        }
    }
    
    toggleColumnsPopup() {
        const popup = document.getElementById('columnsPopup');
        if (!popup) return;
        
        if (popup.classList.contains('hidden')) {
            this.showColumnsPopup();
        } else {
            this.hideColumnsPopup();
        }
    }
    
    showColumnsPopup() {
        const popup = document.getElementById('columnsPopup');
        if (popup) {
            popup.classList.remove('hidden');
            this.updateColumnsPopup();
        }
    }
    
    hideColumnsPopup() {
        const popup = document.getElementById('columnsPopup');
        if (popup) {
            popup.classList.add('hidden');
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
        
        // Column display names
        const columnDisplayNames = {
            'ra': 'RA',
            'dec': 'DEC'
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
        
        // Update header visibility
        const headers = table.querySelectorAll('thead th');
        headers.forEach(th => {
            const column = th.dataset.column;
            if (column && this.columnVisibility[column] === false) {
                th.style.display = 'none';
            } else {
                th.style.display = '';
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
    
    getSelectedRows() {
        const rowCheckboxes = document.querySelectorAll('.row-checkbox:checked');
        const selectedIndices = Array.from(rowCheckboxes).map(cb => parseInt(cb.dataset.rowIndex));
        return selectedIndices;
    }
    
    async exportResults(results, format) {
        try {
            // Get selected rows
            const selectedIndices = this.getSelectedRows();
            
            // If no rows selected, export all
            const dataToExport = selectedIndices.length > 0 
                ? selectedIndices.map(idx => results[idx])
                : results;
            
            if (dataToExport.length === 0) {
                alert('No rows selected for export.');
                return;
            }
            
            // Exporting rows (logged via logger)
            
            // For client-side export, generate the file directly
            if (format === 'csv') {
                this.exportCSV(dataToExport);
            } else if (format === 'votable') {
                this.exportVOTable(dataToExport);
            } else if (format === 'topcat') {
                this.exportTOPCAT(dataToExport);
            }
        } catch (error) {
            // Export error (logged via logger)
            alert(`Error during export: ${error.message}`);
        }
    }
    
    downloadFile(blob, filename) {
        try {
            // Preparing download
            // Verify blob is valid
            if (!blob || blob.size === 0) {
                throw new Error('Invalid file data - blob is empty or undefined');
            }
            
            // Create object URL
            const url = URL.createObjectURL(blob);
            
            // Create and configure link element
            const a = document.createElement('a');
            a.href = url;
            a.download = filename;
            a.style.position = 'fixed';
            a.style.top = '-1000px';
            a.style.left = '-1000px';
            
            // Append to body
            document.body.appendChild(a);
            
            // Trigger download immediately
            a.click();
            
            // Show user feedback immediately
            const fileSizeKB = (blob.size / 1024).toFixed(2);
            
            // Show notification after a brief delay
            setTimeout(() => {
                const message = `Download initiated: ${filename}\nSize: ${fileSizeKB} KB\n\n` +
                    `The file should appear in your browser's download folder.\n\n` +
                    `If you don't see it:\n` +
                    `1. Check browser downloads (Ctrl+J / Cmd+J)\n` +
                    `2. Check default download location\n` +
                    `3. Open browser console (F12) for details`;
                alert(message);
            }, 200);
            
            // Clean up after download should complete
            setTimeout(() => {
                try {
                    if (document.body.contains(a)) {
                        document.body.removeChild(a);
                    }
                    URL.revokeObjectURL(url);
                    // Cleanup completed
                } catch (cleanupError) {
                    // Cleanup warning (non-critical)
                }
            }, 3000);
            
        } catch (error) {
            // Download error (logged via logger)
            
            // Fallback: try to show file content for manual save
            try {
                const reader = new FileReader();
                reader.onload = function(e) {
                    const content = e.target.result;
                    const newWindow = window.open();
                    if (newWindow) {
                        newWindow.document.write('<pre>' + 
                            (filename.endsWith('.csv') ? content : 
                             filename.endsWith('.xml') ? content.replace(/</g, '&lt;').replace(/>/g, '&gt;') : 
                             content) + 
                            '</pre>');
                        newWindow.document.close();
                        alert(`Download failed. File content opened in new window.\n\nYou can copy the content and save it manually.`);
                    } else {
                        alert(`Download failed: ${error.message}\n\nPlease check browser console (F12) for details.\n\nPop-ups may be blocked.`);
                    }
                };
                reader.readAsText(blob);
            } catch (fallbackError) {
                console.error('[DOWNLOAD] Fallback also failed:', fallbackError);
                alert(`Download failed: ${error.message}\n\nPlease check browser console (F12) for details.`);
            }
        }
    }
    
    exportCSV(data) {
        if (!data || data.length === 0) {
            alert('No data to export.');
            return;
        }
        
        try {
            // Get all keys (excluding hidden columns)
            const hiddenColumns = ['id', 'dec_str', 'ra_str', 'rel_path', 'hdr_json', 'sha256', 'ra_deg', 'dec_deg'];
            const keys = Object.keys(data[0]).filter(key => !hiddenColumns.includes(key.toLowerCase()));
            
            // Create CSV header
            const columnDisplayNames = {
                'ra': 'RA',
                'dec': 'DEC'
            };
            const headers = keys.map(key => columnDisplayNames[key] || key);
            const csvRows = [headers.join(',')];
            
            // Format number to 3 decimal places
            const formatNumber = (value) => {
                if (value === null || value === undefined || value === '') return '';
                const num = parseFloat(value);
                if (isNaN(num)) return value;
                return num.toFixed(3);
            };
            
            // Add data rows
            data.forEach(row => {
                const values = keys.map(key => {
                    let value = row[key];
                    if (value !== null && value !== undefined && !isNaN(parseFloat(value)) && isFinite(value)) {
                        value = formatNumber(value);
                    }
                    // Escape commas and quotes in CSV
                    const str = String(value || '');
                    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
                        return `"${str.replace(/"/g, '""')}"`;
                    }
                    return str;
                });
                csvRows.push(values.join(','));
            });
            
            const csvContent = csvRows.join('\n');
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const filename = `${this.currentDataset}_results.csv`;
            
            this.downloadFile(blob, filename);
            // CSV export completed (logged via logger)
        } catch (error) {
            console.error('CSV export error:', error);
            alert(`Error exporting CSV: ${error.message}`);
        }
    }
    
    exportVOTable(data) {
        if (!data || data.length === 0) {
            alert('No data to export.');
            return;
        }
        
        try {
            // Get all keys (excluding hidden columns)
            const hiddenColumns = ['id', 'dec_str', 'ra_str', 'rel_path', 'hdr_json', 'sha256', 'ra_deg', 'dec_deg'];
            const keys = Object.keys(data[0]).filter(key => !hiddenColumns.includes(key.toLowerCase()));
            
            const columnDisplayNames = {
                'ra': 'RA',
                'dec': 'DEC'
            };
            
            // Format number to 3 decimal places
            const formatNumber = (value) => {
                if (value === null || value === undefined || value === '') return '';
                const num = parseFloat(value);
                if (isNaN(num)) return value;
                return num.toFixed(3);
            };
            
            // Build VOTable XML
            let xml = '<?xml version="1.0"?>\n';
            xml += '<VOTABLE version="1.4" xmlns="http://www.ivoa.net/xml/VOTable/v1.4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n';
            xml += '  <RESOURCE>\n';
            xml += '    <TABLE>\n';
            
            // Field definitions
            keys.forEach(key => {
                const displayName = columnDisplayNames[key] || key;
                const sampleValue = data[0][key];
                let datatype = 'char';
                let arraysize = '*';
                
                if (sampleValue !== null && sampleValue !== undefined) {
                    const num = parseFloat(sampleValue);
                    if (!isNaN(num) && isFinite(num)) {
                        datatype = 'double';
                        arraysize = null;
                    }
                }
                
                xml += `      <FIELD name="${displayName}" datatype="${datatype}"${arraysize ? ` arraysize="${arraysize}"` : ''}/>\n`;
            });
            
            // Table data
            xml += '      <DATA>\n';
            xml += '        <TABLEDATA>\n';
            
            data.forEach(row => {
                xml += '          <TR>\n';
                keys.forEach(key => {
                    let value = row[key];
                    if (value !== null && value !== undefined && !isNaN(parseFloat(value)) && isFinite(value)) {
                        value = formatNumber(value);
                    }
                    const escapedValue = String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    xml += `            <TD>${escapedValue}</TD>\n`;
                });
                xml += '          </TR>\n';
            });
            
            xml += '        </TABLEDATA>\n';
            xml += '      </DATA>\n';
            xml += '    </TABLE>\n';
            xml += '  </RESOURCE>\n';
            xml += '</VOTABLE>';
            
            const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
            const filename = `${this.currentDataset}_results.xml`;
            
            this.downloadFile(blob, filename);
            // VOTable export completed (logged via logger)
        } catch (error) {
            console.error('VOTable export error:', error);
            alert(`Error exporting VOTable: ${error.message}`);
        }
    }
    
    exportTOPCAT(data) {
        // TOPCAT uses VOTable format, so we can reuse the VOTable export
        // but with a different file extension
        if (!data || data.length === 0) {
            alert('No data to export.');
            return;
        }
        
        try {
            // Get all keys (excluding hidden columns)
            const hiddenColumns = ['id', 'dec_str', 'ra_str', 'rel_path', 'hdr_json', 'sha256', 'ra_deg', 'dec_deg'];
            const keys = Object.keys(data[0]).filter(key => !hiddenColumns.includes(key.toLowerCase()));
            
            const columnDisplayNames = {
                'ra': 'RA',
                'dec': 'DEC'
            };
            
            // Format number to 3 decimal places
            const formatNumber = (value) => {
                if (value === null || value === undefined || value === '') return '';
                const num = parseFloat(value);
                if (isNaN(num)) return value;
                return num.toFixed(3);
            };
            
            // Build VOTable XML (TOPCAT compatible)
            let xml = '<?xml version="1.0"?>\n';
            xml += '<VOTABLE version="1.4" xmlns="http://www.ivoa.net/xml/VOTable/v1.4" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">\n';
            xml += '  <RESOURCE>\n';
            xml += '    <TABLE>\n';
            
            // Field definitions
            keys.forEach(key => {
                const displayName = columnDisplayNames[key] || key;
                const sampleValue = data[0][key];
                let datatype = 'char';
                let arraysize = '*';
                
                if (sampleValue !== null && sampleValue !== undefined) {
                    const num = parseFloat(sampleValue);
                    if (!isNaN(num) && isFinite(num)) {
                        datatype = 'double';
                        arraysize = null;
                    }
                }
                
                xml += `      <FIELD name="${displayName}" datatype="${datatype}"${arraysize ? ` arraysize="${arraysize}"` : ''}/>\n`;
            });
            
            // Table data
            xml += '      <DATA>\n';
            xml += '        <TABLEDATA>\n';
            
            data.forEach(row => {
                xml += '          <TR>\n';
                keys.forEach(key => {
                    let value = row[key];
                    if (value !== null && value !== undefined && !isNaN(parseFloat(value)) && isFinite(value)) {
                        value = formatNumber(value);
                    }
                    const escapedValue = String(value || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    xml += `            <TD>${escapedValue}</TD>\n`;
                });
                xml += '          </TR>\n';
            });
            
            xml += '        </TABLEDATA>\n';
            xml += '      </DATA>\n';
            xml += '    </TABLE>\n';
            xml += '  </RESOURCE>\n';
            xml += '</VOTABLE>';
            
            const blob = new Blob([xml], { type: 'application/xml;charset=utf-8;' });
            const filename = `${this.currentDataset}_results_topcat.xml`;
            
            this.downloadFile(blob, filename);
            // TOPCAT export completed (logged via logger)
        } catch (error) {
            console.error('TOPCAT export error:', error);
            alert(`Error exporting TOPCAT: ${error.message}`);
        }
    }
    
    handleReset() {
        // Reset form
        document.getElementById('sourceName').value = '';
        document.getElementById('resolvedCoords').classList.add('hidden');
        document.querySelector('input[name="positionType"][value="none"]').checked = true;
        document.querySelector('input[name="queryService"][value="dataset"]').checked = true;
        
        // Reset position table inputs
        document.getElementById('centerRA').value = '';
        document.getElementById('centerDec').value = '';
        document.getElementById('rangeRA').value = '';
        document.getElementById('rangeDec').value = '';
        document.getElementById('radius').value = '';
        const radiusUnitSelect = document.getElementById('radiusUnit');
        if (radiusUnitSelect) {
            radiusUnitSelect.value = 'deg'; // Reset to default unit
        }
        
        // Reset SQL query
        const sqlQuery = document.getElementById('sqlQuery');
        if (sqlQuery) sqlQuery.value = '';
        
        // Hide position table
        document.getElementById('positionTable').classList.add('hidden');
        document.getElementById('coneRadiusInput').classList.add('hidden');
        const sqlQueryGroup = document.getElementById('sqlQueryGroup');
        if (sqlQueryGroup) sqlQueryGroup.classList.add('hidden');
        
        // Reset year inputs
        document.getElementById('yearMin').value = '';
        document.getElementById('yearMax').value = '';
        
        // Reset query service
        this.handleQueryServiceChange('dataset');
        
        // Reset Aladin
        this.aladinViewer.setTarget(0, 0);
        this.aladinViewer.setFov(1.0);
        if (this.aladinViewer.aladin) {
            try {
                this.aladinViewer.aladin.removeAllOverlays();
            } catch (e) {
                // Ignore
            }
        }
        
        // Hide results
        document.getElementById('resultsPanel').classList.add('hidden');
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.queryHandler = new QueryHandler();
});

