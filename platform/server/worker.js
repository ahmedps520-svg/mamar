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
import { SCHEMA_SQL, ADDED_COLUMNS, applySchema } from './api/lib/schema.js';
import { importData } from './api/lib/import.js';
import { run, val } from './api/lib/db.js';
import { createApi, gate } from './api/http.js';
import { topUpAll } from './api/lib/prayer-times.js';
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
        later: (p) => { ctx.waitUntil(p); },            // answer first, then push and email
        onPayment: () => { ctx.waitUntil(this.checkPaymentsSoon()); },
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

  /** A customer opened a payment: look at it again in a few minutes, in case they pay and close the page. */
  async checkPaymentsSoon() {
    if (await this.ctx.storage.getAlarm() === null) await this.ctx.storage.setAlarm(Date.now() + 4 * 60e3);
  }

  async alarm() {
    const open = await this.api.recheckPayments();
    if (open) await this.ctx.storage.setAlarm(Date.now() + 15 * 60e3);   // each is followed for a day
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
  async fetch(req, env) {
    const own = gate(req);
    if (own) return own;
    // One address hammering the API would use up the whole day's free allowance for everyone.
    const who = req.headers.get('cf-connecting-ip');
    if (env.LIMITER && who && !(await env.LIMITER.limit({ key: who })).success) {
      return Response.json({ code: 'RATE_LIMITED', detail: null }, { status: 429, headers: { 'access-control-allow-origin': '*', 'retry-after': '60' } });
    }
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
  const version = crypto.createHash('sha256').update(JSON.stringify([SCHEMA_SQL, ADDED_COLUMNS, config, admins])).digest('hex');
  let have = null;
  try { have = val(db, `SELECT value FROM app_secrets WHERE key = 'version'`); } catch { /* first start: no tables yet */ }

  if (have !== version) {
    db.tx(() => {
      applySchema(db);
      const fresh = !val(db, 'SELECT 1 FROM businesses LIMIT 1');
      importData(db, fresh ? demo : config);
      if (fresh) importData(db, haircube);
      for (const e of admins) run(db, 'INSERT OR IGNORE INTO admin_emails (email) VALUES (?)', e);
      run(db, `INSERT INTO app_secrets (key, value) VALUES ('version', ?)
        ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`, version);
      console.log(`database prepared${fresh ? ' (new: demo businesses + Haircube)' : ''}`);
    });
  }

  const cities = db.tx(() => topUpAll(db));
  if (cities.length) console.log('prayer times topped up:', cities.join(', '));
}
