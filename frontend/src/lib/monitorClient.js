// Lightweight client for ADAR Monitor service
// Uses VITE_MONITOR_BASE (default http://localhost:8000)
// NOTE: Direct Monitor API calls removed for security; all access via backend

const BASE = import.meta.env.VITE_MONITOR_BASE || 'http://localhost:8000';

export function connectWebSocket({ onMessage, onOpen, onError, onClose } = {}) {
  try {
    const wsUrl = BASE.replace('http', 'ws') + '/api/ws';
    const ws = new WebSocket(wsUrl);
    if (onOpen) ws.addEventListener('open', onOpen);
    if (onMessage) ws.addEventListener('message', (ev) => {
      try {
        const data = JSON.parse(ev.data);
        onMessage(data);
      } catch {
        // ignore
      }
    });
    if (onError) ws.addEventListener('error', onError);
    if (onClose) ws.addEventListener('close', onClose);
    return ws;
  } catch (e) {
    console.error('WS connect error', e);
    return null;
  }
}

export async function fetchThreats(limit = 100) {
  const res = await fetch(`${BASE}/api/threats`);
  if (!res.ok) throw new Error('Failed to fetch threats');
  const list = await res.json();
  return Array.isArray(list) ? list.slice(0, limit) : [];
}

export async function health() {
  const res = await fetch(`${BASE}/api/health`);
  return res.ok;
}
