/**
 * Game loop built on requestAnimationFrame.
 *
 * - Delta time is clamped (max 1/20 s). After a long hitch the game takes a few
 *   small steps instead of one giant one, so objects never tunnel through each other.
 * - Pausing uses named "reasons" ('hidden', 'ad', 'user', ...). The loop runs only
 *   when no reason is active, so an ad finishing can't accidentally un-pause a
 *   game the player paused on purpose.
 * - While paused, requestAnimationFrame is cancelled completely. Nothing runs,
 *   which saves battery.
 */
export function createLoop() {
  let update = () => {};
  let rafId = 0;
  let last = 0;
  let started = false;
  const reasons = new Set();
  const pauseListeners = [];
  const visibilityListeners = [];

  function frame(now) {
    rafId = requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 1 / 20);
    last = now;
    update(dt);
  }

  function run() {
    if (!started || rafId || reasons.size) return;
    last = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  function halt() {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function notify() {
    const paused = reasons.size > 0;
    for (const fn of pauseListeners) fn(paused, [...reasons]);
  }

  document.addEventListener('visibilitychange', () => {
    const hidden = document.hidden;
    if (hidden) loop.pause('hidden');
    else loop.resume('hidden');
    for (const fn of visibilityListeners) fn(hidden);
  });

  const loop = {
    /** Set the per-frame callback: (dt seconds) => void */
    setUpdate(fn) { update = fn; },
    start() {
      started = true;
      if (document.hidden) reasons.add('hidden');
      run();
    },
    pause(reason = 'user') {
      if (reasons.has(reason)) return;
      reasons.add(reason);
      halt();
      notify();
    },
    resume(reason = 'user') {
      if (!reasons.delete(reason)) return;
      run();
      notify();
    },
    isPaused(reason) {
      return reason ? reasons.has(reason) : reasons.size > 0;
    },
    /** fn(paused: boolean, reasons: string[]) */
    onPauseChange(fn) { pauseListeners.push(fn); },
    /** fn(hidden: boolean). Lets the game show its own pause screen. */
    onVisibilityChange(fn) { visibilityListeners.push(fn); },
  };
  return loop;
}
