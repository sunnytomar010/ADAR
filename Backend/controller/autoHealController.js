// 📄 controllers/autoHealController.js

import { autoHealWebsite } from "../services/autoHealService.js";

/**
 * 📌 POST /api/autoheal
 * Triggers the auto-healing process for a site
 */
export const autoHealController = async (req, res) => {
  try {
    const { site, targetDir } = req.body;

    if (!site || !targetDir) {
      return res.status(400).json({ error: "site and targetDir are required" });
    }

    const result = await autoHealWebsite(site, targetDir);

    res.json(result);
  } catch (error) {
    console.error("AutoHeal Controller Error:", error);
    res.status(500).json({ error: "Internal server error" });
  }
};
