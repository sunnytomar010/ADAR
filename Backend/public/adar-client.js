/**
 * ADAR Security SDK - Production Ready
 * For external website security monitoring
 * 
 * Usage:
 * <script src="https://yourdomain.com/adar-client.js"></script>
 * <script>
 * ADAR.init({
 *   apiKey: "YOUR_API_KEY",
 *   endpoint: "https://yourdomain.com/api/track"
 * });
 * </script>
 */

(function(window, document) {
  'use strict';

  const ADAR = {
    version: '1.0.0',
    initialized: false,
    config: {},
    eventQueue: [],
    
    /**
     * Initialize ADAR SDK
     */
    init: function(options) {
      if (this.initialized) {
        console.warn('[ADAR] SDK already initialized');
        return;
      }

      if (!options || !options.apiKey) {
        console.error('[ADAR] API key is required');
        return;
      }

      this.config = {
        apiKey: options.apiKey,
        endpoint: options.endpoint || '/api/track',
        debug: options.debug || false,
        monitorForms: options.monitorForms !== false,
        monitorFetch: options.monitorFetch !== false,
        monitorXHR: options.monitorXHR !== false,
        batchSize: options.batchSize || 5,
        batchTimeout: options.batchTimeout || 3000
      };

      this.initialized = true;
      
      this.log('SDK initialized with config:', this.config);
      
      // Start monitoring
      this.setupInterceptors();
      this.setupBatchSender();
      
      // Track page load
      this.trackEvent('page_load', {
        url: window.location.href,
        referrer: document.referrer,
        userAgent: navigator.userAgent,
        timestamp: Date.now()
      });
    },

    /**
     * Setup network request interceptors
     */
    setupInterceptors: function() {
      const self = this;

      // Monitor fetch requests
      if (this.config.monitorFetch && window.fetch) {
        const originalFetch = window.fetch;
        window.fetch = function(...args) {
          const [url, options = {}] = args;
          const urlStr = url.toString();
          
          // Skip tracking for SDK's own requests to prevent infinite loop
          if (self.isInternalRequest(urlStr, options)) {
            return originalFetch.apply(this, args);
          }
          
          const requestId = self.generateRequestId();
          
          self.trackEvent('fetch_request', {
            requestId,
            url: urlStr,
            method: options.method || 'GET',
            headers: options.headers || {},
            body: options.body || null,
            timestamp: Date.now()
          });

          return originalFetch.apply(this, args)
            .then(response => {
              self.trackEvent('fetch_response', {
                requestId,
                status: response.status,
                statusText: response.statusText,
                timestamp: Date.now()
              });
              return response;
            })
            .catch(error => {
              self.trackEvent('fetch_error', {
                requestId,
                error: error.message,
                timestamp: Date.now()
              });
              throw error;
            });
        };
      }

      // Monitor XMLHttpRequest
      if (this.config.monitorXHR && window.XMLHttpRequest) {
        const OriginalXHR = window.XMLHttpRequest;
        
        window.XMLHttpRequest = function() {
          const xhr = new OriginalXHR();
          const requestId = self.generateRequestId();
          let isInternal = false;

          const originalOpen = xhr.open;
          xhr.open = function(method, url, async, user, password) {
            const urlStr = url.toString();
            
            // Check if this is an internal SDK request
            isInternal = self.isInternalRequest(urlStr, { method });
            
            if (!isInternal) {
              self.trackEvent('xhr_request', {
                requestId,
                method,
                url: urlStr,
                timestamp: Date.now()
              });
            }
            return originalOpen.apply(this, arguments);
          };

          const originalSend = xhr.send;
          xhr.send = function(body) {
            if (!isInternal) {
              self.trackEvent('xhr_send', {
                requestId,
                body: body || null,
                timestamp: Date.now()
              });
            }
            return originalSend.apply(this, arguments);
          };

          xhr.addEventListener('load', function() {
            if (!isInternal) {
              self.trackEvent('xhr_response', {
                requestId,
                status: xhr.status,
                statusText: xhr.statusText,
                timestamp: Date.now()
              });
            }
          });

          xhr.addEventListener('error', function() {
            if (!isInternal) {
              self.trackEvent('xhr_error', {
                requestId,
                error: 'Network error',
                timestamp: Date.now()
              });
            }
          });

          return xhr;
        };
      }

      // Monitor form submissions
      if (this.config.monitorForms) {
        document.addEventListener('submit', function(event) {
          const form = event.target;
          if (form.tagName === 'FORM') {
            self.trackEvent('form_submit', {
              action: form.action,
              method: form.method,
              formData: self.serializeForm(form),
              timestamp: Date.now()
            });
          }
        });
      }

      // Monitor input events for suspicious patterns
      document.addEventListener('input', function(event) {
        const input = event.target;
        if (input.tagName === 'INPUT' || input.tagName === 'TEXTAREA') {
          const value = input.value || '';
          if (self.containsSuspiciousPatterns(value)) {
            self.trackEvent('suspicious_input', {
              inputType: input.type,
              inputName: input.name,
              value: value.substring(0, 200), // Limit length
              timestamp: Date.now()
            });
          }
        }
      });
    },

    /**
     * Setup batch sender for efficient API calls
     */
    setupBatchSender: function() {
      const self = this;
      
      setInterval(function() {
        if (self.eventQueue.length > 0) {
          self.flushEvents();
        }
      }, this.config.batchTimeout);

      // Flush on page unload
      window.addEventListener('beforeunload', function() {
        if (self.eventQueue.length > 0) {
          self.flushEvents(true);
        }
      });
    },

    /**
     * Track an event
     */
    trackEvent: function(event, payload) {
      if (!this.initialized) {
        console.warn('[ADAR] SDK not initialized');
        return;
      }

      const eventData = {
        event,
        payload,
        timestamp: Date.now(),
        url: window.location.href,
        userAgent: navigator.userAgent
      };

      this.eventQueue.push(eventData);
      this.log('Event queued:', event);

      // Auto-flush if batch size reached
      if (this.eventQueue.length >= this.config.batchSize) {
        this.flushEvents();
      }
    },

    /**
     * Flush queued events to server
     */
    flushEvents: function(sync = false) {
      if (this.eventQueue.length === 0) return;

      const events = this.eventQueue.splice(0, this.config.batchSize);
      
      const payload = {
        event: 'batch_events',
        payload: {
          events: events,
          batchId: this.generateRequestId(),
          timestamp: Date.now()
        },
        metadata: {
          sdkVersion: this.version,
          pageUrl: window.location.href,
          referrer: document.referrer
        },
        site_url: this.config.site_url
      };

      if (sync) {
        this.sendSync(payload);
      } else {
        this.sendAsync(payload);
      }
    },

    /**
     * Send events asynchronously
     */
    sendAsync: function(payload) {
      const self = this;
      
      fetch(this.config.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-API-Key': this.config.apiKey
        },
        body: JSON.stringify(payload),
        keepalive: true
      }).catch(function(error) {
        self.log('Failed to send events:', error);
        // Re-queue events on failure
        self.eventQueue.unshift(...payload.payload.events);
      });
    },

    /**
     * Send events synchronously (for page unload)
     */
    sendSync: function(payload) {
      try {
        const xhr = new XMLHttpRequest();
        xhr.open('POST', this.config.endpoint, false);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('X-API-Key', this.config.apiKey);
        xhr.send(JSON.stringify(payload));
      } catch (error) {
        this.log('Failed to send sync events:', error);
      }
    },

    /**
     * Check for suspicious patterns in text
     */
    containsSuspiciousPatterns: function(text) {
      const patterns = [
        /<script[^>]*>.*?<\/script>/gi,
        /javascript:/gi,
        /on\w+\s*=\s*["'][^"']*["']/gi,
        /(\bunion\b.*\bselect\b)|(\bselect\b.*\bfrom\b)/gi,
        /[;&|`$(){}[\]]/gi,
        /(\bdrop\b.*\btable\b)|(\btruncate\b.*\btable\b)/gi
      ];
      
      return patterns.some(pattern => pattern.test(text));
    },

    /**
     * Serialize form data
     */
    serializeForm: function(form) {
      const formData = new FormData(form);
      const data = {};
      
      for (let [key, value] of formData.entries()) {
        // Don't send sensitive data
        if (!this.isSensitiveField(key)) {
          data[key] = value.toString().substring(0, 100);
        }
      }
      
      return data;
    },

    /**
     * Check if field is sensitive
     */
    isSensitiveField: function(fieldName) {
      const sensitiveFields = [
        'password', 'passwd', 'secret', 'token', 'key',
        'creditcard', 'cc', 'ssn', 'social', 'card'
      ];
      
      return sensitiveFields.some(field => 
        fieldName.toLowerCase().includes(field)
      );
    },

    /**
     * Generate unique request ID
     */
    generateRequestId: function() {
      return 'req_' + Math.random().toString(36).substr(2, 9) + '_' + Date.now();
    },

    /**
     * Check if request is internal (SDK's own request)
     */
    isInternalRequest: function(url, options = {}) {
      // Skip tracking for SDK's own endpoint
      if (url.includes(this.config.endpoint) || url.includes('/api/track')) {
        return true;
      }
      
      // Skip tracking for requests with ADAR API key header
      if (options.headers && options.headers['X-API-Key'] === this.config.apiKey) {
        return true;
      }
      
      // Skip tracking for batch events payload
      if (options.body && typeof options.body === 'string') {
        try {
          const body = JSON.parse(options.body);
          if (body.event === 'batch_events' && body.payload && body.payload.events) {
            return true;
          }
        } catch (e) {
          // Not JSON, continue
        }
      }
      
      return false;
    },

    /**
     * Log debug messages
     */
    log: function(...args) {
      if (this.config.debug) {
        console.log('[ADAR]', ...args);
      }
    }
  };

  // Export to global scope
  window.ADAR = ADAR;

})(window, document);