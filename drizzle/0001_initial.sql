CREATE TABLE IF NOT EXISTS limits (
 who TEXT PRIMARY KEY, until_time INTEGER NOT NULL, attempts INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS revisions (
 id INTEGER PRIMARY KEY CHECK(id=1), rev INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS records (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, bucket TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL,
 updated INTEGER NOT NULL, UNIQUE(bucket,id)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS pictures (
 id TEXT PRIMARY KEY, visibility TEXT NOT NULL, jpg TEXT NOT NULL, owner TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS pictures_owner ON pictures(owner);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS alerts (
 seq INTEGER PRIMARY KEY AUTOINCREMENT, ticket TEXT UNIQUE NOT NULL, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS push_keys (
 id INTEGER PRIMARY KEY CHECK(id=1), pub TEXT NOT NULL, priv TEXT NOT NULL
);
