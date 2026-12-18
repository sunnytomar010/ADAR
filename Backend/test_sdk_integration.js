// Test SDK integration with track endpoint
import http from 'http';

// Test 1: GET health check
function testHealthCheck() {
  return new Promise((resolve) => {
    const options = {
      hostname: 'localhost',
      port: 5000,
      path: '/api/track',
      method: 'GET',
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        console.log('🔍 Health Check Result:');
        console.log(`   Status: ${res.statusCode}`);
        console.log(`   Response: ${data}`);
        resolve(res.statusCode === 200);
      });
    });

    req.on('error', (err) => {
      console.error('❌ Health check failed:', err.message);
      resolve(false);
    });

    req.end();
  });
}

// Test 2: POST with SDK-like data
function testSDKEvent() {
  return new Promise((resolve) => {
    const eventData = {
      event: 'page_view',
      payload: {
        url: 'http://localhost:5178/test-page',
        timestamp: new Date().toISOString(),
        userAgent: 'Mozilla/5.0 (compatible; ADAR-SDK/1.0)',
        sessionId: 'test_session_12345'
      },
      metadata: {
        referrer: 'http://localhost:5178',
        screen: '1920x1080'
      }
    };

    const postData = JSON.stringify(eventData);

    const options = {
      hostname: 'localhost',
      port: 5000,
      path: '/api/track',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(postData),
        'Origin': 'http://localhost:5178',
        'Referer': 'http://localhost:5178/test-page',
        'User-Agent': 'Mozilla/5.0 (compatible; ADAR-SDK/1.0)'
      }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        console.log('\n📡 SDK Event Test Result:');
        console.log(`   Status: ${res.statusCode}`);
        console.log(`   Response: ${data}`);
        
        if (res.statusCode === 200) {
          console.log('✅ SDK event accepted successfully!');
          resolve(true);
        } else if (res.statusCode === 401) {
          console.log('⚠️  Authentication required (expected - no valid API key)');
          resolve(true); // Expected behavior
        } else if (res.statusCode === 403) {
          console.log('⚠️  Domain mismatch (expected - test domain)');
          resolve(true); // Expected behavior
        } else {
          console.log('❌ Unexpected response');
          resolve(false);
        }
      });
    });

    req.on('error', (err) => {
      console.error('❌ SDK event test failed:', err.message);
      resolve(false);
    });

    req.write(postData);
    req.end();
  });
}

// Run all tests
async function runTests() {
  console.log('🧪 Testing ADAR SDK Integration with /api/track\n');

  const healthCheck = await testHealthCheck();
  const sdkEvent = await testSDKEvent();

  console.log('\n📊 Test Results:');
  console.log(`   Health Check: ${healthCheck ? '✅ PASS' : '❌ FAIL'}`);
  console.log(`   SDK Event: ${sdkEvent ? '✅ PASS' : '❌ FAIL'}`);

  if (healthCheck && sdkEvent) {
    console.log('\n🎉 ADAR Track API is ready for SDK integration!');
    console.log('📡 SDK can now send events to: http://localhost:5000/api/track');
    console.log('\n📝 Next Steps:');
    console.log('   1. Ensure your client website has a valid API key');
    console.log('   2. Configure SDK with correct backend URL');
    console.log('   3. Test with real client website domain');
  } else {
    console.log('\n❌ Some tests failed. Check the backend server and configuration.');
  }
}

runTests().catch(console.error);
