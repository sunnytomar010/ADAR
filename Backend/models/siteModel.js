import mongoose from "mongoose";

const siteSchema = new mongoose.Schema({
  siteName: { type: String, required: true },
  site: { type: String, required: true },
  ownerEmail: { type: String, required: true },
  projectPath: { type: String, required: true },
  apiKey: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  status: { type: String, default: "active" },
  recovering: { type: Boolean, default: false },
  maintenanceMode: { type: Boolean, default: false },
  lastRecoveredAt: { type: Date },
  riskScore: { type: Number, default: 0 },
  autoRecovery: { type: Boolean, default: true },
  backupFrequency: { type: String, default: "24h", enum: ["1h", "6h", "12h", "24h", "7d", "30d"] },
  activeDeployment: { type: String, default: "live-system" }, // 'live-system' or 'restored-system'
  lastAutoHeal: {
    timestamp: { type: Date },
    backupId: { type: String },
    threatType: { type: String }
  }
}, { timestamps: true });

// Compound index for site + userId to ensure uniqueness per user
siteSchema.index({ site: 1, userId: 1 }, { unique: true });

// Drop any existing indexes that might be causing issues
siteSchema.pre('save', async function(next) {
  try {
    // This will be called before saving, but we can handle index issues in controller
    next();
  } catch (error) {
    next(error);
  }
});

export default mongoose.model("Site", siteSchema);




