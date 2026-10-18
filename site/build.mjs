// node site/build.mjs → writes the marketing pages (Arabic at /, English at /en/), sitemap.xml and robots.txt.
// The pages are static HTML on purpose: Google sees every word without running JavaScript.
// Edit site/*.mjs, never the generated index.html files.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SITE, SERVICES } from './content.mjs';
import { home } from './pages/home.mjs';
import { service } from './pages/service.mjs';
import { homeUrl, serviceUrl } from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (urlPath, html) => {
  const file = path.join(ROOT, urlPath, 'index.html');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, html);
  return urlPath;
};

const pairs = [];
for (const lang of ['ar', 'en']) out(homeUrl(lang), home(lang));
pairs.push([homeUrl('ar'), homeUrl('en'), '1.0']);
for (const s of SERVICES) {
  for (const lang of ['ar', 'en']) out(serviceUrl(lang, s.slug), service(lang, s));
  pairs.push([serviceUrl('ar', s.slug), serviceUrl('en', s.slug), '0.8']);
}

const today = new Date().toISOString().slice(0, 10);
const alts = (a, e) => `    <xhtml:link rel="alternate" hreflang="ar" href="${SITE}${a}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${e}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${a}"/>`;
const urls = pairs.flatMap(([a, e, pr]) => [a, e].map((u) => `  <url>\n    <loc>${SITE}${u}</loc>\n    <lastmod>${today}</lastmod>\n    <priority>${pr}</priority>\n${alts(a, e)}\n  </url>`));
urls.push(`  <url>\n    <loc>${SITE}/start/</loc>\n    <lastmod>${today}</lastmod>\n    <priority>0.6</priority>\n  </url>`);
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);

fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /manage/\nDisallow: /dev/\n\nSitemap: ${SITE}/sitemap.xml\n`);

console.log(`built ${pairs.length * 2} pages + sitemap.xml (${urls.length} urls) + robots.txt`);
