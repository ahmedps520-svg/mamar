// Mamar on ForgeBase · one entry point for every API function.
//   const api = createBackend({ db })
//   const { result, after } = api.call('pub_slots', { service_id, day }, { role: 'anon' })
// Each call runs inside one write transaction (node:sqlite is synchronous, so calls never interleave).
// `after` lists work to do once the call has committed (push + email for new notifications).
import { tx, one, run, val, all } from './lib/db.js';
import { ApiError } from './lib/core.js';
import * as booking from './rpc/booking.js';
import * as owner from './rpc/owner.js';
import * as admin from './rpc/admin.js';
import * as chat from './rpc/chat.js';
import * as bet from './rpc/bet.js';

const NAME_RE = /^(pub|own|adm|svc)_[a-z0-9_]+$/;

export function registry() {
  const fns = {};
  for (const m of [booking, owner, admin, chat, bet]) {
    for (const [k, v] of Object.entries(m)) if (NAME_RE.test(k) && typeof v === 'function') fns[k] = v;
  }
  return fns;
}

/**
 * auth = { role: 'anon' | 'authenticated' | 'service_role', sub?, email? }
 * (ForgeBase gives custom roles too; anything signed in that is not service_role counts as a user.)
 */
export function createBackend({ db, local = false } = {}) {
  const fns = registry();

  /** meta = { ip }: the caller's address (only ever stored hashed). */
  function call(name, args = {}, auth = {}, meta = {}) {
    const fn = NAME_RE.test(name) ? fns[name] : null;
    if (!fn) throw new ApiError('NOT_FOUND', null, 404);
    const isService = auth.role === 'service_role';
    const uid = !isService && auth.sub ? String(auth.sub) : null;
    // Grants, as in 999_grants.sql: pub_ anyone · own_/adm_ signed-in users · svc_ the server only.
    if (name.startsWith('svc_') && !isService) throw new ApiError('NOT_ALLOWED', null, 403);
    if ((name.startsWith('own_') || name.startsWith('adm_')) && !uid && !isService) throw new ApiError('NOT_ALLOWED', null, 403);

    const now = Date.now();
    const c = {
      db, now, nowIso: new Date(now).toISOString(), uid, email: auth.email ? String(auth.email).toLowerCase() : null,
      role: auth.role || 'anon', isService, local, ip: meta.ip || null, after: [],
    };
    const p = args && typeof args === 'object' && !Array.isArray(args) ? args : {};
    try {
      const result = tx(db, () => {
        if (uid) claim(c);
        return fn(c, p);
      });
      return { result: result === undefined ? null : result, after: c.after };
    } catch (e) {
      throw toApiError(e);
    }
  }

  return { call, db, names: Object.keys(fns) };
}

/**
 * The first time a signed-in address calls the API (and on every call after, cheaply): remember the
 * user, make them an admin if their email is on admin_emails, and turn any invites into memberships.
 * This is what the auth.users trigger did on Supabase.
 */
function claim(c) {
  const seen = one(c.db, 'SELECT email FROM users WHERE id = ?', c.uid);
  if (!seen) run(c.db, 'INSERT INTO users (id, email, created_at, seen_at) VALUES (?, ?, ?, ?)', c.uid, c.email ?? '', c.nowIso, c.nowIso);
  else if (c.email && seen.email !== c.email) run(c.db, 'UPDATE users SET email = ? WHERE id = ?', c.email, c.uid);
  if (!c.email && seen?.email) c.email = seen.email;
  if (!c.email) return;
  if (val(c.db, 'SELECT 1 FROM admin_emails WHERE email = ?', c.email)) {
    run(c.db, 'INSERT OR IGNORE INTO admins (user_id, created_at) VALUES (?, ?)', c.uid, c.nowIso);
  }
  const inv = all(c.db, 'SELECT business_id FROM member_invites WHERE email = ?', c.email);
  for (const i of inv) {
    run(c.db, `INSERT OR IGNORE INTO members (business_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?)`, i.business_id, c.uid, c.nowIso);
  }
  if (inv.length) run(c.db, 'DELETE FROM member_invites WHERE email = ?', c.email);
}

export function toApiError(e) {
  if (e instanceof ApiError) return e;
  const msg = String(e?.message || e);
  if (/EXCLUSION_VIOLATION/.test(msg)) return new ApiError('SLOT_TAKEN', null, 400);
  if (/constraint failed/i.test(msg) || e?.code === 'ERR_SQLITE_ERROR' && /CHECK|NOT NULL|UNIQUE|FOREIGN KEY/.test(msg)) {
    return new ApiError('BAD_INPUT', msg, 400);
  }
  const err = new ApiError('SERVER_ERROR', msg, 500);
  err.cause = e;
  return err;
}
