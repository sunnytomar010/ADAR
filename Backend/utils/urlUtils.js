/**
 * URL normalization utilities for consistent site matching
 */

/**
 * Normalize URL to its origin for consistent matching
 * @param {string} url - URL to normalize
 * @returns {string} - Normalized URL (e.g., http://localhost:5174)
 */
export function normalizeUrl(url = "") {
  try {
    // Use URL constructor for proper parsing
    const parsed = new URL(url);
    return parsed.origin.toLowerCase();  // Returns protocol + host (e.g., http://localhost:5174)
  } catch {
    // Fallback for invalid URLs - just remove trailing slash and lowercase
    return url.replace(/\/$/, "").toLowerCase();
  }
}

/**
 * Test if two URLs match after normalization
 * @param {string} url1 - First URL
 * @param {string} url2 - Second URL
 * @returns {boolean} - True if URLs match after normalization
 */
export function urlsMatch(url1, url2) {
  return normalizeUrl(url1) === normalizeUrl(url2);
}

/**
 * Normalize URL for database storage
 * @param {string} url - URL to normalize for storage
 * @returns {string} - Normalized URL for storage
 */
export function normalizeForStorage(url = "") {
  return normalizeUrl(url);
}
