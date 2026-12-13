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

// Chrome / Android may offer installing the app before the game has booted: keep the event.
let installEvent = null;
let onInstallable = () => {};
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installEvent = e;
  onInstallable();
});

async function boot() {
  // 1. Portal SDK first (only on CrazyGames; instant elsewhere): saves may live there.
  await platform.initPlatform();
  platform.loadingStart();

  const gfx = createRenderer(document.getElementById('game-canvas'), { far: 170 });
  const save = createSave('tuktukrush', platform.storage());
  const audio = createAudio(save);
  const loop = createLoop();
  const input = createInput(window);
  const ui = createUI(document.getElementById('ui'));

  const game = new TukTukRush({ gfx, loop, input, save, audio, ui, platform });
  platform.attach({ loop, audio, onAdChange: (running) => game.onAdChange?.(running) });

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
    const rate = sampleFrames / sampleTime;
    sampleTime = 0;
    sampleFrames = 0;
    slowTime = rate < 45 ? slowTime + 1 : 0;
    const current = Math.min(gfx.maxPixelRatio, window.devicePixelRatio || 1);
    const next = RATIO_STEPS.find((r) => r < current - 0.01);
    if (slowTime >= 4 && next && game.graphics !== 'high') {
      gfx.setMaxPixelRatio(next);
      slowTime = 0;
      if (DEBUG) console.log(`[perf] low fps (${rate.toFixed(0)}), pixel ratio -> ${next}`);
    } else if (slowTime >= 6 && !next) {
      // Already at pixel ratio 1 and still slow: fewer effects (Graphics: Auto only).
      if (game.onStillSlow() && DEBUG) console.log(`[perf] still slow (${rate.toFixed(0)} fps): low effects`);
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
  platform.loadingStop();

  if (DEBUG) window.__game = game; // poke at state from the console while testing

  // Installable app + offline play: our own site only (production builds; not on portals,
  // which host the game themselves and don't allow pointing players elsewhere).
  if (platform.features().installApp) {
    if (import.meta.env.PROD && 'serviceWorker' in navigator) {
      const register = () => navigator.serviceWorker.register(`./sw.js?v=${__BUILD__}`).catch(() => {
        // No offline support (private mode, old browser): the game still works online.
      });
      if (document.readyState === 'complete') register();
      else window.addEventListener('load', register);
    }
    onInstallable = () => {
      game.hud.offerInstall(async () => {
        installEvent.prompt();
        await installEvent.userChoice.catch(() => null);
        installEvent = null;
        game.hud.offerInstall(null);
      });
    };
    if (installEvent) onInstallable();
  }
}

boot();

// Visit counter for the owner's private site hub (site-hub.baan-saffron.workers.dev): one beacon per page view,
// daily totals only. No cookies, no IP addresses, nothing typed. Only runs on the live site.
(function () {
  var SITE = 'tuktuk', HOST = 'tuk-tuk-rush.pages.dev', PREFIX = '/';
  try {
    if (location.hostname !== HOST || location.pathname.indexOf(PREFIX) !== 0) return;
    if (navigator.webdriver || navigator.globalPrivacyControl || localStorage.getItem('hub-ignore')) return;
    var day = new Date(Date.now() + 252e5).toISOString().slice(0, 10);
    var seenKey = 'hub-seen-' + SITE, visitKey = 'hub-visit-' + SITE;
    var seen = localStorage.getItem(seenKey), first = !sessionStorage.getItem(visitKey);
    sessionStorage.setItem(visitKey, '1');
    if (seen !== day) localStorage.setItem(seenKey, day);
    navigator.sendBeacon('https://site-hub.baan-saffron.workers.dev/api/hit', JSON.stringify({
      s: SITE, p: location.pathname, r: first ? document.referrer : '', v: first ? 1 : 0,
      u: seen !== day ? 1 : 0, n: seen ? 0 : 1, m: matchMedia('(pointer: coarse)').matches ? 1 : 0
    }));
  } catch (e) { /* never get in the way of the page */ }
})();
