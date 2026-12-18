import React, { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { io } from "socket.io-client";

// Status icon component
const AlertStatusIcon = ({ severity }) => {
  switch (severity) {
    case "Critical":
      return <span className="inline-block w-3 h-3 bg-rose-600 rounded-full" />;
    case "High":
      return (
        <span className="inline-block w-3 h-3 bg-orange-500 rounded-full" />
      );
    case "Medium":
      return (
        <span className="inline-block w-3 h-3 bg-yellow-400 rounded-full" />
      );
    default:
      return <span className="inline-block w-3 h-3 bg-teal-500 rounded-full" />;
  }
};

const severityStyles = {
  Critical: {
    text: "text-rose-600",
    hoverBg: "hover:bg-rose-600",
    hoverText: "group-hover:text-[#F5F5F5]",
  },
  High: {
    text: "text-orange-500",
    hoverBg: "hover:bg-orange-500",
    hoverText: "group-hover:text-white",
  },
  Medium: {
    text: "text-yellow-500",
    hoverBg: "hover:bg-yellow-400",
    hoverText: "group-hover:text-black",
  },
  Low: {
    text: "text-teal-500",
    hoverBg: "hover:bg-teal-500",
    hoverText: "group-hover:text-white",
  },
};


const Alerts = () => {
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    const loadInitial = async () => {
      try {
        const res = await fetch("http://localhost:5000/api/threats");
        if (res.ok) {
          const data = await res.json();
          const mapped = (data || []).map((a) => ({
            ...a,
            _id: a._id || crypto.randomUUID(),
          }));
          setAlerts(mapped);
        } else {
          // If API not available, show sample data
          setAlerts([
            {
              _id: crypto.randomUUID(),
              severity: "Critical",
              threat_type: "Unauthorized Access Attempt",
              timestamp: Date.now() - 1000 * 60 * 2,
            },
            {
              _id: crypto.randomUUID(),
              severity: "High",
              threat_type: "Suspicious Network Activity",
              timestamp: Date.now() - 1000 * 60 * 5,
            },
            {
              _id: crypto.randomUUID(),
              severity: "Medium",
              threat_type: "Abnormal CPU Usage",
              timestamp: Date.now() - 1000 * 60 * 10,
            },
            {
              _id: crypto.randomUUID(),
              severity: "Low",
              threat_type: "Routine Scan Completed",
              timestamp: Date.now() - 1000 * 60 * 15,
            },
          ]);
        }
      } catch {
        // Fallback sample data if fetch fails
        setAlerts([
          {
            _id: crypto.randomUUID(),
            severity: "Critical",
            threat_type: "Unauthorized Access Attempt",
            timestamp: Date.now() - 1000 * 60 * 2,
          },
          {
            _id: crypto.randomUUID(),
            severity: "High",
            threat_type: "Suspicious Network Activity",
            timestamp: Date.now() - 1000 * 60 * 5,
          },
          {
            _id: crypto.randomUUID(),
            severity: "Medium",
            threat_type: "Abnormal CPU Usage",
            timestamp: Date.now() - 1000 * 60 * 10,
          },
          {
            _id: crypto.randomUUID(),
            severity: "Low",
            threat_type: "Routine Scan Completed",
            timestamp: Date.now() - 1000 * 60 * 15,
          },
        ]);
      }
    };

    loadInitial();
  }, []);

  return (
    <Layout title="Alerts Overview">
      <div>
        <h1
          className="text-2xl sm:text-3xl lg:text-4xl text-[#053196]"
          style={{ fontFamily: "General", fontWeight: 700 }}
        >
          Alerts Overview
        </h1>
        <p
          className="text-sm text-[#053096d8] mt-1"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}
        >
          Alerts with status and quick overview
        </p>
        <hr className="border-dotted border-blue-900 my-2" />

        {/* === Alerts List Section === */}
        <div className="mt-8 bg-[#0a2e81] border border-white rounded-2xl shadow-md p-4 sm:p-6 lg:p-8">
          {alerts.length === 0 ? (
            <div
              className="text-md p-4 bg-text-[#053096d8] rounded-lg border border-[#053096d8]"
              style={{ fontFamily: "General", fontWeight: 500 }}
            >
              No alerts yet. Trigger some traffic.
            </div>
          ) : (
            <ul className="space-y-5">
              {alerts.map((alert) => {
                const styles =
                  severityStyles[alert.severity] || severityStyles.Low;

                return (
                  <li
                    key={alert._id}
                    className={`group flex items-center justify-between p-4 bg-[#F5F5F5] border border-white rounded-lg transition ${styles.hoverBg}`}
                  >
                    <div className="flex items-center gap-3">
                      <AlertStatusIcon severity={alert.severity} />

                      <div>
                        <p
                          className={`text-md ${styles.text} ${styles.hoverText}`}
                          style={{ fontFamily: "Chillax", fontWeight: 600 }}
                        >
                          {alert.threat_type || "Anomaly"}
                        </p>

                        <p
                          className={`text-xs ${styles.text} ${styles.hoverText}`}
                          style={{ fontFamily: "Chillax", fontWeight: 500 }}
                        >
                          {new Date(alert.timestamp).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short", 
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true
  })}
                        </p>
                      </div>
                    </div>

                    <button
                      className={`opacity-0 group-hover:opacity-100 text-sm transition 
                        ${styles.text} 
                        hover:${styles.text} 
                        group-hover:${styles.hoverText.replace("group-hover:", "")}
                      `}
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                      onClick={() =>
                        alert(
                          `Open details for: ${alert.threat_type || "Anomaly"}`,
                        )
                      }
                    >
                      View
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Alerts;
