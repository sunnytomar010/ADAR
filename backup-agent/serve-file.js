const http = require('http');
const fs = require('fs');
const path = require('path');

const port = 5002;
const filePath = path.join(__dirname, 'adar-backup-agent.exe');

const server = http.createServer((req, res) => {
  // Enable CORS for all origins
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    res.writeHead(200);
    res.end();
    return;
  }

  // Serve the backup agent file
  if (req.url === '/adar-backup-agent.exe' && req.method === 'GET') {
    if (!fs.existsSync(filePath)) {
      console.error('File not found:', filePath);
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ 
        error: 'Backup agent file not found',
        path: filePath
      }));
      return;
    }

    const stat = fs.statSync(filePath);
    const fileSize = stat.size;

    console.log('Serving backup agent file:', filePath);
    console.log('File size:', fileSize, 'bytes');

    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="adar-backup-agent.exe"',
      'Content-Length': fileSize,
      'Cache-Control': 'no-cache'
    });

    const fileStream = fs.createReadStream(filePath);
    fileStream.on('error', (error) => {
      console.error('Error streaming file:', error);
      if (!res.headersSent) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Failed to stream file' }));
      }
    });
    
    fileStream.on('end', () => {
      console.log('File stream completed');
    });

    fileStream.pipe(res);
  } else {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ 
      error: 'Not found',
      available: '/adar-backup-agent.exe'
    }));
  }
});

server.listen(port, () => {
  console.log(`🚀 ADAR Backup Agent Download Server`);
  console.log(`📁 Serving file: ${filePath}`);
  console.log(`🌐 Server running on: http://localhost:${port}`);
  console.log(`📥 Download URL: http://localhost:${port}/adar-backup-agent.exe`);
  console.log(`⏰ Ready to serve files to clients!`);
});
