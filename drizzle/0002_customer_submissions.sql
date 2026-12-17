CREATE TABLE IF NOT EXISTS customer_submissions (
 seq INTEGER PRIMARY KEY AUTOINCREMENT,
 ticket TEXT UNIQUE NOT NULL,
 customer TEXT NOT NULL,
 fingerprint TEXT NOT NULL,
 snapshot TEXT NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS submissions_by_customer ON customer_submissions(customer,seq);
