/**
 * ADSQ (Astronomical Data Service Query) Client
 */
class ADSQClient {
    constructor(baseUrl = '/api/adsq') {
        this.baseUrl = baseUrl;
    }
    
    async getInfo() {
        try {
            const response = await fetch(`${this.baseUrl}/info`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } catch (error) {
            console.error('ADSQ info error:', error);
            throw error;
        }
    }
    
    async getTables() {
        try {
            const response = await fetch(`${this.baseUrl}/tables`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const data = await response.json();
            return data.tables || [];
        } catch (error) {
            console.error('ADSQ tables error:', error);
            throw error;
        }
    }
    
    async query(query, format = 'json') {
        try {
            const params = new URLSearchParams({
                query: query,
                format: format
            });
            
            const response = await fetch(`${this.baseUrl}/query?${params}`);
            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: response.statusText }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }
            
            if (format === 'json') {
                return await response.json();
            } else if (format === 'csv') {
                return await response.text();
            } else {
                return await response.json();
            }
        } catch (error) {
            console.error('ADSQ query error:', error);
            throw error;
        }
    }
    
    async queryPost(query, format = 'json') {
        try {
            const response = await fetch(`${this.baseUrl}/query`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    query: query,
                    format: format
                })
            });
            
            if (!response.ok) {
                const error = await response.json().catch(() => ({ error: response.statusText }));
                throw new Error(error.error || `HTTP ${response.status}`);
            }
            
            if (format === 'json') {
                return await response.json();
            } else if (format === 'csv') {
                return await response.text();
            } else {
                return await response.json();
            }
        } catch (error) {
            console.error('ADSQ query error:', error);
            throw error;
        }
    }
}

