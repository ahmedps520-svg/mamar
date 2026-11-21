// ForgeBase edge function "api": the whole Mamar backend (mamar.site booking, owner and admin apps, the
// website assistant, and the Sweatpants vs Dory page). Deployed by platform/forgebase/setup.mjs with
// "Verify JWT" on: every caller sends the project's anon key, signed-in owners and Ahmed their own token.
//
//   POST /api/rpc/<name>        body = arguments → the function's JSON (errors: 4xx { code, detail })
//   POST /api/chat              the website assistant (streams text), or { action: 'contact', … }
//   GET  /api/vapid             { vapid_public } for Web Push
//   POST /api/test-email        admin: send one test email to NOTIFY_EMAIL now
//   POST /api/upload?business_id=…   admin: a logo (raw image body) → { url }
//   POST /api/moyasar           { booking_id, token, moyasar_id } → verify the payment, confirm the booking
//
// Data: the project's own SQLite database (MAMAR_DB), opened directly so each call is one transaction.
// Environment (Studio → Developer → Environment): MAMAR_DB, EMAIL_API_KEY (secret), NOTIFY_EMAIL, FROM_EMAIL,
// ANTHROPIC_API_KEY (secret), optional CHAT_PER_VISITOR / CHAT_PER_DAY / INTERNAL_URL.
import crypto from 'node:crypto';
import webpush from 'web-push';
import { openDb, one, run } from './lib/db.js';
import { createBackend } from './backend.js';
import { ApiError } from './lib/core.js';
import { emailFor, testEmail } from './email.js';
import { chat } from './chat.js';

let api = null;
function backend(env) {
  if (!api) {
    if (!env.MAMAR_DB) throw new ApiError('NOT_CONFIGURED', 'MAMAR_DB is not set', 500);
    api = createBackend({ db: openDb(env.MAMAR_DB, { schema: false }) });
  }
  return api;
}

const json = (body, status = 200, headers = {}) => Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });
const fail = (e) => {
  const code = e instanceof ApiError ? e.code : 'SERVER_ERROR';
  const status = e instanceof ApiError ? e.status : 500;
  if (status >= 500) console.error(code, e?.detail || e?.message || e, e?.cause?.stack?.split('\n').slice(0, 4).join(' | ') || '');
  return json({ code, detail: status >= 500 ? null : (e.detail ?? null) }, status);
};

const LOOPBACK = /^(127\.|::1$|::ffff:127\.)/;

/** The visitor's address. Public traffic arrives through the Cloudflare tunnel (api.forgebase.art), which
 *  sets CF-Connecting-IP itself (a visitor can't forge it); then ForgeBase's own idea of the client; last,
 *  the Tailscale Funnel rule (the hop the tunnel added, before ForgeBase's own 127.0.0.1). */
function clientIp(req, ctx) {
  const cf = (req.headers.get('cf-connecting-ip') || '').trim();
  if (cf) return cf;
  if (ctx.client_ip && !LOOPBACK.test(ctx.client_ip)) return ctx.client_ip;
  const hops = (req.headers.get('x-forwarded-for') || '').split(',').map((s) => s.trim()).filter(Boolean);
  if (hops.length >= 2) return hops[hops.length - 2];
  return hops[0] || ctx.client_ip || null;
}

/** The project's address on the internet (logo links). PUBLIC_URL wins over ForgeBase's configured one. */
const publicBase = (ctx) => (ctx.env.PUBLIC_URL || ctx.project.url).replace(/\/$/, '');

/** Who is calling, in the shape backend.call() expects. */
function authOf(ctx) {
  const a = ctx.auth || {};
  if (a.role === 'service_role') return { role: 'service_role' };
  if (a.user_id) return { role: 'authenticated', sub: a.user_id, email: a.email || a.claims?.email || null };
  return { role: 'anon' };
}

// Gateway base for calls back into ForgeBase (email API, storage). Local: never leaves this PC.
const internal = (env) => (env.INTERNAL_URL || env.FORGEBASE_URL).replace(/\/$/, '');

// ───────────── Web Push + email for Ahmed's notifications ─────────────

let vapid = null;
function vapidKeys(env) {
  if (vapid) return vapid;
  const db = backend(env).db;
  let row = one(db, 'SELECT value FROM app_secrets WHERE key = ?', 'vapid');
  if (!row) {
    const fresh = webpush.generateVAPIDKeys();
    run(db, 'INSERT OR IGNORE INTO app_secrets (key, value) VALUES (?, ?)', 'vapid', JSON.stringify(fresh));   // first writer wins
    row = one(db, 'SELECT value FROM app_secrets WHERE key = ?', 'vapid');
  }
  vapid = JSON.parse(row.value);
  webpush.setVapidDetails('mailto:contact@mamar.site', vapid.publicKey, vapid.privateKey);
  return vapid;
}

/** Send one email through ForgeBase's email API (Resend-compatible). → { ok, id?, status?, error? } */
async function sendEmail(env, to, subject, html, text) {
  if (!env.EMAIL_API_KEY) return { ok: false, error: 'EMAIL_API_KEY is not set (Studio → Developer → Environment)' };
  if (!to) return { ok: false, error: 'NOTIFY_EMAIL is not set (Studio → Developer → Environment)' };
  const from = env.FROM_EMAIL || 'Mamar <contact@mamar.site>';
  const r = await fetch(`${new URL(internal(env)).origin}/api/v1/emails`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.EMAIL_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from, to: [to], subject, html, text }),
  });
  const d = await r.json().catch(() => ({}));
  return r.ok ? { ok: true, id: d.id, status: d.status, to, from } : { ok: false, to, from, error: d.message || d.error || `HTTP ${r.status}` };
}

async function notify(env, id) {
  const n = backend(env).call('svc_notification', { id }, { role: 'service_role' }).result;
  const note = n.notification;
  const targets = n.targets || [];
  let pushed = 0;
  if (targets.length) {
    vapidKeys(env);
    for (const t of targets) {
      const ar = t.lang !== 'en';
      const payload = JSON.stringify({ title: ar ? note.title_ar : note.title_en, body: ar ? note.body_ar : note.body_en,
        url: note.url, tag: `mamar-${note.kind}-${note.ref_id || note.id}`, lang: t.lang });
      try {
        await webpush.sendNotification({ endpoint: t.endpoint, keys: t.keys }, payload, { TTL: 86400, urgency: 'high' });
        pushed++;
      } catch (e) {
        if (e?.statusCode === 404 || e?.statusCode === 410) backend(env).call('svc_push_gone', { endpoint: t.endpoint }, { role: 'service_role' });
        else console.warn('push failed', e?.statusCode || '', e?.body || e?.message);
      }
    }
  }
  let mail = { ok: false, error: 'skipped' };
  if (env.NOTIFY_EMAIL) {
    const m = emailFor(n);
    mail = await sendEmail(env, env.NOTIFY_EMAIL, m.subject, m.html, m.text);
  }
  console.log(`notify ${note.kind}: push ${pushed}/${targets.length}, email ${mail.ok ? mail.status : mail.error}`);
}

/** Work queued by a call (new notifications) — after it committed. Never fails the call. */
async function afterCommit(env, after) {
  for (const a of after) {
    if (a.type !== 'notify') continue;
    try { await notify(env, a.id); } catch (e) { console.error('notify failed', e?.message || e); }
  }
}

// ───────────── routes ─────────────

async function rpcRoute(req, ctx, name) {
  const body = req.headers.get('content-type')?.includes('json') ? await req.json().catch(() => null) : null;
  if (name.startsWith('svc_')) return json({ code: 'NOT_ALLOWED' }, 403);
  const { result, after } = backend(ctx.env).call(name, body ?? {}, authOf(ctx), { ip: clientIp(req, ctx) });
  if (after.length) await afterCommit(ctx.env, after);
  return json(result);
}

function needAdmin(ctx) {
  const me = backend(ctx.env).call('own_me', {}, authOf(ctx)).result;
  if (!me?.is_admin) throw new ApiError('NOT_ALLOWED', null, 403);
}

async function uploadRoute(req, ctx, url) {
  needAdmin(ctx);
  const type = (req.headers.get('content-type') || '').split(';')[0];
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[type];
  const bid = (url.searchParams.get('business_id') || 'misc').replace(/[^a-z0-9-]/gi, '').slice(0, 40) || 'misc';
  if (!ext) throw new ApiError('BAD_INPUT');
  const buf = Buffer.from(await req.arrayBuffer());
  if (!buf.length || buf.length > 2 * 1024 * 1024) throw new ApiError('TOO_LARGE', null, 413);
  const key = `${bid}/${Date.now()}.${ext}`;
  const sk = ctx.env.FORGEBASE_SERVICE_ROLE_KEY;
  const r = await fetch(`${internal(ctx.env)}/storage/v1/object/logos/${key}`, {
    method: 'POST', headers: { apikey: sk, authorization: `Bearer ${sk}`, 'content-type': type, 'x-upsert': 'true' }, body: buf,
  });
  if (!r.ok) throw new ApiError('UPLOAD_FAILED', await r.text().catch(() => null), 502);
  return json({ url: `${publicBase(ctx)}/storage/v1/object/public/logos/${key}` });
}

async function moyasarRoute(req, ctx) {
  const { booking_id, token, moyasar_id } = await req.json().catch(() => ({}));
  if (!booking_id || !token || !/^[A-Za-z0-9_-]{6,80}$/.test(moyasar_id || '')) return json({ code: 'BAD_INPUT' }, 400);
  const b = backend(ctx.env);
  // The token proves the caller is the customer who made this booking.
  b.call('pub_payment_status', { booking_id, token }, { role: 'anon' });
  b.call('pub_attach_payment', { booking_id, token, moyasar_id }, { role: 'anon' });
  const pc = b.call('svc_payment_context', { booking_id }, { role: 'service_role' }).result;
  if (!pc.secret_key) return json({ code: 'NOT_CONFIGURED' }, 500);
  const r = await fetch(`https://api.moyasar.com/v1/payments/${encodeURIComponent(moyasar_id)}`, {
    headers: { authorization: `Basic ${Buffer.from(`${pc.secret_key}:`).toString('base64')}` },
  });
  if (!r.ok) return json({ code: 'NOT_FOUND' }, 404);
  const pay = await r.json();
  if (pay.metadata?.booking_id && pay.metadata.booking_id !== booking_id) return json({ code: 'NOT_ALLOWED' }, 403);
  const { result, after } = b.call('svc_confirm_payment', {
    booking_id, moyasar_id, status: pay.status, currency: pay.currency, amount_halalas: pay.amount,
  }, { role: 'service_role' });
  if (after.length) await afterCommit(ctx.env, after);
  return json(result);
}

export default async function handler(req, ctx) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, '') || '/';
  if (req.method === 'OPTIONS') return new Response(null, { status: 204 });
  try {
    if (path.startsWith('/rpc/') && req.method === 'POST') return await rpcRoute(req, ctx, path.slice(5));
    if (path === '/chat' && req.method === 'POST') {
      const visitor = crypto.createHash('sha256').update(`mamar-chat:${clientIp(req, ctx) || 'unknown'}`).digest('hex').slice(0, 32);
      return await chat(req, {
        env: ctx.env, visitor,
        call: (name, p) => {
          const { result, after } = backend(ctx.env).call(name, p, { role: 'service_role' });
          if (after.length) afterCommit(ctx.env, after);
          return result;
        },
      });
    }
    if (path === '/vapid') return json({ vapid_public: vapidKeys(ctx.env).publicKey });
    if (path === '/test-email' && req.method === 'POST') {
      needAdmin(ctx);
      const m = testEmail(new Date().toLocaleString('en-GB', { timeZone: 'Asia/Riyadh' }));
      const out = await sendEmail(ctx.env, ctx.env.NOTIFY_EMAIL, m.subject, m.html, m.text);
      return json(out, out.ok ? 200 : 400);
    }
    if (path === '/upload' && req.method === 'POST') return await uploadRoute(req, ctx, url);
    if (path === '/moyasar' && req.method === 'POST') return await moyasarRoute(req, ctx);
    if (path === '/health') return json({ ok: true, functions: backend(ctx.env).names.length });
    return json({ code: 'NOT_FOUND' }, 404);
  } catch (e) {
    return fail(e);
  }
}
