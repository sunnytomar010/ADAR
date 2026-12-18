// 📄 controllers/integrityController.js

import path from "path";
import {
  createIntegritySnapshot,
  verifyIntegrity,
} from "../services/integrityService.js";

/**
 * 📌 POST /api/integrity/snapshot
 * Create a new integrity baseline snapshot for a website
 */
export const createSnapshotController = async (req, res) => {
  try {
    const { targetDir } = req.body;

    if (!targetDir) {
      return res.status(400).json({ error: "targetDir is required" });
    }

    const snapshotPath = path.join(targetDir, "integrity_snapshot.json");
    createIntegritySnapshot(targetDir, snapshotPath);

    res.json({
      message: "✅ Integrity snapshot created successfully",
      snapshotPath,
    });
  } catch (error) {
    console.error("❌ Snapshot error:", error);
    res.status(500).json({ error: "Failed to create integrity snapshot" });
  }
};

/**
 * 📌 POST /api/integrity/verify
 * Verify integrity of website files against existing snapshot
 */
export const verifyIntegrityController = async (req, res) => {
  try {
    const { targetDir } = req.body;

    if (!targetDir) {
      return res.status(400).json({ error: "targetDir is required" });
    }

    const snapshotPath = path.join(targetDir, "integrity_snapshot.json");

    const result = verifyIntegrity(targetDir, snapshotPath);

    res.json({
      message: "✅ Integrity verification completed",
      ...result,
    });
  } catch (error) {
    console.error("❌ Integrity verify error:", error);
    res.status(500).json({ error: "Failed to verify integrity" });
  }
};
