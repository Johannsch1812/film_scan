/**
 * Results Table Renderer
 * Renders query results in a table format matching the reference design
 */

class ResultsTableRenderer {
    constructor(containerId, datasetId) {
        this.containerId = containerId;
        this.datasetId = datasetId;
        this.data = [];
        this.sortColumn = null;
        this.sortDirection = 'asc';
        this.columns = []; // Will be loaded from dataset config
    }
    
    async loadConfig() {
        try {
            const response = await fetch(`/api/dataset/${this.datasetId}/config`);
            const config = await response.json();
            this.columns = config.columns || [];
            // Set default sort column
            if (this.columns.length > 0 && !this.sortColumn) {
                this.sortColumn = this.columns[0].key;
            }
        } catch (error) {
            console.error('Error loading dataset config:', error);
            // Fallback to default columns if config fails
            this.columns = [];
        }
    }
    
    async render(data) {
        this.data = data;
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
        // Load config if not already loaded
        if (this.columns.length === 0) {
            await this.loadConfig();
        }
        
        if (!data || data.length === 0) {
            container.innerHTML = '<p class="loading">No results found</p>';
            return;
        }
        
        // Show results panel
        const resultsPanel = document.getElementById('resultsPanel');
        if (resultsPanel) {
            resultsPanel.style.display = 'block';
        }
        
        let html = '<table class="results-data-table">';
        html += '<thead><tr>';
        html += '<th style="width: 40px;"></th>'; // Row number column
        html += '<th style="width: 40px;"></th>'; // Checkbox column
        
        // Add columns from dataset configuration
        if (this.columns.length > 0) {
            this.columns.forEach(col => {
                const isSorted = this.sortColumn === col.key;
                const sortClass = isSorted ? (this.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc') : '';
                const sortableClass = col.sortable ? 'sortable' : '';
                const sortIndicator = isSorted ? (this.sortDirection === 'asc' ? ' ▲' : ' ▼') : '';
                html += `<th class="${sortableClass} ${sortClass}" data-column="${col.key}" title="${col.description || ''}">${col.label}${sortIndicator}</th>`;
            });
        } else {
            // Fallback: show all keys from first row
            if (data.length > 0) {
                Object.keys(data[0]).forEach(key => {
                    html += `<th class="sortable" data-column="${key}">${key}</th>`;
                });
            }
        }
        
        html += '</tr></thead><tbody>';
        
        // Sort data
        const sortedData = this._getSortedData();
        
        sortedData.forEach((row, index) => {
            // Get FITS file info for row click
            // For film_scan, use rel_path to construct stamp filename
            let fitsFile = row.fits_file || row.filename || '';
            if (!fitsFile && row.rel_path) {
                // Extract base filename and add .fits extension for stamp
                const pathParts = row.rel_path.split('/');
                const baseName = pathParts[pathParts.length - 1].replace(/\.fits?$/i, '');
                fitsFile = baseName + '.fits';
            }
            const ra = row.ra_deg || row.ra || row.input_ra || 0;
            const dec = row.dec_deg || row.dec || row.input_dec || 0;
            const rowId = row.id || index;
            
            // Make row clickable if it has a FITS file
            const rowClass = fitsFile ? 'clickable-row' : '';
            const rowData = fitsFile ? `data-fits-file="${fitsFile}" data-ra="${ra}" data-dec="${dec}"` : '';
            
            html += `<tr class="${rowClass}" ${rowData}>`;
            // Row number
            html += `<td style="text-align: center; color: #666;">${index + 1}</td>`;
            // Checkbox
            html += `<td><input type="checkbox" class="row-checkbox" data-row-id="${rowId}"></td>`;
            
            // Add data columns
            if (this.columns.length > 0) {
                this.columns.forEach(col => {
                    const value = row[col.key];
                    html += `<td>${this._formatValue(value, col.key)}</td>`;
                });
            } else {
                // Fallback: show all values
                Object.values(row).forEach(value => {
                    html += `<td>${this._formatValue(value)}</td>`;
                });
            }
            
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        container.innerHTML = html;
        
        // Attach sort listeners
        this._attachSortListeners();
        
        // Attach row click handlers
        this._attachRowClickHandlers();
    }
    
    _formatValue(value, key = null) {
        if (value === null || value === undefined) return '';
        
        // Format numbers for RA/Dec columns
        if (key && (key.includes('ra') || key.includes('dec')) && typeof value === 'number') {
            return value.toFixed(6);
        }
        
        // Format numbers
        if (typeof value === 'number') {
            return value.toString();
        }
        
        // Format strings
        return String(value);
    }
    
    _formatNumber(value) {
        if (value === null || value === undefined) return '0';
        const num = parseFloat(value);
        if (isNaN(num)) return '0';
        return num.toFixed(6);
    }
    
    _getSortedData() {
        if (!this.sortColumn) {
            return this.data;
        }
        
        const sorted = [...this.data].sort((a, b) => {
            const aVal = a[this.sortColumn];
            const bVal = b[this.sortColumn];
            
            if (aVal === null || aVal === undefined) return 1;
            if (bVal === null || bVal === undefined) return -1;
            
            if (typeof aVal === 'number' && typeof bVal === 'number') {
                return this.sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
            }
            
            const aStr = String(aVal);
            const bStr = String(bVal);
            return this.sortDirection === 'asc' 
                ? aStr.localeCompare(bStr)
                : bStr.localeCompare(aStr);
        });
        
        return sorted;
    }
    
    _attachSortListeners() {
        const headers = document.querySelectorAll(`#${this.containerId} .results-data-table th.sortable`);
        headers.forEach(header => {
            header.addEventListener('click', () => {
                const column = header.getAttribute('data-column');
                if (this.sortColumn === column) {
                    this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
                } else {
                    this.sortColumn = column;
                    this.sortDirection = 'asc';
                }
                this.render(this.data);
            });
        });
    }
    
    _attachRowClickHandlers() {
        const rows = document.querySelectorAll(`#${this.containerId} .results-data-table tbody tr.clickable-row`);
        rows.forEach(row => {
            row.addEventListener('click', (e) => {
                // Don't trigger if clicking on checkbox
                if (e.target.type === 'checkbox') {
                    return;
                }
                
                const fitsFile = row.getAttribute('data-fits-file');
                const ra = parseFloat(row.getAttribute('data-ra'));
                const dec = parseFloat(row.getAttribute('data-dec'));
                
                if (fitsFile) {
                    // Remove selection from all rows
                    rows.forEach(r => r.classList.remove('selected'));
                    // Add selection to clicked row
                    row.classList.add('selected');
                    
                    // Trigger preview event
                    const event = new CustomEvent('previewImage', {
                        detail: { fitsFile, ra, dec, datasetId: this.datasetId }
                    });
                    document.dispatchEvent(event);
                }
            });
            
            // Add hover effect
            row.style.cursor = 'pointer';
        });
    }
}

