import mongoose from 'mongoose';
import { createLogger } from './services/logger.js';
import Site from './models/siteModel.js';
import { normalizeUrl } from './utils/urlUtils.js';

const logger = createLogger('database-matching-test');

/**
 * Test database site matching with proper normalization
 */
async function testDatabaseMatching() {
  try {
    logger.info('Testing database site matching with proper normalization...');
    
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/adar');
    logger.info('Connected to MongoDB');
    
    // Get all sites
    const sites = await Site.find();
    logger.info(`Found ${sites.length} sites in database`);
    
    // Test URLs that should match
    const testUrls = [
      'http://localhost:5174/',  // From demo_setup.py
      'http://localhost:5174',
      'HTTP://LOCALHOST:5174/',
      'http://localhost:5174//',
      'http://localhost:5173/',  // Existing site
      'http://localhost:5173',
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
          logger.info(`   Site Name: ${site.siteName}`);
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
    
    logger.info('\n✅ Database matching test completed');
    
  } catch (error) {
    logger.error('Database matching test failed:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the test
testDatabaseMatching();
