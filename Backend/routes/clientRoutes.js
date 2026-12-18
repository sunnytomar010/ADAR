import express from "express";
import {
  createClient,
  getClients,
  callClientApi,
  revokeClientKey,
} from "../controller/clientController.js";
import { authenticate } from "../middlewares/auth.js";

const router = express.Router();

// Apply authentication to all client routes
router.use(authenticate);

// Create client
router.post("/create", createClient);

// Get all clients
router.get("/", getClients);

// Call client API
router.post("/call", callClientApi);

// Revoke client key
router.put("/revoke/:clientId", revokeClientKey);

export default router;
