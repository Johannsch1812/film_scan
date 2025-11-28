/**
 * Film Scan dataset-specific JavaScript
 * Coordinates query building, API calls, and result rendering
 */

let queryBuilder, aladinViewer, optionsTableBuilder;
let datasetId = null;

document.addEventListener('DOMContentLoaded', async () => {
    // Get dataset ID from form
    const form = document.getElementById('queryForm');
    datasetId = form ? form.getAttribute('data-dataset-id') : 'film_scan';
    
    // Initialize components
    queryBuilder = new QueryBuilder(datasetId);
    await queryBuilder.loadConfig();
    
    // Build query form
    queryBuilder.buildForm('queryForm');
    
    // Build options table
    optionsTableBuilder = new OptionsTableBuilder(queryBuilder.config);
    optionsTableBuilder.build('optionsTableContainer');
    
    // Initialize Aladin viewer (hidden initially)
    aladinViewer = new AladinViewer('aladinContainer');
    
    // Attach form submit handler
    form.addEventListener('submit', handleQuery);
});

async function handleQuery(e) {
    e.preventDefault();
    
    const queryData = queryBuilder.getQueryData();
    if (!queryData) return;
    
    try {
        const response = await fetch(`/api/query/${datasetId}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(queryData)
        });
        
        if (!response.ok) {
            throw new Error(`Query failed: ${response.statusText}`);
        }
        
        // Handle different output formats
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('text/csv')) {
            // Download CSV
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${datasetId}_results.csv`;
            a.click();
            return;
        }
        
        const result = await response.json();
        
        if (result.success && result.results) {
            // Redirect to results page with query parameters
            const queryParams = new URLSearchParams();
            
            // Add all query data to URL parameters
            Object.keys(queryData).forEach(key => {
                const value = queryData[key];
                // Skip null, undefined, empty strings, and NaN values
                if (value !== null && value !== undefined && value !== '' && !(typeof value === 'number' && isNaN(value))) {
                    if (typeof value === 'object' && !Array.isArray(value)) {
                        // For objects, stringify and encode
                        queryParams.append(key, encodeURIComponent(JSON.stringify(value)));
                    } else if (Array.isArray(value)) {
                        // For arrays, stringify and encode
                        queryParams.append(key, encodeURIComponent(JSON.stringify(value)));
                    } else {
                        // For primitives, add directly
                        queryParams.append(key, value);
                    }
                }
            });
            
            // Debug: Log what we're redirecting with
            console.log('Redirecting to results with query params:', queryParams.toString());
            console.log('Query data:', queryData);
            
            // Redirect to results page
            window.location.href = `/results/${datasetId}?${queryParams.toString()}`;
        } else {
            alert('No results found');
        }
    } catch (error) {
        console.error('Query error:', error);
        alert(`Error: ${error.message}`);
    }
}

