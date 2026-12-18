/**
 * Test Script for New ADAR Connection Logic
 * Tests the complete flow from external website to backend
 */

const axios = require('axios');

const ADAR_BACKEND = 'http://localhost:5000';
const TEST_API_KEY = 'adar_test1234567890abcdef123456'; // Replace with real API key

// Test cases
const testCases = [
  {
    name: 'Normal Page Load',
    event: 'page_load',
    payload: {
      url: 'https://example.com/home',
      referrer: 'https://google.com',
      userAgent: 'Mozilla/5.0 (Test Browser)'
    },
    shouldDetectThreat: false
  },
  {
    name: 'SQL Injection Attack',
    event: 'form_submit',
    payload: {
      username: "admin'; DROP TABLE users; --",
      password: "password123",
      action: '/login'
    },
    shouldDetectThreat: true,
    expectedType: 'SQL_INJECTION'
  },
  {
    name: 'XSS Attack',
    event: 'input_change',
    payload: {
      value: '<script>alert("XSS")</script>',
      field: 'search'
    },
    shouldDetectThreat: true,
    expectedType: 'XSS'
  },
  {
    name: 'Command Injection',
    event: 'form_submit',
    payload: {
      filename: 'test.txt; rm -rf /',
      action: '/upload'
    },
    shouldDetectThreat: true,
    expectedType: 'COMMAND_INJECTION'
  },
  {
    name: 'Batch Events',
    event: 'batch_events',
    payload: {
      events: [
        { event: 'page_load', payload: { url: 'https://example.com' } },
        { event: 'click', payload: { element: 'button' } },
        { event: 'form_submit', payload: { field: 'test' } }
      ]
    },
    shouldDetectThreat: false
  }
];

async function testAPIKeyValidation() {
  console.log('\n🔑 Testing API Key Validation...');
  
  try {
    // Test without API key
    const response1 = await axios.post(`${ADAR_BACKEND}/api/track`, testCases[0]);
    console.log('❌ Should have failed without API key');
  } catch (error) {
    if (error.response?.status === 401) {
      console.log('✅ Correctly rejected request without API key');
    } else {
      console.log('❌ Unexpected error:', error.message);
    }
  }

  try {
    // Test with invalid API key
    const response2 = await axios.post(`${ADAR_BACKEND}/api/track`, testCases[0], {
      headers: { 'X-API-Key': 'invalid_key' }
    });
    console.log('❌ Should have failed with invalid API key');
  } catch (error) {
    if (error.response?.status === 401) {
      console.log('✅ Correctly rejected request with invalid API key');
    } else {
      console.log('❌ Unexpected error:', error.message);
    }
  }

  try {
    // Test with missing domain headers
    const response3 = await axios.post(`${ADAR_BACKEND}/api/track`, testCases[0], {
      headers: { 'X-API-Key': TEST_API_KEY }
    });
    console.log('❌ Should have failed without domain headers');
  } catch (error) {
    if (error.response?.status === 400) {
      console.log('✅ Correctly rejected request without domain');
    } else {
      console.log('❌ Unexpected error:', error.message);
    }
  }
}

async function testThreatDetection() {
  console.log('\n🛡️ Testing Threat Detection...');
  
  for (const testCase of testCases) {
    try {
      const response = await axios.post(`${ADAR_BACKEND}/api/track`, {
        event: testCase.event,
        payload: testCase.payload,
        metadata: {
          test: true,
          timestamp: Date.now()
        }
      }, {
        headers: { 
          'X-API-Key': TEST_API_KEY,
          'Origin': 'https://example.com',
          'Referer': 'https://example.com/test'
        }
      });

      if (testCase.shouldDetectThreat) {
        if (response.data.success && response.data.threatDetected) {
          console.log(`✅ ${testCase.name} - Threat detected: ${response.data.threatInfo.type}`);
          if (testCase.expectedType && response.data.threatInfo.type !== testCase.expectedType) {
            console.log(`⚠️ Expected ${testCase.expectedType}, got ${response.data.threatInfo.type}`);
          }
        } else {
          console.log(`❌ ${testCase.name} - Threat not detected`);
        }
      } else {
        if (response.data.success && !response.data.threatDetected) {
          console.log(`✅ ${testCase.name} - Normal activity tracked`);
        } else {
          console.log(`❌ ${testCase.name} - False positive detected`);
        }
      }
    } catch (error) {
      console.log(`❌ Error testing ${testCase.name}:`, error.response?.data || error.message);
    }
  }
}

async function testSDKAvailability() {
  console.log('\n📦 Testing SDK Availability...');
  
  try {
    const response = await axios.get(`${ADAR_BACKEND}/adar-client.js`);
    
    if (response.status === 200 && response.data.includes('ADAR.init')) {
      console.log('✅ SDK is available and contains init function');
      
      // Check for key features
      const features = [
        'setupInterceptors',
        'trackEvent',
        'batchSize',
        'containsSuspiciousPatterns'
      ];
      
      for (const feature of features) {
        if (response.data.includes(feature)) {
          console.log(`✅ SDK includes ${feature}`);
        } else {
          console.log(`❌ SDK missing ${feature}`);
        }
      }
    } else {
      console.log('❌ SDK is missing or corrupted');
    }
  } catch (error) {
    console.log('❌ SDK not available:', error.message);
  }
}

async function testDomainValidation() {
  console.log('\n🌐 Testing Domain Validation...');
  
  const domainTests = [
    {
      name: 'Matching domain',
      headers: { 'Origin': 'https://example.com' },
      shouldPass: true
    },
    {
      name: 'Subdomain',
      headers: { 'Origin': 'https://www.example.com' },
      shouldPass: true
    },
    {
      name: 'Different domain',
      headers: { 'Origin': 'https://evil.com' },
      shouldPass: false
    },
    {
      name: 'No headers',
      headers: {},
      shouldPass: false
    }
  ];

  for (const test of domainTests) {
    try {
      const response = await axios.post(`${ADAR_BACKEND}/api/track`, testCases[0], {
        headers: { 
          'X-API-Key': TEST_API_KEY,
          ...test.headers
        }
      });

      if (test.shouldPass) {
        console.log(`✅ ${test.name} - Allowed`);
      } else {
        console.log(`❌ ${test.name} - Should have been blocked`);
      }
    } catch (error) {
      if (!test.shouldPass && error.response?.status === 403) {
        console.log(`✅ ${test.name} - Correctly blocked`);
      } else {
        console.log(`❌ ${test.name} - Unexpected result:`, error.message);
      }
    }
  }
}

async function runCompleteTest() {
  console.log('🚀 Starting ADAR New Connection Logic Test...\n');
  
  await testAPIKeyValidation();
  await testDomainValidation();
  await testThreatDetection();
  await testSDKAvailability();
  
  console.log('\n✨ Test Complete!');
  console.log('\n📋 Setup Instructions:');
  console.log('1. Replace TEST_API_KEY with a real API key from your ADAR dashboard');
  console.log('2. Ensure your site is registered with domain "example.com"');
  console.log('3. Add the SDK to your test website:');
  console.log('   <script src="http://localhost:5000/adar-client.js"></script>');
  console.log('   <script>');
  console.log('     ADAR.init({');
  console.log('       apiKey: "YOUR_API_KEY",');
  console.log('       endpoint: "http://localhost:5000/api/track",');
  console.log('       debug: true');
  console.log('     });');
  console.log('   </script>');
  console.log('4. Test SQL injection by entering: admin\'; DROP TABLE users; --');
  console.log('5. Check your ADAR dashboard for detected threats');
  
  console.log('\n🔍 Monitoring:');
  console.log('- Check browser console for SDK debug messages');
  console.log('- Monitor Network tab for API calls to /api/track');
  console.log('- Check ADAR backend logs for threat detection');
  console.log('- Verify Monitor service receives events for advanced analysis');
}

// Run tests
runCompleteTest().catch(console.error);
