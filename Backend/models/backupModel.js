import mongoose from 'mongoose';

const backupSchema = new mongoose.Schema({
  backupId: String,
  projectId: String,
  site: String,
  fileUrl: String,
  publicId: String,
  backupPath: String,
  manifestPath: String,
  status: {
    type: String,
    enum: ['pending', 'running', 'completed', 'failed'],
    default: 'pending'
  },
  backupType: {
    type: String,
    enum: ['scheduled', 'manual', 'emergency'],
    default: 'scheduled'
  },
  threatInfo: {
    threatType: String,
    severity: String,
    timestamp: Date
  },
  recoveryLogs: [{
    siteId: String,
    backupId: String,
    action: String,
    threatInfo: Object,
    timestamp: Date,
    userId: String
  }],
  stats: {
    totalFiles: Number,
    totalSize: Number,
    processedFiles: Number,
    processedSize: Number,
    errors: Number,
    startTime: Date,
    endTime: Date,
    duration: Number
  },
  userId: String,
  createdAt: {
    type: Date,
    default: Date.now
  },
  completedAt: Date,
  updatedAt: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

export default mongoose.model("Backup", backupSchema);
