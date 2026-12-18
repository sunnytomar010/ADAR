import express from "express";
import { getUserStats } from "../controller/userStatsController.js";
import { recordAttack } from "../controller/recordAttackController.js";
import { authenticate } from "../middlewares/auth.js"; // your existing file path

const router = express.Router();

router.get("/:userId", authenticate, getUserStats);
router.post("/record-attack/:userId", authenticate, recordAttack);


export default router;

