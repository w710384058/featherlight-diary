CREATE TABLE IF NOT EXISTS worries (
 id TEXT PRIMARY KEY,
 body TEXT NOT NULL,
 date TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved')),
 reply TEXT NOT NULL DEFAULT '',
 reply_date TEXT NOT NULL DEFAULT ''
);
