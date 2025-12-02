/**
 * Aladin Lite Viewer Utility for v2
 * Enhanced version with better FITS loading support
 */
class AladinViewer {
    constructor(containerId) {
        this.containerId = containerId;
        this.aladin = null;
        this.container = document.getElementById(containerId);
        this.logger = typeof webportalLogger !== 'undefined' ? webportalLogger : null;
        if (this.logger) {
            this.logger.info('ALADIN_VIEWER', 'AladinViewer initialized', {
                containerId: containerId
            });
        }
    }
    
    async init(fov = 1.0, target = "0 0") {
        const startTime = Date.now();
        
        if (this.logger) {
            this.logger.aladin('init', { fov: fov, target: target, containerId: this.containerId });
        }
        
        if (!this.container) {
            if (this.logger) {
                this.logger.error('ALADIN_INIT', `Container ${this.containerId} not found`);
            }
            // Only log critical errors - container not found is critical
            return;
        }
        
        // Check if Aladin Lite is loaded
        if (typeof A === 'undefined') {
            const errorMsg = 'Aladin Lite (A) is not defined. Make sure the Aladin Lite script is loaded.';
            if (this.logger) {
                this.logger.error('ALADIN_INIT', errorMsg);
            }
            // Only log critical errors - Aladin not loaded is critical
            throw new Error(errorMsg);
        }
        
        // Use A.init.then() for v3 API (as per documentation)
        if (typeof A.init !== 'undefined' && typeof A.init.then === 'function') {
            await A.init.then(() => {
                // Initialize Aladin Lite
                // Use direct survey URL to avoid CORS issues with faster mirror detection
                // Instead of "P/DSS2/color" which triggers faster mirror detection,
                // we can use a direct CDS URL that supports CORS
                this.aladin = A.aladin(`#${this.containerId}`, {
                    // Use CDS survey directly (supports CORS) instead of triggering faster mirror detection
                    survey: "https://alasky.cds.unistra.fr/DSS/DSSColor",
                    fov: fov,
                    target: target,
                    showReticle: true,
                    showFullscreenControl: true,
                    showZoomControl: true,
                    showLayersControl: true,
                    cooFrame: "J2000"
                });
                
                this.container.classList.remove('hidden');
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('init', { 
                        success: true, 
                        method: 'A.init.then()',
                        duration: duration
                    });
                }
                // Aladin Lite viewer initialized successfully
            });
        } else {
            // Fallback: direct initialization (older API or if A.init is not available)
            // Use direct survey URL to avoid CORS issues with faster mirror detection
            try {
                this.aladin = A.aladin(`#${this.containerId}`, {
                    survey: "https://alasky.cds.unistra.fr/DSS/DSSColor",
                    fov: fov,
                    target: target,
                    showReticle: true,
                    showFullscreenControl: true,
                    showZoomControl: true,
                    showLayersControl: true,
                    cooFrame: "J2000"
                });
                
                this.container.classList.remove('hidden');
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('init', { 
                        success: true, 
                        method: 'direct',
                        duration: duration
                    });
                }
                // Aladin Lite viewer initialized successfully (direct)
            } catch (error) {
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.error('ALADIN_INIT', 'Error initializing Aladin Lite', {
                        duration: duration,
                        method: 'direct'
                    }, error);
                }
                // Error initializing Aladin Lite (critical - will throw)
                throw error;
            }
        }
        
        return this.aladin;
    }
    
    async loadFITS(fitsUrl, ra, dec, fov = null) {
        const startTime = Date.now();
        
        if (this.logger) {
            this.logger.aladin('loadFITS', {
                fitsUrl: fitsUrl,
                ra: ra,
                dec: dec,
                fov: fov
            });
        }
        
        if (!this.aladin) {
            await this.init(fov || 0.1, `${ra} ${dec}`);
        }
        
        // Loading FITS image
        
        // Remove all existing overlays (close previous image)
        try {
            this.aladin.removeAllOverlays();
        } catch (e) {
            try {
                this.aladin.removeLayers();
            } catch (e2) {
                // Could not remove overlays (non-critical)
            }
        }
        
        // Try displayFITS first (official v3 API) - simple approach with just URL
        // This is the simplest method and should work if WCS headers are present
        if (typeof this.aladin.displayFITS === 'function') {
            try {
                // Trying displayFITS with URL (simple approach)
                if (this.logger) {
                    this.logger.aladin('loadFITS', { method: 'displayFITS (simple)', fitsUrl: fitsUrl });
                }
                
                // Simple call - just pass the URL (like in backup code)
                // This should work if the FITS file has WCS headers
                this.aladin.displayFITS(fitsUrl);
                
                // Center view if coordinates provided
                if (ra !== undefined && dec !== undefined && ra !== 0 && dec !== 0) {
                    if (typeof this.aladin.gotoRaDec === 'function') {
                        this.aladin.gotoRaDec(ra, dec);
                    }
                }
                if (fov) {
                    if (typeof this.aladin.setFov === 'function') {
                        this.aladin.setFov(fov);
                    }
                }
                
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('loadFITS', {
                        success: true,
                        method: 'displayFITS (simple)',
                        duration: duration
                    });
                }
                // FITS loading initiated with displayFITS (simple)
                this.show();
                return this.aladin;
            } catch (error) {
                if (this.logger) {
                    this.logger.debug('ALADIN_LOAD_FITS', 'displayFITS (simple) failed, trying fallback', {
                        error: error?.message || String(error)
                    });
                }
                // Don't log fallback attempts to console - they're expected behavior
                // Continue to fallback methods
                this._loadFITSFallback(fitsUrl, ra, dec, fov, startTime);
            }
        } else {
            // displayFITS not available, use fallback methods
            this._loadFITSFallback(fitsUrl, ra, dec, fov, startTime);
        }
        
        return this.aladin;
    }
    
    _loadFITSFallback(fitsUrl, ra, dec, fov, startTime = null) {
        // Using fallback method to load FITS
        
        if (!startTime) {
            startTime = Date.now();
        }
        
        if (this.logger) {
            this.logger.aladin('loadFITS_fallback', {
                fitsUrl: fitsUrl,
                ra: ra,
                dec: dec,
                fov: fov
            });
        }
        
        // Set target first - use gotoRaDec (v3 API) or fallback to string format
        if (ra !== undefined && dec !== undefined && ra !== 0 && dec !== 0) {
            if (typeof this.aladin.gotoRaDec === 'function') {
                this.aladin.gotoRaDec(ra, dec);
            } else if (typeof this.aladin.setTarget === 'function') {
                this.aladin.setTarget(`${ra} ${dec}`);
            }
        }
        
        // Set FOV if provided
        const targetFov = fov || 0.1;
        if (typeof this.aladin.setFov === 'function') {
            this.aladin.setFov(targetFov);
        }
        
        // Method 2: Try A.image() with addLayer (Aladin Lite v3 API)
        if (typeof A !== 'undefined' && typeof A.image === 'function') {
            try {
                // Trying A.image() with addLayer (v3 API)
                if (this.logger) {
                    this.logger.aladin('loadFITS_fallback', { method: 'A.image() + addLayer', fitsUrl: fitsUrl });
                }
                // According to v3 API: A.image(url) creates an image layer, then use addLayer
                const fitsImage = A.image(fitsUrl);
                
                // Try addLayer (v3 API method)
                if (typeof this.aladin.addLayer === 'function') {
                    this.aladin.addLayer(fitsImage);
                    const duration = Date.now() - startTime;
                    if (this.logger) {
                        this.logger.aladin('loadFITS', {
                            success: true,
                            method: 'A.image() + addLayer',
                            duration: duration
                        });
                    }
                    // FITS loaded using A.image() + addLayer (v3 API)
                    this.show();
                    return;
                }
                // Try setOverlayImageLayer as fallback
                else if (typeof this.aladin.setOverlayImageLayer === 'function') {
                    this.aladin.setOverlayImageLayer(fitsImage);
                    const duration = Date.now() - startTime;
                    if (this.logger) {
                        this.logger.aladin('loadFITS', {
                            success: true,
                            method: 'A.image() + setOverlayImageLayer',
                            duration: duration
                        });
                    }
                    // FITS loaded using A.image() + setOverlayImageLayer
                    this.show();
                    return;
                } 
                // Try addNewImageLayer as alternative
                else if (typeof this.aladin.addNewImageLayer === 'function') {
                    this.aladin.addNewImageLayer(fitsImage);
                    const duration = Date.now() - startTime;
                    if (this.logger) {
                        this.logger.aladin('loadFITS', {
                            success: true,
                            method: 'A.image() + addNewImageLayer',
                            duration: duration
                        });
                    }
                    // FITS loaded using A.image() + addNewImageLayer
                    this.show();
                    return;
                } 
                // Fallback to addOverlay
                else if (typeof this.aladin.addOverlay === 'function') {
                    this.aladin.addOverlay(fitsImage);
                    const duration = Date.now() - startTime;
                    if (this.logger) {
                        this.logger.aladin('loadFITS', {
                            success: true,
                            method: 'A.image() + addOverlay',
                            duration: duration
                        });
                    }
                    // FITS loaded using A.image() + addOverlay
                    this.show();
                    return;
                }
            } catch (e) {
                if (this.logger) {
                    this.logger.debug('ALADIN_LOAD_FITS', 'A.image() method failed, trying next method', {
                        error: e.message || String(e)
                    });
                }
                // Don't log fallback attempts to console - they're expected behavior
            }
        }
        
        // Method 2b: Try A.createImageFITS (if available in v3)
        if (typeof A !== 'undefined' && typeof A.createImageFITS === 'function') {
            try {
                // Trying A.createImageFITS
                const fitsImage = A.createImageFITS(fitsUrl);
                if (typeof this.aladin.setOverlayImageLayer === 'function') {
                    this.aladin.setOverlayImageLayer(fitsImage);
                    // FITS loaded using A.createImageFITS + setOverlayImageLayer
                    this.show();
                    return;
                }
            } catch (e) {
                if (this.logger) {
                    this.logger.debug('ALADIN_LOAD_FITS', 'A.createImageFITS failed, trying next method', {
                        error: e.message || String(e)
                    });
                }
                // Don't log fallback attempts to console - they're expected behavior
            }
        }
        
        // Method 3: Try addLayer with URL directly (v3 API)
        try {
            if (typeof A !== 'undefined' && typeof A.image === 'function' && typeof this.aladin.addLayer === 'function') {
                // Trying addLayer with A.image() URL directly (v3 API)
                if (this.logger) {
                    this.logger.aladin('loadFITS_fallback', { method: 'addLayer with A.image() URL', fitsUrl: fitsUrl });
                }
                const imageLayer = A.image(fitsUrl);
                this.aladin.addLayer(imageLayer);
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('loadFITS', {
                        success: true,
                        method: 'addLayer with A.image() URL',
                        duration: duration
                    });
                }
                // FITS loaded using addLayer with A.image() URL (v3 API)
                this.show();
                return;
            }
        } catch (e) {
            if (this.logger) {
                this.logger.debug('ALADIN_LOAD_FITS', 'addLayer with A.image() URL failed, trying next method', {
                    error: e.message || String(e)
                });
            }
            // Don't log fallback attempts to console - they're expected behavior
        }
        
        // Method 3b: Try setOverlayImageLayer with URL directly (fallback)
        try {
            if (typeof this.aladin.setOverlayImageLayer === 'function') {
                // Trying setOverlayImageLayer with URL directly (fallback)
                if (this.logger) {
                    this.logger.aladin('loadFITS_fallback', { method: 'setOverlayImageLayer with URL', fitsUrl: fitsUrl });
                }
                this.aladin.setOverlayImageLayer({
                    url: fitsUrl,
                    format: 'fits'
                });
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('loadFITS', {
                        success: true,
                        method: 'setOverlayImageLayer with URL',
                        duration: duration
                    });
                }
                // FITS loaded using setOverlayImageLayer with URL
                this.show();
                return;
            }
        } catch (e) {
            if (this.logger) {
                this.logger.warn('ALADIN_LOAD_FITS', 'setOverlayImageLayer with URL failed', {
                    error: e.message || String(e)
                });
            }
            // setOverlayImageLayer failed, trying next method
        }
        
        // Method 4: Try A.fits() if available
        try {
            if (typeof A !== 'undefined' && typeof A.fits === 'function') {
                // Trying A.fits()
                if (this.logger) {
                    this.logger.aladin('loadFITS_fallback', { method: 'A.fits()', fitsUrl: fitsUrl });
                }
                const fitsOverlay = A.fits({
                    url: fitsUrl,
                    color: 'red',
                    opacity: 0.8
                });
                this.aladin.addOverlay(fitsOverlay);
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('loadFITS', {
                        success: true,
                        method: 'A.fits()',
                        duration: duration
                    });
                }
                // FITS loaded using A.fits()
                this.show();
                return;
            }
        } catch (e) {
            if (this.logger) {
                this.logger.warn('ALADIN_LOAD_FITS', 'A.fits() method failed', {
                    error: e.message || String(e)
                });
            }
            // A.fits() method failed, trying next method
        }
        
        // Method 5: Try A.imageSurvey (last resort - recreate viewer with FITS as base survey)
        try {
            if (typeof A !== 'undefined' && typeof A.imageSurvey === 'function') {
                // Trying A.imageSurvey (recreate viewer)
                if (this.logger) {
                    this.logger.aladin('loadFITS_fallback', { method: 'A.imageSurvey', fitsUrl: fitsUrl });
                }
                const targetFov = fov || 0.1;
                const targetRA = ra !== undefined && !isNaN(ra) ? ra : 0;
                const targetDec = dec !== undefined && !isNaN(dec) ? dec : 0;
                
                // Create FITS survey and recreate viewer
                const fitsSurvey = A.imageSurvey('FITS', fitsUrl, 'equatorial', targetFov);
                this.aladin = A.aladin(`#${this.containerId}`, {
                    survey: fitsSurvey,
                    fov: targetFov,
                    target: `${targetRA} ${targetDec}`,
                    showReticle: true,
                    showFullscreenControl: true,
                    showZoomControl: true,
                    showLayersControl: true,
                    cooFrame: "J2000"
                });
                
                const duration = Date.now() - startTime;
                if (this.logger) {
                    this.logger.aladin('loadFITS', {
                        success: true,
                        method: 'A.imageSurvey (recreate viewer)',
                        duration: duration
                    });
                }
                // FITS loaded using A.imageSurvey (recreated viewer)
                this.show();
                return;
            }
        } catch (e) {
            if (this.logger) {
                this.logger.warn('ALADIN_LOAD_FITS', 'A.imageSurvey method failed', {
                    error: e.message || String(e)
                });
            }
            // A.imageSurvey method failed
        }
        
        // All methods failed
        const duration = Date.now() - startTime;
        if (this.logger) {
            this.logger.error('ALADIN_LOAD_FITS', 'All FITS loading methods failed', {
                fitsUrl: fitsUrl,
                duration: duration,
                methodsTried: ['A.image()', 'A.createImageFITS', 'setOverlayImageLayer', 'A.fits()']
            });
        }
        // All FITS loading methods failed
        alert('Failed to load FITS image. The file may be missing WCS headers or there may be a CORS issue. Please check the browser console for details.');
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
        if (this.logger) {
            this.logger.aladin('setTarget', { ra: ra, dec: dec });
        }
        if (this.aladin) {
            // Try gotoRaDec first (more reliable), fallback to setTarget
            if (typeof this.aladin.gotoRaDec === 'function') {
                this.aladin.gotoRaDec(ra, dec);
            } else {
                this.aladin.setTarget(`${ra} ${dec}`);
            }
        }
    }
    
    setFov(fov) {
        if (this.aladin) {
            this.aladin.setFov(fov);
        }
    }
    
    async addMarker(ra, dec, label = '') {
        if (!this.aladin) {
            await this.init();
        }
        
        try {
            // Try Aladin Lite v3 API for markers
            // In v3, markers might be created differently
            if (typeof A !== 'undefined') {
                // Method 1: Try A.marker() if available
                if (typeof A.marker === 'function') {
                    try {
                        const marker = A.marker(ra, dec, {
                            popupTitle: label,
                            popupDesc: `RA: ${ra}°, Dec: ${dec}°`
                        });
                        this.aladin.addOverlay(marker);
                        return marker;
                    } catch (e) {
                        // A.marker() failed, trying alternative method
                    }
                }
                
                // Method 2: Try creating a catalog overlay with a single source
                if (typeof A.catalog === 'function') {
                    try {
                        const catalog = A.catalog({
                            name: label || 'Results',
                            sourceSize: 8,
                            color: '#ff0000'
                        });
                        catalog.addSources([{ ra: ra, dec: dec, name: label }]);
                        this.aladin.addOverlay(catalog);
                        return catalog;
                    } catch (e) {
                        // A.catalog() failed
                    }
                }
                
                // Method 3: Just set target (fallback - no visual marker)
                // Could not create marker, just setting target
                this.setTarget(ra, dec);
                return null;
            }
        } catch (error) {
            // Error adding marker (non-critical)
            // Fallback: just set target
            this.setTarget(ra, dec);
            return null;
        }
    }
    
    async drawCone(ra, dec, radiusArcsec) {
        if (!this.aladin) {
            await this.init();
        }
        
        try {
            const radiusDeg = radiusArcsec / 3600.0;
            
            // Try Aladin Lite v3 API for circles
            if (typeof A !== 'undefined' && typeof A.circle === 'function') {
                try {
                    const circle = A.circle(ra, dec, radiusDeg, {
                        color: '#ff0000',
                        lineWidth: 2,
                        opacity: 0.5
                    });
                    // Wrap addOverlay in try-catch to handle API incompatibilities
                    if (circle && typeof this.aladin.addOverlay === 'function') {
                        try {
                            this.aladin.addOverlay(circle);
                            if (this.logger) {
                                this.logger.aladin('drawCone', {
                                    ra: ra,
                                    dec: dec,
                                    radiusArcsec: radiusArcsec,
                                    success: true
                                });
                            }
                            return circle;
                        } catch (addError) {
                            // addOverlay failed - likely API incompatibility (e.g., setView is not a function)
                            // Silently fail - this is expected in some Aladin Lite versions
                            return null;
                        }
                    } else {
                        return null;
                    }
                } catch (e) {
                    // A.circle() failed, skipping cone visualization
                    return null;
                }
            } else {
                // A.circle() not available, skipping cone visualization
                return null;
            }
        } catch (error) {
            // Error drawing cone, skipping visualization
            return null;
        }
    }
    
    async drawRectangle(minRA, minDec, maxRA, maxDec) {
        if (!this.aladin) {
            await this.init();
        }
        
        try {
            // Try Aladin Lite v3 API for rectangles
            if (typeof A !== 'undefined' && typeof A.polyline === 'function') {
                try {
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
                    // Wrap addOverlay in try-catch to handle API incompatibilities
                    if (rect && typeof this.aladin.addOverlay === 'function') {
                        try {
                            this.aladin.addOverlay(rect);
                            if (this.logger) {
                                this.logger.aladin('drawRectangle', {
                                    minRA: minRA,
                                    minDec: minDec,
                                    maxRA: maxRA,
                                    maxDec: maxDec,
                                    success: true
                                });
                            }
                            return rect;
                        } catch (addError) {
                            // addOverlay failed - likely API incompatibility (e.g., setView is not a function)
                            // Silently fail - this is expected in some Aladin Lite versions
                            return null;
                        }
                    } else {
                        return null;
                    }
                } catch (e) {
                    // A.polyline() failed, skipping rectangle visualization
                    return null;
                }
            } else {
                // A.polyline() not available, skipping rectangle visualization
                return null;
            }
        } catch (error) {
            // Error drawing rectangle, skipping visualization
            return null;
        }
    }
}

