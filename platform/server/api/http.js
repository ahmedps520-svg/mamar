// Mamar API · every HTTP route of the Mamar backend: mamar.site booking, the owner and admin apps, the website
// assistant, Uslub's assistant Shatha and the Sweatpants vs Dory page. On Cloudflare it runs inside one Durable
// Object (../worker.js); the tests run the very same code over node:sqlite.
//
//   POST /rpc/<name>          body = arguments → the function's JSON (errors: 4xx { code, detail })
//   POST /chat                the mamar.site assistant (streams text), or { action: 'contact', … }
//   POST /shatha              Uslub's assistant (streams text)
//   GET  /vapid               { vapid_public } for Web Push
//   POST /test-email          admin: send one test email to NOTIFY_EMAIL now
//   POST /upload?business_id=…   admin: a logo (raw image body) → { url }
//   GET  /files/<key>         an uploaded logo
//   POST /moyasar             { booking_id, token, moyasar_id } → verify the payment, confirm the booking
//   POST /auth/otp · GET /auth/verify · POST /auth/verify-code · POST /auth/token · POST /auth/logout
//                             sign-in (auth.js)
//   GET  /live?b=<id>         WebSocket doorbell (accepted by worker.js; see ring() below)
//   GET  /health
// A leading /api is accepted too (the paths the ForgeBase function had).
//
// Environment: GMAIL_USER + GMAIL_APP_PASSWORD (email), ANTHROPIC_API_KEY, optional NOTIFY_EMAIL (default
// GMAIL_USER), CHAT_PER_VISITOR / CHAT_PER_DAY, SHATHA_PER_VISITOR / SHATHA_PER_DAY.
import crypto from 'node:crypto';
import { one, run, all } from './lib/db.js';
import { createBackend } from './backend.js';
import { ApiError, callerHash } from './lib/core.js';
import { ownerPayload } from './lib/owner-alert.js';
import { emailFor, testEmail, authEmail } from './email.js';
import { chat } from './chat.js';
import { shatha } from './shatha.js';
import * as auth from './auth.js';
import { generateVapidKeys, sendPush } from './lib/webpush.js';
import { sendMail } from './lib/smtp.js';

// The booking embed runs on clients' own domains, so any origin may call (no cookies: tokens travel in headers).
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type, apikey',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-max-age': '86400',
};
const json = (body, status = 200, headers = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const withCors = (res) => {
  const out = new Response(res.body, res);
  for (const [k, v] of Object.entries(CORS)) out.headers.set(k, v);
  return out;
};
const fail = (e) => {
  const err = e instanceof ApiError ? e : null;
  const code = err ? err.code : 'SERVER_ERROR';
  const status = err ? err.status : 500;
  if (status >= 500) console.error(code, e?.detail || e?.message || e, e?.cause?.stack?.split('\n').slice(0, 4).join(' | ') || '');
  return json({ code, detail: status >= 500 ? null : (err.detail ?? null) }, status);
};

const IMAGE_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' };
const MAX_LOGO = 2 * 1024 * 1024;
const MAX_BODY = 256 * 1024;             // the biggest honest JSON is a /start/ request, about 60,000 characters
const ALERT_EMAILS_DAY = 100;            // Gmail allows about 500 a day; the rest is kept for sign-in codes

/**
 * What the Worker answers by itself, before waking the Durable Object: preflights, /health, and bodies that are
 * too big. → a Response, or null to pass the request on.
 */
export function gate(req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const path = new URL(req.url).pathname.replace(/^\/api(?=\/)/, '');
  if (path === '/health') return withCors(json({ ok: true }));
  if (req.method === 'POST' && req.body) {
    const size = req.headers.get('content-length');
    const max = path === '/upload' ? MAX_LOGO : MAX_BODY;
    if (size === null || !(Number(size) <= max)) return withCors(json({ code: 'TOO_LARGE', detail: null }, 413));
  }
  return null;
}

/**
 * deps = {
 *   db       a lib/db.js driver (Durable Object SQLite, or node:sqlite in tests)
 *   env      secrets and settings
 *   open     (host, port) → TLS socket for email (cloudflare:sockets on Workers)
 *   onPing   (businessId, kinds[]) → ring the live sockets listening to that business
 *   ip       fallback caller address when there is no CF-Connecting-IP header (tests)
 *   later    (promise) → finish this after answering (ctx.waitUntil); by default the answer waits for it (tests)
 *   onPayment  () → a payment was started, so recheckPayments() should run in a few minutes
 * }
 */
export function createApi({ db, env = {}, open, onPing = () => {}, ip: fallbackIp = null, later = (p) => p, onPayment = () => {} }) {
  const backend = createBackend({ db });
  const clientIp = (req) => (req.headers.get('cf-connecting-ip') || '').trim() || fallbackIp;
  const callerOf = (req) => auth.caller(db, req.headers.get('authorization'));

  // ───────────── live doorbell: compare live_pings after each change, ring what moved ─────────────
  const seen = new Map(all(db, 'SELECT business_id, catalog_v, slots_v, admin_v FROM live_pings').map((r) => [r.business_id, r]));
  function ring() {
    for (const r of all(db, 'SELECT business_id, catalog_v, slots_v, admin_v FROM live_pings')) {
      const o = seen.get(r.business_id) || { catalog_v: 0, slots_v: 0, admin_v: 0 };
      const kinds = [r.catalog_v !== o.catalog_v && 'catalog', r.slots_v !== o.slots_v && 'slots', r.admin_v !== o.admin_v && 'admin'].filter(Boolean);
      seen.set(r.business_id, r);
      if (kinds.length) { try { onPing(r.business_id, kinds); } catch (e) { console.error('live', e?.message || e); } }
    }
  }

  // ───────────── email + Web Push ─────────────
  const mail = (to, m) => sendMail({ open, user: env.GMAIL_USER, pass: env.GMAIL_APP_PASSWORD, fromName: 'Mamar', to,
    subject: m.subject, html: m.html, text: m.text });

  let vapidKeys = null;
  async function vapid() {
    if (vapidKeys) return vapidKeys;
    let row = one(db, `SELECT value FROM app_secrets WHERE key = 'vapid'`);
    if (!row) {
      const fresh = await generateVapidKeys();
      run(db, `INSERT OR IGNORE INTO app_secrets (key, value) VALUES ('vapid', ?)`, JSON.stringify(fresh));   // first writer wins
      row = one(db, `SELECT value FROM app_secrets WHERE key = 'vapid'`);
    }
    vapidKeys = JSON.parse(row.value);
    return vapidKeys;
  }

  /** Push to every device at once; forget the ones that are gone. payloadFor(lang) → JSON text. Returns how many arrived. */
  async function pushAll(targets, payloadFor) {
    const keys = targets.length ? await vapid() : null;
    const done = await Promise.all(targets.map(async (t) => {
      try {
        const r = await sendPush({ endpoint: t.endpoint, keys: t.keys }, payloadFor(t.lang), { vapid: keys });
        if (r.ok) return 1;
        if (r.status === 404 || r.status === 410) backend.call('svc_push_gone', { endpoint: t.endpoint }, { role: 'service_role' });
        else console.warn('push failed', r.status, r.detail);
      } catch (e) { console.warn('push failed', e?.message || e); }
      return 0;
    }));
    return done.reduce((a, b) => a + b, 0);
  }

  /** May one more alert email go out today? Keeps a flood of forms from using up what sign-in codes need. */
  function alertEmailAllowed() {
    return db.tx(() => {
      const now = Date.now();
      const since = new Date(now - 864e5).toISOString();
      if (one(db, `SELECT count(*) AS n FROM rate_hits WHERE bucket = 'alert-email' AND at > ?`, since).n >= ALERT_EMAILS_DAY) return false;
      run(db, `INSERT INTO rate_hits (bucket, who, at) VALUES ('alert-email', '*', ?)`, new Date(now).toISOString());
      return true;
    });
  }

  async function notify(id) {
    const n = backend.call('svc_notification', { id }, { role: 'service_role' }).result;
    const note = n.notification;
    const targets = n.targets || [];
    const pushed = await pushAll(targets, (lang) => JSON.stringify({
      title: lang !== 'en' ? note.title_ar : note.title_en, body: lang !== 'en' ? note.body_ar : note.body_en,
      url: note.url, tag: `mamar-${note.kind}-${note.ref_id || note.id}`, lang,
    }));
    const to = env.NOTIFY_EMAIL || env.GMAIL_USER;
    const sent = !to ? { ok: false, error: 'NOTIFY_EMAIL is not set' }
      : !alertEmailAllowed() ? { ok: false, error: 'skipped: daily alert limit reached' } : await mail(to, emailFor(n));
    console.log(`notify ${note.kind}: push ${pushed}/${targets.length}, email ${sent.ok ? 'sent' : sent.error}`);
  }

  /** A customer booked, cancelled or moved: push to the phones of that business's people. */
  async function notifyOwner({ what, booking_id }) {
    const a = backend.call('svc_owner_alert', { booking_id }, { role: 'service_role' }).result;
    if (a.targets.length) await pushAll(a.targets, (lang) => ownerPayload(what, a, lang));
  }

  /** Work a call queued (new notifications), once it has committed. Never fails the call. */
  async function afterCommit(after) {
    for (const a of after) {
      try {
        if (a.type === 'notify') await notify(a.id);
        else if (a.type === 'owner') await notifyOwner(a);
      } catch (e) { console.error('notify failed', e?.message || e); }
    }
  }

  function needAdmin(req) {
    const me = backend.call('own_me', {}, callerOf(req)).result;
    if (!me?.is_admin) throw new ApiError('NOT_ALLOWED', null, 403);
  }

  // ───────────── routes ─────────────

  async function rpcRoute(req, name) {
    if (name.startsWith('svc_')) return json({ code: 'NOT_ALLOWED' }, 403);
    const body = req.headers.get('content-type')?.includes('json') ? await req.json().catch(() => null) : null;
    const { result, after } = backend.call(name, body ?? {}, callerOf(req), { ip: clientIp(req) });
    if (after.length) await later(afterCommit(after));
    if (name === 'pub_attach_payment') onPayment();
    return json(result);
  }

  async function uploadRoute(req, url) {
    needAdmin(req);
    const type = (req.headers.get('content-type') || '').split(';')[0].trim();
    const ext = IMAGE_EXT[type];
    if (!ext) throw new ApiError('BAD_INPUT');
    const body = new Uint8Array(await req.arrayBuffer());
    if (!body.length || body.length > MAX_LOGO) throw new ApiError('TOO_LARGE', null, 413);
    const bid = (url.searchParams.get('business_id') || 'misc').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'misc';
    const key = `${bid}/${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
    run(db, 'INSERT INTO files (key, type, body) VALUES (?, ?, ?)', key, type, body);
    return json({ url: `${url.origin}/files/${key}` });
  }

  function fileRoute(key) {
    const f = one(db, 'SELECT type, body FROM files WHERE key = ?', key);
    if (!f) return json({ code: 'NOT_FOUND' }, 404);
    return new Response(f.body, { headers: {
      'content-type': f.type, 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    } });
  }

  async function moyasarRoute(req) {
    const { booking_id, token, moyasar_id } = await req.json().catch(() => ({}));
    if (!booking_id || !token || !/^[A-Za-z0-9_-]{6,80}$/.test(moyasar_id || '')) return json({ code: 'BAD_INPUT' }, 400);
    // The token proves the caller is the customer who made this booking.
    backend.call('pub_payment_status', { booking_id, token }, { role: 'anon' });
    backend.call('pub_attach_payment', { booking_id, token, moyasar_id }, { role: 'anon' });
    onPayment();
    return json(await settlePayment(booking_id, moyasar_id));
  }

  /** Ask Moyasar what really happened to a payment and record it. */
  async function settlePayment(booking_id, moyasar_id) {
    const pc = backend.call('svc_payment_context', { booking_id }, { role: 'service_role' }).result;
    if (!pc.secret_key) throw new ApiError('NOT_CONFIGURED', null, 500);
    const r = await fetch(`https://api.moyasar.com/v1/payments/${encodeURIComponent(moyasar_id)}`, {
      headers: { authorization: `Basic ${btoa(`${pc.secret_key}:`)}` }, signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new ApiError('NOT_FOUND', null, 404);
    const pay = await r.json();
    if (pay.metadata?.booking_id && pay.metadata.booking_id !== booking_id) throw new ApiError('NOT_ALLOWED', null, 403);
    const { result, after } = backend.call('svc_confirm_payment', {
      booking_id, moyasar_id, status: pay.status, currency: pay.currency, amount_halalas: pay.amount,
    }, { role: 'service_role' });
    if (after.length) await later(afterCommit(after));
    return result;
  }

  /**
   * Customers who paid and closed the page before it could tell us: settle those payments from here (confirm the
   * booking, or flag a refund if its time is gone). Run by the object's alarm. → how many are still open.
   */
  async function recheckPayments() {
    const open = () => backend.call('svc_open_payments', {}, { role: 'service_role' }).result;
    for (const p of open()) {
      try { await settlePayment(p.id, p.moyasar_id); } catch (e) { console.warn('payment recheck', p.id, e?.code || e?.message || e); }
    }
    ring();
    return open().length;
  }

  async function authRoute(req, url, path) {
    if (path === '/auth/otp' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const { email, token, code } = db.tx(() => auth.requestLink(db, {
        email: body.email, redirectTo: url.searchParams.get('redirect_to') || body.redirect_to, ip: clientIp(req),
      }));
      if (token) {
        const sent = await mail(email, authEmail(`${url.origin}/auth/verify?token=${token}`, code));
        if (!sent.ok) { console.error('sign-in email', sent.error); throw new ApiError('EMAIL_FAILED', null, 502); }
      }
      return json({ ok: true });
    }
    if (path === '/auth/verify' && req.method === 'GET') {
      const { redirect } = db.tx(() => auth.verifyLink(db, url.searchParams.get('token')));
      return new Response(null, { status: 302, headers: { location: redirect, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
    }
    if (path === '/auth/verify-code' && req.method === 'POST') {
      const body = await req.json().catch(() => ({}));
      const out = db.tx(() => auth.verifyCode(db, { email: body?.email, code: body?.code }));
      if (out.error) return json({ code: out.error, detail: null }, out.error === 'CODE_LIMIT' ? 429 : 400);
      return json(out.session);
    }
    if (path === '/auth/token' && req.method === 'POST') {
      if (url.searchParams.get('grant_type') !== 'refresh_token') throw new ApiError('BAD_INPUT');
      const body = await req.json().catch(() => ({}));
      return json(db.tx(() => auth.refresh(db, body.refresh_token)));
    }
    if (path === '/auth/logout' && req.method === 'POST') {
      db.tx(() => auth.logout(db, req.headers.get('authorization')));
      return new Response(null, { status: 204 });
    }
    return json({ code: 'NOT_FOUND' }, 404);
  }

  async function route(req) {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api(?=\/)/, '') || '/';
    if (path.startsWith('/rpc/') && req.method === 'POST') return rpcRoute(req, path.slice(5));
    if (path.startsWith('/auth/')) return authRoute(req, url, path);
    if (path === '/chat' && req.method === 'POST') {
      const visitor = crypto.createHash('sha256').update(`mamar-chat:${callerHash(clientIp(req)) || 'unknown'}`).digest('hex').slice(0, 32);
      return chat(req, {
        env, visitor,
        call: (name, p) => {
          const { result, after } = backend.call(name, p, { role: 'service_role' });
          if (after.length) afterCommit(after).catch(() => {});
          return result;
        },
      });
    }
    if (path === '/shatha') return shatha(req, { env, db, ip: callerHash(clientIp(req)) });
    if (path === '/vapid' && req.method === 'GET') return json({ vapid_public: (await vapid()).publicKey });
    if (path === '/test-email' && req.method === 'POST') {
      needAdmin(req);
      const to = env.NOTIFY_EMAIL || env.GMAIL_USER;
      const out = to ? await mail(to, testEmail(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Riyadh' })))
        : { ok: false, error: 'NOTIFY_EMAIL is not set' };
      return json({ ...out, to, from: env.GMAIL_USER || null }, out.ok ? 200 : 400);
    }
    if (path === '/upload' && req.method === 'POST') return uploadRoute(req, url);
    if (path.startsWith('/files/') && req.method === 'GET') return fileRoute(decodeURIComponent(path.slice(7)));
    if (path === '/moyasar' && req.method === 'POST') return moyasarRoute(req);
    if (path === '/health') return json({ ok: true, functions: backend.names.length });
    return json({ code: 'NOT_FOUND' }, 404);
  }

  /** One request → one Response (CORS on everything). */
  async function handle(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    let res;
    try {
      res = await route(req);
    } catch (e) {
      res = fail(e);
    }
    if (req.method === 'POST') ring();
    return withCors(res);
  }

  return { handle, backend, notify, recheckPayments };
}
