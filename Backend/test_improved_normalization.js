import mongoose from 'mongoose';
import { createLogger } from './services/logger.js';
import Site from './models/siteModel.js';

const logger = createLogger('improved-normalization-test');

/**
 * Normalize URL for consistent matching (improved version)
 * @param {string} url - URL to normalize
 * @returns {string} - Normalized URL
 */
function normalizeUrl(url) {
  return url.replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase();
}

/**
 * Test improved URL normalization
 */
async function testImprovedNormalization() {
  try {
    logger.info('Testing improved URL normalization...');
    
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/adar');
    logger.info('Connected to MongoDB');
    
    // Get all sites
    const sites = await Site.find();
    logger.info(`Found ${sites.length} sites in database`);
    
    // Test URLs including edge cases
    const testUrls = [
      'http://localhost:5173/',
      'http://localhost:5173',
      'HTTP://LOCALHOST:5173/',
      'http://localhost:5173//',
      'http://localhost:5173///',
      'http://localhost:5173////',
    ];
    
    for (const testUrl of testUrls) {
      logger.info(`\n--- Testing URL: ${testUrl} ---`);
      
      const normalizedIncomingUrl = normalizeUrl(testUrl);
      logger.info(`Normalized incoming: ${normalizedIncomingUrl}`);
      
      // Find matching site by normalized URL
      const matchedSite = sites.find(site => {
        const normalizedStoredUrl = site.site.replace(/\/+/g, '/').replace(/\/$/, '').toLowerCase();
        const isMatch = normalizedStoredUrl === normalizedIncomingUrl;
        
        if (isMatch) {
          logger.info(`✅ MATCH FOUND:`);
          logger.info(`   Stored URL: ${site.site}`);
          logger.info(`   Normalized stored: ${normalizedStoredUrl}`);
          logger.info(`   Project ID: ${site._id.toString()}`);
          logger.info(`   Project Path: ${site.projectPath}`);
          logger.info(`   Site Name: ${site.siteName}`);
        }
        
        return isMatch;
      });
      
      if (!matchedSite) {
        logger.warn(`❌ No match found for: ${testUrl}`);
      }
    }
    
    logger.info('\n✅ Improved normalization test completed');
    
  } catch (error) {
    logger.error('Improved normalization test failed:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the test
testImprovedNormalization();
