import express from "express"
import { exec } from "child_process"
import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

// Fix __dirname for ES modules
const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const router = express.Router()

// POST /api/restore-latest
router.post("/restore-latest", (req, res) => {

  try {

    const backupDir = path.join(__dirname, "../../backups")

    // get all manifest files
    const manifests = fs
      .readdirSync(backupDir)
      .filter((file) => file.endsWith("manifest.json"))
      .sort()
      .reverse()

    if (manifests.length === 0) {
      return res.status(404).json({
        success:false,
        message:"No backups found"
      })
    }

    const latestManifest = manifests[0]

    // full path of manifest
    const manifestPath = path.join(backupDir, latestManifest)

    // python script path
    const scriptPath = path.join(__dirname, "../../backup_restore.py")

    console.log("Using manifest:", manifestPath)

    exec(
      `python "${scriptPath}" restore "${manifestPath}"`,
      (error, stdout, stderr) => {

        if (error) {
          console.error("Restore error:", stderr)

          return res.status(500).json({
            success:false,
            message:"Restore failed",
            error:stderr
          })
        }

        res.json({
          success:true,
          message:"Restore started successfully",
          output:stdout
        })

      }
    )

  } catch (err) {

    console.error(err)

    res.status(500).json({
      success:false,
      message:"Server error",
      error:err.message
    })

  }

})

export default router