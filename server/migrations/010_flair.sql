-- Custom titles and name styles that the owner gives to players.
CREATE TABLE user_flair (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tag TEXT NOT NULL DEFAULT '',
  tag_color TEXT NOT NULL DEFAULT '#81b64c',
  name_color TEXT NOT NULL DEFAULT '',
  name_fx TEXT NOT NULL DEFAULT 'none',
  tag_fx TEXT NOT NULL DEFAULT 'none',
  updated_at INTEGER NOT NULL
);
