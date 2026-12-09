# Phase 2 plan: Bangkok look, sound and game feel

Written 2026-12-07. The user asked for this phase to be done without check-ins, so this
plan records the decisions instead of waiting for an OK.

Rules kept from Phase 1: Three.js + Vite + plain JS, no downloaded assets or code,
every tuning number in `src/game/config.js`, `src/core/` stays game-agnostic,
English text, no CrazyGames SDK yet.

## 1. Look (all built in code, still one shared material)

- **Glow without extra draw calls.** `sharedMaterial` gets a per-vertex `glow` value
  (patched into the Lambert shader with `onBeforeCompile`). Neon signs, lit windows,
  head and tail lights are just parts with `glow > 0`; one uniform turns them up at night.
- **Tuk-tuk:** stepped canopy with a striped trim, a driver, handlebars, a headlight,
  tail lights and a passenger who rides in the back while you carry an order.
- **Street:** shophouses with roller shutters, balconies, window grids, AC units,
  roof tanks and vertical neon signs; an occasional temple with a tiered roof; food
  carts with umbrellas, trees, street lamps and sagging power-line tangles that stay
  continuous across recycled segments; zebra crossings.
- **Traffic:** taxis get roof signs, every vehicle gets glowing tail lights.

## 2. Time of day

A run starts in late afternoon and drives through sunset into night
(`CONFIG.dayCycle`). Sky, fog, both lights and the glow strength follow keyframes.
At night the tuk-tuk's headlight throws a light pool on the road.

## 3. Game feel

- Close calls: a short slow-motion (real-time, newest call wins), an FOV kick and
  a combo: chained close calls within a few seconds pay x2, x3...
- Speed lines at high speed and exhaust puffs, crash sparks and coin sparkles from
  one pooled instanced particle mesh (1 draw call).
- HUD: the coin chip pops when coins arrive; a combo tag.

## 4. Sound (Web Audio, generated, no files)

`src/core/audio.js` becomes a small synth host: games register sound recipes
(functions that build a few oscillators and noise bursts) and looping sounds with
parameters. Tuk-Tuk registers coin, swerve, close call, pickup, delivered, fail,
crash and a two-stroke engine whose pitch follows the speed. Mute and ad-suspend
behave as before. The AudioContext starts on the first tap or key press
(browsers require a user gesture).

## Not in this phase

Shop / unlockable tuk-tuks (done 2026-12-09 as the garage, see README), missions, obstacles other than traffic, the
CrazyGames SDK. Candidates for Phase 3.

## Budget

Mid-range phones: stay under ~60 draw calls and ~40k triangles on screen, no
shadow maps, no post-processing pass.
