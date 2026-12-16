# University Gmail in הודעות (added 2026-11-10)

Back to [main](main.md) · related: [Moodle sync](moodle-sync.md), [deploy](deploy.md), [UI](ui.md).

TAU student mail (`@mail.tau.ac.il`) runs on Google Workspace. The app reads the inbox through the **Gmail API with the
read-only scope** (`gmail.readonly`) and shows recent messages in הודעות next to Moodle's alerts, each with a small source
mark: an orange **M** for Moodle, a red **envelope** for Gmail. There is a "Gmail" filter, the Today unread row and the
Mac news panel include mail, and the unread badge counts it.

## How it works (`lib/gmail.js`, routes in `lib/app.js`)
* **Connect:** Settings → המייל של האוניברסיטה → חיבור Gmail → `GET /api/gmail/connect` stores a one-time random `state`
  (10 min) and redirects to Google's consent page (`access_type=offline`, `prompt=consent`, `login_hint=@mail.tau.ac.il`).
* **Callback:** `GET /api/gmail/callback` is **public** on purpose: on iPhone the home-screen app and Safari don't share
  cookies, so the return from Google can arrive without the session cookie. The single-use `state` (compared in constant
  time, deleted after use) is what proves a signed-in user started the flow. It exchanges the code, checks the scope was
  granted, reads the address (`/profile`), stores `s.gmail = { email, refreshToken, … }` and syncs.
* **Sync:** every `syncNow()` (Moodle sync, cron, "סנכרון עכשיו") also runs `syncGmail()`, and Settings has "בדיקת דואר
  עכשיו" (`POST /api/gmail/sync`). It refreshes an access token and fetches `in:inbox newer_than:21d` (≤ 40 messages,
  `format=metadata`: From, Subject, Date + snippet). Errors never break the Moodle sync; they are shown in Settings
  (`invalid_grant`/401 → "צריך לחבר מחדש", 403 → maybe blocked by the university).
* **Items:** `{ id: 'gmail-<id>', source: 'gmail', subject, message: snippet, author, fromEmail, time, url, sourceRead }`.
  Unread = Gmail's `UNREAD` label and not opened in the app. Opening one marks it read **in the app only** (the mailbox is
  never modified; no write scope).
* **Disconnect:** `POST /api/gmail/disconnect` revokes the token at Google and deletes it.
* The refresh token lives in the store like the Moodle token and never reaches the browser (tested).
* The Mac app opens Google sign-in in the default browser (external hosts leave the WKWebView), which is fine: the
  callback works there too.

## One-time Google setup (the student does this; Claude may not enter keys)
1. https://console.cloud.google.com → create a project (e.g. "Maagal").
2. *APIs & Services → Library* → enable **Gmail API**.
3. *Google Auth Platform* (OAuth consent screen): app name "Moodle+", your email as support/developer contact.
   *Audience*: **Internal** if offered (project inside TAU's organisation: no expiry, no warning); otherwise **External**
   and add your `@mail.tau.ac.il` address as a test user. *Data access* → add scope `.../auth/gmail.readonly`.
4. External apps in **Testing** get refresh tokens that expire after **7 days** (you'd reconnect weekly). To avoid that,
   *Audience → Publish app* ("In production", unverified). Google then shows "this app isn't verified" at sign-in:
   *Advanced → Go to Moodle+*. Fine for a personal app.
5. *Clients → Create client → Web application*. Authorized redirect URIs:
   `https://moodle-organizer.vercel.app/api/gmail/callback` (and `http://localhost:4545/api/gmail/callback` for local use).
6. Put the values in Vercel (production): `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`
   (`vercel env add GOOGLE_CLIENT_ID production`, same for the secret, or the dashboard), then redeploy.
   Optional `GOOGLE_REDIRECT_URI` overrides the callback URL (default: this host + `/api/gmail/callback`).
7. In the app: Settings → חיבור Gmail.

**If TAU blocks it** ("Access blocked: admin policy" / `admin_policy_enforced` / 403 from Gmail): TAU's Workspace doesn't
allow third-party apps to read student mail. Fallback: in TAU Gmail set auto-forwarding to a personal Gmail and connect that.

Tests: `test/gmail.test.js` (fake Google: header parsing, item shape, consent URL scope, code exchange, scope check,
expired token, connect → callback → state replay rejected, token never in `/api/state`, disconnect revokes).
