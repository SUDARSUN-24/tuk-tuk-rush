/**
 * Leaderboard client for a small JSON API (POST /api/score, GET /api/leaderboard).
 * Game-agnostic: the game decides what to send. Every call has a timeout and never
 * throws: on failure you get { ok: false, error }, so a flaky network can't break a run.
 *
 * Each device gets a random player id (saved), so "your" row can be found again without
 * accounts or e-mail. The name is only what the player types.
 */
export function createLeaderboard(save, { base = '', timeoutMs = 7000 } = {}) {
  let id = save.get('playerId', '');
  if (typeof id !== 'string' || !/^[a-z0-9]{16,40}$/.test(id)) {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    id = [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 24);
    save.set('playerId', id);
  }

  async function call(path, options = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(`${base}${path}`, { ...options, signal: ctrl.signal });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, status: res.status, error: data.error || `Error ${res.status}` };
      return { ok: true, ...data };
    } catch {
      return { ok: false, error: 'Offline: could not reach the leaderboard.' };
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    get playerId() { return id; },
    get name() { const n = save.get('playerName', ''); return typeof n === 'string' ? n : ''; },
    setName(n) { save.set('playerName', String(n).trim().slice(0, 14)); },

    submit(run) {
      return call('/api/score', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ playerId: id, name: this.name, ...run }),
      });
    },

    top(board = 'all', date = '') {
      const q = new URLSearchParams({ board, playerId: id });
      if (date) q.set('date', date);
      return call(`/api/leaderboard?${q}`);
    },
  };
}

/** Today's date in UTC, 'YYYY-MM-DD': the daily challenge changes at midnight UTC. */
export const todayUTC = () => new Date().toISOString().slice(0, 10);
