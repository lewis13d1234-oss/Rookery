CREATE TABLE IF NOT EXISTS user_badges (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  badge TEXT NOT NULL,
  granted_by INTEGER,
  ts INTEGER NOT NULL,
  PRIMARY KEY (user_id, badge)
);
