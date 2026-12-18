import express from "express";
import SystemStatus from "../models/userStats.js"; // adjust path as needed

const router = express.Router();

// ✅ GET system status (latest)
router.get("/status", async (req, res) => {
  try {
    // You can adjust this query if you have multiple systems or users
    const system = await SystemStatus.findOne().sort({ updatedAt: -1 });
    if (!system) {
      return res.status(404).json({ message: "No system record found" });
    }

    res.json({
      riskScore: system.riskScore,
      systemStatus: system.systemStatus,
      systemStatusLevel: system.systemStatusLevel,
      lastBackup: system.lastBackup,
    });
  } catch (err) {
    console.error("Error fetching system status:", err);
    res.status(500).json({ message: "Server error" });
  }
});

export default router;
