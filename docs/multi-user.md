# Multi-user: each person's own data (phase 2, 2026-11-12)

Back to [main](main.md). Design: [spec](superpowers/specs/2026-11-12-multi-user-moodle-design.md) ·
plans: [phase 1 sign-in](superpowers/plans/2026-11-12-moodle-signin-phase1.md), [phase 2](superpowers/plans/2026-11-12-per-user-phase2.md).

**Status:** merged to `main` and **deployed to production on 2026-11-12** (121 tests; independently reviewed). `LIBRARY_ENC_KEY`
is set. Hosted checks after the deploy: signed-out API calls answer 401, sign-in without the `x-mo` header 403, demo 403.
**Confirmed by the owner the same day:** after the deploy the app opened with all their old data (the claim ran on the
real Neon database).

Anyone with a TAU Moodle account can sign in (the spec's "open link"). Each person gets their own courses, plans,
timetable, notes, files, sync, and optionally their own library booking. Nobody can see or change anyone else's.

## Who you are

`uid = moodleUid(TAU_BASE, moodleUserId)` (16 hex chars, `lib/identity.js`), carried in the signed session cookie
([deploy.md](deploy.md)). There is no separate Moodle+ account. A uid is only ever `[a-z0-9]{1,32}` (`isUid`); anything
else in a cookie is a 401, and the store refuses it, so a uid can safely be part of a key or a folder name.

## Where data lives (`lib/store.js`)

`store.forUser(uid)` returns a store with the same interface (`load / save / update / putFile / getFile / delFile`,
plus `exists` and `saveIfAbsent`) that reads and writes only that person's state and files.

| | state | files | users index |
|---|---|---|---|
| Neon / Upstash, per user | `mo:user:<uid>:state` | `mo:user:<uid>:file:<id>` | Neon: one row per user `mo:users:<uid>`; Upstash: hash `mo:users` |
| Local files, per user | `data/users/<uid>/store.json` | `data/users/<uid>/uploads/<id>` | `data/users.json` |
| Old single-user data (the root) | `mo:state` / `data/store.json` | `mo:file:<id>` / `data/uploads/` | |

* **Users index:** `{ uid, baseUrl, name, createdAt, hasLibrary }`, one entry per person, written one entry at a time
  (`putUser`), so two people signing up at once cannot drop each other. No secrets in it. The crons walk it.
* **Each person's state** has the same shape as before (`connection`, `moodle`, `user`, `gmail`), plus `libraryCred`.

## How a request finds its data (`lib/app.js`, `lib/users.js`)

`handleApi` reads the uid from the cookie and gives every non-public handler `ctx = { uid, store }`, where `store` is
`userStore(root, uid)`. Handlers use only `ctx.store`. `getStore()` (the root) is used only for the users index, the
crons, and the public routes, which first establish whose data they act on (sign-in: the validated Moodle identity;
Gmail callback: the uid inside the one-time `state`, proven by its secret half; crons: the index).

## The owner's old data (the claim)

Before this, the app had one state. It belongs to the owner. `userStore` copies it into the owner's scope the first time
the owner's uid is seen, whether that is a sign-in or just a request with the owner's still-valid cookie (so the
owner does not have to sign in again after the upgrade):

* armed **only** for `OWNER_MOODLE_UID`. Unset: nobody claims (the first visitor can never take the owner's data);
* uploaded files are copied first, then the state, written with `saveIfAbsent` (`insert … on conflict do nothing` /
  `SET NX` / hard link), so it **never overwrites** an existing per-user state, even if two server instances race;
* the old data is **never changed or deleted**. It stays where it was as a backup;
* remembered per server process only once the owner's scope exists; until then every request checks again
  (`userStore` / `claimLegacy` in `lib/users.js`). `ownerUid()` trims the variable, so a stray newline does not disarm it.

**The one way to get this wrong:** the claim only fills an **empty** scope. If the owner uses the app while
`OWNER_MOODLE_UID` is unset or wrong, they get a new empty account like any other person, and that account then blocks
the claim (it is never overwritten). So the variable must be right **before** the deploy. It was set and confirmed by
a real sign-in on 2026-11-12.

**Manual fallback** (if the owner's app ever opens empty after the upgrade). Nothing is lost: the old data is still
under `mo:state`.
1. Compare `OWNER_MOODLE_UID` in Vercel with the id in the profile sheet / Settings → Moodle connection. Do not keep
   using the app meanwhile.
2. Remove the empty account that was created by mistake: in Neon, `delete from mo_kv where k = 'mo:user:<uid>:state'`
   (Upstash: `DEL mo:user:<uid>:state`; locally: delete the folder `data/users/<uid>/`).
3. Fix the variable if needed and **redeploy** (a running server instance may still remember the account existed;
   a deploy starts fresh ones). Open the app: the claim runs.

**Running locally:** old local data (`data/store.json`) is claimed the same way, so start with
`OWNER_MOODLE_UID=<your id> npm start` if you want it; otherwise a local sign-in starts fresh from Moodle.

## Sync

One running sync per person (`syncNow(uid, store)`, a map of promises), so people never wait for or bleed into each
other. `syncDueUsers()` (the daily Vercel cron `/api/cron/sync`, and the 15-minute timer in `server.js`) walks the
index plus the owner, three people at a time, and syncs whoever has a connection, `autoSyncHours > 0`, and data older
than that. It starts nobody new after 90 s (the function limit is 120 s); the rest sync when they open the app.

## Library booking

Each person's own library login, sealed: see [library.md](library.md) "Whose login". One hourly call books for
everyone, the owner first and alone.

## Gmail

Dormant, and the owner's only: `gmail.configured` is true, and `/api/gmail/connect` and its public callback work, only
for `OWNER_MOODLE_UID`. The callback cannot prove which browser started a flow, so it must not be something one person
can aim at another.

## Demo

Local runs only (hosted: 403 `nodemo`). It lives in the scope `demo`, with a session for the uid `demo`. It is not in the
users index, so no cron visits it, and it cannot save a library login.

## Environment variables this adds or changes

| Name | Meaning now |
|---|---|
| `OWNER_MOODLE_UID` | Who the owner is: the only id that claims the old single-user data, the only id the server's `LIBRARY_USER` / `LIBRARY_PASSWORD` count for, and the person booked first by the hourly run. **It no longer limits who can sign in.** |
| `LIBRARY_ENC_KEY` | **New.** Random text, 32+ characters. Seals each person's library password (AES-256-GCM, `lib/secretbox.js`). Without it nobody can save a library login (the owner's env login still works). Changing it makes saved passwords unreadable: people are asked to enter them again. |
| `SESSION_SECRET` | unchanged (required on Vercel) |

## Known limits

* `process.env.TZ` is set per request from the person's time zone. Everyone is at TAU, so one zone; people in different
  zones on one server instance could see each other's zone applied for a moment.
* There is no "delete my account" yet and no admin screen. Removing someone means deleting their rows in `mo_kv`.
* The Moodle photo in the profile control is fetched through `/api/me/photo`; it has not been seen against the real TAU
  Moodle yet. If TAU refuses it, the avatar shows the person's initials.

## Rollout (owner; steps 0–2 done 2026-11-12)

0. `vercel env ls production` shows `OWNER_MOODLE_UID` and `SESSION_SECRET` (done 2026-11-12). Do not remove them.
1. Merge `phase2-per-user` into `main`.
2. Set the new secret (random, never typed in chat), then deploy:
   ```bash
   openssl rand -hex 32 | tr -d '\n' | vercel env add LIBRARY_ENC_KEY production
   npm test && vercel deploy --prod
   ```
3. Open the app **without signing out first**: your data, timetable, exams, notes and files should all be there
   (that is the claim working). Check the profile row above Settings (Mac) / the circle in the top pill (phone).
4. `curl -H "Authorization: Bearer $LIBRARY_CRON_SECRET" 'https://moodle-organizer.vercel.app/api/cron/library?probe=1'`
   should still answer `{"reach":true,"login":true}`.
5. Only then share the link. A friend signs in with their own TAU Moodle and sees an empty app that fills from
   their Moodle; they add their own library login on the חדרי לימוד screen if they want booking.
