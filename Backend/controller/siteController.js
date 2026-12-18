import Site from "../models/siteModel.js";
import crypto from "crypto";
import WebsiteBackupService from "../services/websiteBackupService.js";

// Import Socket.IO instance
const getIO = () => global.io;

export const registerSite = async (req, res) => {
  try {
    console.log("Incoming site registration:", req.body);
    console.log("Authenticated user:", req.user);
    
    const { siteName, url, monitorEmail, projectPath, autoRecovery, backupFrequency } = req.body;

    // Initialize backup service
    const backupService = new WebsiteBackupService();
    await backupService.initialize();

    if (!siteName || !url || !monitorEmail || !projectPath) {
      return res.status(400).json({
        success: false,
        error: "siteName, url, monitorEmail and projectPath are required"
      });
    }

    // Always use userId from authenticated JWT token, not from request body
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    // Check if site already exists (globally or for this user)
    const existing = await Site.findOne({ site: url });
    if (existing) {
      if (existing.userId.toString() === userId) {
        return res.status(400).json({ 
          success: false,
          error: "You have already registered this site",
          existingSite: existing
        });
      } else {
        return res.status(400).json({ 
          success: false,
          error: "This site is already registered by another user",
          existingSite: existing
        });
      }
    }

    // Generate API key with ADAR prefix
    const apiKey = "adar_" + crypto.randomBytes(24).toString("hex");

    const newSite = await Site.create({
      siteName,
      site: url,
      ownerEmail: monitorEmail,
      projectPath,
      apiKey,
      userId, // Always use authenticated user ID
      autoRecovery: autoRecovery !== undefined ? autoRecovery : true,
      backupFrequency: backupFrequency || "24h"
    });

    console.log("Site created successfully:", newSite);

    // Emit Socket.IO event for site configuration created
    const io = getIO();
    if (io) {
      io.to(userId).emit("site_config_created", {
        message: "Site configuration created successfully",
        siteId: newSite._id,
        siteName: newSite.siteName
      });
    }

    // Trigger initial backup
    console.log("Triggering initial backup for new site...");
    const websiteConfig = {
      _id: newSite._id.toString(),
      siteName: newSite.siteName,
      projectPath: newSite.projectPath,
      userId: newSite.userId,
      domain: newSite.site,
      backupInterval: newSite.backupFrequency
    };

    // Emit Socket.IO event for backup started
    const io2 = getIO();
    if (io2) {
      io2.to(userId).emit("backup_started", {
        message: "Initial backup started. Preparing your website backup...",
        siteId: newSite._id,
        siteName: newSite.siteName
      });
    }

    const backupResult = await backupService.triggerInitialBackup(websiteConfig);
    
    if (backupResult.success) {
      console.log("Initial backup created successfully:", backupResult.backupId);
      
      // Emit Socket.IO event for backup completed
      const io3 = getIO();
      if (io3) {
        io3.to(userId).emit("backup_completed", {
          message: "Initial backup completed successfully",
          backupId: backupResult.backupId,
          siteId: newSite._id,
          siteName: newSite.siteName
        });
      }
      
      // Schedule periodic backups if frequency is set
      if (backupFrequency && backupFrequency !== "disabled") {
        await backupService.scheduleBackup(newSite._id.toString(), backupFrequency);
        console.log("Scheduled backups configured:", backupFrequency);
      }
    } else {
      console.error("Initial backup failed:", backupResult.error);
      
      // Emit Socket.IO event for backup failed
      const io4 = getIO();
      if (io4) {
        io4.to(userId).emit("backup_failed", {
          message: "Backup failed. Please try again.",
          error: backupResult.error,
          siteId: newSite._id,
          siteName: newSite.siteName
        });
      }
    }

    res.status(201).json({
      success: true,
      data: {
        ...newSite.toObject(),
        backupStatus: backupResult.success ? "created" : "failed",
        backupId: backupResult.backupId || null,
        backupError: backupResult.success ? null : backupResult.error
      }
    });

  } catch (error) {
    console.error("Register Site Error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error" 
    });
  }
};

export const getAllSites = async (req, res) => {
  try {
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    const sites = await Site.find({ userId }).sort({ createdAt: -1 });

    res.json({
      success: true,
      data: sites
    });

  } catch (error) {
    console.error("Get Sites Error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error" 
    });
  }
};

export const updateSite = async (req, res) => {
  try {
    const { id } = req.params;
    const { siteName, monitorEmail, projectPath, autoRecovery, backupFrequency } = req.body;
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    // Find site by id and ensure it belongs to authenticated user
    const site = await Site.findOne({ _id: id, userId });
    
    if (!site) {
      return res.status(404).json({ 
        success: false,
        error: "Site not found or access denied" 
      });
    }

    // Update allowed fields
    const updateData = {};
    if (siteName !== undefined) updateData.siteName = siteName;
    if (monitorEmail !== undefined) updateData.ownerEmail = monitorEmail;
    if (projectPath !== undefined) updateData.projectPath = projectPath;
    if (autoRecovery !== undefined) updateData.autoRecovery = autoRecovery;
    if (backupFrequency !== undefined) updateData.backupFrequency = backupFrequency;

    const updatedSite = await Site.findByIdAndUpdate(
      id, 
      updateData, 
      { new: true, runValidators: true }
    );

    console.log("Site updated successfully:", updatedSite);
    res.json({
      success: true,
      data: updatedSite
    });

  } catch (error) {
    console.error("Update Site Error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error" 
    });
  }
};

export const regenerateApiKey = async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    // Find site by id and ensure it belongs to authenticated user
    const site = await Site.findOne({ _id: id, userId });
    
    if (!site) {
      return res.status(404).json({ 
        success: false,
        error: "Site not found or access denied" 
      });
    }

    // Generate new API key
    const newApiKey = "adar_" + crypto.randomBytes(24).toString("hex");

    const updatedSite = await Site.findByIdAndUpdate(
      id, 
      { apiKey: newApiKey }, 
      { new: true }
    );

    console.log("API key regenerated successfully:", updatedSite.siteName);
    res.json({
      success: true,
      data: updatedSite
    });

  } catch (error) {
    console.error("Regenerate API key error:", error);
    res.status(500).json({
      success: false,
      error: "Internal server error"
    });
  }
};

export const deleteSite = async (req, res) => {
  try {
    const { id: siteId } = req.params;
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: "Authentication required"
      });
    }

    const site = await Site.findById(siteId);

    if (!site) {
      return res.status(404).json({
        success: false,
        error: "Site not found"
      });
    }

    if (site.userId.toString() !== userId.toString()) {
      return res.status(403).json({
        success: false,
        error: "Unauthorized"
      });
    }

    await Site.deleteOne({ _id: siteId });

    console.log("Site deleted successfully:", siteId);
    res.json({
      success: true,
      message: "Site configuration deleted successfully"
    });

  } catch (error) {
    console.error("Delete site error:", error);
    res.status(500).json({
      success: false,
      error: "Failed to delete site configuration"
    });
  }
};

export const testMonitorIntegration = async (req, res) => {
  try {
    const { apiKey } = req.body;

    if (!apiKey) {
      return res.status(400).json({ 
        success: false,
        error: "API key is required" 
      });
    }

    // Find site by API key
    const site = await Site.findOne({ apiKey });
    
    if (!site) {
      return res.status(404).json({ 
        success: false,
        error: "Invalid API key" 
      });
    }

    // Here you would typically make a test request to the monitor service
    // For now, we'll just verify the API key exists
    res.json({
      success: true,
      message: "Monitor integration test successful",
      siteName: site.siteName,
      siteUrl: site.site
    });

  } catch (error) {
    console.error("Test Monitor Integration Error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error" 
    });
  }
};

export const updateRecoverySettings = async (req, res) => {
  try {
    const { id } = req.params;
    const { autoRecovery, backupFrequency } = req.body;
    const userId = req.user?.id || req.user?._id;

    if (!userId) {
      return res.status(401).json({ 
        success: false,
        error: "Authentication required" 
      });
    }

    // Find site by id and ensure it belongs to authenticated user
    const site = await Site.findOne({ _id: id, userId });
    
    if (!site) {
      return res.status(404).json({ 
        success: false,
        error: "Site not found or access denied" 
      });
    }

    const updateData = {};
    if (autoRecovery !== undefined) updateData.autoRecovery = autoRecovery;
    if (backupFrequency !== undefined) updateData.backupFrequency = backupFrequency;

    const updatedSite = await Site.findByIdAndUpdate(
      id, 
      updateData, 
      { new: true, runValidators: true }
    );

    console.log("Recovery settings updated successfully:", updatedSite.siteName);
    res.json({
      success: true,
      data: updatedSite
    });

  } catch (error) {
    console.error("Update Recovery Settings Error:", error);
    res.status(500).json({ 
      success: false,
      error: "Internal server error" 
    });
  }
};

