// Whose data a request works on, and how the owner's data from the single-user days comes along (docs/multi-user.md).
//
// Before per-user storage the app kept ONE state (the store's root: mo:state / data/store.json). That data belongs to
// the owner. The first time the owner's id is seen (a sign-in, or simply a request carrying their still-valid
// cookie) it is COPIED into the owner's own scope. The claim:
//   * is armed only for OWNER_MOODLE_UID (unset: nobody claims, so the first visitor can never take the owner's data);
//   * never overwrites: the state is written with saveIfAbsent, so once the owner's scope exists it is left alone;
//   * never changes or deletes the old data, which stays where it was as a backup.

import { isUid } from './store.js';

/** The owner's user id from the server's environment, or null when it is unset or not a plain id. Spaces and a stray
 *  newline around it (easy to get when the value is piped into `vercel env add`) are ignored. */
export function ownerUid() {
  const v = (process.env.OWNER_MOODLE_UID || '').trim();
  return isUid(v) ? v : null;
}

const claims = new Map(); // uid -> Promise, so one process checks once and concurrent requests share the check
/** Tests only: forget what this process has already checked (like a fresh server process). */
export const _resetClaims = () => claims.clear();

/** Copy the single-user data into `uid`'s scope when that scope is still empty. True when the state was written. */
export async function claimLegacy(root, uid) {
  const mine = root.forUser(uid);
  if (await mine.exists() || !(await root.exists())) return false;
  const legacy = await root.load();
  // Files first, the state last: if this stops halfway the scope still counts as empty and the next request retries.
  for (const list of Object.values(legacy.user.uploads || {})) {
    for (const f of list || []) {
      if (!/^[\w-]{1,64}$/.test(f?.id || '')) continue;
      const buf = await root.getFile(f.id);
      if (buf) await mine.putFile(f.id, buf);
    }
  }
  const wrote = await mine.saveIfAbsent(legacy);
  await root.putUser(uid, { baseUrl: legacy.connection?.baseUrl || null, name: legacy.moodle.user?.fullname || null });
  return wrote;
}

/** The store of the signed-in person. For the owner it first makes sure the old single-user data has come along. */
export async function userStore(root, uid) {
  const mine = root.forUser(uid); // throws on an id that is not plain
  if (uid === ownerUid()) {
    // Remembered only once the owner's scope really exists: until then every request checks again, so data that
    // appears later (or a scope removed by hand, see the fallback in docs/multi-user.md) is still picked up.
    if (!claims.has(uid)) {
      claims.set(uid, (async () => {
        await claimLegacy(root, uid);
        if (!(await mine.exists())) claims.delete(uid);
      })().catch((e) => { claims.delete(uid); throw e; }));
    }
    await claims.get(uid);
  }
  return mine;
}
