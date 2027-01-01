# Step Sync

A rhythm game played with the feet. The phone watches your feet with its camera, and chunky tiles race down a pixel street to the beat. A giant shows you the next step and catches fire when the song takes off. 48 songs by real musicians in eight places, each rated from one to four flames, four levels, and your own songs and videos.

This folder is the website, https://projects.mamar.site/stepsync/. The iPhone app is a separate native program in `ahmedps520-svg/stepsync-app`.

| Part                                         | Where                                                 |
| -------------------------------------------- | ----------------------------------------------------- |
| Pages and the flow between them              | `index.html`, [src/main.js](src/main.js)              |
| The street, in 3D                            | [src/scene.js](src/scene.js), `street.js`, `paint.js` |
| How hard a song is                           | [src/rating.js](src/rating.js)                        |
| Places, shoes and song covers                | `src/worlds.json`, `src/shoes.js`, `src/cover.js`     |
| Songs                                        | `media/`, [src/songs.json](src/songs.json)            |
| Pictures, and the scripts that draw them     | `src/art/`, [tools/art](#pictures)                    |
| Sync, the learned part of the step detection | [src/sync.js](src/sync.js), [tools/sync](#sync)       |
| Terms and privacy policy                     | `public/terms.html`, `public/privacy.html`            |

## Play

Open the game in a current version of Safari on an iPhone. For a Home Screen icon use **Share → Add to Home Screen** and open it online once. If an in-app browser blocks the camera, open the link directly in Safari.

1. Choose **Play**. Hold your phone above your feet with the screen up, so the rear camera looks down at them.
2. Keep one foot on each side of the line. Nothing has to be marked or found. Move a foot and its side lights up. **Start** is available as soon as there is a picture.
3. Tiles race down the street to two frames. Step when a tile fills its frame: lift a foot, stomp, step sideways or tap your toes. You can set off on the beat or land on it. Both count.
4. A tile with a bar of light means stay. Keep that foot down until the light is gone, while the other foot goes on. Two joined tiles want both feet at once.
5. The line follows your feet if the phone drifts. If the wrong side lights up, drag the line between your feet.
6. Holding the phone still is hard? Choose **Front camera**, stand the phone on the floor against something firm with the screen facing you, and step back until you see both feet.
7. To play with your fingers, tap **Camera** on the first page, so that it says **Fingers**. Then tap the left and right half of the screen, or use the arrow keys. Escape pauses.

**Camera sensitivity** is on the camera page and in the settings. High picks up small toe taps. Low helps if your hands shake. A dark picture pauses the game. **Light** switches on the flashlight where the browser allows it.

The picture stays on the device. No microphone, cookies or analytics are used, and nothing is recorded, sent or kept. Scores and settings are in localStorage. The camera is released on pause, exit, page hide and at the end of a round.

## Your own music

**My music** takes audio files and videos from two seconds to ten minutes, or use the [direct link](https://projects.mamar.site/stepsync/remix.html). A clear beat works better than speech or changing tempo.

The file stays on the device. A worker takes the sound out of a video with MediaBunny, Web Audio decodes it, and [beats.js](src/beats.js) finds the beats. The [choreographer](#how-the-tiles-come) makes the steps from them, with the same long tiles, swaps and double landings as in the songs. [library.js](src/library.js) keeps the sound, without the video, in this browser until the player removes it. It is never part of the offline cache.

## Difficulty

Every song has a rating from one to four flames. [rating.js](src/rating.js) works it out from the steps of the song: how many there are, how dense the busiest eight seconds get, and how often a foot stays down, both land together or one goes twice. The ratings of the 48 songs are in `songs.json`, and a test compares them with the formula. Songs the player adds are rated by the same rules on the device.

The level is a separate choice. It changes how many of these steps the player gets in any song.

Normal is the default. Each level changes the chart, approach speed and timing windows. A step always counts for its own lane. Stepping with the other foot leaves the tile in play, so you can still correct it. With fingers on Normal, Hard and Expert, extra taps and wrong feet cost 40 points and break the combo. With the camera, extra movement costs nothing. A long tile counts there as soon as the foot lands, and 50 points more if the foot stays down until the end. With fingers, letting go early is a miss. Accuracy weights a perfect hit at 100% and a good hit at 60%, with misses and extra taps at zero.

### Energy

The bar with the heart starts full. A miss empties it a little, a good step gives some back. At zero the song is lost.

| Level  | A miss costs | Misses in a row | A perfect step gives |
| ------ | -----------: | --------------: | -------------------: |
| Easy   |          7 % |              15 |                3.5 % |
| Normal |         10 % |              10 |                2.5 % |
| Hard   |         13 % |               8 |                1.8 % |
| Expert |         17 % |               6 |                1.4 % |

A good step gives half as much as a perfect one. Extra taps cost a third of a miss with fingers, except on Easy, and lifting a held foot costs half of one on the camera. The camera overlooks some steps, so mistakes cost 30 % less there. Ten rendered players who step on every tile were never below 62 % in `npm run bench:dance`, on any level from Normal to Expert.

Below half, the street turns red from the edges inward and the giant comes closer. Near 40 % it gets angry, with pictures of its own, red fire and a heartbeat on every beat. At zero the music slows down and the picture closes around its face. The website then offers one free continue a day for five seconds. In the app it is a purchase, and Pro has a free one every day. A lost song is no record.

### Levels

| Level  | Tiles per second | Perfect | Hit window |
| ------ | ---------------: | ------: | ---------: |
| Easy   |       0.9 to 1.3 | ±105 ms |    ±225 ms |
| Normal |       1.4 to 1.9 |  ±80 ms |    ±165 ms |
| Hard   |       1.7 to 2.5 |  ±62 ms |    ±129 ms |
| Expert |       2.0 to 3.0 |  ±48 ms |    ±107 ms |

The best score of every song and level is kept. Every hit counts as a step, and steps unlock the shoes in `src/shoes.js`.

## How the tiles come

[choreo.js](src/choreo.js) writes the steps for the songs and for the player’s own music.

1. Music comes in phrases of two or four bars, each with a mood: intro, verse, build, peak or calm. Bars come from the strong beats and moods from the loudness.
2. Each phrase picks its loudest moments, as many as the level allows. Some phrases lean on the beat, some between the beats, some start busy and then leave a breath, or the other way round.
3. Figures fill these moments: a foot that is held while the other steps two to four times, the same with the feet swapped right after, a hold that ends in a landing with both feet, two or three steps with the same foot, gallops, short walks, and a long rest on one foot in calm parts. What came last is unlikely to come again soon.
4. Where the music repeats a phrase, the steps sometimes answer with left and right swapped. Every song starts with simple steps and ends on both feet.

Every level has its own shortest times for one foot, for changing feet and around a double landing, in `styles`. The figures are written in a small language: `A[ B B B ] B[ A A A ]` holds one foot for three steps of the other and then swaps. The same song always gets the same steps.

Half of all steps or fewer simply change feet now, in runs of about five. Before, it was 86 to 100%, in runs of up to 123.

## Songs

48 instrumental songs by real musicians, six on each floor, all under Creative Commons BY or CC0. Title, artist, source and licence are in `songs.json` and on the **Music credits** page, which the licence requires. Do not add a song without a documented licence.

`tools/songs.py` writes `songs.json` from the song list of the app repository and from `stepcli web`, which finds the beats of every song and how strong each sixteenth is. [songs.js](src/songs.js) turns that into phrases for the choreographer.

## The look

Ink on paper. Every floor has a paper color and two inks, one for each foot. All shapes are multiplied onto the paper, so the floor stays visible through a tile. The camera picture is drawn as a halftone in dark ink, and the side with the moving foot takes the color of its ink. Sole prints are the theme: on the first page, as covers, as shoes and as the icon. No glow, gradients or glass. The font is Familjen Grotesk, see `public/font-licence.txt`.

## Sync

Sync is a small neural network of about 4,700 numbers on top of the movement detector. It looks at how the movement on each side behaved during the last third of a second. When it recognizes a step, the detector asks for less movement on that side. It can only make a step easier, so it never swallows one that would have counted without it. It runs on the phone.

It has learned from rendered players only. **The game does not collect, record or keep video of players**, so there is none to learn from either. To train it again:

1. In `tools/sync`, `node simulate.mjs 100 140` renders the players and `python3 train.py` trains and writes `src/sync.json`. It needs NumPy and JAX.
2. Compare `npm run bench` with `npm run bench -- --sync off`, then try it on a phone. Keep the new version only if it is better.

## Repositories

The source is in `ahmedps520-svg/mamar` under `dev/stepsync/`, the live build in `ahmedps520-svg/ahmedps520-svg.github.io` under `stepsync/` on main. To update the site, publish the contents of `dist` to that folder and leave the shared CNAME and the other projects alone. [handoff.md](handoff.md) has the details.

## Run and deploy

Use Node 24 and npm. Run `npm ci`, then `npm run dev` for local development. For production run `npm run build` and deploy the contents of `dist/` at a static HTTPS origin or in a subdirectory such as /stepsync/. The distribution folder can also be used directly if supplied. Allow the page to use its own camera. Opening index.html from the filesystem will not work.

`npm run preview -- --port 3000 --strictPort` tests the production build on localhost. The service worker keeps the game, the prints and the fonts. A song is kept once it was played, and then works offline too. The site needs no API key or backend.

## How the camera works

There is no pose model and nothing that has to recognise a foot. Every video frame is shrunk to 160 grey pixels in width and handled on the phone, in these steps.

1. [motion.js](src/motion.js) compares the frame with the one from a tenth of a second ago. It works out how the phone itself moved, including tilt, zoom and changes in brightness, and takes that out.
2. What still changed has moved on its own. The amount is added up left and right of the line. Movement on both sides at once is mostly the phone or the body and counts less, unless the song asks for both feet right now. One narrow movement belongs to one foot, even if it crosses the line.
3. A step starts when a side rises above the usual level of that hand and floor, and lands when the movement dies down. A second movement counts as the landing of the same step while the picture still differs from the one before the step.
4. [sync.js](src/sync.js) lowers the threshold when it recognizes a step, see [Sync](#sync).
5. [game.js](src/game.js) takes the start or the landing, whichever is closer to the beat. A held foot has nothing to prove. Only a clear movement of that foot alone, in a moment without other steps, ends the long tile early.
6. [timing.js](src/timing.js) learns how late this phone shows its pictures and how early this player steps, up to 180 ms, and corrects for it. The result is kept for the next round. [audio.js](src/audio.js) also takes the delay of the speaker or headphones into account.

## Tests

- `npm test` exercises the movement detector on rendered players and simple drawings, timing, scoring, the camera request, the charts of all songs and Sync.
- `npm run bench` runs the detector on 36 rendered clips with ten kinds of steps and situations, and a player who stands still. It lists noticed steps, how many were counted, and false movements. The first run renders the clips, which takes about 90 seconds. Add `-- --seed 7` for other random clips. Use a new seed to check a change against clips nobody has tuned for.
- `npm run bench:dance` lets ten rendered players dance real songs for 16 seconds each and counts the tiles they get, by kind: changing feet, the same foot again, long tiles, steps while the other foot is held, and both feet. Add `-- --level hard` or `-- --seed 7`. It renders for about 40 seconds the first time.
- With the production preview running, use `npm run test:browser`. Run `npx playwright install chromium` first or set CHROMIUM_PATH to a compatible system Chromium. APP_URL defaults to http://localhost:3000. This smoke test uses a controlled audio clock and denied camera permission to exercise fallback, scoring, resume, replay and offline reload.
- `npm run test:camera` plays the game with rendered feet that step along to the song in a real video stream, with lifts, sideways steps, toe taps and held feet. It checks a covered lens, practice steps, the front camera, a dragged line, simulated flashlight controls, the first ten seconds of tiles on two floors, missing frame callbacks, pausing and camera shutdown. Set SCREENSHOTS to a folder to keep pictures of each step.
- `npm run test:songs` chooses a song, checks that tiles and music agree, and plays offline. With `EVERY_SONG=1` it also decodes every file and checks its first beat.
- `npm run test:lose` loses a song on purpose. It checks the energy bar, the red picture, the five seconds to continue, going on at the same spot and the results. Set SCREENSHOTS to a folder to keep pictures.
- `npm run test:import` requires FFmpeg, Chromium and the production preview. It makes a silent video, a video and a song with a pulse, then checks offline import, timing, scoring, pause, replay, the camera and removing them.
- On a physical phone, test both feet, small and large steps, phone shake, the front camera and a covered lens.

## Pictures

Everything on the screen is drawn by scripts in `tools/art`, so nothing is taken from other games or brands.

1. `render.mjs` renders the giants and the sneakers from formulas in `giants.glsl`, and `pixel.py` turns them into pixel art with outlines and small palettes. Every giant has three rows of eight pictures: it dances, it cheers and it is furious.
2. `street.py` draws the houses, signs, lamps, tiles and skies of the eight places and packs one picture per place into `src/art`, with a list of where everything is.
3. `extras.py` draws the icons of the pages, a cover for every song and the portraits of the giants. `icon.py` draws the app icon.

In the game, `street.js` puts these pictures into a 3D street, and `paint.js` draws it with WebGL 2 at about 270 pixels across, with reflections on the wet road, and enlarges it without smoothing. `tools/art/street.html` shows any place at any moment of a song while `npm run dev` runs, for example `tools/art/street.html?world=city&at=42000`.
