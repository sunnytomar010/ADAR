import crypto from "crypto";

export const generateApiKey = () => {
  return `adar-client-${crypto.randomBytes(16).toString("hex")}`;
};
