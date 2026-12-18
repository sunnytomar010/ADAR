import express from 'express';
import jwt from 'jsonwebtoken'; // ⚠️ Ensure you have 'jsonwebtoken' installed: npm install jsonwebtoken
import passport from '../configuration/passport-setup.js'; // The configured Passport instance
import { signup, login } from '../controller/authController.js';
import { authenticate } from '../middlewares/auth.js';
import Passport from '../models/passportModel.js'; // Import the Passport model
import User from '../models/User.js'; // Import the User model

// Ensure process.env.JWT_SECRET is accessible
const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret';

// Constants
const FRONTEND_DASHBOARD_URL = "http://localhost:5173/dashboard";
const FRONTEND_LOGIN_URL = "http://localhost:5173/Intro";

const router = express.Router();

// Helper function to handle successful OAuth login and redirect with JWT
const loginSuccessHandler = (req, res) => {
    // 1. Check if Passport successfully attached the user object.
    if (!req.user) {
        console.error("Authentication success but req.user is missing. Redirecting to login.");
        return res.redirect(`${FRONTEND_LOGIN_URL}?error=auth_internal_failure`);
    }

    // 2. 🔑 CRITICAL FIX: GENERATE THE JWT TOKEN HERE
    // req.user is the Mongoose document returned by the Passport strategy.
    const token = jwt.sign(
        { id: req.user._id, email: req.user.email },
        JWT_SECRET, // Use the secret from your environment
        { expiresIn: '1d' }
    );

    // 3. SUCCESS: Redirect back to the React app with the JWT
    console.log("✅ OAuth Success! Redirecting with JWT to React Dashboard.");
    res.redirect(`${FRONTEND_DASHBOARD_URL}?token=${token}`);
};


// ----------------------------------------------------
// 1. LOCAL AUTH ROUTES
// ----------------------------------------------------

router.post('/signup', signup);
router.post('/login', login);

// GET /api/auth/me: Get current user info (for OAuth token validation)
router.get('/me', async (req, res) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ message: 'No token provided' });
  try {
    // Note: Using JWT_SECRET directly from process.env is best practice here
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret');
    // Try Passport model first (for OAuth users), then User model (for local users)
    let user = await Passport.findById(decoded.id || decoded.userId);
    if (!user) {
      user = await User.findById(decoded.id || decoded.userId);
    }
    if (!user) return res.status(404).json({ message: 'User not found' });
    const firstName = user.firstname || '';
    const lastName = user.lastname || '';
    const fullName = `${firstName} ${lastName}`.trim() || user.email.split('@')[0];
    
    res.json({ 
      user: { 
        _id: user._id,
        firstname: firstName, 
        lastname: lastName, 
        name: fullName,
        email: user.email 
      } 
    });
  } catch (error) {
    res.status(401).json({ message: 'Invalid token' });
  }
});


// ----------------------------------------------------
// 2. GOOGLE OAUTH ROUTES
// ----------------------------------------------------

// GET /api/auth/google: Initiate Google Login
router.get('/google', passport.authenticate('google', { scope: ['profile', 'email'] }));

// GET /api/auth/google/callback: Receives Code, exchanges for Token, issues JWT
router.get('/google/callback', 
    passport.authenticate('google', { 
        failureRedirect: `${FRONTEND_LOGIN_URL}?error=google_failed`, 
        session: true 
    }), 
    loginSuccessHandler // Executes the JWT generation and redirect
);


// ----------------------------------------------------
// 3. MICROSOFT OAUTH ROUTES
// ----------------------------------------------------

// GET /api/auth/microsoft: Initiate Microsoft Login
router.get('/microsoft', passport.authenticate('microsoft', { scope: ['user.read', 'openid', 'profile', 'email'] }));

// GET /api/auth/microsoft/callback
router.get('/microsoft/callback', 
    passport.authenticate('microsoft', { 
        failureRedirect: `${FRONTEND_LOGIN_URL}?error=microsoft_failed`,
        session: true
    }), 
    loginSuccessHandler // Executes the JWT generation and redirect
);

// GET /api/auth/user - Get current user profile
router.get('/user', authenticate, async (req, res) => {
    try {
        // User is already authenticated by middleware, req.user contains user info
        const firstName = req.user.firstname || '';
        const lastName = req.user.lastname || '';
        const fullName = `${firstName} ${lastName}`.trim() || req.user.email.split('@')[0];
        
        const user = {
            _id: req.user._id || req.user.id,
            email: req.user.email,
            firstname: firstName,
            lastname: lastName,
            name: fullName,
            // Add any other user fields you need
        };
        
        res.json(user);
    } catch (error) {
        console.error('Error fetching user profile:', error);
        res.status(500).json({ error: 'Failed to fetch user profile' });
    }
});

export default router;