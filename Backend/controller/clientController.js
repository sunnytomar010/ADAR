import bcrypt from "bcrypt";
import axios from "axios";
import Client from "../models/Client.js";
import { generateApiKey } from "../utils/generateApiKey.js";
import { createLogger } from "../services/logger.js";

const logger = createLogger();

// Create client and generate API key
export const createClient = async (req, res) => {
  try {
    const { name, domain, baseUrl } = req.body;

    if (!name || !domain || !baseUrl) {
      return res.status(400).json({ success: false, message: "Name, domain, and baseUrl are required" });
    }

    if (!baseUrl.startsWith('https://')) {
      return res.status(400).json({ success: false, message: "Base URL must be HTTPS" });
    }

    const apiKey = generateApiKey();
    const apiKeyHash = await bcrypt.hash(apiKey, 10);

    const client = await Client.create({
      name,
      domain,
      baseUrl,
      apiKeyHash,
    });

    res.json({
      success: true,
      message: "Client registered successfully",
      clientId: client._id,
      apiKey, // send plain key once to admin to share with client
    });
  } catch (error) {
    logger.error("Error creating client:", error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Fetch client info
export const getClients = async (req, res) => {
  try {
    const clients = await Client.find().sort({ createdAt: -1 });
    res.json({ success: true, clients });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

// Call client's site API
export const callClientApi = async (req, res) => {
  try {
    const { clientId, endpoint, method, payload, apiKeyPlain } = req.body;

    if (!clientId || !endpoint || !method || !apiKeyPlain) {
      return res.status(400).json({ success: false, message: "clientId, endpoint, method, and apiKeyPlain are required" });
    }

    if (!['GET', 'POST'].includes(method)) {
      return res.status(400).json({ success: false, message: "Method must be GET or POST" });
    }

    let parsedPayload = {};
    if (payload) {
      try {
        parsedPayload = JSON.parse(payload);
      } catch (e) {
        return res.status(400).json({ success: false, message: "Invalid JSON payload" });
      }
    }

    const client = await Client.findById(clientId);
    if (!client) return res.status(404).json({ success: false, message: "Client not found" });

    if (client.status !== 'active') return res.status(403).json({ success: false, message: "Client is inactive" });

    if (!client.baseUrl.startsWith('https://')) return res.status(400).json({ success: false, message: "Client base URL must be HTTPS" });

    const isValidKey = await bcrypt.compare(apiKeyPlain, client.apiKeyHash);
    if (!isValidKey) return res.status(401).json({ success: false, message: "Invalid API key" });

    const response = await axios({
      url: `${client.baseUrl}${endpoint}`,
      method: method,
      data: parsedPayload,
      headers: {
        Authorization: `Bearer ${apiKeyPlain}`,
      },
    });

    await Client.findByIdAndUpdate(clientId, { lastSync: new Date() });

    res.json({ success: true, data: response.data });
  } catch (error) {
    logger.error(`Client API call failed for client ${req.body.clientId}: ${error.message}`, {
      endpoint: req.body.endpoint,
      method: req.body.method,
      status: error.response?.status
    });
    res.status(500).json({
      success: false,
      message: error.response?.data || error.message,
    });
  }
};

// Revoke API key
export const revokeClientKey = async (req, res) => {
  try {
    const { clientId } = req.params;
    await Client.findByIdAndUpdate(clientId, { status: "inactive" });
    res.json({ success: true, message: "Client key revoked successfully" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
