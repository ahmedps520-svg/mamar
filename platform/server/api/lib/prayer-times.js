// Mamar API · prayer times for the cities a business can be in, worked out with the Umm al-Qura method (platform/prayer.js).
// A business in a city that isn't here would silently get no prayer pauses, so the admin API refuses other cities.
import { all, run, val } from './db.js';
import { prayerYear, JEDDAH } from '../../../prayer.js';

export const CITIES = {
  jeddah: JEDDAH,
  makkah: { lat: 21.4225, lng: 39.8262, tz: 3 },
  madinah: { lat: 24.4686, lng: 39.6142, tz: 3 },
  taif: { lat: 21.2703, lng: 40.4158, tz: 3 },
  riyadh: { lat: 24.7136, lng: 46.6753, tz: 3 },
  dammam: { lat: 26.4207, lng: 50.0888, tz: 3 },
};

/** Keep one city's times at least 90 days ahead (a booking can be made up to 90 days ahead). */
export function topUpCity(db, city, now = Date.now()) {
  if (!Object.hasOwn(CITIES, city)) return false;
  const last = val(db, 'SELECT max(day) FROM prayer_times WHERE city = ?', city);
  if (last && last >= new Date(now + 90 * 864e5).toISOString().slice(0, 10)) return false;
  const from = new Date(now + 3 * 3600e3 - 7 * 864e5).toISOString().slice(0, 10);
  for (const p of prayerYear(from, 400, CITIES[city])) {
    run(db, `INSERT INTO prayer_times (city, day, fajr, dhuhr, asr, maghrib, isha) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (city, day) DO UPDATE SET fajr = excluded.fajr, dhuhr = excluded.dhuhr, asr = excluded.asr,
      maghrib = excluded.maghrib, isha = excluded.isha`, city, p.day, p.fajr, p.dhuhr, p.asr, p.maghrib, p.isha);
  }
  return true;
}

/** Every city a business is in, and always Jeddah. */
export function topUpAll(db, now = Date.now()) {
  const cities = new Set(['jeddah', ...all(db, 'SELECT DISTINCT city FROM businesses').map((r) => r.city)]);
  return [...cities].filter((c) => topUpCity(db, c, now));
}
