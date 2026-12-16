// Per-user store scopes and the users index (lib/store.js), on the local file store.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FileStore, emptyState, isUid } from '../lib/store.js';

const fresh = () => new FileStore(fs.mkdtempSync(path.join(os.tmpdir(), 'mo-store-')));
const A = 'aaaaaaaaaaaaaaaa';
const B = 'bbbbbbbbbbbbbbbb';

test('forUser: two users do not see each other\'s state', async () => {
  const root = fresh();
  const a = root.forUser(A);
  const b = root.forUser(B);
  await a.update((s) => { s.user.notes.x = 'A'; });
  assert.equal((await a.load()).user.notes.x, 'A');
  assert.equal((await b.load()).user.notes.x, undefined);
  assert.equal((await root.load()).user.notes.x, undefined);
  assert.equal(root.forUser(A), a, 'the same scope object for the same uid');
  assert.equal(a.kind, 'file');
  assert.equal(a.maxUpload, root.maxUpload);
});

test('forUser: files are scoped', async () => {
  const root = fresh();
  const buf = Buffer.from('summary');
  await root.forUser(A).putFile('f1', buf);
  assert.equal(await root.forUser(B).getFile('f1'), null);
  assert.equal(await root.getFile('f1'), null);
  assert.deepEqual(await root.forUser(A).getFile('f1'), buf);
  await root.forUser(A).delFile('f1');
  assert.equal(await root.forUser(A).getFile('f1'), null);
});

test('forUser: refuses ids that are not plain', () => {
  const root = fresh();
  for (const bad of ['../x', '', 'A', 'a'.repeat(33), undefined, null, 'a b', 'a/b', 'a.b']) {
    assert.equal(isUid(bad), false, String(bad));
    assert.throws(() => root.forUser(bad), /bad uid/, String(bad));
  }
  assert.equal(isUid(A), true);
  assert.equal(isUid('demo'), true);
});

test('exists / saveIfAbsent', async () => {
  const root = fresh();
  const a = root.forUser(A);
  assert.equal(await a.exists(), false);
  assert.equal(await root.exists(), false);
  const s1 = emptyState(); s1.user.notes.k = 'first';
  const s2 = emptyState(); s2.user.notes.k = 'second';
  assert.equal(await a.saveIfAbsent(s1), true);
  assert.equal(await a.exists(), true);
  assert.equal(await a.saveIfAbsent(s2), false);
  assert.equal((await a.load()).user.notes.k, 'first');
});

test('users index: putUser merges one entry', async () => {
  const root = fresh();
  assert.deepEqual(await root.users(), []);
  const first = await root.putUser(A, { baseUrl: 'https://moodle.tau.ac.il', name: 'נועם' });
  assert.equal(first.uid, A);
  assert.equal(typeof first.createdAt, 'number');
  await root.putUser(B, { name: 'מאיה' });
  await root.putUser(A, { hasLibrary: true });
  const all = (await root.users()).sort((x, y) => x.uid.localeCompare(y.uid));
  assert.equal(all.length, 2);
  assert.deepEqual(all[0], { uid: A, baseUrl: 'https://moodle.tau.ac.il', name: 'נועם', createdAt: first.createdAt, hasLibrary: true });
  assert.equal(all[1].name, 'מאיה');
  await assert.rejects(() => root.putUser('../x', {}), /bad uid/);
});

test('legacy root state is untouched by user writes', async () => {
  const root = fresh();
  await root.update((s) => { s.user.notes.legacy = 'old'; });
  const before = fs.readFileSync(path.join(root.dir, 'store.json'), 'utf8');
  await root.forUser(A).update((s) => { s.user.notes.x = 'A'; });
  await root.putUser(A, { name: 'x' });
  assert.equal(fs.readFileSync(path.join(root.dir, 'store.json'), 'utf8'), before);
});

// ---- a shared scope with an append-only log (the group chat, docs/social.md) ----
test('shared scope: a log of entries, listed in order, by range, newest first when limited', async () => {
  const root = fresh();
  const room = root.shared('chat');
  assert.equal(root.shared('chat'), room, 'the same object for the same name');
  assert.deepEqual(await room.logList(), []);
  for (const id of ['a1', 'a2', 'a3', 'a4', 'a5']) await room.logAdd(id, { id, n: id });
  assert.deepEqual((await room.logList()).map((m) => m.id), ['a1', 'a2', 'a3', 'a4', 'a5']);
  assert.deepEqual((await room.logList({ limit: 2 })).map((m) => m.id), ['a4', 'a5'], 'a limit keeps the newest');
  assert.deepEqual((await room.logList({ after: 'a3' })).map((m) => m.id), ['a4', 'a5']);
  assert.deepEqual((await room.logList({ before: 'a3' })).map((m) => m.id), ['a1', 'a2']);
  assert.deepEqual((await room.logList({ before: 'a5', limit: 2 })).map((m) => m.id), ['a3', 'a4']);
  assert.deepEqual(await room.logGet('a2'), { id: 'a2', n: 'a2' });
  assert.equal(await room.logGet('zz'), null);
  await room.logDel('a2');
  assert.equal(await room.logGet('a2'), null);
  assert.deepEqual(await root.shared('other').logList(), [], 'another shared scope is separate');
  assert.deepEqual(await root.load(), emptyState(), 'the single-user state is not involved');
});

test('shared scope: its files are its own', async () => {
  const root = fresh();
  await root.shared('chat').putFile('f1', Buffer.from('pic'));
  assert.equal((await root.shared('chat').getFile('f1')).toString(), 'pic');
  assert.equal(await root.getFile('f1'), null);
  assert.equal(await root.forUser(A).getFile('f1'), null);
  for (const bad of ['../x', '', 'A', undefined]) assert.throws(() => root.shared(bad), /bad name/);
});
