# Step Sync handoff

On January 1, 2027 the user tried the old app, which was this website in a wrapper, and asked for a rebuild from scratch: “It’s still like a website”, “the songs are honestly terrible”, “it looks and feels like ai slop, but the core concept is good”. There are two programs since then:

- **This website**, in the pixel street look since the evening of January 1, 2027. Live at https://projects.mamar.site/stepsync/.
- **The iPhone app**, a native Swift and Metal program in [stepsync-app](https://github.com/ahmedps520-svg/stepsync-app), which has its own handoff. Nothing is copied from here to there any more. Both share the songs, the beats, the choreographer and the step detection, written once in JavaScript and once in Swift.

## What the user decided

| Topic   | Decision                                                                                                                                                                                                                                                                                                                                                        |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Look    | Neon and glass were “ai slop”, a loud poster “too arty and crazy”, the calm print look “just terrible” and “not familiar to the tiktok videos people see and are addicted to”. So: a pixel street in 3D with chunky red and cyan tiles and a giant that powers up. All characters, signs and pictures are our own                                               |
| Home    | “i like the idea of the home screen not entirely just close getting there”                                                                                                                                                                                                                                                                                      |
| Songs   | The 48 songs stay. Every one has a “difficulty level rating from 1-4”                                                                                                                                                                                                                                                                                           |
| Tiles   | Not “just repetitive left, right”. Long holds, the same foot twice, both feet at once, also for own music. The idea came from a video the user showed: “Don’t actually copy the design”                                                                                                                                                                         |
| Losing  | “the game doesn't punish mistakes enough”. An energy bar, less tolerance on harder levels, a screen that gets “redder and redder” and an angrier giant, “until when it hits to zero it closes and says failed”. In the app, continuing costs $2.99, and Pro has one free continue a day. This website has no shop, so it gives everyone one free continue a day |
| Input   | No pose model. Movement on the left or right side counts                                                                                                                                                                                                                                                                                                        |
| Videos  | “dont collect and keep videos”. Do not bring sharing back without the user asking for it. No video was ever collected                                                                                                                                                                                                                                           |
| Publish | The website is always published without asking. The branch is **not** merged into `main` of `mamar`                                                                                                                                                                                                                                                             |

## Rules that must not be broken

- **The game records, sends and keeps no video.** The legal pages promise that.
- If the terms change in a way that matters, change `TERMS` in [main.js](src/main.js), so everyone is asked again.
- Every song needs a documented licence and its entry on the credits page. The first version had a song of unknown origin. It was taken out with the synthesized ones.

[Play the game](https://projects.mamar.site/stepsync/) · [Camera check](https://projects.mamar.site/stepsync/camera.html) · [Own music](https://projects.mamar.site/stepsync/remix.html) · [Player guide and scoring](README.md)

## Where to work

| Purpose                 | GitHub location                                                                                                                                   |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editable source         | [mamar/dev/stepsync](https://github.com/ahmedps520-svg/mamar/tree/claude/stoic-noether-sotqk5/dev/stepsync), branch `claude/stoic-noether-sotqk5` |
| Live GitHub Pages build | [ahmedps520-svg.github.io/stepsync](https://github.com/ahmedps520-svg/ahmedps520-svg.github.io/tree/main/stepsync)                                |

Work directly in `dev/stepsync/` on that branch of `mamar`. **The user does not want it merged into `main`**, so do not publish from `main` either: it still holds the old version.

The root `_config.yml` excludes `dev` from Pages. Publishing a gameplay change requires a separate build commit in the Pages repository.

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

In Chromium with a rendered video stream, all 9 tiles of the first ten seconds score on a wooden floor and on a patterned rug, and all three long ones are held to the end.

Fifty rendered players danced 16 seconds of a song each, on all four levels (`npm run bench:dance`, seeds 1 to 5, January 1, 2027, still with the old songs). Their steps are up to 40 ms off the beat.

| Tile                              |        Hit |
| --------------------------------- | ---------: |
| Other foot than before            | 444 of 452 |
| Same foot again                   | 196 of 199 |
| Long tile                         | 162 of 166 |
| Step while the other is held      | 295 of 298 |
| Both feet                         | 290 of 306 |
| Landed long tiles held to the end | 170 of 170 |

Without the `both` flag only 77% of the double tiles counted. These players always mean to hold, so the numbers do not show how well an early lift is noticed.

## Try it on a phone first

1. Open the camera check in Safari, and try the Home Screen version too. Move each foot. **Its side must light up every time, on the correct side.**
2. Keep both feet still for ten seconds. The counters should hardly move. Then take ten steps with each foot, normal and fast. Write down missed, extra and wrong-side steps separately.
3. Choose **Front camera**, stand the phone on the floor and repeat. This is the steadier setup.
4. Play a round on Normal. If most hits say **A bit late** or **A bit early** after the first ten tiles, look at [timing.js](src/timing.js) and at `heard` in [main.js](src/main.js).

| What you see                       | Where to look                                                                                                                                 |
| ---------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| No reaction at all                 | `need` and `level` from `follow` in [motion.js](src/motion.js). No picture at all means that no frames arrive, see [camera.js](src/camera.js) |
| Double tiles are missed            | `split` with `both` in [motion.js](src/motion.js)                                                                                             |
| The wrong side reacts              | `split` and `Middle` in [motion.js](src/motion.js)                                                                                            |
| Counters move while standing still | `changes` and the threshold in `follow` in [motion.js](src/motion.js)                                                                         |
| One step counts twice              | `landing` in [motion.js](src/motion.js)                                                                                                       |
| Counters work but notes miss       | `heard` in [main.js](src/main.js), `Round.step` in [game.js](src/game.js), the clock in [audio.js](src/audio.js)                              |
| The game stutters                  | The cost of one frame in [camera.js](src/camera.js). It skips every other frame at 60 fps when a frame takes over 7.5 ms                      |

Run `npm run bench` before and after any change to the detector, and once more with a new `--seed`. Tuning against one clip easily breaks another. Keep diagnostics local and avoid recording camera frames.

## Known limits

- Small, slow toe taps from chest height move the picture by about one pixel. Some are still missed on Normal. High sensitivity noticed 51 of 54 toe taps with seed 3, but also four times as much false movement. A lower phone or simply lifting the foot helps more.
- Anything that moves in the picture counts, such as a pet or a second person.
- The camera sees movement, not pressure. A long tile counts when the foot lands. Lifting it early costs the bonus only if that foot moves clearly and alone.
- Both feet moving at the same time weaken each other, because that also happens when the phone or the body moves. Around a double tile they hardly do, see `both` in [motion.js](src/motion.js) and [game.js](src/game.js). A shaky phone can then pass for a hop.
- If both feet stand close together on one side of the picture, the line may not find the gap between them. Drag it there.
- The camera is asked for 1024 × 768 at 60 frames a second. The browser may choose something else.

## Own music

[import-song.js](src/import-song.js) reads an audio file or the sound of a video, [beats.js](src/beats.js) estimates the tempo, [choreo.js](src/choreo.js) makes the steps and [library.js](src/library.js) keeps the sound in this browser. MP3, M4A, and MP4 or MOV with AAC are the best starting points on iPhone. Detection can drift with changing tempo. Test longer files for memory pressure. Keep user media out of Git, network requests and the offline cache.

## Verification and deployment

Use Node 22 or newer and npm. From the project folder, run the following in one terminal.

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
EVERY_SONG=1 npm run test:songs
npm run test:lose
```

All commands passed for this version. The browser runs used mobile-sized Chromium with a simulated camera. These results do not establish accuracy on a physical iPhone.

For a release, commit the source in `mamar`. Copy the **contents** of `dist/` into the Pages repository’s `stepsync/` folder, removing only superseded generated assets there. Preserve the shared CNAME and other projects. Review the scoped diff and push. Check the Pages workflow and compare the live files with the build.

[Vite](vite.config.js) generates the HTML entry points and a versioned [service worker](sw.js). If Safari shows old controls, check the live asset hashes and reopen the app online after the new worker installs.
