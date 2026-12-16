// userStore and the owner's claim of the single-user data from before (lib/users.js).
import test, { beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileStore, emptyState } from '../lib/store.js';
import { userStore, claimLegacy, _resetClaims } from '../lib/users.js';

const OWNER = 'aaaaaaaaaaaaaaaa';
const OTHER = 'bbbbbbbbbbbbbbbb';
const fresh = () => new FileStore(fs.mkdtempSync(path.join(os.tmpdir(), 'mo-users-')));
async function withLegacy() {
  const root = fresh();
  await root.putFile('f1', Buffer.from('my summary'));
  await root.update((s) => {
    s.connection = { baseUrl: 'https://moodle.tau.ac.il', token: 't'.repeat(32), privateToken: null, demo: false };
    s.moodle.user = { id: 7, fullname: 'נועם ישראלי' };
    s.user.notes[1] = 'legacy note';
    s.user.uploads[1] = [{ id: 'f1', name: 'a.pdf', size: 10, time: 1, type: 'application/pdf' }];
  });
  return root;
}
beforeEach(() => { _resetClaims(); process.env.OWNER_MOODLE_UID = OWNER; });

test('owner claims the legacy blob, files included', async () => {
  const root = await withLegacy();
  const legacyBefore = fs.readFileSync(path.join(root.dir, 'store.json'), 'utf8');
  const mine = await userStore(root, OWNER);
  assert.deepEqual(await mine.load(), await root.load());
  assert.equal((await mine.getFile('f1')).toString(), 'my summary');
  assert.equal(fs.readFileSync(path.join(root.dir, 'store.json'), 'utf8'), legacyBefore, 'legacy is copied, never changed');
  assert.equal((await root.getFile('f1')).toString(), 'my summary');
  const idx = await root.users();
  assert.equal(idx.length, 1);
  assert.equal(idx[0].uid, OWNER);
  assert.equal(idx[0].name, 'נועם ישראלי');
  assert.equal(idx[0].baseUrl, 'https://moodle.tau.ac.il');
});

test('a non-owner never claims', async () => {
  const root = await withLegacy();
  const theirs = await userStore(root, OTHER);
  assert.deepEqual(await theirs.load(), emptyState());
  assert.equal(await theirs.exists(), false);
  assert.deepEqual(await root.users(), []);
});

test('no OWNER_MOODLE_UID: nobody claims', async () => {
  delete process.env.OWNER_MOODLE_UID;
  const root = await withLegacy();
  assert.equal(await (await userStore(root, OWNER)).exists(), false);
});

test('the claim never overwrites', async () => {
  const root = await withLegacy();
  await root.forUser(OWNER).update((s) => { s.user.notes[1] = 'newer'; });
  assert.equal(await claimLegacy(root, OWNER), false);
  assert.equal((await (await userStore(root, OWNER)).load()).user.notes[1], 'newer');
});

test('the claim runs once', async () => {
  const root = await withLegacy();
  const mine = await userStore(root, OWNER);
  await mine.update((s) => { s.user.notes[1] = 'edited after the claim'; });
  _resetClaims(); // even a new server process must not claim again
  assert.equal((await (await userStore(root, OWNER)).load()).user.notes[1], 'edited after the claim');
});

test('nothing to claim: the owner simply starts empty', async () => {
  const root = fresh();
  const mine = await userStore(root, OWNER);
  assert.equal(await mine.exists(), false);
  assert.equal(await claimLegacy(root, OWNER), false);
});

test('a bad uid is refused', async () => {
  await assert.rejects(() => userStore(fresh(), '../x'), /bad uid/);
});

test('the owner id tolerates stray whitespace from the environment', async () => {
  process.env.OWNER_MOODLE_UID = ` ${OWNER}\n`;
  const root = await withLegacy();
  assert.equal((await (await userStore(root, OWNER)).load()).user.notes[1], 'legacy note');
});

test('while the owner has no data yet the check is repeated, so data that appears later is still claimed', async () => {
  const root = fresh();
  assert.equal(await (await userStore(root, OWNER)).exists(), false); // nothing to claim yet; same server process from here on
  await root.update((s) => { s.user.notes[1] = 'arrived later'; });
  assert.equal((await (await userStore(root, OWNER)).load()).user.notes[1], 'arrived later');
});
