// Google Fonts for mamar.site, cut down to the glyphs the pages really use.
// build.mjs renders every page first, then asks fontLinks() for each language: the weights below are the
// ones site.css uses, and `text=` asks Google for only the characters that appear in those
// pages and in the scripts that write text on them. One URL per language, so it's cached across pages.
// (Fonts stay on Google: no files are self-hosted.)
import fs from 'node:fs';

const CSS2 = 'https://fonts.googleapis.com/css2';

// Rubik is drawn for Arabic and Latin together, so both languages (and mixed lines) share one typeface.
const FAMILY = [['Rubik', 'wght@400;500;600']];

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

/** The <link> tag for one language, given the characters in its pages and in the scripts that write on them. */
export const fontLinks = (lang, pageChars, scriptChars) =>
  link(url(FAMILY, text(ASCII, lang === 'ar' ? ARABIC : '', ...pageChars, ...(lang === 'ar' ? scriptChars : [...scriptChars].filter((c) => !isArabic(c))))));

/** Text the site's own scripts can put on the page (the quiz, the chat widget). */
export const scriptTexts = (root) => ['assets/js/site.js', 'assets/js/chat.js'].map((f) => fs.readFileSync(new URL(f, root), 'utf8'));
