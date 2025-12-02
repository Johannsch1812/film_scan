/**
 * Comprehensive logging utility for webportal diagnostics
 * Logs are stored in localStorage and can be exported
 */
class WebportalLogger {
    constructor() {
        this.logs = [];
        this.maxLogs = 1000; // Maximum number of logs to keep in memory
        this.maxStoredLogs = 500; // Maximum logs to store in localStorage
        this.logLevel = 'DEBUG'; // DEBUG, INFO, WARN, ERROR
        this.enabled = true;
        this.sessionId = this.generateSessionId();
        
        // Load previous logs from localStorage
        this.loadLogs();
        
        // Log initialization
        this.info('WebportalLogger initialized', {
            sessionId: this.sessionId,
            logLevel: this.logLevel,
            previousLogs: this.logs.length
        });
        
        // Auto-save logs periodically
        this.autoSaveInterval = setInterval(() => this.saveLogs(), 30000); // Every 30 seconds
        
        // Save logs before page unload
        window.addEventListener('beforeunload', () => this.saveLogs());
    }
    
    generateSessionId() {
        return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    }
    
    /**
     * Log levels: DEBUG < INFO < WARN < ERROR
     */
    shouldLog(level) {
        const levels = { DEBUG: 0, INFO: 1, WARN: 2, ERROR: 3 };
        return levels[level] >= levels[this.logLevel];
    }
    
    /**
     * Create a log entry
     */
    createLogEntry(level, category, message, data = null, error = null) {
        const entry = {
            timestamp: new Date().toISOString(),
            sessionId: this.sessionId,
            level: level,
            category: category,
            message: message,
            data: data,
            error: error ? {
                message: error.message,
                stack: error.stack,
                name: error.name
            } : null,
            url: window.location.href,
            userAgent: navigator.userAgent
        };
        
        return entry;
    }
    
    /**
     * Add log entry
     */
    addLog(entry) {
        if (!this.enabled || !this.shouldLog(entry.level)) {
            return;
        }
        
        this.logs.push(entry);
        
        // Trim logs if exceeding max
        if (this.logs.length > this.maxLogs) {
            this.logs = this.logs.slice(-this.maxLogs);
        }
        
        // Also log to console with appropriate level
        const consoleMethod = entry.level === 'ERROR' ? 'error' : 
                             entry.level === 'WARN' ? 'warn' : 
                             entry.level === 'INFO' ? 'info' : 'log';
        
        const logPrefix = `[${entry.timestamp}] [${entry.level}] [${entry.category}]`;
        if (entry.error) {
            console[consoleMethod](logPrefix, entry.message, entry.data, entry.error);
        } else {
            console[consoleMethod](logPrefix, entry.message, entry.data || '');
        }
    }
    
    /**
     * Log debug information
     */
    debug(category, message, data = null) {
        const entry = this.createLogEntry('DEBUG', category, message, data);
        this.addLog(entry);
    }
    
    /**
     * Log informational message
     */
    info(category, message, data = null) {
        const entry = this.createLogEntry('INFO', category, message, data);
        this.addLog(entry);
    }
    
    /**
     * Log warning
     */
    warn(category, message, data = null) {
        const entry = this.createLogEntry('WARN', category, message, data);
        this.addLog(entry);
    }
    
    /**
     * Log error
     */
    error(category, message, data = null, error = null) {
        const entry = this.createLogEntry('ERROR', category, message, data, error);
        this.addLog(entry);
    }
    
    /**
     * Log user interaction
     */
    interaction(action, target, data = null) {
        this.info('USER_INTERACTION', `${action}: ${target}`, {
            action: action,
            target: target,
            ...data
        });
    }
    
    /**
     * Log API call
     */
    apiCall(method, url, requestData = null, responseData = null, status = null, duration = null) {
        const level = status && status >= 400 ? 'ERROR' : 'INFO';
        const entry = this.createLogEntry(
            level,
            'API_CALL',
            `${method} ${url}${status ? ` (${status})` : ''}${duration ? ` [${duration}ms]` : ''}`,
            {
                method: method,
                url: url,
                request: requestData,
                response: responseData,
                status: status,
                duration: duration
            }
        );
        this.addLog(entry);
    }
    
    /**
     * Log component state change
     */
    stateChange(component, oldState, newState) {
        this.debug('STATE_CHANGE', `${component} state changed`, {
            component: component,
            oldState: oldState,
            newState: newState
        });
    }
    
    /**
     * Log query execution
     */
    query(queryType, queryData, results = null, error = null) {
        if (error) {
            this.error('QUERY', `Query failed: ${queryType}`, queryData, error);
        } else {
            this.info('QUERY', `Query executed: ${queryType}`, {
                queryType: queryType,
                queryData: queryData,
                resultCount: results ? results.length : 0,
                results: results ? results.slice(0, 5) : null // Log first 5 results as sample
            });
        }
    }
    
    /**
     * Log Aladin Lite interaction
     */
    aladin(action, data = null) {
        this.debug('ALADIN', action, data);
    }
    
    /**
     * Save logs to localStorage
     */
    saveLogs() {
        try {
            // Keep only the most recent logs
            const logsToSave = this.logs.slice(-this.maxStoredLogs);
            localStorage.setItem('webportal_logs', JSON.stringify(logsToSave));
            localStorage.setItem('webportal_logs_timestamp', new Date().toISOString());
        } catch (e) {
            console.error('Failed to save logs to localStorage:', e);
        }
    }
    
    /**
     * Load logs from localStorage
     */
    loadLogs() {
        try {
            const stored = localStorage.getItem('webportal_logs');
            if (stored) {
                const parsed = JSON.parse(stored);
                this.logs = parsed.slice(-this.maxStoredLogs);
                this.info('LOGGER', 'Loaded previous logs from localStorage', {
                    count: this.logs.length
                });
            }
        } catch (e) {
            console.error('Failed to load logs from localStorage:', e);
        }
    }
    
    /**
     * Clear all logs
     */
    clearLogs() {
        this.logs = [];
        localStorage.removeItem('webportal_logs');
        localStorage.removeItem('webportal_logs_timestamp');
        this.info('LOGGER', 'All logs cleared');
    }
    
    /**
     * Get logs filtered by criteria
     */
    getLogs(filters = {}) {
        let filtered = [...this.logs];
        
        if (filters.level) {
            filtered = filtered.filter(log => log.level === filters.level);
        }
        
        if (filters.category) {
            filtered = filtered.filter(log => log.category === filters.category);
        }
        
        if (filters.sessionId) {
            filtered = filtered.filter(log => log.sessionId === filters.sessionId);
        }
        
        if (filters.startTime) {
            filtered = filtered.filter(log => new Date(log.timestamp) >= new Date(filters.startTime));
        }
        
        if (filters.endTime) {
            filtered = filtered.filter(log => new Date(log.timestamp) <= new Date(filters.endTime));
        }
        
        return filtered;
    }
    
    /**
     * Export logs as JSON
     */
    exportLogs(filters = {}) {
        const logs = filters ? this.getLogs(filters) : this.logs;
        const exportData = {
            exportTime: new Date().toISOString(),
            sessionId: this.sessionId,
            totalLogs: logs.length,
            logs: logs
        };
        
        return JSON.stringify(exportData, null, 2);
    }
    
    /**
     * Download logs as file
     */
    downloadLogs(filters = {}) {
        const json = this.exportLogs(filters);
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `webportal_logs_${this.sessionId}_${Date.now()}.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        
        this.info('LOGGER', 'Logs exported and downloaded', {
            logCount: filters ? this.getLogs(filters).length : this.logs.length
        });
    }
    
    /**
     * Get log statistics
     */
    getStatistics() {
        const stats = {
            total: this.logs.length,
            byLevel: {},
            byCategory: {},
            errors: 0,
            warnings: 0,
            sessionId: this.sessionId,
            oldestLog: this.logs.length > 0 ? this.logs[0].timestamp : null,
            newestLog: this.logs.length > 0 ? this.logs[this.logs.length - 1].timestamp : null
        };
        
        this.logs.forEach(log => {
            stats.byLevel[log.level] = (stats.byLevel[log.level] || 0) + 1;
            stats.byCategory[log.category] = (stats.byCategory[log.category] || 0) + 1;
            if (log.level === 'ERROR') stats.errors++;
            if (log.level === 'WARN') stats.warnings++;
        });
        
        return stats;
    }
    
    /**
     * Set log level
     */
    setLogLevel(level) {
        const validLevels = ['DEBUG', 'INFO', 'WARN', 'ERROR'];
        if (validLevels.includes(level)) {
            this.logLevel = level;
            this.info('LOGGER', `Log level changed to ${level}`);
        }
    }
    
    /**
     * Enable/disable logging
     */
    setEnabled(enabled) {
        this.enabled = enabled;
        this.info('LOGGER', `Logging ${enabled ? 'enabled' : 'disabled'}`);
    }
}

// Create global logger instance
const webportalLogger = new WebportalLogger();

// Make it available globally for debugging
window.webportalLogger = webportalLogger;

