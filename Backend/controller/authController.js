import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret';

/**
 * Handles user signup
 */
export const signup = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  try {
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return res.status(400).json({ message: 'User already exists' });
    }
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ email, password: hashedPassword });
    await user.save();

    // Generate JWT token after signup
    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: '1h' });

    // Return user + token to frontend
    res.status(201).json({
      message: 'User created successfully',
      token,
      user: { 
        _id: user._id, 
        id: user._id,
        firstname: user.firstname || '', 
        lastname: user.lastname || '', 
        name: `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.email.split('@')[0],
        email: user.email 
      }
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Server error' });
  }
};


/**
 * Handles user login
 */
export const login = async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }
  try {
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid credentials' });
    }
    const token = jwt.sign({ id: user._id, email: user.email }, JWT_SECRET, { expiresIn: '1h' });
    res.json({ 
    token, 
    user: { 
      _id: user._id, 
      id: user._id,
      firstname: user.firstname || '', 
      lastname: user.lastname || '', 
      name: `${user.firstname || ''} ${user.lastname || ''}`.trim() || user.email.split('@')[0],
      email: user.email 
    } 
  });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};
