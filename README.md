# Merge Monsters Run

An auto-running lane game for YouTube Playables. Steer a monster through math gates and merge pickups, grow into new forms, and beat the boss by being bigger. Runs stay under a minute. Coins buy skins and a higher starting size. Best score, coins, level, and unlocks persist through the Playables save API.

Art is drawn on a canvas. Sound is procedural Web Audio. There is no engine and no third-party runtime code in the upload zip.

## Play

```bash
npm install
npm run build
```

The build writes `dist/merge-monsters-run.zip` (index.html at the archive root) and prints the zip size. `npm test` builds, boots that zip in headless Chrome with the mock SDK, and refreshes the screenshots.

Unzip the archive and open `index.html` in a browser, or serve the unzipped folder. Drag or swipe to steer. Arrow keys or A and D also steer. Enter or Space starts a run from the menu and restarts from the results.

## Screenshots

| Viewport | File |
| --- | --- |
| Portrait 390×844 | `screenshots/portrait-390x844.png` |
| Landscape 1280×720 | `screenshots/landscape-1280x720.png` |
| Ultrawide 2560×1080 | `screenshots/ultrawide-2560x1080.png` |

Captured from the built zip in headless Chrome while a run is in progress.

## Rule checklist

| Rule | Where it is met |
| --- | --- |
| Plain HTML5 and JavaScript. No WASM, no `eval` or `new Function`, no web workers. | `src/index.html`, `src/game.js`, `src/audio.js`, `src/levelgen.js`, `src/mock-sdk.js`. `build.mjs` scans the zip contents and fails on those APIs. |
| Load `https://www.youtube.com/game_api/v1` before any game code. | `src/index.html` script order: SDK, then `mock-sdk.js`, `audio.js`, `levelgen.js`, `game.js`. `build.mjs` checks that order. |
| Call `firstFrameReady` when the loading screen is shown. | `boot` in `src/game.js` draws `drawLoading` (the word Loading is on screen), then calls `ytgame.game.firstFrameReady` once. |
| Call `gameReady` once, only when the game is playable. | `beginLoad` in `src/game.js` waits for `loadData`, switches to the menu, draws it, then calls `ytgame.game.gameReady` once via `didReady`. |
| Persist only with `saveData` and `loadData`. | `persist` and `beginLoad` in `src/game.js`. The mock keeps its copy in a variable. `build.mjs` rejects other storage APIs. |
| `loadData` resolves before the first `saveData`. | `beginLoad` awaits `loadData` and sets `saveReady`. `persist` returns immediately until that flag is set. If load settles after the player has already progressed, the in-memory progress is kept and written only after the load finishes. |
| Save format is versioned and backward compatible, and stays under 500 KiB. | `normalizeSave` in `src/game.js` writes `v: 1`, fills missing fields, ignores unknown fields, and drops unknown skin ids. `persist` refuses a payload over 20,000 characters. A normal save is a few hundred bytes. |
| Do not use localStorage, sessionStorage, IndexedDB, or cookies. | No calls in the game. `mock-sdk.js` stores the string in memory only. `build.mjs` fails the build if those APIs appear in the zip. |
| Respect `isAudioEnabled` at startup. | `bindSdk` in `src/game.js` reads `ytgame.system.isAudioEnabled` and passes it to `MMAudio.setEnabled`. |
| Subscribe to `onAudioEnabledChange`. | `bindSdk` updates `MMAudio.setEnabled`, stops music when audio is disabled, and does not start a context until a pointer or key gesture. |
| Pause on `onPause` and resume on `onResume`. Do not use the Page Visibility API. | `bindSdk` calls `setPaused`. Pause freezes the sim, suspends audio, and flushes a save. No visibility or page-hide listeners. `build.mjs` rejects `visibilitychange` and `document.hidden`. |
| `sendScore` matches the best score in the save. | `submitBest` sends `{ value: save.bestScore }` after load when that score is above zero, and again from `finishScore` after the save is updated. The same integer is shown as Best. |
| Mock SDK when `ytgame` is missing, memory only. | `src/mock-sdk.js` installs `window.ytgame` only if it is undefined. `saveData` / `loadData` use a string in memory. |
| No runtime network calls except the SDK script. | The only `http(s)` URL in the zip is the SDK URL in `src/index.html`. `build.mjs` fails on any other. |
| No CDNs, analytics, web fonts, or remote images. Paths are relative. Filenames use only letters, digits, `_`, `-`, and `.`. | Canvas art in `drawMonster` and the other draw functions. `Verdana, Trebuchet MS, sans-serif` only. Scripts and `favicon.svg` are relative. `build.mjs` checks every zip entry name and rejects nested paths. |
| Initial download under 15 MiB and playable in under 5 seconds. | `build.mjs` fails above 15 MiB and prints the size (the zip is a few dozen kilobytes). The loading splash waits at least 480 ms and at most about 3 seconds for `loadData`, then opens the menu. |
| Every aspect ratio from tall portrait to ultrawide, live resize, no orientation lock. | `resize`, `layoutNow`, and `syncSize` in `src/game.js` rebuild the road, HUD, and buttons from the window size. `drawMenu`, `drawShop`, and `drawResult` reflow. There is no orientation lock. |
| Touch and mouse via pointer events. Keyboard is a bonus. | `bindInput` uses pointer down, move, and up to drag-steer, and click-tests buttons. Arrow keys and A/D steer. Enter and Space activate the primary button. |
| No share prompts, exit buttons, or external links. | Buttons are Play, Shop, Back, Run Again, and Home. Home returns to the menu. Nothing leaves the page. |
| Suitable for ages 13 and up. Original art only. | Cute monsters, math gates, and a size contest. No assets from other games. Every sprite is drawn in `src/game.js`. |

## Save shape

```json
{
  "v": 1,
  "bestScore": 0,
  "coins": 0,
  "level": 1,
  "startBonus": 0,
  "skins": ["mint"],
  "equippedSkin": "mint",
  "runs": 0
}
```

Older saves that omit fields still load. Unknown fields are ignored. `mint` cannot be removed.

## Project layout

| Path | Role |
| --- | --- |
| `src/index.html` | Shell and SDK script tag |
| `src/mock-sdk.js` | In-memory Playables stand-in |
| `src/audio.js` | Procedural Web Audio |
| `src/levelgen.js` | Seeded tracks and boss size |
| `src/game.js` | Simulation, input, rendering, save |
| `src/favicon.svg` | Icon drawn for this game |
| `build.mjs` | Copies the upload set, runs the rule scan, writes the zip |
| `test/playtest.mjs` | Headless boot, input, save/load, and screenshots |
| `screenshots/` | Portrait, landscape, and ultrawide captures |
