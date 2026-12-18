import express from 'express';
import axios from 'axios';
import { authenticate } from '../middlewares/auth.js';

export default function reportsRouter(MONITOR_BASE) {
  const router = express.Router();

  // Helper: parse ISO dates safely
  const parseDate = (s) => {
    try {
      return s ? new Date(s) : null;
    } catch {
      return null;
    }
  };

  // Aggregates threats into a simple report shape used by frontend
  router.get('/threat-stats', authenticate, async (req, res) => {
    try {
      const start = parseDate(req.query.start_date);
      const end = parseDate(req.query.end_date);

      const { data } = await axios.get(`${MONITOR_BASE}/api/threats`, { timeout: 3000 });
      const threats = Array.isArray(data) ? data : [];

      // Filter by time window if timestamps exist
      const filtered = threats.filter(t => {
        const ts = t.timestamp ? new Date(t.timestamp) : (t.detected_at ? new Date(t.detected_at) : null);
        if (!ts) return true; // keep if no timestamp
        if (start && ts < start) return false;
        if (end && ts > end) return false;
        return true;
      });

      // total threats
      const total_threats = filtered.length;

      // blocked threats count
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

      res.json({
        total_threats,
        blocked_threats,
        threats_by_type,
        threats_over_time,
        top_attacker_ips,
        top_targeted_endpoints,
      });
    } catch (e) {
      console.error('Reports: failed to build threat-stats:', e.message);
      if (e.response) {
        console.error('Monitor response', e.response.status, e.response.data);
      }
      res.status(502).json({ error: 'Failed to fetch report data' });
    }
  });

  // Generate a downloadable report (same data but returns full JSON)
  router.get('/generate-report', authenticate, async (req, res) => {
    try {
      // Reuse the threat-stats endpoint logic by calling it internally
      // Simpler to call Monitor directly and return the raw filtered list
      const start = parseDate(req.query.start_date);
      const end = parseDate(req.query.end_date);
      const { data } = await axios.get(`${MONITOR_BASE}/api/threats`, { timeout: 3000 });
      const threats = Array.isArray(data) ? data : [];
      const filtered = threats.filter(t => {
        const ts = t.timestamp ? new Date(t.timestamp) : (t.detected_at ? new Date(t.detected_at) : null);
        if (!ts) return true;
        if (start && ts < start) return false;
        if (end && ts > end) return false;
        return true;
      });
      res.json({ generated_at: new Date().toISOString(), count: filtered.length, threats: filtered });
    } catch (e) {
      console.error('Reports: failed to generate report:', e.message);
      res.status(502).json({ error: 'Failed to generate report' });
    }
  });

  return router;
}
