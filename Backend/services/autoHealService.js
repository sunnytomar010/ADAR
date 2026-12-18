// 📄 services/autoHealService.js

import Backup from "../models/backupModel.js";
import { verifyIntegrity } from "./integrityService.js";
import { restoreWebsite } from "./restoreService.js";
import path from "path";

/**
 * 🧠 autoHealWebsite()
 * Runs integrity check; if tampering is detected, automatically restore from the latest backup.
 * Supports both new format (siteDoc object) and old format (site string, targetDir string) for backwards compatibility.
 *
 * @param {Object|string} siteDocOrName - Site document from MongoDB with _id and projectPath, or site name (old format)
 * @param {string} [targetDir] - Directory of website files (only for old format)
 * @returns {Promise<{healed: boolean, tamperedFiles: string[], message: string}>}
 */
export const autoHealWebsite = async (siteDocOrName, targetDir) => {
  try {
    let projectPath;
    let siteId;
    
    // Support both new format (siteDoc object) and old format (string, string)
    if (typeof siteDocOrName === 'object' && siteDocOrName._id) {
      projectPath = siteDocOrName.projectPath;
      siteId = siteDocOrName._id;
    } else {
      projectPath = targetDir;
      siteId = siteDocOrName;
    }
    
    if (!projectPath) {
      return {
        healed: false,
        tamperedFiles: [],
        message: "❌ Invalid site document or missing projectPath."
      };
    }

    const snapshotPath = path.join(projectPath, "integrity_snapshot.json");

    // 1️⃣ Run integrity verification
    const result = verifyIntegrity(projectPath, snapshotPath);
    const { tamperedFiles, missingFiles, newFiles } = result;

    // If nothing is wrong, no healing needed
    if (
      tamperedFiles.length === 0 &&
      missingFiles.length === 0 &&
      newFiles.length === 0
    ) {
      return {
        healed: false,
        tamperedFiles: [],
        message: "✅ No integrity issues detected. No healing required."
      };
    }

    // 2️⃣ Fetch latest backup for this site (supports both old and new schema)
    const latestBackup = await Backup.findOne({ 
      $or: [
        { projectId: siteId },
        { site: siteDocOrName }
      ]
    }).sort({ createdAt: -1 });
    if (!latestBackup) {
      return {
        healed: false,
        tamperedFiles,
        message: "❌ Integrity issues found, but no backups are available."
      };
    }

    // 3️⃣ Restore from latest backup
    const restoreResult = await restoreWebsite(latestBackup.fileUrl, targetDir);

    if (restoreResult.success) {
      return {
        healed: true,
        tamperedFiles,
        message: `🚀 Auto-healing complete. Restored from backup: ${latestBackup.fileName}`
      };
    } else {
      return {
        healed: false,
        tamperedFiles,
        message: "❌ Failed to auto-heal website."
      };
    }
  } catch (error) {
    console.error("❌ AutoHeal error:", error);

    // Handle specific case where integrity snapshot doesn't exist
    if (error.message.includes("Integrity snapshot file not found")) {
      return {
        healed: false,
        tamperedFiles: [],
        message: "❌ No integrity snapshot found. Please create a baseline snapshot first using POST /api/integrity/snapshot."
      };
    }

    return {
      healed: false,
      tamperedFiles: [],
      message: "❌ Auto-heal process failed due to server error."
    };
  }
};
