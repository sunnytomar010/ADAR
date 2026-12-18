import UserStats from "../models/userStats.js";
import mongoose from "mongoose";

// type = 'blocked' | 'total'
export const recordAttack = async (req, res) => {
  const { userId } = req.params;
  const { blocked = false } = req.body; // blocked or not

  if (req.user.id !== userId) {
    return res.status(403).json({ message: "Forbidden" });
  }

  try {
    const stats = await UserStats.findOne({ userId: new mongoose.Types.ObjectId(userId) });

    if (!stats) {
      return res.status(404).json({ message: "Stats not found" });
    }

    const monthIndex = new Date().getMonth(); // 0 = Jan, 1 = Feb, ..., 11 = Dec

    // Initialize arrays if undefined
    stats.monthlyAttacks = stats.monthlyAttacks || Array(12).fill(0);
    stats.blockedAttacks = stats.blockedAttacks || Array(12).fill(0);

    // Increment counts
    stats.monthlyAttacks[monthIndex] += 1;
    if (blocked) stats.blockedAttacks[monthIndex] += 1;

    // Optionally increment attackDetected count
    stats.attackDetected += 1;

    await stats.save();

    res.status(200).json({ message: "Attack recorded successfully" });
  } catch (error) {
    console.error("Error recording attack:", error);
    res.status(500).json({ message: "Internal server error" });
  }
};
