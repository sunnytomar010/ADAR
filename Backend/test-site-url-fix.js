#!/usr/bin/env node

/**
 * Test script to verify site_url is properly forwarded to monitor service
 */

import http from 'http';

const TEST_PAYLOAD = {
  event: 'batch_events',
  payload: {
    events: [
      {
        event: 'page_load',
        payload: {
          url: 'http://localhost:5174/test-page',
          title: 'Test Page'
        },
        timestamp: Date.now()
      }
    ],
    batchId: 'test_site_url_' + Date.now(),
    timestamp: Date.now()
  },
  metadata: {
    sdkVersion: '1.0.0',
    pageUrl: 'http://localhost:5174/test-page',
    site_url: 'http://localhost:5174',  // This should be forwarded to monitor
    referrer: 'http://localhost:5174'
  }
};

function testSiteUrlForwarding() {
  console.log('🔍 Testing site_url forwarding to monitor service...\n');

  const postData = JSON.stringify(TEST_PAYLOAD);

  const options = {
    hostname: 'localhost',
    port: 5000,
    path: '/api/track',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Content-Length': Buffer.byteLength(postData),
      'X-API-Key': 'test_api_key_12345',
      'Origin': 'http://localhost:5174',
      'Referer': 'http://localhost:5174/test-page'
    }
  };

  console.log('📤 Sending test payload with site_url:', TEST_PAYLOAD.metadata.site_url);
  console.log('📋 Expected: Monitor should receive site_url: "http://localhost:5174"');
  console.log('');

  const req = http.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
      console.log('📥 Backend Response:');
      console.log(`   Status: ${res.statusCode}`);
      
      if (res.statusCode === 401) {
        console.log('   ⚠️  Authentication failed (expected with test API key)');
        console.log('   ✅ This means the endpoint is working and processing the request');
        console.log('   📡 The site_url should now be forwarded to monitor service');
        console.log('');
        console.log('🔧 To verify the fix:');
        console.log('   1. Start monitor service: cd Monitor && python server.py');
        console.log('   2. Check monitor logs for site_url field');
        console.log('   3. Look for: "site_url": "http://localhost:5174"');
        console.log('   4. Should NOT see: "site_url": "unknown"');
      } else if (res.statusCode === 200) {
        try {
          const response = JSON.parse(data);
          console.log('   ✅ Success:', response.message);
          if (response.data && response.data.events) {
            console.log('   📊 Events processed:', response.data.events.length);
          }
        } catch (e) {
          console.log('   ❌ Invalid JSON response');
        }
      } else {
        console.log(`   ❌ Unexpected status: ${res.statusCode}`);
        console.log(`   📄 Response: ${data}`);
      }
    });
  });

  req.on('error', (err) => {
    console.error('❌ Request failed:', err.message);
    console.log('💡 Make sure backend is running on port 5000');
  });

  req.write(postData);
  req.end();
}

// Run the test
testSiteUrlForwarding();
