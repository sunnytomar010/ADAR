import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
// FIX 1: Import the new Mongoose model name
import Passport from '../models/passportModel.js'; 

dotenv.config();

const JWT_SECRET = process.env.JWT_SECRET || 'your_jwt_secret';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

// -------------------------------------------------------------------
// 1. Serialize/Deserialize User (Required for Passport Session)
// -------------------------------------------------------------------
passport.serializeUser((user, done) => {
    // Correct: Only saves the simple ID to the session store.
    done(null, user.id); 
});

passport.deserializeUser(async (id, done) => {
    // FIX 2: Use the new Mongoose model name
    const user = await Passport.findById(id); 
    done(null, user);
});

// -------------------------------------------------------------------
// 2. Google Strategy Setup
// -------------------------------------------------------------------
passport.use(new GoogleStrategy({
    // ⚠️ Use the defined variables
    clientID: GOOGLE_CLIENT_ID,
    clientSecret: GOOGLE_CLIENT_SECRET,
    callbackURL: process.env.GOOGLE_CALLBACK_URL,
    scope: ['profile', 'email']
},
async (accessToken, refreshToken, profile, done) => {
    
    let currentUser = null;
    const userEmail = profile.emails[0].value;

    // 1. Find user by Google ID (Prior Google Login Check)
    currentUser = await Passport.findOne({ googleId: profile.id }); 

    if (currentUser) {
        // User exists by Google ID. Proceed.
    } else {
        // 2. Find user by Email (Link existing local account)
        currentUser = await Passport.findOne({ email: userEmail }); 

        if (currentUser) {
            // User exists by email! LINK THE ACCOUNT.
            if (!currentUser.providers.includes('Google')) {
                currentUser.providers.push('Google');
                currentUser.markModified('providers'); 
            }
            currentUser.googleId = profile.id; // Link the ID
            await currentUser.save();
        } else {
            // 3. Create a brand new user
            currentUser = await Passport.create({ 
                googleId: profile.id,
                firstname: profile.name.givenName || profile.displayName.split(' ')[0],
                lastname: profile.name.familyName || profile.displayName.split(' ').slice(1).join(' '),
                email: userEmail,
                providers: ['Google'] // Initialize as an array
            });
        }
    }
    
    // --- FINAL FIX: Return ONLY the clean user object to Passport ---
    // The JWT is generated in authRoutes.js
    done(null, currentUser);
}));

// --- 3. Microsoft Strategy Setup ---
// TODO: Implement Microsoft OAuth when package is available

// Export the initialized passport instance
export default passport;