# Mamar on ForgeBase

Everything mamar.site needs from a server runs on **Mamar's own ForgeBase**, on Ahmed's PC:

- Mamar Booking: the booking flow, the `/manage/` owner app and the `/admin/` app
- the website assistant
- the Sweatpants vs Dory page

There is no Supabase any more.

```
mamar.site, client sites (embed.js), the match page
        │  HTTPS
        ▼
Cloudflare tunnel  https://api.forgebase.art   (only the API; the Studio stays private)
        │
        ▼
ForgeBase gateway :7701  ─►  project "Mamar"
                               ├─ edge function  api   (all the logic: platform/forgebase/api)
                               ├─ main.db         SQLite: every table, browsable in the Studio
                               ├─ Realtime        live_pings → every open booking page and dashboard
                               ├─ Auth            email sign-in links (Mamar-designed email)
                               ├─ Storage         logos bucket (public)
                               └─ Email           notification + sign-in emails (SMTP relay)
```

## What runs where

| Piece | File | Notes |
|---|---|---|
| Schema | `api/lib/schema.js` | Same tables and columns as the Postgres version. Ranges are split into `_from`/`_to` columns, and JSON is stored as text. Triggers bump `live_pings` and stop one staff member from being double-booked. |
| API | `api/rpc/*.js` | `pub_*` is open to anyone, `own_*` to business members, `adm_*` to Ahmed, and `svc_*` to the server only. Each call is one SQLite transaction. |
| Edge function | `api/index.js` | `POST /api/rpc/<name>`, `/api/chat`, `/api/vapid`, `/api/test-email`, `/api/upload`, `/api/moyasar`. It sends push and email after a call that raised a notification. |
| Setup | `setup.mjs` | Creates or updates the project, deploys the function, seeds data, and writes `platform/config.js`. Safe to re-run. |
| Local dev | `../../dev/server.js` | The same API code over a local SQLite file (`%LOCALAPPDATA%\mamar-local`). Run `npm test` for 71 tests. |

## Day to day

- **Change the API:** edit `platform/forgebase/api/…`, run `cd mamar/dev && npm test`, run `node platform/forgebase/setup.mjs` to redeploy, then push.
- **See the data:** Studio → **Mamar** → Database. The Studio shows everything, but edit rows by hand only when you mean to. The API's rules don't apply there.
- **Sweatpants match:** Studio → Database → `bet_matches`. Kick-off is UTC. For example, 20:00 Jeddah on 5 Nov is `2026-11-05T17:00:00.000Z`. Set `status` to `live` or `full_time` with `score_a`/`score_b`. Every phone updates and nothing needs redeploying.
- **Concurrency check:** `node dev/scripts/race.mjs` sends 30 people at 10 karts. Exactly 10 must get in.

## Needs to stay true

- **The PC is the server.** Bookings, the assistant and the dashboards work only while this PC is on and ForgeBase (with its Cloudflare tunnel) is running.
  - Studio → System → Startup: start at Windows login.
  - Don't let the PC sleep.
- **The public address** is ForgeBase's Cloudflare tunnel on the spare PC (`salmanalghamdi`): `https://api.forgebase.art/p/<ref>`. Visitors' IPs come from Cloudflare's `CF-Connecting-IP`.
  - Until 20 Nov 2026 it was Tailscale Funnel (`salmanalghamdi.tailaacd46.ts.net`). When that went away, every Mamar page lost its backend.
  - If the address changes again, update three places: `MAMAR_PUBLIC_URL` (then re-run `setup.mjs`, which rewrites `platform/config.js` and the function's `PUBLIC_URL`), and the Sweatpants page's own copy in `assets/js/main.js`.
- **Secrets live only in ForgeBase**, under Studio → Mamar → Developer → Environment:
  - `ANTHROPIC_API_KEY`
  - `EMAIL_API_KEY` (made by setup)
  - the SMTP password (Email → SMTP)

  The anon key in `config.js` is public by design.
- **Backups:** Studio → Backups. Schedule a daily full backup to a folder that is synced off this PC.
