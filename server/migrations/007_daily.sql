-- Daily games: slow games with 1 to 14 days per move, kept on the server so players can come back whenever they like.
CREATE TABLE daily_games (
  id INTEGER PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','active','finished')),
  days INTEGER NOT NULL,
  challenger_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  color TEXT NOT NULL DEFAULT 'r',
  white_id INTEGER, black_id INTEGER, white_name TEXT, black_name TEXT,
  moves TEXT NOT NULL DEFAULT '',
  turn_ts INTEGER,
  draw_offer INTEGER,
  result TEXT, reason TEXT,
  created_at INTEGER NOT NULL, finished_at INTEGER
);
CREATE INDEX idx_daily_status ON daily_games(status, turn_ts);
CREATE INDEX idx_daily_white ON daily_games(white_id, status);
CREATE INDEX idx_daily_black ON daily_games(black_id, status);
