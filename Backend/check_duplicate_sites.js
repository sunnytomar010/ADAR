import mongoose from 'mongoose';
import { createLogger } from './services/logger.js';
import Site from './models/siteModel.js';
import { normalizeUrl } from './utils/urlUtils.js';

const logger = createLogger('check-duplicate-sites');

/**
 * Check for duplicate sites and clean them up
 */
async function checkDuplicateSites() {
  try {
    logger.info('Checking for duplicate sites...');
    
    // Connect to database
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/adar');
    logger.info('Connected to MongoDB');
    
    // Get all sites
    const sites = await Site.find();
    logger.info(`Found ${sites.length} sites in database`);
    
    // Group by normalized URL
    const normalizedGroups = {};
    sites.forEach(site => {
      const normalized = normalizeUrl(site.site);
      if (!normalizedGroups[normalized]) {
        normalizedGroups[normalized] = [];
      }
      normalizedGroups[normalized].push(site);
    });
    
    // Find duplicates
    const duplicates = Object.entries(normalizedGroups).filter(([url, group]) => group.length > 1);
    
    if (duplicates.length > 0) {
      logger.warn(`Found ${duplicates.length} duplicate groups:`);
      
      for (const [normalizedUrl, duplicateSites] of duplicates) {
        logger.warn(`\n--- Duplicate group: ${normalizedUrl} ---`);
        duplicateSites.forEach((site, index) => {
          logger.warn(`${index + 1}. ID: ${site._id}, Original: "${site.site}", Name: ${site.siteName}`);
        });
        
        // Keep the first one, delete the rest
        const [keep, ...toDelete] = duplicateSites;
        logger.info(`Keeping: ID ${keep._id} ("${keep.site}")`);
        
        for (const deleteSite of toDelete) {
          logger.warn(`Deleting duplicate: ID ${deleteSite._id} ("${deleteSite.site}")`);
          await Site.findByIdAndDelete(deleteSite._id);
        }
      }
    } else {
      logger.info('No duplicate sites found');
    }
    
    // Show final sites
    const finalSites = await Site.find();
    logger.info(`\nFinal site count: ${finalSites.length}`);
    finalSites.forEach(site => {
      logger.info(`- ${site.site} (ID: ${site._id})`);
    });
    
  } catch (error) {
    logger.error('Error checking duplicate sites:', error);
  } finally {
    await mongoose.disconnect();
  }
}

// Run the script
checkDuplicateSites();
