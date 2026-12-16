# Per-user data, profiles and library (phase 2) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every person who signs in with their own TAU Moodle gets their own data, their own sync, a profile control with sign-out, and (optionally) their own library booking account, while the owner's current data moves over untouched.

**Architecture:** The store gains `forUser(uid)`, which returns a store with the same interface scoped to one user, plus a small users index. `handleApi` resolves the uid from the session cookie once and hands every handler a `ctx = { uid, store }`; no user route touches the root store. The owner's legacy blob is copied (never moved) into the owner's scope the first time the owner's uid is seen, whether by sign-in or by an already valid cookie.

**Tech Stack:** Node ≥ 18, `node:test`, `node:crypto` (AES-256-GCM), no new dependencies. Vanilla JS front end (`public/app.js`).

**Spec:** [docs/superpowers/specs/2026-11-12-multi-user-moodle-design.md](../specs/2026-11-12-multi-user-moodle-design.md). Phase 1 (sign-in, session cookie with uid, guide) is done: [plan](2026-11-12-moodle-signin-phase1.md). This plan covers spec sections 2, 3 (the per-user store half), 5, 6, 7, 8.

## Global Constraints

- TAU only: `TAU_BASE = https://moodle.tau.ac.il`. No other site.
- A Moodle password never reaches the server. The library TAU password is the one deliberate exception: encrypted at rest (AES-GCM, key from `LIBRARY_ENC_KEY`), never logged, never returned to a browser.
- One user never sees or acts on another user's data. A handler without a `ctx` must fail, never fall back to the root store.
- The owner's legacy blob (`mo:state`, `mo:file:*`, `data/store.json`) is only ever **copied**; it is never changed or deleted, and it is never copied over an existing per-user blob.
- The legacy claim is armed only for `OWNER_MOODLE_UID`. Unset means nobody claims.
- Sign-in is open to any valid TAU Moodle account (the spec's "open link"); `OWNER_MOODLE_UID` no longer blocks sign-in.
- Works on all three stores: `FileStore`, `NeonStore`, `RedisStore`. Tests never reach a real database (keep the guard in `createStore`).
- UI: Hebrew, RTL, the one blue-purple colour world, light and dark, reduced-motion respected (`docs/ui.md`).
- Owner's library booking stays exact to the second; friends may be a few seconds late. One cron invocation, no per-user triggers.

## Decisions this plan makes (where the spec left a choice)

- **Keys.** Per-user state `mo:user:<uid>:state`, files `mo:user:<uid>:file:<id>`; locally `data/users/<uid>/store.json` and `data/users/<uid>/uploads/`. Users index: one entry per user (Neon row `mo:users:<uid>`, Redis hash `mo:users`, local `data/users.json`), so adding one user can never drop another.
- **Library credential lives at `state.libraryCred`** (top level, next to `connection`), not `user.library.cred`: `publicState` sends `state.user` whole, so anything under it would reach the browser.
- **Owner's library login stays in env.** `LIBRARY_USER` / `LIBRARY_PASSWORD` keep working, for the owner's uid only, when the owner has no saved credential. Nothing to migrate, and the owner's booking works even before `LIBRARY_ENC_KEY` is set.
- **Demo stays local-only** (hosted answers 403 `nodemo`, as in phase 1). It lives in the scope `demo`, is not in the users index, and no cron visits it.
- **Gmail stays dormant**: its settings section is hidden unless the server has Google credentials. Its routes are still made per-user so nothing reads the root store.

## Review Focus

1. **The owner already holds a valid cookie when this deploys.** They must open the app and see their data without signing in again. Covered by Task 2 (`userStore` claims lazily on any request).
2. **The owner's uploaded files** must come along with the claim, or summaries 404. Task 2.
3. **A claim racing itself** (two serverless instances on the first request) must not overwrite a write made in between. Task 1 (`saveIfAbsent`), Task 2.
4. **A cookie uid that is not a plain id** (`../x`, empty, very long) must not become a path or key. Task 1 (`isUid`), Task 3 (401).
5. **`LIBRARY_ENC_KEY` missing or changed after a password was saved**: the app must still load, show the account as needing re-entry, and book nothing for that user. Task 6.

---

### Task 1: Per-user store and users index

**Files:**
- Modify: `lib/store.js`
- Create: `test/store.test.js`
- Modify: `test/hosted.test.js` (mock Redis: add `HSET`, `HGETALL`, and `SET … NX`)

**Interfaces — Produces** (on every store class):
- `export const isUid = (uid) => boolean` — true only for `/^[a-z0-9]{1,32}$/`.
- `store.forUser(uid): Store` — same `load / save / update / putFile / getFile / delFile / maxUpload / kind`, scoped to that user. Throws `Error('bad uid')` when `!isUid(uid)`. Returns the same object for the same uid.
- `store.exists(): Promise<boolean>` — a saved state exists in this scope.
- `store.saveIfAbsent(state): Promise<boolean>` — writes only when no state exists (Neon `on conflict do nothing`, Redis `SET … NX`, file flag `wx`); `true` when it wrote.
- Root store only: `store.users(): Promise<Entry[]>`, `store.putUser(uid, patch): Promise<Entry>` (merges `patch` into that one entry; creates it with `createdAt: Date.now()`).
- `Entry = { uid, baseUrl, name, createdAt, hasLibrary }`.

- [ ] **Step 1: Write failing tests** in `test/store.test.js` (FileStore in a temp dir):
  - `forUser: two users do not see each other's state` — `a.update(s => s.user.notes.x = 'A')`; `b.load()` has no `notes.x`; root `load()` has none either.
  - `forUser: files are scoped` — `a.putFile('f1', buf)`; `b.getFile('f1') === null`; `a.getFile('f1')` equals buf.
  - `forUser: refuses ids that are not plain` — `'../x'`, `''`, `'A'`, `'a'.repeat(33)`, `undefined` all throw.
  - `exists / saveIfAbsent` — fresh scope: `exists()` false; `saveIfAbsent(s1)` true; `saveIfAbsent(s2)` false and `load()` still equals s1.
  - `users index: putUser merges one entry` — put a, put b, `putUser(a, { hasLibrary: true })`; `users()` has both, a keeps `name` and `createdAt`.
  - `legacy root state is untouched by user writes` — write root state, write a user's, root unchanged byte for byte.
- [ ] **Step 2: Run** `npm test` — the new file fails (`forUser is not a function`).
- [ ] **Step 3: Implement** in `lib/store.js`. Redis: `users()` via `HGETALL` (REST returns a flat `[k, v, …]` array). Neon: `select v from mo_kv where k like 'mo:users:%'`.
- [ ] **Step 4: Extend the mock Redis** in `test/hosted.test.js` (`HSET`, `HGETALL`, `SET k v NX`) and add `hosted: per-user keys` asserting the mock holds `mo:user:<uid>:state` after a demo connect and that `mo:state` was not written.
- [ ] **Step 5: Run** `npm test` — all pass. **Commit** `feat: per-user store scopes and users index`.

### Task 2: `userStore` and the owner's legacy claim

**Files:**
- Create: `lib/users.js`, `test/users.test.js`

**Interfaces:**
- Consumes: Task 1.
- Produces: `userStore(root, uid): Promise<Store>` — `root.forUser(uid)`; when `uid === process.env.OWNER_MOODLE_UID` it first runs the claim (checked once per process per uid). `claimLegacy(root, uid): Promise<boolean>` — if the user scope has no state and the root has one: copy every file listed in the legacy `user.uploads`, then `saveIfAbsent(legacyState)`, then `putUser(uid, { baseUrl, name: legacy.moodle.user?.fullname })`. Returns true when it wrote the state.

- [ ] **Step 1: Write failing tests** (FileStore temp dir; reset the per-process memo with an exported `_resetClaims()`):
  - `owner claims the legacy blob, files included` — legacy has a note, an upload `f1` and a connection; after `userStore(root, OWNER)`: user state equals legacy, `getFile('f1')` works, legacy root unchanged, `users()` lists the owner.
  - `a non-owner never claims` — `userStore(root, 'bbbbbbbbbbbbbbbb')` loads `emptyState()`.
  - `no OWNER_MOODLE_UID: nobody claims`.
  - `the claim never overwrites` — owner scope already has state X; `claimLegacy` returns false, state still X.
  - `the claim runs once` — after the claim, change the user's state; a second `userStore` call leaves the change.
- [ ] **Step 2: Run** — fails (module missing). **Step 3: Implement.** **Step 4: Run** — pass. **Commit** `feat: owner claims the legacy data on first sight`.

### Task 3: Per-user request context, routes, sync lock, open sign-in

**Files:**
- Modify: `lib/app.js`, `lib/fakeMoodle.js` (second identity), `server.js`
- Modify tests: `test/signin.test.js`, `test/hosted.test.js`, `test/library.test.js`, `test/gmail.test.js`, `test/schedules.test.js` (they read the root store or use the uid `testuser`)
- Create: `test/multiuser.test.js`

**Interfaces:**
- Consumes: `userStore`, `forUser`, `users`, `putUser`.
- Produces:
  - Handler signature `(req, url, params, res, ctx)` with `ctx = { uid, store }` for every non-public route. A cookie whose uid fails `isUid` → 401 `code:'auth'`.
  - `publicState(s, ctx)`; `update(ctx, fn)`.
  - `export async function syncNow(uid, store)` — one in-flight sync per uid (`Map`); `export async function syncGmail(store)`.
  - `export async function syncDueUsers({ now = Date.now(), budgetMs = 90_000 } = {}): Promise<{ synced: string[], failed: string[], skipped: number }>` — walks `users()`, three at a time, syncs each user that has a connection, `autoSyncHours > 0` and data older than that; starts no new user after the budget.
  - `POST /api/signin`: no `notowner` refusal; writes the connection into the signer's own scope; `putUser(uid, { baseUrl: TAU_BASE, name })`; still returns `ownerUid` when `OWNER_MOODLE_UID` is unset.
  - `POST /api/connect {demo:true}` (local only): scope and cookie uid `demo`; not added to the index.
  - `GET /api/cron/sync` → `syncDueUsers()`; `server.js` `autoSync` → `syncDueUsers()`.
  - Gmail: `state` is `<uid>.<48 hex>`; the public callback takes the uid from it, loads that user's scope and compares the whole value in constant time.
  - `lib/fakeMoodle.js`: `export const DEMO_TOKEN_2 = 'e'.repeat(32)` → `userid: 8, fullname: 'מאיה כהן'`; same courses.

- [ ] **Step 1: Write failing tests** in `test/multiuser.test.js` (same harness as `signin.test.js`; `A = moodleUid(TAU_BASE, 7)`, `B = moodleUid(TAU_BASE, 8)`):
  - `two people sign in and get separate data` — both 200 with `OWNER_MOODLE_UID = A`; profiles differ; A `PUT /api/notes/1 {text:'mine'}`; B's `/api/state` has no such note; A's has it.
  - `uploads are private` — A uploads to course 1; B `GET /api/uploads/1/<fid>` → 404.
  - `the owner's cookie alone brings the legacy data` — seed root legacy with a note; a cookie minted with `sessionCookie(A)` (no sign-in) → `/api/state` shows the note; the same for B shows none.
  - `disconnect only disconnects me` — A disconnects; B's `connection` still set.
  - `a forged-shape uid is refused` — `sessionCookie('../x')` → 401.
  - `syncs do not share a lock` — start `syncNow(A)` and `syncNow(B)` together; both resolve with their own `moodle.user.id` (7 and 8).
  - `daily sync visits every due user and skips the rest` — A stale, B `autoSyncHours: 0`: `syncDueUsers()` → `synced: [A]`, `skipped: 1`. `GET /api/cron/sync` with the bearer returns the same shape; without it 401.
  - `demo is not a user` — after a demo connect, `users()` has no `demo`.
- [ ] **Step 2: Run** — fails. **Step 3: Implement** the `ctx` threading through every route (no `getStore()` call may remain inside a non-public handler; public ones use `userStore(getStore(), uid)` with a uid they have verified). **Step 4: Update the older tests** to read `getStore().forUser(uid)` and to expect open sign-in (`non-owner is refused` becomes `a second person signs in and the owner's data is untouched`).
- [ ] **Step 5: Run** `npm test` — all pass. **Commit** `feat: every request works on the signed-in person's own data`.

### Task 4: Sealed secrets

**Files:** Create `lib/secretbox.js`, `test/secretbox.test.js`.

**Interfaces — Produces:** `sealReady(): boolean` (`LIBRARY_ENC_KEY` set, ≥ 32 chars); `seal(plain: string): string` → `v1.<iv>.<tag>.<ciphertext>` (base64url; AES-256-GCM, key = SHA-256 of `LIBRARY_ENC_KEY`, random 12-byte iv); `open(sealed: string): string` — throws `Error` with `code: 'unsealable'` on a wrong key, tampering, a bad shape or no key.

- [ ] **Step 1: Failing tests** — round trip (incl. Hebrew and a 200-char value); two seals of one value differ; a flipped character → `unsealable`; a different key → `unsealable`; no key → `sealReady()` false and `seal` throws; the sealed text does not contain the plain text.
- [ ] **Step 2–4:** run (fail), implement, run (pass). **Commit** `feat: AES-GCM sealing for stored secrets`.

### Task 5: Library booking per user

**Files:**
- Modify: `lib/library.js` (drop the env default from `libraryConfigured`; `LibraryClient` keeps explicit `{ user, password }`), `lib/app.js`, `test/library.test.js`

**Interfaces:**
- Consumes: `seal / open / sealReady`, `ctx`, `users`, `putUser`.
- Produces:
  - `libraryCreds(uid, s): { user, password, source: 'saved' | 'env' } | { broken: true, user } | null` (in `lib/app.js`). Saved credential first; env only when `uid === OWNER_MOODLE_UID`; `broken` when a saved one cannot be opened.
  - `PUT /api/library/account { user, password }` — 400 `nokey` without `sealReady()`; trims, requires both, each ≤ 200 chars; checks the login at the library (`LibraryClient.login()`), 400 `badlogin` on refusal; saves `s.libraryCred = { user, enc: seal(password), savedAt }`; `putUser(uid, { hasLibrary: true })`; returns `publicState`.
  - `DELETE /api/library/account` — removes it; `hasLibrary: false`.
  - `publicState.library` gains `account: { user: masked, source } | null`, `accountBroken: boolean`, `canSave: sealReady()`; `configured` is per user. Masking: first two characters + `•••`.
  - `libraryCron`: owner first and alone (`runLibrary({ store, makeClient })`, timed as today), then every other index entry with `hasLibrary` in parallel (`Promise.allSettled`), each with its own store and client. Returns `{ ok, did, users, failed }`. A user's failure is logged as `library <uid>: <message>` and never stops the others. `?probe=1` uses the owner's credentials.
  - Every library route passes `makeClient` built from `libraryCreds(ctx.uid, s)`.
  - Test seam: `export function _setLibraryFetch(fn)` in `lib/app.js` so route tests point `LibraryClient` at the fake site.

- [ ] **Step 1: Failing tests** added to `test/library.test.js`:
  - `saving a library login seals it and never sends it back` — `PUT` → 200; the user's stored `libraryCred.enc` starts with `v1.` and contains no `pw`; the JSON of the response and of `/api/state` contains neither `pw` nor `enc`; `library.account.user` is masked.
  - `a wrong library password is refused and nothing is saved` — 400 `badlogin`.
  - `without LIBRARY_ENC_KEY the login cannot be saved` — 400 `nokey`; `library.canSave` false.
  - `a login that can no longer be opened is reported, not fatal` — save, change `LIBRARY_ENC_KEY`, `/api/state` 200 with `accountBroken: true`, `configured: false`.
  - `env login belongs to the owner only` — with `LIBRARY_USER/PASSWORD` set: owner `configured: true, account.source: 'env'`; another user `configured: false`.
  - `the hourly run books for each person with their own account, owner first` — owner and friend each have a waiting booking and different logins on the fake site; one cron call books both under the right login; the order of logins is owner, friend.
  - `one person's failure does not stop the others` — friend's login refused: owner's booking still made, response `failed: 1`.
  - `removing the login` — `DELETE` → `configured: false`, index `hasLibrary: false`.
- [ ] **Step 2–4:** run (fail), implement, run (pass). **Commit** `feat: library booking with each person's own sealed login`.

### Task 6: Profile control and library account screen (front end)

**Files:** Modify `public/app.js`, `public/style.css`, `public/mac.css`, `lib/app.js` (photo proxy only if needed).

**Interfaces — Consumes:** `S.profile = { uid, name, photoUrl }`, `S.library.account / accountBroken / canSave`, `POST /api/logout`, the two account routes.

- [ ] **Step 1: `avatar(size)`** — a circle with the Moodle photo through the existing file proxy (`/api/file?url=…`) and initials underneath as the fallback (first letters of the first and last word of the name; the image hides itself on error). `aria-hidden`, the name is always given in text next to it or in the button's label.
- [ ] **Step 2: Mac sidebar** — in `buildSidebar()` a `button.sb-row.sb-me#sbMe[data-action="profile"]` directly above the settings link: avatar (22px) + name; `renderSidebar()` refreshes it when the name or photo changes.
- [ ] **Step 3: iPhone settings** — the theme row becomes `avatar button + segmented control`: `button.me-dot[data-action="profile"]` (32px circle, label `הפרופיל שלי: <name>`) first in the row (right side in RTL), the segmented control takes the rest. Hidden when there is no profile (not connected).
- [ ] **Step 4: Profile sheet** — `actions.profile` opens the existing modal: large avatar, name, `TAU Moodle`, the account id (copyable), and one danger button **התנתקות מהאפליקציה** (`logout`). Demo shows `נתוני הדגמה` instead of the id.
- [ ] **Step 5: Library account card** on `#/library`, replacing the "not set on the server" banner: not set → form (שם משתמש של האוניברסיטה, סיסמה, button **שמירה ובדיקה**) with the note that this is separate from the Moodle sign-in, is kept encrypted, and is used only to book rooms; set → masked user + **החלפה** / **הסרה**; `accountBroken` → banner asking to enter it again; `!canSave` → a plain note that this server cannot keep a library login yet. Errors `badlogin` / `nokey` map to Hebrew messages. The password field is `type="password" autocomplete="off"`.
- [ ] **Step 6: Gmail section** hidden unless `S.gmail.configured`.
- [ ] **Step 7: Check in a browser** at 390px and at a Mac-size window, light and dark, with the local demo: avatar shows initials, the sheet opens and closes with the keyboard, sign-out returns to the sign-in screen, the library form shows its three states. **Commit** `feat: profile control and personal library login`.

### Task 7: Docs

- [ ] New `docs/multi-user.md` (storage keys, the claim and its manual fallback, the index, crons, what each env var now means, rollout checklist); update `docs/main.md` (state, architecture line for `lib/users.js` / `lib/secretbox.js`), `docs/deploy.md` (storage table, env table: `LIBRARY_ENC_KEY`, new meaning of `OWNER_MOODLE_UID`), `docs/moodle-sync.md` (per-user sync, cron), `docs/library.md` (per-user login, cron order), `docs/ui.md` (profile control, library account card). **Commit** `docs: phase-2 per-user data`.
