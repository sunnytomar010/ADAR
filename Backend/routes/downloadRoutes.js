import express from 'express';
import path from 'path';
import fs from 'fs';

const router = express.Router();

// Download backup agent
router.get('/backup-agent', (req, res) => {
  try {
    // Try multiple possible paths
    const possiblePaths = [
      'D:\\WorkSpace\\ADAR\\backup-agent\\adar-backup-agent.exe',
      path.join(__dirname, '../../backup-agent/adar-backup-agent.exe'),
      path.join(process.cwd(), 'backup-agent/adar-backup-agent.exe'),
      path.join(__dirname, '../../../backup-agent/adar-backup-agent.exe')
    ];
    
    let filePath = null;
    for (const possiblePath of possiblePaths) {
      if (fs.existsSync(possiblePath)) {
        filePath = possiblePath;
        break;
      }
    }
    
    if (!filePath) {
      console.error('Backup agent file not found in any of these paths:', possiblePaths);
      return res.status(404).json({ 
        error: 'Backup agent file not found',
        paths: possiblePaths
      });
    }

    console.log('Found backup agent at:', filePath);
    
    // Get file stats
    const stats = fs.statSync(filePath);
    
    // Set headers
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment; filename="adar-backup-agent.exe"');
    res.setHeader('Content-Length', stats.size);
    res.setHeader('Cache-Control', 'no-cache');

    // Create read stream and pipe to response
    const fileStream = fs.createReadStream(filePath);
    fileStream.pipe(res);

    fileStream.on('error', (error) => {
      console.error('Error streaming file:', error);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Failed to stream backup agent' });
      }
    });

  } catch (error) {
    console.error('Error serving backup agent:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to download backup agent' });
    }
  }
});

export default router;
