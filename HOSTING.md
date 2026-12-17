# Hosting and operations

## Windows 11

Open [WINDOWS-SETUP.html](WINDOWS-SETUP.html) in the extracted folder. The Windows installer for Node.js 24 LTS or newer should include npm. Double-click `Publish-Decor-Tap.cmd` for public hosting. To keep the terminal open for diagnostics, type `cmd` in the File Explorer address bar in the extracted folder, press Enter and run `Publish-Decor-Tap.cmd`.

The profile is stored in `%USERPROFILE%\.decor-tap-web-publish\deployment.json`. Keep it private. On a different PC, transfer the original file securely or choose option 2. The same numbered options appear on Mac and Linux. Press Enter at the menu to exit.

## 1. Update Existing Website

Extract the ZIP into a new folder. Run the launcher and check the saved URL before choosing **1**. Existing settings from the previous release are supported. Success shows **App update complete**. Sign in on the existing site to check access. There is no need to repeat admin setup.

1. The publisher checks the Cloudflare account, Worker name, saved URL and database ID. It uses `wrangler d1 list --json` to compare the remote name and ID with the saved binding. Failure to confirm the original database stops the update.
2. Only the Worker and static assets are deployed, with the existing D1 ID specified and automatic resource provisioning disabled. The update keeps the active Worker secret and leaves `deployment.json` unchanged.
3. Read-only checks confirm the release, access controls and registration page. The publisher refreshes `Website-links.txt`. The website continues to handle normal activity, including user edits, scheduled maintenance and notifications.

An update skips database creation, setup SQL, migrations, seed data and role changes. Future releases that require database changes must provide a separate migration plan. Publish alone will never apply those changes to an existing site. Confirm schema compatibility before deploying a version that requires new tables, columns or triggers.

## 2. Recover Existing Website

Choose **2** if this PC lacks usable publishing settings. When prompted, authorise Wrangler through the browser, choose the original account and select your website from the enabled Decor Tap addresses. Recovery recognises the original generated address and verified Decor Tap sites with any supported prefix under `decortap.workers.dev`.

Open the displayed URL in a **new private browser window**. Check the domain first. Use your existing password and confirm the planner dashboard or customer account is yours. The launcher cannot inspect browser sessions. Type `SIGNED IN` in the terminal only after a successful sign-in. An empty answer cancels. Passwords, browser cookies and Cloudflare tokens should never be pasted into the terminal or shared in chat.

The launcher rechecks the website after confirmation. It creates a private, update-only profile containing the account ID, Worker name and ID, D1 ID, URL and mode. Recovery ends without publishing. A damaged local file is backed up in the same folder before replacement. A healthy saved profile is preserved. Use **1** separately to publish an update.

### Checks and limits

- The publisher uses Wrangler's active sign-in to list Workers through Cloudflare's account API. It sends the Cloudflare credential only to the fixed Cloudflare API host for these requests. It skips redirects and excludes the credential from the recovered profile.
- Recovery and updates check the active version, app identifiers, Worker secret binding, database ID and a public health check. The active version must be the latest single version serving all traffic. Check Cloudflare Deployments for newer drafts or traffic splits if the check fails. Review them before deciding whether to publish.
- A successful health check cannot prove a password still works. The browser check during recovery is your confirmation. The publisher performs read-only checks during recovery. Normal browser sign-in still creates a website session and may update sign-in counters.
- If the address, account, Worker, sign-in secret or D1 binding is missing or different, stop and investigate the original installation. Recovery is for lost publishing settings. It cannot recover a deleted database, recover a lost Worker secret, or replace an account password.
- The public release and its login secret remain on Cloudflare. Recovered settings require this or a compatible newer publisher. Older publishers expect a local secret. Never add a made-up value.

## 3. Create New Website

Run the Publish launcher from a trusted computer using a personal Cloudflare Workers Free account. Cloudflare may require account verification and initial workers.dev address setup. The launcher uses the official Wrangler CLI through your browser sign-in. It needs no access to another workspace. It does not add payment details, upgrade a plan, buy a domain or transfer prior users.

For a genuinely new installation, choose **3** and type `CREATE NEW SITE` when prompted. The launcher checks for an existing Decor Tap Worker or database in the selected account and stops if it finds one. Initial setup creates a uniquely named Worker with static assets from `dist`, a server entry at `server/api.mjs`, the D1 binding `DB`, and a scheduled check for expired sessions and notification retries. The publisher uses a hint for Asia Pacific when creating the database. This does not guarantee a storage location. The Worker is reachable at a workers.dev address only once deployment succeeds. Choose an appropriate domain and review service limits before relying on it for business-critical traffic.

Only initial setup reads the ordered schema files in `drizzle`. It creates the tables, indexes and role-change triggers without installing an administrator. The health check verifies the release, schema, registration page and denial of anonymous requests to two private endpoints. It succeeds with zero accounts. After verification, the launcher writes the public URLs to `Website-links.txt` and displays the D1 database name. See **[ADMIN.md](ADMIN.md)** for the separate, manual role change.

## 4. Change Website Address

Option 4 stays available for a configured live site under `decortap.workers.dev`. Each change replaces the previous link. You can reuse this publisher. Leave the account subdomain and Worker name unchanged in the dashboard.

1. Pick a quiet time. **The old address will stop working without a redirect.** Ask customers to submit plans they want to share and keep separate copies of private drafts and favourites. Those are stored in the browser under the old address.
2. Open `Publish-Decor-Tap.cmd` using the original Windows profile and Cloudflare account. Choose **4**. If the settings are missing, use **2** to reconnect to the working site first.
3. Type only the prefix. For example, `events` gives `events.decortap.workers.dev` and `jaipur-2027` gives `jaipur-2027.decortap.workers.dev`. Use 1–63 English letters, numbers or hyphens with a letter or number at each end. The publisher converts letters to lowercase. It asks again if the prefix is invalid, unchanged or taken by another Worker in your account.
4. Check the current URL, new URL and D1 details. Type `MOVE` and press Enter to confirm. An empty answer cancels before deployment. Wait for **Address change complete**.
5. Open the updated links in `Website-links.txt`. Test the existing planner and customer logins in private windows and check your data. In your usual browser, choose **Alerts → Enable on this device** to resume browser push. Share the new address and update old bookmarks.
6. Use **1** for ordinary releases, **2** for recovery and **4** for another rename. You can return to an earlier name if it is still available. Keep the updated `deployment.json` private. There is no need to register again or grant admin again.

Before requesting a [Worker name change](https://developers.cloudflare.com/api/workers/methods/edit/), the publisher checks the current version, login secret binding, Worker ID and original D1 name and ID. It prepares the existing Worker to recognise both exact URLs during the move. Cloudflare changes the [workers.dev address](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/) with the name. After verification, the publisher saves the new URL and links. The next normal update accepts only the new address. No database setup, migrations, role changes or credential replacements run during the move.

If interrupted, keep the settings and reopen option 4. Enter the same requested prefix. If the rename already succeeded, confirm the matching live address to reconnect without renaming again. If the new address is already saved, use the links and test sign-in. On a new PC, use option 2. Never use option 3 for a rename.

## Deployment settings

For an original installation, the launcher keeps the Worker name, Cloudflare account identifier, D1 identifier, public URL and a randomly generated site secret in `~/.decor-tap-web-publish/deployment.json` on the publishing computer. This secret is used to verify all accounts. Keep that file private and back it up securely. Changing the site secret breaks existing sign-ins. The launcher generates this secret once for a new site and passes it to the Worker for the initial deployment. It removes temporary deployment files after use. Updates leave the existing Worker secret in place. Recovered profiles omit the secret. The terminal never needs Decor Tap credentials.

The Worker serves only `dist` as static content. Local test accounts live in a separate SQLite database. Customer registration details and password verifiers on the hosted website are stored in D1. Personal passwords are never written into deployment settings or packaged with the app.

## Resuming after interruption

- Run the same Publish launcher under the same OS account and Cloudflare account. Keep the original settings. The publisher refuses to replace a missing or mismatched database.
- A new installation records first-time progress in the private configuration file. Choose option 3 to resume unfinished setup. If the Worker went live before the launcher finished saving settings, choose option 2 to verify it and finish connecting this PC. After an interrupted schema import it inspects database objects before proceeding. A completed schema is skipped. A partial or unfamiliar one stops the process for review. Once setup finishes, retries of the first Worker deployment skip SQL.
- If address setup is incomplete, visit Workers & Pages in the Cloudflare dashboard, register a workers.dev subdomain and run Publish again.
- If you see an account mismatch, sign into the original Cloudflare account. Avoid removing deployment.json. A different computer can use a secure copy of the original settings or recover them using option 2.
- If publication is unconfirmed, inspect the Workers & Pages dashboard before sharing a link. A Worker may have been created even if connectivity prevented verification.
- New customers register with full name, email, phone number, username and password. Email and username both identify the same account. Migration 0005 adds a separate contact table linked to the existing account ID. Migration 0008 prevents an email used as a username from doubling as the login of a different registered account. New sites get these triggers during initial setup. A site published with the email and hashtag username release already has them. Existing username-only customers can add a missing email and phone under My account → Account settings. The saved full name, email and username are fixed. Changing the phone number or password requires the current password. A password change rotates the current session and ends all other sessions for that customer. The existing recovery code remains valid. Registration checks email and phone formats without verifying ownership. No transactional email, SMS or WhatsApp API is used. The recovery code shown once to each self-registered customer is replaced on reset.

## Updating older installations

Only use app-only updates on a compatible database. Sites that predate email and hashtag usernames should first check for the two triggers listed in `drizzle/0008_login_aliases.sql`. If database changes are required, back up D1 and review the specific migration separately. Avoid running the whole setup script against live data. Never remove the saved configuration to resolve a mismatch.

## Hosting limits and privacy

Use the [Workers pricing page](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 pricing page](https://developers.cloudflare.com/d1/platform/pricing/) to check current free allowances. Requests can fail when free limits are reached. The launcher cannot verify the billing plan. It does not enable paid overages. Uploaded reference images use database space. Large images, many open planner tabs and heavy public usage can consume the allowances.

The static catalogue and base images are web assets. Customer history, submitted references and the planner dashboard require authenticated sessions. The public registration flow uses Web Crypto in the browser for salted PBKDF2-HMAC-SHA256 with 600,000 iterations over the password. The Worker applies a separate secret HMAC before storing a verifier. Treat the derived credential as sensitive. Always serve over HTTPS. The server checks the current role on each admin request. Admins and customers use the same password sign-in. Sign-in and registration requests are rate limited. Review public abuse prevention, backups, privacy notice, retention, browser notifications and larger photo uploads before collecting live customer details.

## Source maintenance

Run `node tools/catalogue.mjs` after editing the bundled product list and `python3 pack.py` after editing the static catalogue, styles or entry HTML. The planner's day-to-day product changes go to D1. Do not publish the full source directory as a static website. Use only the Publish launcher to include the API and database configuration.
