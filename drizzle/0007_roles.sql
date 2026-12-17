-- Only registered accounts have an editable role. Private invitations never do.
CREATE TABLE IF NOT EXISTS account_roles (
 account_id TEXT PRIMARY KEY NOT NULL REFERENCES self_profiles(account_id) ON DELETE CASCADE,
 role TEXT NOT NULL DEFAULT 'customer' CHECK(role IN ('customer','admin')),
 seen INTEGER NOT NULL DEFAULT 0
);
-- Cover upgrades from earlier releases without overwriting any permission.
INSERT OR IGNORE INTO account_roles(account_id) SELECT account_id FROM self_profiles;
CREATE TABLE IF NOT EXISTS admin_devices (
 id TEXT PRIMARY KEY, account_id TEXT NOT NULL REFERENCES account_roles(account_id) ON DELETE CASCADE,
 endpoint TEXT NOT NULL, active_until INTEGER NOT NULL, origin TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS admin_devices_account ON admin_devices(account_id);
CREATE TABLE IF NOT EXISTS admin_outbox (
 ticket TEXT NOT NULL, recipient TEXT NOT NULL REFERENCES admin_devices(id) ON DELETE CASCADE,
 next_try INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(ticket,recipient)
);
CREATE INDEX IF NOT EXISTS admin_outbox_due ON admin_outbox(next_try);
-- Never carry an old customer login into a privileged session or vice versa.
CREATE TRIGGER IF NOT EXISTS end_sessions_on_role_change
AFTER UPDATE OF role ON account_roles
WHEN OLD.role <> NEW.role
BEGIN
 DELETE FROM customer_sessions WHERE customer=OLD.account_id;
 DELETE FROM admin_devices WHERE account_id=OLD.account_id;
END;
CREATE TRIGGER IF NOT EXISTS end_sessions_on_role_removal
AFTER DELETE ON account_roles
BEGIN
 DELETE FROM customer_sessions WHERE customer=OLD.account_id;
END;
CREATE TRIGGER IF NOT EXISTS end_sessions_on_role_insert
AFTER INSERT ON account_roles
BEGIN
 DELETE FROM customer_sessions WHERE customer=NEW.account_id;
END;
