import fs from "fs";
import path from "path";
import archiver from "archiver";
import cloudinary from "../configuration/cloudinary.js";
import BackupModel from "../models/backupModel.js"; // MongoDB schema

/**
 * Create a site backup, upload to Cloudinary, and save metadata in MongoDB
 * @param {string} site - Unique site identifier
 * @param {string} targetDir - Path to site files
 * @returns {Promise<object>} - Backup metadata
 */
export const createSiteBackup = async (site, targetDir = "test") => {
  const timestamp = Date.now();
  const tempFile = path.join("temp", `backup-${site}-${timestamp}.zip`);

  // Ensure temp dir exists
  if (!fs.existsSync("temp")) {
    fs.mkdirSync("temp");
  }

  const absoluteTargetDir = path.resolve(targetDir);

  // Check if targetDir exists
  if (!fs.existsSync(absoluteTargetDir)) {
    throw new Error(`Target directory "${absoluteTargetDir}" does not exist. Please ensure the directory path is correct and relative to the backend folder.`);
  }

  console.log(`Zipping contents of "${absoluteTargetDir}":`, fs.readdirSync(absoluteTargetDir));

  // === Step 1: Create ZIP locally ===
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(tempFile);
    const archive = archiver("zip", { zlib: { level: 9 } });

    output.on("close", resolve);
    archive.on("error", reject);

    archive.pipe(output);
    archive.directory(absoluteTargetDir, false);
    archive.finalize();
  });

  // === Step 2: Upload ZIP to Cloudinary ===
  const result = await cloudinary.uploader.upload(tempFile, {
    resource_type: "raw", // for non-images
    folder: `adar_backups/${site}`,
    use_filename: true,
    unique_filename: true,
    access_mode: 'public',
  });

  // Delete temp file
  fs.unlinkSync(tempFile);

  // === Step 3: Save metadata to MongoDB ===
  const backup = new BackupModel({
    site,
    fileUrl: result.secure_url,
    publicId: result.public_id,
    createdAt: new Date(),
  });
  await backup.save();

  return backup;
};

/**
 * List backups for a site
 */
export const listBackups = async (site) => {
  return BackupModel.find({ site }).sort({ createdAt: -1 });
};

/**
 * Delete backup
 */
export const deleteBackup = async (backupId) => {
  const backup = await BackupModel.findById(backupId);
  if (!backup) return false;

  // Delete from Cloudinary
  await cloudinary.uploader.destroy(backup.publicId, { resource_type: "raw" });

  // Delete from DB
  await BackupModel.findByIdAndDelete(backupId);
  return true;
};
