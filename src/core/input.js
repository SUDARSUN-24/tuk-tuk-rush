/**
 * Input turns raw keyboard and touch events into game ACTIONS:
 *   'left' | 'right' | 'up' | 'down' | 'confirm' | 'tap' | 'key'
 * Game code only listens for actions and never reads key codes, so adding a
 * gamepad or on-screen buttons later doesn't change any game logic.
 *
 * Swipe is detected while the finger is still moving, as soon as it passes the
 * threshold, instead of on release. That saves ~100 ms and makes dodging feel snappy.
 */
const KEY_ACTIONS = {
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'confirm', Enter: 'confirm', NumpadEnter: 'confirm',
};

// Keys whose default browser action (page scroll) must be blocked. This matters a
// lot inside a portal iframe, where arrow keys/space would otherwise scroll the page.
const BLOCK_DEFAULT = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space']);

export function createInput(target = window, { swipeThreshold = 28, tapMaxMove = 12, tapMaxTime = 350 } = {}) {
  const listeners = new Map();

  function emit(action, detail) {
    const set = listeners.get(action);
    if (set) for (const fn of set) fn(detail);
  }

  // ---------- keyboard ----------
  // Typing in a text field (e.g. a leaderboard name) must not steer, honk or pause.
  const typing = (e) => e.target instanceof Element && e.target.closest('input, textarea, [contenteditable="true"]');

  target.addEventListener('keydown', (e) => {
    if (typing(e)) return;
    if (BLOCK_DEFAULT.has(e.code)) e.preventDefault();
    if (e.repeat) return; // holding a key must not zip across all lanes
    const action = KEY_ACTIONS[e.code];
    if (action) emit(action, { source: 'key', code: e.code });
    emit('key', { code: e.code });
  });
  // Key releases, for things you hold (a horn, a boost). 'keyup' also fires for every key
  // when the window loses focus, because the real keyup would then never arrive.
  target.addEventListener('keyup', (e) => { if (!typing(e)) emit('keyup', { code: e.code }); });
  window.addEventListener('blur', () => emit('keyup', { code: '*' }));

  // ---------- touch / mouse (pointer events cover both) ----------
  let pointerId = null;
  let startX = 0, startY = 0, startT = 0;
  let swiped = false;

  // Taps on real buttons (mute, play again) belong to the button, not the game.
  const isUiControl = (el) => el instanceof Element && el.closest('button, a, input, [data-ui-control]');

  target.addEventListener('pointerdown', (e) => {
    if (pointerId !== null || isUiControl(e.target)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    pointerId = e.pointerId;
    startX = e.clientX; startY = e.clientY; startT = performance.now();
    swiped = false;
  });

  target.addEventListener('pointermove', (e) => {
    if (e.pointerId !== pointerId || swiped) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < swipeThreshold) return;
    swiped = true;
    if (Math.abs(dx) >= Math.abs(dy)) emit(dx < 0 ? 'left' : 'right', { source: 'swipe' });
    else emit(dy < 0 ? 'up' : 'down', { source: 'swipe' });
  });

  const end = (e) => {
    if (e.pointerId !== pointerId) return;
    pointerId = null;
    if (swiped || e.type === 'pointercancel') return;
    const moved = Math.hypot(e.clientX - startX, e.clientY - startY);
    if (moved <= tapMaxMove && performance.now() - startT <= tapMaxTime) {
      emit('tap', { source: e.pointerType, x: e.clientX, y: e.clientY });
    }
  };
  target.addEventListener('pointerup', end);
  target.addEventListener('pointercancel', end);

  // Stop long-press menus and double-tap zoom from interrupting play on mobile.
  target.addEventListener('contextmenu', (e) => e.preventDefault());

  return {
    /** Subscribe to an action. Returns an unsubscribe function. */
    on(action, fn) {
      if (!listeners.has(action)) listeners.set(action, new Set());
      listeners.get(action).add(fn);
      return () => listeners.get(action).delete(fn);
    },
  };
}
