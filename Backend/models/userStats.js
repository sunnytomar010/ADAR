// models/UserStats.js
import mongoose from "mongoose";

const userStatsSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    systemStatus: { type: String, default: "Unknown" },
    systemStatusLevel: { type: String, enum: ["critical", "moderate", "secure", "unknown"], default: "unknown" },
    riskScore: { type: Number, default: 0 },
    lastBackup: { type: Date, default: null },
    attackDetected: { type: Number, default: 0 },
    monthlyAttacks: { type: [Number], default: Array(12).fill(0) },
    blockedAttacks: { type: [Number], default: Array(12).fill(0) },
  },
  { timestamps: true }
);

const UserStats = mongoose.models.UserStats || mongoose.model("UserStats", userStatsSchema);

export default UserStats;
