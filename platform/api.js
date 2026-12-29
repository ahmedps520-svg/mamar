// Mamar Booking — one client for both backends. Every surface talks to the server only through
// rpc(name, args); the same API code (platform/server/api) answers locally (dev server) and on Cloudflare.
import { backend, cloudReady, PLATFORM_ORIGIN, API, GITHUB_REPO } from './config.js';

export class ApiError extends Error {
  constructor(code, detail = null, status = 0) {
    super(code);
    this.code = code;
    this.detail = detail;
    this.status = status;
  }
}

const SESSION_KEY = 'mamar-session-cf';      // new name on the move to Cloudflare: old ForgeBase sessions are ignored
const store = {
  get() { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch { return null; } },
  set(v) { try { v ? localStorage.setItem(SESSION_KEY, JSON.stringify(v)) : localStorage.removeItem(SESSION_KEY); } catch { /* private mode */ } },
};
const listeners = new Set();
const emit = () => { for (const f of listeners) { try { f(currentUser()); } catch { /* listener bug */ } } };

export const mode = () => backend();

// ───────────── RPC ─────────────

/** Call a server function: rpc('pub_slots', {service_id, day}). Throws ApiError(code). */
export async function rpc(name, args = {}, { retried = false, anon = false } = {}) {
  const s = store.get();
  let res;
  try {
    if (backend() === 'local') {
      res = await fetch(`${PLATFORM_ORIGIN}/api/rpc/${name}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(s?.access_token ? { authorization: `Bearer ${s.access_token}` } : {}) },
        body: JSON.stringify(args ?? {}),
      });
    } else {
      if (!cloudReady()) throw new ApiError('NOT_CONFIGURED');
      if (s?.refresh_token && s.expires_at && s.expires_at - 60 < Date.now() / 1000 && !retried) {
        await refresh().catch(() => {});                 // a hiccup: the old token may still have its last minute
      }
      res = await fetch(`${API}/rpc/${name}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(anon ? {} : cloudHeaders()) },
        body: JSON.stringify(args ?? {}),
      });
    }
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError('NETWORK', e?.message);
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (res.ok) return data;

  // Expired session → refresh once and retry.
  if (backend() === 'cloud' && res.status === 401 && !retried && store.get()?.access_token) {
    // A session problem must not break public pages: they carry on signed out. Elsewhere, only a session the server
    // refused counts as signed out; if it couldn't be reached, refresh() throws that instead.
    const open = name.startsWith('pub_');
    const ok = await refresh().catch((e) => { if (open) return false; throw e; });
    if (ok || open) return rpc(name, args, { retried: true, anon: !ok });
  }
  throw toError(res.status, data);
}

/** The signed-in user's own token, when there is one (signed out, calls need no headers at all). */
function cloudHeaders() {
  const tok = store.get()?.access_token;
  return tok ? { authorization: `Bearer ${tok}` } : {};
}

function toError(status, data) {
  if (data && typeof data === 'object') {
    if (status === 401 || status === 403) return new ApiError('NOT_ALLOWED', null, status);
    if (typeof data.code === 'string' && /^[A-Z_]+$/.test(data.code)) return new ApiError(data.code, data.detail ?? null, status);
  }
  return new ApiError(status >= 500 ? 'SERVER_ERROR' : 'BAD_INPUT', data, status);
}

/** i18n key for an error: t(errorKey(e)) → "That time was just taken…" */
export const errorKey = (e) => `err.${(e && e.code) || 'SERVER_ERROR'}`;

// ───────────── auth (owners and the admin) ─────────────

/** Owners can type a short username; it maps to <username>@owners.mamar.site. */
export const toEmail = (id) => {
  const v = String(id || '').trim().toLowerCase();
  return v.includes('@') ? v : `${v}@owners.mamar.site`;
};

export async function signIn(identifier, password) {
  let s;
  if (backend() === 'local') {
    const r = await fetch(`${PLATFORM_ORIGIN}/api/auth/login`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifier: toEmail(identifier), password }),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(d.code || 'BAD_LOGIN', null, r.status);
    s = { access_token: d.access_token, expires_at: d.expires_at, user: d.user };
  } else {
    // On mamar.site everyone signs in with an emailed link (sendMagicLink); passwords exist only locally.
    throw new ApiError('USE_EMAIL_LINK');
  }
  store.set(s);
  emit();
  return s.user;
}

let refreshing = null;
/**
 * Renew the hour-long token. → true, or false when the server refused the session (you are now signed out).
 * Throws NETWORK / SERVER_ERROR when it couldn't tell: the session is kept for the next try, because the Home
 * Screen app has no emailed link to fall back on. Calls made at the same time share one request.
 */
function refresh() {
  refreshing ??= renew().finally(() => { refreshing = null; });
  return refreshing;
}
async function renew() {
  const s = store.get();
  if (!s?.refresh_token) { if (s) { store.set(null); emit(); } return false; }
  let r;
  try {
    r = await fetch(`${API}/auth/token?grant_type=refresh_token`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ refresh_token: s.refresh_token }),
    });
  } catch (e) { throw new ApiError('NETWORK', e?.message); }
  if (r.status === 400 || r.status === 401) { store.set(null); emit(); return false; }
  const d = r.ok ? await r.json().catch(() => null) : null;
  if (!d?.access_token) throw new ApiError('SERVER_ERROR', null, r.status);
  store.set({ ...s, access_token: d.access_token, refresh_token: d.refresh_token,
    expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600) });
  return true;
}

/**
 * A request_id for pub_book / own_booking_create: the same attempt (same `what`) keeps its id, so sending it again
 * after a lost reply returns the booking already made instead of making another.
 */
export function attemptIds() {
  let id = null;
  let last = null;
  return {
    for(what) {
      const key = JSON.stringify(what);
      if (key !== last) {
        last = key;
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40;
        b[8] = (b[8] & 0x3f) | 0x80;
        id = [...b].map((x) => x.toString(16).padStart(2, '0')).join('').replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-');
      }
      return id;
    },
    clear() { id = last = null; },
  };
}

// ───────────── sign in with an emailed link (cloud) ─────────────

// The address a code was just sent to, kept for as long as the code works: iOS often restarts the app while the
// owner is in Mail reading it, and it must reopen where they can type it.
const SENT_KEY = 'mamar-code-sent';
export function pendingCode() {
  try {
    const p = JSON.parse(localStorage.getItem(SENT_KEY) || 'null');
    return p && Date.now() - p.at < 60 * 60e3 ? p.email : null;
  } catch { return null; }
}
export function setPendingCode(email) {
  try { email ? localStorage.setItem(SENT_KEY, JSON.stringify({ email, at: Date.now() })) : localStorage.removeItem(SENT_KEY); } catch { /* private mode */ }
}

/**
 * Email a one-time sign-in link and 6-digit code (only addresses Mamar knows get one). Nobody sets a password.
 * The link works where the email is opened (Safari, a computer); the code is for the iPhone Home Screen app,
 * which iOS keeps apart from Safari, so the app signs in with verifyCode() instead.
 */
export async function sendMagicLink(email, returnPath) {
  const addr = String(email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(addr)) throw new ApiError('BAD_EMAIL');
  if (backend() === 'local') throw new ApiError('LOCAL_PASSWORD');
  if (!cloudReady()) throw new ApiError('NOT_CONFIGURED');
  const back = new URL(returnPath || location.pathname, location.origin).href;
  const r = await fetch(`${API}/auth/otp`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: addr, redirect_to: back }),
  });
  if (r.status === 429) throw new ApiError('LINK_LIMIT', null, 429);
  if (r.status === 502) throw new ApiError('EMAIL_FAILED', null, 502);
  if (!r.ok) throw new ApiError('SERVER_ERROR', await r.text().catch(() => null), r.status);
  setPendingCode(addr);
  return true;
}

/** Sign in with the 6-digit code from that email. Throws ApiError BAD_CODE (wrong or expired) or CODE_LIMIT. */
export async function verifyCode(email, code) {
  if (!cloudReady()) throw new ApiError('NOT_CONFIGURED');
  let r;
  try {
    r = await fetch(`${API}/auth/verify-code`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: String(email || '').trim().toLowerCase(), code: String(code || '') }),
    });
  } catch (e) { throw new ApiError('NETWORK', e?.message); }
  const d = await r.json().catch(() => null);
  if (!r.ok) throw toError(r.status, d);
  setPendingCode(null);
  store.set({ access_token: d.access_token, refresh_token: d.refresh_token,
    expires_at: d.expires_at || Math.floor(Date.now() / 1000) + (d.expires_in || 3600), user: d.user });
  emit();
  return d.user;
}

/** Set when the emailed link came back with an error (expired / already used). */
export let authRedirectError = null;

// The emailed link returns here as #access_token=…&refresh_token=…; store the session and clean the URL
// before any router reads the hash. Runs once, synchronously, when api.js is first imported. Only on the pages the
// link can return to: the booking widget loads this file on clients' own sites, whose logins may use the same words.
(function consumeAuthRedirect() {
  try {
    if (location.origin !== PLATFORM_ORIGIN || !/^\/(manage|admin|start)\//.test(location.pathname)) return;
    const hash = globalThis.location?.hash || '';
    if (!/(^#|&)(access_token|error_code)=/.test(hash)) return;
    const q = new URLSearchParams(hash.slice(1));
    if (q.get('error_code') || q.get('error')) {
      authRedirectError = q.get('error_code') || q.get('error');
    } else {
      const at = q.get('access_token');
      const claims = JSON.parse(atob(at.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
      store.set({ access_token: at, refresh_token: q.get('refresh_token'),
        expires_at: +q.get('expires_at') || Math.floor(Date.now() / 1000) + (+q.get('expires_in') || 3600),
        user: { id: claims.sub, email: claims.email } });
      setPendingCode(null);
    }
    history.replaceState(null, '', location.pathname + location.search);
  } catch { /* not a browser, or a malformed link */ }
})();

export function signOut() {
  const s = store.get();
  if (backend() === 'cloud' && s?.access_token && cloudReady()) {
    fetch(`${API}/auth/logout`, { method: 'POST', headers: { authorization: `Bearer ${s.access_token}` } }).catch(() => {});
  }
  store.set(null);
  emit();
}

export function currentUser() {
  const s = store.get();
  if (!s?.access_token) return null;
  if (backend() === 'local' && s.expires_at && s.expires_at < Date.now() / 1000) { store.set(null); return null; }
  return s.user || null;
}
export const accessToken = () => store.get()?.access_token || null;
export function onAuthChange(cb) { listeners.add(cb); return () => listeners.delete(cb); }

// ───────────── admin helpers ─────────────

/**
 * Create a login for an owner. Locally the dev server does it. On Cloudflare owners are invited by email
 * instead: rpc('adm_attach_owner', {business_id, email}), and their first email link signs them in.
 */
export async function adminCreateUser(email, password) {
  if (backend() !== 'local') throw new ApiError('USE_DASHBOARD');
  const r = await fetch(`${PLATFORM_ORIGIN}/api/admin/users`, {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken()}` },
    body: JSON.stringify({ email: toEmail(email), password }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(d.code || 'SERVER_ERROR', d.detail, r.status);
  return d;
}

/** Upload a logo; returns its public URL. */
export async function uploadLogo(file, businessId) {
  if (backend() === 'local') {
    const r = await fetch(`${PLATFORM_ORIGIN}/api/upload`, {
      method: 'POST', headers: { 'content-type': file.type, authorization: `Bearer ${accessToken()}` }, body: file,
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new ApiError(d.code || 'SERVER_ERROR', null, r.status);
    return new URL(d.url, PLATFORM_ORIGIN).href;
  }
  if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) throw new ApiError('BAD_INPUT');
  // The API checks the caller is an admin, then keeps the file and serves it at <API>/files/….
  const r = await fetch(`${API}/upload?business_id=${encodeURIComponent(businessId || '')}`, {
    method: 'POST', headers: { ...cloudHeaders(), 'content-type': file.type }, body: file,
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(d.code || 'UPLOAD_FAILED', null, r.status);
  return d.url;
}

const GH_KEY = 'mamar-gh-token';
export const githubToken = {
  get() { try { return localStorage.getItem(GH_KEY) || ''; } catch { return ''; } },
  set(v) { try { v ? localStorage.setItem(GH_KEY, v) : localStorage.removeItem(GH_KEY); } catch { /* private mode */ } },
};

/** Publish mamar.site/b/<slug>/index.html (link previews). Local: the dev server writes it. */
export async function publishLinkPage(slug, html) {
  if (backend() === 'local') {
    const r = await fetch(`${PLATFORM_ORIGIN}/api/admin/publish`, {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${accessToken()}` },
      body: JSON.stringify({ slug, html }),
    });
    if (!r.ok) throw new ApiError('PUBLISH_FAILED', null, r.status);
    return { ok: true };
  }
  const token = githubToken.get();
  if (!token) throw new ApiError('NO_GITHUB_TOKEN');
  const path = `b/${slug}/index.html`;
  const base = `https://api.github.com/repos/${GITHUB_REPO}/contents/${path}`;
  const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28' };
  const cur = await fetch(base, { headers });
  const sha = cur.ok ? (await cur.json()).sha : undefined;
  const content = btoa(String.fromCharCode(...new TextEncoder().encode(html)));
  const r = await fetch(base, {
    method: 'PUT', headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ message: `Booking link page for ${slug}`, content, ...(sha ? { sha } : {}) }),
  });
  if (!r.ok) throw new ApiError('PUBLISH_FAILED', await r.text(), r.status);
  return { ok: true };
}

// ───────────── local-only demo payment ─────────────

/** Stands in for Moyasar on the dev server. outcome: 'paid' | 'failed'. */
export async function demoPay(booking_id, token, outcome = 'paid') {
  if (backend() !== 'local') throw new ApiError('NOT_ALLOWED');
  const r = await fetch(`${PLATFORM_ORIGIN}/api/dev/pay`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ booking_id, token, outcome }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(d.code || 'SERVER_ERROR', null, r.status);
  return d;
}

/** Verify a real Moyasar payment through the API (cloud only). */
export async function verifyPayment(booking_id, token, moyasar_id) {
  const r = await fetch(`${API}/moyasar`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ booking_id, token, moyasar_id }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new ApiError(d.code || 'SERVER_ERROR', null, r.status);
  return d;
}

/**
 * Admin only: send one test email right now to the NOTIFY_EMAIL address.
 * Resolves { ok, to, from, id } or rejects with ApiError('EMAIL_FAILED', the email service's message).
 */
export async function sendTestEmail() {
  let r;
  if (backend() === 'local') {
    r = await fetch(`${PLATFORM_ORIGIN}/api/admin/test-email`, {
      method: 'POST', headers: { authorization: `Bearer ${accessToken()}` },
    });
  } else {
    r = await fetch(`${API}/test-email`, { method: 'POST', headers: cloudHeaders() });
  }
  const d = await r.json().catch(() => ({}));
  if (r.status === 403) throw new ApiError('NOT_ALLOWED', null, 403);
  if (!r.ok || !d.ok) throw new ApiError('EMAIL_FAILED', d.error || `HTTP ${r.status}`, r.status);
  return d;
}

/** Public VAPID key for Web Push (local server generates its own). */
export async function vapidPublicKey() {
  if (backend() === 'local') {
    const r = await fetch(`${PLATFORM_ORIGIN}/api/config`);
    return (await r.json()).vapid_public;
  }
  const r = await fetch(`${API}/vapid`);
  if (!r.ok) throw new ApiError('NOT_CONFIGURED', null, r.status);
  return (await r.json()).vapid_public;
}
