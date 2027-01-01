# Step Sync in the App Store

The app is the game in `src/`, packed with Capacitor (`ios/`). It works offline and brings every song along. Bundle ID: `site.mamar.stepsync`.

Prices, texts and legal pages here are proposals. **Have a lawyer read `public/terms.html` and `public/privacy.html` before the release**.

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

5. **Key for uploads.** App Store Connect → Users and Access → Integrations → App Store Connect API → + with the role Admin. Save these as secrets of the repository `stepsync-app` ([Settings → Secrets and variables → Actions](https://github.com/ahmedps520-svg/stepsync-app/settings/secrets/actions)), one by one with **New repository secret**. Nobody can read them there afterwards, not even in a public repository. Never put them into a file or a chat:

   | Secret          | Value                                              |
   | --------------- | -------------------------------------------------- |
   | `ASC_KEY_ID`    | Key ID                                             |
   | `ASC_ISSUER_ID` | Issuer ID                                          |
   | `ASC_KEY`       | The whole content of the downloaded `.p8` file     |
   | `APPLE_TEAM_ID` | developer.apple.com → Membership details → Team ID |

## Every version

In `stepsync-app` on GitHub → [Actions](https://github.com/ahmedps520-svg/stepsync-app/actions) → **Step Sync to TestFlight** → Run workflow. It appears in TestFlight a few minutes after the run is done.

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
> The game finds your steps on your iPhone. It never records, sends or keeps video of you.
>
> Subscriptions renew automatically unless you cancel at least 24 hours before the period ends. Manage them in your Apple Account settings.
>
> Terms of Use: https://projects.mamar.site/stepsync/terms.html
> Privacy Policy: https://projects.mamar.site/stepsync/privacy.html

- **Category:** Games → Music, second: Casual
- **Privacy policy URL:** https://projects.mamar.site/stepsync/privacy.html
- **Age rating:** answer every content question with None. Do not choose "Made for Kids": that category has extra rules, such as a parental gate before purchases, which the app does not have.
- **Screenshots:** `npm run build:app && node tools/store/screenshots.mjs` makes five for the 6.9 inch display. Add one of the camera mode from your own iPhone, since that is what makes the game special.

## App Privacy answers

**Data Not Collected.** The app records nothing, sends nothing and has no server. `NSCameraUsageDescription` in `ios/App/App/Info.plist` and `PrivacyInfo.xcprivacy` say the same.

## Notes for App Review

> Step Sync is a rhythm game played with the feet. To test without moving: Play → Touch, then tap the left and right side.
>
> Camera mode: hold the phone flat above your feet, move each foot once, then press Play. Frames are analyzed on the device and discarded.
>
> The app never records, stores or uploads video. It has no server.
>
> No account is needed.
