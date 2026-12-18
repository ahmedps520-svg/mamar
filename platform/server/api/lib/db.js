// Mamar · SQL helpers and row conversions, the same for every SQLite engine.
// The API code never touches an engine itself: it calls these helpers on a `db` driver, which is
//   · lib/sqlite-node.js   node:sqlite, for the local dev server and the tests, or
//   · lib/sqlite-do.js     the Durable Object's own SQLite, on Cloudflare (worker.js).
// A driver is { all(sql, args), get(sql, args), run(sql, args) → { changes }, exec(sql), tx(fn) }.
// Both engines are synchronous, so one API call runs start to finish inside one transaction: nothing
// interleaves with it, which is what keeps two customers off the same chair.
import { TYPES } from './schema.js';

const args = (a) => a.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
export const all = (db, sql, ...a) => db.all(sql, args(a));
export const one = (db, sql, ...a) => db.get(sql, args(a));
export const run = (db, sql, ...a) => db.run(sql, args(a));
export const val = (db, sql, ...a) => { const r = db.get(sql, args(a)); return r ? Object.values(r)[0] : null; };

const parse = (v) => {
  if (v === null || v === undefined) return null;
  try { return JSON.parse(v); } catch { return v; }
};

/** A stored row → the shape the Postgres version returned (to_jsonb of the row). */
export function rowOut(table, r) {
  if (!r) return r;
  const t = TYPES[table];
  if (!t) return r;
  const o = { ...r };
  for (const [c, k] of Object.entries(t)) {
    if (k === 'b' && c in o) o[c] = o[c] === null ? null : !!o[c];
    else if (k === 'j' && c in o) o[c] = parse(o[c]);
    else if (k === 'r' && `${c}_from` in o) {
      o[c] = [o[`${c}_from`], o[`${c}_to`]];
      delete o[`${c}_from`];
      delete o[`${c}_to`];
    }
  }
  return o;
}

/** A JS value for a JSON column (arrays/objects → text, null stays null). */
export const j = (v) => (v === null || v === undefined ? null : JSON.stringify(v));

/** INSERT a row object (keys = column names). Returns nothing; use RETURNING-free reads after. */
export function insert(db, table, row, { orIgnore = false } = {}) {
  const cols = Object.keys(row);
  const sql = `INSERT ${orIgnore ? 'OR IGNORE ' : ''}INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  return run(db, sql, ...cols.map((c) => row[c]));
}

/** UPDATE table SET <patch> WHERE <whereSql>. */
export function update(db, table, patch, whereSql, ...whereArgs) {
  const cols = Object.keys(patch);
  if (!cols.length) return { changes: 0 };
  return run(db, `UPDATE ${table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE ${whereSql}`,
    ...cols.map((c) => patch[c]), ...whereArgs);
}

/** Run fn inside one write transaction. */
export const tx = (db, fn) => db.tx(fn);
