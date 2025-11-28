/**
 * Results Table Renderer
 * Renders query results in a table format matching the reference design
 */

class ResultsTableRenderer {
    constructor(containerId, datasetId) {
        this.containerId = containerId;
        this.datasetId = datasetId;
        this.data = [];
        this.sortColumn = 'id';
        this.sortDirection = 'asc';
    }
    
    render(data) {
        this.data = data;
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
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
        html += '<th></th>'; // Checkbox column
        html += '<th>Image</th>';
        html += '<th>envelope</th>';
        html += '<th>card</th>';
        html += '<th>input_id</th>';
        html += '<th>input_ra</th>';
        html += '<th>input_dec</th>';
        html += `<th class="sortable ${this.sortColumn === 'id' ? (this.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc') : ''}" data-column="id">id ${this.sortColumn === 'id' ? (this.sortDirection === 'asc' ? '▲' : '▼') : ''}</th>`;
        html += '<th>telescop</th>';
        html += '</tr></thead><tbody>';
        
        // Sort data
        const sortedData = this._getSortedData();
        
        sortedData.forEach((row, index) => {
            const fitsFile = row.fits_file || row.filename || row.image || '';
            const ra = row.input_ra || row.ra || 0;
            const dec = row.input_dec || row.dec || 0;
            const rowId = row.id || index;
            
            // Make row clickable if it has a FITS file
            const rowClass = fitsFile ? 'clickable-row' : '';
            const rowData = fitsFile ? `data-fits-file="${fitsFile}" data-ra="${ra}" data-dec="${dec}"` : '';
            
            html += `<tr class="${rowClass}" ${rowData}>`;
            // Row number
            html += `<td style="text-align: center; color: #666;">${index + 1}</td>`;
            // Checkbox
            html += `<td><input type="checkbox" class="row-checkbox" data-row-id="${rowId}"></td>`;
            // Image column - show FITS filename from query results
            html += `<td>${fitsFile}</td>`;
            // envelope (empty)
            html += '<td></td>';
            // card
            html += `<td>${row.card || 0}</td>`;
            // input_id
            html += `<td>${row.input_id || 0}</td>`;
            // input_ra
            html += `<td>${this._formatNumber(ra)}</td>`;
            // input_dec
            html += `<td>${this._formatNumber(dec)}</td>`;
            // id
            html += `<td>${row.id || ''}</td>`;
            // telescop
            html += `<td>${row.telescop || ''}</td>`;
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        
        container.innerHTML = html;
        
        // Attach sort listeners
        this._attachSortListeners();
        
        // Attach row click handlers
        this._attachRowClickHandlers();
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

