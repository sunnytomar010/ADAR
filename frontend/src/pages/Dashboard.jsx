import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import { BentoGrid } from "../components/ui/bento-grid";
import { Server, Shield, Database, ShieldAlert } from "lucide-react";
import { useUser } from "../lib/UserContext";
import AttackAttemptsChart from "../components/AttackAttemptsChart";
import { io } from "socket.io-client";

const API_BASE = "http://localhost:5000";

const Dashboard = () => {
  const { user } = useUser();
  const token = localStorage.getItem("token");
  const [stats, setStats] = useState(null);
  const [threats, setThreats] = useState([]);
  const [backupInfo, setBackupInfo] = useState(null);

  useEffect(() => {
    if (!user || !token) return;

    const userId = user._id || user.id;

    const fetchStats = async () => {
      try {
        const response = await fetch(`/api/user/${userId}`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const data = await response.json();
          console.log("Fetched stats:", data);
          setStats(data);
        } else if (response.status === 401) {
          console.error("Unauthorized: Invalid or expired token.");
          localStorage.removeItem("token");
          window.location.href = "/login";
        } else {
          console.error("Failed to fetch stats:", response.status);
        }
      } catch (error) {
        console.error("Error fetching user stats:", error);
      }
    };

    const fetchThreats = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/logs/threats?page=1&limit=100`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const data = await response.json();
          console.log("Fetched threats:", data);
          setThreats(data.threats || []);
        }
      } catch (error) {
        console.error("Error fetching threats:", error);
      }
    };

    const fetchBackupInfo = async () => {
      try {
        const response = await fetch(`${API_BASE}/api/backup/latest`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });

        if (response.ok) {
          const data = await response.json();
          console.log("Fetched backup info:", data);
          setBackupInfo(data);
        } else {
          // If backup endpoint doesn't exist, set a default state
          setBackupInfo({ status: 'disabled', message: 'Backup service not available' });
        }
      } catch (error) {
        console.error("Error fetching backup info:", error);
        setBackupInfo({ status: 'error', message: 'Failed to fetch backup info' });
      }
    };

    fetchStats();
    fetchThreats();
    fetchBackupInfo();

    // Poll for updates every 5 seconds to make data dynamic
    const interval = setInterval(() => {
      fetchStats();
      fetchThreats();
      fetchBackupInfo();
    }, 5000);

    // Socket.IO for real-time threat updates
    const socket = io(API_BASE, { auth: { token } });
    const onThreat = (msg) => {
      setThreats((prev) => [msg, ...prev].slice(0, 500));
    };
    socket.on("threat", onThreat);

    return () => {
      clearInterval(interval);
      socket.off("threat", onThreat);
      socket.close();
    };
  }, [user, token]);

  // Compute dynamic stats from threats
  const threatStats = {
    totalThreats: threats.length,
    blockedThreats: threats.filter(t => t.blocked).length,
    criticalThreats: threats.filter(t => t.severity === "High" || t.severity === "Critical").length,
    recentThreats: threats.filter(t => {
      const threatTime = new Date(t.timestamp);
      const now = new Date();
      const hours24 = 24 * 60 * 60 * 1000;
      return (now - threatTime) < hours24;
    }).length,
  };

  // Compute dynamic risk score and system status from threats
  const computeRiskAndStatus = () => {
    const { totalThreats, criticalThreats, recentThreats } = threatStats;
    
    // Calculate risk score (0-100)
    // Base score from total threats + recent threats + critical threats
    let riskScore = Math.min(100, 
      (totalThreats * 2) + 
      (recentThreats * 5) + 
      (criticalThreats * 15)
    );
    riskScore = Math.round(riskScore);

    // Determine system status based on threats
    let systemStatus = "Online";
    let systemStatusLevel = "secure";
    
    if (criticalThreats > 0) {
      systemStatus = "Critical";
      systemStatusLevel = "critical";
    } else if (recentThreats > 5) {
      systemStatus = "Warning";
      systemStatusLevel = "moderate";
    } else if (recentThreats > 0 || totalThreats > 10) {
      systemStatus = "Degraded";
      systemStatusLevel = "moderate";
    }

    return { riskScore, systemStatus, systemStatusLevel };
  };

  const { riskScore, systemStatus, systemStatusLevel } = computeRiskAndStatus();

  // Compute monthly data from threats
  const computeMonthlyData = () => {
    const monthlyTotal = Array(12).fill(0);
    const monthlyBlocked = Array(12).fill(0);
    
    threats.forEach(threat => {
      const threatDate = new Date(threat.timestamp);
      const month = threatDate.getMonth();
      if (month >= 0 && month < 12) {
        monthlyTotal[month]++;
        if (threat.blocked) {
          monthlyBlocked[month]++;
        }
      }
    });
    
    return { monthlyTotal, monthlyBlocked };
  };

  const { monthlyTotal, monthlyBlocked } = computeMonthlyData();

  const quickStatsItems = stats
    ? [
        {
          title: "System Status",
          meta: systemStatus,
          description: systemStatus === "Online" ? "All systems operational" : `${threatStats.recentThreats} threats detected in 24h`,
          icon: <Server className={`w-6 h-6 ${systemStatus === "Critical" ? "text-red-200" : systemStatus === "Warning" ? "text-yellow-200" : "text-lime-200"}`} />,
          status: systemStatus,
          tags: ["System", "Status"],
          colSpan: 3,
          bgColor: systemStatus === "Critical" ? "bg-red-100" : systemStatus === "Warning" ? "bg-amber-100" : "bg-lime-100",
          darkBgColor: systemStatus === "Critical" ? "bg-red-100" : systemStatus === "Warning" ? "bg-amber-100" : "bg-lime-100", 
          iconBgColor: systemStatus === "Critical" ? "bg-red-600" : systemStatus === "Warning" ? "bg-amber-600" : "bg-lime-600",
          iconDarkBgColor: systemStatus === "Critical" ? "bg-red-600" : systemStatus === "Warning" ? "bg-amber-600" : "bg-lime-600",
          systemStatusLevel: systemStatusLevel,
          riskScore: riskScore,
        },
        {
          title: "Risk Score",
          meta: `${riskScore}%`,
          description: riskScore > 50 ? "High risk - action needed" : riskScore > 20 ? "Moderate risk" : "Low risk",
          icon: <Shield className={`w-6 h-6 ${riskScore > 50 ? "text-rose-200" : riskScore > 20 ? "text-yellow-200" : "text-emerald-200"}`} />,
          status: riskScore > 50 ? "High" : riskScore > 20 ? "Medium" : "Low",
          tags: ["Risk", "Score"],
          bgColor: riskScore > 50 ? "bg-rose-100" : riskScore > 20 ? "bg-yellow-100" : "bg-emerald-100",
          darkBgColor: riskScore > 50 ? "bg-rose-100" : riskScore > 20 ? "bg-yellow-100" : "bg-emerald-100",
          iconBgColor: riskScore > 50 ? "bg-rose-900" : riskScore > 20 ? "bg-yellow-900" : "bg-emerald-700",
          iconDarkBgColor: riskScore > 50 ? "bg-rose-700" : riskScore > 20 ? "bg-yellow-700" : "bg-green-700",
        },
        {
          title: "Last Backup",
          meta: backupInfo && backupInfo.data && (backupInfo.data.completedAt || backupInfo.data.createdAt) 
            ? new Date(backupInfo.data.completedAt || backupInfo.data.createdAt).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric', 
                year: 'numeric',
                hour: 'numeric',
                minute: '2-digit',
                hour12: true
              }).replace(',', '')
            : backupInfo === null ? "Backup not available" : "No backup yet",
          description: "Last backup performed",
          icon: <Database className="w-6 h-6 text-purple-200" />,
          status: backupInfo && backupInfo.data ? "Recent" : backupInfo === null ? "Error" : "Pending",
          tags: ["Backup", "Data"],
          bgColor: "bg-purple-100",
          darkBgColor: "bg-purple-100",
          iconBgColor: "bg-purple-700",
          iconDarkBgColor: "bg-purple-700",
        },
        {
          title: "Attack Detected",
          meta: `${threatStats.totalThreats} attacks`,
          description: `${threatStats.recentThreats} attacks in last 24h`,
          icon: <ShieldAlert className="w-6 h-6 text-red-200" />,
          status: threatStats.criticalThreats > 0 ? "Critical" : "None",
          tags: ["Security", "Attack"],
          bgColor: "bg-red-100",
          darkBgColor: "bg-red-100",
          iconBgColor: "bg-red-700",
          iconDarkBgColor: "bg-red-700",
        },
      ]
    : [];

  const labels = [
    "Jan","Feb","Mar","Apr","May","Jun","July","Aug","Sept","Oct","Nov","Dec"
  ];

  const totalData = monthlyTotal;
  const blockedData = monthlyBlocked;
  const totalAttacks = threatStats.totalThreats;
  const blockedAttacks = threatStats.blockedThreats;

  return (
   
    <Layout title="Dashboard">
      
      {/* === Dashboard Content === */}
      <h1 className="text-2xl sm:text-3xl md:text-4xl text-[#053196]" 
      style={{ fontFamily: "General", fontWeight: 700 }}>
  Welcome {user?.firstname || user?.name || user?.email?.split('@')[0] || "User"} 🫡
</h1>

      <hr className="border-dotted border-blue-900 my-2" />

      {/* Bento Stats */}
      <div className="mt-6" style={{ fontFamily: "Chillax", fontWeight: 500 }} >
        {quickStatsItems.length > 0 ? (
          <BentoGrid items={quickStatsItems} />
        ) : (
          <p className="text-blue-900" style={{ fontFamily: "Chillax", fontWeight: 700 }}>
            Loading user stats...</p>
        )}
      </div>

      {/* Chart Section */}
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto bg-[#052264] md:rounded-2xl rounded-lg shadow-md">
        <h1 className="text-lg sm:text-xl lg:text-2xl text-neutral-100 mb-4"
        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
          Monthly Attack Attempts
        </h1>

        <div className="w-full h-64 sm:h-72 lg:h-96 bg-[#F5F5F5] p-3 rounded-lg">
          <AttackAttemptsChart
            labels={labels}
            totalData={totalData}
            blockedData={blockedData}
          />
        </div>

        <footer className="mt-6 border-t border-white border-dotted pt-4"
        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
          <div className="flex flex-col sm:flex-row sm:justify-evenly sm:items-center gap-6 sm:gap-12 text-center">
            <div className="text-red-400">
              <h1 className="text-2xl sm:text-3xl font-bold">
                {totalAttacks}
              </h1>
              <span className="text-sm text-gray-300">Total attacks</span>
            </div>
            <div className="text-green-400">
              <h1 className="text-2xl sm:text-3xl font-bold">
                {blockedAttacks}
              </h1>
              <span className="text-sm text-gray-300">
                Successfully blocked
              </span>
            </div>
          </div>
        </footer>
      </div>
    </Layout>
  );
};

export default Dashboard;
