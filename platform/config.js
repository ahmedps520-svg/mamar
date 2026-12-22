// Mamar — where the sites find their backend: Mamar's API on Cloudflare (see platform/server/README.md).
// Everything here is public by design. Secret keys never go in this repo.

/** The API (a Cloudflare Worker): every booking, owner, admin, chat and sign-in call goes through it. */
export const API = 'https://mamar-api.alfikr.workers.dev';

export const SITE = 'https://mamar.site';
export const GITHUB_REPO = 'ahmedps520-svg/mamar';        // where /b/<name>/ pages are published
export const STUDIO = {
  whatsapp: '966559797724',
  email: 'contact@mamar.site',
};

// Pinned third-party scripts (exact versions, loaded only when needed). The browser refuses Leaflet if its file ever
// changes. Moyasar's server doesn't send the header that check needs (no CORS), so only its version is pinned.
export const VENDOR = {
  moyasarJs: 'https://cdn.moyasar.com/mpf/1.15.0/moyasar.js',
  moyasarCss: 'https://cdn.moyasar.com/mpf/1.15.0/moyasar.css',
  leafletJs: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js',
  leafletJsHash: 'sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH',
  leafletCss: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css',
  leafletCssHash: 'sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H',
};

/** Where the platform itself is served from (works inside the embed iframe and on mamar.site). */
export const PLATFORM_ORIGIN = new URL(import.meta.url).origin;

/**
 * 'local' → the dev server (mamar/dev/server.js): the same API code over a local SQLite file, no accounts.
 * 'cloud' → the API on Cloudflare. Local mode is automatic on localhost; ?api=cloud forces the cloud for testing.
 */
export function backend() {
  const host = new URL(import.meta.url).hostname;
  const isLocal = host === 'localhost' || host === '127.0.0.1' || host.endsWith('.localhost');
  let force = null;
  try { force = new URLSearchParams(globalThis.location?.search || '').get('api'); } catch { /* not a browser */ }
  if (force === 'cloud' || force === 'local') return force;
  return isLocal ? 'local' : 'cloud';
}

export const cloudReady = () => /^https?:\/\/[^/]+$/.test(API);
