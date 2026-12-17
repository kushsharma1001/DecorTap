# Hosting and operations

## Windows 11

Open [WINDOWS-SETUP.html](WINDOWS-SETUP.html) in the extracted folder. The Windows installer for Node.js 24 LTS or newer should include npm. Double-click `Publish-Decor-Tap.cmd` for public hosting. To keep the terminal open for diagnostics, type `cmd` in the File Explorer address bar in the extracted folder, press Enter and run `Publish-Decor-Tap.cmd`.

The Windows publishing settings are in `%USERPROFILE%\.decor-tap-web-publish\deployment.json`. To update an existing installation from another computer, securely transfer just that file from the original computer before your first run. Keep an existing configuration safe if present. Use the original Cloudflare account. Without that configuration the launcher creates a separate website and database.

## Publication

Run the Publish launcher from a trusted computer using a personal Cloudflare Workers Free account. Cloudflare may require account verification and initial workers.dev address setup. The launcher uses the official Wrangler CLI through your browser sign-in. It needs no access to another workspace. It does not add payment details, upgrade a plan, buy a domain or transfer prior users.

Publishing creates a uniquely named Worker with static assets from `dist`, a server entry at `server/api.mjs`, the D1 binding `DB`, and a scheduled check for expired sessions and notification retries. The publisher uses a hint for Asia Pacific when creating the database. This does not guarantee a storage location. The Worker is reachable at a workers.dev address only once deployment succeeds. Choose an appropriate domain and review service limits before relying on it for business-critical traffic.

The launcher reads the ordered schema files in `drizzle`. It creates the tables, indexes and role-change triggers without installing an administrator. The health check verifies the release, schema, registration page and denial of anonymous requests to two private endpoints. It succeeds with zero accounts. After verification, the launcher writes the public URLs to `Website-links.txt` and displays the D1 database name. See **[ADMIN.md](ADMIN.md)** for the separate, manual role change.

## Deployment settings

The launcher keeps the Worker name, Cloudflare account identifier, D1 identifier, public URL and a randomly generated site secret in `~/.decor-tap-web-publish/deployment.json` on the publishing computer. This secret is used to verify all accounts. Keep that file private and back it up securely. Changing the site secret breaks existing sign-ins. It is generated separately for each deployment. The launcher passes the secret to the Worker and removes the temporary deployment files. No Decor Tap sign-in details are required. When reading an older configuration the launcher retains only these site settings.

The Worker serves only `dist` as static content. Local test accounts live in a separate SQLite database. Customer registration details and password verifiers on the hosted website are stored in D1. Personal passwords are never written into deployment settings or packaged with the app.

## Resuming after interruption

- Run the same Publish launcher under the same OS account and Cloudflare account. It uses the saved identifiers and rechecks the database. A later successful run updates the same Worker and keeps submissions.
- If address setup is incomplete, visit Workers & Pages in the Cloudflare dashboard, register a workers.dev subdomain and run Publish again.
- If you see an account mismatch, sign into the original Cloudflare account. Avoid removing deployment.json. A different computer needs a secure copy of the existing deployment settings to update this installation.
- If publication is unconfirmed, inspect the Workers & Pages dashboard before sharing a link. A Worker may have been created even if connectivity prevented verification.
- New customers register with full name, email, phone number, username and password. Email and username both identify the same account. Migration 0005 adds a separate contact table linked to the existing account ID. Migration 0008 prevents an email used as a username from doubling as the login of a different registered account. It runs with the Publish launcher and leaves existing accounts unchanged. Existing username-only customers can add a missing email and phone under My account → Account settings. The saved full name, email and username are fixed. Changing the phone number or password requires the current password. A password change rotates the current session and ends all other sessions for that customer. The existing recovery code remains valid. Registration checks email and phone formats without verifying ownership. No transactional email, SMS or WhatsApp API is used. The recovery code shown once to each self-registered customer is replaced on reset.

## Updating older installations

Reapplying the schema preserves existing roles and adds ordinary customer roles for older self-registered accounts that lack a role. Earlier planner-only accounts, key-based planner access and their sessions are no longer used. On an older site, sign up as a customer and assign the role in D1. The update leaves old database tables intact to avoid deleting existing data. It does not import local accounts or settings into the public database.

## Hosting limits and privacy

Use the [Workers pricing page](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 pricing page](https://developers.cloudflare.com/d1/platform/pricing/) to check current free allowances. Requests can fail when free limits are reached. The launcher cannot verify the billing plan. It does not enable paid overages. Uploaded reference images use database space. Large images, many open planner tabs and heavy public usage can consume the allowances.

The static catalogue and base images are web assets. Customer history, submitted references and the planner dashboard require authenticated sessions. The public registration flow uses Web Crypto in the browser for salted PBKDF2-HMAC-SHA256 with 600,000 iterations over the password. The Worker applies a separate secret HMAC before storing a verifier. Treat the derived credential as sensitive. Always serve over HTTPS. The server checks the current role on each admin request. Admins and customers use the same password sign-in. Sign-in and registration requests are rate limited. Review public abuse prevention, backups, privacy notice, retention, browser notifications and larger photo uploads before collecting live customer details.

## Source maintenance

Run `node tools/catalogue.mjs` after editing the bundled product list and `python3 pack.py` after editing the static catalogue, styles or entry HTML. The planner's day-to-day product changes go to D1. Do not publish the full source directory as a static website. Use only the Publish launcher to include the API and database configuration.
