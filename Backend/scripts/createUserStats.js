import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import User from './models/User.js';
import UserStats from '../models/userStats.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '..', '.env') }); // load .env file from Backend directory

const MONGO_URI = process.env.MONGO_URI; // use the URL from env

const createStatsForAllUsers = async () => {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Connected to MongoDB Atlas');

    const users = await User.find({});
    console.log(`Found ${users.length} users`);

    for (const user of users) {
      const existingStats = await UserStats.findOne({ userId: user._id });
      if (!existingStats) {
        const stats = new UserStats({
          userId: user._id,
          systemStatus: 'Online',
          riskScore: 0,
          lastBackup: new Date(),
          attackDetected: 0,
          monthlyAttacks: Array(12).fill(0), // initialize with 12 months
          blockedAttacks: Array(12).fill(0), // initialize with 12 months
        });
        await stats.save();
        console.log(`✅ Stats created for user ${user._id}`);
      } else {
        console.log(`⏩ Stats already exist for user ${user._id}`);
      }
    }

    console.log('🎉 Done processing all users');
    mongoose.disconnect();
  } catch (err) {
    console.error('❌ Error:', err);
  }
};

createStatsForAllUsers();
