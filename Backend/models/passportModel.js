import mongoose from 'mongoose';

const PassportSchema = new mongoose.Schema({
    // Core Identity Fields
    email: { 
        type: String, 
        required: true, 
        unique: true, // IMPORTANT: Keeps emails unique, but no longer limited by a fixed enum
        lowercase: true,
        trim: true
    },
    firstname: { type: String, required: true },
    lastname: { type: String },

    // Authentication Strategy Tracking (The FIX for your enum error)
    // We now use an array to track ALL methods the user can use to log in.
    providers: [{ 
        type: String, 
        enum: ['local', 'Google', 'Microsoft'], // Still validates the provider type
        required: true 
    }],

    // OAuth IDs (To link external accounts)
    googleId: { type: String, sparse: true, unique: true },
    microsoftId: { type: String, sparse: true, unique: true },

    // Local Auth Credentials (if using local sign-up)
    password: { type: String, select: false }, // Use select: false for security

    // ... other ADAR fields (role, createdAt, etc.)
});

const passport = mongoose.model('Passport', PassportSchema);
export default passport;