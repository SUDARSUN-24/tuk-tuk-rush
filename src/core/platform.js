/**
 * Platform wrapper: the ONLY file that will talk to a portal SDK (CrazyGames later).
 * Game code calls these functions and never the SDK directly, so moving to another
 * portal, or running standalone, means swapping this one file.
 *
 * For now every function is a local stub that console.logs. The ad stubs already
 * follow the real ad flow: pause the game loop + mute audio -> "ad" runs for 1 s ->
 * resume + unmute. Game code that works with the stubs should work with the real SDK.
 */
const FAKE_AD_MS = 1000;

let loop = null;
let audio = null;
let adListener = () => {};
let adRunning = false;
let inGameplay = false;

const log = (...args) => console.log('[platform]', ...args);

/** Give the wrapper what it needs to pause/mute during ads. */
export function initPlatform(options = {}) {
  loop = options.loop ?? null;
  audio = options.audio ?? null;
  if (options.onAdChange) adListener = options.onAdChange;
  log('init (local stub, no SDK)');
  return Promise.resolve();
}

/** Call when the player starts or resumes actually playing. */
export function gameplayStart() {
  if (inGameplay) return;
  inGameplay = true;
  log('gameplayStart');
}

/** Call when play stops: game over, pause, menus. */
export function gameplayStop() {
  if (!inGameplay) return;
  inGameplay = false;
  log('gameplayStop');
}

export function isAdRunning() {
  return adRunning;
}

async function runFakeAd(type) {
  if (adRunning) return false;
  adRunning = true;
  log(`${type} ad start`);
  loop?.pause('ad');
  audio?.suspend();
  adListener(true, type);
  try {
    await new Promise((resolve) => setTimeout(resolve, FAKE_AD_MS));
    return true;
  } finally {
    adRunning = false;
    audio?.resume();
    loop?.resume('ad');
    adListener(false, type);
    log(`${type} ad end`);
  }
}

/** Ad between runs. Resolves when the ad is over (or failed); the game then continues. */
export async function showMidgameAd() {
  await runFakeAd('midgame');
}

/** Opt-in ad. Resolves true if the player earned the reward. */
export async function showRewardedAd() {
  return runFakeAd('rewarded');
}
