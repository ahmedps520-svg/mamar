// Mamar on ForgeBase · load rows exported from the Postgres version (to_jsonb of each row) into SQLite.
// Used for the demo seed (seed/demo.json), the tests, and moving the live Supabase data across.
import { TYPES } from './schema.js';
import { all, run } from './db.js';

// Parents before children, so foreign keys hold while loading.
export const ORDER = [
  'admin_emails', 'admins', 'users', 'price_items', 'plans', 'businesses', 'business_secrets', 'members', 'member_invites',
  'sections', 'categories', 'resources', 'staff', 'services', 'hours', 'special_hours', 'offers', 'blocks', 'bookings',
  'waitlist', 'prayer_times', 'setup_requests', 'subscriptions', 'push_subscriptions', 'notifications', 'app_secrets',
  'chat_usage', 'chat_contacts', 'bet_matches', 'bet_votes', 'live_pings',
];

const TS_RE = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?([+-]\d{2}(:?\d{2})?|Z)?$/;

/** A Postgres timestamptz as text → '…Z' ISO with milliseconds. */
export function normTs(v) {
  if (typeof v !== 'string' || !TS_RE.test(v)) return v;
  let s = v.replace(' ', 'T');
  if (/[+-]\d{2}$/.test(s)) s += ':00';
  if (!/(Z|[+-]\d{2}:?\d{2})$/.test(s)) s += 'Z';
  const t = Date.parse(s);
  return Number.isNaN(t) ? v : new Date(t).toISOString();
}

/** '["2026-10-31 11:00:00+00","2026-10-31 12:00:00+00")' (or [a, b]) → [aIso, bIso]. */
export function parseRange(v) {
  if (Array.isArray(v)) return [normTs(v[0]), normTs(v[1])];
  const m = /^[[(]"?([^",]*)"?,"?([^")\]]*)"?[)\]]$/.exec(String(v || ''));
  if (!m) throw new Error(`bad range ${v}`);
  return [normTs(m[1]), normTs(m[2])];
}

/** One exported row → a row for the SQLite table (only columns the table has). */
export function toSqlite(table, row, cols) {
  const t = TYPES[table] || {};
  const out = {};
  for (const [k, v0] of Object.entries(row)) {
    const kind = t[k];
    if (kind === 'r') {
      const [a, b] = parseRange(v0);
      out[`${k}_from`] = a;
      out[`${k}_to`] = b;
      continue;
    }
    let v = v0;
    if (kind === 'b') v = v === null ? null : v ? 1 : 0;
    else if (kind === 'j') v = v === null ? null : JSON.stringify(v);
    else if (k === 'token_hash' && typeof v === 'string' && v.startsWith('\\x')) v = v.slice(2);
    else if (typeof v === 'boolean') v = v ? 1 : 0;
    else if (v !== null && typeof v === 'object') v = JSON.stringify(v);
    else v = normTs(v);
    out[k] = v;
  }
  return Object.fromEntries(Object.entries(out).filter(([k]) => cols.has(k)));
}

/**
 * Insert every table in `data` ({ table: [rows] }). Existing rows are kept (INSERT OR IGNORE), so a
 * re-run never wipes anything. Returns { table: inserted }.
 */
export function importData(db, data) {
  const counts = {};
  const names = [...ORDER, ...Object.keys(data).filter((k) => !ORDER.includes(k))];
  for (const table of names) {
    const rows = data[table];
    if (!Array.isArray(rows) || !rows.length) continue;
    const cols = new Set(all(db, `SELECT name FROM pragma_table_info('${table.replace(/'/g, "''")}')`).map((r) => r.name));
    if (!cols.size) continue;
    let n = 0;
    for (const r of rows) {
      const o = toSqlite(table, r, cols);
      const keys = Object.keys(o);
      if (!keys.length) continue;
      const res = run(db, `INSERT OR IGNORE INTO ${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`,
        ...keys.map((k) => o[k]));
      n += Number(res.changes) > 0 ? 1 : 0;
    }
    counts[table] = n;
  }
  return counts;
}
