// 📄 routes/integrityRoutes.js

import express from "express";
import {
  createSnapshotController,
  verifyIntegrityController,
} from "../controller/integrityController.js";
import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// ✅ Create a snapshot (Baseline)
router.post("/snapshot", authenticate, createSnapshotController);

// ✅ Verify integrity
router.post("/verify", authenticate, verifyIntegrityController);

export default router;
