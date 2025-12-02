/**
 * TAP (Table Access Protocol) Service Client
 */
class TAPClient {
    constructor(baseUrl = '/api/tap') {
        this.baseUrl = baseUrl;
    }
    
    async getCapabilities() {
        try {
            const response = await fetch(`${this.baseUrl}/capabilities`);
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            return await response.json();
        } catch (error) {
            console.error('TAP capabilities error:', error);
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
            console.error('TAP tables error:', error);
            throw error;
        }
    }
    
    async query(query, format = 'json', maxrec = 2000) {
        try {
            const params = new URLSearchParams({
                QUERY: query,
                FORMAT: format,
                MAXREC: maxrec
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
                return await response.text();
            }
        } catch (error) {
            console.error('TAP query error:', error);
            throw error;
        }
    }
    
    async queryPost(query, format = 'json', maxrec = 2000) {
        try {
            const response = await fetch(`${this.baseUrl}/query`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    query: query,
                    format: format,
                    maxrec: maxrec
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
                return await response.text();
            }
        } catch (error) {
            console.error('TAP query error:', error);
            throw error;
        }
    }
}

