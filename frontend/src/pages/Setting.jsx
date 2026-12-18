import React, { useState, useEffect } from "react";
import { toast } from "sonner";
import WebsiteForm from "../components/WebsiteForm";
import apiService from "../services/apiService.js";
import siteService from "../services/siteService.js";
import socketService from "../services/socketService.js";
import Layout from "../components/Layout.jsx";
import { useUser } from "../lib/UserContext";

// NOTE: These URLs rely on environment variables (import.meta.env.*)
const REGISTER_URL = `${import.meta.env.VITE_BACKEND_BASE || "http://localhost:5000"}/api/sites`;
const FETCH_SITES_URL = `${import.meta.env.VITE_BACKEND_BASE || "http://localhost:5000"}/api/sites`;
const USER_PROFILE_URL = `${import.meta.env.VITE_BACKEND_BASE || "http://localhost:5000"}/api/auth/user`;

// --- Icon Components ---
const GlobeXIcon = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M16 3l5 5" />
    <path d="M2 12h20A10 10 0 1 1 12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 4-10" />
    <path d="M21 3l-5 5" />
  </svg>
);



const PlusIcon = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M12 5v14" />
    <path d="M5 12h14" />
  </svg>
);

const CopyIcon = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* Back sheet */}
    <rect x="9" y="9" width="11" height="11" rx="2" />
    
    {/* Front sheet */}
    <rect x="4" y="4" width="11" height="11" rx="2" />
  </svg>
);

const RefreshIcon = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M4 4v5h5" />
    <path d="M20 20v-5h-5" />
    <path d="M5 9a7 7 0 0111-2l3 2" />
    <path d="M19 15a7 7 0 01-11 2l-3-2" />
  </svg>
);

const MonitorIcon = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* Screen */}
    <rect x="3" y="4" width="18" height="12" rx="2" />
    
    {/* Stand */}
    <path d="M8 20h8" />
    <path d="M12 16v4" />
  </svg>
);

const TrashIcon = ({ className }) => (
  <svg
    className={className}
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 24 24"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* Lid */}
    <path d="M3 6h18" />
    <path d="M8 6V4h8v2" />

    {/* Bin */}
    <rect x="6" y="6" width="12" height="14" rx="2" />

    {/* Lines */}
    <path d="M10 11v6" />
    <path d="M14 11v6" />
  </svg>
);

const Setting = () => {
  const { user } = useUser();

  const [showForm, setShowForm] = useState(false);

  const [formData, setFormData] = useState({
    siteName: "",
    url: "",
    monitorEmail: "",
    projectPath: "C:/Users/username/project",
  });

  const [loading, setLoading] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [protectedWebsites, setProtectedWebsites] = useState([]);
  const [userProfile, setUserProfile] = useState(null);

  useEffect(() => {
    fetchSites();
    fetchUserProfile();

    const token = localStorage.getItem("token");
    if (token) {
      const socket = socketService.connect(token);

      // Join user room for targeted events
      socket.emit("join", userProfile?._id || "anonymous");

      // Listen for backup events
      socket.on("backup_started", (data) => {
        toast.loading("Initial backup started...", { id: `backup-${data.siteId}` });
      });

      socket.on("backup_completed", (data) => {
        toast.success("Initial backup completed successfully", { id: `backup-${data.siteId}` });
      });

      // Listen for recovery events
      socket.on("threat_detected", (data) => {
        toast.error(`Threat detected: ${data.threatType}`, {
          description: `Severity: ${data.severity}`,
          id: `threat-${data.siteId}`
        });
      });

      socket.on("recovery_started", (data) => {
        toast.loading("Automated recovery started...", {
          description: `Recovering ${data.siteName || data.siteId}`,
          id: `recovery-${data.siteId}`
        });
      });

      socket.on("recovery_completed", (data) => {
        toast.success("Website restored successfully", {
          description: `Recovery completed for ${data.siteId || 'website'}`,
          id: `recovery-${data.siteId}`
        });
      });

      socket.on("recovery_failed", (data) => {
        toast.error("Automated recovery failed", {
          description: data.error || "Recovery process encountered an error",
          id: `recovery-${data.siteId}`
        });
      });

      return () => {
        socketService.disconnect();
      };
    }
  }, []); // Empty dependency array - runs once on mount

  const fetchUserProfile = async () => {
    try {
      const response = await apiService.getUserProfile();
      setUserProfile(response);
    } catch (err) {
      console.error("Error fetching user profile:", err.message);
      setUserProfile(null);
    }
  };


  const fetchSites = async () => {
  setInitialLoading(true);
  setError("");
  try {
    const response = await siteService.getSites();
    console.log("Fetched sites:", response);
    setProtectedWebsites(response || []); // siteService already returns the data array
  } catch (err) {
    console.error("Error fetching sites:", err.message);
    setError(
      "Could not load sites. Please check your network or backend connection."
    );
  } finally {
    setInitialLoading(false);
  }
};


  const toggleForm = () => {
    setShowForm(!showForm);
    setError(""); // Clear messages when toggling
    setSuccess("");
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const validateForm = () => {
    const { siteName, url, monitorEmail, projectPath } = formData;
    const errors = {};

    if (!siteName.trim()) errors.siteName = "Site name is required";
    if (!url.trim()) errors.url = "Website URL is required";
    if (!monitorEmail.trim())
      errors.monitorEmail = "Monitoring email is required";
    if (!projectPath.trim()) errors.projectPath = "Project path is required";

    return {
      isValid: Object.keys(errors).length === 0,
      errors,
    };
  };

  const registerSite = async () => {
    const validation = validateForm();
    if (!validation.isValid) {
      setError(Object.values(validation.errors).join(", "));
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");

    try {
      setLoading(true);

      const response = await siteService.createSite({
        siteName: formData.siteName,
        url: formData.url,
        monitorEmail: formData.monitorEmail,
        projectPath: formData.projectPath,
        userId: userProfile?._id || "system",
      });

      console.log("Site registration response:", response);
      
      setSuccess("Site registered successfully!");
      toast.success("Website added successfully");
      
      // Always refresh the list to ensure we have the latest data
      fetchSites();
      console.log("Site registered, refreshing list...");
      
      // Fallback: reload page after 2 seconds if data doesn't appear
      setTimeout(() => {
        if (protectedWebsites.length === 0) {
          console.log("No sites found, reloading page...");
          window.location.reload();
        }
      }, 2000);
      // Reset form
      setFormData({
        siteName: "",
        url: "",
        monitorEmail: "",
        projectPath: "C:/Users/username/project",
      });
      setShowForm(false);
    } catch (error) {
      console.error("Registration error:", error);
      
      // Handle specific duplicate site error
      if (error.response?.data?.error?.includes("already registered")) {
        setError(error.response.data.error);
        toast.error(error.response.data.error);
      } else if (error.response?.data?.error) {
        setError(error.response.data.error);
        toast.error(error.response.data.error);
      } else {
        setError("Registration failed. Please try again.");
        toast.error("Registration failed. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success("API key copied to clipboard");
  };

  const regenerateApiKey = async (siteId) => {
    try {
      const response = await siteService.regenerateApiKey(siteId);

      if (response?.success || response?.data?.success) {
        toast.success("API key regenerated successfully");
        fetchSites();
      } else {
        toast.error(response?.error || response?.data?.error || "Failed to regenerate API key");
      }
    } catch (err) {
      toast.error("Failed to regenerate API key");
    }
  };

  const testMonitorIntegration = async (apiKey) => {
    const testToastId = toast.loading("Testing website connection...");
    
    try {
      const response = await siteService.testMonitorIntegration(apiKey);

      if (response?.success || response?.data?.success) {
        toast.success("Website connection successful", { id: testToastId });
      } else {
        toast.error("Website connection failed", { id: testToastId });
      }
    } catch (err) {
      toast.error("Website connection failed", { id: testToastId });
    }
  };

  const updateRecoverySettings = async (siteId, settings) => {
    try {
      const response = await siteService.updateRecoverySettings(siteId, settings);

      if (response?.success || response?.data?.success) {
        toast.success("Recovery settings updated");
        fetchSites();
      } else {
        toast.error(response?.error || response?.data?.error || "Failed to update recovery settings");
      }
    } catch (err) {
      toast.error(err.message);
    }
  };



  const handleDelete = async (siteId) => {
    if (
      !window.confirm(
        "Are you sure you want to delete this website? This action cannot be undone.",
      )
    ) {
      return;
    }

    try {
      const response = await siteService.deleteSite(siteId);

      if (response.success || response.status === 200) {
        toast.success("Site deleted successfully");
        setProtectedWebsites((prev) =>
          prev.filter((site) => site._id !== siteId),
        );
      } else {
        toast.error("Failed to delete site");
      }
    } catch (error) {
      console.error("Delete error:", error);
      toast.error("Failed to delete site");
    }
  };

  return (
  
  <Layout title="Settings">
    <div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between mb-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}>
            Settings
          </h1>
          <p className="text-sm text-[#053096d8] mt-1"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}>
            {userProfile
              ? `${userProfile.name} • ${userProfile.email}`
              : "Loading profile..."}
          </p>
        </div>
        

        <button
          onClick={toggleForm}
          className="mt-4 sm:mt-0 flex items-center gap-2 px-4 py-2 bg-[#053196] text-white rounded-lg shadow-sm hover:bg-blue-700 transition cursor-pointer"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}
        >
          <PlusIcon className="w-4 h-4" />
          Add Website
        </button>
      </div>
      <hr className="border-dotted border-blue-900 m" />

      {/* Main Card */}
      <div className="bg-[#053196] rounded-2xl shadow-sm border border-gray-100 mt-8">
        <div className="p-6">
          {initialLoading ? (
            <div className="text-center py-16">
              <div className="animate-spin h-8 w-8 border-2 border-blue-600 border-t-transparent rounded-full mx-auto"></div>
              <p className="mt-4 text-white text-sm"
              style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                Loading your websites...
              </p>
            </div>
          ) : error ? (
            <div className="text-center py-16">
              <GlobeXIcon className="w-10 h-10 text-red-400 mx-auto mb-4" />
              <h3 className="text-lg font-medium text-white"
              style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                Something went wrong
              </h3>
              <p className="text-gray-500 mt-2"
              style={{ fontFamily: "Chillax", fontWeight: 500 }}>{error}</p>
              <button
                onClick={fetchSites}
                className="mt-6 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Retry
              </button>
            </div>
          ) : protectedWebsites.length === 0 ? (
            <div className="text-center py-20">
              <div className="bg-blue-50 w-16 h-16 flex items-center justify-center rounded-full mx-auto mb-4">
                <GlobeXIcon className="w-8 h-8 text-blue-600" />
              </div>

              <h3 className="text-xl  text-white"
              style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                No websites yet
              </h3>
              <p className="text-sm text-gray-300 mt-2"
              style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                Start by adding your first website to monitor and protect.
              </p>

              <button
                onClick={toggleForm}
                className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 text-[#053196] bg-white rounded-lg hover:bg-blue-800 hover:text-white  border border-white transition cursor-pointer"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}
              >
                <PlusIcon className="w-4 h-4" />
                Add Website
              </button>
            </div>
          ) : (
            <>
              <h3 className="text-2xl text-white mb-6"
              style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                Your Websites
              </h3>

              <div className="overflow-x-auto rounded-xl border border-gray-100">
                <table className="min-w-full text-sm">
                  <thead className="bg-[#f5f5f5] text-[#021a54]"
                  >
                    <tr>
                      <th className="px-6 py-3 text-left text-lg whitespace-nowrap"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        Site
                      </th>
                      <th className="px-6 py-3 text-left text-lg whitespace-nowrap"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        URL
                      </th>
                      <th className="px-6 py-3 text-left text-lg whitespace-nowrap"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        API Key
                      </th>
                      <th className="px-6 py-3 text-left text-lg whitespace-nowrap"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        Status
                      </th>
                      <th className="px-6 py-3 text-left text-lg whitespace-nowrap hidden md:table-cell"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        Risk
                      </th>
                      <th className="px-6 py-3 text-left text-lg whitespace-nowrap min-w-[200px]"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        Actions
                      </th>
                    </tr>
                  </thead>

                  <tbody className="divide-y bg-indigo-100"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                    {protectedWebsites.map((site) => (
                      <tr
                        key={site._id}
                        className="hover:bg-white transition"
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-col">
                            <span className="font-medium text-gray-900">
                              {site.siteName}
                            </span>
                            <span className="text-xs text-gray-500 sm:hidden">
                              {site.site}
                            </span>
                          </div>
                        </td>

                        <td className="px-6 py-4 text-gray-500 whitespace-nowrap">
                          {site.site}
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="text-xs font-mono bg-gray-100 px-2 py-1 rounded">
                            {site.apiKey ? `${site.apiKey.substring(0, 12)}...` : 'No key'}
                          </span>
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          <span
                            className={`px-2.5 py-1 text-xs rounded-full ${
                              site.status === "active"
                                ? "bg-green-200 text-green-600"
                                : "bg-amber-200 text-amber-600"
                            }`}
                          >
                            {site.status || "Unknown"}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-gray-500 whitespace-nowrap hidden md:table-cell"
                        style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                          {site.riskScore || "—"}
                        </td>

                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex flex-wrap gap-2 text-sm min-w-[200px]">
                            <button
                              onClick={() => copyToClipboard(site.apiKey)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100 transition-colors"
                            >
                              <CopyIcon className="w-3 h-3" />
                              Copy
                            </button>

                            <button
                              onClick={() => regenerateApiKey(site._id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-purple-600 bg-purple-50 rounded-md hover:bg-purple-100 transition-colors"
                            >
                              <RefreshIcon className="w-3 h-3" />
                              Regenerate
                            </button>

                            <button
                              onClick={() => testMonitorIntegration(site.apiKey)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-green-600 bg-green-50 rounded-md hover:bg-green-100 transition-colors"
                            >
                              <MonitorIcon className="w-3 h-3" />
                              Test
                            </button>

                            <button
                              onClick={() => handleDelete(site._id)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 rounded-md hover:bg-red-100 transition-colors"
                            >
                              <TrashIcon className="w-3 h-3" />
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal */}
      {showForm && (
        <WebsiteForm
          formData={formData}
          onChange={handleInputChange}
          onSubmit={registerSite}
          loading={loading}
          error={error}
          onCancel={toggleForm}
        />
      )}
    </div>
  </Layout>
);

};

export default Setting;