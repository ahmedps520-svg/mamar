// Mamar Booking — the live doorbell. The database bumps a version counter whenever a business's
// catalogue (prices, offers, services) or slots (bookings, blocks) change; listeners re-fetch.
//   const stop = live(businessId, ({catalog, slots, admin}) => refresh())
//   live('admin', …) listens to the admin channel (new setup requests, notifications).
// Local: one shared EventSource to the dev server. Cloud: one WebSocket per business to the Worker's
// /live (platform/server/worker.js), which rings the moment live_pings changes. Polling pub_live stays
// as the fallback: every 30 s while the socket is down, every 5 min while it is up, and whenever the
// tab becomes visible again.
import { backend, cloudReady, API, PLATFORM_ORIGIN } from './config.js';
import { rpc } from './api.js';

export const ADMIN_CHANNEL = '00000000-0000-0000-0000-000000000000';
const topics = new Map();          // id → Set<callback>
const sockets = new Map();         // id → { open: boolean, stop() }
let es = null;

function dispatch(id, kinds) {
  const set = topics.get(id);
  if (!set) return;
  for (const cb of set) {
    clearTimeout(cb._t);
    cb._kinds = { ...(cb._kinds || {}), ...kinds };
    cb._t = setTimeout(() => { const k = cb._kinds; cb._kinds = null; try { cb(k); } catch (e) { console.error(e); } }, 200);
  }
}

function ensureLocal() {
  if (es) return;
  es = new EventSource(`${PLATFORM_ORIGIN}/api/live`);
  es.addEventListener('ping', (ev) => {
    let m;
    try { m = JSON.parse(ev.data); } catch { return; }
    const kinds = m.k === 'both' ? { catalog: true, slots: true } : { [m.k]: true };
    dispatch(m.b, kinds);
  });
}

function ensureSocket(id) {
  if (sockets.has(id) || !cloudReady() || typeof WebSocket === 'undefined') return;
  const st = { open: false, stop: null };
  let ws = null, tries = 0, retry = null, keep = null, stopped = false;
  const connect = () => {
    ws = new WebSocket(`${API.replace(/^http/, 'ws')}/live?b=${encodeURIComponent(id)}`);
    ws.onopen = () => {
      st.open = true;
      // Back after a drop: something may have changed meanwhile.
      if (tries) dispatch(id, { catalog: true, slots: true, admin: true });
      tries = 0;
      keep = setInterval(() => { if (ws.readyState === 1) ws.send('ping'); }, 25000);
    };
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }   // 'pong'
      if (m?.b === id && Array.isArray(m.k)) dispatch(id, Object.fromEntries(m.k.map((k) => [k, true])));
    };
    ws.onclose = () => {
      st.open = false;
      clearInterval(keep);
      if (!stopped) retry = setTimeout(connect, Math.min(60000, 1000 * 2 ** tries++));
    };
  };
  st.stop = () => { stopped = true; clearTimeout(retry); clearInterval(keep); ws?.close(); sockets.delete(id); };
  sockets.set(id, st);
  connect();
}

function poller(id) {
  let prev = null;
  let last = 0;
  const tick = async (force) => {
    if (typeof document !== 'undefined' && document.hidden) return;
    if (!force && sockets.get(id)?.open && Date.now() - last < 300000) return;
    last = Date.now();
    try {
      const v = await rpc('pub_live', { business_id: id });
      if (prev) {
        const kinds = { catalog: v.catalog !== prev.catalog, slots: v.slots !== prev.slots, admin: v.admin !== prev.admin };
        if (kinds.catalog || kinds.slots || kinds.admin) dispatch(id, kinds);
      }
      prev = v;
    } catch { /* offline: try again next tick */ }
  };
  tick(true);
  const iv = setInterval(tick, backend() === 'local' ? 60000 : 30000);
  // Re-check when the tab comes back — but only after a real absence (some browsers flicker visibility).
  let hiddenAt = 0;
  const vis = () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (Date.now() - hiddenAt > 3000) tick(true);
  };
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', vis);
  return () => { clearInterval(iv); if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', vis); };
}

/** Listen for changes to one business (or 'admin'). Returns a stop() function. */
export function live(businessId, cb) {
  const id = businessId === 'admin' ? ADMIN_CHANNEL : businessId;
  if (!id) return () => {};
  if (!topics.has(id)) topics.set(id, new Set());
  topics.get(id).add(cb);
  const stopPoll = poller(id);
  if (backend() === 'local') ensureLocal();
  else ensureSocket(id);
  return () => {
    topics.get(id)?.delete(cb);
    stopPoll();
    if (!topics.get(id)?.size) sockets.get(id)?.stop();
  };
}
