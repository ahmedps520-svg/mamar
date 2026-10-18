# Mamar — ممر

The website of **Mamar**, a web studio in Jeddah, plus **Mamar Booking** (the booking platform under
`book/`, `start/`, `manage/`, `admin/`, `platform/` — see [`platform/README.md`](platform/README.md)).

Live: **https://mamar.site** (Arabic) · **https://mamar.site/en/** (English)

## The marketing pages are generated

The homepage and the six service pages are plain static HTML, written by a small Node script so
Arabic and English stay in one place and Google sees every word without running JavaScript.

```bash
node site/build.mjs      # writes index.html, en/, services/, en/services/, sitemap.xml, robots.txt
npx --yes serve -l 5200 .
```

| File | What it holds |
|---|---|
| `site/content.mjs` | every word, in both languages: services, plans, FAQ, the quiz, the stack strip |
| `site/projects.source.json` | the eleven projects (names, areas, notes; `spec: true` = unsolicited demo) |
| `site/pages/home.mjs` | the homepage sections |
| `site/pages/service.mjs` | the template for `/services/<slug>/` |
| `site/visuals.mjs` | the little live UIs on the service cards |
| `site/lib.mjs` | `<head>` (SEO, hreflang, JSON-LD), header, footer, quiz dialog, icons |
| `assets/css/site.css`, `assets/js/site.js` | design and interactions |
| `assets/css/chat.css`, `assets/js/chat.js` | the AI assistant (Claude Haiku, via the `chat` Edge Function) |

**Never edit the generated `index.html` files by hand** — change `site/` and run the build.

Adding a project: add it to `site/projects.source.json`, screenshot its live site into
`assets/img/work/<slug>.webp` (1440×900), add its kind (`wash`/`barber`/`other`) in `content.mjs`,
then update the counts in the copy (“11 sites”, “ten below”, “number 12”) and in the chat
assistant's prompt.

## Language

- Arabic at `/`, English at `/en/` — real separate pages with `hreflang`, so both can rank.
- The ع / EN switch is a link to the other page; the choice is remembered in `localStorage`
  (`mamar-lang`), and someone who chose English and comes back to `/` is sent to `/en/`.
- Arabic is never letter-spaced (it breaks the joins between letters).

## Look

| | |
|---|---|
| Canvas | `#0D101B` deep navy (dark, default) · `#F6F3ED` warm paper (light) |
| Accent | `#FF5B35` vermilion |
| Display | Instrument Serif (EN) · Readex Pro (AR) |
| Text | Inter (EN) · IBM Plex Sans Arabic (AR) |
| Signature | the hero's passage of arches — “mamar” means passage — walking forward forever |

Light/dark is a toggle in the header and footer, remembered as `mamar-theme`.

## SEO checklist

- `sitemap.xml` lists every page with its language alternate; `robots.txt` points to it.
- Each page has its own title, description, canonical, `hreflang`, Open Graph image
  (`assets/img/og-*.jpg`, `assets/img/og/*.jpg`) and JSON-LD (Organization, WebSite, Service,
  BreadcrumbList, FAQPage).
- **Google Search Console**: `https://mamar.site/` is verified (18 Oct 2026) through
  `googlee2d3fe76128836b6.html` in the repo root — **never delete that file**. The sitemap is
  submitted there; after changing pages, use URL Inspection → Request indexing.
- Links from other sites help most: the INVTRA footer and every client site should link to
  `https://mamar.site/`.

## Domain

`mamar.site` points at GitHub Pages (the `CNAME` file holds it). `www.mamar.site` has no DNS
record yet — add `CNAME www → ahmedps520-svg.github.io` at the registrar. **Enforce HTTPS** is on
(Settings → Pages), so `http://` redirects to `https://`.

## Honest content

Every number on the site is true today: 11 sites live (4 clients, 6 spec builds marked
“Spec build”, plus INVTRA), booking setup from 3,999 SAR, Care from 499 SAR a month,
INVTRA #1 on Google for its name (checked in Saudi Arabia, October 2026). Update them as
they change — the page's whole argument is that the work is real.
