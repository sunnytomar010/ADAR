import UserStats from "../models/userStats.js";
import mongoose from "mongoose";

export const getUserStats = async (req, res) => {
  const { userId } = req.params;

  // Ensure the authenticated user can only access their own stats
  if (req.user.id !== userId) {
    return res.status(403).json({ message: "Forbidden: You can only access your own stats" });
  }

  try {
    let stats = await UserStats.findOne({ userId: new mongoose.Types.ObjectId(userId) });

    if (!stats) {
      stats = new UserStats({
        userId: new mongoose.Types.ObjectId(userId),
        systemStatus: 'Online',
        riskScore: 0,
        lastBackup: new Date(),
        attackDetected: 0,
      });
      await stats.save();
    }

    // 🔹 Format lastBackup nicely for frontend
    const formattedStats = {
      systemStatus: stats.systemStatus,
      systemStatusLevel:
        stats.systemStatus === 'Online'
          ? 'secure'
          : stats.systemStatus === 'Maintenance'
          ? 'moderate'
          : 'critical',
      riskScore: stats.riskScore,
      lastBackup: new Date(stats.lastBackup).toLocaleString('en-IN', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
       attackDetected: stats.attackDetected,
      monthlyAttacks: stats.monthlyAttacks || Array(12).fill(0),
      blockedAttacks: stats.blockedAttacks || Array(12).fill(0),
    };

    res.status(200).json(formattedStats);
  } catch (error) {
    console.error("Error fetching user stats:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};