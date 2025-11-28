/**
 * Dropdown menu handlers for results page
 */

function getSelectedIds() {
    // Get selected row IDs from checkboxes
    const checkboxes = document.querySelectorAll('.row-checkbox:checked');
    return Array.from(checkboxes).map(cb => cb.getAttribute('data-row-id'));
}

function getQueryDataFromURL() {
    const urlParams = new URLSearchParams(window.location.search);
    const queryData = {};
    
    for (const [key, value] of urlParams.entries()) {
        if (key === 'filters' || key === 'sites' || key === 'visible_columns' || key === 'positions') {
            try {
                queryData[key] = JSON.parse(decodeURIComponent(value));
            } catch (e) {
                console.warn(`Failed to parse ${key}:`, e);
            }
        } else if (key === 'year_min' || key === 'year_max') {
            queryData[key] = value ? parseInt(value) : null;
        } else if (key === 'radius_arcsec' || key === 'default_radius_arcsec') {
            queryData[key] = value ? parseFloat(value) : null;
        } else if (key === 'min_ra' || key === 'min_dec' || key === 'max_ra' || key === 'max_dec' ||
                   key === 'center_ra' || key === 'center_dec') {
            queryData[key] = value ? parseFloat(value) : null;
        } else {
            queryData[key] = value;
        }
    }
    return queryData;
}

function handleSaveAction(action, datasetId) {
    const queryData = getQueryDataFromURL();
    const isCurrent = action.includes('current');
    const isVOTable = action.includes('votable');
    
    // Determine export type
    const exportType = isVOTable ? 'votable' : 'csv';
    
    // Get selected IDs if saving current page
    if (isCurrent) {
        queryData.selected_ids = getSelectedIds();
        if (queryData.selected_ids.length === 0) {
            alert('Please select at least one row to save');
            return;
        }
    }
    
    queryData.export_type = exportType;
    
    fetch(`/api/export/${datasetId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(queryData)
    })
    .then(response => response.blob())
    .then(blob => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const extension = exportType === 'csv' ? 'csv' : 'xml';
        const prefix = isCurrent ? 'selected' : 'all';
        a.download = `${datasetId}_${prefix}_results.${extension}`;
        a.click();
        window.URL.revokeObjectURL(url);
    })
    .catch(error => {
        console.error('Save error:', error);
        alert(`Error saving file: ${error.message}`);
    });
}

function handleAppAction(action, datasetId) {
    const queryData = getQueryDataFromURL();
    const isCurrent = action.includes('current');
    const isAladin = action.includes('aladin');
    
    // Get selected IDs if opening current page
    if (isCurrent) {
        queryData.selected_ids = getSelectedIds();
        if (queryData.selected_ids.length === 0) {
            alert('Please select at least one row to open');
            return;
        }
    }
    
    const endpoint = isAladin ? `/api/aladin/${datasetId}` : `/api/topcat/${datasetId}`;
    
    fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(queryData)
    })
    .then(response => {
        if (isAladin) {
            return response.json();
        } else {
            // For Topcat, response is a JNLP file
            return response.blob();
        }
    })
    .then(data => {
        if (isAladin) {
            if (data.success) {
                // Open Aladin Lite in new window
                window.open(data.url, '_blank');
            } else {
                alert(`Error: ${data.error || 'Failed to generate URL'}`);
            }
        } else {
            // For Topcat, download and open JNLP file
            // The backend returns a JNLP file that will launch Topcat with the VOTable
            const url = window.URL.createObjectURL(data);
            const a = document.createElement('a');
            a.href = url;
            a.download = `topcat_${datasetId}.jnlp`;
            a.click();
            window.URL.revokeObjectURL(url);
        }
    })
    .catch(error => {
        console.error('App action error:', error);
        alert(`Error: ${error.message}`);
    });
}

function handleDownloadAction(action, datasetId) {
    if (action === 'download-url-list') {
        const queryData = getQueryDataFromURL();
        queryData.export_type = 'url_list';
        
        fetch(`/api/export/${datasetId}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(queryData)
        })
        .then(response => response.blob())
        .then(blob => {
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${datasetId}_url_list.txt`;
            a.click();
            window.URL.revokeObjectURL(url);
        })
        .catch(error => {
            console.error('Download error:', error);
            alert(`Error downloading URL list: ${error.message}`);
        });
    }
}

