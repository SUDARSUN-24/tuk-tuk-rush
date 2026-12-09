# Phase 3 plan: the 20 ideas

Written 2026-12-09. The user asked for all 20 ideas ("do all these"). Built in batches,
each tested, committed and pushed; deployed to Cloudflare at the end.

Rules kept: Three.js + Vite + plain JS, no downloaded assets or code, tuning in
`src/game/config.js`, `src/core/` game-agnostic, English text, free tech only
(the leaderboard uses Cloudflare's free D1 database), CrazyGames SDK still untouched.

## Batch 1: power-ups (ideas 1-3) + brake
- Coins and power-ups float above the lanes and move with TRAFFIC (not the road), so they
  never pass through a car; a car that changes lane onto coins scoops them up.
- Krating Daeng can: 4 s nitro (x1.5 speed), smash cars out of the way, flames; 1 s grace after.
- Amulet (phra khrueang): absorbs one crash. Magnet: pulls coins from every lane. x2 coins.
- Brake (swipe down / S / Down): a short slowdown. Needed by the tourist passenger.

## Batch 2: stunts (6-8)
- Two wheels: two swerves within 0.45 s pop the tuk-tuk onto two wheels (narrower hitbox,
  coins tick up). Swerve the other way to land (+bonus), the same way again = tip over.
- Ramps in roadworks zones: jump over traffic, steer in the air, swipe up in the air to spin.
  Landing on a car is a crash.
- Police: police cars in traffic. Honk at one and it chases you for 20 s; staying in its lane
  too long fills a "busted" meter (-time, -coins). Escape = coins.

## Batch 3: passengers (4-5)
- Types: local, tourist (x2; slow down with the brake at photo spots), monk (no honking,
  merit bonus), grandma (no sharp double swerves), office worker (x3 if fast),
  party backpacker (screen sways, x1.5).
- Haggling: on pickup, slow motion and a sweeping price needle; tap to lock the fare.
  Higher = more coins, past the passenger's hidden limit they walk off.

## Batch 4: events (9-11, 18)
- Songkran: a festival stretch with no traffic: water arches (coins), splashing crowds
  (screen splashes). Loy Krathong: at night, sky lanterns rise and lantern pickups float.
- Elephant crossing: a rare zone, walks across the lanes, horn has no effect, hitting it = crash.
- Monsoon storm: rain, lightning + thunder, darker wet road, sluggish steering.

## Batch 5: customization (15-17)
- Garage tabs: Tuk-tuks | Horns | Style | Upgrades.
- Horns: classic, elephant trumpet, La Cucaracha (folk tune, public domain), boat horn.
- Style: underglow colours and stickers on any tuk-tuk. Upgrades: boost / magnet length,
  horn reach, brakes.
- Radio: generated Thai-style music (luk thung, T-pop), on/off and station switch.

## Batch 6: online (12-14)
- Cloudflare Pages Functions + D1: POST /api/score, GET /api/leaderboard (all-time, daily).
  Name filter, rate limit, plausibility checks. A browser game can always be cheated;
  this keeps it honest enough for fun.
- Daily challenge: a seeded random generator (core/rng.js) makes the road the same for
  everyone that day (same seed; player timing still makes each run differ a little).
- Ghost: your best run's line is recorded and replayed as a see-through tuk-tuk.

## Batch 7: polish (19-20)
- Crash cam: slow motion from a side angle, then a score card image to share/download.
- Installable app: web manifest, icons, a service worker that caches the game for offline.
