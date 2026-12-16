# Design: multi-user Moodle+ (friends sign in with their own Moodle)

Status: **draft for approval** (2026-11-12). Not yet built. Repo has no git, so this file is not committed; treat the file itself as the record.

Related code: `lib/app.js` (routes, sync), `lib/store.js` (persistence), `lib/auth.js` (sessions), `lib/moodle.js` (`decodeLaunchToken`, `getToken`, `MoodleClient`), `lib/library.js` (room booking), `public/app.js` (front end). Related docs: `docs/main.md`, `docs/deploy.md`, `docs/moodle-sync.md`, `docs/library.md`, `docs/ui.md`.

## Intent and why

Today Moodle+ is a single-person app: one global data blob, one shared `APP_PASSWORD` gate, one Moodle connection, one set of library credentials in env vars. The owner wants to share it with friends at Tel Aviv University (TAU) so each person signs in with **their own** Moodle and gets their own courses, homework, exam plans, timetable, materials and (optionally) automatic library-room booking — without anyone seeing anyone else's data, and without the owner handing out one shared password.

This is explicitly a small, private, me-and-friends tool (the owner's words: "just for me and friends, nothing public or popular"). It is **not** a product. That framing drives the simplicity choices below.

## Goals

- A friend on a **phone** can sign in with their own TAU Moodle and use every existing feature (timetable, homework planner, exam study plan, materials/notes, news) against their own data.
- Sign-in never routes a Moodle password through Moodle+. It uses Moodle's official mobile app-launch link (the existing "token paste" path), wrapped in a **guided copy flow** with an **illustrated step-by-step guide and a built-in animated walkthrough** so a non-technical friend can do it.
- Each user's data is fully separated in the store.
- The owner's current data becomes the first user's data, untouched (no loss of their real TAU connection, settings, schedules, library rules).
- A **profile control** showing the signed-in person's Moodle name/photo and a sign-out: on Mac in the sidebar **above** settings; on iPhone a **small circle at the start (right, RTL) of the settings light/dark-mode row**.
- **Library room booking** becomes per-user: a friend who wants it enters their TAU **username and password** separately (this is distinct from Moodle sign-in), stored encrypted server-side so unattended hourly booking can run for them.

## Non-goals

- No support for universities other than TAU. TAU-only Moodle and TAU-only library.
- No native iPhone app / App Store / TestFlight (would need a paid Apple account; rejected by owner). Phone stays a home-screen web app.
- No Gmail. The existing Gmail feature stays dormant and hidden; not offered to any user. (It stays in the codebase; just never surfaced for multi-user. See "Open question G" — only decision is whether to also hide it for user 1.)
- No invite gate / allowlist. The owner chose an **open link**: any valid TAU Moodle sign-in creates an account. (A gate is a later, easy addition; design should not preclude it.)
- No admin UI, no "switch user" on one device, no cross-user sharing or social features.
- No change to the hosting region. Confirmed during brainstorming that TAU's login and Moodle are reachable from Vercel's current region; an Israel-hosted server is not required.

## Anti-goals (these would make it a failure even if it "works")

- A friend's Moodle **password** reaching Moodle+'s server or storage in any form. (The *library* TAU password is a separate, deliberate exception the user opted into; the Moodle sign-in password must never be handled.)
- One user ever seeing, or acting on, another user's courses, tasks, schedules, files, or bookings.
- The owner's existing data being altered, reset, or merged with anyone else's during the rollout.
- A friend's library TAU password being readable in plaintext at rest, logged, or returned to any browser.

## Constraints (current architecture the build must work within)

- **Store** (`lib/store.js`): `FileStore` (local dev), `NeonStore` (Postgres on Vercel), `RedisStore` (Upstash). All expose `load()`, `save(state)`, `update(fn)`, `putFile/getFile/delFile`, keyed today by a single prefix: `mo:state`, `mo:file:<id>`. `getStore()` in `lib/app.js` returns one process-wide singleton.
- **Every route** reads/writes the one global blob via `getStore().load()` / `getStore().update(fn)` / the `update()` helper. `publicState(s)` serializes the whole blob to the client.
- **Auth** (`lib/auth.js`): enabled when `APP_PASSWORD` is set (required on Vercel). `handleApi` gates every non-`public` route: `authEnabled() && !isSignedIn(req)` → `401 {code:'auth'}`. Session is a signed cookie `mo_session = <exp>.<hmac>` with no user identity in it.
- **Sync** (`syncNow` in `lib/app.js`): uses a single module-level `syncPromise` — a global lock that must not let one user's sync block or merge into another's.
- **Library** (`lib/library.js`, `runLibrary`, `libraryCron`): `LibraryClient` reads `LIBRARY_USER`/`LIBRARY_PASSWORD` from env; the cron books for that one account using `getStore()`.
- **Moodle sign-in primitives already exist**: `decodeLaunchToken()` accepts a `moodlemobile://token=…` link / base64 blob / raw token; `MoodleClient.call('core_webservice_get_site_info')` validates a token and returns the user's id, fullname, and profile image URL. TAU `wwwroot` is `https://moodle.tau.ac.il`; `enablemobilewebservice` currently reports 0 yet the token path works for the owner today — treat TAU as working but fragile.
- Hosted store is Neon or Upstash; local dev is files. The design must work on all three.

## The design (decided)

### 1. Identity = a Moodle connection

A **user id (`uid`)** is derived deterministically from the validated Moodle connection: `uid = sha256(baseUrl + '|' + moodleUserId)` (short hex). Signing in with the same Moodle account on any device resolves to the same `uid`. No separate Moodle+ account, username, or password exists. Display name and photo come from `core_webservice_get_site_info`.

### 2. Per-user storage

- State key becomes `user:<uid>:state`; files `user:<uid>:file:<id>`. The single-prefix methods are extended so a store can be addressed **per user**. Recommended shape: `getStore().forUser(uid)` returns a handle with the same `load/save/update/putFile/getFile/delFile` interface, scoped to that uid. Builder may implement by threading a prefix; keep the `BaseStore.update` load-mutate-save contract.
- A small **users index** is maintained: `users:index` → list of `{ uid, baseUrl, name, createdAt, hasLibrary }`. Needed so the library cron can iterate everyone who enabled booking, and so the owner could later list/remove users. Keep it free of secrets.
- `emptyState()` is unchanged **per user** (each user's blob has the same shape it has today, including `connection`, `moodle`, `user`). The global-singleton assumption is what changes, not the per-user shape.

### 3. Sessions carry the uid

- Replace the identity-less cookie with a signed cookie that includes the uid: `mo_session = <uid>.<exp>.<hmac>`, HMAC over `uid|exp` with the existing server secret (`SESSION_SECRET`, falling back as today). `isSignedIn(req)` becomes `currentUser(req)` → `uid | null`.
- `APP_PASSWORD` and `/api/login` (password) are **removed** from the user flow. `authEnabled()` logic is replaced by "is there a valid user session?". `handleApi` gate becomes: non-public route without a valid uid → `401 {code:'auth'}` (front end already routes `code:'auth'` to the sign-in screen).
- The route layer resolves `uid` once per request and hands handlers a **per-user store** (`getStore().forUser(uid)`), plus the uid where needed. `getStore()`'s bare global is no longer used by user routes. Public routes (sign-in, logout, crons, Moodle file proxy with its own token check) stay public.

### 4. Sign-in flow (guided copy) + onboarding guide

- New public route `POST /api/signin` taking `{ token }` (a pasted launch link / blob / raw token). Server: `decodeLaunchToken` → `MoodleClient(baseUrl, token).call('core_webservice_get_site_info')` to validate and read identity → compute `uid` → create the user's blob if new (seed `connection`, run initial `syncNow` for that user) → add to users index → set session cookie → return `publicState` of that user.
- **TAU-only**: `baseUrl` is forced/validated to `https://moodle.tau.ac.il`; the UI does not ask for a site address.
- Front end: a dedicated **sign-in screen** (replaces the password screen) with:
  - a primary "התחברות עם TAU" button that opens TAU's `admin/tool/mobile/launch.php?...urlscheme=…` in a new tab (the existing `launchLink` action), and a paste field for the returned link;
  - an **illustrated step-by-step guide** (numbered panels, drawn mockups, Hebrew/RTL captions) of: open login → sign in on TAU's page → the app-open attempt "fails" → long-press the link → copy → return → paste;
  - an **animated walkthrough**: a short, looping, self-contained in-app animation (CSS/SVG, no real screenshots, no external media, reduced-motion aware) that demonstrates the same steps. This is the "video" (owner chose "animated walkthrough" over a real screen recording or static panels).
- The legacy raw-token/paste path stays as the underlying mechanism; the guide is the friendly wrapper. Demo mode ("use demo data") stays available for looking around without a real account.

### 5. Profiles UI

- A profile element bound to the session user (name + Moodle photo, with initials fallback), with a menu containing at least: who you are, and **sign out** (`POST /api/logout` clears the cookie). Placement:
  - **Mac** (`public/mac.css`, sidebar): directly **above** the settings entry in the sidebar.
  - **iPhone** (`public/app.js` settings screen): a **small circular avatar at the start of the existing light/dark-mode row** (right side in RTL).
- `publicState` gains a small `profile: { uid, name, photoUrl }` for the current user.

### 6. Library booking, per user

- Library credentials move **out of env** into the user's own blob, stored **encrypted at rest**: `user.library.cred = { user, enc }` where the password is encrypted with a server key (new secret `LIBRARY_ENC_KEY`; AES-GCM). Never returned to any browser (`publicState` exposes only `library.configured` / masked username, never the password).
- A friend enables booking in Settings → library: enters TAU **username + password** (clearly separate from Moodle sign-in), plus their existing room rules. `libraryConfigured()` becomes per-user (has `user.library.cred`).
- `libraryCron` iterates the **users index**, and for each user with library creds runs `runLibrary` against **that user's** store and decrypted creds. Per-user failures are isolated and logged without secrets. The hourly external trigger (QStash, already pending per `docs/library.md`) is unchanged in shape.
- `LIBRARY_USER`/`LIBRARY_PASSWORD` env vars are retired (or honored only as a migration seed for user 1 — builder's choice, documented).

### 7. Migration of the owner's existing data

- On first deploy, the existing `mo:state` blob must become the owner's per-user blob. Approach: a one-time migration that, when the owner next signs in with their TAU Moodle (producing their `uid`), **claims** the legacy `mo:state` as `user:<uid>:state` if that user has no blob yet (and seeds the users index, and moves `LIBRARY_USER/PASSWORD` into the owner's encrypted library cred if present). Must be idempotent and must never overwrite an existing per-user blob. Legacy key is left in place (not deleted) until the owner confirms. Document the exact trigger and a manual fallback.

### 8. Sync isolation

- The global `syncPromise` lock becomes **per-uid** (a map keyed by uid), so one user's sync neither blocks nor bleeds into another's. The daily `/api/cron/sync` iterates the users index and syncs each user whose `autoSyncHours` is due, per their own `syncedAt`.

## What is left to the builder

- The exact `forUser(uid)` store API and how the prefix threads through `FileStore`/`NeonStore`/`RedisStore` (keep the `load/save/update` contract; keep local-file dev working).
- The precise `uid` hash length and encoding (must be stable, collision-safe for a small group, URL-safe).
- AES-GCM key handling details for `LIBRARY_ENC_KEY` (generation, rotation note, what happens when it's unset in local dev — library simply unavailable).
- The visual design of the guide and the animation (follows `docs/ui.md` conventions: one blue-purple color world, RTL, reduced-motion support, dark/light).
- Where exactly the profile menu renders and its markup, matching existing sidebar/settings styles.
- Test updates: `test/` currently assumes single-user; add per-user store coverage, a sign-in/identity test, and keep the DB-safety guard in `lib/store.js`.
- Docs to update on completion (per the repo's doc rule): `docs/main.md`, `docs/moodle-sync.md` (auth section), `docs/library.md` (per-user creds), `docs/ui.md` (profile + sign-in guide), `docs/deploy.md` (new secrets `SESSION_SECRET`/`LIBRARY_ENC_KEY`, removal of `APP_PASSWORD`).

## Rollout / ordering (suggested, builder may adjust)

1. Per-user store (`forUser`) + users index, with migration/claim of `mo:state`. 2. Session-with-uid + remove password gate. 3. Sign-in route + sign-in screen (functional, plain). 4. Per-user sync isolation + cron fan-out. 5. Profiles UI. 6. Guided-copy illustrated guide + animation. 7. Per-user library creds (encrypted) + cron fan-out. Each step keeps the owner's own use working.

## Builder-review resolutions (2026-11-12)

A reviewer pass raised six points. All resolved (owner answered the two that were their call, 2026-11-12).

- **Phone token copy (partially resolved; owner fallback OPEN).** On a phone a raw `moodlemobile://` *redirect* leaves nothing to copy, which is why today's instructions use desktop F12. Fix: open `launch.php` with **`confirmed=1`** (and/or rely on its iOS branch), which makes TAU render an actual `<a id="launchapp" href="moodlemobile://token=…">` **anchor** on the page — long-pressable → "Copy Link" on both iOS Safari and Android Chrome. The guide/animation are designed around long-pressing that anchor. **Must be verified first thing in the signin phase on a real phone with the owner's TAU account** before the guide art is built. **Owner decision (2026-11-12): decide the fallback after that test** — the signin phase stops and reports the real-phone result to the owner, who then picks laptop-once vs. paid iPhone app. Do not build a fallback path pre-emptively; the guided-copy phone flow is the primary and the only one built until the test says otherwise.
- **Migration identity-gating (resolved).** The legacy `mo:state` claim must be gated to the **owner's specific Moodle identity**, never "first signer with no blob" (that would hand the owner's data to whoever signs in first — an anti-goal). The owner's `uid` is captured during the signin phase at the owner's first real sign-in (on their Mac, real account) and pinned to config (e.g. `OWNER_MOODLE_UID`); the claim is armed only for that uid, is idempotent, and never overwrites an existing per-user blob. The link is shared only after this is pinned.
- **Demo mode (resolved).** Demo becomes an **ephemeral, per-browser session** with a throwaway store that is **not** written to `users:index` and **not** visited by the library/sync crons. The auth gate special-cases a demo session. No persistent demo accounts; no isolation bleed.
- **SESSION_SECRET mandatory (resolved).** With `APP_PASSWORD` removed, the cookie-signing key can no longer fall back to empty (that would let anyone forge a session for any uid). `SESSION_SECRET` is **required on Vercel** (startup refuses without it); local dev may use a generated, clearly-non-production fallback.
- **users:index concurrency (resolved).** Index writes **append/merge** a single entry under the load-mutate-save contract, never blind-overwrite the whole list, so a concurrent sign-up/cron can't drop an entry.
- **Library cron fan-out timing (resolved).** **Owner decision (2026-11-12): owner stays split-second precise; friends' bookings may fire a few seconds late.** One cron invocation: book the **owner** at the exact top-of-hour as today, then handle other users with library creds after (sequentially/slightly late is acceptable). No per-user QStash triggers. Keep per-user failures isolated; keep the owner's timing path unchanged. (The daily sync cron, section 8, is not time-critical and may be chunked across the users index.)

## Risks / things to verify during build

- TAU token sign-in from the hosted region producing a human-check or rejection on `get_site_info` (brainstorming confirmed pages are reachable; a real validated sign-in from the hosted server should be confirmed early with the owner's own account).
- Neon/Upstash per-key size with many users (each blob is already gzipped; fine for a small group).
- Reduced-motion and RTL correctness of the animation.
