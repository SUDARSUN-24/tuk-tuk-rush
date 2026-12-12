/**
 * Platform wrapper: the ONLY file that talks to a portal SDK (CrazyGames SDK v3).
 * Game code calls these functions and never the SDK directly.
 *
 * The SDK is loaded only when the game runs on CrazyGames (or locally with
 * ?useLocalSdk=true to test). Anywhere else the game runs standalone: no SDK download,
 * no ads, local saves. CrazyGames docs: https://docs.crazygames.com/sdk/intro/
 *
 * Rules followed (docs.crazygames.com/requirements/ads, /sdk/game):
 * - gameplayStart / gameplayStop on every start and break, but not for tab switches.
 * - loadingStart / loadingStop around the boot.
 * - Ads: pause the game and mute audio when the ad STARTS, resume on adFinished/adError.
 *   A rewarded ad only rewards on adFinished. Ad errors never block the player.
 * - Respect the portal's "mute audio" setting.
 */
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
const FAKE_AD_MS = 1000;

let sdk = null; // window.CrazyGames.SDK once initialised (environment 'crazygames' or 'local')
let loop = null;
let audio = null;
let adListener = () => {};
let adRunning = false;
let inGameplay = false;
let portalMuted = false;

const log = (...args) => console.log('[platform]', ...args);
const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
const DEBUG_ADS = params.has('debug');

/** True when the page is hosted on CrazyGames (or local SDK testing is asked for). */
export function wantsCrazyGames() {
  const host = location.hostname;
  return host === 'crazygames.com' || host.endsWith('.crazygames.com') || params.get('useLocalSdk') === 'true';
}

function loadScript(src, timeoutMs) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    const timer = setTimeout(() => reject(new Error('SDK load timeout')), timeoutMs);
    s.onload = () => { clearTimeout(timer); resolve(); };
    s.onerror = () => { clearTimeout(timer); reject(new Error('SDK failed to load')); };
    document.head.appendChild(s);
  });
}

/**
 * Step 1 (before the game exists): load + init the SDK if we're on CrazyGames.
 * Never throws: if anything fails the game simply runs standalone.
 */
export async function initPlatform() {
  if (!wantsCrazyGames()) {
    log('standalone (no portal SDK)');
    return;
  }
  try {
    await loadScript(SDK_URL, 10000);
    const s = window.CrazyGames && window.CrazyGames.SDK;
    await s.init();
    if (s.environment === 'crazygames' || s.environment === 'local') {
      sdk = s;
      log(`CrazyGames SDK ready (${s.environment})`);
    } else {
      log(`CrazyGames SDK environment "${s.environment}": running standalone`);
    }
  } catch (e) {
    log('CrazyGames SDK unavailable, running standalone:', e && e.message);
    sdk = null;
  }
}

/**
 * Step 2 (after the game exists): give the wrapper what it needs to pause/mute during ads
 * and to follow the portal's mute setting.
 */
export function attach(options = {}) {
  loop = options.loop ?? null;
  audio = options.audio ?? null;
  if (options.onAdChange) adListener = options.onAdChange;
  if (sdk) {
    const apply = () => {
      const want = Boolean(sdk.game.settings && sdk.game.settings.muteAudio);
      if (want === portalMuted) return;
      portalMuted = want;
      if (want) audio?.suspend();
      else audio?.resume();
    };
    apply();
    try { sdk.game.addSettingsChangeListener(apply); } catch { /* older SDK */ }
  }
}

export const isCrazyGames = () => sdk !== null;

/**
 * What this host allows. On CrazyGames: no links to another playable version (score
 * card link, install-app), no own leaderboard collecting names (privacy rules), and no
 * Escape key (it also exits the portal's fullscreen; P / Backspace do the same jobs).
 */
export function features() {
  const cg = sdk !== null || wantsCrazyGames();
  return { onlineLeaderboard: !cg, installApp: !cg, share: !cg, escapeKey: !cg };
}

/** Where saves go: the SDK Data module on CrazyGames (synced to the player's account), else null = localStorage. */
export function storage() {
  return sdk ? sdk.data : null;
}

const call = (fn) => { try { fn(); } catch (e) { log('SDK call failed', e && e.message); } };

export function loadingStart() { if (sdk) call(() => sdk.game.loadingStart()); }
export function loadingStop() { if (sdk) call(() => sdk.game.loadingStop()); }

/** Call when the player starts or resumes actually playing. */
export function gameplayStart() {
  if (inGameplay) return;
  inGameplay = true;
  if (sdk) call(() => sdk.game.gameplayStart());
  else log('gameplayStart');
}

/** Call when play stops: game over, pause, menus (NOT for tab switches: the portal handles those). */
export function gameplayStop() {
  if (!inGameplay) return;
  inGameplay = false;
  if (sdk) call(() => sdk.game.gameplayStop());
  else log('gameplayStop');
}

/** A special moment (e.g. a new best score). Use sparingly. */
export function happytime() { if (sdk) call(() => sdk.game.happytime()); }

export function isAdRunning() {
  return adRunning;
}

function adStarted(type) {
  adRunning = true;
  loop?.pause('ad');
  audio?.suspend();
  adListener(true, type);
}

function adEnded(type) {
  if (!adRunning) return;
  adRunning = false;
  audio?.resume();
  loop?.resume('ad');
  adListener(false, type);
}

/** Resolves true if the ad played to the end. */
function requestSdkAd(type) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      adEnded(type);
      resolve(ok);
    };
    try {
      sdk.ad.requestAd(type, {
        adStarted: () => adStarted(type),
        adFinished: () => finish(true),
        adError: (err) => { log(`${type} ad: ${err && err.code}`); finish(false); }, // unfilled, cooldown, adblock...
      });
    } catch {
      finish(false);
    }
  });
}

async function runFakeAd(type) {
  if (adRunning) return false;
  adStarted(type);
  await new Promise((resolve) => setTimeout(resolve, FAKE_AD_MS));
  adEnded(type);
  return true;
}

/** Ad between runs. Resolves when the ad is over (or failed / not available). */
export async function showMidgameAd() {
  if (adRunning) return;
  if (sdk) await requestSdkAd('midgame');
  else if (DEBUG_ADS) await runFakeAd('midgame'); // ?debug: test the ad flow; real players see no fake ads
}

/** Opt-in ad. Resolves true only if the player earned the reward. */
export async function showRewardedAd() {
  if (adRunning) return false;
  if (sdk) return requestSdkAd('rewarded');
  if (DEBUG_ADS) return runFakeAd('rewarded');
  return false;
}
