/**
 * Tiny save system on top of localStorage.
 *
 * localStorage can throw: Safari private mode, storage disabled in an iframe,
 * quota full. So every access is wrapped in try/catch. If storage is unavailable
 * the game keeps working with an in-memory copy; progress just won't survive a reload.
 *
 * All keys share one namespace prefix so several games on one portal domain don't clash.
 * Later, the portal's own data/save API can replace this file behind the same get/set interface.
 */
export function createSave(namespace) {
  const prefix = `${namespace}:`;
  const memory = new Map();

  let storage = null;
  try {
    const probe = `${prefix}__probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    storage = window.localStorage;
  } catch {
    storage = null;
  }

  return {
    get available() { return storage !== null; },

    get(key, fallback) {
      if (memory.has(key)) return memory.get(key);
      let value = fallback;
      try {
        const raw = storage ? storage.getItem(prefix + key) : null;
        if (raw !== null) value = JSON.parse(raw);
      } catch {
        value = fallback; // corrupt JSON or storage error: fall back safely
      }
      memory.set(key, value);
      return value;
    },

    set(key, value) {
      memory.set(key, value);
      try {
        if (storage) storage.setItem(prefix + key, JSON.stringify(value));
      } catch {
        // Quota or permission error: keep the in-memory value, never crash the game.
      }
    },
  };
}
