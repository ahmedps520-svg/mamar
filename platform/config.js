// Mamar — where the sites find their backend: Mamar's own ForgeBase (see platform/forgebase/README.md).
// Everything here is public by design: the project URL and anon key are meant to ship to browsers (what
// the key can do is limited by ForgeBase). Secret keys never go in this repo.

// Written by platform/forgebase/setup.mjs — re-run it if the project or its public address changes.
export const FORGEBASE_URL = 'https://salmanalghamdi.tailaacd46.ts.net/p/rcqpmobndclconwzwbsw';
export const FORGEBASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJmb3JnZWJhc2UiLCJyZWYiOiJyY3FwbW9ibmRjbGNvbnd6d2JzdyIsInJvbGUiOiJhbm9uIiwia2lkIjoiM2Y4ZTgxNmQtNDJiZS00MmE0LTg2ZjgtYjM3ODk5ZGNlYzFkIiwiaWF0IjoxNzkzNDUwNjM3fQ.Fsi-B6N0kaeq2AH45g3gL0PMCYtuK4aKaIEa7FuoseI';

/** The `api` edge function: every booking, owner, admin and chat call goes through it. */
export const API = `${FORGEBASE_URL}/functions/v1/api`;

export const SITE = 'https://mamar.site';
export const GITHUB_REPO = 'ahmedps520-svg/mamar';        // where /b/<name>/ pages are published
export const STUDIO = {
  whatsapp: '966559797724',
  email: 'contact@mamar.site',
};

// Pinned third-party scripts (exact versions, loaded only when needed).
export const VENDOR = {
  supabase: 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.117.2/+esm',   // ForgeBase speaks its realtime protocol
  moyasarJs: 'https://cdn.moyasar.com/mpf/1.15.0/moyasar.js',
  moyasarCss: 'https://cdn.moyasar.com/mpf/1.15.0/moyasar.css',
  leafletJs: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js',
  leafletCss: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css',
};

/** Where the platform itself is served from (works inside the embed iframe and on mamar.site). */
export const PLATFORM_ORIGIN = new URL(import.meta.url).origin;

/**
 * 'local' → the dev server (mamar/dev/server.js): the same API code over a local SQLite file, no accounts.
 * 'cloud' → ForgeBase. Local mode is automatic on localhost; ?api=cloud forces ForgeBase for testing.
 */
export function backend() {
  const host = new URL(import.meta.url).hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
  let force = null;
  try { force = new URLSearchParams(globalThis.location?.search || '').get('api'); } catch { /* not a browser */ }
  if (force === 'cloud' || force === 'local') return force;
  return isLocal ? 'local' : 'cloud';
}

export const cloudReady = () => Boolean(FORGEBASE_URL && FORGEBASE_ANON_KEY && !FORGEBASE_URL.endsWith('/REF'));
