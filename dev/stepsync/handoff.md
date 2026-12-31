# Step Sync handoff

**Next priority is a test on a real iPhone.** The player holds the phone screen up, with the main rear camera pointing down at both feet. They keep their heels planted, lift their toes and tap the floor on the beat. The user reported phantom taps, real taps that did nothing, and feet that were hard to see. The tracker, timing, scoring and live view were rebuilt to fix this. They are tested on rendered feet, and the foot finder on a few real photos. Nobody has tried them on a physical phone yet.

[Play the game](https://projects.mamar.site/stepsync/) · [Camera setup](https://projects.mamar.site/stepsync/camera.html) · [Video import](https://projects.mamar.site/stepsync/remix.html) · [Player guide and scoring](README.md)

## Where to work

| Purpose                 | GitHub location                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Editable source         | [mamar/dev/stepsync](https://github.com/ahmedps520-svg/mamar/tree/main/dev/stepsync)                               |
| Live GitHub Pages build | [ahmedps520-svg.github.io/stepsync](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/tree/main/stepsync) |

Work directly in `dev/stepsync/` in the latest `mamar` checkout. Its root `_config.yml` excludes `dev` from Pages. Publishing a gameplay change requires a separate build commit in the Pages repository. The live site runs this version since [0c78c2b](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/commit/0c78c2b), built from source commit [eb96550](https://github.com/ahmedps520-svg/mamar/commit/eb96550).

## What changed and why

| Problem                 | Cause                                                                                                                                | Now                                                                                                                                                       |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Taps did nothing        | The old tracker compared small 192-pixel frames, allowed one lifted foot at a time, and often followed the floor instead of the shoe | [floor.js](src/floor.js) removes the movement of the phone, [motion.js](src/motion.js) measures 25 spots on each foot separately                          |
| Phantom taps            | A tilting phone moved the feet against the floor, which looked like a lift                                                           | A shift both feet share never counts. A lift has to be sudden and last two frames                                                                         |
| Rings beside the feet   | Rings started at fixed spots and depended on a touch                                                                                 | [locate.js](src/locate.js) finds both toe tips and corrects a ring that is off                                                                            |
| Good steps scored badly | Hits used the arrival time of a frame, ignored the delay of the speaker, and a wrong foot used up the block                          | Landings are timed between two frames. [timing.js](src/timing.js) learns the remaining delay. Each step counts for its own lane                           |
| Feet were hard to see   | The live strip was a fifth of the screen, with markers on top of the toes                                                            | The live view takes a third of the screen, zooms in on both feet and brightens dim rooms. Rings sit around the toes and show the next beat and the result |

## Measured accuracy

All of these are rendered clips, with camera shake, blur, noise, shadows, and random floors, shoes and camera heights. They are harder to follow than a steady phone, but they are not a phone.

| Clips                                         | Steps caught | Extra taps |
| --------------------------------------------- | -----------: | ---------: |
| Previous tracker, 30 random clips (seed 1300) |    79 of 304 |         26 |
| New tracker, the same clips                   |   289 of 304 |          0 |
| New tracker, the same clips at 60 fps         |   283 of 304 |          8 |
| New tracker, the 27 regular clips             |   267 of 272 |          6 |

Seed 1300 was only used for this final check, so nothing was tuned for it. Seeds 500 and 900 and the regular clips were used while tuning. 12 of the 15 misses are in one clip, with small toe lifts and bare feet on a nearly blank floor. Landings are timed about 18 ms early with a spread of 13 ms, which [timing.js](src/timing.js) corrects.

In Chromium with a rendered video stream, setup finds both feet without a touch, and all 12 steps of the first ten seconds score on a wooden floor and on a patterned rug.

## Try it on a phone first

1. Open Camera setup in Safari, and try the installed PWA too. Both rings should land on the toes within a second. **Start game must enable as soon as both rings are found.** Practice stays optional.
2. Keep both feet flat and gently tilt the phone for ten seconds. The L and R counters must not move. Then do ten taps per foot and a fast alternating run. Write down missed, extra and wrong-side taps separately. Repeat with dark socks on a patterned rug, on a plain floor, and with the flashlight.
3. Play a round on Normal. If most hits say **A BIT LATE** or **A BIT EARLY** after the first ten notes, look at [timing.js](src/timing.js) and at `heard` in [main.js](src/main.js).

| What you see                                     | Where to look                                                                                                                      |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| Rings land in the wrong place                    | `Finder` in [locate.js](src/locate.js). [tools/finder](tools/finder/README.md) explains how to teach it a new kind of shoe         |
| Rings slide off while the phone moves            | `align` and `refine` in [floor.js](src/floor.js)                                                                                   |
| Counters miss small taps, or count hand movement | `LIFT`, `JITTER` and `judge` in [motion.js](src/motion.js)                                                                         |
| Counters work but notes miss                     | `trackingFrame` in [main.js](src/main.js), `Round.press` in [game.js](src/game.js), the clock in [audio.js](src/audio.js)          |
| The game stutters                                | The cost of one frame in `play` in [camera.js](src/camera.js). It skips every other frame at 60 fps when a frame takes over 7.5 ms |

Run `npm run bench` before and after any change to the tracker, and once more with a new `--fresh` seed. Tuning against one clip easily breaks another. Keep diagnostics local and avoid recording camera frames.

## Known limits

- A bare floor without any pattern gives the tracker little to hold on to. Setup says so when it notices one. Long holds are the weakest there.
- Small toe lifts, up to about three centimetres, barely change the picture from above. They work on a patterned floor. On a blank floor many are missed, and High sensitivity helps only a little.
- A foot’s shadow can look like a second foot when shoe and floor have the same colour. A ring may land on it. Drag it back, or change the light.
- The foot finder can pick the wrong thing when objects lie right at the toes or a second pair of shoes is in view. Dragging a ring fixes it.
- The camera is asked for 1024 × 768 at 60 frames a second. The browser may choose something else, and a 16:9 mode shows a narrower strip of floor.

## Video soundtrack feature

**Upload video** reads a local file. [video-audio.js](src/video-audio.js) extracts the audio with MediaBunny. [import-song.js](src/import-song.js) decodes it with Web Audio. [import-worker.js](src/import-worker.js) and [beats.js](src/beats.js) detect onsets and estimate tempo. Difficulty controls note spacing. Imported charts use taps, have a two-second count-in and work with camera or touch.

Clips can run from two seconds to ten minutes. MP4 or MOV with AAC is the best starting point on iPhone. Detection can drift with changing tempo. Test longer clips for memory pressure. The selected track lives in memory until replaced, cleared or reloaded. Keep user media out of Git, network requests and the offline cache.

## Verification and deployment

Use Node 22 or later and npm. From `dev/stepsync/`, run the following in one terminal.

```sh
npm ci
npm test
npm run bench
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

All commands passed for this version. The browser runs used mobile-sized Chromium with a simulated camera. These results do not establish accuracy on a physical iPhone.

For a release, commit the source in `mamar`. Copy the **contents** of `dist/` into the Pages repository’s `stepsync/` folder, removing only superseded generated assets there. Preserve the shared CNAME and other projects. Review the scoped diff and push both main branches. Check the Pages workflow and compare the live files with the build.

[Vite](vite.config.js) generates the HTML entry points and a versioned [service worker](sw.js). If Safari shows old controls, check the live asset hashes and reopen the app online after the new worker installs.
