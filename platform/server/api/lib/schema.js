// Mamar API · the database schema (SQLite).
//
// The same SQL runs in three places: the Durable Object's database on Cloudflare (worker.js applies it
// whenever it changes), the local dev server and the tests (in memory). Every statement is re-runnable.
//
// Ground rules (carried over from the Postgres version):
//   · Money is integer halalas (1 SAR = 100).
//   · Instants are UTC ISO-8601 text with milliseconds, exactly Date#toISOString(): '2026-11-01T07:00:00.000Z'.
//     One format everywhere, so text comparison is time comparison.
//   · Days are 'YYYY-MM-DD' (Riyadh). Clock times inside a business day are minutes after local midnight.
//   · jsonb and arrays are JSON text; booleans are 0/1; a range [a, b) is two columns a_from / a_to.
//   · Defaults use built-in SQLite functions only, so rows written by hand with any SQLite tool work.
//   · Clients never read these tables: every call goes through the API (http.js), which owns the rules.

const NOW = `(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`;
const UUID = `(lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-'
  || substr('89ab', 1 + (abs(random()) % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))))`;

const TABLES = `
CREATE TABLE IF NOT EXISTS users (
  id         TEXT PRIMARY KEY,                     -- the sign-in user id (auth.js; filled on first call)
  email      TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT ${NOW},
  seen_at    TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS users_email_idx ON users(email);

CREATE TABLE IF NOT EXISTS admins (
  user_id    TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS businesses (
  id            TEXT PRIMARY KEY DEFAULT ${UUID},
  slug          TEXT NOT NULL UNIQUE,
  status        TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_payment','active','paused')),
  is_demo       INTEGER NOT NULL DEFAULT 0,
  kind          TEXT NOT NULL DEFAULT 'salon' CHECK (kind IN ('salon','carwash','activity','other')),
  name_ar       TEXT NOT NULL DEFAULT '',
  name_en       TEXT NOT NULL DEFAULT '',
  tagline_ar    TEXT NOT NULL DEFAULT '',
  tagline_en    TEXT NOT NULL DEFAULT '',
  phone         TEXT,
  address_ar    TEXT NOT NULL DEFAULT '',
  address_en    TEXT NOT NULL DEFAULT '',
  maps_url      TEXT,
  site_url      TEXT,
  instagram     TEXT,
  lat           REAL,
  lng           REAL,
  city          TEXT NOT NULL DEFAULT 'jeddah',
  langs         TEXT NOT NULL DEFAULT '["ar"]',
  look          TEXT NOT NULL DEFAULT 'standard' CHECK (look IN ('standard','custom')),
  theme         TEXT NOT NULL DEFAULT '{}',
  entitlements  TEXT NOT NULL DEFAULT '{}',
  settings      TEXT NOT NULL DEFAULT '{}',
  moyasar_pk    TEXT,
  request_id    TEXT,
  setup_halalas INTEGER,
  created_at    TEXT NOT NULL DEFAULT ${NOW},
  updated_at    TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS business_secrets (
  business_id TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  moyasar_sk  TEXT,
  updated_at  TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS members (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL,
  role        TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner','staff')),
  created_at  TEXT NOT NULL DEFAULT ${NOW},
  PRIMARY KEY (business_id, user_id)
);
CREATE INDEX IF NOT EXISTS members_user_idx ON members(user_id);

CREATE TABLE IF NOT EXISTS sections (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name_ar     TEXT NOT NULL DEFAULT '',
  name_en     TEXT NOT NULL DEFAULT '',
  audience    TEXT NOT NULL DEFAULT 'all' CHECK (audience IN ('all','men','women')),
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS sections_business_idx ON sections(business_id);

-- Weekly hours per section. A split shift is two rows; close_min > 1440 runs past midnight.
CREATE TABLE IF NOT EXISTS hours (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id  TEXT NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  weekday     INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),     -- 0 = Sunday
  open_min    INTEGER NOT NULL CHECK (open_min BETWEEN 0 AND 1439),
  close_min   INTEGER NOT NULL CHECK (close_min <= 2880),
  CHECK (close_min > open_min)
);
CREATE INDEX IF NOT EXISTS hours_section_idx ON hours(section_id, weekday);

CREATE TABLE IF NOT EXISTS special_hours (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES sections(id) ON DELETE CASCADE,
  from_date   TEXT NOT NULL,
  to_date     TEXT NOT NULL,
  ranges      TEXT NOT NULL DEFAULT '[]',
  label_ar    TEXT NOT NULL DEFAULT '',
  label_en    TEXT NOT NULL DEFAULT '',
  CHECK (to_date >= from_date)
);
CREATE INDEX IF NOT EXISTS special_hours_business_idx ON special_hours(business_id, from_date);

CREATE TABLE IF NOT EXISTS staff (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES sections(id) ON DELETE SET NULL,
  label_ar    TEXT NOT NULL DEFAULT '',
  label_en    TEXT NOT NULL DEFAULT '',
  services    TEXT,                                -- JSON array of service ids; NULL = every staff-mode service
  active      INTEGER NOT NULL DEFAULT 1,
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS staff_business_idx ON staff(business_id);

CREATE TABLE IF NOT EXISTS resources (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES sections(id) ON DELETE SET NULL,
  label_ar    TEXT NOT NULL DEFAULT '',
  label_en    TEXT NOT NULL DEFAULT '',
  capacity    INTEGER NOT NULL DEFAULT 1 CHECK (capacity BETWEEN 1 AND 500),
  active      INTEGER NOT NULL DEFAULT 1,
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS resources_business_idx ON resources(business_id);

CREATE TABLE IF NOT EXISTS categories (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES sections(id) ON DELETE SET NULL,
  name_ar     TEXT NOT NULL DEFAULT '',
  name_en     TEXT NOT NULL DEFAULT '',
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS categories_business_idx ON categories(business_id);

CREATE TABLE IF NOT EXISTS services (
  id            TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id   TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id    TEXT REFERENCES sections(id) ON DELETE SET NULL,
  category_id   TEXT REFERENCES categories(id) ON DELETE SET NULL,
  name_ar       TEXT NOT NULL DEFAULT '',
  name_en       TEXT NOT NULL DEFAULT '',
  desc_ar       TEXT NOT NULL DEFAULT '',
  desc_en       TEXT NOT NULL DEFAULT '',
  duration_min  INTEGER NOT NULL DEFAULT 30 CHECK (duration_min BETWEEN 5 AND 720),
  buffer_min    INTEGER NOT NULL DEFAULT 0 CHECK (buffer_min BETWEEN 0 AND 240),
  step_min      INTEGER NOT NULL DEFAULT 15 CHECK (step_min BETWEEN 5 AND 240),
  mode          TEXT NOT NULL DEFAULT 'staff' CHECK (mode IN ('staff','capacity')),
  resource_id   TEXT REFERENCES resources(id) ON DELETE SET NULL,
  max_qty       INTEGER NOT NULL DEFAULT 1 CHECK (max_qty BETWEEN 1 AND 50),
  per_person    INTEGER NOT NULL DEFAULT 0,
  price_halalas INTEGER NOT NULL DEFAULT 0 CHECK (price_halalas >= 0),
  price_from    INTEGER NOT NULL DEFAULT 0,
  location      TEXT NOT NULL DEFAULT 'shop' CHECK (location IN ('shop','mobile','both')),
  active        INTEGER NOT NULL DEFAULT 1,
  sort          INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT NOT NULL DEFAULT ${NOW},
  CHECK (mode = 'staff' OR resource_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS services_business_idx ON services(business_id, sort);

CREATE TABLE IF NOT EXISTS offers (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_ids TEXT,                                -- JSON array; NULL = every service
  kind        TEXT NOT NULL DEFAULT 'percent' CHECK (kind IN ('percent','amount','banner')),
  value       INTEGER NOT NULL DEFAULT 0 CHECK (value >= 0),
  title_ar    TEXT NOT NULL DEFAULT '',
  title_en    TEXT NOT NULL DEFAULT '',
  starts_at   TEXT,
  ends_at     TEXT,
  weekdays    TEXT,                                -- JSON array of 0..6
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT NOT NULL DEFAULT ${NOW},
  CHECK (kind <> 'percent' OR value BETWEEN 0 AND 90)
);
CREATE INDEX IF NOT EXISTS offers_business_idx ON offers(business_id);

-- Closed time [during_from, during_to). All target columns NULL = the whole business (or section).
CREATE TABLE IF NOT EXISTS blocks (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id  TEXT REFERENCES sections(id) ON DELETE CASCADE,
  staff_id    TEXT REFERENCES staff(id) ON DELETE CASCADE,
  resource_id TEXT REFERENCES resources(id) ON DELETE CASCADE,
  during_from TEXT NOT NULL,
  during_to   TEXT NOT NULL,
  reason      TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT ${NOW},
  CHECK (during_to > during_from)
);
CREATE INDEX IF NOT EXISTS blocks_business_idx ON blocks(business_id, during_from);

CREATE TABLE IF NOT EXISTS bookings (
  id               TEXT PRIMARY KEY DEFAULT ${UUID},
  ref              TEXT NOT NULL UNIQUE,
  business_id      TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  section_id       TEXT REFERENCES sections(id) ON DELETE SET NULL,
  service_id       TEXT REFERENCES services(id) ON DELETE SET NULL,
  staff_id         TEXT REFERENCES staff(id) ON DELETE SET NULL,
  resource_id      TEXT REFERENCES resources(id) ON DELETE SET NULL,
  qty              INTEGER NOT NULL DEFAULT 1 CHECK (qty BETWEEN 1 AND 100),
  starts_at        TEXT NOT NULL,
  ends_at          TEXT NOT NULL,
  busy_from        TEXT NOT NULL,                  -- [start, end + buffer + travel)
  busy_to          TEXT NOT NULL,
  status           TEXT NOT NULL DEFAULT 'confirmed'
                   CHECK (status IN ('pending_payment','confirmed','completed','no_show','cancelled','expired')),
  hold_until       TEXT,
  name             TEXT NOT NULL DEFAULT '',
  phone            TEXT,
  email            TEXT,
  note             TEXT,
  location         TEXT NOT NULL DEFAULT 'shop' CHECK (location IN ('shop','mobile')),
  lat              REAL,
  lng              REAL,
  address          TEXT,
  price_halalas    INTEGER NOT NULL DEFAULT 0,
  discount_halalas INTEGER NOT NULL DEFAULT 0,
  fee_halalas      INTEGER NOT NULL DEFAULT 0,
  total_halalas    INTEGER NOT NULL DEFAULT 0,
  due_now_halalas  INTEGER NOT NULL DEFAULT 0,
  paid_halalas     INTEGER NOT NULL DEFAULT 0,
  offer_id         TEXT,
  moyasar_id       TEXT UNIQUE,
  pay_flag         TEXT,
  token_hash       TEXT,                           -- sha256 hex of the manage token
  lang             TEXT NOT NULL DEFAULT 'ar',
  source           TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','embed','link','owner','walkin','admin')),
  service_name_ar  TEXT,
  service_name_en  TEXT,
  staff_label_ar   TEXT,
  staff_label_en   TEXT,
  cancelled_at     TEXT,
  cancel_reason    TEXT,
  created_at       TEXT NOT NULL DEFAULT ${NOW},
  updated_at       TEXT NOT NULL DEFAULT ${NOW},
  CHECK (ends_at > starts_at),
  CHECK (busy_to > busy_from)
);
CREATE INDEX IF NOT EXISTS bookings_business_time_idx ON bookings(business_id, starts_at);
CREATE INDEX IF NOT EXISTS bookings_staff_busy_idx ON bookings(staff_id, busy_from);
CREATE INDEX IF NOT EXISTS bookings_resource_busy_idx ON bookings(resource_id, busy_from);
CREATE INDEX IF NOT EXISTS bookings_phone_idx ON bookings(business_id, phone);
CREATE INDEX IF NOT EXISTS bookings_token_idx ON bookings(token_hash);

CREATE TABLE IF NOT EXISTS waitlist (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id  TEXT REFERENCES services(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,
  part        TEXT NOT NULL DEFAULT 'any' CHECK (part IN ('any','morning','afternoon','evening')),
  qty         INTEGER NOT NULL DEFAULT 1,
  name        TEXT NOT NULL DEFAULT '',
  phone       TEXT NOT NULL,
  status      TEXT NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','contacted','booked','removed')),
  created_at  TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS waitlist_business_idx ON waitlist(business_id, day);

-- Local adhan times ('HH:MM:SS') per city and day, filled a year at a time from platform/prayer.js.
CREATE TABLE IF NOT EXISTS prayer_times (
  city    TEXT NOT NULL,
  day     TEXT NOT NULL,
  fajr    TEXT NOT NULL,
  dhuhr   TEXT NOT NULL,
  asr     TEXT NOT NULL,
  maghrib TEXT NOT NULL,
  isha    TEXT NOT NULL,
  PRIMARY KEY (city, day)
);

-- The doorbell. A change here rings the live sockets (http.js); clients re-fetch through the API.
-- business_id = nil uuid is Ahmed's admin channel. No personal data ever lives here.
CREATE TABLE IF NOT EXISTS live_pings (
  business_id TEXT PRIMARY KEY,
  catalog_v   INTEGER NOT NULL DEFAULT 0,
  slots_v     INTEGER NOT NULL DEFAULT 0,
  admin_v     INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS price_items (
  key            TEXT PRIMARY KEY,
  grp            TEXT NOT NULL,
  label_ar       TEXT NOT NULL,
  label_en       TEXT NOT NULL,
  desc_ar        TEXT NOT NULL DEFAULT '',
  desc_en        TEXT NOT NULL DEFAULT '',
  amount_halalas INTEGER,                          -- NULL = custom quote
  per_unit       INTEGER NOT NULL DEFAULT 0,
  sort           INTEGER NOT NULL DEFAULT 0,
  active         INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS plans (
  code            TEXT PRIMARY KEY CHECK (code IN ('care','live')),
  name_ar         TEXT NOT NULL,
  name_en         TEXT NOT NULL,
  desc_ar         TEXT NOT NULL DEFAULT '',
  desc_en         TEXT NOT NULL DEFAULT '',
  monthly_halalas INTEGER NOT NULL,
  yearly_halalas  INTEGER NOT NULL,
  sort            INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS setup_requests (
  id            TEXT PRIMARY KEY DEFAULT ${UUID},
  ref           TEXT NOT NULL UNIQUE,
  status        TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('draft','new','reviewing','quoted','converted','declined')),
  source        TEXT NOT NULL DEFAULT 'web' CHECK (source IN ('web','assisted')),
  business_name TEXT NOT NULL DEFAULT '',
  contact_name  TEXT NOT NULL DEFAULT '',
  phone         TEXT,
  email         TEXT,
  lang          TEXT NOT NULL DEFAULT 'ar',
  answers       TEXT NOT NULL DEFAULT '{}',
  estimate      TEXT NOT NULL DEFAULT '{}',
  setup_halalas INTEGER NOT NULL DEFAULT 0,
  plan_code     TEXT,
  plan_interval TEXT,
  plan_halalas  INTEGER NOT NULL DEFAULT 0,
  business_id   TEXT REFERENCES businesses(id) ON DELETE SET NULL,
  note          TEXT NOT NULL DEFAULT '',
  created_at    TEXT NOT NULL DEFAULT ${NOW},
  updated_at    TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS setup_requests_status_idx ON setup_requests(status, created_at);

CREATE TABLE IF NOT EXISTS subscriptions (
  business_id        TEXT PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  plan_code          TEXT REFERENCES plans(code),
  interval           TEXT CHECK (interval IN ('monthly','yearly')),
  status             TEXT NOT NULL DEFAULT 'none' CHECK (status IN ('none','pending','active','past_due','cancelled')),
  requested_code     TEXT,
  requested_interval TEXT,
  requested_at       TEXT,
  period_end         TEXT,
  updated_at         TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id         TEXT PRIMARY KEY DEFAULT ${UUID},
  user_id    TEXT NOT NULL,
  endpoint   TEXT NOT NULL UNIQUE,
  keys       TEXT NOT NULL,                        -- JSON {p256dh, auth}
  lang       TEXT NOT NULL DEFAULT 'ar',
  ua         TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ${NOW},
  app        TEXT NOT NULL DEFAULT 'admin'         -- the app this device subscribed from: 'admin' | 'manage'
);

-- Everything Ahmed should hear about. The api function sends push + email after the call commits.
CREATE TABLE IF NOT EXISTS notifications (
  id         TEXT PRIMARY KEY DEFAULT ${UUID},
  kind       TEXT NOT NULL,
  title_ar   TEXT NOT NULL,
  title_en   TEXT NOT NULL,
  body_ar    TEXT NOT NULL DEFAULT '',
  body_en    TEXT NOT NULL DEFAULT '',
  url        TEXT NOT NULL DEFAULT '/admin/',
  ref_id     TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS notifications_created_idx ON notifications(created_at);

CREATE TABLE IF NOT EXISTS admin_emails (
  email      TEXT PRIMARY KEY CHECK (email = lower(email)),
  created_at TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS member_invites (
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  email       TEXT NOT NULL CHECK (email = lower(email)),
  created_at  TEXT NOT NULL DEFAULT ${NOW},
  PRIMARY KEY (business_id, email)
);

-- Keys the server generates for itself (VAPID for Web Push). Never typed by a person, never in the repo.
CREATE TABLE IF NOT EXISTS app_secrets (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT ${NOW}
);

CREATE TABLE IF NOT EXISTS chat_usage (
  day  TEXT NOT NULL,
  who  TEXT NOT NULL,                              -- visitor hash, or '*' for the site-wide total
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
);

CREATE TABLE IF NOT EXISTS chat_contacts (
  id          TEXT PRIMARY KEY DEFAULT ${UUID},
  name        TEXT NOT NULL,
  phone       TEXT NOT NULL,
  message     TEXT NOT NULL DEFAULT '',
  lang        TEXT NOT NULL DEFAULT 'ar',
  transcript  TEXT NOT NULL DEFAULT '[]',
  who         TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','done')),
  created_at  TEXT NOT NULL DEFAULT ${NOW},
  done_at     TEXT
);
CREATE INDEX IF NOT EXISTS chat_contacts_status_idx ON chat_contacts(status, created_at);

-- Sign-in by emailed link (api/auth.js). Only a hash of each token is kept.
CREATE TABLE IF NOT EXISTS auth_links (
  token_hash  TEXT PRIMARY KEY,
  email       TEXT NOT NULL,
  redirect_to TEXT NOT NULL,
  ip_hash     TEXT NOT NULL DEFAULT '',
  created_at  TEXT NOT NULL DEFAULT ${NOW},
  expires_at  TEXT NOT NULL,
  used_at     TEXT
);
CREATE INDEX IF NOT EXISTS auth_links_email_idx ON auth_links(email, created_at);
CREATE INDEX IF NOT EXISTS auth_links_ip_idx ON auth_links(ip_hash, created_at);

-- The 6-digit code in the same email as each link, for the iPhone Home Screen app: iOS opens emailed links in
-- Safari, whose storage the app doesn't share, so the app signs in with the code typed into it instead.
-- A code and its link are one sign-in: using either one uses up both (auth_links.used_at).
CREATE TABLE IF NOT EXISTS auth_codes (
  link_hash  TEXT PRIMARY KEY,                     -- auth_links.token_hash
  email      TEXT NOT NULL,
  code_hash  TEXT NOT NULL,
  tries      INTEGER NOT NULL DEFAULT 0,           -- wrong guesses so far
  created_at TEXT NOT NULL DEFAULT ${NOW}
);
CREATE INDEX IF NOT EXISTS auth_codes_email_idx ON auth_codes(email, created_at);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id           TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL,
  refresh_hash TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL DEFAULT ${NOW},
  expires_at   TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS auth_sessions_user_idx ON auth_sessions(user_id);

-- Uploaded logos, served at /files/<key>.
CREATE TABLE IF NOT EXISTS files (
  key        TEXT PRIMARY KEY,
  type       TEXT NOT NULL,
  body       BLOB NOT NULL,
  created_at TEXT NOT NULL DEFAULT ${NOW}
);

-- Uslub's assistant Shatha (shatha.js): messages per visitor hash, or '*' for the site, per Riyadh day.
CREATE TABLE IF NOT EXISTS shatha_usage (
  day  TEXT NOT NULL,
  who  TEXT NOT NULL,
  n    INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, who)
);

-- Sweatpants vs Dory (Ahmed's friendly-match page). Touches none of the booking tables.
CREATE TABLE IF NOT EXISTS bet_matches (
  slug       TEXT PRIMARY KEY,
  kickoff    TEXT,
  venue_ar   TEXT,
  venue_en   TEXT,
  status     TEXT NOT NULL DEFAULT 'upcoming' CHECK (status IN ('upcoming','live','full_time')),
  score_a    INTEGER CHECK (score_a BETWEEN 0 AND 99),
  score_b    INTEGER CHECK (score_b BETWEEN 0 AND 99),
  updated_at TEXT NOT NULL DEFAULT ${NOW}
);

-- Public forms, counted per caller (a hash of the address, never the address) by core.js limit(). Kept two days.
CREATE TABLE IF NOT EXISTS rate_hits (
  bucket TEXT NOT NULL,
  who    TEXT NOT NULL,
  at     TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rate_hits_idx ON rate_hits(bucket, who, at);
CREATE INDEX IF NOT EXISTS rate_hits_at_idx ON rate_hits(at);

-- What each booking request was answered, so a phone that lost the reply can ask again without booking twice.
-- The key is a hash of a random id only that phone knows. Kept one day.
CREATE TABLE IF NOT EXISTS booking_requests (
  id_hash    TEXT PRIMARY KEY,
  result     TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS booking_requests_at_idx ON booking_requests(created_at);

CREATE TABLE IF NOT EXISTS bet_votes (
  slug   TEXT NOT NULL REFERENCES bet_matches(slug) ON DELETE CASCADE,
  device TEXT NOT NULL,
  pick   TEXT NOT NULL CHECK (pick IN ('a','b')),
  who    TEXT,
  at     TEXT NOT NULL DEFAULT ${NOW},
  PRIMARY KEY (slug, device)
);
CREATE INDEX IF NOT EXISTS bet_votes_who ON bet_votes(slug, who);
INSERT OR IGNORE INTO bet_matches (slug) VALUES ('sweatpants-vs-dory');
`;

// One staff member can never hold two overlapping live bookings — the Postgres exclusion constraint,
// as triggers. The api's booking code checks first; these catch anything else (hand edits included).
const EXCLUSION = `
DROP TRIGGER IF EXISTS bookings_staff_excl_ins;
CREATE TRIGGER bookings_staff_excl_ins BEFORE INSERT ON bookings
WHEN NEW.staff_id IS NOT NULL AND NEW.status IN ('pending_payment','confirmed')
BEGIN
  SELECT RAISE(ABORT, 'EXCLUSION_VIOLATION') WHERE EXISTS (
    SELECT 1 FROM bookings b WHERE b.staff_id = NEW.staff_id AND b.status IN ('pending_payment','confirmed')
      AND b.busy_from < NEW.busy_to AND NEW.busy_from < b.busy_to);
END;
DROP TRIGGER IF EXISTS bookings_staff_excl_upd;
CREATE TRIGGER bookings_staff_excl_upd BEFORE UPDATE OF staff_id, status, busy_from, busy_to ON bookings
WHEN NEW.staff_id IS NOT NULL AND NEW.status IN ('pending_payment','confirmed')
BEGIN
  SELECT RAISE(ABORT, 'EXCLUSION_VIOLATION') WHERE EXISTS (
    SELECT 1 FROM bookings b WHERE b.id <> NEW.id AND b.staff_id = NEW.staff_id AND b.status IN ('pending_payment','confirmed')
      AND b.busy_from < NEW.busy_to AND NEW.busy_from < b.busy_to);
END;
`;

const ADMIN_BID = '00000000-0000-0000-0000-000000000000';

// live_pings upsert for one business id expression and one kind.
function bump(bidExpr, kind) {
  const c = kind === 'catalog' || kind === 'both' ? 1 : 0;
  const s = kind === 'slots' || kind === 'both' ? 1 : 0;
  const a = kind === 'admin' ? 1 : 0;
  return `INSERT INTO live_pings (business_id, catalog_v, slots_v, admin_v, updated_at) VALUES (${bidExpr}, ${c}, ${s}, ${a}, ${NOW})
    ON CONFLICT(business_id) DO UPDATE SET catalog_v = catalog_v + ${c}, slots_v = slots_v + ${s}, admin_v = admin_v + ${a},
    updated_at = excluded.updated_at;`;
}

function liveTriggers() {
  const out = [];
  const per = [['services', 'both'], ['offers', 'catalog'], ['categories', 'catalog'], ['sections', 'both'],
    ['staff', 'both'], ['resources', 'both'], ['hours', 'both'], ['special_hours', 'both'],
    ['blocks', 'slots'], ['bookings', 'slots'], ['waitlist', 'slots']];
  for (const [t, k] of per) {
    out.push(`DROP TRIGGER IF EXISTS ${t}_live_ins;
CREATE TRIGGER ${t}_live_ins AFTER INSERT ON ${t} BEGIN ${bump('NEW.business_id', k)} END;`);
    out.push(`DROP TRIGGER IF EXISTS ${t}_live_upd;
CREATE TRIGGER ${t}_live_upd AFTER UPDATE ON ${t} BEGIN ${bump('NEW.business_id', k)} END;`);
    out.push(`DROP TRIGGER IF EXISTS ${t}_live_del;
CREATE TRIGGER ${t}_live_del AFTER DELETE ON ${t} BEGIN ${bump('OLD.business_id', k)} END;`);
  }
  out.push(`DROP TRIGGER IF EXISTS businesses_live_ins;
CREATE TRIGGER businesses_live_ins AFTER INSERT ON businesses BEGIN ${bump('NEW.id', 'both')} END;`);
  out.push(`DROP TRIGGER IF EXISTS businesses_live_upd;
CREATE TRIGGER businesses_live_upd AFTER UPDATE ON businesses BEGIN ${bump('NEW.id', 'both')} END;`);
  for (const [t, ops] of [['notifications', ['INSERT']], ['setup_requests', ['INSERT', 'UPDATE', 'DELETE']]]) {
    for (const op of ops) {
      const n = `${t}_live_${op.slice(0, 3).toLowerCase()}`;
      out.push(`DROP TRIGGER IF EXISTS ${n};
CREATE TRIGGER ${n} AFTER ${op} ON ${t} BEGIN ${bump(`'${ADMIN_BID}'`, 'admin')} END;`);
    }
  }
  return out.join('\n');
}

// updated_at follows every change, unless the statement set it itself.
function touchTriggers() {
  return [['businesses', 'id'], ['bookings', 'id'], ['setup_requests', 'id'], ['subscriptions', 'business_id']]
    .map(([t, pk]) => `DROP TRIGGER IF EXISTS ${t}_touch;
CREATE TRIGGER ${t}_touch AFTER UPDATE ON ${t} WHEN NEW.updated_at IS OLD.updated_at
BEGIN UPDATE ${t} SET updated_at = ${NOW} WHERE ${pk} = NEW.${pk}; END;`).join('\n');
}

export const SCHEMA_SQL = [TABLES, EXCLUSION, liveTriggers(), touchTriggers()].join('\n');
export { ADMIN_BID };

/**
 * Columns added to tables that already exist in the live database. CREATE TABLE IF NOT EXISTS skips those, so a
 * new column goes in two places: its CREATE TABLE above (new databases) and one line here (the live one).
 * Each needs a constant default. Never remove a line: an old backup may still need it.
 */
export const ADDED_COLUMNS = [
  ['push_subscriptions', 'app', `TEXT NOT NULL DEFAULT 'admin'`],
];

/** Bring any database, new or old, to the current schema. Safe to run again; never deletes data. */
export function applySchema(db) {
  for (const [table, column, def] of ADDED_COLUMNS) {
    const have = db.all(`SELECT name FROM pragma_table_info('${table}')`, []).map((c) => c.name);
    if (have.length && !have.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${def}`);
  }
  db.exec(SCHEMA_SQL);
}

/**
 * How each non-text column is stored, so rows read from SQLite come back exactly as the Postgres
 * version returned them (booleans, parsed JSON) and imported rows go in the right shape.
 *   b = boolean (0/1)   j = JSON text   r = range split into <col>_from / <col>_to
 */
export const TYPES = {
  businesses: { is_demo: 'b', langs: 'j', theme: 'j', entitlements: 'j', settings: 'j' },
  special_hours: { ranges: 'j' },
  staff: { services: 'j', active: 'b' },
  resources: { active: 'b' },
  services: { per_person: 'b', price_from: 'b', active: 'b' },
  offers: { service_ids: 'j', weekdays: 'j', active: 'b' },
  blocks: { during: 'r' },
  bookings: { busy: 'r' },
  price_items: { per_unit: 'b', active: 'b' },
  setup_requests: { answers: 'j', estimate: 'j' },
  push_subscriptions: { keys: 'j' },
  chat_contacts: { transcript: 'j' },
};
