import mongoose from 'mongoose';
import { createLogger } from './Backend/services/logger.js';
import Site from './Backend/models/siteModel.js';

const logger = createLogger('url-normalization-test');

/**
 * Normalize URL for consistent matching
 * @param {string} url - URL to normalize
 * @returns {string} - Normalized URL
 */
function normalizeUrl(url) {
  return url.replace(/\/$/, '').toLowerCase();
}

/**
 * Test URL normalization matching logic
 */
async function testUrlNormalization() {
  try {
    logger.info('Testing URL normalization logic...');
    
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/adar');
    logger.info('Connected to MongoDB');
    
    // Get all sites
    const sites = await Site.find();
    logger.info(`Found ${sites.length} sites in database`);
    
    // Test URLs that should match
    const testUrls = [
      'http://localhost:5174/',
      'http://localhost:5174',
      'HTTP://LOCALHOST:5174/',
      'http://localhost:5174//',
    ];
    
    for (const testUrl of testUrls) {
      logger.info(`\n--- Testing URL: ${testUrl} ---`);
      
      const normalizedIncomingUrl = normalizeUrl(testUrl);
      logger.info(`Normalized incoming: ${normalizedIncomingUrl}`);
      
      // Find matching site by normalized URL
      const matchedSite = sites.find(site => {
        const normalizedStoredUrl = normalizeUrl(site.site);
        const isMatch = normalizedStoredUrl === normalizedIncomingUrl;
        
        if (isMatch) {
          logger.info(`✅ MATCH FOUND:`);
          logger.info(`   Stored URL: ${site.site}`);
          logger.info(`   Normalized stored: ${normalizedStoredUrl}`);
          logger.info(`   Project ID: ${site._id.toString()}`);
          logger.info(`   Project Path: ${site.projectPath}`);
        }
        
        return isMatch;
      });
      
      if (!matchedSite) {
        logger.warn(`❌ No match found for: ${testUrl}`);
        logger.info('Available sites:');
        sites.forEach(s => {
          logger.info(`  - ${s.site} (normalized: ${normalizeUrl(s.site)})`);
        });
      }
    }
    
    logger.info('\n✅ URL normalization test completed');
    
  } catch (error) {
    logger.error('URL normalization test failed:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the test
testUrlNormalization();
