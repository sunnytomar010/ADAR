import jwt from 'jsonwebtoken';
import Site from '../models/siteModel.js';
import User from '../models/User.js';


const API_KEY = process.env.API_KEY; // For global API Key auth (optional)
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret'; // For JWT

/**
 * Middleware for authentication: Supports Site-specific API Key, Global API Key, or JWT in headers
 * - Site API Key: 'X-API-Key' header (checks against registered sites)
 * - Global API Key: 'X-API-Key' header (if set in env)
 * - JWT: 'Authorization: Bearer <token>' header
 */
export const authenticate = async (req, res, next) => {
  const apiKey = req.header('X-API-Key');
  const authHeader = req.header('Authorization');

  // Check Site-specific API Key
  if (apiKey) {
    try {
      const site = await Site.findOne({ apiKey });
      if (site) {
        req.site = site; // Attach site info to req
        return next();
      }
    } catch (error) {
      console.error('Auth DB error:', error);
      // Don't return 500 here, continue to other auth methods
    }

    // Check Global API Key
    if (apiKey === API_KEY) {
      return next();
    }
  }

  // Check JWT
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.substring(7).trim();
      // Debug: log minimal info to help diagnose invalid token issues in dev
      // Do not log full tokens in production
      console.debug('[auth] Authorization header received. token length=%d', token ? token.length : 0);
      const decoded = jwt.verify(token, JWT_SECRET);
      
      // Fetch full user document from database
      const user = await User.findById(decoded.id);
      if (!user) {
        return res.status(401).json({ error: 'User not found' });
      }
      
      req.user = user; // Attach full user document to req
      return next();
    } catch (error) {
      console.debug('[auth] JWT verification failed:', error.message);
      return res.status(401).json({ error: 'Invalid JWT token' });
    }
  }

  return res.status(401).json({ error: 'Authentication required: Provide valid API Key or JWT' });
};
