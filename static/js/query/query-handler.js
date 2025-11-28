/**
 * Query Handler for ALMA-like query interface
 */
class QueryHandler {
    constructor() {
        this.aladinViewer = null;
        this.nameResolver = new NameResolver();
        this.currentDataset = null;
        this.init();
    }
    
    init() {
        // Get dataset from URL parameter
        const urlParams = new URLSearchParams(window.location.search);
        this.currentDataset = urlParams.get('dataset') || 'legacy_plate';
        
        // Initialize Aladin Lite (wait for A to be available)
        this.aladinViewer = new AladinViewer('aladinContainer');
        if (typeof A !== 'undefined') {
            this.aladinViewer.init(1.0, "0 0");
        } else {
            // Wait for Aladin Lite to load
            const checkAladin = setInterval(() => {
                if (typeof A !== 'undefined') {
                    this.aladinViewer.init(1.0, "0 0");
                    clearInterval(checkAladin);
                }
            }, 100);
            // Timeout after 5 seconds
            setTimeout(() => clearInterval(checkAladin), 5000);
        }
        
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
        const positionInputs = ['centerRA', 'centerDec', 'rangeRA', 'rangeDec', 'radius'];
        positionInputs.forEach(id => {
            const input = document.getElementById(id);
            if (input) {
                input.addEventListener('input', () => this.updateAladinVisualization());
                input.addEventListener('change', () => this.updateAladinVisualization());
            }
        });
    }
    
    async handleNameResolve() {
        const sourceNameInput = document.getElementById('sourceName');
        const name = sourceNameInput.value.trim();
        
        if (!name) {
            alert('Please enter an object name');
            return;
        }
        
        const result = await this.nameResolver.resolve(name);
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
        }
    }
    
    handlePositionTypeChange(positionType) {
        const positionTable = document.getElementById('positionTable');
        const coneRadiusInput = document.getElementById('coneRadiusInput');
        
        // Hide position table for "none"
        if (positionType === 'none') {
            if (positionTable) positionTable.classList.add('hidden');
            if (coneRadiusInput) coneRadiusInput.classList.add('hidden');
        } else {
            // Show table for all other position types
            if (positionTable) positionTable.classList.remove('hidden');
            
            // Show radius input only for cone search
            if (coneRadiusInput) {
                if (positionType === 'cone') {
                    coneRadiusInput.classList.remove('hidden');
                } else {
                    coneRadiusInput.classList.add('hidden');
                }
            }
        }
        
        // Update Aladin visualization
        this.updateAladinVisualization();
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
            
            if (!isNaN(ra) && !isNaN(dec) && !isNaN(radius)) {
                this.aladinViewer.setTarget(ra, dec);
                this.aladinViewer.setFov(radius / 3600.0 * 2.5); // Show area slightly larger than radius
                this.aladinViewer.drawCone(ra, dec, radius);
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
            queryData.center_ra = parseFloat(document.getElementById('centerRA').value) || null;
            queryData.center_dec = parseFloat(document.getElementById('centerDec').value) || null;
            queryData.radius_arcsec = parseFloat(document.getElementById('radius').value) || null;
        } else if (positionType === 'rectangle') {
            const centerRA = parseFloat(document.getElementById('centerRA').value);
            const centerDec = parseFloat(document.getElementById('centerDec').value);
            const rangeRA = parseFloat(document.getElementById('rangeRA').value);
            const rangeDec = parseFloat(document.getElementById('rangeDec').value);
            
            // Convert center + range to min/max
            if (!isNaN(centerRA) && !isNaN(rangeRA)) {
                queryData.min_ra = centerRA - rangeRA / 2;
                queryData.max_ra = centerRA + rangeRA / 2;
            }
            if (!isNaN(centerDec) && !isNaN(rangeDec)) {
                queryData.min_dec = centerDec - rangeDec / 2;
                queryData.max_dec = centerDec + rangeDec / 2;
            }
        }
        
        return queryData;
    }
    
    async handleSubmitQuery() {
        const queryData = this.getQueryData();
        
        try {
            const response = await fetch(`/api/query/${this.currentDataset}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(queryData)
            });
            
            if (!response.ok) {
                throw new Error(`Query failed: ${response.statusText}`);
            }
            
            const result = await response.json();
            
            if (result.success) {
                this.displayResults(result.results, result.count);
            } else {
                alert(`Query error: ${result.error || 'Unknown error'}`);
            }
        } catch (error) {
            console.error('Query error:', error);
            alert(`Error: ${error.message}`);
        }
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
        
        // Create results table
        let html = `<p style="margin-bottom: 1rem; color: #666; font-size: 0.9rem;"><strong>Found ${count} result(s)</strong></p>`;
        html += '<table class="results-table"><thead><tr>';
        
        // Header row
        if (results.length > 0) {
            Object.keys(results[0]).forEach(key => {
                html += `<th>${key}</th>`;
            });
        }
        html += '</tr></thead><tbody>';
        
        // Data rows
        results.forEach(row => {
            html += '<tr>';
            Object.values(row).forEach(value => {
                const displayValue = value !== null && value !== undefined ? value : '';
                html += `<td>${displayValue}</td>`;
            });
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        resultsContainer.innerHTML = html;
        
        // Attach export handlers
        this.attachExportHandlers(results);
        
        // Scroll to results
        resultsPanel.scrollIntoView({ behavior: 'smooth' });
    }
    
    attachExportHandlers(results) {
        const exportCSV = document.getElementById('exportCSV');
        const exportVOTable = document.getElementById('exportVOTable');
        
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
    }
    
    async exportResults(results, format) {
        const queryData = this.getQueryData();
        queryData.format = format;
        
        try {
            const response = await fetch(`/api/query/${this.currentDataset}`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(queryData)
            });
            
            if (!response.ok) {
                throw new Error(`Export failed: ${response.statusText}`);
            }
            
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const extension = format === 'csv' ? 'csv' : 'xml';
            a.download = `${this.currentDataset}_results.${extension}`;
            a.click();
            window.URL.revokeObjectURL(url);
        } catch (error) {
            console.error('Export error:', error);
            alert(`Error exporting results: ${error.message}`);
        }
    }
    
    handleReset() {
        // Reset form
        document.getElementById('sourceName').value = '';
        document.getElementById('resolvedCoords').classList.add('hidden');
        document.querySelector('input[name="positionType"][value="none"]').checked = true;
        
        // Reset position table inputs
        document.getElementById('centerRA').value = '';
        document.getElementById('centerDec').value = '';
        document.getElementById('rangeRA').value = '';
        document.getElementById('rangeDec').value = '';
        document.getElementById('radius').value = '';
        
        // Hide position table
        document.getElementById('positionTable').classList.add('hidden');
        document.getElementById('coneRadiusInput').classList.add('hidden');
        
        // Reset year inputs
        document.getElementById('yearMin').value = '';
        document.getElementById('yearMax').value = '';
        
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

