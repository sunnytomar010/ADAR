// Test the fixed track controller logic
import { analyzeForThreats } from './controller/trackController.js';

async function testFix() {
  console.log('Testing track controller fix...');
  
  // Test batch_events payload
  const batchData = {
    event: 'batch_events',
    payload: {
      events: [
        {
          event: 'test_event',
          payload: { message: 'test data', url: 'http://example.com' }
        },
        {
          event: 'suspicious_event', 
          payload: { input: '<script>alert("xss")</script>' }
        }
      ],
      batchId: 'req_123',
      timestamp: 123456789
    }
  };

  try {
    const result = await analyzeForThreats(batchData);
    console.log('✅ Batch events analysis result:', result);
  } catch (error) {
    console.error('❌ Error in batch events analysis:', error.message);
  }

  // Test single event
  const singleData = {
    event: 'test_event',
    payload: { message: 'normal data' }
  };

  try {
    const result = await analyzeForThreats(singleData);
    console.log('✅ Single event analysis result:', result);
  } catch (error) {
    console.error('❌ Error in single event analysis:', error.message);
  }
}

testFix();
