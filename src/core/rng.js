/**
 * Game random numbers. Gameplay code calls random() instead of Math.random(), so a run
 * can be SEEDED: with the same seed the same sequence of numbers comes out, which is how
 * a daily challenge gives everyone the same road. Purely visual randomness (particles,
 * camera shake) keeps using Math.random() so it never shifts the gameplay sequence.
 *
 * mulberry32: a tiny, fast, well-mixed 32-bit generator; plenty for a game.
 */
let state = 0;
let seeded = false;

export function random() {
  if (!seeded) return Math.random();
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Seed with a number or a string (e.g. '2026-12-09'). */
export function seedRandom(seed) {
  let h = 2166136261 >>> 0; // FNV-1a hash turns a string into a 32-bit seed
  for (const ch of String(seed)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  state = h;
  seeded = true;
}

export function unseedRandom() { seeded = false; }
export const isSeeded = () => seeded;
