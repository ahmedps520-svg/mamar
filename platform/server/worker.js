// Mamar API on Cloudflare: one Worker in front of one Durable Object ("Mamar") that keeps all the data in its own
// SQLite database. Everything the sites need from a server is here: mamar.site booking, /manage, /admin, the
// website assistant, email and Web Push, logos, Moyasar, sign-in, Uslub's Shatha and the Sweatpants page.
//
// Why one Durable Object: the API code (api/) runs each call as one synchronous SQLite transaction, which is
// what keeps two customers off the same chair. A Durable Object's SQLite is synchronous and single-threaded
// in exactly that way, so the code runs unchanged; D1 would have meant rewriting every call as async without
// those transactions. The same object holds the live sockets, so it rings them the moment a change commits.
//
// Deploy: cd platform/server && npx wrangler deploy        (README.md has the first-time steps)
import { DurableObject } from 'cloudflare:workers';
import { connect } from 'cloudflare:sockets';
import crypto from 'node:crypto';
import { doDb } from './api/lib/sqlite-do.js';
import { SCHEMA_SQL } from './api/lib/schema.js';
import { importData } from './api/lib/import.js';
import { all, run, val } from './api/lib/db.js';
import { createApi } from './api/http.js';
import { prayerYear } from '../prayer.js';
import demo from './seed/demo.json';
import haircube from './seed/haircube.json';

/** Admin sign-in addresses: these plus the Gmail account that sends the email (GMAIL_USER, NOTIFY_EMAIL). */
const ADMIN_EMAILS = ['contact@mamar.site'];

export class Mamar extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = doDb(ctx.storage);
    ctx.blockConcurrencyWhile(async () => {
      prepare(this.db, env);
      this.api = createApi({
        db: this.db, env,
        open: (hostname, port) => connect({ hostname, port }, { secureTransport: 'on' }),
        onPing: (bid, kinds) => {
          const msg = JSON.stringify({ b: bid, k: kinds });
          for (const ws of ctx.getWebSockets(bid)) { try { ws.send(msg); } catch { /* closing */ } }
        },
      });
    });
    // Keep-alive pings are answered without waking the object.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname.replace(/^\/api(?=\/)/, '') === '/live') return this.live(req, url);
    return this.api.handle(req);
  }

  /** GET /live?b=<business id> (WebSocket): rings { b, k: ['catalog'|'slots'|'admin', …] } when that business changes. */
  live(req, url) {
    const id = (url.searchParams.get('b') || '').toLowerCase();
    if (req.headers.get('upgrade') !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) return new Response('Bad id', { status: 400 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [id]);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  webSocketMessage() { /* clients only listen */ }

  webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { /* already closed */ }
  }
}

export default {
  fetch(req, env) {
    return env.MAMAR.get(env.MAMAR.idFromName('mamar')).fetch(req);
  },
};

/**
 * Bring the database up to date when the object starts. Cheap when nothing changed: the schema, price sheet
 * and admin list are applied only when their fingerprint changes. A brand-new database gets the demo
 * businesses and Haircube. Prayer times are topped up to 90 days ahead. Never deletes anything.
 */
function prepare(db, env) {
  const admins = [...new Set([...ADMIN_EMAILS, env.GMAIL_USER, env.NOTIFY_EMAIL].filter(Boolean).map((e) => String(e).trim().toLowerCase()))];
  const config = { price_items: demo.price_items, plans: demo.plans };
  const version = crypto.createHash('sha256').update(JSON.stringify([SCHEMA_SQL, config, admins])).digest('hex');
  let have = null;
  try { have = val(db, `SELECT value FROM app_secrets WHERE key = 'version'`); } catch { /* first start: no tables yet */ }

  if (have !== version) {
    db.tx(() => {
      db.exec(SCHEMA_SQL);
      const fresh = !val(db, 'SELECT 1 FROM businesses LIMIT 1');
      importData(db, fresh ? demo : config);
      if (fresh) importData(db, haircube);
      for (const e of admins) run(db, 'INSERT OR IGNORE INTO admin_emails (email) VALUES (?)', e);
      run(db, `INSERT INTO app_secrets (key, value) VALUES ('version', ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, version);
      console.log(`database prepared${fresh ? ' (new: demo businesses + Haircube)' : ''}`);
    });
  }

  const last = all(db, `SELECT max(day) AS d FROM prayer_times WHERE city = 'jeddah'`)[0]?.d;
  const horizon = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
  if (!last || last < horizon) {
    const from = new Date(Date.now() + 3 * 3600e3 - 7 * 864e5).toISOString().slice(0, 10);
    db.tx(() => {
      for (const p of prayerYear(from, 400)) {
        run(db, `INSERT INTO prayer_times (city, day, fajr, dhuhr, asr, maghrib, isha) VALUES ('jeddah', ?, ?, ?, ?, ?, ?)
          ON CONFLICT (city, day) DO UPDATE SET fajr = excluded.fajr, dhuhr = excluded.dhuhr, asr = excluded.asr,
          maghrib = excluded.maghrib, isha = excluded.isha`, p.day, p.fajr, p.dhuhr, p.asr, p.maghrib, p.isha);
      }
    });
    console.log(`prayer times from ${from}`);
  }
}
