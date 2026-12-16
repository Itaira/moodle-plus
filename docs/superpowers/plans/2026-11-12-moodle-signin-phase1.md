# Moodle Sign-in + Fetch (Phase 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the shared password with signing in via your own TAU Moodle (the official app-launch token), validate identity, fetch your Moodle data, and present a guided-copy sign-in screen with an animated walkthrough — for the owner only, keeping today's single-blob storage.

**Architecture:** A new `POST /api/signin` takes a pasted Moodle launch token, validates it against TAU Moodle (`core_webservice_get_site_info`), derives a stable user id from the Moodle site + Moodle user number, and issues a session cookie carrying that id. The old `APP_PASSWORD` gate and `/api/login` are removed; every protected route now requires a valid session. Storage stays the single global blob (one user) — this phase gates sign-in to the owner's id, so there is no multi-user clobbering yet; per-user storage, profiles UI and library are Phase 2 (separate plan, built on Fable 5.2).

**Tech Stack:** Node.js (ES modules, `node:test`, `node:crypto`), existing store (`lib/store.js`), existing `MoodleClient` + `decodeLaunchToken` (`lib/moodle.js`), vanilla front end (`public/app.js`, `public/style.css`, `public/mac.css`). No new dependencies.

**Spec:** `docs/superpowers/specs/2026-11-12-multi-user-moodle-design.md` (this plan implements the "signin + fetch" slice: design sections 1, 3, 4, and the `confirmed=1` / SESSION_SECRET / demo resolutions. Sections 2, 5, 6, 7, 8 — per-user store, profiles UI, library, migration, sync fan-out — are Phase 2.)

## Global Constraints

- **TAU-only:** the Moodle base URL is fixed to `https://moodle.tau.ac.il`; the sign-in UI never asks for a site address.
- **Never handle a Moodle password:** sign-in uses the launch token only. No `login/token.php` username/password path in the UI. (The library TAU password is Phase 2.)
- **App name is `Moodle+`** (RTL caveat: wrap in `<bdi>` in markup, use the `APP_NAME_TXT` left-to-right-mark variant in plain strings). Hebrew/RTL UI.
- **`SESSION_SECRET` is required on Vercel** — the cookie-signing key derives from it alone now that `APP_PASSWORD` is gone; with it unset on Vercel, sign-in must refuse rather than issue a forgeable cookie. Local dev may use a generated per-process fallback with a warning.
- **Owner gate (Phase 1 only):** if `OWNER_MOODLE_UID` is set, only that uid may sign in; non-owner valid tokens are rejected (not stored). If unset (local/first run), sign-in is allowed and the response reports the resolved uid so the owner can pin it.
- **Follow existing patterns:** routes via the `route(method, path, handler, {public})` helper; handlers return a value (serialized by `send`) or use `res` directly; tests under `test/*.test.js` run with `npm test` (DB env vars stripped by the test script).

## Review Focus

- **Garbage pasted token** (random text, a non-TAU link): `/api/signin` returns a clear error, no crash. → test in Task 3.
- **Expired/revoked Moodle token** (`get_site_info` throws): sign-in fails cleanly with a "sign in again" message, no session issued. → test in Task 3.
- **A non-owner valid TAU token during Phase 1**: rejected with a distinct message, and the global blob is **not** overwritten. → test in Task 3.
- **Missing `SESSION_SECRET` in a hosted (VERCEL) context**: no forgeable session is issued; sign-in errors. → test in Task 2 + Task 3.
- **Tampered session cookie** (wrong uid, altered hmac, or past expiry): treated as signed-out (`currentUser` → null), protected routes 401. → test in Task 2.

---

### Task 1: Stable user-id derivation

**Files:**
- Create: `lib/identity.js`
- Test: `test/identity.test.js`

**Interfaces:**
- Produces: `moodleUid(baseUrl: string, moodleUserId: number|string) -> string` — a stable, URL-safe id: first 16 hex chars of `sha256(normalizedBase + '|' + moodleUserId)`, where `normalizedBase` lowercases host and strips a trailing slash. Also exports `TAU_BASE = 'https://moodle.tau.ac.il'`.

- [ ] **Step 1: Write the failing test** (`test/identity.test.js`)

```js
import { test } from 'node:test'; import assert from 'node:assert/strict';
import { moodleUid, TAU_BASE } from '../lib/identity.js';
test('same site + user id is stable and 16 hex chars', () => {
  const a = moodleUid(TAU_BASE, 7), b = moodleUid(TAU_BASE, '7');
  assert.equal(a, b); assert.match(a, /^[0-9a-f]{16}$/);
});
test('trailing slash and host case do not change the id', () => {
  assert.equal(moodleUid('https://Moodle.TAU.ac.il/', 7), moodleUid(TAU_BASE, 7));
});
test('different users differ', () => {
  assert.notEqual(moodleUid(TAU_BASE, 7), moodleUid(TAU_BASE, 8));
});
```

- [ ] **Step 2: Run to verify it fails** — `npm test -- test/identity.test.js` (or `node --test test/identity.test.js`). Expected: FAIL (module not found).
- [ ] **Step 3: Implement `moodleUid` and `TAU_BASE` in `lib/identity.js`** using `node:crypto` `createHash('sha256')`.
- [ ] **Step 4: Run to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit** — `git` is not initialized in this repo; if `git rev-parse` fails, skip the commit step for every task and note it. Otherwise: `git add lib/identity.js test/identity.test.js && git commit -m "feat: stable Moodle-derived user id"`.

---

### Task 2: Session cookie carrying the user id

**Files:**
- Modify: `lib/auth.js` (replace the password-based session with a uid-based one)
- Test: `test/auth.test.js` (create)

**Interfaces:**
- Produces:
  - `sessionCookie(uid: string, secure: boolean) -> string` — `Set-Cookie` for `mo_session=<uid>.<exp>.<hmac>`, `HttpOnly; SameSite=Lax; Max-Age=60d`, `Secure` when `secure`.
  - `currentUser(req) -> string | null` — the uid from a valid, unexpired, correctly-signed cookie, else null.
  - `clearCookie(secure) -> string` — unchanged behavior (expire the cookie).
  - `sessionSecretReady() -> boolean` — false when no usable signing secret exists in a hosted context.
- Signing key = HMAC-SHA256 over `${uid}|${exp}` with `SESSION_SECRET`. In a hosted context (`process.env.VERCEL`) with `SESSION_SECRET` unset, `sessionSecretReady()` is false and `sessionCookie` must not be called (caller errors). Locally, fall back to a per-process random secret and `console.warn` once.
- Removed: `authEnabled`, `checkPassword`, `sessionCookie(secure)` (old signature), `isSignedIn`. (Grep `lib/app.js` for these and update call sites in Task 3.)

- [ ] **Step 1: Write the failing tests** (`test/auth.test.js`), setting `process.env.SESSION_SECRET = 'test-secret'`:

```js
// round-trip: a cookie from sessionCookie('abc123', false) yields currentUser(req)==='abc123'
// tamper: flipping a char in the hmac segment -> currentUser === null
// wrong uid: changing the uid segment (hmac no longer matches) -> null
// expired: forging <uid>.<pastExp>.<hmac-over-pastExp> -> null
// missing cookie: currentUser({headers:{}}) === null
```
(Build the `req` as `{ headers: { cookie: raw } }` where `raw` is the cookie's `name=value` taken from the `Set-Cookie` string.)

- [ ] **Step 2: Run to verify it fails.** Expected: FAIL.
- [ ] **Step 3: Implement** the uid-based session in `lib/auth.js` per the Interfaces block. Keep the `mo_session` cookie name and base64url hmac. Parse `currentUser` by splitting on `.` into `[uid, exp, mac]`, recomputing the mac, constant-time compare, and checking `exp`.
- [ ] **Step 4: Run to verify it passes.** Expected: PASS.
- [ ] **Step 5: Commit** — `lib/auth.js test/auth.test.js`, `"feat: uid-bearing session cookies"`.

---

### Task 3: Sign-in route, auth gate, and owner gating

**Files:**
- Modify: `lib/app.js` (add `POST /api/signin`; change the `handleApi` gate; make demo issue a session; remove `POST /api/login`; add `profile` to `publicState`)
- Test: `test/signin.test.js` (create; use the existing fake Moodle via `connect`/client patterns in `test/moodle.test.js` and `test/hosted.test.js` as the model)

**Interfaces:**
- Consumes: `moodleUid`, `TAU_BASE` (Task 1); `sessionCookie`, `currentUser`, `clearCookie`, `sessionSecretReady` (Task 2); existing `decodeLaunchToken`, `MoodleClient` (`lib/moodle.js`), `getStore`, `syncNow`, `publicState`.
- Produces:
  - `route('POST', '/api/signin', handler, { public: true })` — body `{ token }`. Flow: `decodeLaunchToken(token)` → `new MoodleClient(TAU_BASE, creds.token).call('core_webservice_get_site_info')` → `uid = moodleUid(TAU_BASE, site.userid)` → **owner gate** → persist connection `{ baseUrl: TAU_BASE, token: creds.token, privateToken: creds.privateToken || null, demo: false }` via `getStore().update` (reset `moodle` if the base changed, as `connect` does) → `await syncNow()` → respond `publicState(...)` with `Set-Cookie: sessionCookie(uid, isHttps(req))`. On `OWNER_MOODLE_UID` unset, include `{ ownerUid: uid }` in the response so the owner can pin it.
  - Errors as `send(res, 400, { error, code })`: bad/garbage token → `code:'badtoken'`; `get_site_info` failure → `code:'tokeninvalid'`; non-owner uid → `code:'notowner'` (HTTP 403), and the store is left untouched; no `SESSION_SECRET` in hosted → `code:'noconfig'` (HTTP 500).
  - `publicState` gains `profile: s.moodle.user ? { uid: moodleUid(TAU_BASE, s.moodle.user.id), name: s.moodle.user.fullname, photoUrl: s.moodle.user.picture || null } : null`.
- Changed: `handleApi` gate becomes `if (!route.public && !currentUser(req)) return send(res, 401, { error: 'צריך להתחבר', code: 'auth' })`. Demo: `POST /api/connect {demo:true}` additionally sets `sessionCookie(moodleUid(DEMO_BASE, <demo userid>), isHttps(req))`. Remove `POST /api/login` and all `authEnabled`/`checkPassword`/`isSignedIn` references.

- [ ] **Step 1: Write the failing tests** (`test/signin.test.js`), driving the fake Moodle (set a demo/fake token the fake client accepts, as in `test/moodle.test.js`):

```js
// valid owner sign-in: with OWNER_MOODLE_UID set to the fake's uid, POST /api/signin{token}
//   -> 200, response.profile.name === 'נועם ישראלי', and a mo_session Set-Cookie is present.
// garbage token: POST /api/signin{token:'hello'} -> 400 code 'badtoken', no Set-Cookie.
// revoked token: fake get_site_info throws -> 400/err code 'tokeninvalid', no session, store unchanged.
// non-owner: OWNER_MOODLE_UID set to a different id -> 403 code 'notowner', store.connection unchanged.
// auth gate: GET a protected route (e.g. /api/state) with no cookie -> 401 code 'auth'; with the signed cookie -> 200.
// no secret hosted: with VERCEL set and SESSION_SECRET unset -> 500 code 'noconfig'.
```
Use the in-process handler the other hosted tests use (import `handleApi` or the route table the existing tests exercise); follow `test/hosted.test.js` for how a request/response pair is faked.

- [ ] **Step 2: Run to verify it fails.** Expected: FAIL.
- [ ] **Step 3: Implement** the route, gate, demo session, removals, and `publicState.profile` in `lib/app.js`. Reuse `connect()`'s store-update shape for seeding the connection; call the existing `syncNow()`.
- [ ] **Step 4: Run the full suite** — `npm test`. Expected: PASS (fix any now-broken single-user auth assertions in `test/hosted.test.js` to the new session model).
- [ ] **Step 5: Commit** — `lib/app.js test/signin.test.js test/hosted.test.js`, `"feat: Moodle-token sign-in route with owner gate"`.

---

### Task 4: Sign-in screen with guided copy

**Files:**
- Modify: `public/app.js` (replace the password login screen with the sign-in screen; wire `confirmed=1` launch, paste→`/api/signin`, `code:'auth'`/`'notowner'` handling, keep demo)
- Modify: `public/style.css` (sign-in screen + numbered guide panels), `public/mac.css` if the Mac width needs layout tweaks
- Verify: manual (no front-end test runner in this repo)

**Interfaces:**
- Consumes: `POST /api/signin` and demo `/api/connect` (Task 3); `APP_NAME`/`APP_NAME_TXT` (existing).
- Produces: a login route screen with (a) a primary "התחברות עם TAU" button opening `https://moodle.tau.ac.il/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=<rand>&urlscheme=moodleplus&confirmed=1` in a new tab; (b) a paste field + submit posting `{token}` to `/api/signin`; (c) numbered illustrated steps (drawn mockups, Hebrew captions) for: open login → sign in → the app-open page appears → long-press the link → copy → return → paste; (d) a "עיון בנתוני הדגמה" (demo) button; (e) inline errors mapped from the `code` values (`badtoken`/`tokeninvalid`/`notowner`).

- [ ] **Step 1: Build** the screen and styles. Replace the current password-form login markup/handler (around `public/app.js:166`/`:1918`) with the sign-in screen; map `/api/signin` error `code`s to Hebrew messages; keep the existing launch-link action but add `&confirmed=1`.
- [ ] **Step 2: Manual verify (desktop headless)** — serve `public/` with a throwaway demo store (the pattern already used this session: `DATA_DIR` to a scratch dir, `PORT`, demo connect) and screenshot `/#/login` at phone (500×900) and Mac (1280×820) widths in light and dark. Confirm: the guide panels read correctly in RTL, the paste field and buttons work, demo sign-in lands on Today.
- [ ] **Step 3: Verify the error path** — post a garbage token via the UI and confirm the `badtoken` message shows without a console error.
- [ ] **Step 4: Commit** — `public/app.js public/style.css public/mac.css`, `"feat: guided-copy Moodle sign-in screen"`.

---

### Task 5: Animated walkthrough

**Files:**
- Modify: `public/app.js` (the walkthrough element on the sign-in screen), `public/style.css` (animation)
- Verify: manual

**Interfaces:**
- Consumes: the sign-in screen (Task 4).
- Produces: a self-contained, looping CSS/SVG animation (no external media, no real screenshots) demonstrating the copy steps, inside the sign-in screen; honors `prefers-reduced-motion` (static final frame when reduced); correct in RTL and in both themes; follows the one blue-purple color world and tokens in `docs/ui.md`.

- [ ] **Step 1: Build** the animation (inline SVG + CSS keyframes, using the existing `--c0..c3`/`--ease-*` tokens; `@media (prefers-reduced-motion: reduce)` freezes it).
- [ ] **Step 2: Manual verify** — screenshot the sign-in screen (phone + Mac, light + dark) with motion on, and once with `--force-prefers-reduced-motion`, confirming the reduced state is a legible static frame and nothing overflows at 390px width.
- [ ] **Step 3: Commit** — `public/app.js public/style.css`, `"feat: animated sign-in walkthrough"`.

---

### Task 6: Real-phone verification + docs + owner report

**Files:**
- Modify: `docs/moodle-sync.md` (auth section: token-only sign-in, `confirmed=1`), `docs/main.md` (phase-1 state), `docs/deploy.md` (new `SESSION_SECRET`/`OWNER_MOODLE_UID`; removal of `APP_PASSWORD`), `docs/ui.md` (sign-in screen + walkthrough)
- Verify: manual, on a real phone with the owner's TAU account

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Owner real-phone test** — the owner opens the deployed (or `vercel dev`) sign-in screen on their phone, taps "התחברות עם TAU", signs in to TAU, and confirms the app-open page shows a **long-pressable link** that "Copy Link" captures; pasting it signs them in and their courses load. This is the spec's decide-after-the-test gate.
- [ ] **Step 2: Report the result to the owner** — if the phone copy works, Phase 1 is done and we proceed to Phase 2 on Fable 5.2. If it does not, stop and bring the owner the fallback choice (laptop-once vs. paid iPhone app) before any further UI work.
- [ ] **Step 3: Set the hosted secrets** — give the owner `!` commands to set `SESSION_SECRET` (random) and, after the owner's first sign-in reports it, `OWNER_MOODLE_UID`; note `APP_PASSWORD` can be removed. (Env writes/prod deploys are owner-run; see repo memory.)
- [ ] **Step 4: Update the docs** listed above to match what shipped (per the repo's living-docs rule), cross-linking the spec and this plan.
- [ ] **Step 5: Commit** — the docs, `"docs: phase-1 Moodle sign-in"`.

---

## Notes for the executor

- **No git in this repo** (`git rev-parse` fails): if so, do every task's work and verification but skip the `git commit` step, and say so in the task hand-back. Do not `git init` without asking the owner.
- **Front-end has no automated test runner**: Tasks 4–5 verify by serving `public/` against a throwaway demo store and screenshotting with headless Chrome (the method used earlier this session), not by unit tests.
- **Phase boundary:** this plan stops at the end of Task 6. Per-user storage, the migration claim, profiles UI, sync isolation, and per-user library booking are Phase 2 — a separate plan written after switching the session model to Fable 5.2.
