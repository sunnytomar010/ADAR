/**
 * Timezone utilities for ADAR Frontend
 * Converts UTC timestamps to Asia/Kolkata (IST) timezone
 */

/**
 * Format UTC timestamp to IST (Asia/Kolkata) timezone
 * @param {string|Date} date - UTC date string or Date object
 * @returns {string} Formatted date string with IST label
 */
export const formatIST = (date) => {
  if (!date) return '-';
  
  try {
    return new Date(date).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }) + " IST";
  } catch (error) {
    console.error('Error formatting date to IST:', error);
    return 'Invalid Date';
  }
};

/**
 * Format UTC timestamp to IST (short format without seconds)
 * @param {string|Date} date - UTC date string or Date object
 * @returns {string} Formatted date string with IST label
 */
export const formatISTShort = (date) => {
  if (!date) return '-';
  
  try {
    return new Date(date).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true
    }) + " IST";
  } catch (error) {
    console.error('Error formatting date to IST:', error);
    return 'Invalid Date';
  }
};

/**
 * Format UTC timestamp to IST (date only)
 * @param {string|Date} date - UTC date string or Date object
 * @returns {string} Formatted date string
 */
export const formatISTDate = (date) => {
  if (!date) return '-';
  
  try {
    return new Date(date).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short", 
      year: "numeric"
    });
  } catch (error) {
    console.error('Error formatting date to IST:', error);
    return 'Invalid Date';
  }
};

/**
 * Format UTC timestamp to IST (time only)
 * @param {string|Date} date - UTC date string or Date object
 * @returns {string} Formatted time string with IST label
 */
export const formatISTTime = (date) => {
  if (!date) return '-';
  
  try {
    return new Date(date).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true
    }) + " IST";
  } catch (error) {
    console.error('Error formatting date to IST:', error);
    return 'Invalid Date';
  }
};

/**
 * Get current IST time
 * @returns {string} Current IST time
 */
export const getCurrentIST = () => {
  return formatIST(new Date());
};

/**
 * Check if a timestamp is within the last N hours in IST
 * @param {string|Date} date - UTC date string or Date object
 * @param {number} hours - Number of hours to check
 * @returns {boolean} True if timestamp is within the last N hours
 */
export const isWithinLastHours = (date, hours = 24) => {
  if (!date) return false;
  
  try {
    const now = new Date();
    const timestamp = new Date(date);
    const hoursDiff = (now - timestamp) / (1000 * 60 * 60);
    return hoursDiff <= hours;
  } catch (error) {
    console.error('Error checking date range:', error);
    return false;
  }
};

/**
 * Get relative time in IST (e.g., "2 hours ago")
 * @param {string|Date} date - UTC date string or Date object
 * @returns {string} Relative time string
 */
export const getRelativeISTTime = (date) => {
  if (!date) return '-';
  
  try {
    const now = new Date();
    const timestamp = new Date(date);
    const diffMs = now - timestamp;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins} minute${diffMins > 1 ? 's' : ''} ago`;
    if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
    if (diffDays < 7) return `${diffDays} day${diffDays > 1 ? 's' : ''} ago`;
    
    return formatISTDate(date);
  } catch (error) {
    console.error('Error getting relative time:', error);
    return 'Invalid Date';
  }
};
