import Site from "../models/siteModel.js";
import { createLogger } from "../services/logger.js";

const logger = createLogger('api-key-auth');

/**
 * API Key Authentication Middleware for External Websites
 * Validates API key and domain matching
 */
export const authenticateApiKey = async (req, res, next) => {
  try {
    const apiKey = req.headers['x-api-key'];
    
    if (!apiKey) {
      logger.warn('API key missing from request', {
        ip: req.ip,
        userAgent: req.get('User-Agent'),
        path: req.path
      });
      return res.status(401).json({ 
        success: false,
        error: 'API key required',
        code: 'API_KEY_MISSING'
      });
    }

    // Find site by API key
    const site = await Site.findOne({ apiKey });
    
    if (!site) {
      logger.warn('Invalid API key attempted', {
        apiKey: apiKey.substring(0, 10) + '...',
        ip: req.ip,
        path: req.path
      });
      return res.status(401).json({ 
        success: false,
        error: 'Invalid API key',
        code: 'API_KEY_INVALID'
      });
    }

    // Check if site is active
    if (site.status !== 'active') {
      logger.warn('Inactive site attempted access', {
        siteId: site._id,
        siteName: site.siteName,
        ip: req.ip
      });
      return res.status(403).json({ 
        success: false,
        error: 'Site is inactive',
        code: 'SITE_INACTIVE'
      });
    }

    // Extract domain from request
    const requestDomain = extractDomain(req);
    
    if (!requestDomain) {
      logger.warn('No domain in request headers', {
        siteId: site._id,
        ip: req.ip,
        headers: req.headers
      });
      return res.status(400).json({ 
        success: false,
        error: 'Domain verification failed',
        code: 'DOMAIN_MISSING'
      });
    }

    // Normalize domains for comparison
    const normalizedSiteDomain = normalizeDomain(site.site);
    const normalizedRequestDomain = normalizeDomain(requestDomain);

    // Verify domain matches registered site
    if (!isDomainMatch(normalizedSiteDomain, normalizedRequestDomain)) {
      logger.warn('Domain mismatch detected', {
        siteId: site._id,
        registeredDomain: normalizedSiteDomain,
        requestDomain: normalizedRequestDomain,
        ip: req.ip
      });
      return res.status(403).json({ 
        success: false,
        error: 'Domain not authorized for this API key',
        code: 'DOMAIN_MISMATCH'
      });
    }

    // Attach site info to request
    req.site = site;
    req.domain = normalizedRequestDomain;
    
    logger.info('API key authentication successful', {
      siteId: site._id,
      siteName: site.siteName,
      domain: normalizedRequestDomain,
      ip: req.ip
    });

    next();
  } catch (error) {
    logger.error('API key authentication error', error);
    return res.status(500).json({ 
      success: false,
      error: 'Authentication failed',
      code: 'AUTH_ERROR'
    });
  }
};

/**
 * Extract domain from request headers
 */
function extractDomain(req) {
  const origin = req.get('Origin');
  const referer = req.get('Referer');
  const host = req.get('Host');
  
  // Priority: Origin > Referer > Host
  if (origin) {
    try {
      const url = new URL(origin);
      return url.hostname + (url.port ? ':' + url.port : '');
    } catch (e) {
      logger.warn('Invalid Origin header', { origin });
    }
  }
  
  if (referer) {
    try {
      const url = new URL(referer);
      return url.hostname + (url.port ? ':' + url.port : '');
    } catch (e) {
      logger.warn('Invalid Referer header', { referer });
    }
  }
  
  if (host) {
    return host; // Keep port for matching
  }
  
  return null;
}

/**
 * Normalize domain for comparison
 */
function normalizeDomain(domain) {
  if (!domain) return domain;
  
  let normalized = domain.toLowerCase().trim();
  
  // Remove protocol if present
  if (normalized.startsWith('http://')) {
    normalized = normalized.substring(7);
  } else if (normalized.startsWith('https://')) {
    normalized = normalized.substring(8);
  }
  
  // Remove trailing slash
  if (normalized.endsWith('/')) {
    normalized = normalized.slice(0, -1);
  }
  
  // Remove www prefix
  if (normalized.startsWith('www.')) {
    normalized = normalized.substring(4);
  }
  
  return normalized;
}

/**
 * Check if domains match (including subdomains)
 */
function isDomainMatch(registeredDomain, requestDomain) {
  // Exact match
  if (registeredDomain === requestDomain) {
    return true;
  }
  
  // Check if request domain is a subdomain of registered domain
  if (requestDomain.endsWith(`.${registeredDomain}`)) {
    return true;
  }
  
  return false;
}
