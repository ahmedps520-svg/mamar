# Step Sync

A camera-controlled rhythm game played with the feet, as a website and as an iPhone app. It has 51 songs in ten packs, each pack with its own pixel world, and four difficulty levels. You can also bring a video and play to its soundtrack.

| Part                                          | Where                                           |
| --------------------------------------------- | ----------------------------------------------- |
| Game                                          | `src/`, `index.html`, `public/`                 |
| Songs, worlds and the scripts that make them  | `media/`, `tools/music/`, `art/`                |
| Sync, the learned part of the step detection  | [src/sync.js](src/sync.js), [tools/sync](#sync) |
| iPhone app and everything the App Store needs | `ios/`, [APP_STORE.md](APP_STORE.md)            |
| Terms and privacy policy                      | `public/terms.html`, `public/privacy.html`      |

## Play

Open the game in a current version of Safari on an iPhone. For a Home Screen icon use **Share → Add to Home Screen** and open the installed game online once to let it cache. Use a secure HTTPS site with camera permission. If an in-app browser blocks the camera, open the link directly in Safari.

1. Choose **Start Game → Camera → Enable Camera**. Hold your phone above your feet with the screen up, so the rear camera looks down at them.
2. The picture is split into a left and a right side. Keep one foot on each side of the line. Nothing has to be marked or found. Move a foot and its side lights up. The L and R counters count your steps. **Start game** is available as soon as there is a picture.
3. Lift a foot, stomp, step sideways or tap your toes when a block arrives. Keep the foot down on a long block while the other one goes on stepping. Two blocks on a beam of light want both feet at the same moment: a small hop or both toes. In the live picture a circle closes in on each side and meets the inner circle on the beat. You can set off on the beat or land on it. Both count. Every hit leaves a footprint where your toes are.
4. The line follows your feet if the phone drifts. If the wrong side lights up, drag the line between your feet. It then stays where you put it.
5. Holding the phone still is hard? Choose **Front** in the preview, stand the phone on the floor against something firm with the screen facing you, and step back until you see both feet. The picture works like a mirror.
6. Use **Settings → Step sensitivity** or the button below the preview. High picks up small toe taps. Low helps if your hands shake.
7. In **Touch** mode tap or hold either side of the playfield. On desktop use the left/right arrows or A/D. Escape pauses.

A dark picture pauses the game. Use **Light off** in the preview to switch on the rear flashlight, or the flashlight icon during play. This requires a browser and camera that expose flashlight control. If the button reads **Light unavailable**, try a brighter room. Allow a moment for exposure to settle after changing the light.

Your camera stream stays on the device. No microphone or analytics is used. Nothing is recorded, sent or kept, on the website and in the app alike. Scores and preferences use localStorage. Camera tracks are released on pause, exit, page hide and round completion.

## Play a video’s soundtrack

Use **Songs → Use a video’s music**, or the [direct link](https://projects.mamar.site/stepsync/remix.html). Choose a video between two seconds and ten minutes long. MP4 or MOV with AAC audio works best on iPhone. WebM and other codecs depend on browser support. A clear rhythm gives better results than speech, background noise or abrupt tempo changes.

The file stays on the device. A worker uses MediaBunny to extract the compressed audio track. Web Audio decodes it and the worker finds changes in low, mid and high frequency energy, estimates a beat period, and aligns notes with nearby transients. The [choreographer](#how-the-blocks-come) then makes steps from it, with the same long blocks, swaps and double landings as in the songs. Video charts support both camera and touch. A two-second count-in gives notes time to approach before the audio starts. Replay and pause use the same audio clock. To discard the track, choose **Remove video** or another song. The video, audio and chart are never added to the offline cache.

## Difficulty

Normal is the default. Each level changes the chart, approach speed and timing windows. A step always counts for its own lane. Stepping with the other foot leaves the block in play, so you can still correct it. In Touch mode on Normal, Hard and Expert, extra taps and wrong feet cost 40 points and break the combo. In camera mode extra movement costs nothing. A long block counts there as soon as the foot lands, and 50 points more if the foot stays down until the end. In Touch mode letting go early is a miss. Accuracy weights a perfect hit at 100% and a good hit at 60%, with misses and extra taps at zero.

| Level  | Blocks per second | Perfect | Hit window |
| ------ | ----------------: | ------: | ---------: |
| Easy   |        0.8 to 1.0 | ±105 ms |    ±225 ms |
| Normal |        1.2 to 1.9 |  ±80 ms |    ±165 ms |
| Hard   |        1.5 to 2.2 |  ±62 ms |    ±129 ms |
| Expert |        2.0 to 3.0 |  ±48 ms |    ±107 ms |

A round ends with a rank: S from 95% accuracy without a miss, A from 88%, B from 75%, C from 60%. The best result of every song and level is kept.

## How the blocks come

[choreo.js](src/choreo.js) writes the steps for the songs, the original track and the player’s own videos.

1. Music comes in phrases of two or four bars, each with a mood: intro, verse, build, peak or calm. Videos have no written music, so bars come from the strong beats and moods from the loudness.
2. Each phrase picks its loudest moments, as many as the level allows. Some phrases lean on the beat, some between the beats, some start busy and then leave a breath, or the other way round.
3. Figures fill these moments: a foot that is held while the other steps two to four times, the same with the feet swapped right after, a hold that ends in a landing with both feet, two or three steps with the same foot, gallops, short walks, and a long rest on one foot in calm parts. What came last is unlikely to come again soon.
4. Where the music repeats a phrase, the steps sometimes answer with left and right swapped. Every song starts with simple steps and ends on both feet.

Every level has its own shortest times for one foot, for changing feet and around a double landing, in `styles`. The figures are written in a small language: `A[ B B B ] B[ A A A ]` holds one foot for three steps of the other and then swaps. The same song always gets the same steps.

Half of all steps or fewer simply change feet now, in runs of about five. Before, it was 86 to 100%, in runs of up to 123.

## Songs

`tools/music` is a small synthesizer and composer in Python with NumPy and SciPy. `songs.py` describes every song in one line: pack, key, tempo and seed. `python3 make.py` renders all of them in about two minutes, or some of them with `python3 make.py coin-rush`. It writes the MP3 files and `src/songs.json`, which says how strongly every sixteenth note is played. [songs.js](src/songs.js) turns that into phrases for the choreographer, so the feet follow the drums and the melody.

The song "Step Sync" (`public/drive.mp3`) was part of the first version and nobody noted where it came from. It stays on the website and is left out of the App Store app.

## Free and Pro

The App Store app has five free games a day and the first song of every pack for free. Pro removes both limits and adds the music of own videos. A round counts after 15 seconds. The numbers are at the top of [plan.js](src/plan.js). The website has no limits, because Pro cannot be bought there. Purchases go through StoreKit in [StorePlugin.swift](ios/App/App/StorePlugin.swift).

## Sync

Sync is a small neural network of about 4,700 numbers on top of the movement detector. It looks at how the movement on each side behaved during the last third of a second. When it recognizes a step, the detector asks for less movement on that side. It can only make a step easier, so it never swallows one that would have counted without it. It runs on the phone.

It has learned from rendered players only. **The game does not collect, record or keep video of players**, so there is none to learn from either. To train it again:

1. In `tools/sync`, `node simulate.mjs 100 140` renders the players and `python3 train.py` trains and writes `src/sync.json`. It needs NumPy and JAX.
2. Compare `npm run bench` with `npm run bench -- --sync off`, then try it on a phone. Keep the new version only if it is better.

## Repositories

The [camera shortcut](https://projects.mamar.site/stepsync/camera.html) goes directly to the camera mode selection without requesting permission until the player chooses **Enable camera**.

The source of the website is in `ahmedps520-svg/mamar` under `dev/stepsync/`. The iPhone app has its own repository, `ahmedps520-svg/stepsync-app`, with the same files at the top level and the workflows for Apple. [handoff.md](handoff.md) says how to keep both the same. The live build is in `ahmedps520-svg/ahmedps520-svg.github.io` under `stepsync/` on main, served at https://projects.mamar.site/stepsync/. To update the site, run the build from the project folder and publish the contents of dist to that folder. Keep the shared CNAME and other projects unchanged.

## Run and deploy

Use Node 24 and npm. Run `npm ci`, then `npm run dev` for local development. For production run `npm run build` and deploy the contents of `dist/` at a static HTTPS origin or in a subdirectory such as /stepsync/. The distribution folder can also be used directly if supplied. Allow the page to use its own camera. Opening index.html from the filesystem will not work.

`npm run preview -- --port 3000 --strictPort` tests the production build on localhost. The production service worker precaches the game assets, fonts and sound files. Camera mode needs a rear or a front camera. It cannot measure physical contact or pressure. A landing is the moment the movement dies down. Songs and worlds are saved on first use, so a song that was played once also works offline. The site requires no API key or backend. See `public/credits.txt` for dependency notices. You can regenerate the committed artwork with Python, Pillow and NumPy by running `python art/world.py` and `python art/sprites.py` from the project root.

## How the camera works

There is no pose model and nothing that has to recognise a foot. Every video frame is shrunk to 160 grey pixels in width and handled on the phone, in these steps.

1. [motion.js](src/motion.js) compares the frame with the one from a tenth of a second ago. It works out how the phone itself moved, including tilt, zoom and changes in brightness, and takes that out.
2. What still changed has moved on its own. The amount is added up left and right of the line. Movement on both sides at once is mostly the phone or the body and counts less, unless the song asks for both feet right now. One narrow movement belongs to one foot, even if it crosses the line.
3. A step starts when a side rises above the usual level of that hand and floor, and lands when the movement dies down. A second movement counts as the landing of the same step while the picture still differs from the one before the step.
4. [sync.js](src/sync.js) lowers the threshold when it recognizes a step, see [Sync](#sync).
5. [game.js](src/game.js) takes the start or the landing, whichever is closer to the beat. A held foot has nothing to prove. Only a clear movement of that foot alone, in a moment without other steps, ends the long block early.
6. [timing.js](src/timing.js) learns how late this phone shows its pictures and how early this player steps, up to 180 ms, and corrects for it. The result is kept for the next round. [audio.js](src/audio.js) also takes the delay of the speaker or headphones into account.

## Tests

- `npm test` exercises the movement detector on rendered players and simple drawings, timing, scoring, the camera request, the charts of all songs, the free limits and Sync.
- `npm run bench` runs the detector on 36 rendered clips with ten kinds of steps and situations, and a player who stands still. It lists noticed steps, how many were counted, and false movements. The first run renders the clips, which takes about 90 seconds. Add `-- --seed 7` for other random clips. Use a new seed to check a change against clips nobody has tuned for.
- `npm run bench:dance` lets ten rendered players dance real songs for 16 seconds each and counts the blocks they get, by kind: changing feet, the same foot again, long blocks, steps while the other foot is held, and both feet. Add `-- --level hard` or `-- --seed 7`. It renders for about 40 seconds the first time.
- With the production preview running, use `npm run test:browser`. Run `npx playwright install chromium` first or set CHROMIUM_PATH to a compatible system Chromium. APP_URL defaults to http://localhost:3000. This smoke test uses a controlled audio clock and denied camera permission to exercise fallback, scoring, resume, replay and offline reload.
- `npm run test:camera` plays the game with rendered feet that step along to the song in a real video stream, with lifts, sideways steps, toe taps and held feet. It checks a covered lens, practice steps, the front camera, a dragged line, simulated flashlight controls, the first ten seconds of blocks on two floors, missing frame callbacks, pausing and camera shutdown. Set SCREENSHOTS to a folder to keep pictures of each step.
- `npm run test:songs` chooses a song, checks that blocks and music agree, and plays offline. With `EVERY_SONG=1` it also decodes every file and checks its first beat.
- `npm run test:app` builds the App Store version and plays it with a pretend App Store: free limits, purchase and restore. It also plays a round on the camera and checks that nothing is recorded, sent or kept.
- In the repository of the iPhone app, GitHub Actions builds the app on a Mac and starts it in a simulator after every push.
- `npm run test:import` requires FFmpeg, Chromium and the production preview. It creates temporary no-audio and test pulse clips, then checks offline import, timing, scoring, pause, replay and removing the video.
- On a physical phone, test both feet, small and large steps, phone shake, the front camera and a covered lens.
