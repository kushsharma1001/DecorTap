CREATE TABLE IF NOT EXISTS self_profiles (
 account_id TEXT PRIMARY KEY REFERENCES customer_accounts(id) ON DELETE CASCADE,
 display_name TEXT NOT NULL,
 recovery_digest TEXT NOT NULL
);
