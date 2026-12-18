// Simple test to check if track endpoint exists
import http from 'http';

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
  console.log(`Status: ${res.statusCode}`);
  console.log('Headers:', res.headers);
  
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  
  res.on('end', () => {
    console.log('Response:', data);
    
    if (res.statusCode === 200) {
      console.log('✅ Track API endpoint is working!');
    } else {
      console.log('❌ Track API endpoint returned:', res.statusCode);
    }
  });
});

req.on('error', (err) => {
  console.error('❌ Request failed:', err.message);
  if (err.code === 'ECONNREFUSED') {
    console.log('💡 Make sure the backend server is running on port 5000');
    console.log('   Run: npm run dev');
  }
});

req.end();
