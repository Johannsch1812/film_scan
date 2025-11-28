/**
 * Aladin Lite Viewer Utility for v2
 * Enhanced version with better FITS loading support
 */
class AladinViewer {
    constructor(containerId) {
        this.containerId = containerId;
        this.aladin = null;
        this.container = document.getElementById(containerId);
    }
    
    init(fov = 1.0, target = "0 0") {
        if (!this.container) {
            console.error(`Container ${this.containerId} not found`);
            return;
        }
        
        // Initialize Aladin Lite
        this.aladin = A.aladin(`#${this.containerId}`, {
            survey: "P/DSS2/color",
            fov: fov,
            target: target,
            showReticle: true,
            showFullscreenControl: true,
            showZoomControl: true,
            showLayersControl: true
        });
        
        this.container.classList.remove('hidden');
        return this.aladin;
    }
    
    loadFITS(fitsUrl, ra, dec, fov = null) {
        if (!this.aladin) {
            this.init(fov || 0.1, `${ra} ${dec}`);
        }
        
        // Remove all existing overlays (close previous image)
        try {
            this.aladin.removeAllOverlays();
        } catch (e) {
            try {
                this.aladin.removeLayers();
            } catch (e2) {
                console.warn('Could not remove overlays:', e2);
            }
        }
        
        // Set target
        if (ra !== undefined && dec !== undefined && ra !== 0 && dec !== 0) {
            this.aladin.setTarget(`${ra} ${dec}`);
        }
        
        // Set FOV if provided
        const targetFov = fov || 0.1;
        this.aladin.setFov(targetFov);
        
        // Load FITS file as an image overlay
        try {
            // Aladin Lite v3 API: use A.fits() to create a FITS overlay
            const fitsOverlay = A.fits({
                url: fitsUrl,
                color: 'red',
                opacity: 0.8
            });
            
            this.aladin.addOverlay(fitsOverlay);
        } catch (error) {
            console.error('Error loading FITS file with A.fits():', error);
            // Alternative: try using setOverlayImageLayer
            try {
                this.aladin.setOverlayImageLayer({
                    url: fitsUrl,
                    format: 'fits'
                });
            } catch (e) {
                console.error('Failed to load FITS:', e);
            }
        }
        
        // Show the container
        this.show();
        
        return this.aladin;
    }
    
    show() {
        if (this.container) {
            this.container.classList.remove('hidden');
        }
    }
    
    hide() {
        if (this.container) {
            this.container.classList.add('hidden');
        }
    }
    
    setTarget(ra, dec) {
        if (this.aladin) {
            this.aladin.setTarget(`${ra} ${dec}`);
        }
    }
    
    setFov(fov) {
        if (this.aladin) {
            this.aladin.setFov(fov);
        }
    }
    
    addMarker(ra, dec, label = '') {
        if (!this.aladin) {
            this.init();
        }
        
        const marker = A.marker(ra, dec, {
            popupTitle: label,
            popupDesc: `RA: ${ra}°, Dec: ${dec}°`
        });
        
        this.aladin.addOverlay(marker);
        return marker;
    }
    
    drawCone(ra, dec, radiusArcsec) {
        if (!this.aladin) {
            this.init();
        }
        
        const radiusDeg = radiusArcsec / 3600.0;
        const circle = A.circle(ra, dec, radiusDeg, {
            color: '#ff0000',
            lineWidth: 2,
            opacity: 0.5
        });
        
        this.aladin.addOverlay(circle);
        return circle;
    }
    
    drawRectangle(minRA, minDec, maxRA, maxDec) {
        if (!this.aladin) {
            this.init();
        }
        
        const centerRA = (minRA + maxRA) / 2;
        const centerDec = (minDec + maxDec) / 2;
        const width = maxRA - minRA;
        const height = maxDec - minDec;
        
        const rect = A.polyline([
            [minRA, minDec],
            [maxRA, minDec],
            [maxRA, maxDec],
            [minRA, maxDec],
            [minRA, minDec]
        ], {
            color: '#ff0000',
            lineWidth: 2,
            opacity: 0.5
        });
        
        this.aladin.addOverlay(rect);
        return rect;
    }
}

