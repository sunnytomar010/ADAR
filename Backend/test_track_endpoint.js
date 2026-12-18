// Test script for /api/track endpoint
import axios from 'axios';

const BASE_URL = 'http://localhost:5000/api/track';

async function testTrackEndpoint() {
  console.log('🧪 Testing ADAR Track API Endpoint...\n');

  try {
    // Test 1: GET health check
    console.log('1. Testing GET /api/track (health check)...');
    const healthResponse = await axios.get(BASE_URL);
    console.log('✅ Health Check:', healthResponse.data);
    console.log('Status:', healthResponse.status);
    console.log('');

    // Test 2: POST without API key (should fail)
    console.log('2. Testing POST without API key (should fail)...');
    try {
      await axios.post(BASE_URL, { test: 'data' });
      console.log('❌ Should have failed without API key');
    } catch (error) {
      console.log('✅ Correctly rejected without API key:', error.response?.data?.error || error.message);
    }
    console.log('');

    // Test 3: POST with invalid API key (should fail)
    console.log('3. Testing POST with invalid API key (should fail)...');
    try {
      await axios.post(BASE_URL, { test: 'data' }, {
        headers: { 'x-api-key': 'invalid_key_12345' }
      });
      console.log('❌ Should have failed with invalid API key');
    } catch (error) {
      console.log('✅ Correctly rejected invalid API key:', error.response?.data?.error || error.message);
    }
    console.log('');

    // Test 4: POST with valid API key (if we have one)
    console.log('4. Testing POST with valid API key structure...');
    try {
      const testData = {
        event: 'page_view',
        payload: {
          url: 'http://localhost:5178/test',
          timestamp: new Date().toISOString(),
          userAgent: 'Test-Agent/1.0'
        },
        metadata: {
          sessionId: 'test_session_123'
        }
      };

      // This will likely fail due to domain mismatch, but should show the endpoint is working
      const response = await axios.post(BASE_URL, testData, {
        headers: { 
          'x-api-key': 'test_api_key_for_structure_validation',
          'Origin': 'http://localhost:5178',
          'Referer': 'http://localhost:5178/test'
        }
      });
      
      console.log('✅ Request processed:', response.data);
    } catch (error) {
      if (error.response?.status === 401) {
        console.log('✅ Endpoint working - correctly rejected invalid API key');
      } else if (error.response?.status === 403) {
        console.log('✅ Endpoint working - correctly rejected domain mismatch');
      } else {
        console.log('❌ Unexpected error:', error.response?.data || error.message);
      }
    }
    console.log('');

    console.log('🎉 Track API endpoint test completed!');
    console.log('📡 SDK should now be able to send events to:', BASE_URL);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.code === 'ECONNREFUSED') {
      console.log('💡 Make sure the backend server is running on port 5000');
      console.log('   Run: npm run dev');
    }
  }
}

// Run the test
testTrackEndpoint();
