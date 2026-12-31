# Step Sync handoff

**Next priority is a test on a real iPhone.** The previous version recognised toes with a small model and followed them with rings. On the user’s iPhone it gave no input at all. They asked for something other than a pose model. This version recognises nothing. It splits the picture into left and right and reacts to anything that moves there. It is tested on rendered players and on a few real videos of feet, not on a phone yet.

[Play the game](https://projects.mamar.site/stepsync/) · [Camera setup](https://projects.mamar.site/stepsync/camera.html) · [Video import](https://projects.mamar.site/stepsync/remix.html) · [Player guide and scoring](README.md)

## Where to work

| Purpose                 | GitHub location                                                                                                    |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Editable source         | [mamar/dev/stepsync](https://github.com/ahmedps520-svg/mamar/tree/main/dev/stepsync)                               |
| Live GitHub Pages build | [ahmedps520-svg.github.io/stepsync](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/tree/main/stepsync) |

Work directly in `dev/stepsync/` in the latest `mamar` checkout. Its root `_config.yml` excludes `dev` from Pages. Publishing a gameplay change requires a separate build commit in the Pages repository. The live site runs this version since [a64b1b5](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/commit/a64b1b5), built from source commit [4331459](https://github.com/ahmedps520-svg/mamar/commit/4331459). That source is on the branch `claude/stoic-noether-sotqk5` and not on `main` yet, so do not publish from `main` before it is merged.

## Why the rings failed

| Finding                                                                                                      | Now                                                                                        |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| The model marked both feet correctly in only 8 of 14 real photos. A ring beside a foot registers nothing     | Nothing has to be found                                                                    |
| It was built for toe taps with the heels down. People lift whole legs, step sideways and land somewhere else | Every kind of movement counts, whichever part of the leg or foot moves                     |
| It was only tested on rendered toe taps, so the good results said little about real players                  | More kinds of steps in the test set, feet outside the middle, a drifting phone, real clips |
| Slow lifts were ignored and noise learning could mute later steps                                            | There is no upper limit, and the threshold for a step is capped                            |
| A foot had to land in time                                                                                   | Setting off on the beat counts as well. Extra movement costs nothing                       |

## Measured accuracy

Rendered clips with camera shake, blur, noise, shadows, and random floors, shoes and camera heights. Seed 3 was only used for this final check, so nothing was tuned for it.

| Clips with seed 3                                                  | Steps noticed |
| ------------------------------------------------------------------ | ------------: |
| Lifts, stomps, quick marching, side steps, off center, phone drift |    225 of 226 |
| Toe taps                                                           |      32 of 33 |
| Slow toe taps                                                      |       5 of 21 |

The 36 clips last 252 seconds together. In that time 20 movements were also seen on the side of the other foot, and 25 while nobody moved, 19 of them in the clips without any steps. They cost nothing in the game. Without the toe taps, 221 of 226 steps are still noticed at 10 frames a second. Seeds 1 and 2 were used for tuning, with 261 and 253 of 279 steps.

Two public videos that people filmed of their own feet were used as a check on real pictures. They are not in the repository. The version with the rings registered 1 and 0 inputs in them, this one counts 8 and 9 steps. Nobody has labelled every step in them, so they show that real legs register, not how exact it is.

In Chromium with a rendered video stream, all 12 steps of the first ten seconds score on a wooden floor and on a patterned rug.

## Try it on a phone first

1. Open Camera setup in Safari, and try the installed PWA too. Move each foot. **Its side must light up every time, on the correct side.**
2. Keep both feet still for ten seconds. The counters should hardly move. Then take ten steps with each foot, normal and fast. Write down missed, extra and wrong-side steps separately.
3. Choose **Front**, stand the phone on the floor and repeat. This is the steadier setup.
4. Play a round on Normal. If most hits say **A BIT LATE** or **A BIT EARLY** after the first ten notes, look at [timing.js](src/timing.js) and at `heard` in [main.js](src/main.js).

| What you see                       | Where to look                                                                                                                                                                                    |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| No reaction at all                 | The white mark on the meter is `need`, the bar is `level`, both from `follow` in [motion.js](src/motion.js). No bar at all means that no frames arrive, see `play` in [camera.js](src/camera.js) |
| The wrong side reacts              | `split` and `Middle` in [motion.js](src/motion.js)                                                                                                                                               |
| Counters move while standing still | `changes` and the threshold in `follow` in [motion.js](src/motion.js)                                                                                                                            |
| One step counts twice              | `landing` in [motion.js](src/motion.js)                                                                                                                                                          |
| Counters work but notes miss       | `trackingFrame` in [main.js](src/main.js), `Round.step` in [game.js](src/game.js), the clock in [audio.js](src/audio.js)                                                                         |
| The game stutters                  | The cost of one frame in `play` in [camera.js](src/camera.js). It skips every other frame at 60 fps when a frame takes over 7.5 ms                                                               |

Run `npm run bench` before and after any change to the detector, and once more with a new `--seed`. Tuning against one clip easily breaks another. Keep diagnostics local and avoid recording camera frames.

## Known limits

- Small, slow toe taps from chest height move the picture by about one pixel. Many are missed on Normal. High sensitivity noticed 51 of 54 toe taps with seed 3, but also four times as much false movement. A lower phone or simply lifting the foot helps more.
- Anything that moves in the picture counts, such as a pet or a second person.
- The camera sees movement, not a foot that is held up. Hold blocks are normal blocks in camera mode.
- Both feet moving at the same time weaken each other, because that also happens when the phone or the body moves.
- If both feet stand close together on one side of the picture, the line may not find the gap between them. Drag it there.
- The camera is asked for 1024 × 768 at 60 frames a second. The browser may choose something else.

## Video soundtrack feature

**Upload video** reads a local file. [video-audio.js](src/video-audio.js) extracts the audio with MediaBunny. [import-song.js](src/import-song.js) decodes it with Web Audio. [import-worker.js](src/import-worker.js) and [beats.js](src/beats.js) detect onsets and estimate tempo. Difficulty controls note spacing. Imported charts have a two-second count-in and work with camera or touch.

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
