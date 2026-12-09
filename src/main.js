// Entry point: build the shared core services, then hand them to the game.
// A future game reuses everything here except the TukTukRush import.
import './style.css';
import { createRenderer } from './core/renderer.js';
import { createLoop } from './core/loop.js';
import { createInput } from './core/input.js';
import { createSave } from './core/save.js';
import { createAudio } from './core/audio.js';
import { createUI } from './core/ui.js';
import * as platform from './core/platform.js';
import { DEBUG, createFpsCounter } from './core/debug.js';
import { TukTukRush } from './game/TukTukRush.js';

const gfx = createRenderer(document.getElementById('game-canvas'), { far: 170 });
const save = createSave('tuktukrush');
const audio = createAudio(save);
const loop = createLoop();
const input = createInput(window);
const ui = createUI(document.getElementById('ui'));

const game = new TukTukRush({ gfx, loop, input, save, audio, ui, platform });

platform.initPlatform({
  loop,
  audio,
  onAdChange: (running) => game.onAdChange?.(running),
});

const fps = DEBUG ? createFpsCounter(ui.root, gfx.renderer) : null;

// Silence everything while the loop is paused (pause screen, hidden tab, ads).
let loopPaused = false;
loop.onPauseChange((paused) => {
  if (paused === loopPaused) return;
  loopPaused = paused;
  if (paused) audio.suspend();
  else audio.resume();
});

// Adaptive resolution: if a phone can't hold ~45 fps for 4 seconds of play, render fewer
// pixels (pixel ratio 2 -> 1.5 -> 1). Pixel count is usually what limits phone GPUs.
const RATIO_STEPS = [2, 1.5, 1];
let slowTime = 0;
let sampleTime = 0;
let sampleFrames = 0;
function adaptResolution(dt) {
  if (game.state !== 'playing') { sampleTime = 0; sampleFrames = 0; return; }
  sampleTime += dt;
  sampleFrames++;
  if (sampleTime < 1) return;
  const fps = sampleFrames / sampleTime;
  sampleTime = 0;
  sampleFrames = 0;
  slowTime = fps < 45 ? slowTime + 1 : 0;
  const current = Math.min(gfx.maxPixelRatio, window.devicePixelRatio || 1);
  const next = RATIO_STEPS.find((r) => r < current - 0.01);
  if (slowTime >= 4 && next && game.graphics !== 'high') {
    gfx.setMaxPixelRatio(next);
    slowTime = 0;
    if (DEBUG) console.log(`[perf] low fps (${fps.toFixed(0)}), pixel ratio -> ${next}`);
  } else if (slowTime >= 6 && !next) {
    // Already at pixel ratio 1 and still slow: fewer effects (Graphics: Auto only).
    if (game.onStillSlow() && DEBUG) console.log(`[perf] still slow (${fps.toFixed(0)} fps): low effects`);
    slowTime = 0;
  }
}

loop.setUpdate((dt) => {
  game.update(dt);
  adaptResolution(dt);
  gfx.render();
  fps?.tick(dt);
});
loop.start();

if (DEBUG) window.__game = game; // poke at state from the console while testing

// Installable app + offline play (production builds only; the dev server must stay live).
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`./sw.js?v=${__BUILD__}`).catch(() => {
      // No offline support (private mode, old browser): the game still works online.
    });
  });
}

// Chrome / Android: offer our own "Install" button instead of waiting for the browser.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  game.hud.offerInstall(async () => {
    e.prompt();
    await e.userChoice.catch(() => null);
    game.hud.offerInstall(null);
  });
});
