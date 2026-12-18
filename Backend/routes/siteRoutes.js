import express from "express";

import { 
  registerSite, 
  getAllSites, 
  updateSite, 
  regenerateApiKey, 
  testMonitorIntegration, 
  updateRecoverySettings,
  deleteSite 
} from "../controller/siteController.js";

import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// Protected routes for authenticated users
router.post("/", authenticate, registerSite);
router.get("/", authenticate, getAllSites);
router.put("/:id", authenticate, updateSite);
router.post("/:id/regenerate-key", authenticate, regenerateApiKey);
router.post("/test-monitor", authenticate, testMonitorIntegration);
router.put("/:id/recovery", authenticate, updateRecoverySettings);
router.delete("/:id", authenticate, deleteSite);

export default router;

