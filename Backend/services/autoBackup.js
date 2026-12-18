import fs from "fs";
import path from "path";
import archiver from "archiver";
import cloudinary from "../configuration/cloudinary.js";

const SITE_NAME = "test_site";
const TARGET_DIR = path.join(process.cwd(), "test_site"); // Relative to backend root
const TEMP_DIR = path.join(process.cwd(), "temp");

/**
 * Automatic daily backup function for test_site folder
 * Creates ZIP locally, uploads to Cloudinary, logs URL and local path
 * Handles non-existent folders by creating them with a sample index.html
 */
export const runAutoBackup = async () => {
  try {
    // Ensure target dir exists, create with sample if not
    if (!fs.existsSync(TARGET_DIR)) {
      console.log(`Creating non-existent target directory: ${TARGET_DIR}`);
      fs.mkdirSync(TARGET_DIR, { recursive: true });
      // Create sample index.html
      fs.writeFileSync(path.join(TARGET_DIR, "index.html"), "<!DOCTYPE html><html><head><title>Test Site</title></head><body><h1>Hello from Test Site!</h1></body></html>");
    }

    // Ensure temp dir exists
    if (!fs.existsSync(TEMP_DIR)) {
      fs.mkdirSync(TEMP_DIR, { recursive: true });
    }

    const timestamp = Date.now();
    const tempFile = path.join(TEMP_DIR, `auto-backup-${SITE_NAME}-${timestamp}.zip`);

    console.log(`Starting automatic backup for ${SITE_NAME} at ${new Date().toISOString()}`);

    // Step 1: Create ZIP locally
    await new Promise((resolve, reject) => {
      const output = fs.createWriteStream(tempFile);
      const archive = archiver("zip", { zlib: { level: 9 } });

      output.on("close", () => {
        console.log(`ZIP created locally: ${tempFile}`);
        resolve();
      });
      archive.on("error", reject);
      archive.on("warning", (err) => {
        console.warn("Archive warning:", err);
      });

      archive.pipe(output);
      archive.directory(TARGET_DIR, SITE_NAME); // Prefix with site name in ZIP
      archive.finalize();
    });

    // Step 2: Upload ZIP to Cloudinary
    const result = await cloudinary.uploader.upload(tempFile, {
      resource_type: "raw",
      folder: `adar_auto_backups/${SITE_NAME}`,
      use_filename: true,
      unique_filename: true,
    });

    // Delete temp file after upload
    fs.unlinkSync(tempFile);

    // Log the results
    console.log(`Automatic backup completed successfully!`);
    console.log(`Local ZIP path (before upload): ${tempFile}`);
    console.log(`Cloudinary URL: ${result.secure_url}`);
    console.log(`Public ID: ${result.public_id}`);

    return {
      localPath: tempFile,
      cloudinaryUrl: result.secure_url,
      publicId: result.public_id,
      timestamp
    };

  } catch (error) {
    console.error(`Automatic backup failed:`, error.message);
    throw error;
  }
};
