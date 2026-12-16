# Security: where people's data lives and who can read it

Survey of 2026-12-10 (owner: "how secure is my users data, signin token and information? do i have access to any of it?
i dont want to have"). Facts from the code at that date; nothing changed yet. Decisions go below as they are made.

## Storage
* One store per deployment (`lib/store.js` `createStore`): Neon Postgres (`mo_kv`) when `DATABASE_URL`/`POSTGRES_URL` is
  set, else Upstash Redis, else files under `data/`. Each person's state is gzip+base64 JSON: compressed, **not encrypted**.
* **Moodle token** (`s.connection.token`, `lib/app.js` sign-in): plaintext. It opens the person's TAU Moodle account.
* **Library password**: the only sealed secret: AES-256-GCM, key from `LIBRARY_ENC_KEY` (`lib/secretbox.js`). The
  username is plaintext.
* Gmail refresh token and mail (owner only), Claude connector secret, push subscriptions, chats (group and private),
  shared summaries, feedback: plaintext.

## Sessions
Cookie `mo_session = uid.exp.HMAC(SESSION_SECRET)` (`lib/auth.js`): HttpOnly, SameSite=Lax, Secure on https, 60 days.
The Moodle token is never in the cookie. No server-side revocation: logout clears the cookie only; rotating
`SESSION_SECRET` signs everyone out. Whoever holds `SESSION_SECRET` can make a cookie for any uid.

## What the owner sees
* **In the app** (אדמין, `GET /api/admin`): per person name, uid, sign-in and last-seen times, device kind, 7-day
  counts, sync/library errors, connection flags, palette; the event log (30 days); feedback notes with names. Not
  tokens, passwords, chat contents, courses or tasks. `POST /api/admin/users/:uid/sync` runs a sync as anyone (with their
  token, without seeing it).
* **Outside the app**: whoever can open the database (Neon/Upstash dashboard, `vercel env pull` of its URL) reads every
  person's full state, Moodle token included. With `LIBRARY_ENC_KEY` also the library passwords. Whoever can deploy can
  change the code to read anything. This is true of any server the owner runs; encryption with a server-held key only
  protects against a database leak, not against the operator.

## Third parties
Anthropic gets only public news articles (`lib/news.js`), no user data. Push payloads (task titles, course names) pass
through Apple/Google/Mozilla push servers. TAU Moodle and the TAU library get each person's own token/password.

## Weak spots found
* Plaintext Moodle tokens, connector secrets and push keys at rest.
* Cron bearer secrets compared with `!==` (`lib/app.js` cron routes), not constant-time.
* No rate limit on `/api/signin`, `/api/library/account`, the MCP endpoint.
* Secrets in URL paths (Claude link, signed file links): they appear in Vercel request logs.
* No server-side session revocation.

## Decisions
* 2026-12-10: options offered: encrypt the stored data with a server key (`DATA_ENC_KEY`), a per-device key for the
  Moodle token, a slimmer admin panel, small fixes. The owner first saw only encryption as realistic, then decided to
  **keep everything as it is** ("keep it as is instead of ruining stuff"). Suggested regardless: two-factor sign-in on
  the Vercel and Neon accounts (account settings, not code).
