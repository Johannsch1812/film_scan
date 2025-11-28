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
    
    async init(fov = 0.5) {
        if (!this.container) {
            console.error(`Container ${this.containerId} not found`);
            return;
        }
        
        // Check if Aladin Lite is loaded
        if (typeof A === 'undefined') {
            const errorMsg = 'Aladin Lite (A) is not defined. Make sure the Aladin Lite script is loaded.';
            console.error(errorMsg);
            if (typeof logDebug === 'function') {
                logDebug(errorMsg, 'error');
            }
            throw new Error(errorMsg);
        }
        
        // Use A.init.then() for v3 API (as per documentation)
        if (typeof A.init !== 'undefined' && typeof A.init.then === 'function') {
            await A.init.then(() => {
                // Initialize Aladin Lite
                this.aladin = A.aladin(`#${this.containerId}`, {
                    survey: "P/DSS2/color",
                    fov: fov,
                    target: "0 0"
                });
                
                this.container.classList.remove('hidden');
                if (typeof logDebug === 'function') {
                    logDebug('Aladin Lite viewer initialized with A.init.then()', 'success');
                }
            });
        } else {
            // Fallback: direct initialization (older API)
            this.aladin = A.aladin(`#${this.containerId}`, {
                survey: "P/DSS2/color",
                fov: fov,
                target: "0 0"
            });
            
            this.container.classList.remove('hidden');
            if (typeof logDebug === 'function') {
                logDebug('Aladin Lite viewer initialized (direct)', 'success');
            }
        }
        
        return this.aladin;
    }
    
    async loadFITS(fitsUrl, ra, dec, fov = null) {
        // Check if Aladin Lite is loaded
        if (typeof A === 'undefined') {
            const errorMsg = 'Aladin Lite (A) is not defined. Waiting for script to load...';
            if (typeof logDebug === 'function') {
                logDebug(errorMsg, 'error');
            } else {
                console.error(errorMsg);
            }
            
            // Try to wait for Aladin Lite to load
            return this._waitForAladinAndLoad(fitsUrl, ra, dec, fov);
        }
        
        // Show container first
        this.show();
        
        // Ensure container has proper size
        if (this.container) {
            if (!this.container.style.width || this.container.style.width === '0px') {
                this.container.style.width = '100%';
                this.container.style.height = '600px';
                this.container.style.minHeight = '400px';
            }
        }
        
        if (!this.aladin) {
            try {
                await this.init(fov || 0.1);
            } catch (e) {
                const errorMsg = `Failed to initialize Aladin: ${e.message}`;
                if (typeof logDebug === 'function') {
                    logDebug(errorMsg, 'error');
                } else {
                    console.error(errorMsg);
                }
                return null;
            }
        }
        
        // Log to debug if available
        if (typeof logDebug === 'function') {
            logDebug(`Loading FITS: ${fitsUrl}`, 'info');
            logDebug(`RA: ${ra}, DEC: ${dec}, FOV: ${fov || 0.1}`, 'info');
        } else {
            console.log('Loading FITS:', { fitsUrl, ra, dec, fov });
        }
        
        // Remove all existing overlays/layers (close previous image)
        try {
            // Try multiple methods to clear previous images
            if (typeof this.aladin.removeOverlays === 'function') {
                this.aladin.removeOverlays();
                if (typeof logDebug === 'function') {
                    logDebug('Removed overlays using removeOverlays', 'info');
                }
            }
            if (typeof this.aladin.removeAllOverlays === 'function') {
                this.aladin.removeAllOverlays();
                if (typeof logDebug === 'function') {
                    logDebug('Removed overlays using removeAllOverlays', 'info');
                }
            }
            if (typeof this.aladin.removeImageLayer === 'function') {
                this.aladin.removeImageLayer();
                if (typeof logDebug === 'function') {
                    logDebug('Removed image layer', 'info');
                }
            }
            if (typeof this.aladin.removeOverlayImageLayer === 'function') {
                this.aladin.removeOverlayImageLayer();
                if (typeof logDebug === 'function') {
                    logDebug('Removed overlay image layer', 'info');
                }
            }
        } catch (e) {
            const msg = `Could not remove overlays: ${e.message || e}`;
            if (typeof logDebug === 'function') {
                logDebug(msg, 'warn');
            } else {
                console.warn(msg);
            }
        }
        
        // Set target and FOV
        const targetFov = fov || 0.1;
        
        if (ra !== undefined && dec !== undefined && ra !== 0 && dec !== 0) {
            // Try different API methods for setting target
            if (typeof this.aladin.gotoObject === 'function') {
                // v3 API: use gotoObject with coordinates
                this.aladin.gotoObject(`${ra} ${dec}`);
                if (typeof logDebug === 'function') {
                    logDebug(`Set target to RA=${ra}, DEC=${dec} using gotoObject`, 'info');
                }
            } else if (typeof this.aladin.setTarget === 'function') {
                // Older API: use setTarget
                this.aladin.setTarget(`${ra} ${dec}`);
                if (typeof logDebug === 'function') {
                    logDebug(`Set target to RA=${ra}, DEC=${dec} using setTarget`, 'info');
                }
            } else if (typeof this.aladin.setView === 'function') {
                // Alternative: use setView
                this.aladin.setView([ra, dec], targetFov);
                if (typeof logDebug === 'function') {
                    logDebug(`Set target to RA=${ra}, DEC=${dec} using setView`, 'info');
                }
            } else {
                // Fallback: recreate viewer with target
                if (typeof logDebug === 'function') {
                    logDebug(`No target method found, recreating viewer with target`, 'warn');
                }
                this.aladin = A.aladin(`#${this.containerId}`, {
                    survey: "P/DSS2/color",
                    fov: targetFov,
                    target: `${ra} ${dec}`
                });
            }
        }
        
        // Set FOV if provided, otherwise use default for stamp images
        if (typeof this.aladin.setFov === 'function') {
            this.aladin.setFov(targetFov);
            if (typeof logDebug === 'function') {
                logDebug(`Set FOV to ${targetFov} degrees`, 'info');
            }
        } else if (typeof this.aladin.setView === 'function' && (ra === undefined || ra === 0)) {
            // Only set FOV if we haven't already set view with coordinates
            this.aladin.setView(null, targetFov);
            if (typeof logDebug === 'function') {
                logDebug(`Set FOV to ${targetFov} degrees using setView`, 'info');
            }
        }
        
        // Load FITS file as an image overlay
        // Aladin Lite v3 API: try multiple methods
        let loaded = false;
        let lastError = null;
        
        // Debug: Log available methods on aladin and A objects
        if (typeof logDebug === 'function') {
            const aladinMethods = Object.getOwnPropertyNames(this.aladin).filter(name => typeof this.aladin[name] === 'function').slice(0, 15);
            logDebug(`Aladin methods: ${aladinMethods.join(', ')}`, 'info');
            if (typeof A !== 'undefined') {
                const aMethods = Object.getOwnPropertyNames(A).filter(name => typeof A[name] === 'function').slice(0, 15);
                logDebug(`A methods: ${aMethods.join(', ')}`, 'info');
            }
        }
        
        // Method 1: Try displayFITS (official v3 API - per documentation)
        // Reference: https://cds-astro.github.io/aladin-lite/ - Aladin class has displayFITS method
        if (!loaded && typeof this.aladin.displayFITS === 'function') {
            try {
                this.aladin.displayFITS(fitsUrl);
                const msg = 'Loaded FITS using displayFITS (official v3 API)';
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'success');
                } else {
                    console.log(msg);
                }
                loaded = true;
            } catch (e) {
                lastError = e;
                const msg = `displayFITS failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        // Method 2: Try using A.image() to create image overlay (official v3 API)
        // Reference: https://cds-astro.github.io/aladin-lite/ - A.image creates Image object
        if (!loaded && typeof A !== 'undefined' && typeof A.image === 'function') {
            try {
                const fitsImage = A.image(fitsUrl);
                // Try setOverlayImageLayer (official API method)
                if (typeof this.aladin.setOverlayImageLayer === 'function') {
                    this.aladin.setOverlayImageLayer(fitsImage);
                    const msg = 'Loaded FITS using A.image() + setOverlayImageLayer';
                    if (typeof logDebug === 'function') {
                        logDebug(msg, 'success');
                    } else {
                        console.log(msg);
                    }
                    loaded = true;
                } else if (typeof this.aladin.addNewImageLayer === 'function') {
                    // Try addNewImageLayer (official API method)
                    this.aladin.addNewImageLayer(fitsImage);
                    const msg = 'Loaded FITS using A.image() + addNewImageLayer';
                    if (typeof logDebug === 'function') {
                        logDebug(msg, 'success');
                    } else {
                        console.log(msg);
                    }
                    loaded = true;
                } else if (typeof this.aladin.addOverlay === 'function') {
                    // Fallback: try addOverlay
                    this.aladin.addOverlay(fitsImage);
                    const msg = 'Loaded FITS using A.image() + addOverlay';
                    if (typeof logDebug === 'function') {
                        logDebug(msg, 'success');
                    } else {
                        console.log(msg);
                    }
                    loaded = true;
                }
            } catch (e) {
                lastError = e;
                const msg = `A.image() failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        // Method 3: Try createImageFITS (if available)
        if (!loaded && typeof this.aladin.createImageFITS === 'function') {
            try {
                const fitsImage = this.aladin.createImageFITS(fitsUrl);
                if (typeof this.aladin.setOverlayImageLayer === 'function') {
                    this.aladin.setOverlayImageLayer(fitsImage);
                } else if (typeof this.aladin.addNewImageLayer === 'function') {
                    this.aladin.addNewImageLayer(fitsImage);
                }
                const msg = 'Loaded FITS using createImageFITS';
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'success');
                } else {
                    console.log(msg);
                }
                loaded = true;
            } catch (e) {
                lastError = e;
                const msg = `createImageFITS failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        // Method 4: Try setOverlayImageLayer with URL directly
        if (!loaded && typeof this.aladin.setOverlayImageLayer === 'function') {
            try {
                this.aladin.setOverlayImageLayer({
                    url: fitsUrl,
                    format: 'fits'
                });
                const msg = 'Loaded FITS using setOverlayImageLayer with URL';
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'success');
                } else {
                    console.log(msg);
                }
                loaded = true;
            } catch (e) {
                lastError = e;
                const msg = `setOverlayImageLayer failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        // Method 6: Try recreating viewer with FITS as base survey (last resort)
        if (!loaded && typeof A !== 'undefined' && typeof A.imageSurvey === 'function') {
            try {
                // Create FITS survey and recreate viewer
                const fitsSurvey = A.imageSurvey('FITS', fitsUrl, 'equatorial', targetFov);
                this.aladin = A.aladin(`#${this.containerId}`, {
                    survey: fitsSurvey,
                    fov: targetFov,
                    target: `${ra} ${dec}`
                });
                const msg = 'Loaded FITS by recreating viewer with FITS survey';
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'success');
                } else {
                    console.log(msg);
                }
                loaded = true;
            } catch (e) {
                lastError = e;
                const msg = `Recreate viewer with FITS failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        // Method 4: Try addOverlayImageFromURL (if available)
        if (!loaded && typeof this.aladin.addOverlayImageFromURL === 'function') {
            try {
                this.aladin.addOverlayImageFromURL(fitsUrl, 'fits');
                const msg = 'Loaded FITS using addOverlayImageFromURL';
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'success');
                } else {
                    console.log(msg);
                }
                loaded = true;
            } catch (e) {
                lastError = e;
                const msg = `addOverlayImageFromURL failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        // Method 5: Try addOverlayImageLayer
        if (!loaded && typeof this.aladin.addOverlayImageLayer === 'function') {
            try {
                this.aladin.addOverlayImageLayer({
                    url: fitsUrl,
                    format: 'fits'
                });
                const msg = 'Loaded FITS using addOverlayImageLayer';
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'success');
                } else {
                    console.log(msg);
                }
                loaded = true;
            } catch (e) {
                lastError = e;
                const msg = `addOverlayImageLayer failed: ${e.message || e}`;
                if (typeof logDebug === 'function') {
                    logDebug(msg, 'warn');
                } else {
                    console.warn(msg);
                }
            }
        }
        
        if (!loaded) {
            const errorMsg = `All FITS loading methods failed. Last error: ${lastError ? lastError.message || lastError : 'unknown'}`;
            if (typeof logDebug === 'function') {
                logDebug(errorMsg, 'error');
            }
            const availableMethods = {
                addFITS: typeof this.aladin.addFITS,
                A_fits: typeof A !== 'undefined' && typeof A.fits,
                A_graphicOverlay: typeof A !== 'undefined' && typeof A.graphicOverlay,
                imageSurvey: typeof A !== 'undefined' && typeof A.imageSurvey,
                addOverlayImageFromURL: typeof this.aladin.addOverlayImageFromURL,
                addOverlayImageLayer: typeof this.aladin.addOverlayImageLayer
            };
            console.error(errorMsg);
            console.error('Available methods:', availableMethods);
            console.error('FITS URL:', fitsUrl);
            console.error('Aladin object methods:', Object.getOwnPropertyNames(this.aladin).filter(name => typeof this.aladin[name] === 'function'));
            if (typeof logDebug === 'function') {
                logDebug(`Available methods: ${JSON.stringify(availableMethods)}`, 'error');
                logDebug(`FITS URL: ${fitsUrl}`, 'error');
            }
            alert(`Failed to load FITS image: ${errorMsg}. Check the debug console for details.`);
        }
        
        // Container should already be shown, but ensure it's visible
        this.show();
        
        // Force a small delay to ensure Aladin is ready, then verify load
        setTimeout(() => {
            if (typeof logDebug === 'function') {
                logDebug(`FITS load attempt completed. Success: ${loaded}`, loaded ? 'success' : 'error');
            }
        }, 100);
        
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
            if (typeof this.aladin.gotoObject === 'function') {
                this.aladin.gotoObject(`${ra} ${dec}`);
            } else if (typeof this.aladin.setTarget === 'function') {
                this.aladin.setTarget(`${ra} ${dec}`);
            } else if (typeof this.aladin.setView === 'function') {
                this.aladin.setView([ra, dec]);
            }
        }
    }
    
    setFov(fov) {
        if (this.aladin) {
            if (typeof this.aladin.setFov === 'function') {
                this.aladin.setFov(fov);
            } else if (typeof this.aladin.setView === 'function') {
                this.aladin.setView(null, fov);
            }
        }
    }
    
    _waitForAladinAndLoad(fitsUrl, ra, dec, fov, maxAttempts = 10, attempt = 0) {
        if (typeof A !== 'undefined') {
            // Aladin Lite is now loaded, try loading FITS
            if (typeof logDebug === 'function') {
                logDebug('Aladin Lite loaded, retrying FITS load...', 'info');
            }
            return this.loadFITS(fitsUrl, ra, dec, fov);
        }
        
        if (attempt >= maxAttempts) {
            const errorMsg = 'Aladin Lite failed to load after waiting. Please refresh the page.';
            if (typeof logDebug === 'function') {
                logDebug(errorMsg, 'error');
            } else {
                console.error(errorMsg);
            }
            alert(errorMsg);
            return null;
        }
        
        // Wait 200ms and try again
        setTimeout(() => {
            this._waitForAladinAndLoad(fitsUrl, ra, dec, fov, maxAttempts, attempt + 1);
        }, 200);
        
        return null;
    }
}

