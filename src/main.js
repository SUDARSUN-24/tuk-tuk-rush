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

loop.setUpdate((dt) => {
  game.update(dt);
  gfx.render();
  fps?.tick(dt);
});
loop.start();

if (DEBUG) window.__game = game; // poke at state from the console while testing
