import express from "express";
import { handleThreatDetected } from "../controller/securityController.js";

const router = express.Router();

// POST /api/security/threat-detected - Handle threat detection from Monitor service
router.post("/threat-detected", handleThreatDetected);

export default router;
