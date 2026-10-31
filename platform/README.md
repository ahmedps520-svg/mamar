# Mamar Booking

## Where it runs (moved to ForgeBase, Oct 2026)

- **Site:** https://mamar.site/start/ · /b/<name> · /demo/ · /manage/ · /admin/ (GitHub Pages, as before)
- **Backend:** Mamar's own ForgeBase on Ahmed's PC, in the project **Mamar**, reached through Tailscale Funnel. [forgebase/README.md](forgebase/README.md) covers how it fits together, how to redeploy, and what must stay true (the PC stays on).
- **Sign-in:** a link emailed to you. Nobody has a password.
  - You become admin automatically the first time you sign in with ahmedps520@gmail.com or contact@mamar.site.
  - Owners get invited by email from the admin and sign in the same way.
- **Notifications:** the `api` function sends Web Push (it generates its own keys) and an email for every new request or chat message. Turn push on in admin → More on your phone.
- **Not set up yet:**
  - Moyasar payments, only when a client buys deposits
  - the GitHub token for link-preview pages (links already work through 404.html)
- The old Supabase project `mamar-booking` is no longer used. Its SQL is in git history, before the ForgeBase commit.

Mamar Booking is one booking platform that every Mamar client plugs into. All of it lives in this repo, so it deploys to **mamar.site** with your normal `git push`.

| Page | URL | Who uses it |
|---|---|---|
| Setup configurator | `mamar.site/start/` | Businesses pricing their system (your page; Arabic first) |
| Booking flow | `mamar.site/b/<name>` and the overlay from `book/embed.js` | Their customers |
| Owner dashboard | `mamar.site/manage/` | Business owners (they add it to the home screen) |
| Admin | `mamar.site/admin/` | You: requests, businesses, prices, notifications |

The pages are static files on GitHub Pages. The data (bookings, prices, logins) lives in **one ForgeBase project** that every business shares. The API walls each business off from the others.

## Running it on this computer (no accounts needed)

```bash
cd mamar/dev
npm install
npm start
```

Open **http://localhost:5600**:

- **The database:** a local SQLite file running the exact API code ForgeBase runs (`platform/forgebase/api`). It lives in `%LOCALAPPDATA%\mamar-local`, outside OneDrive on purpose.
- **Logins:** the local test logins are in `dev/seed-users.json`. They are for this computer only.
- **Notifications:** they really push to your browser. Each email is written to `%LOCALAPPDATA%\mamar-local\outbox`.
- **Payments:** a clearly labelled **demo payment** sheet stands in for Moyasar.
- **Tests:** run `npm test` in `mamar/dev`. They cover double bookings, capacity, prayer pauses, payments, owner isolation and the configurator total.
- **Fresh start:** stop the server and delete `%LOCALAPPDATA%\mamar-local\mamar.db`.

## Going live and redeploying

It's one script: `node platform/forgebase/setup.mjs`. The details are in [forgebase/README.md](forgebase/README.md). Then push to GitHub.

Install the admin on your phone once:
1. Open `mamar.site/admin/`.
2. On iPhone, tap Share → **Add to Home Screen** (iOS 16.4 or newer).
3. Open it from the icon, turn on notifications, and press "Send a test notification".

## Day-to-day

- **New request:** your phone buzzes, and you also get an email and a live card in the admin.
  1. Open it.
  2. Press **Create business**.
  3. Attach the owner by email in the admin. They sign in at mamar.site/manage with an emailed link.
- **Paid:** set the business to **Active**. Its link `mamar.site/b/<name>` works immediately. Give them the one-line embed code shown in the admin.
- **A client who can't do the questions themselves:** use **New system for a client** in the admin, and fill in the same flow for them.
- **Payments for a business:** each business needs its own Moyasar account.
  1. In the admin, open the business → Payments.
  2. Paste its `pk_…` and `sk_…`.
  3. Test with Moyasar's test keys first, then make one real small payment.
- **Booking links with previews:** create a fine-grained GitHub token for `ahmedps520-svg/mamar` only (Contents: Read and write) and paste it in the admin's Settings.

## Files

```
platform/            shared code for every page (api client, live updates, i18n, formatting, prayer times, UI kit)
platform/forgebase/  the backend: schema, API (the ForgeBase edge function), seed data, setup
start/ book/ manage/ admin/ demo/   the pages
dev/                 local server + tests (never needed on mamar.site)
```
