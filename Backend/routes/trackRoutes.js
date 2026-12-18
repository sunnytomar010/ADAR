import express from "express";
import { trackClient } from "../controller/trackController.js";
import { authenticateApiKey } from "../middlewares/apiKeyAuth.js";

const router = express.Router();

/**
 * POST /api/track
 * Main endpoint for external websites to send security events
 * Uses API key authentication instead of JWT
 */
router.post("/", authenticateApiKey, trackClient);

/**
 * GET /api/track
 * Health check endpoint
 */
router.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Track API working"
  });
});

export default router;
