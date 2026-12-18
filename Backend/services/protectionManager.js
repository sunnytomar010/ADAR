// services/protectionManager.js
// In-memory protection layer driven by Monitor WebSocket events
import axios from 'axios';
import WebSocket from 'ws';
import { autoHealWebsite } from './autoHealService.js';
import { EventEmitter } from 'events';

const BLOCK_TTL_MS = Number(process.env.PROTECTION_BLOCK_TTL_MS || 10 * 60 * 1000); // default 10m
const RECOVER_ACTION = 'recover';
const BLOCK_ACTION = 'block';

// ip -> expiry timestamp
const blocklist = new Map();
let wsClient = null;

export const threatEvents = new EventEmitter();

export function isBlocked(ip) {
  if (!ip) return false;
  const exp = blocklist.get(ip);
  if (!exp) return false;
  if (Date.now() > exp) {
    blocklist.delete(ip);
    return false;
  }
  return true;
}

export function blockIp(ip, ttlMs = BLOCK_TTL_MS) {
  if (!ip) return;
  blocklist.set(ip, Date.now() + ttlMs);
}

export function unblockIp(ip) {
  if (!ip) return;
  blocklist.delete(ip);
}

function handleThreat(threat) {
  const ip = threat?.ip;
  const action = threat?.action;
  if (!ip || !action) return;

  if (action === BLOCK_ACTION) {
    blockIp(ip);
    console.log(`[Protection] Blocking IP ${ip} for ${BLOCK_TTL_MS / 1000}s (severity=${threat.severity}, score=${threat.score})`);
  } else if (action === RECOVER_ACTION) {
    console.log(`[Protection] Recovery requested for IP ${ip}. Triggering auto-heal if enabled.`);
    if (String(process.env.AUTO_HEAL_ENABLED || 'false').toLowerCase() === 'true') {
      console.log('[Protection] Recovery will be handled by log-specific auto-heal logic');
    }
  }

  // Notify local subscribers (e.g., Socket.IO bridge)
  try {
    threatEvents.emit('threat', threat);
  } catch {}
}

export function startMonitorSubscription(monitorBase) {
  const base = monitorBase || 'http://localhost:8000';
  const wsUrl = base.replace('http', 'ws') + '/api/ws';
  try {
    wsClient = new WebSocket(wsUrl);
    wsClient.on('open', () => console.log('[Protection] Subscribed to Monitor WebSocket'));
    wsClient.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data));
        if (msg?.type === 'threat' && msg.data) handleThreat(msg.data);
      } catch {}
    });
    wsClient.on('close', () => {
      console.warn('[Protection] Monitor WebSocket closed. Reconnecting in 3s...');
      setTimeout(() => startMonitorSubscription(monitorBase), 3000);
    });
    wsClient.on('error', (err) => {
      console.error('[Protection] WebSocket error:', err.message);
      try { wsClient.close(); } catch {}
    });
  } catch (e) {
    console.error('[Protection] Failed to connect WS:', e.message);
    setTimeout(() => startMonitorSubscription(monitorBase), 5000);
  }
}

export function protectionMiddleware(req, res, next) {
  // Bypass protection for Monitor service uploads
  if (req.path.startsWith("/api/logs")) {
    console.log(`[Protection] Bypassing protection for logs endpoint: ${req.path}`);
    return next();
  }

  // Bypass protection for Monitor service user-agent
  const userAgent = req.headers['user-agent'];
  if (userAgent && (userAgent.includes('aiohttp') || userAgent.includes('python'))) {
    console.log(`[Protection] Bypassing protection for Monitor service (User-Agent: ${userAgent})`);
    return next();
  }

  const ip = (req.headers['x-forwarded-for']?.split(',')[0]?.trim()) || req.ip;
  if (isBlocked(ip)) {
    return res.status(403).json({ error: 'Access blocked by security policy' });
  }
  return next();
}

