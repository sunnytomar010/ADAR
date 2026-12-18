#!/usr/bin/env node

/**
 * ADAR Integration Debug Tool
 * 
 * This script helps debug the complete integration:
 * External Website → ADAR SDK → Node.js Backend → Monitor Service
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Fix __dirname for ES modules
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const BACKEND_URL = 'http://localhost:5000';
const TRACK_ENDPOINT = '/api/track';
const MONITOR_URL = 'http://localhost:8000';

// ANSI color codes for console output
const colors = {
    reset: '\x1b[0m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m'
};

function log(message, color = 'white') {
    console.log(`${colors[color]}${message}${colors.reset}`);
}

function logSection(title) {
    log(`\n🔍 ${title}`, 'cyan');
    log('='.repeat(50), 'cyan');
}

function logSuccess(message) {
    log(`✅ ${message}`, 'green');
}

function logError(message) {
    log(`❌ ${message}`, 'red');
}

function logWarning(message) {
    log(`⚠️  ${message}`, 'yellow');
}

function logInfo(message) {
    log(`ℹ️  ${message}`, 'blue');
}

// Test 1: Check if backend is running
async function testBackendConnection() {
    logSection('Testing Backend Connection');
    
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 5000,
            path: '/api/health',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    logSuccess('Backend is running and healthy');
                    try {
                        const health = JSON.parse(data);
                        logInfo(`Backend version: ${health.version}`);
                        logInfo(`Uptime: ${Math.floor(health.uptime)}s`);
                    } catch (e) {
                        logWarning('Could not parse health response');
                    }
                    resolve(true);
                } else {
                    logError(`Backend returned status: ${res.statusCode}`);
                    resolve(false);
                }
            });
        });

        req.on('error', (err) => {
            logError(`Backend connection failed: ${err.message}`);
            resolve(false);
        });

        req.end();
    });
}

// Test 2: Check if track endpoint is accessible
async function testTrackEndpoint() {
    logSection('Testing Track Endpoint');
    
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 5000,
            path: '/api/track',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    logSuccess('Track endpoint is accessible');
                    try {
                        const response = JSON.parse(data);
                        logInfo(`Track endpoint response: ${response.message}`);
                        resolve(true);
                    } catch (e) {
                        logError('Invalid JSON response from track endpoint');
                        resolve(false);
                    }
                } else {
                    logError(`Track endpoint returned status: ${res.statusCode}`);
                    logWarning(`Response: ${data}`);
                    resolve(false);
                }
            });
        });

        req.on('error', (err) => {
            logError(`Track endpoint connection failed: ${err.message}`);
            resolve(false);
        });

        req.end();
    });
}

// Test 3: Test POST to track endpoint with batch events
async function testBatchEvents() {
    logSection('Testing Batch Events');
    
    const testData = {
        event: 'batch_events',
        payload: {
            events: [
                {
                    event: 'page_load',
                    payload: {
                        url: 'http://localhost:3000/test',
                        title: 'Test Page',
                        timestamp: Date.now()
                    },
                    timestamp: Date.now()
                },
                {
                    event: 'fetch_request',
                    payload: {
                        url: 'http://localhost:3000/api/test',
                        method: 'GET',
                        timestamp: Date.now()
                    },
                    timestamp: Date.now()
                }
            ],
            batchId: 'test_batch_' + Date.now(),
            timestamp: Date.now()
        },
        metadata: {
            sdkVersion: '1.0.0',
            pageUrl: 'http://localhost:3000/test',
            referrer: 'http://localhost:3000'
        }
    };

    return new Promise((resolve) => {
        const postData = JSON.stringify(testData);

        const options = {
            hostname: 'localhost',
            port: 5000,
            path: '/api/track',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(postData),
                'X-API-Key': 'test_api_key_12345',
                'Origin': 'http://localhost:3000',
                'Referer': 'http://localhost:3000/test'
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                logInfo(`Status: ${res.statusCode}`);
                logInfo(`Headers: ${JSON.stringify(res.headers)}`);
                
                if (res.statusCode === 200) {
                    try {
                        const response = JSON.parse(data);
                        logSuccess('Batch events processed successfully');
                        logInfo(`Response: ${JSON.stringify(response, null, 2)}`);
                        resolve(true);
                    } catch (e) {
                        logError('Invalid JSON response from batch events');
                        logWarning(`Response: ${data}`);
                        resolve(false);
                    }
                } else if (res.statusCode === 401) {
                    logWarning('Authentication failed (expected with test API key)');
                    logInfo('This is normal - the endpoint is working but requires valid API key');
                    resolve(true); // This is expected behavior
                } else if (res.statusCode === 403) {
                    logWarning('Domain mismatch (expected with test setup)');
                    logInfo('This is normal - the endpoint is working but domain validation failed');
                    resolve(true); // This is expected behavior
                } else {
                    logError(`Batch events failed with status: ${res.statusCode}`);
                    logWarning(`Response: ${data}`);
                    resolve(false);
                }
            });
        });

        req.on('error', (err) => {
            logError(`Batch events request failed: ${err.message}`);
            resolve(false);
        });

        req.write(postData);
        req.end();
    });
}

// Test 4: Check if monitor service is running
async function testMonitorService() {
    logSection('Testing Monitor Service');
    
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 8000,
            path: '/health',
            method: 'GET'
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                if (res.statusCode === 200) {
                    logSuccess('Monitor service is running');
                    try {
                        const health = JSON.parse(data);
                        logInfo(`Monitor status: ${health.status || 'OK'}`);
                    } catch (e) {
                        logWarning('Could not parse monitor health response');
                    }
                    resolve(true);
                } else {
                    logWarning(`Monitor service returned status: ${res.statusCode}`);
                    logInfo('Monitor service may not be running (optional for basic testing)');
                    resolve(true); // Monitor is optional for basic testing
                }
            });
        });

        req.on('error', (err) => {
            logWarning(`Monitor service connection failed: ${err.message}`);
            logInfo('Monitor service may not be running (optional for basic testing)');
            resolve(true); // Monitor is optional for basic testing
        });

        req.end();
    });
}

// Test 5: Check if SDK file exists and is accessible
async function testSDKFile() {
    logSection('Testing SDK File');
    
    const sdkPath = path.join(__dirname, 'public', 'adar-client.js');
    
    if (fs.existsSync(sdkPath)) {
        logSuccess('SDK file exists');
        
        const stats = fs.statSync(sdkPath);
        logInfo(`SDK file size: ${stats.size} bytes`);
        logInfo(`SDK last modified: ${stats.mtime}`);
        
        // Check if SDK has required functions
        const content = fs.readFileSync(sdkPath, 'utf8');
        const requiredFunctions = ['init', 'trackEvent', 'setupInterceptors', 'flushEvents'];
        
        let allFunctionsPresent = true;
        requiredFunctions.forEach(func => {
            if (content.includes(func)) {
                logSuccess(`Function ${func} found in SDK`);
            } else {
                logError(`Function ${func} missing from SDK`);
                allFunctionsPresent = false;
            }
        });
        
        return allFunctionsPresent;
    } else {
        logError('SDK file not found');
        logInfo(`Expected path: ${sdkPath}`);
        return false;
    }
}

// Test 6: Check CORS headers
async function testCORSHeaders() {
    logSection('Testing CORS Headers');
    
    return new Promise((resolve) => {
        const options = {
            hostname: 'localhost',
            port: 5000,
            path: '/api/track',
            method: 'OPTIONS',
            headers: {
                'Origin': 'http://localhost:3000',
                'Access-Control-Request-Method': 'POST',
                'Access-Control-Request-Headers': 'Content-Type, X-API-Key'
            }
        };

        const req = http.request(options, (res) => {
            logInfo(`CORS preflight status: ${res.statusCode}`);
            
            const corsHeaders = {
                'Access-Control-Allow-Origin': res.headers['access-control-allow-origin'],
                'Access-Control-Allow-Methods': res.headers['access-control-allow-methods'],
                'Access-Control-Allow-Headers': res.headers['access-control-allow-headers'],
                'Access-Control-Allow-Credentials': res.headers['access-control-allow-credentials']
            };
            
            logInfo('CORS Headers:');
            Object.entries(corsHeaders).forEach(([header, value]) => {
                logInfo(`  ${header}: ${value || 'NOT SET'}`);
            });
            
            if (corsHeaders['Access-Control-Allow-Origin'] && 
                (corsHeaders['Access-Control-Allow-Origin'].includes('localhost:3000') ||
                 corsHeaders['Access-Control-Allow-Origin'] === '*')) {
                logSuccess('CORS properly configured for localhost:3000');
                resolve(true);
            } else {
                logError('CORS not properly configured for localhost:3000');
                resolve(false);
            }
        });

        req.on('error', (err) => {
            logError(`CORS test failed: ${err.message}`);
            resolve(false);
        });

        req.end();
    });
}

// Main test runner
async function runAllTests() {
    log('🛡️  ADAR Integration Debug Tool', 'magenta');
    log('Testing complete integration pipeline...', 'white');
    
    const results = {
        backend: await testBackendConnection(),
        trackEndpoint: await testTrackEndpoint(),
        batchEvents: await testBatchEvents(),
        monitorService: await testMonitorService(),
        sdkFile: await testSDKFile(),
        corsHeaders: await testCORSHeaders()
    };
    
    logSection('Test Results Summary');
    
    const allPassed = Object.values(results).every(result => result);
    
    Object.entries(results).forEach(([test, passed]) => {
        const status = passed ? '✅ PASS' : '❌ FAIL';
        const testName = test.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase());
        log(`${testName.padEnd(20)}: ${status}`, passed ? 'green' : 'red');
    });
    
    logSection('Integration Status');
    
    if (allPassed) {
        logSuccess('🎉 All tests passed! Integration is ready.');
        logInfo('Next steps:');
        logInfo('1. Open test-integration.html in your browser');
        logInfo('2. Click "Initialize ADAR" to test SDK');
        logInfo('3. Test various events and monitor the logs');
        logInfo('4. Check backend logs for incoming events');
    } else {
        logError('❌ Some tests failed. Please fix the issues above.');
        logInfo('Common fixes:');
        logInfo('1. Ensure backend is running: npm run dev');
        logInfo('2. Check if ports 5000 and 8000 are available');
        logInfo('3. Verify SDK file exists in public folder');
        logInfo('4. Check CORS configuration in server.js');
    }
    
    logSection('Debugging Commands');
    logInfo('Backend logs: tail -f logs/combined.log');
    logInfo('Monitor logs: Check monitor service console');
    logInfo('SDK test: Open http://localhost:3000/test-integration.html');
}

// Run the tests
runAllTests().catch(console.error);
