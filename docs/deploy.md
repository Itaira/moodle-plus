# Hosted version (Vercel)

Back to [main](main.md).

**URL:** https://moodle-organizer.vercel.app (Vercel project `itairas-projects/moodle-organizer`)

## How it differs from the local version

| | Local (`npm start`) | Vercel |
|---|---|---|
| Entry | `server.js` (static + API) | `public/` served statically; `api/index.js` handles `/api/*` |
| Storage | `FileStore`: `data/users/<uid>/store.json`, `data/users/<uid>/uploads/`, `data/users.json` | `NeonStore`: Neon Postgres table `mo_kv(k, v)`; per person, gzip+base64 JSON state under `mo:user:<uid>:state`, files under `mo:user:<uid>:file:<id>`, users index rows `mo:users:<uid>`, and the group chat under `mo:shared:chat:…` ([social.md](social.md)) ([multi-user.md](multi-user.md); `mo:state` / `mo:file:<id>` are the old single-user data, kept as a backup) (`RedisStore` for Upstash also supported) |
| Login | Moodle-token sign-in; per-process random session secret (warns) | `SESSION_SECRET` required; API answers 503 until it is set |
| Auto-sync | 15-minute timer in `server.js` | Vercel Cron daily at 04:00 UTC (`/api/cron/sync`, needs `CRON_SECRET`) + sync when the app is opened and data is older than `autoSyncHours` |
| Job openings ([jobs.md](jobs.md)) | scanned when the screen finds the list older than 26 hours | Vercel Schedule `jobs-daily` at 03:00 UTC (`/api/cron/jobs`, `CRON_SECRET`; a schedule and not a cron job, so its run history can be read later) + the same on-open check; stored under `mo:shared:jobs:file:…` |
| Push notifications ([app-polish.md](app-polish.md), everyone since 2026-11-26; `POLISH_FOR_EVERYONE=0` takes it back) | — | Vercel Schedule `push-hourly` at :30 (`/api/cron/push`, `CRON_SECRET`); needs `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` (optional `VAPID_SUBJECT`); `PREVIEW_UIDS` adds people to the preview |
| Library booking | screens only (no trigger) | Vercel Schedule every hour (within 15 minutes after the hour, `CRON_SECRET`) → `/api/cron/library`, which queues a Vercel Queues message → `api/library-tick.js` 75 s before the next hour, to book as it turns (see [library.md](library.md)) |
| Upload limit | 100 MB | 4 MB (Vercel request body limit) |

`createStore()` in `lib/store.js` picks the backend from env vars: `DATABASE_URL`/`POSTGRES_URL` → Neon,
`KV_REST_API_URL`+`TOKEN` → Upstash, otherwise local files. The local server does **not** load `.env.local`,
so `npm start` keeps using local files.

## Routing

`vercel.json` rewrites `/api/:path*` → `/api/index?__p=/api/:path*`; `handleApi()` routes on `__p`
(falling back to the real path). `maxDuration` is 300 s (since 2026-11-15, for the daily job scan; it was 120 s for long Moodle syncs).

## Auth (`lib/auth.js`)

* `POST /api/signin {token}` (public): decodes a TAU Moodle launch token, validates it with `core_webservice_get_site_info`,
  derives `uid = moodleUid(TAU_BASE, userid)` ([identity](../lib/identity.js)). Any TAU Moodle account may sign in; each gets
  their own data ([multi-user.md](multi-user.md)). If `OWNER_MOODLE_UID` is unset, the response carries `ownerUid` so the owner can pin it. Errors: `badtoken`,
  `tokeninvalid` (400), `noconfig` (500, hosted without `SESSION_SECRET`).
* `POST /api/connect {demo:true}` is public and issues a session for the demo scope (uid `demo`, local runs only).
* Session cookie `mo_session=<uid>.<exp>.<HMAC-SHA256(SESSION_SECRET, uid|exp)>`: HttpOnly, SameSite=Lax, Secure on https, 60 days.
  Changing `SESSION_SECRET` signs out every device. Every non-public route needs a valid session (401 `code:'auth'`),
  and works only on that session's own data (`ctx.store`).
* `APP_PASSWORD` and `/api/login` are **removed** (the variable can be deleted from Vercel). On a hosted deployment demo is refused (403 `nodemo`);
  a non-demo `/api/connect` returns 403 `usesignin`. Real sign-in is only `/api/signin` (see [moodle-sync.md](moodle-sync.md)).
* Non-GET requests still need the `x-mo: 1` header (CSRF guard), and so does `POST /api/signin`, so another site cannot
  sign a browser into its own account.

## Time zones

Vercel functions run in UTC. The browser saves its IANA zone into `settings.timeZone` on first load;
`applyTimeZone()` sets `process.env.TZ` before any planning or timetable maths (Node applies it
at runtime). Settings shows the zone and offers "Use this device's" when it differs.

## Environment variables (production)

| Name | Set by | Purpose |
|---|---|---|
| `DATABASE_URL` (+ other `PG*`/`POSTGRES_*`) | Neon integration (`moodle-organizer-db`) | storage |
| `SESSION_SECRET` | random, set by CLI | cookie signing (required on Vercel) |
| `OWNER_MOODLE_UID` | set 2026-11-12. Must be right **before** the owner uses a per-user deploy ([multi-user.md](multi-user.md)) | who the owner is: the only id that receives the old single-user data and the server's library login, and the first one booked each hour. It does **not** limit who can sign in |
| `LIBRARY_ENC_KEY` | **you**: `openssl rand -hex 32 \| tr -d '\n' \| vercel env add LIBRARY_ENC_KEY production` | seals each person's library password (32+ chars). Without it nobody can save a library login; changing it makes saved ones unreadable |
| `CRON_SECRET` | random, set by CLI | protects the cron endpoint |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | **you**, from Google Cloud ([gmail.md](gmail.md)) | university Gmail in הודעות (optional) |
| `LIBRARY_USER`, `LIBRARY_PASSWORD`, `LIBRARY_CRON_SECRET` | **you**, with `sh scripts/library-env.sh` ([library.md](library.md)) | the **owner's** library login (optional; friends enter their own in the app); the secret protects `/api/cron/library` |

After changing env vars: `vercel deploy --prod`.

## Phone

`public/manifest.webmanifest`, `apple-touch-icon.png`, `icon-192/512.png`. **App mark (2026-11-10):** a soft, round lowercase "m" in
the app's blue→purple gradient with a rounded mortarboard, on a white tile. Source: `public/logo.svg` (also the favicon and the
Mac sidebar mark); PNGs are rendered with `swift mac/make-logo.swift`, then `mac/build.sh` rebuilds the Mac app icon from `icon-512.png`
and safe-area CSS. Install it with Safari → Share → *Add to Home Screen*, or Chrome → ⋮ → *Install app*.

## Deploying

```bash
npm test && vercel deploy --prod
```

`.vercelignore` keeps `data/`, `test/`, `docs/`, `scripts/`, `server.js` and `.env*` out of the upload.

## Incident 2026-11-04 22:10: tests wrote to production data
`npm test` was run in a shell where `.env.local` (production `DATABASE_URL`) had been sourced. `createStore()` prefers
Neon over the mock Redis, so `test/hosted.test.js` connected **demo** data, uploaded a test file and overwrote study hours in
the real account. Symptoms: greeting "נועם" (demo student), material files 403 (file URLs no longer matched the connected Moodle).
Repaired the same evening (TAU connection restored from the student's app-launch link, fresh sync, test upload removed,
availability reset to defaults; timetable, exams and course settings were untouched).
**Guards now:** `npm test` strips DB/KV env vars; `hosted.test.js` deletes them; `createStore()` drops DB URLs whenever
`NODE_TEST_CONTEXT` is set (override only with `MO_ALLOW_REAL_DB=1`). Verified by running the suite with a bogus `DATABASE_URL` exported.
Rule: never source `.env.local` in a shell that also runs tests or local servers you click through.

| חדשות ([news.md](news.md), owner only) | `ANTHROPIC_API_KEY` | Vercel Schedule `news-daily` at 04:15 UTC (`/api/cron/news`, `CRON_SECRET`) |
