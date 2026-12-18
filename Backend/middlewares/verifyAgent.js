export const verifyAgent = (req, res, next) => {
  const apiKey = req.headers["x-adar-api-key"];

  console.log("=== AGENT VERIFICATION ===");
  console.log("Request headers:", req.headers);
  console.log("Expected API key:", process.env.ADAR_API_KEY);
  console.log("Received API key:", apiKey);
  console.log("Request body:", req.body);
  console.log("==========================");

  if (!apiKey || apiKey !== process.env.ADAR_API_KEY) {
    console.log("Agent verification FAILED");
    return res.status(401).json({
      success: false,
      error: "Unauthorized backup agent"
    });
  }

  console.log("Agent verification SUCCESS");
  next();
};
