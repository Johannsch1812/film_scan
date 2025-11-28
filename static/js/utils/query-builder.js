/**
 * Query Builder Utility
 * Builds query forms dynamically based on dataset configuration
 */

class QueryBuilder {
    constructor(datasetId) {
        this.datasetId = datasetId;
        this.config = null;
    }
    
    async loadConfig() {
        const response = await fetch(`/api/dataset/${this.datasetId}/config`);
        this.config = await response.json();
        return this.config;
    }
    
    buildForm(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        const form = container.querySelector('form') || container;
        
        // Position constraints
        this._buildPositionConstraints(form);
        
        // Year constraints
        this._buildYearConstraints(form);
        
        // Submit button
        this._buildSubmitButton(form);
    }
    
    _buildPositionConstraints(form) {
        const group = document.createElement('div');
        group.className = 'form-group';
        
        group.innerHTML = `
            <h3 style="margin-bottom: 1rem;">Position Constraints</h3>
            <table class="position-constraints-table">
                <tbody>
                    <!-- Rectangle -->
                    <tr>
                        <td style="width: 30px; vertical-align: top;">
                            <input type="radio" name="positionType" value="rectangle" id="pos_rectangle">
                        </td>
                        <td style="min-width: 150px; vertical-align: top;">
                            <label for="pos_rectangle" style="font-weight: 600;">Rectangle</label>
                        </td>
                        <td style="min-width: 80px; vertical-align: top;">min</td>
                        <td style="min-width: 120px;">
                            <input type="number" id="min_ra" placeholder="ra" step="0.001" style="width: 100%; padding: 0.25rem;">
                        </td>
                        <td style="min-width: 120px;">
                            <input type="number" id="min_dec" placeholder="dec" step="0.001" style="width: 100%; padding: 0.25rem;">
                        </td>
                        <td></td>
                        <td></td>
                        <td style="color: #666; font-size: 0.9em;">(max 10 square degrees)</td>
                    </tr>
                    <tr>
                        <td></td>
                        <td></td>
                        <td style="vertical-align: top;">max</td>
                        <td>
                            <input type="number" id="max_ra" placeholder="ra" step="0.001" style="width: 100%; padding: 0.25rem;">
                        </td>
                        <td>
                            <input type="number" id="max_dec" placeholder="dec" step="0.001" style="width: 100%; padding: 0.25rem;">
                        </td>
                        <td></td>
                        <td></td>
                        <td></td>
                    </tr>
                    <!-- Cone -->
                    <tr>
                        <td style="vertical-align: top;">
                            <input type="radio" name="positionType" value="cone" id="pos_cone">
                        </td>
                        <td style="vertical-align: top;">
                            <label for="pos_cone" style="font-weight: 600;">Cone</label>
                        </td>
                        <td style="vertical-align: top;">center</td>
                        <td>
                            <input type="number" id="center_ra" placeholder="ra" step="0.001" value="0.0" style="width: 100%; padding: 0.25rem;">
                        </td>
                        <td>
                            <input type="number" id="center_dec" placeholder="dec" step="0.001" value="0.0" style="width: 100%; padding: 0.25rem;">
                        </td>
                        <td></td>
                        <td>
                            <input type="number" id="radius_arcsec" placeholder="radius" step="0.1" value="0.0" style="width: 100px; padding: 0.25rem;">
                            <span style="margin-left: 0.5rem;">arcsec</span>
                        </td>
                        <td></td>
                    </tr>
                    <tr>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td colspan="2">
                            <span style="margin-right: 0.5rem;">solve name:</span>
                            <input type="text" id="solve_name" placeholder="" style="width: 200px; padding: 0.25rem; display: inline-block;">
                        </td>
                        <td></td>
                        <td>
                            <button type="button" id="solve_btn" class="btn" style="padding: 0.5rem 1rem;">Solve</button>
                        </td>
                        <td></td>
                    </tr>
                    <!-- Proximity -->
                    <tr>
                        <td style="vertical-align: top;">
                            <input type="radio" name="positionType" value="proximity" id="pos_proximity">
                        </td>
                        <td style="vertical-align: top;">
                            <label for="pos_proximity" style="font-weight: 600;">Proximity</label>
                        </td>
                        <td style="vertical-align: top;">list of ra,dec[,radius] (max 100 obj)</td>
                        <td colspan="2" style="vertical-align: top;">
                            <textarea id="proximity_list" rows="5" style="width: 100%; padding: 0.5rem; font-family: monospace;">#ra,dec,sep
213.916,56.833,2</textarea>
                        </td>
                        <td></td>
                        <td></td>
                        <td></td>
                    </tr>
                    <tr>
                        <td></td>
                        <td></td>
                        <td style="vertical-align: top;">
                            <div>Default radius</div>
                            <div>
                                <input type="number" id="default_radius_arcsec" placeholder="2" value="2" step="0.1" style="width: 100px; padding: 0.25rem; display: inline-block;">
                                <span style="margin-left: 0.5rem;">arcsec</span>
                            </div>
                            <div>or Upload File (Sample)</div>
                            <div>
                                <input type="file" id="proximity_file" accept=".txt" style="display: none;">
                                <button type="button" id="upload_btn" class="btn" style="padding: 0.5rem 1rem; margin-top: 0.5rem;">Choose File</button>
                                <span id="file_name" style="color: #666; margin-left: 0.5rem;">No file chosen</span>
                            </div>
                        </td>
                        <td colspan="4"></td>
                    </tr>
                    <!-- None -->
                    <tr>
                        <td style="vertical-align: top;">
                            <input type="radio" name="positionType" value="none" id="pos_none" checked>
                        </td>
                        <td colspan="6" style="vertical-align: top;">
                            <label for="pos_none" style="font-weight: 600; margin-right: 1rem;">None</label>
                            <span style="color: #666;">No position constraint</span>
                        </td>
                    </tr>
                </tbody>
            </table>
        `;
        
        form.appendChild(group);
        
        // Handle radio button changes
        const radios = group.querySelectorAll('input[name="positionType"]');
        radios.forEach(radio => {
            radio.addEventListener('change', (e) => {
                this._updatePositionConstraints(e.target.value);
            });
        });
        
        // Handle file upload button
        const uploadBtn = group.querySelector('#upload_btn');
        const fileInput = group.querySelector('#proximity_file');
        const fileName = group.querySelector('#file_name');
        if (uploadBtn && fileInput) {
            uploadBtn.addEventListener('click', () => fileInput.click());
            fileInput.addEventListener('change', (e) => {
                if (e.target.files.length > 0) {
                    fileName.textContent = e.target.files[0].name;
                    // Read file content
                    const reader = new FileReader();
                    reader.onload = (event) => {
                        document.getElementById('proximity_list').value = event.target.result;
                    };
                    reader.readAsText(e.target.files[0]);
                }
            });
        }
        
        // Handle solve button
        const solveBtn = group.querySelector('#solve_btn');
        if (solveBtn) {
            solveBtn.addEventListener('click', () => {
                const solveName = document.getElementById('solve_name')?.value;
                if (solveName) {
                    // TODO: Implement name resolution
                    alert('Name resolution feature - to be implemented');
                }
            });
        }
    }
    
    _updatePositionConstraints(type) {
        // Since we're using a flat table structure, we don't need to show/hide rows
        // The table is always visible, users just select which constraint type to use
        // This function is kept for potential future enhancements
    }
    
    _buildSiteConstraints(form) {
        const group = document.createElement('div');
        group.className = 'form-group';
        
        const sitesOptions = this.config.sites.map(site => 
            `<option value="${site.id}">${site.name}</option>`
        ).join('');
        
        group.innerHTML = `
            <label for="sites">Observed at (Site Constraints):</label>
            <select id="sites" name="sites" multiple>
                ${sitesOptions}
            </select>
        `;
        
        form.appendChild(group);
    }
    
    _buildYearConstraints(form) {
        const group = document.createElement('div');
        group.className = 'form-group';
        
        group.innerHTML = `
            <label>Year Constraints:</label>
            <div style="display: flex; gap: 1rem;">
                <input type="number" id="yearMin" name="yearMin" placeholder="min (e.g. 1904)" min="1800" max="2100">
                <input type="number" id="yearMax" name="yearMax" placeholder="max (e.g. 1998)" min="1800" max="2100">
            </div>
        `;
        
        form.appendChild(group);
    }
    
    _buildOutputFormat(form) {
        const group = document.createElement('div');
        group.className = 'form-group';
        
        group.innerHTML = `
            <label for="outputFormat">Output Format:</label>
            <select id="outputFormat" name="outputFormat">
                <option value="json">HTML</option>
                <option value="csv">CSV</option>
                <option value="votable">VOTable</option>
            </select>
        `;
        
        form.appendChild(group);
    }
    
    _buildSubmitButton(form) {
        const button = document.createElement('button');
        button.type = 'submit';
        button.className = 'btn';
        button.textContent = 'Search';
        form.appendChild(button);
    }
    
    getQueryData() {
        const form = document.getElementById('queryForm');
        if (!form) return null;
        
        const positionTypeRadio = document.querySelector('input[name="positionType"]:checked');
        const positionType = positionTypeRadio ? positionTypeRadio.value : 'none';
        
        const data = {
            position_type: positionType,
            sites: [],
            year_min: document.getElementById('yearMin')?.value || null,
            year_max: document.getElementById('yearMax')?.value || null,
            format: 'json'
        };
        
        // Add position data
        if (positionType === 'rectangle') {
            const min_ra = document.getElementById('min_ra')?.value;
            const min_dec = document.getElementById('min_dec')?.value;
            const max_ra = document.getElementById('max_ra')?.value;
            const max_dec = document.getElementById('max_dec')?.value;
            
            if (min_ra) data.min_ra = parseFloat(min_ra);
            if (min_dec) data.min_dec = parseFloat(min_dec);
            if (max_ra) data.max_ra = parseFloat(max_ra);
            if (max_dec) data.max_dec = parseFloat(max_dec);
            
            console.log('Rectangle position data:', { min_ra: data.min_ra, max_ra: data.max_ra, min_dec: data.min_dec, max_dec: data.max_dec });
        } else if (positionType === 'cone') {
            const center_ra = document.getElementById('center_ra')?.value;
            const center_dec = document.getElementById('center_dec')?.value;
            const radius_arcsec = document.getElementById('radius_arcsec')?.value;
            
            if (center_ra) data.center_ra = parseFloat(center_ra);
            if (center_dec) data.center_dec = parseFloat(center_dec);
            if (radius_arcsec) data.radius_arcsec = parseFloat(radius_arcsec);
        } else if (positionType === 'proximity') {
            const proximityText = document.getElementById('proximity_list')?.value || '';
            data.positions = proximityText.split('\n')
                .filter(line => line.trim() && !line.startsWith('#'))
                .map(line => {
                    const parts = line.split(',').map(p => p.trim());
                    return [
                        parseFloat(parts[0]),
                        parseFloat(parts[1]),
                        parts[2] ? parseFloat(parts[2]) : null
                    ];
                });
            const default_radius = document.getElementById('default_radius_arcsec')?.value;
            if (default_radius) data.default_radius_arcsec = parseFloat(default_radius);
        }
        
        console.log('Final query data:', data);
        
        // Add column filters from options table
        const columnFilters = {};
        if (this.config && this.config.columns) {
            this.config.columns.forEach(col => {
                // Check for min/max inputs (for id, ra, dec)
                const minVal = document.getElementById(`filter_min_${col.key}`)?.value;
                const maxVal = document.getElementById(`filter_max_${col.key}`)?.value;
                // Check for single value input (for other columns)
                const value = document.getElementById(`filter_value_${col.key}`)?.value;
                
                if (minVal || maxVal) {
                    columnFilters[col.key] = { min: minVal || null, max: maxVal || null };
                } else if (value) {
                    columnFilters[col.key] = { value: value };
                }
            });
        }
        data.filters = columnFilters;
        
        // Add sort column
        const sortColumn = document.querySelector('input[name="sort_column"]:checked')?.value;
        if (sortColumn) {
            data.sort_column = sortColumn;
        }
        
        // Add visible columns
        const visibleColumns = [];
        if (this.config && this.config.columns) {
            this.config.columns.forEach(col => {
                const checkbox = document.getElementById(`show_col_${col.key}`);
                if (checkbox && checkbox.checked) {
                    visibleColumns.push(col.key);
                }
            });
        }
        data.visible_columns = visibleColumns.length > 0 ? visibleColumns : null;
        
        return data;
    }
}

