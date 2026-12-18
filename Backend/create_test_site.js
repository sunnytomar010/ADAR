import mongoose from 'mongoose';
import dotenv from 'dotenv';
import Site from './models/siteModel.js';
import User from './models/User.js';
import { createLogger } from './services/logger.js';

// Load environment
dotenv.config();
const logger = createLogger('create-test-site');

async function createTestSite() {
    try {
        // Connect to MongoDB
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/adar');
        logger.info('Connected to MongoDB');

        // Check if test user exists
        let testUser = await User.findOne({ email: 'test@example.com' });
        
        if (!testUser) {
            // Create test user
            testUser = new User({
                email: 'test@example.com',
                password: '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', // password: "password"
                firstname: 'Test',
                lastname: 'User'
            });
            await testUser.save();
            logger.info('Created test user');
        }

        // Check if test site exists
        let testSite = await Site.findOne({ site: 'localhost:5000' });
        
        if (!testSite) {
            // Create test site
            testSite = new Site({
                siteName: 'ADAR Test Site',
                site: 'localhost:5000',
                ownerEmail: 'test@example.com',
                projectPath: '/test',
                apiKey: 'TEST_API_KEY',
                userId: testUser._id,
                status: 'active'
            });
            await testSite.save();
            logger.info('Created test site with API key: TEST_API_KEY');
        } else {
            logger.info('Test site already exists');
        }

        console.log('✅ Test environment ready!');
        console.log('📧 Test User: test@example.com / password');
        console.log('🔑 API Key: TEST_API_KEY');
        console.log('🌐 Site: localhost:5000');

    } catch (error) {
        logger.error('Error creating test site', error);
        console.error('❌ Error:', error.message);
    } finally {
        await mongoose.disconnect();
    }
}

createTestSite();
