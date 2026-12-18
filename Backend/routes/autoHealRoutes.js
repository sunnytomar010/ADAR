// 📄 routes/autoHealRoutes.js

import express from "express";
import { autoHealController } from "../controller/autoHealController.js";
import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// ✅ Trigger Auto-Healing
router.post("/", authenticate, autoHealController);

export default router;
