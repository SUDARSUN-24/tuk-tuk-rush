/**
 * Shared helpers for the leaderboard API (Cloudflare Pages Functions + D1).
 * Files starting with "_" are not routes.
 *
 * A browser game can always be cheated by someone determined; these checks keep the
 * board honest enough for fun: the score must match its parts, the distance must fit
 * the time driven, names are filtered, and each IP is rate limited.
 */
export const LIMITS = {
  maxSpeed: 52, // m/s: top speed with nitro is 34 x 1.5 = 51
  maxElapsed: 3600, // a run longer than an hour is not believable
  maxCoinsPerMinute: 400,
  minGapMs: 4000, // one submission per IP every 4 s
  perHour: 120,
  nameMax: 14,
};

// A short blocklist; names are also limited to letters, numbers, spaces and - _ .
const BLOCKED = ['fuck', 'shit', 'cunt', 'nigg', 'fag', 'bitch', 'rape', 'nazi', 'hitler', 'porn', 'dick', 'pussy', 'whore', 'slut', 'kuay', 'ควย', 'เย็ด'];

export function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'content-type',
    },
  });
}

export const preflight = () => json(null, 204);

export function cleanName(raw) {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < 1 || name.length > LIMITS.nameMax) return null;
  if (!/^[\p{L}\p{M}\p{N} ._-]+$/u.test(name)) return null;
  const flat = name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  if (BLOCKED.some((w) => flat.includes(w))) return null;
  return name;
}

export const isPlayerId = (v) => typeof v === 'string' && /^[a-z0-9]{16,40}$/.test(v);
export const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;

/** UTC date string 'YYYY-MM-DD' for a time in ms. */
export const utcDate = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Daily boards accept today and yesterday (UTC), so players in any timezone can finish. */
export function dailyBoardOk(date, now) {
  return typeof date === 'string' && (date === utcDate(now) || date === utcDate(now - 86400000));
}

async function sha256(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Returns null if allowed, or an error response if this IP is going too fast. */
export async function rateLimit(db, request, now) {
  const ip = request.headers.get('cf-connecting-ip') || 'local';
  const ipHash = (await sha256(`tuktuk:${ip}`)).slice(0, 32);
  const row = await db.prepare('SELECT window_start, count, last FROM rate WHERE ip_hash = ?').bind(ipHash).first();
  if (row && now - row.last < LIMITS.minGapMs) return json({ error: 'Too fast, try again in a moment.' }, 429);
  const fresh = !row || now - row.window_start > 3600000;
  if (!fresh && row.count >= LIMITS.perHour) return json({ error: 'Too many scores this hour.' }, 429);
  await db.prepare(
    'INSERT INTO rate (ip_hash, window_start, count, last) VALUES (?1, ?2, 1, ?2) ' +
    'ON CONFLICT(ip_hash) DO UPDATE SET window_start = CASE WHEN ?3 THEN ?2 ELSE window_start END, ' +
    'count = CASE WHEN ?3 THEN 1 ELSE count + 1 END, last = ?2',
  ).bind(ipHash, now, fresh ? 1 : 0).run();
  return null;
}
