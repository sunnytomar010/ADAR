import cron from "node-cron";
import { runAutoBackup } from "./autoBackup.js";

/**
 * Scheduler for automatic daily backups
 * Runs the backup every 24 hours at midnight (00:00)
 */
export const startAutoBackupScheduler = () => {
  // Schedule to run every day at 00:00 (midnight)
  cron.schedule("0 0 * * *", async () => {
    console.log("Running scheduled automatic backup...");
    try {
      const result = await runAutoBackup();
      console.log("Scheduled backup completed:", result);
    } catch (error) {
      console.error("Scheduled backup failed:", error);
    }
  });

  console.log("Automatic backup scheduler started. Backup will run daily at 00:00.");
};

// For testing: Run backup immediately (uncomment to test)
// runAutoBackup().then(result => console.log("Test backup result:", result)).catch(console.error);
