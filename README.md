# Bangkok Tuk-Tuk Rush

A low-poly 3D endless driver set in Bangkok, built for the web. Plays on phones and desktop.

**Play:** https://tuk-tuk-rush.pages.dev · **Case study:** https://sudasun.vercel.app/work/tuk-tuk-rush
**Phase 2** (see `PHASE2.md`): a low-poly Bangkok street built entirely in code, a run that drives from
afternoon through sunset into night, generated sound, and game feel (close-call combos, slow motion,
speed lines, particles). Phase 1 was the gray-box prototype that proved the driving.
**Phase 3** (see `PHASE3.md`): garage (tuk-tuks, horns, style, upgrades), five Bangkok districts,
lane-changing traffic AI, a held horn, obstacle zones, missions, power-ups (Krating Daeng nitro,
amulet, magnet, x2), stunts (two wheels, ramp jumps, air spins), police chases, passengers with
personalities and haggling, festivals (Songkran, Loy Krathong), an elephant crossing, monsoon
storms, a generated Thai-style radio, an online leaderboard, a daily challenge, ghost races,
a crash cam with a shareable score card, and an installable offline app.

Built with [Three.js](https://threejs.org) and [Vite](https://vite.dev), plain JavaScript. All game code and art are original.

## Run it

```bash
npm install
npm run dev
```

Open the URL Vite prints (default http://localhost:5173).

**On your phone:** connect the phone to the same Wi-Fi network, then open the `Network:` URL Vite prints,
e.g. `http://192.168.1.x:5173`. (Windows may ask to allow Node through the firewall the first time.)

**Performance overlay:** add `?debug` to the URL (e.g. `http://192.168.1.x:5173/?debug`) to show
FPS, worst frame time, draw calls and triangles. Debug mode also exposes `window.__game` in the
console and lets you press **R** mid-run to test the rewarded-ad flow (+10 s).

## Play online

**https://tuk-tuk-rush.pages.dev** (Cloudflare Pages). Works on phones (swipe), tablets and desktop (arrow keys).

Leaderboard backend: `functions/` (Cloudflare Pages Functions) + D1 database `tuk-tuk-rush-db`
(schema in `migrations/`, binding in `wrangler.toml`). Local: `npm run build`, then
`npx wrangler d1 migrations apply tuk-tuk-rush-db --local` and `npx wrangler pages dev dist --port 8788`;
the Vite dev server forwards `/api` there.

Deploy a new version: `npm run deploy` (builds, then uploads `dist/` with Wrangler; needs `wrangler login` once).
`public/_headers` caches the hashed files in `/assets` for a year and makes the page itself revalidate,
so players get a new version on their next load.

## Build

```bash
npm run build     # outputs static files to dist/
npm run preview   # serves dist/ locally to check the build
```

**Slow phones:** if a run can't hold about 45 fps for 4 seconds, the game lowers its rendering resolution one step (pixel ratio 2 → 1.5 → 1). With `?debug` the console logs each step.

`dist/` is fully static and uses relative paths (`base: './'`), so it works from any sub-folder or iframe.
Current size: about **213 KB gzipped** (measured: Three.js ~450 KB of the ~770 KB minified, all game code ~166 KB). The GLTF loader is split into a
separate chunk that only downloads once a model file is configured.

## Controls

| Action | Desktop | Mobile |
| --- | --- | --- |
| Start | Tap/click, any arrow key, Space/Enter | Tap or swipe |
| Change lane | ← → or A / D | Swipe left / right |
| Play again | Button, Space / Enter | Button |
| Pause / resume | P or Esc, pause button | Pause button (auto-pauses when the tab is hidden) |
| Mute | M, speaker button | Speaker button |
| Horn | hold H (repeats every 1.6 s while held) | hold the HONK button |
| Brake (tourist photos!) | ↓ or S | swipe down |
| Air spin (while jumping) | ↑ or W | swipe up |
| Haggle: lock the price | Space / Enter / tap | tap or Deal! |
| Radio | F, radio button | radio button |
| Leaderboard | L, Leaderboard button | Leaderboard button |
| Settings / How to play | gear button, pause screen | gear button, pause screen |
| Garage | G, Garage button (start and results screens) | Garage button |
| In the garage | ← → browse, Enter buy / drive, Esc or G back | Arrows or swipe, buttons |

## How it plays

- 3 lanes. Traffic comes in rows that never block every lane. Speed ramps from ~54 to ~122 km/h over ~2 minutes.
- **Districts (levels):** Khao San Road → Yaowarat → Sukhumvit → Silom → Ratchada Rush Hour (endless).
  Drive 650 / 850 / 1050 / 1250 m to clear each one: a gong, +8 s, +10 coins and a banner with the
  district's Thai name and a short fact. Each district has denser traffic, more lane changers,
  motorbike taxis and buses (`CONFIG.districts`); the numbers slide smoothly toward the next district's.
- **Traffic AI:** every vehicle runs a small state machine, cruise → signal → shift → cruise. Fairness rules
  in `traffic.js`: the blinker always flashes first; a lane change only starts when the vehicle is far enough
  ahead that signal + move + 1 s of reaction fit before it reaches you; and only when the vehicle is alone in
  its row, so all 3 lanes are never blocked at once. Motorbike taxis (orange vests) weave up to twice.
- **Horn:** H or the HONK button. The nearest vehicle ahead in your lane pulls over if it safely can
  (room next to it, far enough away). 1.6 s cooldown.
- **Obstacle zones** (every ~400-550 m, from 300 m): a street market spilling onto the road (food carts,
  sleeping soi dogs), roadworks (barriers with arrow boards, flood puddles) or monsoon flooding. Food carts
  and roadworks are a crash. A puddle costs 2 s and some speed; hitting a dog costs 3 s, but one honk wakes
  every dog in earshot and it trots off (+2 coins each). Obstacles stand still while traffic drives forward,
  so a zone first stops new traffic and waits for a gap behind the last car: an obstacle can never pass
  "through" a car. Rows follow the same never-3-lanes rule as traffic. Numbers in `CONFIG.obstacles` / `CONFIG.zones`.
- **Missions:** 3 active (start screen, bottom). Finishing one pays its coins at once (toast mid-run) and the
  next mission takes its slot after the run. 19 missions in order, then they repeat with 1.5x, 2x... targets.
  Some count over all runs (deliveries, honks, dogs). Never two missions about the same thing at once.
- **Power-ups** float with the traffic (never inside a car): Krating Daeng nitro (smash through cars),
  amulet (saves one crash), coin magnet, x2 coins; plus coin trails.
- **Stunts:** two quick swerves = two wheels (swerve back to land, the same way again = tip over);
  car-carrier ramp trucks and roadworks ramps launch you, swipe up in the air to spin.
- **Police:** honk at a police car and it chases you for 20 s; keep changing lanes to escape.
- **Passengers** (local, tourist, monk, grandma, office worker, party backpacker) each add a rule;
  haggle the fare when they board (tap to lock the needle, too greedy and they walk).
- **Events:** Songkran water-fight zones, Loy Krathong sky lanterns at night, a rare elephant
  crossing, monsoon storms with lightning and slippery steering.
- **Online:** leaderboard (all-time and per day), daily challenge (same seeded road for everyone,
  perks off), ghost of your best run, shareable score card. Installable (Add to Home Screen) and
  playable offline after the first visit.
- **Passengers** ask for Bangkok landmarks (Wat Arun, Chatuchak Market, ...) and say "Khop khun!" (thank you).
- **Close-call combo:** chain close calls within 3.5 s for x2, x3... coins (up to x5), with a brief slow motion and an FOV punch.
- **Time of day:** each run starts in late afternoon and reaches full night after about 110 s. Neon signs, windows, street lamps, tail lights and the tuk-tuk's headlight come on as it gets dark.
- **Crash = game over.** The run timer reaching 0 also ends the run.
- **Close call:** swerve out of a lane just before a car would hit you; when it passes in the lane next to you, +1 coin and a small camera shake. Each car counts once.
- **Deliveries:** drive through the green beam to pick up a passenger, then reach an orange drop-off before the order countdown ends. A missed drop-off spawns another one while time remains. Success gives coins (more if fast) and +8 s on the run timer.
- **Garage:** coins are a balance you can spend. Six tuk-tuks, each with its own paint and a small perk:

  | Tuk-tuk | Price | Perk |
  | --- | --- | --- |
  | Bangkok Blue | free | none |
  | Mango Taxi | 150 | +4 s on the clock |
  | Chili Racer | 350 | snappier steering |
  | Jasmine | 700 | combos last 1 s longer |
  | Night Neon | 1200 | +3 coins per delivery |
  | Golden Garuda | 2000 | +20% coins from everything |

  The garage shows the tuk-tuk cruising at dusk with the camera circling it; locked ones can be previewed.
  A NEW badge and a line on the results screen say when you can afford one. Prices, perks and paint are in `CONFIG.tuktuks`.
- Score = metres driven + 10 × coins. Best score, furthest district, coins, owned and selected tuk-tuks and the mute setting are saved in `localStorage` (and the game still works if storage is blocked).

## Folder structure

```
src/
  main.js            Entry: creates the core services, starts the game
  style.css          All UI styling (HUD, screens, popups)
  core/              Reusable in any future game; knows nothing about tuk-tuks
    renderer.js      WebGL renderer + scene + camera, pixel ratio capped at 2, resize
    loop.js          requestAnimationFrame loop, clamped dt, named pause reasons, tab-hide pause
    input.js         Keyboard + swipe/tap turned into actions (left/right/confirm/tap/...)
    save.js          localStorage wrapper, every access in try/catch, memory fallback
    audio.js         Web Audio synth host: register sound recipes + loops, mute (saved), suspend
    synth.js         tone() and noise() building blocks for generated sounds
    platform.js      Portal SDK wrapper; local stubs for now (gameplayStart/Stop, ads)
    pool.js          Generic object pool (no allocations during play)
    models.js        createSwappable(): primitive now, GLB model later, same Group
    ui.js            Screen switching + pooled floating popups
    debug.js         ?debug flag + FPS/draw-call counter
  game/              Tuk-Tuk Rush only
    config.js        Every tuning number (speeds, lanes, spawn rates, timers, camera)
    TukTukRush.js    State machine: start -> playing <-> paused -> over -> restart; start/over <-> garage
    road.js          9 recycled road segments + building rows
    player.js        Tuk-tuk built from a paint scheme (cached per scheme), spring lane change, tilt
    traffic.js       Pooled cars/vans, row spawning, difficulty ramp
    collision.js     Box collision + near-miss rule
    delivery.js      Pickup/dropoff markers and order countdown
    cameraRig.js     Chase camera, portrait fit, speed FOV, trauma shake, garage orbit
    hud.js           Start / HUD / pause / game-over / ad screens (DOM)
    garage.js        Garage screen: owned + selected tuk-tuks (saved), buy and choose
    obstacles.js     Obstacle models, zone state machine (idle -> clearing -> zone), hits, horn vs dogs
    missions.js      Active missions, progress, rewards, refill order (saved)
    pickups.js       Coin trails, power-ups and lanterns (move with traffic)
    stunts.js        Two-wheel tricks, jumps, air spins
    police.js        Police chase car
    passengers.js    Passenger types, haggling, ride rules
    events.js        Monsoon storm (rain, lightning) and Loy Krathong sky lanterns
    ghost.js         Records runs, replays your best as a see-through tuk-tuk
    leaderboardScreen.js  Leaderboard screen + name box
    scoreCard.js     Share image (crash photo + score)
  core/rng.js        Seedable random numbers (daily challenge)
  core/leaderboard.js  Leaderboard API client (timeouts, offline-safe)
functions/           Leaderboard API (Cloudflare Pages Functions)
migrations/          D1 database schema
public/sw.js         Service worker (offline play); manifest + icons in public/
    geometry.js      Merged vertex-coloured meshes; per-vertex glow in the one shared material
    dayCycle.js      Sky dome, sun/moon/stars, fog, lights and glow from afternoon to night
    effects.js       Pooled instanced particles (smoke, sparks) and speed lines
    sounds.js        Every sound recipe and the two-stroke engine loop
public/models/       Put .glb files here later
```

### Swapping in a real model later

Put the file in `public/models/` (e.g. `public/models/tuktuk.glb`) and set
`models.tuktuk: 'models/tuktuk.glb'` in `src/game/config.js`. The primitive is replaced inside the
same object and scaled to the same length. Collision uses the sizes in `config.js`, so gameplay doesn't change.

## Performance notes

- ~25–50 draw calls in play: each road segment, car and the tuk-tuk is a single merged mesh, and everything shares one vertex-coloured material.
- Level of detail: street blocks further than 80 m use a low-detail copy (same houses, no small parts):
  street triangles 54.7k -> 45.5k. Game logic costs ~0.1 ms per frame (0.4 ms at the 95th percentile)
  in the busiest scene measured (rush hour + storm + lanterns + police + nitro).
- Graphics setting: Auto / High / Low. Auto lowers the pixel ratio (2 -> 1.5 -> 1) under ~45 fps, then
  switches to Low effects (half particles, no exhaust or speed lines, half rain and lanterns).
- No shadow maps: "blob" shadows are baked into each vehicle mesh.
- Pixel ratio capped at 2; MSAA is only used on low-DPI screens.
- Road segments, cars and popups are pooled. In a 60 s max-difficulty soak test, the car pool and JS heap stayed flat.

## Platform / ads

`src/core/platform.js` is the only file that talks to a portal SDK: the **CrazyGames HTML5 SDK v3**
(https://docs.crazygames.com/sdk/intro/).

- It is loaded **only** when the game runs on a CrazyGames domain (or with `?useLocalSdk=true` to test
  locally, as the docs describe). On our own site nothing extra loads and there are no ads.
- `loadingStart` / `loadingStop` around the boot; `gameplayStart` / `gameplayStop` on every run start,
  pause, menu and game over, but not when the tab is hidden (the portal tracks that); `happytime` on a
  new best score.
- Midgame ad on "Play again" (the SDK limits frequency). The game pauses and mutes when an ad starts and
  continues on `adFinished` or `adError`; ad errors (cooldown, adblock, unfilled) never block play.
- The portal's "mute audio" setting silences the game.
- Saves go to the SDK **Data module** (synced to the player's CrazyGames account); existing local
  progress is copied over once.
- Not shown on CrazyGames (their rules: no links to another playable version, consent for collecting
  personal data): our own online leaderboard and name box, the Share button, Install app and the
  offline service worker. The daily challenge and ghost still work (local best).
- `?debug` on our own site still shows a 1 s fake "Ad break" to test the ad flow.

Before submitting: test in CrazyGames' Preview tool (Developer Portal), tick "Progress Save: Data
Module" at submission, and add the cover art there.

## Third-party code

- three.js: MIT License
- Vite (dev/build tool only, not shipped): MIT License
- CrazyGames SDK v3: loaded from sdk.crazygames.com at runtime, only when hosted on CrazyGames.

No other third-party code or assets. The app icons are drawn in code (`public/icons/icon.svg`).
