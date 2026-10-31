// Mamar on ForgeBase · the SQLite connection and row conversions.
// node:sqlite is synchronous, so one API call runs start to finish inside one BEGIN IMMEDIATE
// transaction: nothing interleaves with it, which is what keeps two customers off the same chair.
import { DatabaseSync } from 'node:sqlite';
import { SCHEMA_SQL, TYPES } from './schema.js';

/** Open the database file (':memory:' for tests) and make sure the schema is in place. */
export function openDb(file, { schema = true } = {}) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA busy_timeout = 8000');
  db.exec('PRAGMA foreign_keys = ON');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode = WAL');
  if (schema) db.exec(SCHEMA_SQL);
  return db;
}

const cache = new WeakMap();
function stmt(db, sql) {
  let m = cache.get(db);
  if (!m) cache.set(db, (m = new Map()));
  let s = m.get(sql);
  if (!s) { s = db.prepare(sql); m.set(sql, s); }
  return s;
}

const args = (a) => a.map((v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v));
export const all = (db, sql, ...a) => stmt(db, sql).all(...args(a)).map(plain);
export const one = (db, sql, ...a) => { const r = stmt(db, sql).get(...args(a)); return r ? plain(r) : null; };
export const run = (db, sql, ...a) => stmt(db, sql).run(...args(a));
export const val = (db, sql, ...a) => { const r = stmt(db, sql).get(...args(a)); return r ? Object.values(r)[0] : null; };

// node:sqlite rows have a null prototype; make them ordinary objects.
const plain = (r) => Object.assign({}, r);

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
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
    throw e;
  }
}
