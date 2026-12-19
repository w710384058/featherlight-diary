CREATE TABLE IF NOT EXISTS posts (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, category TEXT NOT NULL, excerpt TEXT NOT NULL,
 body TEXT NOT NULL, cover TEXT NOT NULL, tags TEXT NOT NULL, date TEXT NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('draft','published')), likes INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS posts_status_date ON posts(status,date DESC);
CREATE TABLE IF NOT EXISTS notes (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, body TEXT NOT NULL, date TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved'))
);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS sessions_expires ON sessions(expires);
CREATE TABLE IF NOT EXISTS limits (key TEXT PRIMARY KEY, count INTEGER NOT NULL, expiry INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS limits_expiry ON limits(expiry);
CREATE TABLE IF NOT EXISTS likes (post_id TEXT NOT NULL, visitor_hash TEXT NOT NULL, PRIMARY KEY(post_id,visitor_hash));
