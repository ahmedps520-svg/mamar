// Mamar · the Durable Object SQLite driver for lib/db.js (Cloudflare). Like node:sqlite it is synchronous,
// and a Durable Object runs one piece of synchronous code at a time, so each API call is one transaction
// that nothing can interleave with: the same guarantee the booking code was written for.
export function doDb(storage) {
  const sql = storage.sql;
  const rows = (q, a) => sql.exec(q, ...a).toArray();
  let depth = 0;
  return {
    all: (q, a) => rows(q, a),
    get: (q, a) => rows(q, a)[0] ?? null,
    run(q, a) {
      rows(q, a);
      return { changes: sql.exec('SELECT changes() AS n').one().n };
    },
    exec: (q) => { sql.exec(q); },
    /** One transaction (BEGIN/COMMIT are not allowed in a Durable Object); a nested call joins the outer one. */
    tx(fn) {
      if (depth) return fn();
      depth++;
      try { return storage.transactionSync(fn); } finally { depth--; }
    },
  };
}
