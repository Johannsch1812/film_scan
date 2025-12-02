/**
 * Name Resolver Utility
 * Resolves astronomical object names to coordinates using SIMBAD or Sesame service
 */
class NameResolver {
    constructor(resolver = 'sesame') {
        this.cache = new Map();
        this.resolver = resolver; // 'sesame' or 'simbad'
    }
    
    async resolve(name, resolver = null) {
        if (!name || name.trim() === '') {
            return { success: false, error: 'Object name is required' };
        }
        
        const resolverToUse = resolver || this.resolver;
        const cacheKey = `${name.toLowerCase()}:${resolverToUse}`;
        
        // Check cache
        const cached = this.cache.get(cacheKey);
        if (cached) {
            return cached;
        }
        
        try {
            const response = await fetch('/api/name-resolver', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ 
                    name: name.trim(),
                    resolver: resolverToUse
                })
            });
            
            const result = await response.json();
            
            // Cache successful results
            if (result.success) {
                this.cache.set(cacheKey, result);
            }
            
            return result;
        } catch (error) {
            console.error('Name resolution error:', error);
            return {
                success: false,
                error: `Failed to resolve name: ${error.message}`
            };
        }
    }
    
    displayResolvedInfo(containerId, result) {
        const container = document.getElementById(containerId);
        if (!container) return;
        
        if (result.success && result.ra !== null && result.dec !== null) {
            const resolverName = result.resolver === 'simbad' ? 'SIMBAD' : 'Sesame';
            container.innerHTML = `
                <strong>Resolved (${resolverName}):</strong> ${result.name}<br>
                RA: ${result.ra.toFixed(6)}°<br>
                Dec: ${result.dec.toFixed(6)}°
            `;
            container.classList.remove('hidden');
        } else {
            container.innerHTML = `<strong>Error:</strong> ${result.error || 'Could not resolve object name'}`;
            container.classList.remove('hidden');
        }
    }
}

