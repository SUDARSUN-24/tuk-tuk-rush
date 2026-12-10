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
export function createSave(namespace, backend = null) {
  const prefix = `${namespace}:`;
  const memory = new Map();

  let local = null;
  try {
    const probe = `${prefix}__probe`;
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    local = window.localStorage;
  } catch {
    local = null;
  }
  // A portal's save module (same getItem/setItem API, e.g. the CrazyGames Data module)
  // replaces localStorage. The first time, existing local progress is copied over so a
  // returning player keeps their coins and unlocks.
  let storage = local;
  if (backend) {
    storage = backend;
    try {
      if (local && backend.getItem(`${prefix}__migrated`) === null) {
        for (let i = 0; i < local.length; i++) {
          const k = local.key(i);
          if (k && k.startsWith(prefix) && backend.getItem(k) === null) backend.setItem(k, local.getItem(k));
        }
        backend.setItem(`${prefix}__migrated`, '1');
      }
    } catch {
      // Migration is best effort; the game works either way.
    }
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
