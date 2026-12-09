import { json, preflight, isPlayerId, dailyBoardOk, utcDate } from '../_lib.js';

/**
 * GET /api/leaderboard?board=all | daily&date=YYYY-MM-DD&playerId=...
 * Returns { board, top: [{ rank, name, score, distance, district, me }], me: { rank, score } | null, total }.
 */
export const onRequestOptions = preflight;

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const now = Date.now();
  let board = 'all';
  if (url.searchParams.get('board') === 'daily') {
    const date = url.searchParams.get('date') || utcDate(now);
    if (!dailyBoardOk(date, now)) return json({ error: 'Unknown day.' }, 400);
    board = `daily-${date}`;
  }
  const playerId = url.searchParams.get('playerId');
  const rows = await env.DB.prepare(
    'SELECT player_id, name, score, distance, district FROM scores WHERE board = ? ORDER BY score DESC, updated_at ASC LIMIT 20',
  ).bind(board).all();
  // Standard competition ranking: equal scores share a rank (1, 2, 2, 4...), the same rule
  // as "your rank" below (1 + the number of strictly better scores).
  let rank = 0;
  const top = rows.results.map((r, i) => {
    if (i === 0 || r.score !== rows.results[i - 1].score) rank = i + 1;
    return { rank, name: r.name, score: r.score, distance: r.distance, district: r.district, me: r.player_id === playerId };
  });
  let me = null;
  if (isPlayerId(playerId)) {
    const row = await env.DB.prepare('SELECT score FROM scores WHERE board = ? AND player_id = ?').bind(board, playerId).first();
    if (row) {
      const above = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board = ? AND score > ?').bind(board, row.score).first();
      me = { rank: above.n + 1, score: row.score };
    }
  }
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board = ?').bind(board).first();
  return json({ board, top, me, total: total.n });
}
