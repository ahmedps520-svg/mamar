// Mamar on ForgeBase · set up (or update) the "Mamar" project. Safe to run again at any time: it never
// deletes data. Run it after changing anything in platform/forgebase/api/ to redeploy the function.
//
//   node platform/forgebase/setup.mjs                       set up / update, seed the demo businesses if empty
//   node platform/forgebase/setup.mjs --import export.json  also load rows exported from the old Supabase project
//
// Needs ForgeBase running and an MCP token ("Full control", Studio → Settings → AI assistants) saved in
// %LOCALAPPDATA%\mamar-forgebase\token.txt — the script reads it from there; nobody types it.
// What it does:
//   · creates the project "Mamar" (production mode) if it doesn't exist
//   · applies the schema (api/lib/schema.js) through the Studio, so every table shows up there
//   · read policy + Realtime on live_pings (the live doorbell) — every other table stays private
//   · a public "logos" bucket, CORS for any site (the booking embed runs on clients' own domains),
//     Site URL + redirect URLs for the email sign-in links
//   · an email API key stored as the secret EMAIL_API_KEY, plus MAMAR_DB / INTERNAL_URL for the function
//   · installs the function's npm packages and deploys the "api" edge function
//   · seeds the price sheet, plans, prayer times and (on an empty database) the demo businesses
//   · writes platform/forgebase/project.json (ref, public URL, anon key) for platform/config.js
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');                         // mamar/
const STUDIO = process.env.FORGEBASE_STUDIO_URL || 'http://localhost:7700';
const NAME = 'Mamar';
const TOKEN_FILE = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'mamar-forgebase', 'token.txt');
const PUBLIC_URL = process.env.MAMAR_PUBLIC_URL || 'https://api.forgebase.art';
const ADMIN_EMAILS = ['ahmedps520@gmail.com', 'contact@mamar.site'];
const argv = process.argv.slice(2);
const importFile = argv.includes('--import') ? argv[argv.indexOf('--import') + 1] : null;

if (!fs.existsSync(TOKEN_FILE)) {
  console.error(`No ForgeBase token at ${TOKEN_FILE}.\nCreate one in Studio → Settings → AI assistants (Full control) and paste it into that file.`);
  process.exit(2);
}
const TOKEN = fs.readFileSync(TOKEN_FILE, 'utf8').trim();

async function admin(method, p, body, { allow = [] } = {}) {
  const res = await fetch(`${STUDIO}/api${p}`, {
    method,
    headers: { 'content-type': 'application/json', 'x-forgebase-request': '1', authorization: `Bearer ${TOKEN}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = (data && (data.message || data.error)) || text;
    if (allow.some((a) => res.status === a || String(msg).toLowerCase().includes(String(a).toLowerCase()))) return { skipped: true, status: res.status, message: msg };
    throw new Error(`${method} ${p} -> ${res.status} ${msg}`);
  }
  return data;
}
const ok = (s, d = '') => console.log(`  ok   ${s}${d ? ` -> ${d}` : ''}`);

console.log(`Setting up "${NAME}" on ${STUDIO}\n`);
const status = await fetch(`${STUDIO}/api/admin/status`).then((r) => r.json()).catch(() => null);
if (!status) { console.error('ForgeBase is not running. Start it with the ForgeBase shortcut first.'); process.exit(2); }

/* ---------- the project ---------- */
let project = (await admin('GET', '/projects')).find((p) => p.name === NAME);
if (!project) {
  project = await admin('POST', '/projects', {
    name: NAME, mode: 'production',
    description: 'mamar.site: Mamar Booking (booking flow, owner and admin apps), the website assistant, and the Sweatpants vs Dory page.',
    auth: { enable_signup: true, require_email_confirmation: false, site_url: 'https://mamar.site' },
  });
  ok('project created', project.ref);
} else ok('project', project.ref);
const REF = project.ref;
if (project.status && project.status !== 'running') { await admin('POST', `/projects/${REF}/start`); ok('project started'); }

/* ---------- public address (the Cloudflare tunnel) ---------- */
// The system-wide public URL is shared with the PC's other projects, so setup leaves it alone; Mamar's own
// address reaches the function as the PUBLIC_URL variable below and the site through platform/config.js.
const sys = await admin('GET', '/system');
ok('public address', PUBLIC_URL);
const DATA_DIR = process.env.FORGEBASE_DATA_DIR || sys?.paths?.data_dir || sys?.data_dir || 'E:\\local database\\data';
const DB_FILE = path.join(DATA_DIR, 'projects', REF, 'databases', 'main.db');
const FN_DIR = path.join(DATA_DIR, 'projects', REF, 'functions');

/* ---------- settings ---------- */
await admin('PATCH', `/projects/${REF}/config/api`, { cors_origins: ['*'] });
ok('CORS', 'any origin (clients embed the booking on their own domains)');
const { authTemplate, AUTH_SUBJECT, AUTH_TEXT } = await import(pathToFileURL(path.join(ROOT, 'platform', 'email.js')).href);
const signInMail = { subject: AUTH_SUBJECT, body: AUTH_TEXT, html: authTemplate('{{link}}') };
const authCfg = (await admin('GET', `/projects/${REF}/config`)).auth || {};
await admin('PATCH', `/projects/${REF}/config/auth`, {
  site_url: 'https://mamar.site',
  additional_redirect_urls: ['https://mamar.site/*', 'https://www.mamar.site/*', 'http://localhost:5600/*', 'http://127.0.0.1:5600/*'],
  enable_signup: true,                 // the first email link creates the login; it has no access until invited
  require_email_confirmation: false,
  enable_magic_link: true,
  templates: { ...(authCfg.templates || {}), magic_link: signInMail, confirmation: signInMail },
});
ok('auth', 'email links in the Mamar design, Site URL https://mamar.site');

/* ---------- schema ---------- */
const { SCHEMA_SQL } = await import(pathToFileURL(path.join(HERE, 'api', 'lib', 'schema.js')).href);
const r = await admin('POST', `/projects/${REF}/databases/main/sql`, { sql: SCHEMA_SQL });
if (r.error) throw new Error(`schema: ${r.error.message || JSON.stringify(r.error)}`);
ok('schema', `${r.results.length} statements`);

const pols = await admin('GET', `/projects/${REF}/databases/main/policies`);
const havePol = (pols.policies || pols || []).some?.((x) => x.table_name === 'live_pings' && x.command === 'select');
if (!havePol) {
  await admin('POST', `/projects/${REF}/databases/main/policies`,
    { table_name: 'live_pings', name: 'Anyone can read the live counters', command: 'select', roles: ['public'], using_expr: 'true' });
}
ok('policy', 'live_pings readable by everyone (version counters only)');
await admin('PUT', `/projects/${REF}/realtime/tables/main/live_pings`, { enabled: true });
ok('realtime', 'live_pings');

/* ---------- storage ---------- */
await admin('POST', `/projects/${REF}/storage/buckets`, {
  id: 'logos', name: 'logos', public: true, file_size_limit: 2 * 1024 * 1024,
  allowed_mime_types: ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'],
}, { allow: ['exist', 409] });
ok('bucket', 'logos (public read; uploads go through the api function, admins only)');

/* ---------- environment for the function ---------- */
const env = await admin('GET', `/projects/${REF}/env`);
const has = (k) => (env.variables || env || []).some?.((e) => e.key === k);
await admin('PUT', `/projects/${REF}/env/MAMAR_DB`, { value: DB_FILE, is_secret: false, description: 'The api function opens this database directly (one transaction per call)' });
await admin('PUT', `/projects/${REF}/env/INTERNAL_URL`, { value: `http://127.0.0.1:${sys?.gateway?.port || 7701}/p/${REF}`, is_secret: false, description: 'How the api function reaches ForgeBase itself (email, storage)' });
if (!has('EMAIL_API_KEY')) {
  const key = await admin('POST', `/projects/${REF}/email/api-keys`, { name: 'Mamar api function (notifications)', scopes: ['send', 'read'] });
  await admin('PUT', `/projects/${REF}/env/EMAIL_API_KEY`, { value: key.secret, is_secret: true, description: 'The api function sends notification emails with it' });
  ok('env', 'EMAIL_API_KEY created');
}
for (const k of ['NOTIFY_EMAIL', 'FROM_EMAIL', 'ANTHROPIC_API_KEY']) if (!has(k)) console.log(`  todo ${k} is not set yet (Studio → Developer → Environment)`);
await admin('PUT', `/projects/${REF}/env/PUBLIC_URL`, { value: `${PUBLIC_URL}/p/${REF}`, is_secret: false, description: "The project's internet address (Cloudflare tunnel); used for logo links" });
ok('env', `MAMAR_DB, INTERNAL_URL, PUBLIC_URL`);

/* ---------- the function's packages ---------- */
fs.mkdirSync(FN_DIR, { recursive: true });
const pkgFile = path.join(FN_DIR, 'package.json');
const pkg = fs.existsSync(pkgFile) ? JSON.parse(fs.readFileSync(pkgFile, 'utf8')) : { name: 'mamar-functions', private: true, type: 'module', dependencies: {} };
const want = { 'web-push': '3.6.7', '@anthropic-ai/sdk': '0.135.0' };
if (Object.entries(want).some(([k, v]) => pkg.dependencies?.[k] !== v) || !fs.existsSync(path.join(FN_DIR, 'node_modules', 'web-push'))) {
  pkg.dependencies = { ...(pkg.dependencies || {}), ...want };
  fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2));
  execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--omit=dev', '--no-audit', '--no-fund'], { cwd: FN_DIR, stdio: 'inherit', shell: process.platform === 'win32' });
}
ok('packages', Object.keys(want).join(', '));

/* ---------- the api function ---------- */
const API_DIR = path.join(HERE, 'api');
const files = [];
(function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs);
    else if (/\.(m?js|json)$/.test(e.name)) files.push({ path: path.relative(API_DIR, abs).replace(/\\/g, '/'), content: fs.readFileSync(abs, 'utf8') });
  }
})(API_DIR);
// email.js in the repo re-exports platform/email.js; the deployed copy is the real file.
files.find((f) => f.path === 'email.js').content = fs.readFileSync(path.join(ROOT, 'platform', 'email.js'), 'utf8');
await admin('POST', `/projects/${REF}/functions`, { name: 'api', template: 'hello', language: 'js', verify_jwt: true, deploy: false,
  description: 'The whole Mamar backend: booking, owner and admin apps, the website assistant, the match page' }, { allow: ['exist', 409] });
await admin('PUT', `/projects/${REF}/functions/api/files`, { files, delete: ['index.ts'] })
  .catch(() => admin('PUT', `/projects/${REF}/functions/api/files`, { files }));
await admin('PATCH', `/projects/${REF}/functions/api`, { verify_jwt: true, timeout_ms: 60000, entry: 'index.js' }).catch(() => {});
const dep = await admin('POST', `/projects/${REF}/functions/api/deploy`);
ok('function api', `deployed v${dep?.version ?? dep?.function?.version ?? '?'} (${files.length} files)`);

/* ---------- data ---------- */
const { openDb, all } = await import(pathToFileURL(path.join(API_DIR, 'lib', 'db.js')).href);
const { importData } = await import(pathToFileURL(path.join(API_DIR, 'lib', 'import.js')).href);
const db = openDb(DB_FILE, { schema: false });
const empty = !all(db, 'SELECT 1 AS x FROM businesses LIMIT 1').length;
const seed = JSON.parse(fs.readFileSync(path.join(HERE, 'seed', 'demo.json'), 'utf8'));
db.exec('BEGIN IMMEDIATE');
try {
  if (importFile) {
    const counts = importData(db, JSON.parse(fs.readFileSync(path.resolve(importFile), 'utf8')));
    ok('imported', Object.entries(counts).map(([k, v]) => `${k}:${v}`).join(' ') || 'nothing new');
  }
  // price sheet + plans (never overwrites prices edited in the admin), demo businesses on a new database
  const base = { price_items: seed.price_items, plans: seed.plans };
  importData(db, empty && !importFile ? seed : base);
  for (const e of ADMIN_EMAILS) db.prepare('INSERT OR IGNORE INTO admin_emails (email) VALUES (?)').run(e);
  db.exec('COMMIT');
} catch (e) { db.exec('ROLLBACK'); throw e; }
ok('data', empty && !importFile ? 'demo businesses + price sheet' : 'price sheet checked');

const left = all(db, `SELECT max(day) AS d FROM prayer_times WHERE city = 'jeddah'`)[0]?.d;
const horizon = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
if (!left || left < horizon) {
  const { prayerYear } = await import(pathToFileURL(path.join(ROOT, 'platform', 'prayer.js')).href);
  const from = new Date(Date.now() + 3 * 3600e3 - 7 * 864e5).toISOString().slice(0, 10);
  const rows = prayerYear(from, 400);
  const st = db.prepare(`INSERT INTO prayer_times (city, day, fajr, dhuhr, asr, maghrib, isha) VALUES ('jeddah', ?, ?, ?, ?, ?, ?)
    ON CONFLICT (city, day) DO UPDATE SET fajr = excluded.fajr, dhuhr = excluded.dhuhr, asr = excluded.asr, maghrib = excluded.maghrib, isha = excluded.isha`);
  db.exec('BEGIN IMMEDIATE');
  for (const p of rows) st.run(p.day, p.fajr, p.dhuhr, p.asr, p.maghrib, p.isha);
  db.exec('COMMIT');
  ok('prayer times', `${rows.length} days from ${from}`);
} else ok('prayer times', `until ${left}`);
db.close();

/* ---------- what the browser needs (both values are public by design) ---------- */
const conn = await admin('GET', `/projects/${REF}/connection`);
const out = { ref: REF, url: `${PUBLIC_URL}/p/${REF}`, anon_key: conn.anon_key, local_url: conn.api_url };
fs.writeFileSync(path.join(HERE, 'project.json'), JSON.stringify(out, null, 2) + '\n');
ok('project.json', out.url);
const cfgFile = path.join(ROOT, 'platform', 'config.js');
const cfgSrc = fs.readFileSync(cfgFile, 'utf8')
  .replace(/export const FORGEBASE_URL = '[^']*';/, `export const FORGEBASE_URL = '${out.url}';`)
  .replace(/export const FORGEBASE_ANON_KEY = '[^']*';/, `export const FORGEBASE_ANON_KEY = '${out.anon_key}';`);
fs.writeFileSync(cfgFile, cfgSrc);
ok('platform/config.js', 'project URL + anon key');
console.log(`\nDone. Studio: ${STUDIO}/projects/${REF}`);
