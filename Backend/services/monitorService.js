import axios from "axios";

/**
 * Base URL of Python FastAPI Monitor
 * Example: http://localhost:8000
 */
const MONITOR_BASE = process.env.MONITOR_BASE || "http://localhost:8000";

/**
 * Send request data to Monitor service for threat detection
 * This is NON-BLOCKING and FAIL-SAFE
 */


export const sendToMonitor = async (payload) => {
  try {
    await axios.post(`${MONITOR_BASE}/api/monitor`, payload, {
      headers: {
        "Content-Type": "application/json",
      },
      timeout: 1500, // short timeout to avoid API slowdown
    });
  } catch (error) {
    // Monitor down ho to backend crash na ho
    console.warn("[ADAR] Monitor service not reachable");
  }
};

/**
 * Optional: Health check for Monitor service
 * Useful for startup validation / dashboard status
 */
export const checkMonitorHealth = async () => {
  try {
    const res = await axios.get(`${MONITOR_BASE}/health`, {
      timeout: 1000,
    });
    return res.data;
  } catch (error) {
    return { status: "down" };
  }
};
