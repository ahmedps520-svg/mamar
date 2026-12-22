// Mamar API · the slot engine and the public booking API (was 002_booking.sql).
//
// One function, slots(), decides what is bookable. pub_slots shows its output and pub_book accepts a
// start only if slots() offers it — so a customer can never pick a time the server refuses.
import { all, one, val, run, insert, update } from '../lib/db.js';
import {
  err, ApiError, txt, uuid, int, intOr, bool, num, obj, len, left, btrim, blank, EMAIL_RE, newId, ref, token, hash,
  phone, MIN, iso, ms, riyadhDay, today, at, addDays, dow, date, instant, isMember, business, cfg, notification, liveOf, limit, ownerAlert,
} from '../lib/core.js';

const LIVE = `status = 'confirmed' OR (status = 'pending_payment' AND hold_until > ?)`;
const overlaps = (a1, a2, b1, b2) => a1 < b2 && b1 < a2;

export function serviceRow(r) {
  return r && { ...r, per_person: !!r.per_person, price_from: !!r.price_from, active: !!r.active };
}
const staffRow = (r) => r && { ...r, active: !!r.active, services: r.services ? JSON.parse(r.services) : null };

/** _section_for(): the service's own section, else the asked one (if it is the business's), else the first. */
export function sectionFor(c, s, pSection) {
  if (s.section_id) return s.section_id;
  if (pSection && val(c.db, 'SELECT id FROM sections WHERE id = ? AND business_id = ?', pSection, s.business_id)) return pSection;
  return val(c.db, 'SELECT id FROM sections WHERE business_id = ? ORDER BY sort, id LIMIT 1', s.business_id);
}

/** _day_ranges(): opening ranges [open, close) in ms for one business day of one section. */
export function dayRanges(c, bid, sec, d) {
  if (!d) return [];
  const sp = one(c.db, `SELECT * FROM special_hours
     WHERE business_id = ? AND (section_id = ? OR section_id IS NULL) AND ? BETWEEN from_date AND to_date
     ORDER BY (section_id IS NULL), julianday(to_date) - julianday(from_date), from_date DESC LIMIT 1`, bid, sec, d);
  if (sp) {
    let ranges = [];
    try { ranges = JSON.parse(sp.ranges); } catch { /* bad row: closed */ }
    return (Array.isArray(ranges) ? ranges : [])
      .filter((r) => Array.isArray(r) && intOr(r[1], 0) > intOr(r[0], 0))
      .map((r) => [at(d, intOr(r[0], 0)), at(d, intOr(r[1], 0))]);
  }
  return all(c.db, 'SELECT open_min, close_min FROM hours WHERE section_id = ? AND weekday = ?', sec, dow(d))
    .map((h) => [at(d, h.open_min), at(d, h.close_min)]);
}

const timeSec = (t) => { const [h, m, s] = String(t).split(':').map(Number); return h * 3600 + m * 60 + (s || 0); };

/** _prayer_windows(): [adhan − before, adhan + after) in ms. Friday's Dhuhr uses the Jumu'ah length. */
export function prayerWindows(c, city, d1, d2, pc) {
  const before = intOr(pc.before_min, 0);
  const out = [];
  for (const pt of all(c.db, 'SELECT * FROM prayer_times WHERE city = ? AND day BETWEEN ? AND ?', city, d1, d2)) {
    for (const nm of ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']) {
      if (nm === 'fajr' && !bool(pc.fajr, false)) continue;
      const t = Date.parse(`${pt.day}T00:00:00Z`) - 3 * 3600e3 + timeSec(pt[nm]) * 1000;
      const after = nm === 'dhuhr' && dow(pt.day) === 5 ? intOr(pc.jumuah_min, 60) : intOr(pc.after_min, 25);
      out.push([t - before * MIN, t + after * MIN]);
    }
  }
  return out;
}

/**
 * _slots(): every bookable start for one service on one business day.
 *   staff mode    → staffIds = free eligible staff, least busy first; left = how many
 *   capacity mode → left = places left at the busiest moment of the slot (peak, not sum)
 * ignore skips one booking (rescheduling it). owner relaxes notice, horizon and prayer pauses.
 * Returns [{ st, en, staffIds, left }] with times in ms, ordered by start.
 */
export function slots(c, { svc, day, section = null, staff = null, qty = 1, loc = 'shop', ignore = null, owner = false }) {
  const s = serviceRow(one(c.db, 'SELECT * FROM services WHERE id = ? AND active = 1', svc));
  if (!s || !day) return [];
  const b = business(c, s.business_id);
  const cf = cfg(c, b);
  if (s.section_id && section && s.section_id !== section) return [];
  const sec = sectionFor(c, s, section);
  if (!sec) return [];
  if (loc !== 'shop' && loc !== 'mobile') return [];
  if (loc === 'mobile' && (s.location === 'shop' || !cf.home.on)) return [];
  if (loc === 'shop' && s.location === 'mobile') return [];
  if (qty === null || qty < 1 || qty > s.max_qty) return [];
  if (s.mode === 'staff' && qty !== 1) return [];

  const dur = s.duration_min * MIN;
  const tail = (s.buffer_min + (loc === 'mobile' ? cf.home.travel_min : 0)) * MIN;
  const step = s.step_min * MIN;
  const pray = !owner && cf.prayer.on;
  const earliest = owner ? -Infinity : c.now + cf.notice_min * MIN;
  const latest = owner ? Infinity : at(addDays(today(c), cf.horizon_days + 1), 0);

  const cand = [];
  for (const [open, close] of dayRanges(c, b.id, sec, day)) {
    for (let gs = open; gs <= close - dur; gs += step) {
      if (gs >= earliest && gs < latest) cand.push({ st: gs, en: gs + dur, b1: gs, b2: gs + dur + tail });
    }
  }
  if (!cand.length) return [];
  const w1 = Math.min(...cand.map((x) => x.b1));
  const w2 = Math.max(...cand.map((x) => x.b2));

  const blocks = all(c.db, 'SELECT * FROM blocks WHERE business_id = ? AND during_to > ? AND during_from < ?', b.id, iso(w1), iso(w2))
    .map((x) => ({ ...x, f: ms(x.during_from), t: ms(x.during_to) }));
  const windows = pray ? prayerWindows(c, b.city, addDays(day, -1), addDays(day, 1), cf.prayer) : [];

  const open = cand.filter((o) =>
    !blocks.some((bl) => bl.staff_id == null && bl.resource_id == null && (bl.section_id == null || bl.section_id === sec)
      && overlaps(bl.f, bl.t, o.b1, o.b2))
    && !windows.some(([f, t]) => overlaps(f, t, o.st, o.en)));

  // Live bookings around the day (a pending payment counts while its hold lasts).
  const live = all(c.db, `SELECT id, staff_id, resource_id, qty, busy_from, busy_to FROM bookings
      WHERE business_id = ? AND (${LIVE}) AND busy_to > ? AND busy_from < ?`, b.id, c.nowIso, iso(w1), iso(w2))
    .filter((bk) => bk.id !== ignore)
    .map((bk) => ({ ...bk, f: ms(bk.busy_from), t: ms(bk.busy_to) }));

  const out = [];
  if (s.mode === 'staff') {
    const loads = new Map(all(c.db, `SELECT staff_id, count(*) AS n FROM bookings
        WHERE business_id = ? AND staff_id IS NOT NULL AND status IN ('pending_payment','confirmed')
          AND starts_at >= ? AND starts_at < ? GROUP BY staff_id`, b.id, iso(at(day, 0)), iso(at(addDays(day, 1), 0)))
      .map((r) => [r.staff_id, r.n]));
    const eligible = all(c.db, 'SELECT * FROM staff WHERE business_id = ? AND active = 1', b.id).map(staffRow)
      .filter((st) => (st.section_id == null || st.section_id === sec)
        && (st.services == null || st.services.includes(s.id))
        && (staff == null || st.id === staff))
      .map((st) => ({ ...st, load: loads.get(st.id) || 0 }))
      .sort((x, y) => x.load - y.load || x.sort - y.sort || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
    for (const o of open) {
      const free = eligible.filter((st) =>
        !live.some((bk) => bk.staff_id === st.id && overlaps(bk.f, bk.t, o.b1, o.b2))
        && !blocks.some((bl) => bl.staff_id === st.id && overlaps(bl.f, bl.t, o.b1, o.b2)));
      if (free.length) out.push({ st: o.st, en: o.en, staffIds: free.map((x) => x.id), left: free.length });
    }
  } else {
    const r = one(c.db, 'SELECT * FROM resources WHERE id = ? AND active = 1', s.resource_id);
    if (r) {
      const mine = live.filter((bk) => bk.resource_id === r.id);
      for (const o of open) {
        if (blocks.some((bl) => bl.resource_id === r.id && overlaps(bl.f, bl.t, o.b1, o.b2))) continue;
        const points = [o.b1, ...mine.filter((bk) => overlaps(bk.f, bk.t, o.b1, o.b2) && bk.f > o.b1).map((bk) => bk.f)];
        let peak = 0;
        for (const p of points) {
          const used = mine.filter((bk) => bk.f <= p && p < bk.t).reduce((a, bk) => a + bk.qty, 0);
          if (used > peak) peak = used;
        }
        if (r.capacity - peak >= qty) out.push({ st: o.st, en: o.en, staffIds: null, left: r.capacity - peak });
      }
    }
  }
  return out.sort((x, y) => x.st - y.st);
}

/** Is there still room for this capacity booking (seats, bays) at its own time, leaving itself out of the count? */
export function roomFor(c, bk) {
  const cap = val(c.db, 'SELECT capacity FROM resources WHERE id = ?', bk.resource_id);
  if (cap === null) return true;
  const others = all(c.db, `SELECT qty, busy_from, busy_to FROM bookings WHERE resource_id = ? AND id <> ? AND (${LIVE})
      AND busy_to > ? AND busy_from < ?`, bk.resource_id, bk.id, c.nowIso, bk.busy_from, bk.busy_to);
  const points = [bk.busy_from, ...others.map((o) => o.busy_from).filter((t) => t > bk.busy_from)];
  const peak = Math.max(...points.map((t) => others.reduce((n, o) => n + (o.busy_from <= t && t < o.busy_to ? o.qty : 0), 0)));
  return cap - peak >= bk.qty;
}

/** _price(): offers live now apply; weekday offers apply only when `when` (ms) falls on that day. */
export function price(c, s, when, qty, loc, cf) {
  const base = s.price_halalas * (s.per_person ? Math.max(1, qty ?? 1) : 1);
  let best = null;
  const offers = all(c.db, `SELECT * FROM offers WHERE business_id = ? AND active = 1 AND kind IN ('percent','amount')
      AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) ORDER BY created_at`,
  s.business_id, c.nowIso, c.nowIso);
  for (const o of offers) {
    const ids = o.service_ids ? JSON.parse(o.service_ids) : null;
    if (ids && !ids.includes(s.id)) continue;
    const wd = o.weekdays ? JSON.parse(o.weekdays) : null;
    if (wd && !(when != null && wd.map(Number).includes(dow(riyadhDay(when))))) continue;
    const d = Math.min(base, o.kind === 'percent' ? Math.round(base * o.value / 100) : o.value);
    if (!best || d > best.d) best = { id: o.id, d, title_ar: o.title_ar, title_en: o.title_en };
  }
  const fee = loc === 'mobile' ? (cf.home.fee_halalas || 0) : 0;
  const disc = best ? best.d : 0;
  return {
    price: base, discount: disc, fee, total: base - disc + fee,
    offer_id: best?.id ?? null, offer_ar: best?.title_ar ?? null, offer_en: best?.title_en ?? null,
  };
}

/** _due(): what the customer pays now. */
export function due(total, cf) {
  const p = cf.payment;
  if (p.mode === 'full') return total;
  if (p.mode === 'deposit') return Math.min(total, p.deposit_kind === 'amount' ? p.deposit_value : Math.ceil(total * p.deposit_value / 100));
  return 0;
}

/** _live_service(): a service whose business is live (or previewable by its members). */
export function liveService(c, id) {
  const s = serviceRow(id ? one(c.db, 'SELECT * FROM services WHERE id = ? AND active = 1', id) : null);
  if (!s) err('NOT_FOUND');
  const st = val(c.db, 'SELECT status FROM businesses WHERE id = ?', s.business_id);
  if (st !== 'active' && !isMember(c, s.business_id)) err('NOT_FOUND');
  return s;
}

const isExclusion = (e) => /EXCLUSION_VIOLATION/.test(String(e?.message || ''));

/** The shape every booking write returns. */
function bookedOut(bk, tok) {
  return {
    booking_id: bk.id, ref: bk.ref, token: tok, status: bk.status,
    starts_at: bk.starts_at, ends_at: bk.ends_at, hold_until: bk.hold_until,
    qty: bk.qty, location: bk.location,
    service_name_ar: bk.service_name_ar, service_name_en: bk.service_name_en,
    staff_label_ar: bk.staff_label_ar, staff_label_en: bk.staff_label_en,
    price_halalas: bk.price_halalas, discount_halalas: bk.discount_halalas, fee_halalas: bk.fee_halalas,
    total_halalas: bk.total_halalas, due_now_halalas: bk.due_now_halalas,
  };
}

/**
 * _book_core(): the one place a booking row is written (customers, owners and walk-ins).
 * cust = { name, phone, email, note, lat, lng, address, lang }
 */
export function bookCore(c, s, b, cf, start, vSec, vStaff, qty, loc, cust, source, owner, force) {
  const day = riyadhDay(start);
  const tok = token();
  const sec = sectionFor(c, s, vSec);

  // Lazily release payment holds that ran out, so they stop blocking the exclusion trigger.
  run(c.db, `UPDATE bookings SET status = 'expired' WHERE business_id = ? AND status = 'pending_payment' AND hold_until <= ?`,
    b.id, c.nowIso);

  const args = { svc: s.id, section: sec, staff: vStaff, qty, loc, ignore: null, owner };
  const cand = [...slots(c, { ...args, day }), ...slots(c, { ...args, day: addDays(day, -1) })].find((x) => x.st === start);

  if (!cand && !force) {
    if (!owner && start < c.now + cf.notice_min * MIN) err('TOO_SOON');
    err('SLOT_TAKEN');
  }

  const end = start + s.duration_min * MIN;
  const tail = (s.buffer_min + (loc === 'mobile' ? cf.home.travel_min : 0)) * MIN;
  const pr = price(c, s, start, qty, loc, cf);
  const total = pr.total;
  const dueNow = owner ? 0 : due(total, cf);
  const status = dueNow > 0 ? 'pending_payment' : 'confirmed';
  let vref;
  do { vref = ref('MB'); } while (val(c.db, 'SELECT 1 FROM bookings WHERE ref = ?', vref));

  const row = {
    ref: vref, business_id: b.id, section_id: sec, service_id: s.id, staff_id: null, resource_id: null, qty: 1,
    starts_at: iso(start), ends_at: iso(end), busy_from: iso(start), busy_to: iso(end + tail),
    status, hold_until: dueNow > 0 ? iso(c.now + cf.hold_min * MIN) : null,
    name: cust.name ?? '', phone: cust.phone ?? null, email: cust.email ?? null, note: cust.note ?? null, location: loc,
    lat: num(cust.lat), lng: num(cust.lng), address: cust.address ?? null,
    price_halalas: pr.price, discount_halalas: pr.discount, fee_halalas: pr.fee, total_halalas: total, due_now_halalas: dueNow,
    offer_id: pr.offer_id, token_hash: hash(tok), lang: cust.lang ?? 'ar', source,
    service_name_ar: s.name_ar, service_name_en: s.name_en, staff_label_ar: null, staff_label_en: null,
    created_at: c.nowIso, updated_at: c.nowIso,
  };

  let id = null;
  // Staff mode: try the free chairs, least busy first. An owner forcing a booking onto a chosen chair tries
  // that chair; if it is genuinely taken the booking stays unassigned rather than double-booked.
  if (s.mode === 'staff' && (cand?.staffIds || (force && vStaff))) {
    for (const sid of cand?.staffIds || [vStaff]) {
      const st = one(c.db, 'SELECT label_ar, label_en FROM staff WHERE id = ?', sid);
      const tryId = newId();
      try {
        insert(c.db, 'bookings', { id: tryId, ...row, staff_id: sid, staff_label_ar: st?.label_ar ?? null, staff_label_en: st?.label_en ?? null });
        id = tryId;
        break;
      } catch (e) {
        if (!isExclusion(e)) throw e;     // someone took this chair a moment ago; try the next one
      }
    }
    if (!id && !force) err('SLOT_TAKEN');
  }
  if (!id) {
    // capacity mode, or an owner forcing a walk-in with no chair free
    id = newId();
    insert(c.db, 'bookings', { id, ...row, resource_id: s.mode === 'capacity' ? s.resource_id : null, qty });
  }
  return bookedOut(one(c.db, 'SELECT * FROM bookings WHERE id = ?', id), tok);
}

// ───────────────────────── public reads ─────────────────────────

function publicService(c, s, cf) {
  return {
    id: s.id, section_id: s.section_id, category_id: s.category_id,
    name_ar: s.name_ar, name_en: s.name_en, desc_ar: s.desc_ar, desc_en: s.desc_en,
    duration_min: s.duration_min, mode: s.mode, max_qty: s.max_qty, per_person: s.per_person,
    price_from: s.price_from, location: s.location,
    price: price(c, s, null, 1, 'shop', cf),
  };
}

export function pub_business(c, p) {
  const slug = (txt(p.slug) ?? '').toLowerCase();
  const id = uuid(p.business_id);
  const row = one(c.db, 'SELECT id FROM businesses WHERE slug = ? OR id = ? LIMIT 1', slug, id);
  const b = row && business(c, row.id);
  if (!b || (b.status !== 'active' && !isMember(c, b.id))) err('NOT_FOUND');
  const cf = cfg(c, b);
  const flow = { ...cf };
  delete flow.max_per_phone;
  return {
    business: {
      id: b.id, slug: b.slug, status: b.status, is_demo: b.is_demo, kind: b.kind,
      name_ar: b.name_ar, name_en: b.name_en, tagline_ar: b.tagline_ar, tagline_en: b.tagline_en,
      phone: b.phone, address_ar: b.address_ar, address_en: b.address_en,
      maps_url: b.maps_url, site_url: b.site_url, instagram: b.instagram,
      lat: b.lat, lng: b.lng, city: b.city,
      langs: b.langs, look: b.look, theme: b.theme, moyasar_pk: b.moyasar_pk,
    },
    flow,
    sections: all(c.db, 'SELECT id, name_ar, name_en, audience FROM sections WHERE business_id = ? ORDER BY sort, id', b.id),
    categories: all(c.db, 'SELECT id, section_id, name_ar, name_en FROM categories WHERE business_id = ? ORDER BY sort, id', b.id),
    services: all(c.db, 'SELECT * FROM services WHERE business_id = ? AND active = 1 ORDER BY sort, created_at', b.id)
      .map((x) => publicService(c, serviceRow(x), cf)),
    staff: cf.staff_choice
      ? all(c.db, 'SELECT * FROM staff WHERE business_id = ? AND active = 1 ORDER BY sort, id', b.id).map(staffRow)
        .map((x) => ({ id: x.id, section_id: x.section_id, label_ar: x.label_ar, label_en: x.label_en, services: x.services }))
      : [],
    offers: all(c.db, `SELECT * FROM offers WHERE business_id = ? AND active = 1
        AND (starts_at IS NULL OR starts_at <= ?) AND (ends_at IS NULL OR ends_at > ?) ORDER BY created_at`, b.id, c.nowIso, c.nowIso)
      .map((x) => ({
        id: x.id, kind: x.kind, value: x.value, title_ar: x.title_ar, title_en: x.title_en,
        service_ids: x.service_ids ? JSON.parse(x.service_ids) : null, weekdays: x.weekdays ? JSON.parse(x.weekdays) : null,
        starts_at: x.starts_at, ends_at: x.ends_at,
      })),
    hours: all(c.db, 'SELECT section_id, weekday, open_min, close_min FROM hours WHERE business_id = ? ORDER BY weekday, open_min', b.id),
    live: liveOf(c, b.id),
  };
}

/** _own_booking(): a customer rescheduling passes their manage token so their booking doesn't block itself. */
function ownBooking(c, tok, serviceId) {
  const t = txt(tok) ?? '';
  if (!t) return null;
  return val(c.db, `SELECT id FROM bookings WHERE token_hash = ? AND service_id = ? AND status IN ('pending_payment','confirmed') LIMIT 1`,
    hash(t), serviceId);
}

export function pub_days(c, p) {
  const s = liveService(c, uuid(p.service_id));
  const b = business(c, s.business_id);
  const cf = cfg(c, b);
  const t0 = today(c);
  const qty = int(p.qty, 1);
  const loc = txt(p.location) ?? 'shop';
  const staff = cf.staff_choice ? uuid(p.staff_id) : null;
  const ignore = ownBooking(c, p.token, s.id);
  const pSec = uuid(p.section_id);
  const sec = sectionFor(c, s, pSec);
  const days = [];
  for (let d = addDays(t0, -1); d <= addDays(t0, cf.horizon_days); d = addDays(d, 1)) {
    const n = slots(c, { svc: s.id, day: d, section: pSec, staff, qty, loc, ignore, owner: false }).length;
    // closed = no opening hours that day at all (vs. open but fully booked)
    if (d >= t0 || n > 0) days.push({ day: d, n, closed: dayRanges(c, b.id, sec, d).length === 0 });
  }
  return { service_id: s.id, days };
}

export function pub_slots(c, p) {
  const s = liveService(c, uuid(p.service_id));
  const b = business(c, s.business_id);
  const cf = cfg(c, b);
  const d = date(p.day);
  const qty = int(p.qty, 1);
  const loc = txt(p.location) ?? 'shop';
  const staff = cf.staff_choice ? uuid(p.staff_id) : null;
  const ignore = ownBooking(c, p.token, s.id);
  return {
    day: d,
    slots: slots(c, { svc: s.id, day: d, section: uuid(p.section_id), staff, qty, loc, ignore, owner: false })
      .map((x) => ({ t: iso(x.st), end: iso(x.en), n: x.left })),
    price: price(c, s, d ? at(d, 720) : null, qty, loc, cf),
  };
}

// ───────────────────────── public writes ─────────────────────────

/**
 * Answer a repeated request with its first answer. The app makes one random request_id per attempt to book; if the
 * reply is lost on a bad connection and it asks again, it gets the same booking back, never a second one.
 */
export function onceOnly(c, scope, requestId, fn) {
  const id = uuid(requestId);
  if (!id) return fn();
  const key = hash(`${scope}:${id}`);
  const had = val(c.db, 'SELECT result FROM booking_requests WHERE id_hash = ?', key);
  if (had) return JSON.parse(had);
  const out = fn();
  run(c.db, 'DELETE FROM booking_requests WHERE created_at < ?', iso(c.now - 864e5));
  insert(c.db, 'booking_requests', { id_hash: key, result: JSON.stringify(out), created_at: c.nowIso });
  return out;
}

export function pub_book(c, p) {
  // Honeypot: bots fill the invisible "website" field. Answer politely, store nothing.
  if ((txt(p.website) ?? '') !== '') return { ref: ref('MB'), status: 'confirmed', token: token() };

  const vPhone = phone(txt(p.phone));
  const vName = btrim(txt(p.name));
  const vEmail = blank(p.email)?.toLowerCase() ?? null;
  const loc = txt(p.location) ?? 'shop';
  const qty = int(p.qty, 1);
  const source = ['web', 'embed', 'link'].includes(txt(p.source)) ? txt(p.source) : 'web';

  const s = liveService(c, uuid(p.service_id));
  const b = business(c, s.business_id);
  if (b.status !== 'active') err('NOT_FOUND');
  const cf = cfg(c, b);

  const start = instant(p.start);
  if (start === null) err('BAD_INPUT');

  if (len(vName) < 2 || len(vName) > 80) err('BAD_NAME');
  if (!vPhone) err('BAD_PHONE');
  if (vEmail && !EMAIL_RE.test(vEmail)) err('BAD_EMAIL');
  if (cf.customer.email === 'required' && !vEmail) err('BAD_EMAIL');
  if (loc === 'mobile' && p.lat == null && btrim(txt(p.address)) === '') err('NEED_LOCATION');
  const staff = cf.staff_choice ? uuid(p.staff_id) : null;

  return onceOnly(c, `book:${b.id}`, p.request_id, () => {
    // Abuse limits: a phone can hold a few upcoming bookings, and one caller can make a few in a row. The cap on the
    // whole business is a last resort, kept far above what one caller can reach, so nobody can shut the others out.
    if (val(c.db, `SELECT count(*) FROM bookings WHERE business_id = ? AND phone = ? AND status IN ('pending_payment','confirmed')
        AND starts_at > ?`, b.id, vPhone, c.nowIso) >= cf.max_per_phone) err('RATE_LIMITED');
    if (val(c.db, `SELECT count(*) FROM bookings WHERE business_id = ? AND created_at > ? AND source IN ('web','embed','link')`,
      b.id, iso(c.now - 10 * MIN)) >= 200) err('RATE_LIMITED');
    limit(c, `book:${b.id}`, 8, 10 * MIN);
    limit(c, `book-day:${b.id}`, 30, 864e5);

    const out = bookCore(c, s, b, cf, start, uuid(p.section_id), staff, qty, loc, {
      name: vName, phone: vPhone, email: vEmail,
      note: left(blank(p.note), 500),
      lat: p.lat ?? null, lng: p.lng ?? null,
      address: left(blank(p.address), 300),
      lang: txt(p.lang) === 'en' ? 'en' : 'ar',
    }, source, false, false);
    if (out.status === 'confirmed') ownerAlert(c, 'booked', out.booking_id);   // an unpaid one is announced once paid
    return out;
  });
}

/** _booking_view(): what the confirmation / manage page shows. The token is the only key. */
export function bookingView(c, bk) {
  const b = business(c, bk.business_id);
  const cf = cfg(c, b);
  const cutH = cf.self_manage.on ? cf.self_manage.cutoff_hours : 3;
  const can = !!cf.self_manage.on && ['pending_payment', 'confirmed'].includes(bk.status)
    && ms(bk.starts_at) - cutH * 3600e3 > c.now;
  return {
    booking: {
      id: bk.id, ref: bk.ref, status: bk.status, starts_at: bk.starts_at, ends_at: bk.ends_at,
      hold_until: bk.hold_until, service_id: bk.service_id, section_id: bk.section_id, qty: bk.qty,
      service_name_ar: bk.service_name_ar, service_name_en: bk.service_name_en,
      staff_label_ar: bk.staff_label_ar, staff_label_en: bk.staff_label_en,
      location: bk.location, address: bk.address, lat: bk.lat, lng: bk.lng,
      name: bk.name, phone: bk.phone, note: bk.note,
      price_halalas: bk.price_halalas, discount_halalas: bk.discount_halalas, fee_halalas: bk.fee_halalas,
      total_halalas: bk.total_halalas, due_now_halalas: bk.due_now_halalas, paid_halalas: bk.paid_halalas,
      lang: bk.lang,
    },
    business: {
      id: b.id, slug: b.slug, name_ar: b.name_ar, name_en: b.name_en, phone: b.phone,
      address_ar: b.address_ar, address_en: b.address_en, maps_url: b.maps_url,
      langs: b.langs, look: b.look, theme: b.theme, is_demo: b.is_demo, moyasar_pk: b.moyasar_pk,
    },
    can_cancel: can,
    can_reschedule: can,
    cutoff_hours: cutH,
  };
}

function byToken(c, p) {
  const t = txt(p.token) ?? '';
  const bk = t ? one(c.db, 'SELECT * FROM bookings WHERE token_hash = ? LIMIT 1', hash(t)) : null;
  if (!bk) err('NOT_FOUND');
  return bk;
}

export function pub_booking(c, p) {
  return bookingView(c, byToken(c, p));
}

export function pub_cancel(c, p) {
  const bk = byToken(c, p);
  if (!bookingView(c, bk).can_cancel) err('TOO_LATE');
  update(c.db, 'bookings', { status: 'cancelled', cancelled_at: c.nowIso, cancel_reason: left(txt(p.reason) ?? 'customer', 200) },
    'id = ?', bk.id);
  if (bk.status === 'confirmed') ownerAlert(c, 'cancelled', bk.id);
  return bookingView(c, one(c.db, 'SELECT * FROM bookings WHERE id = ?', bk.id));
}

export function pub_reschedule(c, p) {
  const bk = byToken(c, p);
  if (!bookingView(c, bk).can_reschedule) err('TOO_LATE');
  const s = serviceRow(one(c.db, 'SELECT * FROM services WHERE id = ? AND active = 1', bk.service_id));
  if (!s) err('NOT_FOUND');
  const start = instant(p.start);
  if (start === null) err('BAD_INPUT');
  const day = riyadhDay(start);
  const args = { svc: s.id, section: bk.section_id, staff: null, qty: bk.qty, loc: bk.location, ignore: bk.id, owner: false };
  const cand = [...slots(c, { ...args, day }), ...slots(c, { ...args, day: addDays(day, -1) })].find((x) => x.st === start);
  if (!cand) err('SLOT_TAKEN');

  const sid = s.mode !== 'staff' ? null : cand.staffIds.includes(bk.staff_id) ? bk.staff_id : cand.staffIds[0];
  const st = sid ? one(c.db, 'SELECT label_ar, label_en FROM staff WHERE id = ?', sid) : null;
  const len0 = ms(bk.ends_at) - ms(bk.starts_at);
  const tail = ms(bk.busy_to) - ms(bk.ends_at);
  try {
    update(c.db, 'bookings', {
      starts_at: iso(start), ends_at: iso(start + len0), busy_from: iso(start), busy_to: iso(start + len0 + tail),
      staff_id: sid, staff_label_ar: st?.label_ar ?? null, staff_label_en: st?.label_en ?? null,
    }, 'id = ?', bk.id);
  } catch (e) {
    if (isExclusion(e)) err('SLOT_TAKEN');
    throw e;
  }
  if (bk.status === 'confirmed' && start !== ms(bk.starts_at)) ownerAlert(c, 'moved', bk.id);
  return bookingView(c, one(c.db, 'SELECT * FROM bookings WHERE id = ?', bk.id));
}

export function pub_waitlist_join(c, p) {
  const s = liveService(c, uuid(p.service_id));
  const b = business(c, s.business_id);
  if (!cfg(c, b).waitlist) err('FEATURE_OFF');
  const vPhone = phone(txt(p.phone));
  if (!vPhone) err('BAD_PHONE');
  if (len(btrim(txt(p.name))) < 2) err('BAD_NAME');
  const d = date(p.day);
  if (d !== null && d < today(c)) err('BAD_INPUT');
  if (val(c.db, `SELECT 1 FROM waitlist WHERE business_id = ? AND phone = ? AND day = ? AND service_id = ? AND status = 'waiting'`,
    b.id, vPhone, d, s.id)) return { ok: true, already: true };
  if (val(c.db, 'SELECT count(*) FROM waitlist WHERE phone = ? AND created_at > ?', vPhone, iso(c.now - 864e5)) >= 5) err('RATE_LIMITED');
  if (d === null) err('BAD_INPUT');      // the Postgres version failed on the NOT NULL column here
  limit(c, 'waitlist', 10, 3600e3);
  const part = ['morning', 'afternoon', 'evening'].includes(txt(p.part)) ? txt(p.part) : 'any';
  insert(c.db, 'waitlist', {
    id: newId(), business_id: b.id, service_id: s.id, day: d, part, qty: Math.max(1, int(p.qty, 1)),
    name: left(btrim(txt(p.name)), 80), phone: vPhone, created_at: c.nowIso,
  });
  return { ok: true };
}

// ───────────────────────── payments (Moyasar) ─────────────────────────

export function pub_attach_payment(c, p) {
  const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ? AND token_hash = ?', uuid(p.booking_id), hash(txt(p.token)));
  if (!bk) err('NOT_FOUND');
  const mid = txt(p.moyasar_id) ?? '';
  if (!/^[A-Za-z0-9_-]{6,80}$/.test(mid)) err('BAD_INPUT');
  if (bk.moyasar_id != null && bk.moyasar_id !== mid) err('NOT_ALLOWED');
  update(c.db, 'bookings', { moyasar_id: mid }, 'id = ?', bk.id);
  return { ok: true };
}

export function pub_payment_status(c, p) {
  const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ? AND token_hash = ?', uuid(p.booking_id), hash(txt(p.token)));
  if (!bk) err('NOT_FOUND');
  return {
    status: bk.status, paid_halalas: bk.paid_halalas, due_now_halalas: bk.due_now_halalas,
    hold_until: bk.hold_until, pay_flag: bk.pay_flag, moyasar_id: bk.moyasar_id,
  };
}

export function svc_payment_context(c, p) {
  const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ?', uuid(p.booking_id));
  if (!bk) err('NOT_FOUND');
  return {
    booking_id: bk.id, business_id: bk.business_id, status: bk.status, moyasar_id: bk.moyasar_id,
    due_now_halalas: bk.due_now_halalas, currency: 'SAR',
    secret_key: val(c.db, 'SELECT moyasar_sk FROM business_secrets WHERE business_id = ?', bk.business_id),
  };
}

/** Idempotent: the payment check may call it several times for the same payment. */
export function svc_confirm_payment(c, p) {
  const bk = one(c.db, 'SELECT * FROM bookings WHERE id = ?', uuid(p.booking_id));
  if (!bk) err('NOT_FOUND');
  const amount = int(p.amount_halalas, -1);
  const mid = txt(p.moyasar_id);
  if (bk.moyasar_id != null && bk.moyasar_id !== mid) err('NOT_ALLOWED');
  if (bk.paid_halalas > 0 && bk.moyasar_id === mid) return { ok: true, already: true, status: bk.status };
  if ((txt(p.status) ?? '') !== 'paid' || (txt(p.currency) ?? 'SAR') !== 'SAR') return { ok: false, reason: 'NOT_PAID', status: bk.status };
  const b = business(c, bk.business_id);

  if (amount !== bk.due_now_halalas) {
    update(c.db, 'bookings', { pay_flag: 'amount_mismatch', moyasar_id: mid, paid_halalas: Math.max(amount, 0) }, 'id = ?', bk.id);
    notification(c, { kind: 'payment_flag', title_ar: `مبلغ دفع غير مطابق · ${b.name_ar}`, title_en: `Payment amount mismatch · ${b.name_en}`,
      body_ar: bk.ref, body_en: bk.ref, url: `/admin/#/businesses/${b.id}`, ref_id: bk.id });
    return { ok: false, reason: 'AMOUNT_MISMATCH' };
  }

  if (bk.status === 'pending_payment' || bk.status === 'confirmed') {
    update(c.db, 'bookings', { status: 'confirmed', paid_halalas: amount, moyasar_id: mid, hold_until: null }, 'id = ?', bk.id);
    if (bk.status === 'pending_payment') ownerAlert(c, 'booked', bk.id);
    return { ok: true, status: 'confirmed' };
  }

  // Paid after the hold ran out. Keep the booking if its time is still free; otherwise flag a refund.
  if (bk.status === 'expired') {
    const st = ms(bk.starts_at);
    const free = slots(c, { svc: bk.service_id, day: riyadhDay(st), section: bk.section_id, staff: bk.staff_id ?? null,
      qty: bk.qty, loc: bk.location, ignore: bk.id, owner: true }).some((x) => x.st === st);
    if (free) {
      try {
        update(c.db, 'bookings', { status: 'confirmed', paid_halalas: amount, moyasar_id: mid, hold_until: null }, 'id = ?', bk.id);
        ownerAlert(c, 'booked', bk.id);
        return { ok: true, status: 'confirmed', late: true };
      } catch (e) {
        if (!isExclusion(e)) throw e;
      }
    }
    update(c.db, 'bookings', { pay_flag: 'needs_refund', paid_halalas: amount, moyasar_id: mid }, 'id = ?', bk.id);
    notification(c, { kind: 'payment_flag', title_ar: `دفعة تحتاج استرداداً · ${b.name_ar}`, title_en: `Payment needs a refund · ${b.name_en}`,
      body_ar: bk.ref, body_en: bk.ref, url: `/admin/#/businesses/${b.id}`, ref_id: bk.id });
    return { ok: false, reason: 'NEEDS_REFUND' };
  }

  return { ok: false, reason: 'BAD_STATE', status: bk.status };
}

/**
 * Payments that were started but never settled: the customer may have paid and closed the page before it told us.
 * The server asks Moyasar about these itself (http.js recheckPayments). Looks back one day.
 */
export function svc_open_payments(c) {
  return all(c.db, `SELECT id, moyasar_id FROM bookings WHERE moyasar_id IS NOT NULL AND paid_halalas = 0
      AND status IN ('pending_payment','expired') AND created_at > ? ORDER BY created_at LIMIT 40`, iso(c.now - 864e5));
}

export function svc_expire_holds(c) {
  const r = run(c.db, `UPDATE bookings SET status = 'expired' WHERE status = 'pending_payment' AND hold_until <= ?`, c.nowIso);
  return { expired: Number(r.changes) };
}

/** Cheap version check for the live doorbell's polling fallback (and the admin channel: nil uuid). */
export function pub_live(c, p) {
  const lp = one(c.db, 'SELECT catalog_v, slots_v, admin_v FROM live_pings WHERE business_id = ?', uuid(p.business_id));
  return lp ? { catalog: lp.catalog_v, slots: lp.slots_v, admin: lp.admin_v } : { catalog: 0, slots: 0, admin: 0 };
}

export { ApiError, obj, bool };
