/**
 * Options Table Builder
 * Builds the options table with column selection, sorting, and filtering
 */

class OptionsTableBuilder {
    constructor(config) {
        this.config = config;
    }
    
    build(containerId) {
        const container = document.getElementById(containerId);
        if (!container || !this.config || !this.config.columns) return;
        
        let html = `
            <table class="options-table">
                <thead>
                    <tr>
                        <th>show<br>column</th>
                        <th>sort by<br>column</th>
                        <th>name</th>
                        <th colspan="2">value</th>
                        <th>Example</th>
                        <th>description</th>
                    </tr>
                    <tr>
                        <th>
                            <input type="checkbox" id="select_all_columns" checked>
                        </th>
                        <th></th>
                        <th></th>
                        <th>min</th>
                        <th>max</th>
                        <th></th>
                        <th></th>
                    </tr>
                </thead>
                <tbody>
        `;
        
        // First group: id, ra, dec (with min/max inputs)
        const firstGroup = ['id', 'ra', 'dec'];
        firstGroup.forEach(key => {
            const col = this.config.columns.find(c => c.key === key);
            if (!col) return;
            
            const sampleValue = this._getSampleValue(col.key);
            const isChecked = true;
            const isSortSelected = col.key === 'date_o';
            
            html += `
                <tr data-column="${col.key}">
                    <td>
                        <input type="checkbox" id="show_col_${col.key}" ${isChecked ? 'checked' : ''}>
                    </td>
                    <td>
                        <input type="radio" name="sort_column" value="${col.key}" id="sort_${col.key}" ${isSortSelected ? 'checked' : ''} ${!col.sortable ? 'disabled' : ''}>
                    </td>
                    <td>${col.label}</td>
                    <td>
                        <input type="text" id="filter_min_${col.key}" placeholder="min" style="width: 100%; padding: 0.25rem;">
                    </td>
                    <td>
                        <input type="text" id="filter_max_${col.key}" placeholder="max" style="width: 100%; padding: 0.25rem;">
                    </td>
                    <td>${sampleValue}</td>
                    <td>${col.description || ''}</td>
                </tr>
            `;
        });
        
        // Separator row
        html += `
                    <tr>
                        <td></td>
                        <td></td>
                        <td></td>
                        <td colspan="3">value</td>
                        <td></td>
                    </tr>
                </tbody>
                <tbody>
        `;
        
        // Second group: all other columns (with single value input)
        this.config.columns.forEach((col) => {
            if (firstGroup.includes(col.key)) return; // Skip already added columns
            
            const sampleValue = this._getSampleValue(col.key);
            const isChecked = true;
            const isSortSelected = col.key === 'date_o';
            
            html += `
                <tr data-column="${col.key}">
                    <td>
                        <input type="checkbox" id="show_col_${col.key}" ${isChecked ? 'checked' : ''}>
                    </td>
                    <td>
                        <input type="radio" name="sort_column" value="${col.key}" id="sort_${col.key}" ${isSortSelected ? 'checked' : ''} ${!col.sortable ? 'disabled' : ''}>
                    </td>
                    <td>${col.label}</td>
                    <td colspan="2">
                        <input type="text" id="filter_value_${col.key}" placeholder="value" style="width: 100%; padding: 0.25rem;">
                    </td>
                    <td>${sampleValue}</td>
                    <td>${col.description || ''}</td>
                </tr>
            `;
        });
        
        html += `
                </tbody>
            </table>
            <button type="submit" class="btn" style="margin-top: 1rem;">Submit</button>
        `;
        
        container.innerHTML = html;
        
        // Add event listener for select all checkbox
        const selectAllCheckbox = document.getElementById('select_all_columns');
        if (selectAllCheckbox) {
            selectAllCheckbox.addEventListener('change', (e) => {
                const checkboxes = container.querySelectorAll('input[type="checkbox"][id^="show_col_"]');
                checkboxes.forEach(cb => {
                    cb.checked = e.target.checked;
                });
            });
        }
        
        // Add event listener for Submit button - trigger form submission
        const submitBtn = container.querySelector('button[type="submit"]');
        if (submitBtn) {
            submitBtn.addEventListener('click', (e) => {
                e.preventDefault();
                const form = document.getElementById('queryForm');
                if (form) {
                    form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
                }
            });
        }
    }
    
    _getSampleValue(key) {
        // Sample values based on the reference
        const samples = {
            'id': '23',
            'telescop': '90',
            'sz_pla': '16*16',
            'cd_pla': 'SD1351',
            'qua_pla': '1',
            'object': 'OF 038',
            'date_o': '1981-11-07',
            'start_o': '02:37:00',
            'stop_o': 'None',
            'exp_o': '5m',
            'filter_o': 'GG13',
            'observer': 'None',
            'filename': 'BJ8103SD1351001',
            'imagetyp': '103aO',
            'ra': '213.916',
            'dec': '29.483333333333334'
        };
        return samples[key] || '';
    }
}

