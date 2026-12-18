import express from 'express';

const router = express.Router();

// Dev-only: return a masked summary of key auth headers for debugging
router.get('/headers', (req, res) => {
  const auth = req.headers['authorization'] || req.headers['Authorization'] || null;
  const apiKey = req.headers['x-api-key'] || null;

  const mask = (s, head = 6, tail = 4) => {
    if (!s) return null;
    if (s.length <= head + tail) return s;
    return `${s.slice(0, head)}...${s.slice(-tail)}`;
  };

  return res.json({
    authorization: mask(auth),
    xApiKey: mask(apiKey, 3, 3),
  });
});

export default router;
