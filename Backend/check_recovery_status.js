import axios from 'axios';

/**
 * Check recovery status
 */
async function checkRecoveryStatus() {
  try {
    console.log('Checking recovery status...');
    
    const response = await axios.get('http://localhost:5000/api/recovery/status');
    console.log('Recovery Status:', JSON.stringify(response.data, null, 2));
    
  } catch (error) {
    console.error('Error checking recovery status:', error.response?.data || error.message);
  }
}

// Run the check
checkRecoveryStatus();
