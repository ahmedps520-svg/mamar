// Mamar on ForgeBase · selling Mamar and Ahmed's admin (was 004_admin.sql, plus the owner invites and
// server secrets of 006_invites.sql and the chat inbox of 008_chat_contact.sql).
//
// The price sheet and the configurator estimate, setup requests (the /start/ form and assisted drafts),
// turning a request into a working business, plans, prayer times, and the notifications Ahmed hears.
// Every adm_ function starts with needAdmin(); svc_ functions are reachable by the server only (backend.js).
import { all, one, val, run, insert, update, rowOut, j } from '../lib/db.js';
import {
  err, txt, uuid, int, bool, len, left, btrim, EMAIL_RE, newId, ref, phone, DAY, iso, today, at, addDays, date,
  daysBetween, needAdmin, business, cfg, ping, notification, liveOf, ADMIN_BID,
} from '../lib/core.js';
import { price } from './booking.js';

const HOUR = 3600e3;
const KINDS = ['salon', 'carwash', 'activity', 'other'];
const BIZ_STATUSES = ['draft', 'awaiting_payment', 'active', 'paused'];
const REQ_STATUSES = ['new', 'reviewing', 'quoted', 'converted', 'declined'];
const SUB_STATUSES = ['none', 'pending', 'active', 'past_due', 'cancelled'];
/** The Postgres CHECK on businesses.slug (SQLite does not carry it, so the code checks). */
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

// ───────────────────────── reading jsonb arguments ─────────────────────────

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
/** jsonb `o ? k` on an object: the key is there (even when its value is null). */
const has = (o, k) => isObj(o) && Object.prototype.hasOwnProperty.call(o, k);
/** jsonb `o -> k`: undefined = SQL NULL (no such key, or o is not an object); null = JSON null. */
const get = (o, k) => (has(o, k) ? o[k] : undefined);
const nullif = (v, x) => (v === x ? null : v);

/** jsonb::text, the way Postgres prints it (", " and ": " separators). */
function pgText(v) {
  if (v === null || v === undefined) return 'null';
  if (Array.isArray(v)) return `[${v.map(pgText).join(', ')}]`;
  if (typeof v === 'object') return `{${Object.keys(v).map((k) => `${JSON.stringify(k)}: ${pgText(v[k])}`).join(', ')}}`;
  return JSON.stringify(v);
}

/** `o ->> 'a'` / `o #>> '{a,b}'`: the text at a path, or null. */
function jt(o, ...keys) {
  let v = o;
  for (const k of keys) {
    if (!has(v, k)) return null;
    v = v[k];
  }
  return v === null ? null : typeof v === 'object' ? pgText(v) : String(v);
}

/** `r ->> i` on a jsonb array element (null for anything that is not an array). */
const idx = (r, i) => (Array.isArray(r) && i < r.length ? (r[i] === null ? null : typeof r[i] === 'object' ? pgText(r[i]) : String(r[i])) : null);

/** coalesce((a #>> path)::boolean, false) */
const flag = (a, ...keys) => bool(jt(a, ...keys), false);

/** jsonb_array_elements(coalesce(o -> k, '[]')): [] when absent; Postgres fails on anything but an array. */
function arrayArg(o, k) {
  const v = get(o, k);
  if (v === undefined) return [];
  if (!Array.isArray(v)) err('BAD_INPUT');
  return v;
}

/** (x)::int, strict: null passes, anything that is not an integer fails the call (as the cast did). */
function castInt(v) {
  if (v === null) return null;
  const n = int(v, undefined);
  if (n === undefined) err('BAD_INPUT');
  return n;
}

/** greatest(0, round(coalesce((v)::numeric, 0) * 100))::int — exact decimal maths, half away from zero. */
function halalas(v) {
  if (v === null) return 0;
  const s = String(v).trim();
  if (/^-inf(inity)?$/i.test(s)) return 0;
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(s);
  if (!m || (m[2] === '' && !m[3])) err('BAD_INPUT');                 // also NaN / Infinity: no integer for them
  if (m[1] === '-') return 0;
  const digits = `${m[2]}${m[3] ?? ''}`.replace(/^0+/, '') || '0';
  const scale = (m[3] ?? '').length - Number(m[4] ?? 0) - 2;          // value × 100 = digits × 10^-scale
  let n;
  if (digits === '0') n = 0n;
  else if (scale <= 0) {
    if (digits.length - scale > 12) err('BAD_INPUT');                  // far past int4
    n = BigInt(digits) * 10n ** BigInt(-scale);
  } else if (scale > digits.length + 1) n = 0n;
  else {
    const p = 10n ** BigInt(scale);
    const d = BigInt(digits);
    n = d / p + ((d % p) * 2n >= p ? 1n : 0n);
  }
  if (n > 2147483647n) err('BAD_INPUT');
  return Number(n);
}

/** (x)::time → Postgres' text form 'HH:MM:SS' (the client sends 'HH:MM'). */
function pgTime(v) {
  if (v === null) err('BAD_INPUT');
  const m = /^(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:\.(\d{1,6})\d*)?)?$/.exec(String(v).trim());
  if (!m) err('BAD_INPUT');
  const [h, mi, se] = [Number(m[1]), Number(m[2]), Number(m[3] ?? 0)];
  const f = (m[4] ?? '').replace(/0+$/, '');
  if (mi > 59 || se > 59 || h > 24 || (h === 24 && (mi || se || f))) err('BAD_INPUT');
  const p2 = (n) => String(n).padStart(2, '0');
  return `${p2(h)}:${p2(mi)}:${p2(se)}${f ? `.${f}` : ''}`;
}

/** _jmerge(): objects merge key by key, everything else is replaced by b. */
function jmerge(a, b) {
  if (isObj(a) && isObj(b)) {
    const out = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      out[k] = has(a, k) && has(b, k) ? jmerge(a[k], b[k]) : has(b, k) ? b[k] : a[k];
    }
    return out;
  }
  return b === undefined ? a : b;
}

/** A stored JSON column → its value (tolerant, like rowOut: a row edited by hand into bad JSON stays text). */
const parseJ = (s) => {
  if (s === null || s === undefined) return null;
  try { return JSON.parse(s); } catch { return s; }
};
const answersOf = (p) => (p.answers === undefined ? {} : p.answers);    // coalesce(p -> 'answers', '{}')
const contactOf = (p) => (p.contact === undefined ? {} : p.contact);

// ───────────────────────── money ─────────────────────────

/** _sar(): 5,799 SAR / ٥٬٧٩٩ ر.س (whole riyals, cut toward zero). */
function sar(h, lang = 'en') {
  const n = Math.trunc((h ?? 0) / 100);
  const s = `${n < 0 ? '-' : ''}${String(Math.abs(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
  if (lang === 'ar') return `${s.replace(/[0-9,]/g, (ch) => (ch === ',' ? '٬' : AR_DIGITS[ch]))} ر.س`;
  return `${s} SAR`;
}

// ───────────────────────── the configurator estimate ─────────────────────────
// Mirrors platform/estimate.js (estimate.test.mjs keeps them in step). answers: contract.js → SETUP_ANSWERS.

/**
 * _service_count(). SQL three-valued logic kept: with no `services` key at all (and services_later
 * not true) the count is null, exactly as jsonb_array_length(NULL) was.
 */
function serviceCount(a) {
  const arr = has(a, 'services') ? Array.isArray(a.services) : null;
  if (flag(a, 'services_later') || arr === false) return Math.max(0, int(jt(a, 'service_count'), 0));
  return arr ? a.services.length : null;
}

/** _estimate(): the price-sheet lines an answer set selects, the setup total and the chosen plan. */
function estimate(c, a) {
  const n = serviceCount(a);
  const br = Math.min(20, Math.max(1, int(jt(a, 'branches'), 1)));
  const code = nullif(jt(a, 'plan', 'code') ?? 'none', 'none');
  const interval = jt(a, 'plan', 'interval') === 'yearly' ? 'yearly' : 'monthly';
  const pay = jt(a, 'payment');
  const cust = jt(a, 'customer');

  const chosen = new Map([['base_standard', 1]]);
  const pick = (key, on, qty = 1) => { if (on) chosen.set(key, qty); };
  pick('look_custom', jt(a, 'look') === 'custom');
  pick('langs_both', jt(a, 'langs') === 'both');
  pick('staff_choice', flag(a, 'staff_choice'));
  pick('sections', flag(a, 'sections'));
  pick('home_service', flag(a, 'home_service'));
  pick('prayer', flag(a, 'prayer'));
  pick('hijri', flag(a, 'hijri'));
  pick('payments', pay === 'deposit' || pay === 'full');
  pick('customer_email', cust === 'name_phone_email');
  pick('customer_sms', cust === 'sms');
  pick('customer_accounts', cust === 'accounts');
  pick('self_manage', flag(a, 'extras', 'self_manage'));
  pick('waitlist', flag(a, 'extras', 'waitlist'));
  pick('services_16_40', n !== null && n >= 16 && n <= 40);
  pick('services_40_plus', n !== null && n > 40);
  pick('branch_extra', br > 1, br - 1);

  let total = 0;
  const lines = all(c.db, 'SELECT key, grp, label_ar, label_en, amount_halalas FROM price_items WHERE active = 1 ORDER BY sort, key')
    .filter((pi) => chosen.has(pi.key))
    .map((pi) => {
      const qty = chosen.get(pi.key);
      const quote = pi.amount_halalas === null;
      if (!quote) total += pi.amount_halalas * qty;
      return {
        key: pi.key, grp: pi.grp, label_ar: pi.label_ar, label_en: pi.label_en, qty,
        unit_halalas: pi.amount_halalas, amount_halalas: quote ? null : pi.amount_halalas * qty, quote,
      };
    });

  const pl = code === null ? null : one(c.db, 'SELECT * FROM plans WHERE code = ?', code);
  return {
    lines,
    setup_halalas: total,
    has_quote: lines.some((l) => l.quote),
    service_count: n,
    plan: pl
      ? {
        code: pl.code, interval, name_ar: pl.name_ar, name_en: pl.name_en,
        amount_halalas: interval === 'yearly' ? pl.yearly_halalas : pl.monthly_halalas,
        saving_halalas: interval === 'yearly' ? pl.monthly_halalas * 12 - pl.yearly_halalas : 0,
      }
      : { code: 'none', amount_halalas: 0 },
  };
}

export function pub_price_sheet(c) {
  return {
    items: all(c.db, `SELECT key, grp, label_ar, label_en, desc_ar, desc_en, amount_halalas, per_unit, sort
        FROM price_items WHERE active = 1 ORDER BY sort, key`).map((x) => ({ ...x, per_unit: !!x.per_unit })),
    plans: all(c.db, `SELECT code, name_ar, name_en, desc_ar, desc_en, monthly_halalas, yearly_halalas,
        monthly_halalas * 12 - yearly_halalas AS yearly_saving_halalas FROM plans ORDER BY sort`),
  };
}

// ───────────────────────── setup requests ─────────────────────────

/** _request_notification(): r = the stored request (answers parsed). */
function requestNotification(c, r) {
  const plan = r.plan_code === null ? null : one(c.db, 'SELECT name_ar, name_en FROM plans WHERE code = ?', r.plan_code);
  notification(c, {
    kind: 'setup_request',
    title_ar: `طلب جديد · ${nullif(jt(r.answers, 'business', 'name_ar'), '') ?? r.business_name} · ${sar(r.setup_halalas, 'ar')}`,
    title_en: `New request · ${nullif(jt(r.answers, 'business', 'name_en'), '') ?? r.business_name} · ${sar(r.setup_halalas, 'en')}`,
    body_ar: r.contact_name + (r.plan_code !== null ? ` · ${plan?.name_ar ?? ''}` : ''),
    body_en: r.contact_name + (r.plan_code !== null ? ` · ${plan?.name_en ?? ''} (${r.plan_interval})` : ''),
    url: `/admin/#/requests/${r.id}`,
    ref_id: r.id,
  });
}

/** _request_values(): the server's own estimate and the cleaned contact columns. */
function requestValues(c, a, contact) {
  return {
    estimate: estimate(c, a),
    business_name: left(btrim(nullif(jt(a, 'business', 'name_ar'), '') ?? nullif(jt(a, 'business', 'name_en'), '') ?? ''), 80),
    contact_name: left(btrim(jt(contact, 'name') ?? ''), 80),
    phone: phone(jt(contact, 'phone')),
    email: nullif(btrim(jt(contact, 'email') ?? '').toLowerCase(), ''),
  };
}

/** The setup_requests columns a request's answers decide (insert and draft update alike). */
function requestCols(a, v) {
  return {
    business_name: v.business_name, contact_name: v.contact_name, phone: v.phone, email: v.email,
    answers: JSON.stringify(a), estimate: JSON.stringify(v.estimate),
    setup_halalas: v.estimate.setup_halalas,
    plan_code: nullif(v.estimate.plan.code, 'none'),
    plan_interval: v.estimate.plan.interval ?? null,
    plan_halalas: v.estimate.plan.amount_halalas ?? 0,
  };
}

function newRequestRef(c) {
  let r;
  do { r = ref('SR'); } while (val(c.db, 'SELECT 1 FROM setup_requests WHERE ref = ?', r));
  return r;
}

const requestRow = (c, id) => rowOut('setup_requests', one(c.db, 'SELECT * FROM setup_requests WHERE id = ?', id));

/** The business finished /start/. The total the browser showed is ignored and recomputed here. */
export function pub_submit_setup(c, p) {
  const a = answersOf(p);
  if ((txt(p.website) ?? '') !== '') return { ref: ref('SR'), estimate: estimate(c, a) };
  if (len(pgText(a)) > 60000) err('BAD_INPUT');
  const v = requestValues(c, a, contactOf(p));
  if (len(v.business_name) < 2) err('BAD_NAME', { field: 'business' });
  if (len(v.contact_name) < 2) err('BAD_NAME', { field: 'contact' });
  if (v.phone === null) err('BAD_PHONE');
  if (val(c.db, 'SELECT count(*) FROM setup_requests WHERE phone = ? AND created_at > ?', v.phone, iso(c.now - DAY)) >= 3
    || val(c.db, `SELECT count(*) FROM setup_requests WHERE created_at > ? AND source = 'web'`, iso(c.now - HOUR)) >= 30) {
    err('RATE_LIMITED');
  }
  const id = newId();
  insert(c.db, 'setup_requests', {
    id, ref: newRequestRef(c), status: 'new', source: 'web', ...requestCols(a, v),
    lang: txt(p.lang) === 'en' ? 'en' : 'ar', created_at: c.nowIso, updated_at: c.nowIso,
  });
  const r = requestRow(c, id);
  requestNotification(c, r);
  return { id: r.id, ref: r.ref, estimate: r.estimate };
}

// ───────────────────────── request → business ─────────────────────────

/** _slugify() */
const slugify = (t) => (t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 36);

// Rough Arabic → Latin for booking links when a business only has an Arabic name (ورد → ward-ish).
const TRANSLIT = [
  ['ا', 'a'], ['أ', 'a'], ['إ', 'i'], ['آ', 'a'], ['ب', 'b'], ['ت', 't'], ['ث', 'th'], ['ج', 'j'], ['ح', 'h'], ['خ', 'kh'],
  ['د', 'd'], ['ذ', 'th'], ['ر', 'r'], ['ز', 'z'], ['س', 's'], ['ش', 'sh'], ['ص', 's'], ['ض', 'd'], ['ط', 't'], ['ظ', 'z'],
  ['ع', 'a'], ['غ', 'gh'], ['ف', 'f'], ['ق', 'q'], ['ك', 'k'], ['ل', 'l'], ['م', 'm'], ['ن', 'n'], ['ه', 'h'], ['ة', 'a'],
  ['و', 'w'], ['ي', 'y'], ['ى', 'a'], ['ء', ''], ['ئ', 'e'], ['ؤ', 'o'],
];

/** _translit(): drop the harakat and tatweel, then letter by letter in the table's order. */
function translit(t) {
  let r = (t ?? '').replace(/[\u064B-\u0652\u0640]/g, '');
  for (const [from, to] of TRANSLIT) r = r.split(from).join(to);
  return r;
}

/** _unique_slug() */
function uniqueSlug(c, want) {
  let base = slugify(want);
  if (len(base) < 3) base = `biz-${newId().replace(/-/g, '').slice(0, 6).toLowerCase()}`;
  let s = base;
  let i = 1;
  while (val(c.db, 'SELECT 1 FROM businesses WHERE slug = ?', s)) {
    i += 1;
    s = `${base}-${i}`;
  }
  return s;
}

// weekday (0 = Sunday) → [[open_min, close_min]]: Sat–Thu 10:00–22:00, Fri 16:00–23:00
const DEFAULT_HOURS = { 0: [[600, 1320]], 1: [[600, 1320]], 2: [[600, 1320]], 3: [[600, 1320]], 4: [[600, 1320]], 5: [[960, 1380]], 6: [[600, 1320]] };

/**
 * _business_from_answers(): a draft business with its sections, hours, chairs or capacity, services and
 * a subscription row, straight from the /start/ answers. Returns the new business id.
 */
function businessFromAnswers(c, a, contact, pSlug, requestId, setup) {
  const kind = KINDS.includes(jt(a, 'business', 'kind')) ? jt(a, 'business', 'kind') : 'salon';
  const langsAns = jt(a, 'langs');
  const langs = langsAns === 'both' ? ['ar', 'en'] : langsAns === 'en' ? ['en'] : ['ar'];
  const n = serviceCount(a);
  const staffN = Math.min(30, Math.max(1, int(jt(a, 'slots', 'staff_count'), 1)));
  const cap = Math.min(500, Math.max(1, int(jt(a, 'slots', 'capacity'), kind === 'activity' ? 8 : 2)));
  const code = nullif(jt(a, 'plan', 'code') ?? 'none', 'none');
  const modeAns = jt(a, 'slots', 'mode');
  const mode = modeAns === 'staff' || modeAns === 'capacity' ? modeAns
    : kind === 'carwash' || kind === 'activity' ? 'capacity' : 'staff';
  const nameAr = jt(a, 'business', 'name_ar');
  const nameEn = jt(a, 'business', 'name_en');
  const look = jt(a, 'look');
  const pay = jt(a, 'payment');

  const slug = uniqueSlug(c, nullif(pSlug, '') ?? nullif(slugify(nameEn), '') ?? nullif(slugify(translit(nameAr)), '') ?? 'biz');
  if (!SLUG_RE.test(slug)) err('BAD_INPUT');               // Postgres' CHECK on the slug refused it here

  const theme = {};
  if (look === 'custom') {
    theme.mode = jt(a, 'brand', 'mode') === 'dark' ? 'dark' : 'light';
    const accent = jt(a, 'brand', 'accent');
    if (accent !== null && /^#[0-9A-Fa-f]{6}$/.test(accent)) theme.accent = accent;   // jsonb_strip_nulls
  }
  // `x = 'y'` on a missing answer is NULL in SQL, and jsonb_build_object kept it as null.
  const eq = (v, x) => (v === null ? null : v === x);
  const entitlements = {
    langs_both: eq(langsAns, 'both'),
    staff_choice: flag(a, 'staff_choice'),
    sections: flag(a, 'sections'),
    home_service: flag(a, 'home_service'),
    prayer: flag(a, 'prayer'),
    payments: pay === null ? null : pay === 'deposit' || pay === 'full',
    self_manage: flag(a, 'extras', 'self_manage'),
    waitlist: flag(a, 'extras', 'waitlist'),
    custom_look: eq(look, 'custom'),
    max_services: n !== null && n > 40 ? 999 : n !== null && n > 15 ? 40 : 15,
  };
  const settings = {
    payment: { mode: pay === 'deposit' || pay === 'full' ? pay : 'shop', deposit_kind: 'percent', deposit_value: 25 },
    customer: { email: jt(a, 'customer') === 'name_phone_email' ? 'optional' : 'off' },
    hijri: bool(jt(a, 'hijri'), true),
    prayer: { on: true },
  };

  const bid = newId();
  insert(c.db, 'businesses', {
    id: bid, slug, status: 'draft', kind,
    name_ar: left(nullif(nameAr, '') ?? nameEn ?? '', 80),
    name_en: left(nullif(nameEn, '') ?? nameAr ?? '', 80),
    phone: phone(jt(contact, 'phone')),
    site_url: nullif(left(jt(a, 'business', 'site_url'), 300), ''),
    instagram: nullif(left(jt(a, 'business', 'instagram'), 60), ''),
    langs: j(langs), look: look === 'custom' ? 'custom' : 'standard', theme: j(theme),
    entitlements: j(entitlements), settings: j(settings),
    request_id: requestId, setup_halalas: setup, created_at: c.nowIso, updated_at: c.nowIso,
  });

  // sections
  const secs = [];
  const section = (name_ar, name_en, audience, sort) => {
    const id = newId();
    insert(c.db, 'sections', { id, business_id: bid, name_ar, name_en, audience, sort });
    secs.push(id);
  };
  if (flag(a, 'sections')) {
    section('قسم الرجال', 'Men', 'men', 0);
    section('قسم النساء', 'Women', 'women', 1);
  } else {
    section('الرئيسي', 'Main', 'all', 0);
  }

  // hours: {"0": [[600, 1320]], …}. Anything but an object → the default week. No `hours` key at all
  // left v_hours NULL in SQL (jsonb_typeof(NULL) <> 'object' is not true), so no hours: kept as it was.
  let hours = get(a, 'hours');
  if (hours !== undefined && !isObj(hours)) hours = DEFAULT_HOURS;
  if (hours !== undefined) {
    for (const sec of secs) {
      for (const [d, rng] of Object.entries(hours)) {
        if (!/^[0-6]$/.test(d) || !Array.isArray(rng)) continue;
        for (const r of rng) {
          // where (r->>0)::int between 0 and 1439 and (r->>1)::int > (r->>0)::int and (r->>1)::int <= 2880
          const o = castInt(idx(r, 0));
          const c1 = o === null ? null : o >= 0 && o <= 1439;
          if (c1 === false) continue;
          const cl = castInt(idx(r, 1));
          const c2 = o === null || cl === null ? null : cl > o;
          if (c2 === false || !c1 || !c2 || !(cl <= 2880)) continue;
          insert(c.db, 'hours', { business_id: bid, section_id: sec, weekday: Number(d), open_min: o, close_min: cl });
        }
      }
    }
  }

  // who or what limits a slot
  let res = null;
  if (mode === 'capacity') {
    res = newId();
    insert(c.db, 'resources', {
      id: res, business_id: bid,
      label_ar: kind === 'carwash' ? 'المغاسل' : kind === 'activity' ? 'المقاعد' : 'الأماكن',
      label_en: kind === 'carwash' ? 'Wash bays' : kind === 'activity' ? 'Seats' : 'Places',
      capacity: cap,
    });
  } else {
    for (let i = 1; i <= staffN; i++) {
      insert(c.db, 'staff', {
        id: newId(), business_id: bid,
        label_ar: (kind === 'salon' ? 'كرسي ' : 'فريق ') + String(i).replace(/[0-9]/g, (dg) => AR_DIGITS[dg]),
        label_en: (kind === 'salon' ? 'Chair ' : 'Team ') + i,
        sort: i,
      });
    }
  }

  // services (when the business typed them in)
  const list = get(a, 'services');
  if (!flag(a, 'services_later') && Array.isArray(list)) {
    list.forEach((s, k) => {
      insert(c.db, 'services', {
        id: newId(), business_id: bid,
        name_ar: left(nullif(jt(s, 'name_ar'), '') ?? jt(s, 'name') ?? jt(s, 'name_en') ?? '', 80),
        name_en: left(nullif(jt(s, 'name_en'), '') ?? jt(s, 'name') ?? jt(s, 'name_ar') ?? '', 80),
        duration_min: Math.min(720, Math.max(5, int(jt(s, 'duration_min'), 30))),
        price_halalas: halalas(jt(s, 'price_sar')),
        mode, resource_id: res,
        max_qty: mode === 'capacity'
          ? Math.min(50, Math.max(1, int(jt(s, 'max_qty'), null) ?? (kind === 'activity' ? Math.min(8, cap) : 1)))
          : 1,
        per_person: mode === 'capacity' && kind === 'activity',
        sort: k + 1,
        created_at: c.nowIso,
      });
    });
  }

  insert(c.db, 'subscriptions', {
    business_id: bid, plan_code: code,
    interval: code === null ? null : jt(a, 'plan', 'interval') === 'yearly' ? 'yearly' : 'monthly',
    status: code === null ? 'none' : 'pending',
    updated_at: c.nowIso,
  });
  return bid;
}

const slugOf = (c, bid) => (bid ? val(c.db, 'SELECT slug FROM businesses WHERE id = ?', bid) : null);

// ───────────────────────── admin: home and the request inbox ─────────────────────────

export function adm_overview(c) {
  needAdmin(c);
  const n = (sql, ...a) => val(c.db, sql, ...a);
  const t0 = today(c);
  return {
    requests: {
      new: n(`SELECT count(*) FROM setup_requests WHERE status = 'new'`),
      open: n(`SELECT count(*) FROM setup_requests WHERE status IN ('new','reviewing','quoted')`),
      drafts: n(`SELECT count(*) FROM setup_requests WHERE status = 'draft'`),
    },
    businesses: {
      active: n(`SELECT count(*) FROM businesses WHERE status = 'active' AND is_demo = 0`),
      awaiting_payment: n(`SELECT count(*) FROM businesses WHERE status = 'awaiting_payment'`),
      draft: n(`SELECT count(*) FROM businesses WHERE status = 'draft'`),
      demo: n('SELECT count(*) FROM businesses WHERE is_demo = 1'),
    },
    plans: {
      // demo businesses never count as revenue
      active: n(`SELECT count(*) FROM subscriptions s JOIN businesses b ON b.id = s.business_id
          WHERE s.status = 'active' AND b.is_demo = 0`),
      requested: n(`SELECT count(*) FROM subscriptions s JOIN businesses b ON b.id = s.business_id
          WHERE s.requested_code IS NOT NULL AND b.is_demo = 0`),
      mrr_halalas: n(`SELECT coalesce(sum(CASE WHEN s.interval = 'yearly' THEN pl.yearly_halalas / 12 ELSE pl.monthly_halalas END), 0)
          FROM subscriptions s JOIN plans pl ON pl.code = s.plan_code JOIN businesses b ON b.id = s.business_id
          WHERE s.status = 'active' AND b.is_demo = 0`),
    },
    bookings_today: n(`SELECT count(*) FROM bookings bk
        WHERE NOT EXISTS (SELECT 1 FROM businesses b WHERE b.id = bk.business_id AND b.is_demo = 1)
          AND status IN ('confirmed','completed','pending_payment') AND starts_at >= ? AND starts_at < ?`,
    iso(at(t0, 0)), iso(at(addDays(t0, 1), 0))),
    unread: n('SELECT count(*) FROM notifications WHERE read_at IS NULL'),
    // rowid breaks ties between notifications stamped in the same millisecond (Postgres had microseconds)
    notifications: all(c.db, 'SELECT * FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT 12'),
  };
}

export function adm_requests(c, p) {
  needAdmin(c);
  const st = txt(p.status);
  return {
    items: all(c.db, `SELECT * FROM setup_requests WHERE (? IS NULL AND status <> 'draft') OR status = ?
        ORDER BY created_at DESC, rowid DESC`, st, st)
      .map((r) => {
        const a = parseJ(r.answers);
        return {
          id: r.id, ref: r.ref, status: r.status, source: r.source, business_name: r.business_name,
          name_ar: jt(a, 'business', 'name_ar'), name_en: jt(a, 'business', 'name_en'), kind: jt(a, 'business', 'kind'),
          contact_name: r.contact_name, phone: r.phone, email: r.email,
          setup_halalas: r.setup_halalas, plan_code: r.plan_code, plan_interval: r.plan_interval,
          plan_halalas: r.plan_halalas, business_id: r.business_id, created_at: r.created_at, updated_at: r.updated_at,
        };
      }),
  };
}

export function adm_request(c, p) {
  needAdmin(c);
  const r = one(c.db, 'SELECT * FROM setup_requests WHERE id = ?', uuid(p.id));
  if (!r) err('NOT_FOUND');
  return rowOut('setup_requests', r);
}

export function adm_request_update(c, p) {
  needAdmin(c);
  const st = txt(p.status);
  if (st !== null && !REQ_STATUSES.includes(st)) err('BAD_INPUT');
  const id = uuid(p.id);
  // A null note breaks the NOT NULL column, as it did in Postgres.
  const r = run(c.db, `UPDATE setup_requests SET status = coalesce(?, status),
      note = CASE WHEN ? THEN ? ELSE note END, updated_at = ? WHERE id = ?`,
  st, has(p, 'note'), left(txt(p.note), 4000), c.nowIso, id);
  if (!Number(r.changes)) err('NOT_FOUND');
  return requestRow(c, id);
}

export function adm_request_delete(c, p) {
  needAdmin(c);
  const r = run(c.db, 'DELETE FROM setup_requests WHERE id = ? AND business_id IS NULL', uuid(p.id));
  return { ok: Number(r.changes) > 0 };
}

/** Assisted mode: Ahmed fills /start/ for a client. Drafts survive across devices. */
export function adm_draft_save(c, p) {
  needAdmin(c);
  const a = answersOf(p);
  const v = requestValues(c, a, contactOf(p));
  const lang = txt(p.lang) === 'en' ? 'en' : 'ar';
  let id = uuid(p.id);
  if (id !== null && val(c.db, `SELECT 1 FROM setup_requests WHERE id = ? AND status = 'draft'`, id)) {
    update(c.db, 'setup_requests', { ...requestCols(a, v), lang, updated_at: c.nowIso }, 'id = ?', id);
  } else {
    id = newId();
    insert(c.db, 'setup_requests', {
      id, ref: newRequestRef(c), status: 'draft', source: 'assisted', ...requestCols(a, v),
      lang, created_at: c.nowIso, updated_at: c.nowIso,
    });
  }
  const r = requestRow(c, id);
  return { id: r.id, ref: r.ref, estimate: r.estimate, updated_at: r.updated_at };
}

/** Finish assisted mode: save as a request, and optionally create the business straight away. */
export function adm_submit_assisted(c, p) {
  needAdmin(c);
  const saved = adm_draft_save(c, p);
  update(c.db, 'setup_requests', { status: 'new', updated_at: c.nowIso }, 'id = ?', saved.id);
  let r = requestRow(c, saved.id);
  if (len(r.business_name) < 2) err('BAD_NAME');
  let bid = null;
  if (bool(p.create, false)) {
    bid = businessFromAnswers(c, r.answers, { phone: r.phone }, txt(p.slug), r.id, r.setup_halalas);
    update(c.db, 'setup_requests', { status: 'converted', business_id: bid, updated_at: c.nowIso }, 'id = ?', r.id);
    r = requestRow(c, r.id);
  }
  return { request_id: r.id, ref: r.ref, business_id: bid, slug: slugOf(c, bid), estimate: r.estimate };
}

export function adm_business_create(c, p) {
  needAdmin(c);
  const r = requestRow(c, uuid(p.request_id));
  if (!r) err('NOT_FOUND');
  if (r.business_id !== null) return { business_id: r.business_id, slug: slugOf(c, r.business_id), existing: true };
  const bid = businessFromAnswers(c, r.answers, { phone: r.phone }, txt(p.slug), r.id, r.setup_halalas);
  update(c.db, 'setup_requests', { status: 'converted', business_id: bid, updated_at: c.nowIso }, 'id = ?', r.id);
  return { business_id: bid, slug: slugOf(c, bid) };
}

// ───────────────────────── admin: businesses ─────────────────────────

export function adm_businesses(c) {
  needAdmin(c);
  return {
    items: all(c.db, `SELECT b.*, s.plan_code AS s_code, s.interval AS s_interval, s.status AS s_status,
          s.requested_code AS s_req, s.requested_interval AS s_req_interval,
          (SELECT count(*) FROM members m WHERE m.business_id = b.id) AS owners,
          (SELECT count(*) FROM bookings x WHERE x.business_id = b.id
             AND x.status IN ('pending_payment','confirmed') AND x.starts_at >= ?) AS upcoming
        FROM businesses b LEFT JOIN subscriptions s ON s.business_id = b.id
        ORDER BY b.is_demo, b.created_at DESC`, c.nowIso)
      .map((b) => ({
        id: b.id, slug: b.slug, status: b.status, is_demo: !!b.is_demo, kind: b.kind,
        name_ar: b.name_ar, name_en: b.name_en, look: b.look, langs: parseJ(b.langs),
        setup_halalas: b.setup_halalas, created_at: b.created_at,
        plan_code: b.s_code, plan_interval: b.s_interval, plan_status: b.s_status,
        plan_requested: b.s_req, plan_requested_interval: b.s_req_interval,
        owners: b.owners, upcoming: b.upcoming,
      })),
  };
}

/** _booking_row() (003): one booking as the owner and admin apps list it. */
function bookingRow(bk) {
  return {
    id: bk.id, ref: bk.ref, status: bk.status, starts_at: bk.starts_at, ends_at: bk.ends_at,
    busy_until: bk.busy_to, hold_until: bk.hold_until,
    section_id: bk.section_id, service_id: bk.service_id, staff_id: bk.staff_id, resource_id: bk.resource_id,
    qty: bk.qty, service_name_ar: bk.service_name_ar, service_name_en: bk.service_name_en,
    staff_label_ar: bk.staff_label_ar, staff_label_en: bk.staff_label_en,
    name: bk.name, phone: bk.phone, email: bk.email, note: bk.note,
    location: bk.location, address: bk.address, lat: bk.lat, lng: bk.lng,
    price_halalas: bk.price_halalas, discount_halalas: bk.discount_halalas, fee_halalas: bk.fee_halalas,
    total_halalas: bk.total_halalas, due_now_halalas: bk.due_now_halalas, paid_halalas: bk.paid_halalas,
    pay_flag: bk.pay_flag, source: bk.source, lang: bk.lang, created_at: bk.created_at,
    cancel_reason: bk.cancel_reason,
  };
}

/**
 * own_overview() (003) for one business, which adm_business extends. A private copy: rpc/owner.js is
 * written separately and this module may not import it. Keep the two in step.
 */
function ownerOverview(c, b) {
  const cf = cfg(c, b);
  const t0 = today(c);
  const rows = (table, sql, ...a) => all(c.db, sql, b.id, ...a).map((r) => rowOut(table, r));
  const n = (sql, ...a) => val(c.db, sql, b.id, ...a);
  const sub = one(c.db, 'SELECT * FROM subscriptions WHERE business_id = ?', b.id);
  return {
    business: {
      id: b.id, slug: b.slug, status: b.status, is_demo: b.is_demo, kind: b.kind,
      name_ar: b.name_ar, name_en: b.name_en, tagline_ar: b.tagline_ar, tagline_en: b.tagline_en,
      phone: b.phone, address_ar: b.address_ar, address_en: b.address_en, maps_url: b.maps_url,
      site_url: b.site_url, instagram: b.instagram, lat: b.lat, lng: b.lng, city: b.city,
      langs: b.langs, look: b.look, theme: b.theme,
      entitlements: b.entitlements, settings: b.settings, moyasar_ready: b.moyasar_pk != null,
      setup_halalas: b.setup_halalas, created_at: b.created_at,
    },
    cfg: cf,
    sections: rows('sections', 'SELECT * FROM sections WHERE business_id = ? ORDER BY sort, id'),
    categories: rows('categories', 'SELECT * FROM categories WHERE business_id = ? ORDER BY sort, id'),
    services: rows('services', 'SELECT * FROM services WHERE business_id = ? ORDER BY sort, created_at')
      .map((s) => ({ ...s, price: price(c, s, null, 1, 'shop', cf) })),
    staff: rows('staff', 'SELECT * FROM staff WHERE business_id = ? ORDER BY sort, id'),
    resources: rows('resources', 'SELECT * FROM resources WHERE business_id = ? ORDER BY sort, id'),
    offers: rows('offers', 'SELECT * FROM offers WHERE business_id = ? ORDER BY created_at DESC'),
    hours: all(c.db, `SELECT section_id, weekday, open_min, close_min FROM hours WHERE business_id = ?
        ORDER BY weekday, open_min`, b.id),
    special_hours: rows('special_hours', 'SELECT * FROM special_hours WHERE business_id = ? AND to_date >= ? ORDER BY from_date',
      addDays(t0, -1)),
    subscription: sub ? rowOut('subscriptions', sub) : null,
    counts: {
      today: n(`SELECT count(*) FROM bookings WHERE business_id = ? AND status IN ('pending_payment','confirmed','completed')
          AND starts_at >= ? AND starts_at < ?`, iso(at(t0, 0)), iso(at(addDays(t0, 1), 0))),
      upcoming: n(`SELECT count(*) FROM bookings WHERE business_id = ? AND status IN ('pending_payment','confirmed')
          AND starts_at >= ?`, c.nowIso),
      waitlist: n(`SELECT count(*) FROM waitlist WHERE business_id = ? AND status = 'waiting' AND day >= ?`, t0),
    },
    live: liveOf(c, b.id),
  };
}

export function adm_business(c, p) {
  needAdmin(c);
  const b = business(c, uuid(p.business_id));
  if (!b) err('NOT_FOUND');
  const req = b.request_id ? one(c.db, 'SELECT * FROM setup_requests WHERE id = ?', b.request_id) : null;
  return {
    ...ownerOverview(c, b),
    members: all(c.db, `SELECT m.user_id, u.email, m.role FROM members m JOIN users u ON u.id = m.user_id
        WHERE m.business_id = ?`, b.id),
    request: req ? rowOut('setup_requests', req) : null,
    secrets: {
      moyasar_pk: b.moyasar_pk,
      has_sk: !!val(c.db, 'SELECT 1 FROM business_secrets WHERE business_id = ? AND moyasar_sk IS NOT NULL', b.id),
    },
    pay_flags: all(c.db, 'SELECT * FROM bookings WHERE business_id = ? AND pay_flag IS NOT NULL ORDER BY created_at DESC', b.id)
      .map(bookingRow),
  };
}

export function adm_business_update(c, p) {
  needAdmin(c);
  const b = one(c.db, 'SELECT * FROM businesses WHERE id = ?', uuid(p.business_id));
  if (!b) err('NOT_FOUND');
  const x = p.patch === undefined ? {} : p.patch;                  // coalesce(p -> 'patch', '{}')
  const status = jt(x, 'status');
  const look = jt(x, 'look');
  const kind = jt(x, 'kind');
  const slug = jt(x, 'slug');
  if (status !== null && !BIZ_STATUSES.includes(status)) err('BAD_INPUT');
  if (look !== null && !['standard', 'custom'].includes(look)) err('BAD_INPUT');
  if (kind !== null && !KINDS.includes(kind)) err('BAD_INPUT');
  if (slug !== null && (!SLUG_RE.test(slug) || val(c.db, 'SELECT 1 FROM businesses WHERE slug = ? AND id <> ?', slug, b.id))) {
    err('SLUG_TAKEN');
  }
  let langs = null;
  if (has(x, 'langs')) {
    if (!Array.isArray(x.langs)) err('BAD_INPUT');                  // jsonb_array_elements_text on a non-array
    langs = [...new Set(x.langs.filter((l) => l === 'ar' || l === 'en'))].sort();   // array_agg(distinct …)
    if (!langs.length) err('BAD_INPUT');
  }
  update(c.db, 'businesses', {
    status: status ?? b.status,
    slug: slug ?? b.slug,
    kind: kind ?? b.kind,
    name_ar: left(jt(x, 'name_ar'), 80) ?? b.name_ar,
    name_en: left(jt(x, 'name_en'), 80) ?? b.name_en,
    look: look ?? b.look,
    langs: langs ? j(langs) : b.langs,
    theme: has(x, 'theme') && isObj(x.theme) ? j(x.theme) : b.theme,
    // JSON.stringify, not j(): a patch of null stores JSON null, as _jmerge did
    entitlements: has(x, 'entitlements') ? JSON.stringify(jmerge(parseJ(b.entitlements), x.entitlements)) : b.entitlements,
    settings: has(x, 'settings') ? JSON.stringify(jmerge(parseJ(b.settings), x.settings)) : b.settings,
    is_demo: bool(jt(x, 'is_demo'), null) ?? b.is_demo,
    city: jt(x, 'city') ?? b.city,
    setup_halalas: has(x, 'setup_halalas') ? int(jt(x, 'setup_halalas'), b.setup_halalas) : b.setup_halalas,
    phone: has(x, 'phone') ? phone(jt(x, 'phone')) : b.phone,
    updated_at: c.nowIso,
  }, 'id = ?', b.id);
  const out = one(c.db, 'SELECT id, slug, status FROM businesses WHERE id = ?', b.id);
  return { id: out.id, slug: out.slug, status: out.status };
}

/**
 * Attach an owner by email (006). If they have never signed in, they are invited: the first time they
 * sign in with that email, backend.js claim() makes them a member.
 */
export function adm_attach_owner(c, p) {
  needAdmin(c);
  const bid = uuid(p.business_id);
  const email = btrim(txt(p.email) ?? '').toLowerCase();
  if (!bid || !val(c.db, 'SELECT 1 FROM businesses WHERE id = ?', bid)) err('NOT_FOUND');
  if (!EMAIL_RE.test(email)) err('BAD_EMAIL');
  const uid = val(c.db, 'SELECT id FROM users WHERE lower(email) = ? LIMIT 1', email);
  if (uid === null) {
    run(c.db, 'INSERT INTO member_invites (business_id, email, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING',
      bid, email, c.nowIso);
    return { ok: true, invited: true, email };
  }
  run(c.db, `INSERT INTO members (business_id, user_id, role, created_at) VALUES (?, ?, 'owner', ?) ON CONFLICT DO NOTHING`,
    bid, uid, c.nowIso);
  return { ok: true, user_id: uid, email };
}

export function adm_detach_owner(c, p) {
  needAdmin(c);
  const r = run(c.db, 'DELETE FROM members WHERE business_id = ? AND user_id = ?', uuid(p.business_id), uuid(p.user_id));
  return { ok: Number(r.changes) > 0 };
}

export function adm_invite_cancel(c, p) {
  needAdmin(c);
  const r = run(c.db, 'DELETE FROM member_invites WHERE business_id = ? AND email = ?',
    uuid(p.business_id), btrim(txt(p.email) ?? '').toLowerCase());
  return { ok: Number(r.changes) > 0 };
}

export function adm_invites(c, p) {
  needAdmin(c);
  return {
    items: all(c.db, 'SELECT email, created_at FROM member_invites WHERE business_id = ? ORDER BY created_at', uuid(p.business_id)),
  };
}

export function adm_set_moyasar_keys(c, p) {
  needAdmin(c);
  const bid = uuid(p.business_id);
  const pk = txt(p.pk) ?? '';
  const sk = txt(p.sk) ?? '';
  if (!/^pk_(test|live)_[A-Za-z0-9]+$/.test(pk)) err('BAD_INPUT');
  if (sk !== '' && !/^sk_(test|live)_[A-Za-z0-9]+$/.test(sk)) err('BAD_INPUT');
  const r = update(c.db, 'businesses', { moyasar_pk: pk, updated_at: c.nowIso }, 'id = ?', bid);
  if (!Number(r.changes)) err('NOT_FOUND');
  if (sk !== '') {
    run(c.db, `INSERT INTO business_secrets (business_id, moyasar_sk, updated_at) VALUES (?, ?, ?)
      ON CONFLICT(business_id) DO UPDATE SET moyasar_sk = excluded.moyasar_sk, updated_at = excluded.updated_at`, bid, sk, c.nowIso);
  }
  return { ok: true };
}

// ───────────────────────── admin: prices and plans ─────────────────────────

export function adm_price_items_update(c, p) {
  needAdmin(c);
  let n = 0;
  for (const x of arrayArg(p, 'items')) {
    const r = run(c.db, `UPDATE price_items SET
        amount_halalas = CASE WHEN ? THEN ? ELSE amount_halalas END,
        label_ar = coalesce(?, label_ar), label_en = coalesce(?, label_en),
        desc_ar = coalesce(?, desc_ar), desc_en = coalesce(?, desc_en),
        active = coalesce(?, active)
      WHERE key = ?`,
    has(x, 'amount_halalas'), int(jt(x, 'amount_halalas'), null),
    left(jt(x, 'label_ar'), 120), left(jt(x, 'label_en'), 120), left(jt(x, 'desc_ar'), 400), left(jt(x, 'desc_en'), 400),
    bool(jt(x, 'active'), null), jt(x, 'key'));
    n += Number(r.changes) > 0 ? 1 : 0;
  }
  return { updated: n, ...pub_price_sheet(c) };
}

export function adm_plans_update(c, p) {
  needAdmin(c);
  for (const x of arrayArg(p, 'plans')) {
    run(c.db, `UPDATE plans SET monthly_halalas = coalesce(?, monthly_halalas), yearly_halalas = coalesce(?, yearly_halalas),
        name_ar = coalesce(?, name_ar), name_en = coalesce(?, name_en), desc_ar = coalesce(?, desc_ar), desc_en = coalesce(?, desc_en)
      WHERE code = ?`,
    int(jt(x, 'monthly_halalas'), null), int(jt(x, 'yearly_halalas'), null),
    left(jt(x, 'name_ar'), 60), left(jt(x, 'name_en'), 60), left(jt(x, 'desc_ar'), 400), left(jt(x, 'desc_en'), 400),
    jt(x, 'code'));
  }
  return pub_price_sheet(c);
}

/** Confirm a care plan once the business has paid (or stop one). */
export function adm_plan_set(c, p) {
  needAdmin(c);
  const bid = uuid(p.business_id);
  const code = nullif(txt(p.plan_code), 'none');
  if (code !== null && !val(c.db, 'SELECT 1 FROM plans WHERE code = ?', code)) err('BAD_INPUT');
  const status = txt(p.status) ?? 'active';
  if (!SUB_STATUSES.includes(status)) err('BAD_INPUT');
  if (!bid) err('BAD_INPUT');             // Postgres refused the NULL primary key; SQLite would store it
  run(c.db, `INSERT INTO subscriptions (business_id, status, updated_at) VALUES (?, 'none', ?) ON CONFLICT(business_id) DO NOTHING`,
    bid, c.nowIso);
  update(c.db, 'subscriptions', {
    plan_code: code,
    interval: code === null ? null : txt(p.interval) === 'yearly' ? 'yearly' : 'monthly',
    status: code === null ? 'none' : status,
    period_end: date(nullif(txt(p.period_end), '')),
    requested_code: null, requested_interval: null, requested_at: null,
    updated_at: c.nowIso,
  }, 'business_id = ?', bid);
  return rowOut('subscriptions', one(c.db, 'SELECT * FROM subscriptions WHERE business_id = ?', bid));
}

// ───────────────────────── admin: prayer times ─────────────────────────

const cityOf = (p) => nullif(txt(p.city), '') ?? 'jeddah';

/** rows: [{day, fajr, dhuhr, asr, maghrib, isha}] from platform/prayer.js (times 'HH:MM', stored 'HH:MM:SS'). */
export function adm_prayer_upsert(c, p) {
  needAdmin(c);
  const city = cityOf(p);
  const rows = arrayArg(p, 'rows').map((r) => ({
    day: date(jt(r, 'day'), { required: true }),
    fajr: pgTime(jt(r, 'fajr')), dhuhr: pgTime(jt(r, 'dhuhr')), asr: pgTime(jt(r, 'asr')),
    maghrib: pgTime(jt(r, 'maghrib')), isha: pgTime(jt(r, 'isha')),
  }));
  // One INSERT … ON CONFLICT DO UPDATE in Postgres: the same day twice in one batch failed the statement.
  if (new Set(rows.map((r) => r.day)).size !== rows.length) err('BAD_INPUT');
  for (const r of rows) {
    run(c.db, `INSERT INTO prayer_times (city, day, fajr, dhuhr, asr, maghrib, isha) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (city, day) DO UPDATE SET fajr = excluded.fajr, dhuhr = excluded.dhuhr, asr = excluded.asr,
      maghrib = excluded.maghrib, isha = excluded.isha`, city, r.day, r.fajr, r.dhuhr, r.asr, r.maghrib, r.isha);
  }
  return { upserted: rows.length, ...adm_prayer_status(c, { city }) };
}

export function adm_prayer_status(c, p) {
  needAdmin(c);
  const city = cityOf(p);
  const r = one(c.db, 'SELECT min(day) AS first_day, max(day) AS last_day, count(*) AS days FROM prayer_times WHERE city = ?', city);
  return {
    city, first_day: r.first_day, last_day: r.last_day, days: r.days,
    days_left: r.last_day === null ? 0 : daysBetween(today(c), r.last_day),
  };
}

// ───────────────────────── notifications ─────────────────────────

export function adm_notifications(c, p) {
  needAdmin(c);
  const limit = Math.min(200, Math.max(1, int(p.limit, 50)));
  return {
    items: all(c.db, 'SELECT * FROM notifications ORDER BY created_at DESC, rowid DESC LIMIT ?', limit),
    unread: val(c.db, 'SELECT count(*) FROM notifications WHERE read_at IS NULL'),
  };
}

export function adm_notifications_read(c, p) {
  needAdmin(c);
  if (bool(p.all, false)) {
    run(c.db, 'UPDATE notifications SET read_at = ? WHERE read_at IS NULL', c.nowIso);
  } else {
    for (const x of arrayArg(p, 'ids')) {
      const id = uuid(x);
      if (id) run(c.db, 'UPDATE notifications SET read_at = ? WHERE read_at IS NULL AND id = ?', c.nowIso, id);
    }
  }
  return { unread: val(c.db, 'SELECT count(*) FROM notifications WHERE read_at IS NULL') };
}

/** "Send me a test notification" from the admin (exercises push + email end to end). */
export function adm_notify_test(c) {
  needAdmin(c);
  notification(c, {
    kind: 'test', title_ar: 'تجربة إشعار من ممر', title_en: 'Test notification from Mamar',
    body_ar: 'إذا وصلك هذا فالإشعارات تعمل.', body_en: 'If you can read this, notifications work.', url: '/admin/',
  });
  return { ok: true };
}

/** A chat_contacts row as the admin sees it (to_jsonb(c) - 'who'). */
function contactOut(r) {
  const o = rowOut('chat_contacts', r);
  delete o.who;
  return o;
}

/**
 * Everything the notify step needs for one notification (008): the texts, the request (for the email),
 * the chat message (for a chat contact) and every admin's push endpoints.
 */
export function svc_notification(c, p) {
  const n = one(c.db, 'SELECT * FROM notifications WHERE id = ?', uuid(p.id));
  if (!n) err('NOT_FOUND');
  const req = n.kind === 'setup_request' ? one(c.db, 'SELECT * FROM setup_requests WHERE id = ?', n.ref_id) : null;
  const con = n.kind === 'chat_contact' ? one(c.db, 'SELECT * FROM chat_contacts WHERE id = ?', n.ref_id) : null;
  return {
    notification: n,
    request: req ? rowOut('setup_requests', req) : null,
    contact: con ? contactOut(con) : null,
    targets: all(c.db, 'SELECT s.endpoint, s.keys, s.lang FROM push_subscriptions s JOIN admins a ON a.user_id = s.user_id')
      .map((t) => rowOut('push_subscriptions', t)),
  };
}

export function svc_push_gone(c, p) {
  const r = run(c.db, 'DELETE FROM push_subscriptions WHERE endpoint = ?', txt(p.endpoint));
  return { ok: Number(r.changes) > 0 };
}

// ───────────────────────── server secrets (006) ─────────────────────────

export function svc_secret_get(c, p) {
  return { value: val(c.db, 'SELECT value FROM app_secrets WHERE key = ?', txt(p.key)) };
}

/** First writer wins; never overwrite a live key. */
export function svc_secret_set(c, p) {
  const key = txt(p.key);
  if (key === null) err('BAD_INPUT');     // Postgres refused the NULL primary key; SQLite would store it
  run(c.db, 'INSERT INTO app_secrets (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING', key, txt(p.value), c.nowIso);
  return { value: val(c.db, 'SELECT value FROM app_secrets WHERE key = ?', key) };
}

// ───────────────────────── the website chat inbox (008) ─────────────────────────

/** The admin's chat page: the messages (open first, newest first). */
export function adm_chat_contacts(c) {
  needAdmin(c);
  return {
    items: all(c.db, `SELECT * FROM (SELECT * FROM chat_contacts ORDER BY created_at DESC LIMIT 100)
        ORDER BY status = 'done', created_at DESC`).map(contactOut),
  };
}

export function adm_chat_contact_set(c, p) {
  needAdmin(c);
  const st = txt(p.status);
  if (st !== null && !['new', 'done'].includes(st)) err('BAD_INPUT');
  // A null status passes the check and then breaks the NOT NULL column, as it did in Postgres.
  const r = update(c.db, 'chat_contacts', { status: st, done_at: st === 'done' ? c.nowIso : null }, 'id = ?', uuid(p.id));
  if (!Number(r.changes)) err('NOT_FOUND');
  ping(c, ADMIN_BID, 'admin');
  return { ok: true };
}

/** How busy the assistant has been: today and the last seven days (Riyadh days). */
export function adm_chat_stats(c) {
  needAdmin(c);
  const d = today(c);
  return {
    today: val(c.db, `SELECT n FROM chat_usage WHERE day = ? AND who = '*'`, d) ?? 0,
    week: val(c.db, `SELECT coalesce(sum(n), 0) FROM chat_usage WHERE day > ? AND who = '*'`, addDays(d, -7)),
    visitors_today: val(c.db, `SELECT count(*) FROM chat_usage WHERE day = ? AND who <> '*'`, d),
    open_contacts: val(c.db, `SELECT count(*) FROM chat_contacts WHERE status = 'new'`),
  };
}

// Not an endpoint (no pub_/own_/adm_/svc_ prefix): the tests compare it with platform/estimate.js.
export { estimate as serverEstimate };
