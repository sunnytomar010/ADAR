import mongoose from 'mongoose';

const threatLogSchema = new mongoose.Schema({
  siteId: { type: mongoose.Schema.Types.ObjectId, ref: 'Site', required: true },
  type: { type: String, required: true },
  ip: { type: String, required: true },
  payload: { type: String },
  severity: { type: String, enum: ['Low', 'Medium', 'High', 'Critical'], default: 'Low' },
  actionTaken: { type: String, enum: ['none', 'logged', 'rate_limited', 'blocked', 'backup_triggered', 'recovery_initiated', 'credentials_rotated'] },
  responseStatus: { type: String, enum: ['pending', 'success', 'failed', 'partial'] },
  blocked: { type: Boolean, default: false },
  status: { type: String, enum: ['Pending', 'Blocked'], default: 'Pending' },
  recoveryTriggered: { type: Boolean, default: false },
  blockedUntil: { type: Date },
  responseDetails: { type: mongoose.Schema.Types.Mixed },
  notificationSent: { type: Boolean, default: false },
  notificationSentAt: { type: Date },
  createdAt: { type: Date, default: Date.now }
});

export default mongoose.model('ThreatLog', threatLogSchema);
