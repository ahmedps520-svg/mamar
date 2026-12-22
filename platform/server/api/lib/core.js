// Mamar API · helpers every API module shares (the JS twins of 001_core.sql's helpers).
//
// Every API function has the signature fn(c, p) → plain object:
//   c = { db, now, nowIso, uid, email, role, isService, local, after }   (built by backend.js per call)
//   p = the caller's arguments object (what was `p jsonb`)
// Errors: err('CODE', detail) — the clients translate the code.
import crypto from 'node:crypto';
import { one, val, insert, run } from './db.js';
import { ADMIN_BID } from './schema.js';

export { ADMIN_BID };

export class ApiError extends Error {
  constructor(code, detail = null, status = 400) {
    super(code);
    this.code = code;
    this.detail = detail;
    this.status = status;
  }
}

/** Raise a stable error code (message = code, detail = optional object). */
export function err(code, detail = null) {
  throw new ApiError(code, detail, 400);
}

// ───────────────────────── reading arguments ─────────────────────────

/** p ->> 'x': the text form of a JSON value (null stays null; objects become JSON text). */
export function txt(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
/** _uuid(): a valid uuid (normalised to lower-case, dashed) or null. */
export function uuid(v) {
  const s = txt(v);
  if (!s) return null;
  const t = s.trim().replace(/^\{|\}$/g, '');
  if (!UUID_RE.test(t)) return null;
  const h = t.replace(/-/g, '').toLowerCase();
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** _int(): an integer or the default (never throws). */
export function int(v, dflt) {
  const s = txt(v);
  if (s === null || s.trim() === '') return dflt;
  const t = s.trim();
  if (!/^[+-]?\d+$/.test(t)) return dflt;
  const n = Number(t);
  return n >= -2147483648 && n <= 2147483647 ? n : dflt;
}

/** (x)::int inside a coalesce — like int(), but an unparsable value also falls back. */
export const intOr = (v, dflt) => (v === null || v === undefined ? dflt : int(v, dflt));

/** (x)::boolean — Postgres' spellings; null/unknown → the default. */
export function bool(v, dflt = null) {
  if (v === null || v === undefined) return dflt;
  if (typeof v === 'boolean') return v;
  const s = String(v).trim().toLowerCase();
  if (['t', 'true', 'y', 'yes', 'on', '1'].includes(s)) return true;
  if (['f', 'false', 'n', 'no', 'off', '0'].includes(s)) return false;
  return dflt;
}

/** (x)::double precision — null passes; a value that isn't a number is BAD_INPUT. */
export function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  if (!Number.isFinite(n)) err('BAD_INPUT');
  return n;
}

/** A JSON value as an object ('{}' when it isn't one). */
export const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/** Characters, not UTF-16 units (Postgres length/left count characters). */
export const len = (s) => [...String(s ?? '')].length;
export const left = (s, n) => (s === null || s === undefined ? s : [...String(s)].slice(0, n).join(''));
export const btrim = (s) => String(s ?? '').trim();
/** nullif(btrim(coalesce(x,'')), '') */
export const blank = (v) => { const s = btrim(txt(v)); return s === '' ? null : s; };

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

// ───────────────────────── ids, references, tokens ─────────────────────────

export const newId = () => crypto.randomUUID();

/** Short human-readable reference, e.g. MB-7K3QXR (no 0/O/1/I/L). */
export function ref(prefix) {
  const alphabet = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(6);
  let r = '';
  for (let i = 0; i < 6; i++) r += alphabet[bytes[i] % 31];
  return `${prefix}-${r}`;
}

/** 64 hex chars of randomness. Only its sha256 is stored. */
export const token = () => crypto.randomBytes(32).toString('hex');
export const hash = (t) => crypto.createHash('sha256').update(String(t ?? ''), 'utf8').digest('hex');

// ───────────────────────── phones ─────────────────────────

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹';
/** Phone → E.164. Saudi mobiles in any common spelling → +9665XXXXXXXX. Others must start with + or 00. */
export function phone(raw) {
  const s = [...String(raw ?? '')].map((ch) => { const i = AR_DIGITS.indexOf(ch); return i < 0 ? ch : String(i % 10); }).join('');
  const intl = s.trim().startsWith('+') || s.trim().startsWith('00');
  let d = s.replace(/[^0-9]/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^9665[0-9]{8}$/.test(d)) return `+${d}`;
  if (/^05[0-9]{8}$/.test(d)) return `+966${d.slice(1)}`;
  if (/^5[0-9]{8}$/.test(d) && !intl) return `+966${d}`;
  if (intl && /^[1-9][0-9]{7,14}$/.test(d)) return `+${d}`;
  return null;
}

// ───────────────────────── time (Riyadh is UTC+3 all year) ─────────────────────────

const H3 = 3 * 3600e3;
export const MIN = 60e3;
export const DAY = 864e5;
export const iso = (ms) => (ms === null || ms === undefined ? null : new Date(ms).toISOString());
export const ms = (s) => (s === null || s === undefined ? null : Date.parse(s));

/** Riyadh calendar day of an instant. */
export const riyadhDay = (t) => new Date(t + H3).toISOString().slice(0, 10);
/** _today() */
export const today = (c) => riyadhDay(c.now);
/** _at(d, minutes): Riyadh wall clock → instant (ms). */
export const at = (d, minutes) => Date.parse(`${d}T00:00:00Z`) - H3 + minutes * MIN;
export const addDays = (d, n) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** extract(dow …): 0 = Sunday. */
export const dow = (d) => new Date(`${d}T00:00:00Z`).getUTCDay();
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

/** (x)::date — 'YYYY-MM-DD' (a longer timestamp is cut to its date) or null; invalid → BAD_INPUT. */
export function date(v, { required = false } = {}) {
  const s = txt(v);
  if (s === null || s === '') { if (required) err('BAD_INPUT'); return null; }
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s.trim());
  if (!m) err('BAD_INPUT');
  const d = `${m[1]}-${m[2]}-${m[3]}`;
  const t = new Date(`${d}T00:00:00Z`);
  if (Number.isNaN(t.getTime()) || t.toISOString().slice(0, 10) !== d) err('BAD_INPUT');
  return d;
}

/** (x)::timestamptz → ms, or null; invalid → BAD_INPUT. A time without a zone is read as UTC, like Supabase. */
export function instant(v) {
  const s = txt(v);
  if (s === null || s.trim() === '') return null;
  let t = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) t += 'T00:00:00Z';
  else if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t)) t = t.replace(' ', 'T') + 'Z';
  else t = t.replace(/^(\d{4}-\d{2}-\d{2}) /, '$1T').replace(/([+-]\d{2})$/, '$1:00');
  const n = Date.parse(t);
  if (Number.isNaN(n)) err('BAD_INPUT');
  return n;
}

// ───────────────────────── who is calling ─────────────────────────

export function isAdmin(c) {
  if (!c.uid) return false;
  if (c._admin === undefined) c._admin = !!val(c.db, 'SELECT 1 FROM admins WHERE user_id = ?', c.uid);
  return c._admin;
}

export function isMember(c, bid) {
  if (!c.uid || !bid) return false;
  return isAdmin(c) || !!val(c.db, 'SELECT 1 FROM members WHERE business_id = ? AND user_id = ?', bid, c.uid);
}

export function needMember(c, bid) {
  if (!bid || !isMember(c, bid)) err('NOT_ALLOWED');
}

export function needAdmin(c) {
  if (!isAdmin(c)) err('NOT_ALLOWED');
}

// ───────────────────────── businesses ─────────────────────────

/** A business row with its JSON columns parsed. */
export function business(c, id) {
  const b = one(c.db, 'SELECT * FROM businesses WHERE id = ?', id);
  return b ? bizOut(b) : null;
}

export function bizOut(b) {
  return {
    ...b,
    is_demo: !!b.is_demo,
    langs: parseJ(b.langs, ['ar']),
    theme: parseJ(b.theme, {}),
    entitlements: parseJ(b.entitlements, {}),
    settings: parseJ(b.settings, {}),
  };
}

const parseJ = (v, d) => {
  if (v === null || v === undefined) return d;
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch { return d; }
};

const at2 = (o, a, b) => (o && typeof o === 'object' && o[a] && typeof o[a] === 'object' ? o[a][b] : undefined);

/**
 * _cfg(): one place resolves entitlements × settings × defaults. The booking flow and every
 * check use it.
 */
export function cfg(c, b) {
  const e = obj(b.entitlements);
  const s = obj(b.settings);
  let payMode = txt(at2(s, 'payment', 'mode')) ?? 'shop';
  if (!bool(e.payments, false) || !['deposit', 'full'].includes(payMode)) payMode = 'shop';
  // No Moyasar keys yet → never ask a customer to pay. Locally, demo businesses keep the payment step
  // so the demo payment sheet can be shown.
  if (payMode !== 'shop' && b.moyasar_pk == null && !(b.is_demo && c.local)) payMode = 'shop';
  return {
    notice_min: Math.max(0, intOr(s.notice_min, 60)),
    horizon_days: Math.min(90, Math.max(1, intOr(s.horizon_days, 30))),
    staff_choice: bool(e.staff_choice, false) && bool(s.staff_choice, true),
    sections: bool(e.sections, false),
    hijri: bool(s.hijri, true),
    home: bool(e.home_service, false)
      ? { on: true, fee_halalas: Math.max(0, intOr(at2(s, 'home', 'fee_halalas'), 0)),
        travel_min: Math.max(0, intOr(at2(s, 'home', 'travel_min'), 30)) }
      : { on: false, fee_halalas: 0, travel_min: 0 },
    prayer: bool(e.prayer, false) && bool(at2(s, 'prayer', 'on'), true)
      ? { on: true,
        before_min: Math.max(0, intOr(at2(s, 'prayer', 'before_min'), 0)),
        after_min: Math.max(5, intOr(at2(s, 'prayer', 'after_min'), 25)),
        jumuah_min: Math.max(15, intOr(at2(s, 'prayer', 'jumuah_min'), 60)),
        fajr: bool(at2(s, 'prayer', 'fajr'), false) }
      : { on: false },
    payment: {
      mode: payMode,
      deposit_kind: txt(at2(s, 'payment', 'deposit_kind')) ?? 'percent',
      deposit_value: Math.max(0, intOr(at2(s, 'payment', 'deposit_value'), 20)),
      ready: b.moyasar_pk != null,
    },
    customer: { email: txt(at2(s, 'customer', 'email')) ?? 'off' },
    self_manage: bool(e.self_manage, false)
      ? { on: true, cutoff_hours: Math.max(0, intOr(at2(s, 'self_manage', 'cutoff_hours'), 3)) }
      : { on: false },
    waitlist: bool(e.waitlist, false),
    max_per_phone: Math.max(1, intOr(s.max_per_phone, 3)),
    hold_min: 15,
  };
}

// ───────────────────────── limits on public forms ─────────────────────────

/** One caller = one IPv4 address, or one IPv6 /64 (a phone or a home gets a whole /64). Only a hash is stored. */
export function callerHash(ip, salt = '') {
  if (!ip) return null;
  let who = String(ip).toLowerCase();
  if (who.includes(':') && !who.includes('.')) {
    const [a, b] = who.split('::');
    const head = a ? a.split(':') : [];
    const tail = b ? b.split(':') : [];
    const full = b === undefined ? head : [...head, ...Array(Math.max(0, 8 - head.length - tail.length)).fill('0'), ...tail];
    who = full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
  }
  return hash(`${salt}:${who}`);
}

/**
 * Allow `max` accepted calls per `windowMs` from this caller and refuse the rest. A refused call rolls back, so it
 * isn't counted. Calls with no address (the server itself, the local dev server) are not limited.
 */
export function limit(c, bucket, max, windowMs) {
  const who = callerHash(c.ip, 'limit');
  if (!who) return;
  if (val(c.db, 'SELECT count(*) FROM rate_hits WHERE bucket = ? AND who = ? AND at > ?', bucket, who, iso(c.now - windowMs)) >= max) {
    err('RATE_LIMITED');
  }
  run(c.db, 'DELETE FROM rate_hits WHERE at < ?', iso(c.now - 2 * DAY));
  run(c.db, 'INSERT INTO rate_hits (bucket, who, at) VALUES (?, ?, ?)', bucket, who, c.nowIso);
}

// ───────────────────────── live doorbell and notifications ─────────────────────────

/** _ping(): bump a version counter by hand (table triggers do it for ordinary writes). */
export function ping(c, bid, kind) {
  if (!bid) return;
  const k = (x) => (x ? 1 : 0);
  const cat = k(kind === 'catalog' || kind === 'both');
  const slo = k(kind === 'slots' || kind === 'both');
  const adm = k(kind === 'admin');
  run(c.db, `INSERT INTO live_pings (business_id, catalog_v, slots_v, admin_v, updated_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(business_id) DO UPDATE SET catalog_v = catalog_v + ?, slots_v = slots_v + ?, admin_v = admin_v + ?,
    updated_at = excluded.updated_at`, bid, cat, slo, adm, c.nowIso, cat, slo, adm);
}

/**
 * Insert a notification for Ahmed. A trigger rings the admin channel; push + email go out after the
 * call commits (backend.js runs c.after).
 */
export function notification(c, n) {
  const id = newId();
  insert(c.db, 'notifications', {
    id, kind: n.kind, title_ar: n.title_ar, title_en: n.title_en, body_ar: n.body_ar ?? '', body_en: n.body_en ?? '',
    url: n.url ?? '/admin/', ref_id: n.ref_id ?? null, created_at: c.nowIso,
  });
  c.after.push({ type: 'notify', id });
  return id;
}

/** Tell a business's own people, on their phones, once the call has committed. what: 'booked' | 'cancelled' | 'moved' */
export function ownerAlert(c, what, bookingId) {
  c.after.push({ type: 'owner', what, booking_id: bookingId });
}

/** Live counters for one business (the `live` block several reads include). */
export function liveOf(c, bid) {
  const lp = one(c.db, 'SELECT catalog_v, slots_v FROM live_pings WHERE business_id = ?', bid);
  return lp ? { catalog: lp.catalog_v, slots: lp.slots_v } : { catalog: 0, slots: 0 };
}
