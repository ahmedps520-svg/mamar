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
| `site/pages/home.mjs` | the homepage sections |
| `site/pages/service.mjs` | the template for `/services/<slug>/` |
| `site/visuals.mjs` | the little live UIs on the service cards |
| `site/lib.mjs` | `<head>` (SEO, hreflang, JSON-LD), header, footer, quiz dialog, icons |
| `assets/css/site.css`, `assets/js/site.js` | design and interactions |
| `assets/css/chat.css`, `assets/js/chat.js` | the AI assistant (Claude Haiku, via the `chat` Edge Function) |

**Never edit the generated `index.html` files by hand** — change `site/` and run the build.

Adding a project: add it to `WORK` in `site/content.mjs` (with an honest `status`: client, own or concept) and put
three pictures in `assets/img/work/`: `<img>-w.webp` (computer, 1800 wide), `<img>-p.webp` (phone, 860 wide), both without
the site's own menu bar, and `<img>-arch.webp` (1000×820, for the arches on the websites page). Then update the work line in
the chat assistant's prompt (`platform/server/api/chat.js`).

## Language

- Arabic at `/`, English at `/en/` — real separate pages with `hreflang`, so both can rank.
- The ع / EN switch is a link to the other page; the choice is remembered in `localStorage`
  (`mamar-lang`), and someone who chose English and comes back to `/` is sent to `/en/`.
- Arabic is never letter-spaced (it breaks the joins between letters).

## Look

White paper, ink text and the logo's orange (`#D2421B` under white text). One typeface, Rubik, for both languages. The only
curve is the logo's arch: the first screen holds the real booking system in two arches, the work rises through arches as you
scroll, the price is worked out inside one, and the page closes under one. Always light: there is no theme switch.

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
