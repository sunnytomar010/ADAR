import React, { useState, useEffect } from "react";
import Layout from "../components/Layout";
import { useUser } from "../lib/UserContext";
import siteService from "../services/siteService";
import { ShieldCheckIcon, ExclamationTriangleIcon, CheckCircleIcon } from "@heroicons/react/24/solid";
import { io } from "socket.io-client";

const RocketIcon = ({ className = "w-8 h-8 text-amber-600" }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09z" />
    <path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2z" />
    <path d="M9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0" />
    <path d="M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5" />
  </svg>
);
const MicroscopeIcon = ({ className = "w-8 h-8 text-lime-800" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M6 18h8" />
    <path d="M3 22h18" />
    <path d="M14 22a7 7 0 1 0 0-14h-1" />
    <path d="M9 14h2" />
    <path d="M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z" />
    <path d="M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3" />
  </svg>
);

const RotateCCWIcon = ({ className = "w-8 h-8 text-lime-800" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

const CheckIcon = ({ className = "w-5 h-5 text-green-500" }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
  >
    <path d="m9 10 2 2 4-4" />
    <rect width="20" height="14" x="2" y="3" rx="2" />
    <path d="M12 17v4" />
    <path d="M8 21h8" />
  </svg>
);

const ShieldIcon = ({ className = "w-5 h-5 mr-1 text-green-800" }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
    <path d="M9 12l2 2 4-4" />
  </svg>
);

const ClockArrowUpIcon = ({ className = "w-8 h-8 text-pink-700" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
  >
    <path d="M12 6v6l1.56.78" />
    <path d="M13.227 21.925a10 10 0 1 1 8.767-9.588" />
    <path d="m14 18 4-4 4 4" />
    <path d="M18 22v-8" />
  </svg>
);

const CalendarIcon = ({ className = "w-8 h-8 text-teal-700" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
  >
    <path d="m14 18 4-4 4 4" />
    <path d="M16 2v4" />
    <path d="M18 22v-8" />
    <path d="M21 11.343V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h9" />
    <path d="M3 10h18" />
    <path d="M8 2v4" />
  </svg>
);

const ScanHeartIcon = ({ className = "w-8 h-8 text-emerald-700" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
  >
    <path d="M17 3h2a2 2 0 0 1 2 2v2" />
    <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
    <path d="M3 7V5a2 2 0 0 1 2-2h2" />
    <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
    <path d="M7.828 13.07A3 3 0 0 1 12 8.764a3 3 0 0 1 4.172 4.306l-3.447 3.62a1 1 0 0 1-1.449 0z" />
  </svg>
);

const FeatherIcon = ({ className = "w-6 h-6 text-lime-800" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
  >
    <path d="M12.67 19a2 2 0 0 0 1.416-.588l6.154-6.172a6 6 0 0 0-8.49-8.49L5.586 9.914A2 2 0 0 0 5 11.328V18a1 1 0 0 0 1 1z" />
    <path d="M16 8 2 22" />
    <path d="M17.5 15H9" />
  </svg>
);

const BrainCircuitIcon = ({ className = "w-8 h-8 text-purple-800" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path d="M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z" />
    <path d="M9 13a4.5 4.5 0 0 0 3-4" />
    <path d="M6.003 5.125A3 3 0 0 0 6.401 6.5" />
    <path d="M3.477 10.896a4 4 0 0 1 .585-.396" />
    <path d="M6 18a4 4 0 0 1-1.967-.516" />
    <path d="M12 13h4" />
    <path d="M12 18h6a2 2 0 0 1 2 2v1" />
    <path d="M12 8h8" />
    <path d="M16 8V5a2 2 0 0 1 2-2" />
    <circle cx="16" cy="13" r=".5" />
    <circle cx="18" cy="3" r=".5" />
    <circle cx="20" cy="21" r=".5" />
    <circle cx="20" cy="8" r=".5" />
  </svg>
);

const StatusIcon = ({ status, className = "w-6 h-6" }) => {
  if (status) return <CheckIcon className={`${className} text-green-700`} />;
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      className={`${className} text-red-600`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
    >
      <path d="m14.5 12.5-5-5" />
      <path d="m9.5 12.5 5-5" />
      <rect width="20" height="14" x="2" y="3" rx="2" />
      <path d="M12 17v4" />
      <path d="M8 21h8" />
    </svg>
  );
};

const LockKeyholeIcon = ({ className = "w-8 h-8 text-lime-800" }) => (
  <svg
    className={className}
    fill="none"
    stroke="currentColor"
    strokeWidth="2.75"
    strokeLinecap="round"
    strokeLinejoin="round"
    viewBox="0 0 24 24"
    xmlns="http://www.w3.org/2000/svg"
  >
    <circle cx="12" cy="16" r="1" />
    <rect x="3" y="10" width="18" height="12" rx="2" />
    <path d="M7 10V7a5 5 0 0 1 10 0v3" />
  </svg>
);

const PerformanceIcon = ({ status }) => {
  if (status === "Optimal") {
    return (
      <svg
        className="w-8 h-8 text-green-700"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        viewBox="0 0 24 24"
      >
        <path d="M21.801 10A10 10 0 1 1 17 3.335" />
        <path d="m9 11 3 3L22 4" />
      </svg>
    );
  }
  if (status === "Degraded") {
    return (
      <svg
        className="w-8 h-8 text-amber-700"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        viewBox="0 0 24 24"
      >
        <path d="M22 2L2 22" />
        <circle cx="12" cy="12" r="10" />
      </svg>
    );
  }
  return (
    <svg
      className="w-8 h-8 text-red-700"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
    >
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
};

// --- AutoHeal Component ---
const AutoHeal = () => {
  const { user } = useUser();
  const [autoHealingEnabled, setAutoHealingEnabled] = useState(true);
  const [riskScore, setRiskScore] = useState(0);
  const [performanceStatus, setPerformanceStatus] = useState("Optimal");
  const [sites, setSites] = useState([]);
  const [loadingSites, setLoadingSites] = useState(false);
  const [showBackupSelector, setShowBackupSelector] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [pendingOperation, setPendingOperation] = useState(null); // 'backup' or 'restore'
  const [backupInfo, setBackupInfo] = useState(null);

  // Toast State
  const [toast, setToast] = useState({
    show: false,
    message: "",
    type: "success",
  });

  const showToast = (message, type = "success") => {
  setToast({ show: true, message, type });

  setTimeout(() => {
    const el = document.querySelector(".toast-enter");
    if (el) {
      el.classList.remove("toast-enter");
      el.classList.add("toast-exit");
    }

    setTimeout(() => {
      setToast({ show: false, message: "", type: "success" });
    }, 500); 
    // wait for fade out
  }, 800);
};
  

  const fetchSites = async () => {
    try {
      setLoadingSites(true);
      const data = await siteService.getSites();
      setSites(data.data || data || []);
    } catch (error) {
      console.error("Error fetching sites:", error);
      showToast("Failed to fetch sites", "error");
    } finally {
      setLoadingSites(false);
    }
  };

  const fetchBackupInfo = async () => {
    try {
      const token = localStorage.getItem("token");
      if (!token) return;

      const response = await fetch("/api/backup/latest", {
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });

      if (response.ok) {
        const data = await response.json();
        setBackupInfo(data.data);
      } else {
        console.error("Failed to fetch backup info:", response.status);
        setBackupInfo(null);
      }
    } catch (error) {
      console.error("Error fetching backup info:", error);
      setBackupInfo(null);
    }
  };

  useEffect(() => {
    fetchSites();
    fetchBackupInfo();

    // Poll for backup updates every 10 seconds
    const backupInterval = setInterval(() => {
      fetchBackupInfo();
    }, 10000);

    return () => clearInterval(backupInterval);
  }, []);

  // Socket connection for AutoHeal events
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) return;

    const socket = io("http://localhost:5000", {
      auth: { token },
      transports: ["websocket"]
    });

    // Listen for AutoHeal triggered events
    socket.on("autoheal:triggered", (data) => {
      console.log("AutoHeal triggered:", data);
      
      // Show toast notification
      showToast(
        `AutoHeal activated for ${data.siteName}. System restored to a safe backup.`,
        "info"
      );

      // Refresh sites to get updated status
      fetchSites();
    });

    // Listen for backup/restore completion events
    socket.on("backup:completed", (data) => {
      console.log("Backup completed:", data);
      showToast("Backup completed successfully.", "success");
      fetchSites();
      fetchBackupInfo(); // Refresh backup info
    });

    socket.on("restore:completed", (data) => {
      console.log("Restore completed:", data);
      showToast("System restored successfully.", "success");
      fetchSites();
    });

    socket.on("backup:failed", (data) => {
      console.log("Backup failed:", data);
      showToast("Backup failed. Please check logs.", "error");
    });

    socket.on("restore:failed", (data) => {
      console.log("Restore failed:", data);
      showToast("Restore failed. Please check logs.", "error");
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // Reset pending operation when modal is closed
  useEffect(() => {
    if (!showBackupSelector) {
      setPendingOperation(null);
    }
  }, [showBackupSelector]);

  const toggleAutoHealing = () => {
    setAutoHealingEnabled((prev) => !prev);
    showToast(
      `Auto-Healing ${!autoHealingEnabled ? "Enabled" : "Disabled"}`,
      "success",
    );
  };

  const handleBackup = async (site) => {
    try {
      const token = localStorage.getItem("token");
      const response = await fetch('http://localhost:5000/api/backup/create', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          siteId: site._id,
          projectPath: site.projectPath,
          userId: user?.id || 'system'
        })
      });
      
      const data = await response.json();
      if (data.success) {
        showToast('Backup started successfully', 'success');
      } else {
        showToast(data.error || 'Backup failed', 'error');
      }
    } catch (error) {
      console.error('Backup error:', error);
      showToast('Backup failed: ' + error.message, 'error');
    }
  };
  
  const handleRestore = async (site) => {
    try {
      // Set restoring state to disable button
      setRestoring(true);
      
      // Show immediate feedback that restore is starting
      showToast("Restore process started...", "info");
      
      const token = localStorage.getItem("token");
      const response = await fetch('http://localhost:5000/api/restore/latest-stable', {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          siteId: site._id,
          targetPath: site.projectPath 
        })
      });
      
      const data = await response.json();
      
      if (data.success) {
        showToast("Backup restore initiated successfully.", "success");
      } else {
        showToast(data.error || "Restore failed. Please check logs.", "error");
      }
    } catch (error) {
      console.error('Restore error:', error);
      showToast("Restore failed. Please check logs.", "error");
    } finally {
      // Re-enable the restore button
      setRestoring(false);
    }
  };

  const handleTriggerBackup = () => {
    if (sites.length === 0) {
      showToast('No sites available for backup', 'error');
      return;
    }
    
    if (sites.length === 1) {
      // If only one site, backup immediately without showing selector
      setPendingOperation('backup');
      handleBackup(sites[0]);
    } else {
      // Multiple sites - show selector modal
      setPendingOperation('backup');
      setShowBackupSelector(true);
    }
  };

  const handleSelectSiteForBackup = async (site) => {
    setShowBackupSelector(false);
    if (pendingOperation === 'backup') {
      await handleBackup(site);
    } else if (pendingOperation === 'restore') {
      await handleRestore(site);
    }
    setPendingOperation(null); // Reset pending operation
  };

  const getPerformanceStatus = (score) => {
    if (score < 20) return "Optimal";
    if (score <= 60) return "Degraded";
    return "Critical";
  };

  const fetchSystemStatus = async () => {
    try {
      const token = localStorage.getItem("token");
      const res = await fetch("http://localhost:5000/api/system/status", {
        headers: {
          "Authorization": `Bearer ${token}`
        }
      });
      const data = await res.json();
      if (data?.riskScore !== undefined) {
        setRiskScore(data.riskScore);
        setPerformanceStatus(getPerformanceStatus(data.riskScore));
      }
    } catch (err) {
      console.error("Error fetching system status:", err);
    }
  };

  useEffect(() => {
    fetchSystemStatus();
    fetchSites();
    const interval = setInterval(fetchSystemStatus, 30000);
    return () => clearInterval(interval);
  }, []);

  const performanceStyles = {
    Optimal: {
      bg: "bg-green-100",
      border: "border-green-600",
      text: "text-green-700",
    },
    Degraded: {
      bg: "bg-amber-100",
      border: "border-amber-600",
      text: "text-amber-700",
    },
    Critical: {
      bg: "bg-red-100",
      border: "border-red-600",
      text: "text-red-700",
    },
  };

  const { bg, border, text } = performanceStyles[performanceStatus];

  return (
    <Layout title="AutoHealing & Recovery">
      <div className="max-w-7xl mx-auto space-y-6 relative">
        {/* Header */}
        <div>
          <h1 className="text-2xl sm:text-3xl lg:text-4xl text-[#053196]" 
      style={{ fontFamily: "General", fontWeight: 700 }}>
            Auto Healing & Recovery
          </h1>
          <p className="text-sm text-[#053096d8] mt-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}>
            Configure automated threat response and system recovery.
          </p>
          <hr className="border-dotted border-blue-900 my-2" />
        </div>

        <div className="space-y-6">
          {/* Top Row */}
          <div className="p-4 rounded-2xl  bg-purple-50 border border-purple-800/50 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h2 className="text-xl text-purple-800 flex items-center gap-2"
              style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                <BrainCircuitIcon /> Adaptive Healing
              </h2>
            </div>
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center bg-green-100 text-green-800 border border-green-500 text-sm font-semibold px-3 py-1 rounded-full"
              style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                <ShieldIcon /> Protected
              </span>
              <div className="flex items-center gap-3">
                <button
                  onClick={toggleAutoHealing}
                  role="switch"
                  aria-checked={autoHealingEnabled}
                  className={`relative inline-flex items-center h-7 rounded-full w-14 transition-colors duration-300 focus:outline-none ${autoHealingEnabled ? "bg-green-600 hover:bg-green-600" : "bg-gray-500 hover:bg-gray-400"}`}
                >
                  <span
                    className={`inline-block w-6 h-6 transform bg-[#F5F5F5] rounded-full transition-transform duration-300 shadow ${autoHealingEnabled ? "translate-x-7" : "translate-x-1"}`}
                  />
                </button>
                <span
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
                  className={`text-sm font-semibold ${autoHealingEnabled ? "text-green-800" : "text-red-800"}`}
                >
                  {autoHealingEnabled ? "ON" : "OFF"}
                </span>
              </div>
            </div>
          </div>

          {/* Main Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="p-6 bg-sky-50 border border-sky-800/50 rounded-2xl">
                <div className="flex items-start justify-between gap-4">
                  <h3 className="text-xl font-bold text-emerald-700 flex items-center gap-2"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                    <ScanHeartIcon /> Healing System
                  </h3>
                  <div
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold ${autoHealingEnabled ? "bg-green-100 text-green-700 ring-1 ring-green-700" : "bg-red-100 text-red-700 ring-1 ring-red-700"}`}
                  >
                    {autoHealingEnabled ? "Active" : "Inactive"}
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div
                    className={`rounded-xl p-4 ${autoHealingEnabled ? "bg-green-100 border-l-4 border-green-600" : "bg-red-100 border-l-4 border-red-600"} shadow-sm`}
                  >
                    <div className="flex items-center gap-3">
                      <StatusIcon
                        status={autoHealingEnabled}
                        className="w-8 h-8"
                      />
                      <div>
                        <h4
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}
                          className={`${autoHealingEnabled ? "text-green-700" : "text-red-700"} font-extrabold text-lg`}
                        >
                          {autoHealingEnabled ? "Active" : "Inactive"}
                        </h4>
                        <p className="text-xs text-gray-700"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          {autoHealingEnabled
                            ? "Auto-healing is enabled"
                            : "Auto-healing is disabled"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div
                    className={`rounded-xl p-4 ${bg} border-l-4 ${border} shadow-sm transition-all duration-500`}
                  >
                    <div className="flex items-center gap-3">
                      <PerformanceIcon status={performanceStatus} />
                      <div>
                        <h4 className={`${text} text-lg`}
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          {performanceStatus}
                        </h4>
                        <p style={{ fontFamily: "Chillax", fontWeight: 500 }}
                        className="text-xs text-gray-700">
                          {performanceStatus === "Optimal"
                            ? "All systems functioning normally"
                            : performanceStatus === "Degraded"
                              ? "Minor performance degradation detected"
                              : "System under critical risk"}
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-teal-100 border-l-4 border-teal-600 shadow-sm">
                    <div className="flex items-center gap-3">
                      <CalendarIcon />
                      <div>
                        <h4 className="text-teal-700 text-lg"
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          Daily
                        </h4>
                        <p className="text-xs text-gray-700"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          Automated backup schedule
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-pink-100 border-l-4 border-pink-600 shadow-sm">
                    <div className="flex items-center gap-3">
                      <ClockArrowUpIcon />
                      <div>
                        <h4 className="text-pink-700 text-lg"
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          {backupInfo && (backupInfo.completedAt || backupInfo.createdAt) ? 
                            (() => {
                              const diff = Date.now() - new Date(backupInfo.completedAt || backupInfo.createdAt).getTime();
                              const hours = Math.floor(diff / (1000 * 60 * 60));
                              const days = Math.floor(hours / 24);
                              if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
                              if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
                              return 'Just now';
                            })() : "No backup data"}
                        </h4>
                        <p className="text-xs text-gray-700"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          Last Backup — {backupInfo && (backupInfo.completedAt || backupInfo.createdAt) ? 
                            (() => {
                              const date = new Date(backupInfo.completedAt || backupInfo.createdAt);
                              return isNaN(date.getTime()) ? "Invalid Date" : date.toLocaleString('en-US', {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true
                              });
                            })() : "No backup data"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 bg-lime-50 border border-lime-800/50 rounded-2xl">
                <h3 className="text-xl font-bold text-lime-800 flex items-center gap-2"
                style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                  <FeatherIcon /> Features Offering
                </h3>
                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4"
                >
                  <div className="rounded-xl p-4 bg-lime-100 border-l-4 border-lime-600 shadow-sm">
                    <div className="flex items-center gap-3">
                      <LockKeyholeIcon />
                      <div>
                        <p className="font-bold text-lime-800"
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          Automatic Threat Blocking
                        </p>
                        <p className="text-xs text-gray-700"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          Block malicious IPs automatically
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-lime-100 border-l-4 border-lime-600 shadow-sm">
                    <div className="flex items-center gap-3">
                      <MicroscopeIcon />
                      <div>
                        <p className="font-bold text-lime-800"
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          Malware Quarantine
                        </p>
                         <p className="text-xs text-gray-700"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          Isolate infected files automatically
                        </p>
                      </div>
                    </div>
                  </div>
                  <div className="rounded-xl p-4 bg-lime-100 border-l-4 border-lime-600 shadow-sm">
                    <div className="flex items-center gap-3">
                      <RotateCCWIcon />
                      <div>
                        <p className="font-bold text-lime-800"
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          System Recovery
                        </p>
                         <p className="text-xs text-gray-700"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          Auto-restore from clean backups
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="space-y-6">
              <div className="p-6 bg-indigo-800 rounded-2xl shadow-sm">
                <div className="flex items-center gap-2">
                  <RotateCCWIcon className="w-6 h-6 text-[#F5F5F5]" />
                  <h4 className="text-xl text-[#F5F5F5]"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                    Backup & Restore
                  </h4>
                </div>
                <div className="mt-4 bg-indigo-50 p-4 rounded-lg border border-indigo-200">
                  <p className="text-sm  text-gray-900"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                    Latest Backup Available
                  </p>
                  <p className="text-xs text-gray-600 mt-1"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                    {backupInfo && (backupInfo.completedAt || backupInfo.createdAt) ? 
                      (() => {
                        const date = new Date(backupInfo.completedAt || backupInfo.createdAt);
                        return isNaN(date.getTime()) ? 
                          "Full system backup from Unknown Time" :
                          `Full system backup from ${date.toLocaleString('en-US', {
                            month: 'short',
                            day: 'numeric', 
                            year: 'numeric',
                            at: 'numeric',
                            hour: 'numeric',
                            minute: '2-digit',
                            hour12: true
                          })}`;
                      })() : 
                      "Loading backup information..."}
                  </p>
                  <ul className="mt-3 text-xs text-gray-700 list-disc list-inside space-y-0.5"
                  style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                    <li>All website configurations</li>
                    <li>Security policies and rules</li>
                    <li>User settings and preferences</li>
                  </ul>
                </div>
                <button  
                  onClick={() => {
                    if (sites.length === 0) {
                      showToast('No sites available for restore', 'error');
                      return;
                    }
                    if (sites.length === 1) {
                      setPendingOperation('restore');
                      handleRestore(sites[0]);
                    } else {
                      // Show site selector for restore
                      setPendingOperation('restore');
                      setShowBackupSelector(true);
                    }
                  }} 
                  disabled={restoring}
                  className={`mt-4 w-full cursor-pointer bg-white text-indigo-800 py-2.5 rounded-lg hover:bg-[#F5F5F5] transition shadow ${restoring ? 'opacity-50 cursor-not-allowed' : ''}`}
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                  {restoring ? 'Restoring...' : 'Restore from Backup'}
                </button>
              </div>

              <div className="p-6 bg-amber-50/50 rounded-2xl border border-amber-600 shadow-sm">
                <h4 className="text-xl font-bold text-amber-600 flex items-center gap-2"
                style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                  <RocketIcon /> Quick Actions
                </h4>
                <p className="text-xs text-amber-600  mt-1"
                style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                  One-click operations for maintenance
                </p>
                <div className="mt-4 flex flex-col gap-3">
                  <button
                     onClick={handleTriggerBackup}
                    className="w-full py-2 rounded-lg border border-lime-300 bg-lime-600 text-[#F5F5F5] hover:bg-[#F5F5F5] hover:text-lime-600 cursor-pointer transition"
                    style={{ fontFamily: "Chillax", fontWeight: 600 }}
                  >
                    {loadingSites ? 'Loading Sites...' : sites.length === 0 ? 'No Sites Available' : 'Trigger Backup'}
                  </button>
                  <button
                    onClick={toggleAutoHealing}
                    disabled={!autoHealingEnabled}
                    className="w-full py-2 rounded-lg border border-rose-300 bg-rose-600 text-[#F5F5F5] hover:bg-[#F5F5F5] hover:text-rose-600 cursor-pointer transition disabled:opacity-50 disabled:cursor-not-allowed"
                    style={{ fontFamily: "Chillax", fontWeight: 600 }}
                  >
                    Disable Auto Healing
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

       {toast.show && (
  <div className="fixed bottom-6 left-1/2 z-50">
    <div
      className="toast-enter flex items-center w-full max-w-sm p-4 text-gray-900 bg-white rounded-xl shadow-2xl border border-indigo-100"
      role="alert"
    >
      {/* Status Icon */}
      <svg
        className={`w-5 h-5 ${toast.type === "success" ? "text-green-500" : "text-red-500"}`}
        xmlns="http://www.w3.org/2000/svg"
        fill="none"
        viewBox="0 0 24 24"
      >
        <path
          stroke="currentColor"
          strokeWidth="2"
          d="m12 18-7 3 7-18 7 18-7-3Zm0 0v-5"
        />
      </svg>

      {/* Message */}
      <div className="ms-2.5 text-sm border-s border-gray-200 ps-3.5 font-medium">
        {toast.message}
      </div>

      {/* Close Button (Your SVG ✅) */}
      <button
        onClick={() => setToast({ ...toast, show: false })}
        type="button"
        className="ms-auto flex items-center justify-center text-gray-400 hover:text-gray-900 bg-transparent rounded-lg h-8 w-8 focus:outline-none"
        aria-label="Close"
      >
        <span className="sr-only">Close</span>
        <svg
          className="w-4 h-4"
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
        >
          <path
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="2"
            d="M6 18 17.94 6M18 18 6.06 6"
          />
        </svg>
      </button>
    </div>
  </div>
)}

      {/* Site Selector Modal */}
      {showBackupSelector && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
            <h3 className="text-lg font-semibold mb-4" style={{ fontFamily: "Chillax", fontWeight: 600 }}>
              Select Site for {pendingOperation === 'restore' ? 'Restore' : 'Backup'}
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {sites.map((site) => (
                <button
                  key={site._id}
                  onClick={() => {
                    handleSelectSiteForBackup(site);
                  }}
                  className="w-full text-left p-3 border rounded-lg hover:bg-gray-50 transition"
                >
                  <div className="font-medium">{site.siteName}</div>
                  <div className="text-sm text-gray-500">{site.site}</div>
                  <div className="text-xs text-gray-400">{site.projectPath}</div>
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowBackupSelector(false)}
              className="mt-4 w-full py-2 border border-gray-300 rounded-lg hover:bg-gray-50 transition"
              style={{ fontFamily: "Chillax", fontWeight: 500 }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
      </div>
    </Layout>
  );
};

export default AutoHeal;