// routes/telegramRoutes.js
import express from "express";
// Telegram service coming soon
// import { sendTestNotification } from "../controller/telegramController.js";
import User from '../models/User.js';
import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// Apply auth middleware to all routes
router.use(authenticate);

// Telegram notifications coming soon
router.post("/telegram", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Telegram notifications coming soon! This feature is currently under development.",
    status: "coming_soon"
  });
});

// Get user notification settings
router.get('/settings', async (req, res) => {
  try {
    console.log('Fetching user notification settings for:', req.user.email);
    
    // Find user by ID or email
    const userId = req.user?.id || req.user?.userId;
    const userEmail = req.user?.email;
    
    let user;
    if (userId) {
      user = await User.findById(userId);
    } else if (userEmail) {
      user = await User.findOne({ email: userEmail });
    }
    
    if (!user) {
      console.log('User not found, creating new user');
      user = new User({
        email: userEmail,
        password: 'temp', // Will be updated during proper registration
        telegramEnabled: false,
        emailEnabled: true
      });
      await user.save();
    }
    
    console.log('Found user settings:', {
      telegramEnabled: user.telegramEnabled,
      emailEnabled: user.emailEnabled,
      telegramChatId: user.telegramChatId
    });
    
    res.json({
      telegramEnabled: false, // Coming soon
      emailEnabled: user.emailEnabled !== false, // Default to true
      telegramChatId: user.telegramChatId || '',
      telegramStatus: 'coming_soon',
      telegramMessage: 'Telegram notifications are coming soon! This feature is currently under development.'
    });
  } catch (error) {
    console.error('Error in /settings:', error);
    res.status(500).json({ error: error.message });
  }
});

// Update user notification settings
router.put('/settings', async (req, res) => {
  try {
    const { telegramEnabled, emailEnabled, telegramChatId } = req.body;
    
    console.log('Updating user settings for:', req.user.email, {
      telegramEnabled,
      emailEnabled,
      telegramChatId
    });
    
    // Find user by ID or email
    const userId = req.user?.id || req.user?.userId;
    const userEmail = req.user?.email;
    
    let user;
    if (userId) {
      user = await User.findById(userId);
    } else if (userEmail) {
      user = await User.findOne({ email: userEmail });
    }
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    // Update settings
    if (emailEnabled !== undefined) user.emailEnabled = emailEnabled;
    if (telegramChatId !== undefined) user.telegramChatId = telegramChatId;
    // Telegram coming soon - always set to false
    user.telegramEnabled = false;
    
    await user.save();
    
    console.log('Updated user settings:', {
      telegramEnabled: user.telegramEnabled,
      emailEnabled: user.emailEnabled,
      telegramChatId: user.telegramChatId
    });
    
    res.json({
      telegramEnabled: false, // Coming soon
      emailEnabled: user.emailEnabled,
      telegramChatId: user.telegramChatId,
      telegramStatus: 'coming_soon',
      telegramMessage: 'Telegram notifications are coming soon! This feature is currently under development.'
    });
  } catch (error) {
    console.error('Error updating settings:', error);
    res.status(500).json({ error: error.message });
  }
});

export default router;
