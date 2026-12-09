-- Leaderboard: one row per player per board (their best). Boards: 'all' and 'daily-YYYY-MM-DD'.
CREATE TABLE scores (
  board TEXT NOT NULL,
  player_id TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  distance INTEGER NOT NULL,
  district INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (board, player_id)
);
CREATE INDEX idx_scores_board_score ON scores (board, score DESC);

-- Simple per-IP rate limit (hashed IP, never the raw address).
CREATE TABLE rate (
  ip_hash TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL,
  last INTEGER NOT NULL
);
