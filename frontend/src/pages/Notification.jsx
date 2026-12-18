import React, { useState, useEffect } from "react";
import Layout from "../components/Layout";

// ✅ Use backend URL from .env
const BACKEND_URL = import.meta.env.VITE_BACKEND_BASE;

const WhatsAppIcon = ({ className = "w-7 h-7 text-green-500" }) => (
  <svg
    className={className}
    viewBox="0 0 32 32"
    fill="currentColor"
    xmlns="http://www.w3.org/2000/svg"
  >
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      d="M16 30C23.732 30 30 23.732 30 16C30 8.26801 23.732 2 16 2C8.26801 2 2 8.26801 2 16C2 18.5109 2.661 20.8674 3.81847 22.905L2 30L9.31486 28.3038C11.3014 29.3854 13.5789 30 16 30ZM16 27.8462C22.5425 27.8462 27.8462 22.5425 27.8462 16C27.8462 9.45755 22.5425 4.15385 16 4.15385C9.45755 4.15385 4.15385 9.45755 4.15385 16C4.15385 18.5261 4.9445 20.8675 6.29184 22.7902L5.23077 26.7692L9.27993 25.7569C11.1894 27.0746 13.5046 27.8462 16 27.8462Z"
    />

    <path d="M12.5 9.5C12.17 8.83 11.65 8.89 11.14 8.89C10.21 8.89 8.78 9.99 8.78 12.05C8.78 13.73 9.52 15.57 12.02 18.33C14.43 20.99 17.6 22.37 20.24 22.32C22.87 22.28 23.41 20.01 23.41 19.25C23.41 18.91 23.2 18.74 23.06 18.69C22.16 18.26 20.5 17.46 20.13 17.31C19.75 17.16 19.55 17.36 19.43 17.47C19.09 17.8 18.41 18.76 18.18 18.97C17.95 19.19 17.61 19.08 17.46 19C16.93 18.78 15.5 18.15 14.35 17.04C12.94 15.67 12.86 15.2 12.59 14.78C12.38 14.44 12.53 14.23 12.61 14.14C12.92 13.79 13.34 13.25 13.53 12.98C13.72 12.71 13.57 12.3 13.48 12.05C13.09 10.95 12.76 10.03 12.5 9.5Z" />
  </svg>
);

const TelegramIcon = ({ className = "w-7 h-7" }) => (
  <svg
    className={className}
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* Gradient Circle */}
    <circle cx="16" cy="16" r="14" fill="url(#telegramGradient)" />

    {/* Plane */}
    <path
      d="M22.9866 10.2088C23.1112 9.40332 22.3454 8.76755 21.6292 9.082L7.36482 15.3448C6.85123 15.5703 6.8888 16.3483 7.42147 16.5179L10.3631 17.4547C10.9246 17.6335 11.5325 17.541 12.0228 17.2023L18.655 12.6203C18.855 12.4821 19.073 12.7665 18.9021 12.9426L14.1281 17.8646C13.665 18.3421 13.7569 19.1512 14.314 19.5005L19.659 22.8523C20.2585 23.2282 21.0297 22.8506 21.1418 22.1261L22.9866 10.2088Z"
      fill="white"
    />

    {/* Gradient Definition */}
    <defs>
      <linearGradient
        id="telegramGradient"
        x1="16"
        y1="2"
        x2="16"
        y2="30"
        gradientUnits="userSpaceOnUse"
      >
        <stop stopColor="#37BBFE" />
        <stop offset="1" stopColor="#007DBB" />
      </linearGradient>
    </defs>
  </svg>
);

const severityColors = {
  Critical: "bg-red-500/10 text-red-700 ring-1 ring-red-500",
  Info: "bg-blue-500/10 text-blue-700 ring-1 ring-blue-500",
  High: "bg-yellow-500/10 text-yellow-700 ring-1 ring-yellow-500",
};

const dotColors = {
  Critical: "bg-rose-600",
  Info: "bg-teal-600",
  High: "bg-amber-600",
};

const Notification = () => {
  // States
  const [emailEnabled, setEmailEnabled] = useState(true);
  const [whatsAppEnabled, setWhatsAppEnabled] = useState(false);
  const [phoneNumber, setPhoneNumber] = useState("");
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramChatId, setTelegramChatId] = useState("");
  const [alertSeverity, setAlertSeverity] = useState(
    "Medium - Important events only",
  );
  const [backupNotification, setBackupNotification] = useState(
    "Daily backup reports",
  );

  // Mock recent alerts
  const recentAlerts = [
    {
      id: 1,
      title: "Critical Threat Blocked",
      severity: "Critical",
      description: "SQL injection attempt was blocked",
      timeAgo: "5 minutes ago",
      sentVia: "Email, WhatsApp",
    },
    {
      id: 2,
      title: "Backup Completed",
      severity: "Info",
      description: "Daily backup completed successfully",
      timeAgo: "2 hours ago",
      sentVia: "Email",
    },
    {
      id: 3,
      title: "High Risk Activity",
      severity: "High",
      description: "Multiple failed login attempts",
      timeAgo: "1 day ago",
      sentVia: "Email, Telegram",
    },
  ];

  useEffect(() => {
    const loadSettings = async () => {
      // Guard if backend URL not configured
      if (!BACKEND_URL) {
        console.warn(
          "VITE_BACKEND_BASE is not set. Skipping loading notification settings.",
        );
        return;
      }

      const token = localStorage.getItem("token");
      if (!token) {
        console.warn("No token found. Skipping loading notification settings.");
        return;
      }

      try {
        const res = await fetch(
          `${String(BACKEND_URL).replace(
            /\/+$/,
            "",
          )}/api/notifications/settings`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          },
        );
        if (res.ok) {
          const data = await res.json();
          setEmailEnabled(data.emailEnabled);
          setWhatsAppEnabled(data.whatsAppEnabled);
          setPhoneNumber(data.phoneNumber);
          setTelegramEnabled(data.telegramEnabled);
          setTelegramChatId(data.telegramChatId);
          setAlertSeverity(data.alertSeverity);
          setBackupNotification(data.backupNotification);
        } else {
          let txt = "<no body>";
          try {
            txt = await res.text();
          } catch (e) {
            /* ignore */
          }
          console.warn("Failed to load settings:", res.status, txt);
        }
      } catch (error) {
        console.error("Failed to load settings:", error);
      }
    };
    loadSettings();
  }, []);

  // Auto-save function
  const saveSettings = async (override = {}) => {
    if (!BACKEND_URL) {
      console.warn("Backend URL not configured.");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      console.warn("No token found.");
      return;
    }

    try {
      const settings = {
        emailEnabled,
        whatsAppEnabled,
        phoneNumber,
        telegramEnabled,
        telegramChatId,
        alertSeverity,
        backupNotification,
        ...override
      };

      const res = await fetch(
        `${String(BACKEND_URL).replace(/\/+$/, "")}/api/notifications/settings`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(settings),
        },
      );
      if (!res.ok) {
        console.warn("Save failed:", res.status);
      }
    } catch (error) {
      console.error("Save error:", error);
    }
  };

  // Handlers
  const toggleEmail = () => {
    const newValue = !emailEnabled;
    setEmailEnabled(newValue);
    setTimeout(() => {
      saveSettings({
        emailEnabled: newValue
      });
    }, 300);
  };
  const toggleWhatsApp = () => {
    const newValue = !whatsAppEnabled;
    setWhatsAppEnabled(newValue);
    setTimeout(() => {
      saveSettings({
        whatsAppEnabled: newValue
      });
    }, 300);
  };
  const toggleTelegram = () => {
    const newValue = !telegramEnabled;
    setTelegramEnabled(newValue);
    setTimeout(() => {
      saveSettings({
        telegramEnabled: newValue
      });
    }, 300);
  };
  const handlePhoneNumberChange = (e) => setPhoneNumber(e.target.value);
  const handlePhoneNumberBlur = () => saveSettings();
  const handleTelegramChatIdChange = (e) => {
    const value = e.target.value;
    setTelegramChatId(value);
    saveSettings({
      telegramChatId: value
    });
  };
  const handleTelegramChatIdBlur = () => {
    saveSettings({
      telegramChatId
    });
  };
  const handleAlertSeverityChange = (e) => {
    setAlertSeverity(e.target.value);
    setTimeout(saveSettings, 500);
  };
  const handleBackupNotificationChange = (e) => {
    setBackupNotification(e.target.value);
    setTimeout(saveSettings, 500);
  };

  // ✅ Test Telegram Notification
  const sendTestTelegramMessage = async () => {
    if (!BACKEND_URL) {
      alert(
        "⚠️ Backend URL not configured. Set VITE_BACKEND_BASE in your .env.",
      );
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      alert("⚠️ No token found. Please log in.");
      return;
    }

    if (!telegramChatId) {
      alert("⚠️ Please enter your Telegram Chat ID first.");
      return;
    }

    const id = telegramChatId.trim();
    // allow numeric IDs (including -100...), or @username
    const isValidChatId = /^-?\d+$/.test(id) || /^@/.test(id);
    if (!isValidChatId) {
      alert(
        "⚠️ Invalid Chat ID. Use numeric id (e.g. 123456789 or -100...) or @username.",
      );
      return;
    }

    try {
      const endpoint = `${String(BACKEND_URL).replace(
        /\/+$/,
        "",
      )}/api/notifications/telegram`;
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        // include both common field names to match backend expectations
        body: JSON.stringify({
          message: `🚨 Test Alert`,
          chat_id: id,
          chatId: id,
        }),
      });

      if (!res.ok) {
        let body = "<no body>";
        try {
          body = await res.text();
        } catch (e) {
          /* ignore */
        }
        console.error("Backend responded with non-OK status", res.status, body);
        alert(
          `❌ Failed to send Telegram message. Backend ${res.status}: ${body}`,
        );
        return;
      }

      const data = await res.json().catch(() => null);
      if (data && data.success) {
        alert("✅ Test Telegram message sent successfully!");
      } else {
        console.error("❌ Backend error:", data);
        const errMsg =
          (data && (data.error || data.message)) ||
          "Unknown error from backend";
        alert(`❌ Failed to send Telegram message: ${errMsg}`);
      }
    } catch (err) {
      console.error("❌ Frontend error:", err);
      alert(
        "❌ Network error. Is backend running and reachable at the configured VITE_BACKEND_BASE?",
      );
    }
  };
  const sendTestEmailAlert = async () => {
    const rawToken = localStorage.getItem("token");
    if (!rawToken) {
      alert("No authentication token found. Please log in.");
      return;
    }
    let token = rawToken.trim();
    if (
      (token.startsWith('"') && token.endsWith('"')) ||
      (token.startsWith("'") && token.endsWith("'"))
    ) {
      token = token.slice(1, -1);
    }
    try {
      const response = await fetch("/api/notifications/send-test-email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipientEmail: "test@example.com", // This should be replaced with actual user email
        }),
      });
      const data = await response.json();
      if (data.success) {
        alert("Test email alert sent successfully!");
      } else {
        alert("Failed to send test email: " + data.error);
      }
    } catch (error) {
      alert("Error sending test email: " + error.message);
    }
  };

  const sendTestWhatsAppAlert = async () => {
    const rawToken = localStorage.getItem("token");
    if (!rawToken) {
      alert("No authentication token found. Please log in.");
      return;
    }
    let token = rawToken.trim();
    if (
      (token.startsWith('"') && token.endsWith('"')) ||
      (token.startsWith("'") && token.endsWith("'"))
    ) {
      token = token.slice(1, -1);
    }
    try {
      const response = await fetch("/api/notifications/send-whatsapp-alert", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: phoneNumber,
          contentVariables:
            '{"1":"Test Attack Alert","2":"Immediate Action Required"}',
        }),
      });
      const data = await response.json();
      if (data.success) {
        alert("Test WhatsApp alert sent successfully!");
      } else {
        alert("Failed to send alert: " + data.error);
      }
    } catch (error) {
      alert("Error sending alert: " + error.message);
    }
  };
  return (
    <Layout title="Notification">
      <div>
        <h1
          className="text-2xl sm:text-3xl lg:text-4xl text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}
        >
          Notification Setup
        </h1>
        <p
          className="text-sm text-[#053096d8] mt-1"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}
        >
          Manage how you receive security alerts.
        </p>
        <hr className="border-dotted border-blue-900 my-2" /> 
        
        {/* Email Alerts Card */}
        <div className="border border-gray-200 rounded-md p-6 shadow-lg bg-blue-50 mt-8">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                </svg>
              </div>
              <h3
                className="text-2xl text-blue-600"
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
              >
                Email Alerts
              </h3>
              <span
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
                className={`ml-2 text-xs px-3 py-1 rounded-full ${
                  emailEnabled
                    ? "bg-blue-600 text-white ring-1 ring-white"
                    : "bg-rose-600 text-white ring-1 ring-white"
                }`}
              >
                {emailEnabled ? "ACTIVE" : "INACTIVE"}
              </span>
            </div>

            {/* Toggle Button */}
            <button
              onClick={toggleEmail}
              className={`relative inline-flex items-center h-7 rounded-full w-14 transition-colors duration-300 shadow-inner ${
                emailEnabled ? "bg-blue-600" : "bg-rose-600"
              }`}
              aria-pressed={emailEnabled}
              aria-label="Enable Email Notifications"
            >
              <span
                className={`inline-block w-6 h-6 transform bg-white rounded-full transition-transform duration-300 shadow-md ${
                  emailEnabled ? "translate-x-7" : "translate-x-1"
                }`}
              />
            </button>
          </div>

          {/* Features List */}
          <div
            className="pl-2 text-gray-700 text-sm space-y-2 
           border-l-2 border-blue-600"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
          >
            <p className="flex items-center">
              <span className="text-blue-600 mr-2 font-bold">?</span>
              Automatic threat alerts
            </p>
            <p className="flex items-center">
              <span className="text-blue-600 mr-2 font-bold">?</span>
              Detailed security reports
            </p>
            <p className="flex items-center">
              <span className="text-blue-600 mr-2 font-bold">?</span>
              Professional email templates
            </p>
            <p className="flex items-center">
              <span className="text-blue-600 mr-2 font-bold">?</span>
              Severity-based filtering
            </p>
          </div>

          {/* Test Email Button */}
          {emailEnabled && (
            <button
              onClick={sendTestEmailAlert}
              className="w-full mt-6 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition cursor-pointer"
               style={{ fontFamily: "Chillax", fontWeight: 500 }}
            >
              Send Test Email Alert
            </button>
          )}
        </div>

        {/* WhatsApp Alerts Card */}
        <div className="border border-gray-200 rounded-md p-6 shadow-lg bg-gray-50 mt-8 opacity-75">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-3">
              <WhatsAppIcon className="w-8 h-8 text-gray-400" />
              <h3
                className="text-2xl text-gray-400"
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
              >
                WhatsApp Alerts
              </h3>
              <span
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
                className="ml-2 text-xs px-3 py-1 rounded-full bg-gray-300 text-gray-600 ring-1 ring-white"
              >
                COMING SOON
              </span>
            </div>

            {/* Disabled Toggle Button */}
            <button
              disabled
              className="relative inline-flex items-center h-7 rounded-full w-14 transition-colors duration-300 shadow-inner bg-gray-300 cursor-not-allowed"
              aria-label="WhatsApp Notifications Coming Soon"
            >
              <span
                className="inline-block w-6 h-6 transform bg-white rounded-full transition-transform duration-300 shadow-md translate-x-1"
              />
            </button>
          </div>

          {/* Phone Number Input */}
          <label
            className="block text-sm md:text-lg  text-[#053196] mb-2"
            style={{ fontFamily: "Chillax", fontWeight: 600 }}
          >
            Phone Number
          </label>
          <input
            style={{ fontFamily: "Chillax", fontWeight: 600 }}
            type="tel"
            placeholder="+91 XXXXX XXXXX"
            value={phoneNumber}
            onChange={handlePhoneNumberChange}
            className={`w-full p-3 mb-6 rounded-lg border transition 
    ${!whatsAppEnabled ? "bg-gray-100 cursor-not-allowed" : "bg-white"} 
    focus:border-green-600`}
            disabled={!whatsAppEnabled}
          />

          {/* Features List */}
          <div
            className="pl-2 text-gray-700 text-sm space-y-2 
           border-l-2 border-green-600"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
          >
            <p className="flex items-center">
              <span className="text-green-600 mr-2 font-bold">✓</span>
              Critical threats only
            </p>
            <p className="flex items-center">
              <span className="text-green-600 mr-2 font-bold">✓</span>
              Instant mobile notifications
            </p>
            <p className="flex items-center">
              <span className="text-green-600 mr-2 font-bold">✓</span>
              Emergency alerts
            </p>
          </div>
          {/* Test Alert Button */}
          {whatsAppEnabled && phoneNumber && (
            <button
              onClick={sendTestWhatsAppAlert}
              className="w-full mt-6 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition cursor-pointer"
               style={{ fontFamily: "Chillax", fontWeight: 500 }}
            >
              Send Test WhatsApp Alert
            </button>
          )}
        </div>
        {/* Telegram Alerts Card */}
        <div className="border border-gray-200 rounded-xl p-6 shadow-md bg-blue-50 mt-9 opacity-75">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-3">
              <TelegramIcon className="w-8 h-8 text-blue-400" />
              <h3
                className="text-2xl text-blue-400"
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
              >
                Telegram Alerts
              </h3>
              <span
                style={{ fontFamily: "Chillax", fontWeight: 600 }}
                className="ml-2 text-xs px-3 py-1 rounded-full bg-orange-400 text-white"
              >
                COMING SOON
              </span>
            </div>

            {/* Disabled Toggle */}
            <button
              disabled
              className="relative inline-flex items-center h-7 rounded-full w-14 bg-gray-300 cursor-not-allowed"
              aria-label="Telegram Notifications Coming Soon"
            >
              <span
                className="inline-block w-6 h-6 transform bg-white rounded-full shadow-md translate-x-1"
              />
            </button>
          </div>

          {/* Coming Soon Message */}
          <div className="text-center py-6">
            <div className="inline-flex items-center justify-center w-16 h-16 bg-orange-100 rounded-full mb-4">
              <svg className="w-8 h-8 text-orange-400" fill="currentColor" viewBox="0 0 24 24">
                <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-.34-.02-.67-.1-.97-.24-.67-.28-1.36-.73-2.03-1.33-.67-.6-1.41-1.33-1.41-.91 0-1.65.74-1.65 1.65 0 .91.74 1.65 1.65.91 0 1.65-.74 1.65-1.65zm3.5-6.91c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5zm-7 0c-.83 0-1.5.67-1.5 1.5s.67 1.5 1.5 1.5 1.5-.67 1.5-1.5-.67-1.5-1.5-1.5z"/>
              </svg>
            </div>
            <h4 
              className="text-lg font-semibold text-gray-700 mb-2"
              style={{ fontFamily: "Chillax", fontWeight: 600 }}
            >
              Coming Soon!
            </h4>
            <p 
              className="text-sm text-gray-600 max-w-xs mx-auto"
              style={{ fontFamily: "Chillax", fontWeight: 400 }}
            >
              Telegram notifications are currently under development. We're working hard to bring this feature to you soon!
            </p>
          </div>

                  </div>
        {/* Recent Alerts */}
        <div className="pt-2 mt-8">
          <h3
            className="text-2xl font-bold text-gray-800"
            style={{ fontFamily: "Chillax", fontWeight: 600 }}
          >
            Recent Alert History
          </h3>
          <ul className="space-y-4 mt-8">
            {recentAlerts.map((alert) => (
              <li
                key={alert.id}
                className="border border-gray-200 rounded-xl p-4 flex justify-between items-center bg-gray-50 hover:shadow-lg transition"
              >
                <div>
                  <div className="flex items-center space-x-3 mb-1">
                    <h4
                      className="text-lg font-semibold text-gray-900"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      {alert.title}
                    </h4>
                    <span
                      className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                        severityColors[alert.severity]
                      }`}
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      {alert.severity}
                    </span>
                  </div>
                  <p
                    className="text-sm text-gray-700 mb-1"
                    style={{ fontFamily: "Chillax", fontWeight: 500 }}
                  >
                    {alert.description}
                  </p>
                  <p
                    className="text-xs text-gray-500"
                    style={{ fontFamily: "Chillax", fontWeight: 500 }}
                  >
                    {alert.timeAgo} | Sent via{" "}
                    <span className="font-semibold">{alert.sentVia}</span>
                  </p>
                </div>
                <div
                  className={`w-3 h-3 rounded-full flex-shrink-0 ${
                    dotColors[alert.severity]
                  }`}
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Layout>
  );
};

export default Notification;
