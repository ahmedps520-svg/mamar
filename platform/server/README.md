# Mamar API on Cloudflare

Everything mamar.site needs from a server runs as **one Cloudflare Worker, `mamar-api`** (moved off ForgeBase on 17 Dec 2026):

- Mamar Booking: the booking flow, the `/manage/` owner app, the `/admin/` app and client embeds (`book/embed.js`)
- the mamar.site assistant (`/chat`) and Uslub's Engineer Shatha (`/shatha`)
- the Sweatpants vs Dory match page

```
mamar.site, client sites (embed.js), Uslub, the match page
        │  HTTPS  https://mamar-api.<account>.workers.dev   (the address is API in platform/config.js)
        ▼
Worker  worker.js  ─►  one Durable Object "mamar" (class Mamar)
                         ├─ SQLite          every table (api/lib/schema.js), logos too (table files)
                         ├─ api/http.js     /rpc/<name>, /auth/*, /chat, /shatha, /upload, /files/*, /moyasar, /vapid
                         ├─ /live           WebSockets: rings open booking pages and dashboards when live_pings changes
                         ├─ Web Push        api/lib/webpush.js (its own VAPID keys, kept in app_secrets)
                         └─ email           Gmail over SMTP (api/lib/smtp.js): sign-in codes and links, and alerts
```

## Why it's built this way

- **One Durable Object, not D1.** Every API call runs as one synchronous SQLite transaction. That is what stops two people
  from booking the same chair. A Durable Object's SQLite is synchronous and runs one request at a time, so the API code
  (`api/rpc/*.js`) runs unchanged and keeps that guarantee. D1 would mean rewriting every call as async, without real
  transactions. One object holds everything because all businesses together are far below its 10 GB limit.
- **Logos in the same SQLite (`files` table), not R2.** R2 asks for a payment method before it can be turned on, and logos
  are small (2 MB cap). They are served from `/files/<key>` with long caching.
- **Gmail SMTP, not Resend.** It needs no DNS records at GoDaddy. Ahmed creates a Gmail app password once and that's it.
- **workers.dev, not api.mamar.site.** A custom domain on a Worker needs mamar.site's DNS on Cloudflare, but it is at GoDaddy.
  Moving it is Ahmed's call. If he does, change `API` in `platform/config.js`, Uslub's `data-endpoint` and the match page's `API`.
- **Sign-in is ours** (`api/auth.js`): one email with a one-time link and a 6-digit code (both valid 60 minutes, and
  using one uses up the other), then a session. Nobody has a password. The code exists for the iPhone Home Screen
  app: iOS opens emailed links in Safari, whose storage the app doesn't share, so the app signs in by the code typed
  into it (`/auth/verify-code`). Only the newest code counts; 5 wrong guesses use it up and 20 in a day stop codes
  for that address until the next day (the link still works). Only hashes are stored.
  Emails go only to addresses we know: `admin_emails`, invited owners (`member_invites`), and existing members.

## What runs where

| Piece | File | Notes |
|---|---|---|
| Worker + object | `worker.js` | Sends every request to the one object. On a new version it creates tables and seeds demo + Haircube into an empty database. It also keeps prayer times 90 days ahead. |
| Routes | `api/http.js` | CORS is open. `svc_*` calls are refused from outside. Push and email go out after the answer (Ahmed: requests, messages, payment problems; a business’s own people: bookings, cancellations, moves). `gate()` answers preflights, `/health` and oversized bodies before the object is woken. |
| API | `api/rpc/*.js` | `pub_*` is open to anyone, `own_*` to business members, `adm_*` to Ahmed, and `svc_*` to the server only. |
| Schema | `api/lib/schema.js` | Triggers bump `live_pings` and stop one staff member from being double-booked. **A new column on an existing table goes in two places:** its `CREATE TABLE` and `ADDED_COLUMNS`. |
| Local dev | `../../dev/server.js` | The same API code over a local SQLite file (`%LOCALAPPDATA%\mamar-local`). Run `npm test` in `mamar/dev`. |
| Config | `wrangler.toml` | Name, the object binding, the free-plan SQLite class. |

## First time (Ahmed types these, one at a time, in `mamar\platform\server`)

```powershell
npm install
```

```powershell
npx wrangler login
```

That opens your browser. Approve, then come back.

```powershell
npx wrangler deploy
```

It prints the address, `https://mamar-api.<something>.workers.dev`. That goes in `API` in `platform/config.js` (Claude does this).

Secrets: each command asks for the value. Paste it and press Enter. Nothing is shown, and nothing goes in the repo.

```powershell
npx wrangler secret put ANTHROPIC_API_KEY
```

```powershell
npx wrangler secret put GMAIL_USER
```

(the Gmail address the emails come from, e.g. contact@… or your Gmail)

```powershell
npx wrangler secret put GMAIL_APP_PASSWORD
```

(make one at https://myaccount.google.com/apppasswords. It needs 2-step verification on that Google account.)

Optional: `NOTIFY_EMAIL` is where alerts go. It defaults to `GMAIL_USER`.

Then on your phone: open mamar.site/admin, sign in with the emailed code (or link), More → turn on notifications again.
The push keys are new on Cloudflare, so old phone subscriptions don't carry over.

## Day to day

- **Change the API:** edit `platform/server/api/…`, run `cd mamar/dev && npm test`, then `npx wrangler deploy` in `platform/server`, then push.
- **Check it works:** `node platform/server/smoke.mjs <API address>` books and cancels a test slot at Ward Barber, checks the live socket and double-booking.
- **Concurrency check:** `node dev/scripts/race.mjs <API address>` sends 30 people at 10 karts. Exactly 10 must get in. (It leaves the bookings. Use it on a test copy, not on real data.)
- **Logs:** `npx wrangler tail` shows requests and errors as they happen.
- **See or edit the data:** open https://dash.cloudflare.com/?to=/:account/workers/durable-objects and pick the `Mamar` namespace of `mamar-api`. Then press **Data Studio** and enter the object name `mamar`. Edit rows by hand only when you mean to: the API's rules don't apply there.
- **Sweatpants match:** in Data Studio, table `bet_matches`, row `sweatpants-vs-dory`.
  - Kick-off is UTC. For example, 20:00 Jeddah on 5 Nov is `2026-11-05T17:00:00.000Z`.
  - Set `status` to `live` or `full_time`, with `score_a` (Sweatpants) and `score_b` (Dory).
  - Every phone updates and nothing needs redeploying.

## Needs to stay true

- **Limits on public forms** are per caller (`limit()` in `api/lib/core.js`; only a hash of the address is kept, for two days): 8 bookings per business in 10 minutes and 30 a day, 5 setup requests an hour, 10 waitlist entries an hour. One address can make 300 requests a minute in all (`wrangler.toml`). Alert emails stop at 100 a day, so sign-in codes always have room.
- **Payments** that were started and never confirmed are checked with Moyasar by the object’s alarm, for a day.
- **Free plan limits** (per day): 100,000 requests, and refused ones count too: many addresses together could still use it up until 3 a.m. Riyadh time. Open pages check in every 5 minutes while their live socket is up, and every 30 s when it isn't. The schema and seed run only when their version changes.
- **Secrets live only in Cloudflare:** `ANTHROPIC_API_KEY`, `GMAIL_USER`, `GMAIL_APP_PASSWORD`. Sign-in and push keys are generated by the object itself and kept in its `app_secrets` table.
- **Backups:** Cloudflare keeps 30 days of point-in-time history for the object. Restoring needs a small code change (`ctx.storage.getBookmarkForTime`), so ask Claude.
- **The old ForgeBase data** (bookings from 31 Oct to 17 Dec 2026) is still on the spare PC in `C:\ForgeBase\data\projects\rcqpmobndclconwzwbsw`. Never delete it. The Supabase project `mamar-booking` is kept too.
