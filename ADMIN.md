# Grant admin access in Decor Tap

Only someone with write access to the site's database can grant or remove admin access. Every public registration starts as a customer. There is no default admin, setup password or privileged email address.

## Promote your own account

1. After publishing, open the live **/register** link. Create a normal customer account with a new password, save the recovery code privately and continue to the catalogue.
2. On the live website, open **My account → Account settings → Copy ID**. The account ID is the 43-character value on your own signed-in profile. A recovery code or password cannot be used here.
3. In the [Cloudflare dashboard](https://dash.cloudflare.com/), open **D1 SQL database**, select the database named by the Publish launcher and open **Console**. Check the D1 name in `Website-links.txt`. After moving to `weddings.decortap.workers.dev`, the database is still `decor-tap-b4eee47759`. Existing admins keep their roles and can skip this setup.
4. Replace `YOUR_ACCOUNT_ID` between the single quotes with the ID you copied. Use the ID from the account you control. Do not choose an account solely by the email on a registration form, as emails are unverified. Execute the following query to check the row.

```sql
SELECT r.account_id, c.email, substr(a.email, 2) AS username, r.role
FROM account_roles AS r
JOIN customer_accounts AS a ON a.id = r.account_id
JOIN customer_contacts AS c ON c.account_id = r.account_id
WHERE r.account_id = 'YOUR_ACCOUNT_ID';
```

5. Check that exactly one row shows your details and the role `customer`. If they match, replace the same placeholder below and execute the update.

```sql
UPDATE account_roles
SET role = 'admin'
WHERE account_id = 'YOUR_ACCOUNT_ID' AND role = 'customer'
RETURNING role;
```

6. Confirm the result shows `admin`. If there is no result, repeat the check in step 4. Keep the `WHERE` clause in place.
7. The change signs out your active sessions. Open **/planner** and sign back in with your existing email or username and password. The main sign-in page also opens the dashboard for admins.

The account ID, username, email, password, recovery code and submissions stay associated with the same account. Drafts and saved ideas remain available in the same browser. You can opt into browser alerts in the planner dashboard.

## Remove access

Verify the target ID as above, then run the following query with that ID. This ends existing sessions and removes the account's push subscriptions and queued alerts. The user can sign in again as a customer.

```sql
UPDATE account_roles
SET role = 'customer'
WHERE account_id = 'YOUR_ACCOUNT_ID' AND role = 'admin'
RETURNING role;
```

## Test on one computer

On Windows 11, open `Start-Decor-Tap.cmd` to run locally. The SQLite file is `%USERPROFILE%\.decor-tap-web\planner.sqlite3`.

On macOS or Linux, the Start launcher uses `~/.decor-tap-web/planner.sqlite3` in your home directory. Run the same SQL against that file with a SQLite client using the ID from the local website. Roles and IDs are separate for local testing and the live site.
