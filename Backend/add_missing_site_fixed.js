import mongoose from 'mongoose';
import { createLogger } from './services/logger.js';
import Site from './models/siteModel.js';
import { normalizeForStorage } from './utils/urlUtils.js';
import { ObjectId } from 'mongoose';

const logger = createLogger('add-missing-site');

/**
 * Add missing site for port 5174 to match demo expectations
 */
async function addMissingSite() {
  try {
    logger.info('Adding missing site for port 5174...');
    
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/adar');
    logger.info('Connected to MongoDB');
    
    // Get existing site to copy userId and apiKey pattern
    const existingSite = await Site.findOne({ site: 'http://localhost:5173/' });
    if (!existingSite) {
      logger.error('Reference site not found');
      return;
    }
    
    logger.info('Using reference site:', {
      userId: existingSite.userId,
      apiKey: existingSite.apiKey ? 'exists' : 'missing'
    });
    
    // Check if site already exists
    const site5174 = await Site.findOne({ site: 'http://localhost:5174' });
    if (site5174) {
      logger.info('Site for port 5174 already exists');
      return;
    }
    
    // Create new site for port 5174 with proper values
    const newSite = new Site({
      site: normalizeForStorage('http://localhost:5174/'),
      siteName: 'ADAR Demo Site Port 5174',
      ownerEmail: existingSite.ownerEmail,
      projectPath: existingSite.projectPath,
      userId: existingSite.userId, // Use existing userId
      apiKey: `demo-api-key-5174-${Date.now()}`, // Generate unique API key
      status: 'active',
      maintenanceMode: false,
      autoRecovery: true,
      backupFrequency: '24h'
    });
    
    const savedSite = await newSite.save();
    logger.info('✅ Successfully added site for port 5174:', {
      siteId: savedSite._id.toString(),
      site: savedSite.site,
      siteName: savedSite.siteName,
      projectPath: savedSite.projectPath,
      userId: savedSite.userId.toString(),
      apiKey: savedSite.apiKey
    });
    
  } catch (error) {
    logger.error('Failed to add missing site:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the script
addMissingSite();
