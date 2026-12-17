-- A registered user's handle is stored as '@' plus their normalized username.
-- A contact and an email-shaped username may match only for the same account.
-- Both identifiers are immutable. Enforce this on either insertion order,
-- including when a legacy user adds a missing contact after registration.
CREATE TRIGGER IF NOT EXISTS check_username_against_contacts
BEFORE INSERT ON customer_accounts
WHEN substr(NEW.email,1,1)='@' AND instr(substr(NEW.email,2),'@')>0
 AND EXISTS (SELECT 1 FROM customer_contacts
             WHERE email=substr(NEW.email,2) AND account_id<>NEW.id)
BEGIN
 SELECT RAISE(ABORT,'Username already used as a contact');
END;
CREATE TRIGGER IF NOT EXISTS check_contact_against_usernames
BEFORE INSERT ON customer_contacts
WHEN EXISTS (SELECT 1 FROM customer_accounts
             WHERE email='@'||lower(NEW.email) AND id<>NEW.account_id)
BEGIN
 SELECT RAISE(ABORT,'Contact already used as a username');
END;
