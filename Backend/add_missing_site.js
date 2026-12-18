import mongoose from 'mongoose';
import { createLogger } from './services/logger.js';
import Site from './models/siteModel.js';
import { normalizeForStorage } from './utils/urlUtils.js';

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
    
    // Check if site already exists
    const existingSite = await Site.findOne({ site: 'http://localhost:5174' });
    if (existingSite) {
      logger.info('Site for port 5174 already exists');
      return;
    }
    
    // Create new site for port 5174
    const newSite = new Site({
      site: normalizeForStorage('http://localhost:5174/'),
      siteName: 'ADAR Demo Site',
      ownerEmail: 'demo@adar.com',
      projectPath: 'D:/WorkSpace/ADAR',
      userId: 'demo-user',
      status: 'active',
      maintenanceMode: false,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    const savedSite = await newSite.save();
    logger.info('✅ Successfully added site for port 5174:', {
      siteId: savedSite._id.toString(),
      site: savedSite.site,
      siteName: savedSite.siteName,
      projectPath: savedSite.projectPath
    });
    
  } catch (error) {
    logger.error('Failed to add missing site:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the script
addMissingSite();
