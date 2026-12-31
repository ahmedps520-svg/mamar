# Step Sync handoff

**Next priority is real iPhone tracking accuracy.** The player holds the phone screen up, with the main rear camera pointing down at both feet. They keep their heels planted, lift their toes and tap the floor on the beat. The user reported both phantom taps while standing still and real taps that did nothing. The latest fixes are live. A physical iPhone retest is still outstanding.

[Play the game](https://projects.mamar.site/stepsync/) · [Camera setup](https://projects.mamar.site/stepsync/camera.html) · [Video import](https://projects.mamar.site/stepsync/remix.html) · [Player guide and scoring](README.md)

## Where to work

| Purpose | GitHub location on main | Last game change |
| --- | --- | --- |
| Editable source | [mamar/dev/stepsync](https://github.com/ahmedps520-svg/mamar/tree/main/dev/stepsync) | [cb9e512](https://github.com/ahmedps520-svg/mamar/commit/cb9e51282ab9940384498789d4361d480faccefc) |
| Live GitHub Pages build | [ahmedps520-svg.github.io/stepsync](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/tree/main/stepsync) | [817f21d](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/commit/817f21d15deef5bebc2fa25e03d947ab7760970d) |

Work directly in `dev/stepsync/` in the latest `mamar` checkout. Its root `_config.yml` excludes `dev` from Pages. Publishing a gameplay change requires a separate build commit in the Pages repository. This handoff is a source-only change.

## Diagnose the next missed tap

1. Open Camera setup in Safari. Try the installed PWA too. Aim at both feet, including a case with dark socks on a patterned rug and the right foot near the edge. Touch either toe tip to move its ring. **Start game must enable as soon as both rings are found.** A previous settling timer restarted indefinitely on slow streams. Practice stays optional.
2. Watch the L/R counters. Keep feet still while gently tilting the phone, then try ten taps per foot and a fast alternating sequence. Compare Normal and High sensitivity. Record missed, extra and wrong-side taps separately. Repeat on a plain floor and with the flashlight if supported.
3. If a ring drifts or the counter misses, inspect [camera.js](src/camera.js) and [motion.js](src/motion.js). Check frame intervals, reacquisition, the floor alignment score, lift confirmation and return. The tracker uses 192-pixel-wide grayscale frames. It estimates camera movement from the surrounding floor and legs. The shoe can animate before confirmation. A regular tap requires a confirmed lift followed by a return. Only one lift is active at a time.
4. If the counters work but notes miss, inspect `trackingFrame` in [main.js](src/main.js), `Round.press` and `Round.update` in [game.js](src/game.js), and the clock in [audio.js](src/audio.js). Compare capture time, tap time, lane and note window. Holds start on lift. Test pause, resume and lost tracking. Keep diagnostics local and avoid recording camera frames.

## Video soundtrack feature

**Upload video** reads a local file. [video-audio.js](src/video-audio.js) extracts the audio with MediaBunny. [import-song.js](src/import-song.js) decodes it with Web Audio. [import-worker.js](src/import-worker.js) and [beats.js](src/beats.js) detect onsets and estimate tempo. Difficulty controls note spacing. Imported charts use taps, have a two-second count-in and work with camera or touch.

Clips can run from two seconds to ten minutes. MP4 or MOV with AAC is the best starting point on iPhone. Detection can drift with changing tempo. Test longer clips for memory pressure. The selected track lives in memory until replaced, cleared or reloaded. Keep user media out of Git, network requests and the offline cache.

## Verification and deployment

Use Node 24 and npm. From `dev/stepsync/`, run the following in one terminal.

```sh
npm ci
npm test
npm run build
npm run preview -- --host 127.0.0.1 --port 3000 --strictPort
```

In a second terminal in the same directory, use FFmpeg and either a Playwright Chromium install or an existing browser via `CHROMIUM_PATH`.

```sh
export APP_URL=http://127.0.0.1:3000/
npm run test:browser
npm run test:camera
npm run test:import
```

All four test commands passed for the linked release. The browser runs used mobile-sized Chromium with a simulated camera. Both supplied MP4s produced charts locally. An offline MOV fixture at 120 BPM passed playback, scoring, pause and replay checks. A separate synthetic benchmark detected 11 of 12 small taps and 20 of 20 fast taps, with zero taps across seven stationary scenarios. Those benchmark clips are outside the repository. The committed regression cases are in [tests](tests/). These results do not establish physical iPhone accuracy.

For a release, commit the source in `mamar`. Copy the **contents** of `dist/` into the Pages repository’s `stepsync/` folder, removing only superseded generated assets there. Preserve the shared CNAME and other projects. Review the scoped diff and push both main branches. Check the Pages workflow and compare the live files with the build. All 25 files matched for the linked release.

[Vite](vite.config.js) generates the HTML entry points and a versioned [service worker](sw.js). If Safari shows old controls, check the live asset hashes and reopen the app online after the new worker installs.
