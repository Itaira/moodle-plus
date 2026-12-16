// Where a scan is kept: the shared scope "jobs" (the same mechanism as the group chat, lib/store.js), as gzipped JSON
// files. `snapshot` is the list everyone sees, `desc` the descriptions (only read when a job is opened), `lock` says a
// scan is running.
import zlib from 'node:zlib';

const scope = (store) => store.shared('jobs');
const pack = (value) => zlib.gzipSync(Buffer.from(JSON.stringify(value)));
/**
 * A stored file, or `fallback` when there is none (or it is damaged beyond reading). A read that FAILS is thrown: a
 * scan that took "the database did not answer" for "nothing stored" would write a fresh list over the real one.
 */
async function read(store, name, fallback) {
  const buf = await scope(store).getFile(name);
  if (!buf) return fallback;
  try { return JSON.parse(zlib.gunzipSync(buf).toString('utf8')); } catch { return fallback; }
}

export const loadSnapshot = async (store) => { const s = await read(store, 'snapshot', null); return s?.v === 1 && Array.isArray(s.jobs) ? s : null; };
export const loadDesc = (store) => read(store, 'desc', {});
export const saveDesc = (store, desc) => scope(store).putFile('desc', pack(desc));
export async function saveScan(store, { snapshot, desc }) {
  await saveDesc(store, desc);
  await scope(store).putFile('snapshot', pack(snapshot));
}

/**
 * Take the scan lock. False when another scan holds it and is younger than `ttlMs` (a scan that died does not block
 * forever). Read-then-write, so two requests in the same few milliseconds could both get it; the cost of that is one
 * wasted scan, the snapshot is still written whole.
 */
const LOCK_TTL_MS = 360000;
/** Is a scan running (a lock younger than `ttlMs`)? */
export async function isLocked(store, now, ttlMs = LOCK_TTL_MS) {
  const held = Number((await scope(store).getFile('lock'))?.toString('utf8'));
  return !!held && now - held < ttlMs;
}
export async function tryLock(store, now, ttlMs = LOCK_TTL_MS) {
  if (await isLocked(store, now, ttlMs)) return false;
  await scope(store).putFile('lock', Buffer.from(String(now)));
  return true;
}
export const unlock = (store) => scope(store).delFile('lock');
