CREATE TABLE IF NOT EXISTS customer_accounts (
 id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, key_digest TEXT, created INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS customer_sessions (
 digest TEXT PRIMARY KEY, customer TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS customer_session_expiry ON customer_sessions(expires);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS sessions_by_customer ON customer_sessions(customer);
