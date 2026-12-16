-- Files, images and GIFs in messages. Stored in the database so they are backed up with everything else.
CREATE TABLE attachments (
  id TEXT PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user INTEGER REFERENCES users(id) ON DELETE CASCADE,
  to_group INTEGER REFERENCES chat_groups(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  mime TEXT NOT NULL,
  size INTEGER NOT NULL,
  data BLOB NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  ts INTEGER NOT NULL
);
CREATE INDEX idx_att_owner ON attachments(owner_id);
ALTER TABLE messages ADD COLUMN att_id TEXT;
ALTER TABLE chat_group_messages ADD COLUMN att_id TEXT;
