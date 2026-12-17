# Decor Tap
URL: https://weddings.decortap.workers.dev

On Windows 11, open **[WINDOWS-SETUP.html](WINDOWS-SETUP.html)** from the extracted folder. This offline guide includes the nine publishing steps, Cloudflare links, account ID checks and admin SQL.

Use **START-HERE.txt** to publish from your computer. A fresh deployment opens registration with zero accounts and zero admins. No credentials or personal profiles are bundled.

## Publisher options

Extract the release into a fresh folder and double-click `Publish-Decor-Tap.cmd`. Choose the number you need.

1. **Update Existing Website** publishes app changes to the saved URL. It checks the existing Worker and D1 binding and skips setup SQL and migrations. Keep your existing admin account.
2. **Recover Existing Website** reconnects a new PC or replaces missing or damaged settings. Select the original Cloudflare account and website. Confirm a fresh Decor Tap login in a private browser window, then type `SIGNED IN` in the publisher. Recovery saves local settings and exits. Choose option 1 separately when ready to publish.
3. **Create New Website** starts or resumes the first installation. A new installation requires `CREATE NEW SITE` and sets up a public website with its own empty database.
4. **Change Website Address** lets you choose the part before `.decortap.workers.dev` as often as you need. Enter a prefix such as `events` and verify the full address before typing `MOVE`. The original D1 database stays attached. Read [the address change guide](HOSTING.md#4-change-website-address) before replacing a link already shared with customers.

Your password belongs only on your own site. Recovery requires a working Worker, the original database and the original Cloudflare sign-in secret. It cannot restore deleted data. See [HOSTING.md](HOSTING.md) for checks and troubleshooting.

## Admin access

1. Register through the customer form on your published website. Choose a fresh password and save the recovery code privately.
2. In **My account → Account settings**, select **Copy ID**.
3. Follow **[ADMIN.md](ADMIN.md)** to update only your own row in Cloudflare D1. The database controls admin access. The website has no role editor.
4. Sign in again using the same email or username and password. You will enter the planner dashboard. Click your name there to manage your account.

Promotion keeps your original account, account settings, plans and history. Your registration recovery code continues to work. The optional private invitation system only creates customer access.

## Customer journey

1. Open the customer link and choose **Create account**. Enter your full name, email, phone number, username and password. All five fields are required. Choose **Use my email**, enter an email address, or pick a unique name or hashtag like `#abhiwedsdiya`. Names can have 1 to 64 characters plus an optional leading `#`. Start with a letter or number. Letters in Indian scripts, digits, dots, underscores and hyphens are supported. Email addresses can have up to 160 characters. Your planner sees your username on enquiries. Use a password with at least 12 characters. Save the recovery code privately. The planner does not need to issue an invitation.
2. Choose Wedding, Birthday or Anniversary. Add products, quantities, colours and reference photos. Assign each item to its event, such as Haldi or Sangeet.
3. In **My plan**, add dates and venues. Choose **Review & share** and **Share with planner**. Check just the events you want to send. Leave the rest in your draft.
4. Review the prefilled name and phone number. You can change the contact for an enquiry before choosing **Submit enquiry**. Only the selected events, their reference images and the details on this form are submitted.
5. Open **My account** to see your receipts and the planner's latest status. Submitted items retain their original prices. Drafts and favourites stay in that browser, separately for each account. Use **Clear drafts** on a shared device.

## Account settings

Open **My account → Account settings**. Your saved full name, email and username are read-only. Enter your current password to save either change.

- Choose **Edit** beside **Phone number**. The new number is used for future enquiries that use your profile. Past submissions keep their original details. You can still give the planner a different contact for an individual event without changing your profile.
- Choose **Change password**. Enter and confirm a new password of 12 to 128 characters. You stay signed in on this device. Other sessions end, and your recovery code still works.

Sign in with your email or username and the same password. Email addresses and usernames are case insensitive. The phone number is for contact only. You can reset your password with either sign-in identifier and your recovery code. Resetting signs out other sessions and replaces the code. Save the new code. If both password and recovery code are lost, there is no automatic email reset. Email and phone number formats are checked during registration. The app does not send verification codes.

If you registered in a previous release with just a username, sign in as before. In **My account → Account settings**, choose **Add email and phone number**. You can add your email once. Your saved name and username remain fixed. Your existing password, plans and submissions stay linked to the same account.

## Planner journey

- Use the private admin sign-in described above to open the planner dashboard.
- In **Enquiries**, filter requests by event. Open a submission to see each event's quantities, references and subtotal. Change its status, keep private notes or prepare a quotation. Customers see status updates. Private notes and unsent quotations remain in the planner workspace.
- **Invite customer** is an optional alternative for customers who prefer a private sign-in key. It manages email invitations only. No email is sent automatically.
- The dashboard polls while open. Optional browser push requires permission and browser support. A quotation is shared manually after review.
- Review your business information, sample rates, illustrations and customer data practices before distributing the public link. Deleting an enquiry removes its receipt and attached private references. Related saved quotations remain separate.

## Testing on a single computer

Use Node.js 24 or newer. Open `Start-Decor-Tap.command` on Mac, `Start-Decor-Tap.cmd` on Windows, or run `node start.mjs`. Register locally and follow **ADMIN.md** with the local test database to try admin access. A local server runs only on this computer. Use [planner sign-in](http://127.0.0.1:8765/planner) in one window and [registration](http://127.0.0.1:8765/register) in a separate private window. Local data is stored under `~/.decor-tap-web` and never uploaded during publishing.

## Automated checks

```sh
node test.cjs
node test-server.mjs
node test-connected.mjs
node test-registration.mjs
node test-publisher.mjs
```

These tests exercise the handlers and interface logic in process with SQLite and simulated browser objects. They do not publish, send notifications externally or exercise an actual Cloudflare account.
