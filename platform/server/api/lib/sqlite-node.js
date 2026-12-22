// Mamar · the node:sqlite driver for lib/db.js: the local dev server (mamar/dev) and the tests.
// On Cloudflare the same API code runs over the Durable Object's SQLite instead (lib/sqlite-do.js).
import { DatabaseSync } from 'node:sqlite';
import { applySchema } from './schema.js';

// node:sqlite rows have a null prototype; make them ordinary objects.
const plain = (r) => Object.assign({}, r);

/** Open the database file (':memory:' for tests) and make sure the schema is in place. */
export function openDb(file, { schema = true } = {}) {
  const raw = new DatabaseSync(file);
  raw.exec('PRAGMA busy_timeout = 8000');
  raw.exec('PRAGMA foreign_keys = ON');
  if (file !== ':memory:') raw.exec('PRAGMA journal_mode = WAL');

  const cache = new Map();
  const stmt = (sql) => {
    let s = cache.get(sql);
    if (!s) { s = raw.prepare(sql); cache.set(sql, s); }
    return s;
  };
  let depth = 0;
  const db = {
    raw,
    all: (sql, a) => stmt(sql).all(...a).map(plain),
    get: (sql, a) => { const r = stmt(sql).get(...a); return r ? plain(r) : null; },
    run: (sql, a) => { const r = stmt(sql).run(...a); return { changes: Number(r.changes) }; },
    exec: (sql) => raw.exec(sql),
    /** One write transaction; a nested call joins the outer one. */
    tx(fn) {
      if (depth) return fn();
      raw.exec('BEGIN IMMEDIATE');
      depth++;
      try {
        const r = fn();
        raw.exec('COMMIT');
        return r;
      } catch (e) {
        try { raw.exec('ROLLBACK'); } catch { /* already rolled back */ }
        throw e;
      } finally {
        depth--;
      }
    },
    close: () => raw.close(),
  };
  if (schema) applySchema(db);
  return db;
}
