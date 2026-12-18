import React, { useState, useEffect } from "react";
import Layout from "../components/Layout";
import { format, subDays, formatDistanceToNow } from "date-fns";
import {
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  PieChart,
  Tooltip,
  Pie,
  Cell,
  LineChart,
  Line,
} from "recharts";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card";
import { Button } from "../components/ui/button";
import { Calendar as CalendarIcon, Download } from "lucide-react";
import { Calendar } from "../components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "../components/ui/popover";

const COLORS = ["#8b5cf6", "#ec4899", "#3b82f6", "#10b981", "#f59e0b"];

const Reports = () => {
  const API_BASE =
    import.meta.env?.VITE_BACKEND_BASE || "http://localhost:5000";

  const [dateRange, setDateRange] = useState({
    from: subDays(new Date(), 30),
    to: new Date(),
  });
  const [reportData, setReportData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Get authentication data
  const token = localStorage.getItem("token");

  useEffect(() => {
    fetchReportData();
  }, [dateRange, token]);

  const fetchReportData = async () => {
    try {
      setLoading(true);
      // Fetch threats from the same API as ThreatLogs page
      const response = await fetch(
        `${API_BASE}/api/logs/threats?page=1&limit=1000`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch threat data");
      }

      const data = await response.json();
      const threats = data.threats || [];
      
      // Filter by date range if timestamps exist
      const filtered = threats.filter(t => {
        const ts = t.timestamp ? new Date(t.timestamp) : (t.detected_at ? new Date(t.detected_at) : null);
        if (!ts) return true; // keep if no timestamp
        if (dateRange.from && ts < dateRange.from) return false;
        if (dateRange.to && ts > dateRange.to) return false;
        return true;
      });

      // Calculate report data from filtered threats
      const total_threats = filtered.length;
      const blocked_threats = filtered.filter(t => t.blocked === true || t.action === 'block').length;
      
      // threats by type
      const threats_by_type = filtered.reduce((acc, t) => {
        const name = (t.threat_type || t.type || 'unknown').toLowerCase();
        acc[name] = (acc[name] || 0) + 1;
        return acc;
      }, {});

      // threats over time (group by date)
      const threats_over_time = filtered.reduce((acc, t) => {
        const ts = t.timestamp ? new Date(t.timestamp) : (t.detected_at ? new Date(t.detected_at) : new Date());
        const day = ts.toISOString().slice(0,10);
        acc[day] = (acc[day] || 0) + 1;
        return acc;
      }, {});

      // top attacker ips
      const ipCounts = filtered.reduce((acc, t) => {
        const ip = t.ip || t.source_ip || 'unknown';
        acc[ip] = (acc[ip] || 0) + 1;
        return acc;
      }, {});
      const top_attacker_ips = Object.entries(ipCounts)
        .map(([ip, count]) => ({ ip, count }))
        .sort((a,b) => b.count - a.count)
        .slice(0, 10);

      // top targeted endpoints
      const endpointCounts = filtered.reduce((acc, t) => {
        const ep = t.endpoint || t.url || t.path || 'unknown';
        acc[ep] = (acc[ep] || 0) + 1;
        return acc;
      }, {});
      const top_targeted_endpoints = Object.entries(endpointCounts)
        .map(([endpoint, count]) => ({ endpoint, count }))
        .sort((a,b) => b.count - a.count)
        .slice(0, 10);

      const reportData = {
        total_threats,
        blocked_threats,
        threats_by_type,
        threats_over_time,
        top_attacker_ips,
        top_targeted_endpoints,
      };

      setReportData(reportData);
      setError(null);
    } catch (err) {
      console.error("Error fetching report data:", err);
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadReport = async () => {
    try {
      // Fetch threats from the same API as ThreatLogs page
      const response = await fetch(
        `${API_BASE}/api/logs/threats?page=1&limit=1000`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        }
      );

      if (!response.ok) {
        throw new Error("Failed to fetch threat data");
      }

      const data = await response.json();
      const threats = data.threats || [];
      
      // Filter by date range if timestamps exist
      const filtered = threats.filter(t => {
        const ts = t.timestamp ? new Date(t.timestamp) : (t.detected_at ? new Date(t.detected_at) : null);
        if (!ts) return true;
        if (dateRange.from && ts < dateRange.from) return false;
        if (dateRange.to && ts > dateRange.to) return false;
        return true;
      });

      const reportData = {
        generated_at: new Date().toISOString(),
        date_range: {
          from: dateRange.from.toISOString(),
          to: dateRange.to.toISOString()
        },
        count: filtered.length,
        threats: filtered
      };

      // Create a download link
      const blob = new Blob([JSON.stringify(reportData, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `security-report-${format(new Date(), "yyyy-MM-dd")}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Error downloading report:", err);
      setError(err.message);
    }
  };

  const formatThreatsByType = (data) => {
    if (!data) return [];
    return Object.entries(data).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1).replace("_", " "),
      value,
    }));
  };

  const formatThreatsOverTime = (data) => {
    if (!data) return [];
    return Object.entries(data).map(([date, count]) => ({
      date: format(new Date(date), "MMM dd"),
      count,
    }));
  };

  return (
    <Layout title="Reports">
      <div>
        <div>
          <h1
            className="text-2xl sm:text-3xl lg:text-4xl text-[#053196]"
            style={{ fontFamily: "General", fontWeight: 700 }}
          >
            Security Reports
          </h1>
          <p
            className="text-xs md:text-sm text-[#053096d8] mt-1"
            style={{ fontFamily: "Chillax", fontWeight: 500 }}
          >
            {dateRange.from && dateRange.to ? (
              <>
                {format(dateRange.from, "MMM dd, yyyy")} -{" "}
                {format(dateRange.to, "MMM dd, yyyy")}
                <span className="text-[#053096d8] ml-2 text-xs md:text-sm">
                  ({formatDistanceToNow(dateRange.to, { addSuffix: true })})
                </span>
              </>
            ) : (
              "Select a date range"
            )}
          </p>
        </div>
        <hr className="border-dotted border-blue-900 my-2" />

        <div className="mt-8 bg-[#052879] border border-[#0f2f79] rounded-2xl shadow-md p-4 sm:p-6 lg:p-8">
          <div
            className="flex justify-between items-center mt-4"
            style={{ fontFamily: "Chillax", fontWeight: 200 }}
          >
            <Popover>
              <PopoverTrigger asChild>
                <Button className="hover:bg-gray-800 bg-indigo-200 hover:text-white text-[#053096d8] border border-indigo-950 hover:border-[#F5F5F5] cursor-pointer">
                  <CalendarIcon className="mr-2 h-5 w-5" />
                  Select Date
                </Button>
              </PopoverTrigger>

              <PopoverContent className="w-auto p-0 rounded-2xl overflow-hidden border border-[#053096d8]">
                <Calendar
                  mode="range"
                  selected={dateRange}
                  onSelect={setDateRange}
                  className="bg-[#F5F5F5] text-[#053096d8]"
                  disabled={(date) => date > new Date()}
                />
              </PopoverContent>
            </Popover>
            <Button
              onClick={handleDownloadReport}
              className="hover:bg-gray-800 bg-indigo-200 hover:text-white text-[#053096d8] border border-indigo-950 hover:border-[#F5F5F5] cursor-pointer"
              disabled={loading}
            >
              <Download className="mr-2 h-5 w-5" />
              Export Report
            </Button>
          </div>
          {loading ? (
            <div className="flex justify-center items-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-indigo-500"></div>
            </div>
          ) : error ? (
            <div className="flex items-center justify-center min-h-[60vh]">
              <div
                className="text-[#f5f5f5]  border border-white rounded-xl px-6 py-4 text-center shadow-md"
                style={{ fontFamily: "Chillax", fontWeight: 400 }}
              >
                Error loading report: {error}
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {/* Summary Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mt-8">
                <Card className="group bg-rose-50 border-[#f9f7ed] hover:bg-rose-600 cursor-pointer transition-all duration-500 ease-in-out hover:scale-[1.02] hover:shadow-xl shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle
                      className="text-rose-600 group-hover:text-[#f5f5f5] text-xl transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      Total Threats
                    </CardTitle>
                  </CardHeader>

                  <CardContent>
                    <div
                      className="text-4xl text-rose-600 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      {reportData?.total_threats?.toLocaleString() || 0}
                    </div>

                    <p
                      className="text-xs mt-1 text-rose-400 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      Detected in selected period
                    </p>
                  </CardContent>
                </Card>

                <Card className="group bg-green-50 border-[#f9f7ed] hover:bg-green-600 cursor-pointer transition-all duration-500 ease-in-out hover:scale-[1.02] hover:shadow-xl shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle
                      className="text-green-600 group-hover:text-[#f5f5f5] text-xl transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      Successfully Blocked
                    </CardTitle>
                  </CardHeader>

                  <CardContent>
                    <div
                      className="text-4xl text-green-600 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      {reportData?.blocked_threats?.toLocaleString() || 0}
                    </div>

                    <p
                      className="text-xs mt-1 text-green-400 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      Attacks prevented
                    </p>
                  </CardContent>
                </Card>

                <Card className="group bg-amber-50 border-[#f9f7ed] hover:bg-amber-600 cursor-pointer transition-all duration-500 ease-in-out hover:scale-[1.02] hover:shadow-xl shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle
                      className="text-amber-600 group-hover:text-[#f5f5f5] text-xl transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      Threat Types
                    </CardTitle>
                  </CardHeader>

                  <CardContent>
                    <div
                      className="text-4xl text-amber-600 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      {Object.keys(reportData?.threats_by_type || {}).length}
                    </div>

                    <p
                      className="text-xs mt-1 text-amber-400 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      Different threat categories
                    </p>
                  </CardContent>
                </Card>

                <Card className="group bg-fuchsia-50 border-[#f9f7ed] hover:bg-fuchsia-600 cursor-pointer transition-all duration-500 ease-in-out hover:scale-[1.02] hover:shadow-xl shadow-sm">
                  <CardHeader className="pb-2">
                    <CardTitle
                      className="text-fuchsia-700 group-hover:text-[#f5f5f5] text-xl transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      Top Threat Type
                    </CardTitle>
                  </CardHeader>

                  <CardContent>
                    <div
                      className="text-4xl text-fuchsia-600 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      {Object.entries(reportData?.threats_by_type || {}).sort(
                        (a, b) => b[1] - a[1],
                      )[0]?.[0] || "N/A"}
                    </div>

                    <p
                      className="text-xs mt-1 text-fuchsia-400 group-hover:text-[#f5f5f5] transition-all duration-500 ease-in-out"
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      {Object.entries(reportData?.threats_by_type || {}).sort(
                        (a, b) => b[1] - a[1],
                      )[0]?.[1] || 0}{" "}
                      occurrences
                    </p>
                  </CardContent>
                </Card>
              </div>

              {/* Threats Over Time */}
              <Card className="bg-sky-50 border-[#f9f7ed] ">
                <CardHeader>
                  <CardTitle
                    className="text-[#053096d8] text-3xl"
                    style={{ fontFamily: "Chillax", fontWeight: 600 }}
                  >
                    Threats Over Time
                  </CardTitle>
                  <p
                    className="text-xs text-[#4576ead8]"
                    style={{ fontFamily: "Chillax", fontWeight: 600 }}
                  >
                    Number of threats detected per day
                  </p>
                </CardHeader>

                <CardContent
                  className="h-80"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart
                      data={formatThreatsOverTime(
                        reportData?.threats_over_time,
                      )}
                      margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                    >
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#4B0082"
                        opacity={0.2}
                      />
                      <XAxis
                        dataKey="date"
                        stroke="#9CA3AF"
                        tick={{ fontSize: 12 }}
                      />
                      <YAxis stroke="#9CA3AF" />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "oklch(76.9% 0.188 70.08)",
                          borderColor: "#fef2da",
                          borderRadius: "0.5rem",
                          color: "#f5f5f5",
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="count"
                        stroke="black"
                        strokeWidth={2}
                        dot={{ r: 2 }}
                        activeDot={{ r: 4, stroke: "#f59e0b", strokeWidth: 2 }}
                        name="Threats"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Threat Types */}
                <Card className="bg-[#f5f5f5] border-amber-50">
                  <CardHeader>
                    <CardTitle
                      className="text-amber-600 text-3xl"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      Threat Types
                    </CardTitle>
                    <p
                      className="text-amber-600 text-xs"
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      Distribution of different threat categories
                    </p>
                  </CardHeader>

                  <CardContent
                    className="h-80 flex flex-col"
                    style={{ fontFamily: "Chillax", fontWeight: 500 }}
                  >
                    {reportData?.threats_by_type &&
                    Object.keys(reportData.threats_by_type).length > 0 ? (
                      <>
                        {/* Pie Chart */}
                        <div className="w-full h-2/3">
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={formatThreatsByType(
                                  reportData.threats_by_type,
                                )}
                                cx="50%"
                                cy="50%"
                                outerRadius={80}
                                fill="#8B5CF6"
                                dataKey="value"
                                label={false} // ✅ removed labels
                              >
                                {formatThreatsByType(
                                  reportData.threats_by_type,
                                ).map((entry, index) => (
                                  <Cell
                                    key={`cell-${index}`}
                                    fill={COLORS[index % COLORS.length]}
                                  />
                                ))}
                              </Pie>

                              <Tooltip
                                formatter={(value) => [value, "Occurrences"]}
                                contentStyle={{
                                  backgroundColor: "oklch(76.9% 0.188 70.08)",
                                  borderColor: "#fef2da",
                                  borderRadius: "0.5rem",
                                  color: "#f5f5f5",
                                }}
                              />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>

                        {/* Threat Breakdown (Bottom Horizontal) */}
                        <div className="w-full mt-8 overflow-x-auto flex justify-center">
                          <div className="flex gap-6 min-w-max justify-center">
                            {Object.entries(reportData.threats_by_type)
                              .sort((a, b) => b[1] - a[1])
                              .map(([threat, count], index) => (
                                <div
                                  key={threat}
                                  className="flex items-center gap-2 whitespace-nowrap"
                                >
                                  <div
                                    className="w-3 h-3 rounded-full"
                                    style={{
                                      backgroundColor:
                                        COLORS[index % COLORS.length],
                                    }}
                                  />
                                  <span
                                    className="text-xs md:text-sm text-gray-700"
                                    style={{
                                      fontFamily: "Chillax",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {`${threat
                                      .replace(/_/g, " ")
                                      .replace(/\(potential zero-day\)/gi, "")
                                      .replace(/potential zero-day/gi, "")
                                      .trim()
                                      .split(" ")
                                      .map((word) =>
                                        [
                                          "sql",
                                          "xss",
                                          "api",
                                          "ip",
                                          "ddos",
                                        ].includes(word.toLowerCase())
                                          ? word.toUpperCase()
                                          : word.charAt(0).toUpperCase() +
                                            word.slice(1).toLowerCase(),
                                      )
                                      .join(" ")} (${count})`}
                                  </span>
                                </div>
                              ))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <div
                        className="flex items-center justify-center h-full text-gray-800"
                        style={{ fontFamily: "Chillax", fontWeight: 400 }}
                      >
                        No threat data available for the selected period
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Top Attacker IPs */}
                <Card className="bg-[#f5f5f5] border-amber-50">
                  <CardHeader>
                    <CardTitle
                      className="text-amber-600 text-3xl"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}
                    >
                      Top Attacker IPs
                    </CardTitle>
                    <p
                      className="text-amber-600 text-xs"
                      style={{ fontFamily: "Chillax", fontWeight: 500 }}
                    >
                      Most active malicious IP addresses
                    </p>
                  </CardHeader>

                  <CardContent>
                    {reportData?.top_attacker_ips &&
                    reportData.top_attacker_ips.length > 0 ? (
                      <div className="space-y-4">
                        {/* Header */}
                        <div
                          className="grid grid-cols-3 text-xs md:text-sm text-gray-500 font-medium border-b border-gray-300 pb-2"
                          style={{ fontFamily: "Chillax", fontWeight: 600 }}
                        >
                          <div>IP Address</div>
                          <div className="text-center">Threats</div>
                          <div className="text-right">Percentage</div>
                        </div>

                        {/* List */}
                        <div
                          className="space-y-3 max-h-60 overflow-y-auto pr-2"
                          style={{ fontFamily: "Chillax", fontWeight: 600 }}
                        >
                          {reportData.top_attacker_ips.map((ip, index) => {
                            const percentage =
                              (ip.count / reportData.total_threats) * 100;

                            return (
                              <div
                                key={ip.ip}
                                className="grid grid-cols-3 items-center"
                              >
                                {/* IP */}
                                <div className="font-mono text-gray-800 text-sm">
                                  {ip.ip}
                                </div>

                                {/* Count */}
                                <div className="text-center text-gray-700 text-sm font-semibold">
                                  {ip.count}
                                </div>

                                {/* Progress */}
                                <div className="flex items-center gap-2">
                                  <div className="w-full bg-gray-300/50 rounded-full h-2">
                                    <div
                                      className="bg-amber-500 h-2 rounded-full"
                                      style={{
                                        width: `${Math.min(100, percentage)}%`,
                                      }}
                                    />
                                  </div>

                                  <span className="text-xs text-gray-600 min-w-[40px] text-right">
                                    {percentage.toFixed(1)}%
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div
                        className="text-center py-8 text-gray-800"
                        style={{ fontFamily: "Chillax", fontWeight: 400 }}
                      >
                        No attacker data available for the selected period
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Top Targeted Endpoints */}
              <Card className="bg-fuchsia-50 border-fuchsia-800">
                <CardHeader>
                  <CardTitle className="text-3xl text-fuchsia-600"
                  style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                    Top Targeted Endpoints
                  </CardTitle>
                  <p className="text-xs text-fuchsia-500"
                  style={{ fontFamily: "Chillax", fontWeight: 500 }}>
                    Most frequently attacked API endpoints
                  </p>
                </CardHeader>
                <CardContent>
                  {reportData?.top_targeted_endpoints &&
                  reportData.top_targeted_endpoints.length > 0 ? (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 text-sm text-fuchsia-600 border-b border-gray-400 pb-2"
                      style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                        <div>Endpoint</div>
                        <div className="text-center">Attack Count</div>
                        <div className="text-right">Severity</div>
                      </div>
                      <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                        {reportData.top_targeted_endpoints.map(
                          (endpoint, index) => (
                            <div
                              key={index}
                              className="grid grid-cols-3 items-center py-1"
                            >
                              <div className="text-fuchsia-800 text-sm truncate"
                              style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                                {endpoint.endpoint || "N/A"}
                              </div>
                              <div className="text-center text-fuchsia-800"
                              style={{ fontFamily: "Chillax", fontWeight: 600 }}>
                                {endpoint.count}
                              </div>
                              <div className="text-right">
                                <span
                                style={{ fontFamily: "Chillax", fontWeight: 600 }}
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs ${
                                    index % 3 === 0
                                      ? "bg-rose-600 text-rose-50"
                                      : index % 2 === 0
                                        ? "bg-amber-600 text-amber-500"
                                        : "bg-indigo-600 text-indigo-50"
                                  }`}
                                >
                                  {index % 3 === 0
                                    ? "High"
                                    : index % 2 === 0
                                      ? "Medium"
                                      : "Low"}
                                </span>
                              </div>
                            </div>
                          ),
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8 text-purple-400">
                      No endpoint data available for the selected period
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default Reports;
