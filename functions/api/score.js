import { json, preflight, cleanName, isPlayerId, isInt, dailyBoardOk, rateLimit, LIMITS } from '../_lib.js';

/**
 * POST /api/score
 * { playerId, name, distance, coins, district, elapsed, daily: 'YYYY-MM-DD' | null }
 * The server computes the score itself (metres + 10 x coins) and keeps each player's best
 * per board. Returns { score, best, rank, total } for the board submitted to.
 */
export const onRequestOptions = preflight;

export async function onRequestPost({ request, env }) {
  const now = Date.now();
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Bad JSON.' }, 400);
  }
  const { playerId, distance, coins, district, elapsed, daily } = body || {};
  const name = cleanName(body && body.name);
  if (!isPlayerId(playerId)) return json({ error: 'Bad player id.' }, 400);
  if (!name) return json({ error: 'Please pick another name (letters, numbers, up to 14).' }, 400);
  if (!isInt(distance, 0, 500000) || !isInt(coins, 0, 100000) || !isInt(district, 0, 4)) return json({ error: 'Bad numbers.' }, 400);
  if (typeof elapsed !== 'number' || !(elapsed > 0) || elapsed > LIMITS.maxElapsed) return json({ error: 'Bad time.' }, 400);
  // Plausibility: you can't drive further than top speed allows, or earn coins too fast.
  if (distance > elapsed * LIMITS.maxSpeed + 30) return json({ error: 'That run looks too fast.' }, 422);
  if (coins > (elapsed / 60) * LIMITS.maxCoinsPerMinute + 50) return json({ error: 'Too many coins for that run.' }, 422);
  if (daily != null && !dailyBoardOk(daily, now)) return json({ error: 'That daily challenge is over.' }, 422);

  const limited = await rateLimit(env.DB, request, now);
  if (limited) return limited;

  const score = distance + coins * 10;
  const boards = ['all'];
  if (daily) boards.push(`daily-${daily}`);
  for (const board of boards) {
    await env.DB.prepare(
      'INSERT INTO scores (board, player_id, name, score, distance, district, updated_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7) ' +
      'ON CONFLICT(board, player_id) DO UPDATE SET name = ?3, ' +
      'distance = CASE WHEN ?4 > score THEN ?5 ELSE distance END, district = CASE WHEN ?4 > score THEN ?6 ELSE district END, ' +
      'updated_at = CASE WHEN ?4 > score THEN ?7 ELSE updated_at END, score = MAX(score, ?4)',
    ).bind(board, playerId, name, score, distance, district, now).run();
  }
  const board = boards[boards.length - 1];
  const mine = await env.DB.prepare('SELECT score FROM scores WHERE board = ? AND player_id = ?').bind(board, playerId).first();
  const rank = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board = ? AND score > ?').bind(board, mine.score).first();
  const total = await env.DB.prepare('SELECT COUNT(*) AS n FROM scores WHERE board = ?').bind(board).first();
  return json({ board, score, best: mine.score, rank: rank.n + 1, total: total.n });
}
