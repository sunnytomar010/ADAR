import express from "express";
import { exec } from "child_process";

const router = express.Router();

router.post("/run-backup", (req, res) => {
  // Use the absolute path provided to avoid "No such file" errors
  const scriptPath = 'E:\\Work Space\\Interniship\\RealProject\\ADAR\\backup_restore.py'
                      ;

  // Add encoding environment to prevent Unicode crashes on Windows
  const options = {
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' }
  };

  exec(`python "${scriptPath}" backup`, options, (error, stdout, stderr) => {
    if (error) {
      console.error(`Backup Error: ${error.message}`);
      return res.status(500).json({ error: error.message });
    }

    res.json({ 
      message: "Backup Process Finished Successfully", 
      output: stdout 
    });
  });
});

export default router;