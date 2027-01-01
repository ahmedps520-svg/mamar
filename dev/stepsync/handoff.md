# Step Sync handoff

**Step Sync is becoming an App Store app.** The user wants many songs, a free and a paid tier, better quality, and an own algorithm called Sync. All of that is built. What is left needs the user: an Apple listing, a lawyer’s look at the legal pages, and a test on a real iPhone.

**No videos of players.** The user first wanted Sync to learn from them and then decided: “dont collect and keep videos”. Sharing, its consent screen and its server were removed on December 31, 2026. They were never switched on, so no video was ever collected. Do not bring them back without the user asking for it.

| Part                            | State                                                                                         |
| ------------------------------- | --------------------------------------------------------------------------------------------- |
| 50 new songs, ten worlds, ranks | Live on the website                                                                           |
| Sync, first version             | Live. Learned from rendered players only                                                      |
| Free and Pro                    | Built and tested with a pretend App Store. Only in the app build                              |
| iPhone app                      | Builds on GitHub’s Mac machines and starts in the iPhone simulator, not yet uploaded to Apple |

[APP_STORE.md](APP_STORE.md) lists the steps up to the release.

**Varied blocks.** The user found the blocks “too repetitive”, always left and right, and asked for “cinematic” ones: a long hold on one foot while the other keeps stepping, the same foot twice, both feet at once, in songs and in their own videos. Since January 1, 2027, [choreo.js](src/choreo.js) writes all of them. [How the blocks come](README.md#how-the-blocks-come) explains it. The idea of the patterns came from a video the user showed, not its design. Keep it that way.

## Rules that must not be broken

- **The game records, sends and keeps no video.** The legal pages, the App Store answers, `Info.plist` and `PrivacyInfo.xcprivacy` promise that, and `npm run test:app` checks it.
- If the terms change in a way that matters, change `TERMS` in [main.js](src/main.js), so everyone is asked again.
- The song in `public/drive.mp3` has no documented origin. It must not go into the app that is sold.

[Play the game](https://projects.mamar.site/stepsync/) · [Camera setup](https://projects.mamar.site/stepsync/camera.html) · [Video import](https://projects.mamar.site/stepsync/remix.html) · [Player guide and scoring](README.md)

## Where to work

| Purpose                 | GitHub location                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editable source         | [mamar/dev/stepsync](https://github.com/ahmedps520-svg/mamar/tree/claude/stoic-noether-sotqk5/dev/stepsync), branch `claude/stoic-noether-sotqk5` |
| iPhone app and its keys | [stepsync-app](https://github.com/ahmedps520-svg/stepsync-app)                                                                                    |
| Live GitHub Pages build | [ahmedps520-svg.github.io/stepsync](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/tree/main/stepsync)                                |

Work directly in `dev/stepsync/` on that branch of `mamar`. **The user does not want it merged into `main`**, so do not publish from `main` either: it still holds the old version.

The app has its own repository at the user’s request. It holds the same files at the top level, plus `.github/workflows/` for the tests, the simulator check and TestFlight. Apple’s keys are saved there as secrets. After a change, commit it here and copy it over from the root of `mamar`:

```sh
git archive HEAD:dev/stepsync | tar -x -C ../stepsync-app
```

Then delete files there that no longer exist here, commit and push its `main`.

The root `_config.yml` excludes `dev` from Pages. Publishing a gameplay change requires a separate build commit in the Pages repository. The live site runs this version since [9189750](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/commit/9189750), built from source commit [39df98c](https://github.com/ahmedps520-svg/mamar/commit/39df98c).

## Why the rings failed

| Finding                                                                                                      | Now                                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| The model marked both feet correctly in only 8 of 14 real photos. A ring beside a foot registers nothing     | Nothing has to be found                                                                    |
| It was built for toe taps with the heels down. People lift whole legs, step sideways and land somewhere else | Every kind of movement counts, whichever part of the leg or foot moves                     |
| It was only tested on rendered toe taps, so the good results said little about real players                  | More kinds of steps in the test set, feet outside the middle, a drifting phone, real clips |
| Slow lifts were ignored and noise learning could mute later steps                                            | There is no upper limit, and the threshold for a step is capped                            |
| A foot had to land in time                                                                                   | Setting off on the beat counts as well. Extra movement costs nothing                       |

## Measured accuracy

Rendered clips with camera shake, blur, noise, shadows, and random floors, shoes and camera heights. Sync has never seen the players in these sets.

| Seeds 2, 3 and 4 together                                          | Without Sync |  With Sync |
| ------------------------------------------------------------------ | -----------: | ---------: |
| Lifts, stomps, quick marching, side steps, off center, phone drift |   663 of 676 | 663 of 676 |
| Toe taps                                                           |     75 of 99 |   87 of 99 |
| Slow toe taps                                                      |     37 of 63 |   51 of 63 |
| Movements also seen on the side of the other foot                  |           72 |         78 |
| Movements seen while nobody moved, in 12.6 minutes                 |           68 |         74 |

These players come from the same renderer as the training material, which flatters Sync. In six real videos of 7 to 9 seconds it changes no step count at all. It does no harm there and does not help either, so its real test is still to come on a phone.

Two public videos that people filmed of their own feet were used as a check on real pictures. They are not in the repository. The version with the rings registered 1 and 0 inputs in them, this one counts 8 and 9 steps. Nobody has labelled every step in them, so they show that real legs register, not how exact it is.

In Chromium with a rendered video stream, all 11 blocks of the first ten seconds score on a wooden floor and on a patterned rug, and all three long ones are held to the end.

Fifty rendered players danced 16 seconds of a real song each, on all four levels (`npm run bench:dance`, seeds 1 to 5, January 1, 2027). Their steps are up to 40 ms off the beat.

| Block                              |        Hit |
| ---------------------------------- | ---------: |
| Other foot than before             | 444 of 452 |
| Same foot again                    | 196 of 199 |
| Long block                         | 162 of 166 |
| Step while the other is held       | 295 of 298 |
| Both feet                          | 290 of 306 |
| Landed long blocks held to the end | 170 of 170 |

Without the `both` flag only 77% of the double blocks counted. These players always mean to hold, so the numbers do not show how well an early lift is noticed.

## Try it on a phone first

1. Open Camera setup in Safari, and try the installed PWA too. Move each foot. **Its side must light up every time, on the correct side.**
2. Keep both feet still for ten seconds. The counters should hardly move. Then take ten steps with each foot, normal and fast. Write down missed, extra and wrong-side steps separately.
3. Choose **Front**, stand the phone on the floor and repeat. This is the steadier setup.
4. Play a round on Normal. If most hits say **A BIT LATE** or **A BIT EARLY** after the first ten notes, look at [timing.js](src/timing.js) and at `heard` in [main.js](src/main.js).

| What you see                       | Where to look                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No reaction at all                 | The white mark on the meter is `need`, the bar is `level`, both from `follow` in [motion.js](src/motion.js). No bar at all means that no frames arrive, see `play` in [camera.js](src/camera.js) |
| Double blocks are missed           | `split` with `both` in [motion.js](src/motion.js)                                                                                                                                                |
| The wrong side reacts              | `split` and `Middle` in [motion.js](src/motion.js)                                                                                                                                               |
| Counters move while standing still | `changes` and the threshold in `follow` in [motion.js](src/motion.js)                                                                                                                            |
| One step counts twice              | `landing` in [motion.js](src/motion.js)                                                                                                                                                          |
| Counters work but notes miss       | `trackingFrame` in [main.js](src/main.js), `Round.step` in [game.js](src/game.js), the clock in [audio.js](src/audio.js)                                                                         |
| The game stutters                  | The cost of one frame in `play` in [camera.js](src/camera.js). It skips every other frame at 60 fps when a frame takes over 7.5 ms                                                               |

Run `npm run bench` before and after any change to the detector, and once more with a new `--seed`. Tuning against one clip easily breaks another. Keep diagnostics local and avoid recording camera frames.

## Known limits

- Small, slow toe taps from chest height move the picture by about one pixel. Some are still missed on Normal. High sensitivity noticed 51 of 54 toe taps with seed 3, but also four times as much false movement. A lower phone or simply lifting the foot helps more.
- Anything that moves in the picture counts, such as a pet or a second person.
- The camera sees movement, not pressure. A long block counts when the foot lands. Lifting it early costs the bonus only if that foot moves clearly and alone.
- Both feet moving at the same time weaken each other, because that also happens when the phone or the body moves. Around a double block they hardly do, see `both` in [motion.js](src/motion.js) and [game.js](src/game.js). A shaky phone can then pass for a hop.
- If both feet stand close together on one side of the picture, the line may not find the gap between them. Drag it there.
- The camera is asked for 1024 × 768 at 60 frames a second. The browser may choose something else.

## Video soundtrack feature

**Songs → Use a video’s music** reads a local file. [video-audio.js](src/video-audio.js) extracts the audio with MediaBunny. [import-song.js](src/import-song.js) decodes it with Web Audio. [import-worker.js](src/import-worker.js) and [beats.js](src/beats.js) detect onsets and estimate tempo. [choreo.js](src/choreo.js) makes the steps. Imported charts have a two-second count-in and work with camera or touch.

Clips can run from two seconds to ten minutes. MP4 or MOV with AAC is the best starting point on iPhone. Detection can drift with changing tempo. Test longer clips for memory pressure. The selected track lives in memory until replaced, cleared or reloaded. Keep user media out of Git, network requests and the offline cache.

## Verification and deployment

Use Node 24 and npm. The Capacitor tools need it, everything else also runs with Node 22. From the project folder, run the following in one terminal.

```sh
npm ci
npm test
npm run bench
npm run bench:dance
npm run build
npm run preview -- --host 127.0.0.1 --port 3000 --strictPort
```

In a second terminal in the same directory, use FFmpeg and either a Playwright Chromium install or an existing browser via `CHROMIUM_PATH`.

```sh
export APP_URL=http://127.0.0.1:3000/
npm run test:browser
npm run test:camera
npm run test:import
npm run test:songs
npm run test:app
```

All commands passed for this version. The browser runs used mobile-sized Chromium with a simulated camera. These results do not establish accuracy on a physical iPhone.

For a release, commit the source in `mamar` and copy it to `stepsync-app`. Copy the **contents** of `dist/` into the Pages repository’s `stepsync/` folder, removing only superseded generated assets there. Preserve the shared CNAME and other projects. Review the scoped diff and push. Check the Pages workflow and compare the live files with the build.

[Vite](vite.config.js) generates the HTML entry points and a versioned [service worker](sw.js). If Safari shows old controls, check the live asset hashes and reopen the app online after the new worker installs.
