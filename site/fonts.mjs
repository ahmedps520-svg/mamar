// Google Fonts for mamar.site, cut down to the glyphs the pages really use.
// build.mjs renders every page first, then asks fontLinks() for each language: the families and weights below are the
// ones site.css uses on that language's pages, and `text=` asks Google for only the characters that appear in those
// pages and in the scripts that write text on them. One URL per language, so it's cached across pages.
// (Fonts stay on Google: no files are self-hosted.)
import fs from 'node:fs';

const CSS2 = 'https://fonts.googleapis.com/css2';

// Which families each language's CSS uses (see --ff-* in assets/css/site.css):
//  ar  body IBM Plex Sans Arabic, display Readex Pro, Latin bits (logo, numbers, the stack marquee) Inter,
//      big numerals Instrument Serif (upright only: Arabic headings never use the italic)
//  en  display Instrument Serif (upright + italic), body Inter, labels JetBrains Mono; Readex Pro only draws "ممر" and "ع"
const FAMILIES = {
  ar: [['Readex+Pro', 'wght@400;500;600'], ['IBM+Plex+Sans+Arabic', 'wght@400;500;600'], ['Inter', 'wght@400;500;600'], ['Instrument+Serif', '']],
  en: [['Instrument+Serif', 'ital@0;1'], ['Inter', 'wght@400;500;600'], ['JetBrains+Mono', 'wght@400;500']],
  enArabic: [['Readex+Pro', 'wght@500;600']],
};

const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
// Arabic letters, marks, digits and punctuation: always there on Arabic pages, because the chat assistant's replies
// and what visitors type aren't in the HTML.
const ARABIC = String.fromCharCode(...Array.from({ length: 0x0652 - 0x0621 + 1 }, (_, i) => 0x0621 + i), ...Array.from({ length: 10 }, (_, i) => 0x0660 + i)) + '،؛؟ـ٫٬';
const isArabic = (c) => c >= '\u0600' && c <= '\u06FF';

const decode = (s) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|(amp|lt|gt|quot|apos|nbsp));/gi, (_, d, h, n) =>
  d ? String.fromCodePoint(+d) : h ? String.fromCodePoint(parseInt(h, 16)) : { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00A0' }[n.toLowerCase()]);

/** Every character a font could be asked to draw, from page HTML and script sources (emoji and controls left out). */
export function charsOf(texts) {
  const set = new Set();
  for (const t of texts) for (const c of decode(t)) {
    const cp = c.codePointAt(0);
    if (cp >= 0xA0 && cp <= 0x27BF) set.add(c);
  }
  return set;
}

const url = (fams, text) => `${CSS2}?${fams.map(([f, a]) => `family=${f}${a ? ':' + a : ''}`).join('&')}&display=swap&text=${encodeURIComponent(text)}`;
const link = (href) => `<link rel="stylesheet" href="${href.replace(/&/g, '&amp;')}">`;

const text = (...parts) => [...new Set(parts.join(''))].sort().join('');

// On English pages Readex Pro only draws these (site.css: .logo__ar, .seg a[lang="ar"], .art--rtl b,
// .v-site__lang b:first-child, .v-ios__icon), so its request takes just their characters.
const READEX_EN = /<(\w+)\b[^>]*\b(?:class="[^"]*\b(?:logo__ar|art--rtl|v-site__lang|v-ios__icon)\b[^"]*"|lang="ar")[^>]*>([\s\S]*?)<\/\1>/g;
export const readexChars = (htmls) => new Set(htmls.flatMap((h) => [...h.matchAll(READEX_EN)].flatMap((m) => [...decode(m[2].replace(/<[^>]+>/g, ''))])).filter((c) => c.trim()));

/** The <link> tags for one language, given the characters in its pages and in the scripts that write on them
 *  (and, for English, the characters Readex Pro draws there: see readexChars). */
export function fontLinks(lang, pageChars, scriptChars, enReadex) {
  if (lang === 'ar') return link(url(FAMILIES.ar, text(ASCII, ARABIC, ...pageChars, ...scriptChars)));
  const latin = [...pageChars, ...scriptChars].filter((c) => !isArabic(c));
  return [link(url(FAMILIES.en, text(ASCII, ...latin))), enReadex.size && link(url(FAMILIES.enArabic, text(...enReadex)))].filter(Boolean).join('\n');
}

/** Text the site's own scripts can put on the page (the quiz, the chat widget). */
export const scriptTexts = (root) => ['assets/js/site.js', 'assets/js/chat.js'].map((f) => fs.readFileSync(new URL(f, root), 'utf8'));
