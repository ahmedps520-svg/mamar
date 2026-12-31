# Step Sync in the App Store

The app is the game in `src/`, packed with Capacitor (`ios/`). It works offline and brings every song along. Bundle ID: `site.mamar.stepsync`.

Prices, texts and legal pages here are proposals. **Have a lawyer read `public/terms.html` and `public/privacy.html` before the release**, most of all if you turn on clip sharing.

## Once, in this order

1. **Agreements.** App Store Connect → Business: accept the Paid Apps agreement and add your bank and tax details. Without it the app shows no prices. To sell in the EU you also have to declare your trader status there.
2. **Bundle ID.** developer.apple.com → Identifiers → + → App ID `site.mamar.stepsync`, with In-App Purchase.
3. **App.** App Store Connect → Apps → + → New App, with that bundle ID and the name below.
4. **Pro.** Monetization → Subscriptions: group "Step Sync Pro" with the two subscriptions. In-App Purchases: the lifetime purchase. The IDs have to match exactly:

   | Product ID                         | Type                    | Proposed price |
   | ---------------------------------- | ----------------------- | -------------- |
   | `site.mamar.stepsync.pro.monthly`  | Auto-renewable, 1 month | $2.99          |
   | `site.mamar.stepsync.pro.yearly`   | Auto-renewable, 1 year  | $14.99         |
   | `site.mamar.stepsync.pro.lifetime` | Non-consumable          | $29.99         |

   The app reads names and prices from there, so a new price needs no new version. The free limits are at the top of `src/plan.js`.

5. **Key for uploads.** App Store Connect → Users and Access → Integrations → App Store Connect API → + with the role Admin. Save these as secrets of this GitHub repository (Settings → Secrets and variables → Actions):

   | Secret          | Value                                              |
   | --------------- | -------------------------------------------------- |
   | `ASC_KEY_ID`    | Key ID                                             |
   | `ASC_ISSUER_ID` | Issuer ID                                          |
   | `ASC_KEY`       | The whole content of the downloaded `.p8` file     |
   | `APPLE_TEAM_ID` | developer.apple.com → Membership details → Team ID |

## Every version

GitHub → Actions → **Step Sync to TestFlight** → Run workflow. It appears in TestFlight a few minutes later. The button only shows up once the workflow is on the `main` branch.

With a Mac: `npm ci && npm run ios && npx cap open ios`. `StepSync.storekit` lets you test purchases in the simulator without paying. The simulator has no camera.

Test on a real iPhone through TestFlight before you send it to review: camera, a full round, a purchase, Restore purchases.

## Listing

**Name** (30 characters at most; "Step Sync fitness" and "StepSync - Step It Up" already exist, so the name alone is taken or confusing)

> Step Sync: Rhythm Game

**Subtitle** (30 at most)

> Play music with your feet

**Keywords** (100 at most)

> dance,feet,footwork,beat,camera,arcade,tap,steps,retro,pixel,party,move,workout,songs,shuffle

**Promotional text**

> 50 songs in ten worlds. Hold your iPhone above your feet and step to the beat.

**Description**

> Step on the beat, with your real feet.
>
> Hold your iPhone above your feet or lean it against a wall. Step Sync watches through the camera and turns every lift, stomp, slide and tap into a hit. No mat, no controller, no sensors.
>
> • 50 songs in ten packs, from synthwave and arcade to Afro house and desert beats
> • A pixel world for every pack
> • Four difficulties, from first steps to expert
> • Touch mode for the bus
> • Works offline
>
> FREE
> Five games a day and the first song of every pack.
>
> STEP SYNC PRO
> Unlimited games, every song, and steps made from the music of your own videos. Monthly, yearly or once forever.
>
> YOUR CAMERA
> The game finds your steps on your iPhone. No video leaves it unless you decide to help train Sync, our step detection. The app asks you for that separately, it is off by default, and you can delete your clips at any time.
>
> Subscriptions renew automatically unless you cancel at least 24 hours before the period ends. Manage them in your Apple Account settings.
>
> Terms of Use: https://projects.mamar.site/stepsync/terms.html
> Privacy Policy: https://projects.mamar.site/stepsync/privacy.html

Leave out the paragraph from "unless you decide" on for as long as clip sharing is not part of the app.

- **Category:** Games → Music, second: Casual
- **Privacy policy URL:** https://projects.mamar.site/stepsync/privacy.html
- **Age rating:** answer every content question with None. Do not choose "Made for Kids": that category does not allow clip sharing.
- **Screenshots:** `npm run build:app && node tools/store/screenshots.mjs` makes five for the 6.9 inch display. Add one of the camera mode from your own iPhone, since that is what makes the game special.

## App Privacy answers

**Without clip sharing** (`VITE_SYNC_URL` is empty): Data Not Collected. For such a release also shorten `NSCameraUsageDescription` in `ios/App/App/Info.plist` to its first sentence and empty the list `NSPrivacyCollectedDataTypes` in `PrivacyInfo.xcprivacy`, so Apple finds the same answer everywhere.

**With clip sharing:** three kinds of data, each for _Other Purposes_, linked to the user, not used for tracking. They are optional, but Apple still wants them listed.

| Data             | What it is here                                      |
| ---------------- | ---------------------------------------------------- |
| Photos or Videos | Clips of the rear camera                             |
| Gameplay Content | Song, blocks, steps and score                        |
| User ID          | The random key that lets a player delete their clips |

Set the GitHub variable `STEPSYNC_SYNC_URL` to turn sharing on in the uploaded app. `server/README.md` explains the backend.

## Notes for App Review

> Step Sync is a rhythm game played with the feet. To test without moving: Play → Touch, then tap the left and right side.
>
> Camera mode: hold the phone flat above your feet, move each foot once, then press Play. Frames are analyzed on the device and discarded.
>
> "Help train Sync" is optional and off by default. It has its own consent screen, separate from the Terms of Use, with an age confirmation. No feature or purchase depends on it. While a clip is recorded, "Recording for Sync" stays on the screen. Only the rear camera is recorded, without sound. Settings → Help train Sync → Off deletes all clips from our server.
>
> No account is needed.

## Why sharing is a separate question

Consent hidden in the terms would not protect you. Apple requires permission before user data is collected and forbids making paid features depend on it (guideline 5.1.1). European law says consent has to be separate from the terms, as easy to take back as to give, and never a condition for playing. Training on videos of children needs a parent's verified permission in the US. So the terms describe Sync openly, and a question of its own collects the yes, from adults only.
