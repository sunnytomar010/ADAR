// 📄 services/integrityService.js

import fs from "fs";
import path from "path";
import crypto from "crypto";

/**
 * 🧠 generateFileHash()
 * Generates a SHA256 hash of a file's contents.
 *
 * @param {string} filePath - Path to the file to hash
 * @returns {string} - Hex string of the file hash
 */
export const generateFileHash = (filePath) => {
  const fileBuffer = fs.readFileSync(filePath);
  const hashSum = crypto.createHash("sha256");
  hashSum.update(fileBuffer);
  return hashSum.digest("hex");
};

/**
 * 📝 createIntegritySnapshot()
 * Generates and saves a snapshot (JSON) of all critical file hashes in a directory.
 *
 * @param {string} targetDir - Directory to scan
 * @param {string} snapshotPath - Where to save the integrity snapshot (JSON)
 */
export const createIntegritySnapshot = (targetDir, snapshotPath) => {
  const snapshot = {};

  function scanDir(dir) {
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const itemPath = path.join(dir, item);
      const stats = fs.statSync(itemPath);

      if (stats.isDirectory()) {
        scanDir(itemPath);
      } else {
        const hash = generateFileHash(itemPath);
        snapshot[itemPath] = hash;
      }
    }
  }

  scanDir(targetDir);

  fs.writeFileSync(snapshotPath, JSON.stringify(snapshot, null, 2));
  console.log(`✅ Integrity snapshot created at ${snapshotPath}`);
};

/**
 * 🧪 verifyIntegrity()
 * Compares current file hashes with a stored snapshot and detects changes.
 *
 * @param {string} targetDir - Directory to scan
 * @param {string} snapshotPath - Path to existing integrity snapshot (JSON)
 * @returns {{ tamperedFiles: string[], missingFiles: string[], newFiles: string[] }}
 */
export const verifyIntegrity = (targetDir, snapshotPath) => {
  if (!fs.existsSync(snapshotPath)) {
    throw new Error("❌ Integrity snapshot file not found");
  }

  const snapshot = JSON.parse(fs.readFileSync(snapshotPath, "utf-8"));
  const currentHashes = {};

  function scanDir(dir) {
    const items = fs.readdirSync(dir);
    for (const item of items) {
      const itemPath = path.join(dir, item);
      const stats = fs.statSync(itemPath);

      if (stats.isDirectory()) {
        scanDir(itemPath);
      } else {
        currentHashes[itemPath] = generateFileHash(itemPath);
      }
    }
  }

  scanDir(targetDir);

  const tamperedFiles = [];
  const missingFiles = [];
  const newFiles = [];

  // Check for tampering & missing
  for (const [filePath, originalHash] of Object.entries(snapshot)) {
    if (!currentHashes[filePath]) {
      missingFiles.push(filePath);
    } else if (currentHashes[filePath] !== originalHash) {
      tamperedFiles.push(filePath);
    }
  }

  // Check for new files
    for (const filePath of Object.keys(currentHashes)) {
    if (!snapshot[filePath]) {
      newFiles.push(filePath);
    }
  }

  return { tamperedFiles, missingFiles, newFiles };
};
