CREATE TABLE IF NOT EXISTS team_games (
  id TEXT PRIMARY KEY,
  w1_id INTEGER, w1_name TEXT, w2_id INTEGER, w2_name TEXT,
  b1_id INTEGER, b1_name TEXT, b2_id INTEGER, b2_name TEXT,
  tc_initial INTEGER NOT NULL, tc_inc INTEGER NOT NULL,
  moves TEXT NOT NULL DEFAULT '[]', result TEXT, reason TEXT, created_at INTEGER NOT NULL
);
