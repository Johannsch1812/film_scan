/**
 * Table Renderer Utility
 * Renders query results in a sortable table
 */

class TableRenderer {
    constructor(containerId, columns) {
        this.containerId = containerId;
        this.columns = columns;
        this.data = [];
        this.sortColumn = null;
        this.sortDirection = 'asc';
    }
    
    render(data, visibleColumns = null) {
        this.data = data;
        const container = document.getElementById(this.containerId);
        if (!container) return;
        
        if (!data || data.length === 0) {
            container.innerHTML = '<p class="loading">No results found</p>';
            return;
        }
        
        // Filter columns based on visible columns
        let columnsToShow = this.columns;
        if (visibleColumns && visibleColumns.length > 0) {
            columnsToShow = this.columns.filter(col => visibleColumns.includes(col.key));
        }
        
        let html = '<table class="results-table"><thead><tr>';
        
        // Header row
        columnsToShow.forEach(col => {
            const sortable = col.sortable !== false;
            const sortClass = this.sortColumn === col.key 
                ? (this.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc')
                : '';
            html += `<th class="${sortClass}" data-column="${col.key}" ${sortable ? 'style="cursor: pointer;"' : ''}>${col.label}</th>`;
        });
        
        if (this.hasImages) {
            html += '<th>Actions</th>';
        }
        
        html += '</tr></thead><tbody>';
        
        // Data rows
        const sortedData = this._getSortedData();
        sortedData.forEach(row => {
            html += '<tr>';
            columnsToShow.forEach(col => {
                const value = row[col.key];
                html += `<td>${value !== null && value !== undefined ? value : ''}</td>`;
            });
            
            if (this.hasImages && row.fits_file) {
                html += `<td><button class="view-image-btn" data-image-id="${row.id || row.filename}" data-ra="${row.ra}" data-dec="${row.dec}">View Image</button></td>`;
            }
            
            html += '</tr>';
        });
        
        html += '</tbody></table>';
        html += `<p style="margin-top: 1rem; color: #666;">Found ${data.length} result(s)</p>`;
        
        container.innerHTML = html;
        
        // Add sort event listeners
        this._attachSortListeners();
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
        const headers = document.querySelectorAll(`#${this.containerId} .results-table th[data-column]`);
        headers.forEach(header => {
            const column = header.getAttribute('data-column');
            const colConfig = this.columns.find(c => c.key === column);
            
            if (colConfig && colConfig.sortable !== false) {
                header.addEventListener('click', () => {
                    if (this.sortColumn === column) {
                        this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
                    } else {
                        this.sortColumn = column;
                        this.sortDirection = 'asc';
                    }
                    this.render(this.data);
                });
            }
        });
    }
    
    setHasImages(hasImages) {
        this.hasImages = hasImages;
    }
}

