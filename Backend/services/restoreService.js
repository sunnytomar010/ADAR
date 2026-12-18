// ...existing code...
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import unzipper from 'unzipper';
import cloudinary from '../configuration/cloudinary.js'; // your Cloudinary config
import { fileURLToPath } from 'url'; // <-- added
import crypto from 'crypto'; // <-- added

const __filename = fileURLToPath(import.meta.url); // <-- added
const __dirname = path.dirname(__filename);       // <-- added

function extractPublicIdFromCloudinaryUrl(url) {
  try {
    const u = new URL(url);
    const pathname = u.pathname;
    const marker = '/raw/upload/';
    const idx = pathname.indexOf(marker);
    if (idx === -1) return null;
    let rest = pathname.substring(idx + marker.length);
    rest = rest.replace(/^v\d+\//, '');
    rest = rest.replace(/^\/|\/$/g, '');
    return decodeURIComponent(rest);
  } catch {
    return null;
  }
}

async function findLatestBackupPublicId(site) {
  if (!cloudinary || !cloudinary.api) return null;
  const prefix = `adar_backups/${site}/`;
  try {
    const res = await cloudinary.api.resources({
      resource_type: 'raw',
      type: 'private',
      prefix,
      max_results: 100
    });
    if (!res || !Array.isArray(res.resources) || res.resources.length === 0) return null;
    const backups = res.resources.filter(r => {
      const pid = r.public_id || '';
      const fmt = r.format || '';
      return pid.includes('backup-') && fmt.toLowerCase() === 'zip';
    });
    if (backups.length === 0) return null;
    backups.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    const top = backups[0];
    return { public_id: top.public_id, format: top.format };
  } catch (err) {
    console.warn('⚠️ Cloudinary list resources failed:', err?.message || err);
    return null;
  }
}

// NEW: build a signed Cloudinary download URL using api_key + api_secret (sha1)
function generateSignedDownloadUrl(publicId, resourceType = 'raw') {
  // try to get credentials from cloudinary SDK config, else from env
  const cfg = (cloudinary && cloudinary.config && typeof cloudinary.config === 'function')
    ? cloudinary.config() : (cloudinary && cloudinary.config) || {};
  const cloudName = cfg.cloud_name || process.env.CLOUDINARY_CLOUD_NAME || process.env.CLOUDINARY_CLOUDNAME;
  const apiKey = cfg.api_key || process.env.CLOUDINARY_API_KEY;
  const apiSecret = cfg.api_secret || process.env.CLOUDINARY_API_SECRET;

  if (!cloudName || !apiKey || !apiSecret) {
    throw new Error('Missing Cloudinary credentials (cloud_name, api_key, api_secret).');
  }

  const timestamp = Math.floor(Date.now() / 1000);
  const stringToSign = `public_id=${publicId}&timestamp=${timestamp}`;
  const signature = crypto.createHash('sha1').update(stringToSign + apiSecret).digest('hex');

  // Use the raw download endpoint so resource_type=raw is respected
  const url = `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/download?timestamp=${timestamp}&public_id=${encodeURIComponent(publicId)}&signature=${signature}&api_key=${apiKey}`;
  return url;
}

export const restoreWebsite = async (siteOrUrl) => {
  try {
    const targetDir = path.join(__dirname, '..', typeof siteOrUrl === 'string' ? siteOrUrl.replace(/[^a-zA-Z0-9\-_\.]/g, '_') : 'restore_site');
    if (fs.existsSync(targetDir)) {
      console.log(`📁 Target directory already exists. Removing: ${targetDir}`);
      fs.rmSync(targetDir, { recursive: true, force: true });
    }

    const tempDir = path.join(__dirname, '..', 'temp');
    if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
    const tempZipPath = path.join(tempDir, `restore-${Date.now()}.zip`);

    let downloadUrl = null;
    let publicId = null;
    let publicFormat = null;

    if (/^https?:\/\//i.test(siteOrUrl)) {
      downloadUrl = siteOrUrl;
      console.log('⬇️ Attempting direct download from provided URL:', downloadUrl);
    } else {
      const found = await findLatestBackupPublicId(siteOrUrl);
      if (found) {
        publicId = found.public_id;
        publicFormat = found.format;
        console.log('🔎 Found latest backup public_id via Cloudinary API:', publicId, 'format:', publicFormat);
      } else {
        publicId = `adar_backups/${siteOrUrl}/backup-${siteOrUrl}.zip`;
        console.log('🔎 Fallback public_id (may be incorrect):', publicId);
      }
    }

    const downloadToTemp = async (url) => {
      const res = await axios({ url, method: 'GET', responseType: 'stream', validateStatus: (s) => s < 400 });
      const writer = fs.createWriteStream(tempZipPath);
      res.data.pipe(writer);
      await new Promise((resolve, reject) => {
        writer.on('finish', resolve);
        writer.on('error', reject);
      });
      return res;
    };

    let response;
    let lastError = null;

    if (downloadUrl) {
      try {
        response = await downloadToTemp(downloadUrl);
      } catch (err) {
        lastError = err;
        const cldErr = err?.response?.headers?.['x-cld-error'] || err?.response?.data || err?.message;
        console.log('⚠️ Direct download failed:', cldErr);
        const extracted = extractPublicIdFromCloudinaryUrl(downloadUrl);
        if (extracted) {
          publicId = extracted;
          console.log('🔎 Extracted public_id from URL:', publicId);
        } else {
          console.log('🔎 Could not extract public_id from provided URL.');
        }
      }
    }

    if (!response) {
      if (!publicId) throw new Error('No valid public_id available to generate signed Cloudinary URL');

      // Prefer SDK helpers, but fall back to manual signing (more reliable if SDK/config mismatch)
      let signedUrl = null;
      try {
        if (cloudinary && cloudinary.utils && typeof cloudinary.utils.private_download_url === 'function') {
          try {
            signedUrl = cloudinary.utils.private_download_url(publicId, {
              resource_type: 'raw',
              type: 'private',
              expires_at: Math.floor(Date.now() / 1000) + 600
            });
          } catch {
            signedUrl = null;
          }
          if (!signedUrl && publicFormat) {
            const withExt = `${publicId}.${publicFormat}`;
            try {
              signedUrl = cloudinary.utils.private_download_url(withExt, {
                resource_type: 'raw',
                type: 'private',
                expires_at: Math.floor(Date.now() / 1000) + 600
              });
              publicId = withExt;
            } catch {
              signedUrl = null;
            }
          }
        }
      } catch (e) {
        // ignore and fall back to manual signing
        signedUrl = null;
      }

      // Fallback: manual signature + raw download endpoint (ensures correct signature)
      if (!signedUrl) {
        try {
          signedUrl = generateSignedDownloadUrl(publicId, 'raw');
        } catch (genErr) {
          console.error('❌ Failed to generate manual signed URL:', genErr?.message || genErr);
          throw genErr;
        }
      }

      console.log('⬇️ Downloading backup from (signed):', signedUrl);
      try {
        response = await downloadToTemp(signedUrl);
      } catch (err) {
        lastError = err;
        const cloudinaryErr = err?.response?.headers?.['x-cld-error'] || err?.response?.data || err?.message;
        console.error('❌ Restore error (after signed URL):', cloudinaryErr || err);
        throw err;
      }
    }

    console.log('📌 Temp zip path:', tempZipPath);

    await fs.createReadStream(tempZipPath).pipe(unzipper.Extract({ path: targetDir })).promise();
    console.log('✅ Restore completed successfully:', targetDir);

    try { fs.unlinkSync(tempZipPath); } catch {}

  } catch (error) {
    const cloudinaryErr = error?.response?.headers?.['x-cld-error'] || error?.response?.data || error.message;
    console.error('❌ Restore error:', cloudinaryErr || error);
    throw error;
  }
};
// ...existing code...