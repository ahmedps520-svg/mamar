// node site/build.mjs → writes the marketing pages (Arabic at /, English at /en/), sitemap.xml and robots.txt,
// and refreshes the "get it" bar on the booking demos (demo/*/index.html) so its price comes from the same sheet.
// The pages are static HTML on purpose: Google sees every word without running JavaScript.
// Edit site/*.mjs, never the generated index.html files.
// Prices come from the live price sheet (falls back to the seed; MAMAR_PRICES=seed skips the network): see prices.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PRICE_SOURCE } from './prices.mjs';
import { SITE, SERVICES, PRICE, nf, startUrl } from './content.mjs';
import { home } from './pages/home.mjs';
import { service } from './pages/service.mjs';
import { homeUrl, serviceUrl, FONTS_SLOT } from './lib.mjs';
import { charsOf, fontLinks, scriptTexts, readexChars } from './fonts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toISOString().slice(0, 10);
const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();

/* 1. render every page in memory */
const pages = [];   // { lang, url, html }
const pairs = [];
for (const lang of ['ar', 'en']) pages.push({ lang, url: homeUrl(lang), html: home(lang) });
pairs.push([homeUrl('ar'), homeUrl('en'), '1.0']);
for (const s of SERVICES) {
  for (const lang of ['ar', 'en']) pages.push({ lang, url: serviceUrl(lang, s.slug), html: service(lang, s) });
  pairs.push([serviceUrl('ar', s.slug), serviceUrl('en', s.slug), '0.8']);
}

/* 2. fonts: one request per language, cut to the characters those pages (and their scripts) draw */
const scriptChars = charsOf(scriptTexts(pathToFileURL(ROOT + path.sep)));
const visible = (html) => html.replace(/<head>[\s\S]*?<\/head>/, '');
const htmlOf = (lang) => pages.filter((p) => p.lang === lang).map((p) => visible(p.html));
const links = Object.fromEntries(['ar', 'en'].map((lang) => [lang, fontLinks(lang, charsOf(htmlOf(lang)), scriptChars, readexChars(htmlOf(lang)))]));

/* 3. write them */
const fileOf = (url) => path.join(ROOT, url, 'index.html');
for (const p of pages) {
  const file = fileOf(p.url);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, p.html.replace(FONTS_SLOT, links[p.lang]));
}

/* 4. sitemap: lastmod is the day a page last really changed — its last commit, or today if this build changed it */
function lastmod(rel) {
  try {
    const changed = git('status', '--porcelain', '--', rel);
    return changed ? today : git('log', '-1', '--format=%cs', '--', rel) || today;
  } catch { return today; }
}
const rel = (url) => path.relative(ROOT, fileOf(url)).split(path.sep).join('/');
const alts = (a, e) => `    <xhtml:link rel="alternate" hreflang="ar" href="${SITE}${a}"/>\n    <xhtml:link rel="alternate" hreflang="en" href="${SITE}${e}"/>\n    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}${a}"/>`;
const urls = pairs.flatMap(([a, e, pr]) => [a, e].map((u) => `  <url>\n    <loc>${SITE}${u}</loc>\n    <lastmod>${lastmod(rel(u))}</lastmod>\n    <priority>${pr}</priority>\n${alts(a, e)}\n  </url>`));
urls.push(`  <url>\n    <loc>${SITE}/start/</loc>\n    <lastmod>${lastmod('start')}</lastmod>\n    <priority>0.6</priority>\n  </url>`);
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`);

fs.writeFileSync(path.join(ROOT, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /admin/\nDisallow: /manage/\nDisallow: /dev/\n\nSitemap: ${SITE}/sitemap.xml\n`);

/* 5. the booking demos: a slim bar that says what they are and where to get one (between the markers, before the header) */
const BAR_START = '<!-- mamar-demo-bar: written by site/build.mjs -->', BAR_END = '<!-- /mamar-demo-bar -->';
const demoBar = `${BAR_START}
<style>
  .mamar-bar { position: sticky; top: 0; z-index: 21; display: block; padding: calc(env(safe-area-inset-top) + 8px) max(14px, env(safe-area-inset-right)) 8px max(14px, env(safe-area-inset-left));
    background: #0D101B; color: #F4F1EA; font-size: 13px; line-height: 20px; font-weight: 500; text-align: center; text-decoration: none; border-bottom: 1px solid rgba(255,255,255,.1);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .mamar-bar b { color: #FF7A59; font-weight: 600; }
  .mamar-bar:hover b, .mamar-bar:focus-visible b { text-decoration: underline; text-underline-offset: 3px; }
  .mamar-bar:focus-visible { outline: 2px solid #FF7A59; outline-offset: -4px; }
  .top { top: calc(env(safe-area-inset-top) + 37px); }
  @media (max-width: 380px) { .mamar-bar { font-size: 12px; padding-inline: max(10px, env(safe-area-inset-left)); } }
</style>
<a class="mamar-bar ar" href="${startUrl('ar')}">عرض تجريبي لنظام حجز ممر · <b>احصل عليه من ${nf(PRICE.base)} ر.س ←</b></a>
<a class="mamar-bar en" href="${startUrl('en')}">Demo of Mamar Booking · <b>get it from ${nf(PRICE.base)} SAR →</b></a>
${BAR_END}`;
let demos = 0;
for (const d of fs.readdirSync(path.join(ROOT, 'demo'), { withFileTypes: true })) {
  const file = path.join(ROOT, 'demo', d.name, 'index.html');
  if (!d.isDirectory() || !fs.existsSync(file)) continue;
  let html = fs.readFileSync(file, 'utf8');
  if (!html.includes('/book/embed.js')) continue;                         // only the booking demos
  const a = html.indexOf(BAR_START), b = html.indexOf(BAR_END);
  if (a >= 0 && b > a) html = html.slice(0, a) + demoBar + html.slice(b + BAR_END.length);
  else if (html.includes('<header class="top">')) html = html.replace('<header class="top">', `${demoBar}\n<header class="top">`);
  else { console.warn(`demo/${d.name}: no <header class="top"> to put the bar before`); continue; }
  fs.writeFileSync(file, html);
  demos++;
}

console.log(`built ${pages.length} pages + sitemap.xml (${urls.length} urls) + robots.txt + ${demos} demo bars · prices from the ${PRICE_SOURCE}`);
