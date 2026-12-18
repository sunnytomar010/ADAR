// routes/restoreRoutes.js
import express from "express";
import { restoreLatestStableController } from "../controller/restoreController.js";
import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// ✅ Restore latest stable backup (re-enable authentication)
router.post("/latest-stable", authenticate, restoreLatestStableController);

export default router;
