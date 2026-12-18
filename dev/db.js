// Local database for Mamar: the same SQLite schema and the same API code that run on Cloudflare
// (platform/server/api), plus a password table for local sign-in. Used by server.js and the tests.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { openDb as openSqlite } from '../platform/server/api/lib/sqlite-node.js';
import { one, run, all } from '../platform/server/api/lib/db.js';
import { importData } from '../platform/server/api/lib/import.js';
import { createBackend, toApiError } from '../platform/server/api/backend.js';
import { ApiError } from '../platform/server/api/lib/core.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..');                        // mamar/
const SEED = path.join(ROOT, 'platform', 'server', 'seed', 'demo.json');

export { ApiError, toApiError };

/**
 * Open (or create) the database. file ':memory:' for tests. Returns
 * { sqlite (the lib/db.js driver), api, exec(sql), query(sql, params) → { rows }, close(), onAfter }.
 */
export async function openDb({ file = ':memory:', demo = true, log = () => {} } = {}) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = openSqlite(file);
  sqlite.exec(`CREATE TABLE IF NOT EXISTS dev_logins (
    user_id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, password TEXT NOT NULL)`);
  // The price sheet and plans are configuration (they came with the migrations on Postgres): always load them.
  const seed = JSON.parse(fs.readFileSync(SEED, 'utf8'));
  importData(sqlite, demo ? seed : { price_items: seed.price_items, plans: seed.plans });
  log(`db ready (${file}${demo ? ' + demo' : ''})`);
  return {
    sqlite,
    api: createBackend({ db: sqlite, local: true }),
    onAfter: null,
    exec: async (sql) => { sqlite.exec(sql); },
    query: async (sql, params = []) => ({ rows: all(sqlite, sql, ...params) }),
    close: async () => { sqlite.close(); },
  };
}

/** Call one API function as anon / a signed-in user / the server. ctx: { role, sub?, email? } */
export async function rpc(db, name, args = {}, ctx = {}) {
  const { result, after } = db.api.call(name, args, { role: ctx.role || 'anon', sub: ctx.sub, email: ctx.email });
  if (after.length && db.onAfter) await db.onAfter(after);
  return result;
}

// ───────────── local users (the stand-in for emailed sign-in links) ─────────────

export function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const key = crypto.scryptSync(String(pw), salt, 32);
  return `scrypt$${salt.toString('hex')}$${key.toString('hex')}`;
}

export function checkPassword(pw, stored) {
  if (!stored || !stored.startsWith('scrypt$')) return false;
  const [, saltHex, keyHex] = stored.split('$');
  const key = crypto.scryptSync(String(pw), Buffer.from(saltHex, 'hex'), 32);
  return crypto.timingSafeEqual(key, Buffer.from(keyHex, 'hex'));
}

export async function ensureUser(db, email, password, { admin = false, businesses = [] } = {}) {
  email = String(email).trim().toLowerCase();
  const s = db.sqlite;
  let id = one(s, 'SELECT user_id FROM dev_logins WHERE email = ?', email)?.user_id;
  if (!id) {
    id = crypto.randomUUID();
    run(s, 'INSERT INTO dev_logins (user_id, email, password) VALUES (?, ?, ?)', id, email, hashPassword(password));
  }
  run(s, 'INSERT OR IGNORE INTO users (id, email) VALUES (?, ?)', id, email);
  if (admin) run(s, 'INSERT OR IGNORE INTO admins (user_id) VALUES (?)', id);
  for (const slug of businesses) {
    run(s, `INSERT OR IGNORE INTO members (business_id, user_id) SELECT id, ? FROM businesses WHERE slug = ?`, id, slug);
  }
  return id;
}

export async function findUser(db, emailOrUsername) {
  let email = String(emailOrUsername || '').trim().toLowerCase();
  if (email && !email.includes('@')) email = `${email}@owners.mamar.site`;
  const r = one(db.sqlite, 'SELECT user_id AS id, email, password AS encrypted_password FROM dev_logins WHERE email = ?', email);
  return r || null;
}

export async function isAdmin(db, userId) {
  return !!one(db.sqlite, 'SELECT 1 AS x FROM admins WHERE user_id = ?', userId);
}

/** Fill prayer_times for `days` days from `fromISO` using platform/prayer.js. */
export async function seedPrayerTimes(db, { fromISO, days = 400, city = 'jeddah' } = {}) {
  const mod = await import(new URL('../platform/prayer.js', import.meta.url));
  const rows = mod.prayerYear(fromISO, days);
  const s = db.sqlite;
  s.tx(() => {
    for (const r of rows) {
      run(s, `INSERT INTO prayer_times (city, day, fajr, dhuhr, asr, maghrib, isha) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT (city, day) DO UPDATE SET fajr = excluded.fajr, dhuhr = excluded.dhuhr, asr = excluded.asr,
        maghrib = excluded.maghrib, isha = excluded.isha`, city, r.day, r.fajr, r.dhuhr, r.asr, r.maghrib, r.isha);
    }
  });
  return rows.length;
}
