import mongoose from "mongoose";

const clientSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    domain: { type: String, required: true },
    baseUrl: { type: String, required: true },
    apiKeyHash: { type: String, required: true },
    status: { type: String, enum: ["active", "inactive"], default: "active" },
    lastSync: { type: Date, default: null },
  },
  { timestamps: true }
);

export default mongoose.model("Client", clientSchema);
