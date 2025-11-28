/**
 * Aladin Lite Viewer Utility
 * Reusable component for displaying FITS images in Aladin Lite
 */

class AladinViewer {
    constructor(containerId) {
        this.containerId = containerId;
        this.aladin = null;
        this.container = document.getElementById(containerId);
    }
    
    init(fov = 0.5) {
        if (!this.container) {
            console.error(`Container ${this.containerId} not found`);
            return;
        }
        
        // Initialize Aladin Lite
        this.aladin = A.aladin(`#${this.containerId}`, {
            survey: "P/DSS2/color",
            fov: fov,
            target: "0 0"
        });
        
        this.container.classList.remove('hidden');
        return this.aladin;
    }
    
    loadFITS(fitsUrl, ra, dec, fov = null) {
        if (!this.aladin) {
            this.init(fov || 0.1);
        }
        
        // Remove all existing overlays/layers (close previous image)
        try {
            this.aladin.removeAllOverlays();
        } catch (e) {
            // Fallback for different API versions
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
        
        // Set FOV if provided, otherwise use default for stamp images
        const targetFov = fov || 0.1;
        this.aladin.setFov(targetFov);
        
        // Load FITS file as an image overlay
        // Aladin Lite v3 API: use A.fits() to create a FITS overlay
        try {
            // Create a FITS overlay using Aladin Lite v3 API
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
                console.error('Failed to load FITS with setOverlayImageLayer:', e);
                // Last resort: try loading as image survey
                try {
                    const fitsSurvey = A.imageSurvey('FITS', 'FITS', fitsUrl, 'equatorial', targetFov);
                    this.aladin.setImageSurvey(fitsSurvey);
                } catch (e2) {
                    console.error('All FITS loading methods failed:', e2);
                }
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
}

