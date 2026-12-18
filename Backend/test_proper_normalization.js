import { normalizeUrl } from './utils/urlUtils.js';

/**
 * Test proper URL normalization using URL constructor
 */
function testProperNormalization() {
  console.log('=== Testing Proper URL Normalization ===\n');
  
  const testUrls = [
    'http://localhost:5174/',
    'http://localhost:5174',
    'HTTP://LOCALHOST:5174/',
    'http://localhost:5174//',
    'http://localhost:5174///',
    'https://example.com/',
    'HTTPS://EXAMPLE.COM',
    'http://localhost:5173/',
  ];
  
  testUrls.forEach(url => {
    try {
      const normalized = normalizeUrl(url);
      console.log(`Original: ${url}`);
      console.log(`Normalized: ${normalized}`);
      console.log('---');
    } catch (error) {
      console.log(`Error normalizing ${url}: ${error.message}`);
      console.log('---');
    }
  });
}

// Run the test
testProperNormalization();
