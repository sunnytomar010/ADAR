import React, { useState, useEffect } from "react";
import Layout from "../components/Layout";
import SummaryGrid from "../components/SummaryGrid";
import CustomSelect from "../components/ui/customSelect";
import { io } from "socket.io-client";
import { useUser } from "../lib/UserContext";
import { formatIST } from "../utils/timezone";

const API_BASE = "http://localhost:5000";

// Severity & Status Color Mappings
const severityColors = {
  Critical: "bg-rose-200 text-rose-600 ring-1 ring-rose-500/20",
  High: "bg-red-200 text-red-600 ring-1 ring-red-500/20",
  Medium: "bg-amber-200 text-amber-600 ring-1 ring-amber-500/20",
  Low: "bg-teal-200 text-teal-600 ring-1 ring-teal-500/20",
};

const statusColors = {
  Blocked: "bg-teal-200 text-teal-600 ring-1 ring-teal-500/20",
  Quarantined: "bg-orange-200 text-orange-600 ring-1 ring-orange-500/20",
  Pending: "bg-indigo-200 text-indigo-600 ring-1 ring-indigo-500/20",
};

// Map API threat object to table row
const mapThreatToRow = (t, idx) => ({
  id: t._id || idx,
 dateTime: formatIST(t.timestamp),
  ipAddress: t.ip || "-",
  attackType: t.threat_type || "Anomaly",
  severity: (t.severity || "Low").replace(/^./, (c) => c.toUpperCase()),
  status: t.blocked
    ? "Blocked"
    : t.action === "recover"
      ? "Quarantined"
      : "Pending",
  website: t.website || "Unknown Site",
});

// Compute summary cards
const computeSummary = (rows) => {
  const total = rows.length;
  const blocked = rows.filter((r) => r.status === "Blocked").length;
  const critical = rows.filter(
    (r) => r.severity === "High" || r.severity === "Critical",
  ).length;

  return [
    {
      label: "Total Threats",
      value: total,
      bg: "bg-gradient-to-r from-indigo-500 to-indigo-900",
      icon: "shield-check",
      iconColor: "text-indigo-200",
      bgGradient: "indigo",
    },
    {
      label: "Blocked",
      value: blocked,
      bg: "bg-gradient-to-r from-green-500 to-green-900",
      icon: "lock-closed",
      iconColor: "text-green-200",
      bgGradient: "green",
    },
    {
      label: "Critical",
      value: critical,
      bg: "bg-gradient-to-r from-red-500 to-red-900",
      icon: "exclamation-circle",
      iconColor: "text-red-200",
      bgGradient: "red",
    },
    {
      label: "24h Total",
      value: total, // Placeholder for 24h
      bg: "bg-gradient-to-r from-purple-500 to-purple-900",
      icon: "clock",
      iconColor: "text-purple-200",
      bgGradient: "purple",
    },
  ];
};

const Threatlog = () => {
  const { user } = useUser();
  const token = localStorage.getItem("token");
  const [threats, setThreats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterSeverity, setFilterSeverity] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // Fetch threats & setup Socket.IO
  useEffect(() => {
    let cancelled = false;

    const fetchThreats = async () => {
      if (!user || !token) return;
      try {
        const res = await fetch(`${API_BASE}/api/logs/threats`, {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        });
        if (res.ok) {
          const data = await res.json();
          if (!cancelled) {
            setThreats(Array.isArray(data.threats) ? data.threats : []);
            setLoading(false);
          }
        } else {
          console.error("Failed to fetch threats:", res.status);
          if (!cancelled) setLoading(false);
        }
      } catch (err) {
        console.error("Failed to fetch threats:", err);
        if (!cancelled) setLoading(false);
      }
    };

    fetchThreats();

    // Remove polling - using Socket.IO for real-time updates instead

    const socket = io(API_BASE, {
      auth: { token },
    });
    const onThreat = (msg) => {
      setThreats((prev) => [msg, ...prev].slice(0, 500));
    };
    socket.on("threat", onThreat);

    socket.on("connect_error", (error) => {
      console.error("Socket.IO connection error:", error);
    });

    socket.on("connect", () => {
      console.log("Socket.IO connected");
    });

    return () => {
      cancelled = true;
      socket.off("threat", onThreat);
      socket.close();
    };
  }, []);

  const rows = threats.map(mapThreatToRow);

  // Filtering
  const filteredData = rows.filter((item) => {
    const matchesSearch =
      item.ipAddress.includes(searchTerm) ||
      item.attackType.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesSeverity = filterSeverity
      ? item.severity === filterSeverity
      : true;
    const matchesStatus = filterStatus ? item.status === filterStatus : true;
    return matchesSearch && matchesSeverity && matchesStatus;
  });

  const totalPages = Math.max(1, Math.ceil(filteredData.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedData = filteredData.slice(
    startIndex,
    startIndex + itemsPerPage,
  );

  // Reset page when filters/search change
  useEffect(
    () => setCurrentPage(1),
    [searchTerm, filterSeverity, filterStatus],
  );

  const summaries = computeSummary(rows);

  return (
    <Layout title="Threat Logs">
      {/* Page Header */}
      <div className="max-w-7xl mx-auto ">
        <div>
          <h1
            className="text-2xl sm:text-3xl lg:text-4xl text-[#053196]"
            style={{ fontFamily: "General", fontWeight: 700 }}
          >
            Threat Logs
          </h1>
          <p
            className="text-sm text-[#053096d8] mt-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
          >
            Real-time monitoring and historical log analysis
          </p>
          <hr className="border-dotted border-blue-900 my-2" />
        </div>
        {/* Summary Cards */}
        <SummaryGrid summaries={summaries} hoverGlow="hover:shadow-lg"/>

        {/* Filters */}
        <div className="mt-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 p-4 rounded-2xl bg-[#053096d8]">
          <input
            type="text"
            placeholder="Search by IP or attack type..."
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
            className="w-full sm:flex-1 sm:max-w-md bg-[#F5F5F5] border border-[#053096d8] placeholder:text-[#053096d8] text-[#053096d8] rounded-lg p-3 focus:border-blue-800 focus:ring-0 transition-colors duration-300"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto"
          style={{ fontFamily: "Chillax", fontWeight: 500 }}>
            <CustomSelect
              placeholder="Severity: All"
              value={filterSeverity}
              onChange={setFilterSeverity}
              options={[
                { value: "", label: "All" },
                { value: "Critical", label: "Critical" },
                { value: "Medium", label: "Medium" },
                { value: "Low", label: "Low" },
              ]}
            />
            <CustomSelect
              placeholder="Status: All"
              value={filterStatus}
              onChange={setFilterStatus}
              options={[
                { value: "", label: "All" },
                { value: "Blocked", label: "Blocked" },
                { value: "Quarantined", label: "Quarantined" },
                { value: "Pending", label: "Pending" },
              ]}
            />
          </div>
        </div>

        {/* Table */}
        <div className="mt-8 p-4 sm:p-6 lg:p-8 bg-[#053096d8] border border-[#053096d8] rounded-2xl overflow-x-auto">
          {loading ? (
            <div className="flex justify-center items-center py-10 bg-[#f5f5f5] rounded-2xl">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#053096d8]"></div>
            </div>
          ) : (
            <table className="min-w-full text-justify bg-[#f5f5f5] rounded-2xl overflow-hidden">
              <thead>
                <tr className="text-md  bg-[#021A54] text-[#f5f5f5] uppercase rounded-2xl" 
                style={{ fontFamily: "Chillax", fontWeight: 300 }}>
                  {[
                    "Date / Time",
                    "IP Address",
                    "Attack Type",
                    "Severity",
                    "Status",
                    "Website",
                  ].map((h) => (
                    <th key={h} className="px-4 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {paginatedData.length > 0 ? (
                  paginatedData.map(
                    ({
                      id,
                      dateTime,
                      ipAddress,
                      attackType,
                      severity,
                      status,
                      website,
                    }) => (
                      <tr
                        key={id}
                        className="border-t border-[#053096d8] hover:bg-white/2 transition-colors"
                      >
                        <td className="px-4 py-3 text-sm text-[#053096d8] whitespace-nowrap" 
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          {dateTime}
                        </td>
                        <td className="px-4 py-3 text-sm text-[#053096d8]"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          {ipAddress}
                        </td>
                        <td className="px-4 py-3 text-sm text-[#053096d8]"
                        style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          {attackType}
                        </td>
                        <td className="px-4 py-3">
                          <span
                          style={{ fontFamily: "Chillax", fontWeight: 600 }}
                            className={`inline-flex items-center px-3 py-1 rounded-full text-xs ${severityColors[severity]}`}
                          >
                            {severity}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span
                           style={{ fontFamily: "Chillax", fontWeight: 600 }}
                            className={`inline-flex items-center px-3 py-1 rounded-full text-xs ${statusColors[status]}`}
                          >
                            {status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-sm text-[#053096d8]"
                         style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                          {website}
                        </td>
                      </tr>
                    ),
                  )
                ) : (
                  <tr>
                    <td
                      colSpan="6"
                      className="px-4 py-10 text-center text-gray-500"
                    >
                      <div className="text-md text-[#F5F5F5]"
                      style={{ fontFamily: "General", fontWeight: 500 }}>
                        No threat logs found for the current filters.
                      </div>
                      <div className="text-xs mt-1 text-[#f5f5f5c9]">
                        Try adjusting your search term or filters.
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        {!loading && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-8">
            <p className="text-sm text-gray-400">
              Showing {Math.min(startIndex + 1, filteredData.length)} to{" "}
              {Math.min(startIndex + itemsPerPage, filteredData.length)} of{" "}
              {filteredData.length} entries
            </p>
            <div className="flex items-center  gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                disabled={currentPage === 1}
                className="px-2 border border-[#053096d8] rounded-md  text-[#F5F5F5] bg-[#053096d8] hover:bg-[#053096d8] disabled:opacity-80 transition cursor-pointer"
              >
                &#8592;
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(
                (page) => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`w-8 h-8 border rounded-md font-medium transition ${
                      page === currentPage
                        ? "bg-[#053096d8] text-[#F5F5F5] border-[#053096d8] shadow"
                        : "border-[#053096d8] text-[#053096d8] hover:bg-[#053096d8] hover:text-[#f5f5f5] cursor-pointer"
                    }`}
                  >
                    {page}
                  </button>
                ),
              )}
              <button
                onClick={() =>
                  setCurrentPage((p) => Math.min(p + 1, totalPages))
                }
                disabled={currentPage === totalPages}
                className="px-2 border border-[#053096d8] rounded-md  text-[#F5F5F5] bg-[#053096d8] hover:bg-[#053096d8] disabled:opacity-80 transition cursor-pointer"
              >
                &#8594;
              </button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
};

export default Threatlog;
