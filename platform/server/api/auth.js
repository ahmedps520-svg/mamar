// Mamar API · sign-in for owners and Ahmed: a one-time link by email, then a session. Replaces ForgeBase Auth
// and keeps its shape, so platform/api.js barely changed:
//   POST /auth/otp       { email, redirect_to }   emails a link and a 6-digit code, but only to someone Mamar
//                                                 knows (an admin address, an invited owner, or an existing member)
//   GET  /auth/verify?token=…                     → 302 to redirect_to#access_token=…&refresh_token=…&expires_at=…
//   POST /auth/verify-code { email, code }        → the same session as JSON (the iPhone Home Screen app, which
//                                                 can't receive the link: iOS opens it in Safari instead)
//   POST /auth/token?grant_type=refresh_token     { refresh_token } → a fresh access token
//   POST /auth/logout                             ends the session (Bearer access token)
// Access tokens are HS256 JWTs (1 hour) naming their session, so signing out takes effect at once. The
// signing key is made by the server itself on first use and kept in app_secrets: nobody types it.
import crypto from 'node:crypto';
import { one, run, val } from './lib/db.js';
import { ApiError, EMAIL_RE, hash, token, newId, callerHash } from './lib/core.js';

const ACCESS_SECONDS = 3600;
const SESSION_DAYS = 90;            // since the last refresh: an owner who opens the app now and then stays in
const LINK_MINUTES = 60;
const PER_EMAIL_HOUR = 5;
const PER_IP_HOUR = 20;
const CODE_TRIES = 5;               // wrong guesses that use up one code
const CODE_TRIES_DAY = 20;          // wrong guesses for one address in a day, across its codes (its links still work)
const ISS = 'mamar';

/** Where an emailed link may send people back to (anything else falls back to mamar.site). */
const RETURN_TO = [/^https:\/\/(www\.)?mamar\.site(\/|$)/, /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/];
export const DEFAULT_RETURN = 'https://mamar.site/';

const b64u = (buf) => Buffer.from(buf).toString('base64url');
const keys = new WeakMap();

function key(db) {
  let k = keys.get(db);
  if (k) return k;
  let row = one(db, `SELECT value FROM app_secrets WHERE key = 'auth'`);
  if (!row) {
    run(db, `INSERT OR IGNORE INTO app_secrets (key, value) VALUES ('auth', ?)`, crypto.randomBytes(32).toString('hex'));
    row = one(db, `SELECT value FROM app_secrets WHERE key = 'auth'`);
  }
  k = Buffer.from(row.value, 'hex');
  keys.set(db, k);
  return k;
}

const sign = (db, data) => crypto.createHmac('sha256', key(db)).update(data).digest('base64url');

function jwt(db, claims) {
  const head = b64u(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64u(JSON.stringify(claims));
  return `${head}.${body}.${sign(db, `${head}.${body}`)}`;
}

/** A JWT's claims if we signed it; null if it isn't one of ours (an old ForgeBase key, say). */
function readJwt(db, t) {
  const parts = String(t || '').split('.');
  if (parts.length !== 3) return null;
  let claims;
  try { claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')); } catch { return null; }
  if (claims?.iss !== ISS) return null;
  const want = Buffer.from(sign(db, `${parts[0]}.${parts[1]}`));
  const got = Buffer.from(parts[2]);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return { bad: true };
  return claims;
}

const isoIn = (now, ms) => new Date(now + ms).toISOString();

/** A new session for a user → what the browser stores (the same fields ForgeBase Auth returned). */
function issue(db, user, now) {
  const sid = newId();
  const refresh = token();
  run(db, 'INSERT INTO auth_sessions (id, user_id, refresh_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    sid, user.id, hash(refresh), isoIn(now, 0), isoIn(now, SESSION_DAYS * 864e5));
  return access(db, user, sid, refresh, now);
}

function access(db, user, sid, refresh, now) {
  const iat = Math.floor(now / 1000);
  const exp = iat + ACCESS_SECONDS;
  return {
    access_token: jwt(db, { iss: ISS, sub: user.id, email: user.email, sid, role: 'authenticated', iat, exp }),
    refresh_token: refresh, token_type: 'bearer', expires_in: ACCESS_SECONDS, expires_at: exp,
    user: { id: user.id, email: user.email },
  };
}

/**
 * Who is calling, from an Authorization header → { role: 'anon' } or { role: 'authenticated', sub, email }.
 * A token of ours that is expired, forged or signed out → 401, so the browser refreshes or signs in again.
 */
export function caller(db, header, now = Date.now()) {
  const t = /^Bearer\s+(.+)$/i.exec(header || '')?.[1];
  if (!t) return { role: 'anon' };
  const c = readJwt(db, t);
  if (!c) return { role: 'anon' };
  if (c.bad || !(c.exp > now / 1000) || !c.sid
    || !val(db, 'SELECT 1 FROM auth_sessions WHERE id = ? AND user_id = ? AND expires_at > ?', c.sid, c.sub, isoIn(now, 0))) {
    throw new ApiError('NOT_ALLOWED', 'session expired', 401);
  }
  return { role: 'authenticated', sub: c.sub, email: c.email };
}

/** Does Mamar know this address? Only these people are ever emailed a link. */
function known(db, email) {
  return !!val(db, `SELECT 1 FROM admin_emails WHERE email = ?1
    UNION ALL SELECT 1 FROM member_invites WHERE email = ?1
    UNION ALL SELECT 1 FROM users u WHERE u.email = ?1
      AND (EXISTS (SELECT 1 FROM members m WHERE m.user_id = u.id) OR EXISTS (SELECT 1 FROM admins a WHERE a.user_id = u.id))
    LIMIT 1`, email);
}

const codeHash = (email, code) => hash(`code:${email}:${code}`);

/**
 * Step 1: someone asks for a link. → { email, token, code } to email, or { email, token: null, code: null } when
 * the address isn't one Mamar knows (the caller says "sent" either way, so nobody can probe who has an account).
 */
export function requestLink(db, { email, redirectTo, ip }, now = Date.now()) {
  const addr = String(email || '').trim().toLowerCase();
  if (!EMAIL_RE.test(addr) || addr.length > 200) throw new ApiError('BAD_EMAIL', null, 400);
  const back = RETURN_TO.some((r) => r.test(String(redirectTo || ''))) ? String(redirectTo) : DEFAULT_RETURN;
  const ipHash = callerHash(ip, 'auth') ?? hash('auth:');
  const hourAgo = isoIn(now, -3600e3);
  if (val(db, 'SELECT count(*) FROM auth_links WHERE email = ? AND created_at > ?', addr, hourAgo) >= PER_EMAIL_HOUR
    || val(db, 'SELECT count(*) FROM auth_links WHERE ip_hash = ? AND created_at > ?', ipHash, hourAgo) >= PER_IP_HOUR) {
    throw new ApiError('RATE_LIMITED', null, 429);
  }
  run(db, 'DELETE FROM auth_links WHERE created_at < ?', isoIn(now, -2 * 864e5));
  run(db, 'DELETE FROM auth_codes WHERE created_at < ?', isoIn(now, -2 * 864e5));
  const ok = known(db, addr);
  const t = token();
  const code = String(crypto.randomInt(0, 1e6)).padStart(6, '0');
  // Unknown addresses are recorded too (never usable: expired at once), so they count toward the limits and
  // wrong codes for them behave exactly like wrong codes for a real account.
  run(db, 'INSERT INTO auth_links (token_hash, email, redirect_to, ip_hash, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
    hash(t), addr, back, ipHash, isoIn(now, 0), isoIn(now, ok ? LINK_MINUTES * 60e3 : 0));
  run(db, 'INSERT INTO auth_codes (link_hash, email, code_hash, created_at) VALUES (?, ?, ?, ?)',
    hash(t), addr, codeHash(addr, code), isoIn(now, 0));
  return { email: addr, token: ok ? t : null, code: ok ? code : null };
}

/** The address's user (made on first sign-in) and a new session for them. */
function signInAs(db, email, now) {
  let user = one(db, 'SELECT id, email FROM users WHERE email = ? ORDER BY created_at LIMIT 1', email);
  if (!user) {
    user = { id: newId(), email };
    run(db, 'INSERT INTO users (id, email, created_at, seen_at) VALUES (?, ?, ?, ?)', user.id, user.email, isoIn(now, 0), isoIn(now, 0));
  }
  return issue(db, user, now);
}

/** Step 2: the link is opened. → { redirect } with the session in the URL hash, or an #error_code. */
export function verifyLink(db, t, now = Date.now()) {
  const row = t ? one(db, 'SELECT * FROM auth_links WHERE token_hash = ?', hash(t)) : null;
  if (!row || row.used_at || row.expires_at <= isoIn(now, 0)) {
    const back = row?.redirect_to || DEFAULT_RETURN;
    return { redirect: `${back.split('#')[0]}#error=access_denied&error_code=otp_expired` };
  }
  run(db, 'UPDATE auth_links SET used_at = ? WHERE token_hash = ?', isoIn(now, 0), row.token_hash);
  const s = signInAs(db, row.email, now);
  const q = new URLSearchParams({ access_token: s.access_token, refresh_token: s.refresh_token, expires_in: String(s.expires_in),
    expires_at: String(s.expires_at), token_type: 'bearer', type: 'magiclink' });
  return { redirect: `${row.redirect_to.split('#')[0]}#${q}` };
}

/**
 * Step 2, typed instead: the code from the same email. Only the newest code for an address counts. Five wrong
 * guesses use it up, and twenty in a day stop codes for that address until the day is over (its links still
 * work). → { session } or { error: 'BAD_CODE' | 'CODE_LIMIT' }. Never throws, so a wrong guess still counts.
 */
export function verifyCode(db, { email, code }, now = Date.now()) {
  const addr = String(email || '').trim().toLowerCase();
  const digits = String(code ?? '').trim();
  if (!EMAIL_RE.test(addr) || !/^\d{6}$/.test(digits)) return { error: 'BAD_CODE' };
  if (val(db, 'SELECT coalesce(sum(tries), 0) FROM auth_codes WHERE email = ? AND created_at > ?', addr, isoIn(now, -864e5)) >= CODE_TRIES_DAY) {
    return { error: 'CODE_LIMIT' };
  }
  const row = one(db, `SELECT c.link_hash, c.code_hash, c.tries, l.expires_at, l.used_at FROM auth_codes c
    JOIN auth_links l ON l.token_hash = c.link_hash WHERE c.email = ? ORDER BY c.created_at DESC, c.rowid DESC LIMIT 1`, addr);
  if (!row) return { error: 'BAD_CODE' };
  if (row.tries >= CODE_TRIES) return { error: 'CODE_LIMIT' };
  const want = Buffer.from(row.code_hash);
  const got = Buffer.from(codeHash(addr, digits));
  const right = want.length === got.length && crypto.timingSafeEqual(want, got);
  if (!right || row.used_at || row.expires_at <= isoIn(now, 0)) {
    run(db, 'UPDATE auth_codes SET tries = tries + 1 WHERE link_hash = ?', row.link_hash);
    return { error: 'BAD_CODE' };
  }
  run(db, 'UPDATE auth_links SET used_at = ? WHERE token_hash = ?', isoIn(now, 0), row.link_hash);
  return { session: signInAs(db, addr, now) };
}

/** A new access token for a live session (the refresh token itself stays the same). */
export function refresh(db, refreshToken, now = Date.now()) {
  const s = refreshToken ? one(db, `SELECT s.id, s.expires_at, u.id AS user_id, u.email FROM auth_sessions s
    JOIN users u ON u.id = s.user_id WHERE s.refresh_hash = ?`, hash(refreshToken)) : null;
  if (!s || s.expires_at <= isoIn(now, 0)) throw new ApiError('NOT_ALLOWED', 'session expired', 401);
  run(db, 'UPDATE auth_sessions SET expires_at = ? WHERE id = ?', isoIn(now, SESSION_DAYS * 864e5), s.id);
  return access(db, { id: s.user_id, email: s.email }, s.id, refreshToken, now);
}

/** Sign out: the session ends, so its tokens stop working everywhere. */
export function logout(db, header) {
  const c = readJwt(db, /^Bearer\s+(.+)$/i.exec(header || '')?.[1]);
  if (c && !c.bad && c.sid) run(db, 'DELETE FROM auth_sessions WHERE id = ?', c.sid);
  run(db, 'DELETE FROM auth_sessions WHERE expires_at < ?', new Date().toISOString());
}
