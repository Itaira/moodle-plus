// One scan of every source and how it is merged with the last one (lib/jobs/scan.js), and where the result is kept
// (lib/jobs/storage.js). The readers here are plain functions, so each rule is tested on its own. docs/jobs.md.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runScan, jobId } from '../lib/jobs/scan.js';
import { loadSnapshot, loadDesc, saveScan, saveDesc, tryLock, unlock } from '../lib/jobs/storage.js';
import zlib from 'node:zlib';
import { FileStore } from '../lib/store.js';

const DAY = 86400000;
const T0 = Date.UTC(2026, 10, 15, 3);
const raw = (key, over = {}) => ({ key, title: `RF Engineer ${key}`, location: 'Haifa, Israel', url: `https://jobs.example/${key}`, posted: null, description: `Design antennas ${key}. B.Sc. in Electrical Engineering.`, level: null, ...over });
const ACME = { id: 'acme', kind: 'a', company: 'Acme' };
/** Run a scan over stub readers: `lists` maps a reader kind to its jobs, a function, or an Error to throw. */
async function scan(lists, { prev = null, sources, now = T0, details = {}, ...opts } = {}) {
  const readers = Object.fromEntries(Object.entries(lists).map(([kind, v]) => [kind, {
    list: async (...a) => { const out = typeof v === 'function' ? await v(...a) : v; if (out instanceof Error) throw out; return out; },
    ...(details[kind] ? { detail: details[kind] } : {}),
  }]));
  sources ||= Object.keys(lists).map((kind) => (kind === 'a' ? ACME : { id: kind, kind, company: kind === 'techmap' ? null : `Co ${kind}` }));
  return runScan({ prev: prev?.snapshot || null, prevDesc: prev?.desc || {}, sources, readers, fetch: null, now, ...opts });
}
const titles = (r) => r.snapshot.jobs.map((j) => j.title).sort();

test('a job is built from what the source said: field, level, town, snippet, description kept aside', async () => {
  const r = await scan({ a: [raw('1', { title: 'Senior RF Engineer', posted: T0 - DAY, ref: 'r1' })] });
  const [j] = r.snapshot.jobs;
  assert.deepEqual(j, { id: jobId('acme', '1'), src: 'acme', company: 'Acme', title: 'Senior RF Engineer', loc: 'Haifa, Israel', city: 'חיפה', area: 'haifa', level: 'senior', fields: ['rf'],
    posted: T0 - DAY, firstSeen: T0, lastSeen: T0, url: 'https://jobs.example/1', snippet: 'Design antennas 1. B.Sc. in Electrical Engineering.', hasDesc: true, ref: 'r1', baseline: true });
  assert.equal(r.desc[j.id], 'Design antennas 1. B.Sc. in Electrical Engineering.');
  assert.equal(r.snapshot.scannedAt, T0);
  assert.deepEqual(r.snapshot.sources.acme, { ok: true, count: 1, raw: 1, error: null, at: T0, lastOk: T0 });
  assert.deepEqual(r.snapshot.companies, { Acme: { logo: null, site: null } });
  assert.match(jobId('acme', '1'), /^[0-9a-f]{16}$/);
});

test('a source that knows the region but not the town can say so', async () => {
  const r = await scan({ a: [raw('1', { location: 'צפון, ישראל', area: 'north' }), raw('2', { location: 'Israel', area: 'nonsense' })] });
  assert.deepEqual(r.snapshot.jobs.map((j) => [j.city, j.area]), [['', 'north'], ['', 'other']]);
});

test('a long description gives a 200-character snippet', async () => {
  const r = await scan({ a: [raw('1', { description: 'x'.repeat(500) })] });
  assert.equal(r.snapshot.jobs[0].snippet.length, 200);
});

test('jobs outside Israel, other professions, and unsafe links never get in', async () => {
  const r = await scan({ a: [raw('1'), raw('2', { location: 'Austin, TX' }), raw('3', { title: 'Account Executive' }), raw('4', { url: 'javascript:alert(1)' }), raw('5', { title: 'Software Engineer', description: 'B.Sc. in Computer Science' })] });
  assert.deepEqual(titles(r), ['RF Engineer 1']);
  assert.equal(r.snapshot.sources.acme.raw, 5);
});

test('a job seen again keeps the day it was first seen; one that is gone from a working source is removed', async () => {
  const first = await scan({ a: [raw('1'), raw('2')] });
  const second = await scan({ a: [raw('2'), raw('3')] }, { prev: first, now: T0 + DAY });
  const by = Object.fromEntries(second.snapshot.jobs.map((j) => [j.title, j]));
  assert.deepEqual(Object.keys(by).sort(), ['RF Engineer 2', 'RF Engineer 3']);
  assert.equal(by['RF Engineer 2'].firstSeen, T0);
  assert.equal(by['RF Engineer 2'].lastSeen, T0 + DAY);
  assert.equal(by['RF Engineer 3'].firstSeen, T0 + DAY);
  assert.equal(Object.keys(second.desc).length, 2); // the removed job's text went with it
});

test('a posting date, once known, does not drift from scan to scan', async () => {
  // Workday only says "Posted 3 Days Ago", which we turn into a time from the moment of the scan.
  const first = await scan({ a: [raw('1', { posted: T0 - 3 * DAY })] });
  const second = await scan({ a: [raw('1', { posted: T0 - 3 * DAY + 5 * 3600000 })] }, { prev: first, now: T0 + 5 * 3600000 });
  assert.equal(second.snapshot.jobs[0].posted, T0 - 3 * DAY);
  const late = await scan({ a: [raw('2', { posted: null })] }, { prev: null });
  const dated = await scan({ a: [raw('2', { posted: T0 - DAY })] }, { prev: late, now: T0 + DAY });
  assert.equal(dated.snapshot.jobs[0].posted, T0 - DAY); // unknown before, known now
});

test('what a source lists the first time we read it is its baseline, not news; later arrivals are news', async () => {
  const first = await scan({ a: [raw('1')] });
  assert.equal(first.snapshot.jobs[0].baseline, true);
  const second = await scan({ a: [raw('1'), raw('2')] }, { prev: first, now: T0 + DAY });
  assert.deepEqual(second.snapshot.jobs.map((j) => [j.title, j.baseline === true]), [['RF Engineer 1', true], ['RF Engineer 2', false]]);
  // a source that only failed so far is still on its first reading when it finally answers
  const failed = await scan({ a: new Error('down') });
  const then = await scan({ a: [raw('1')] }, { prev: failed, now: T0 + DAY });
  assert.equal(then.snapshot.jobs[0].baseline, true);
});

test('a source that fails keeps its jobs for three days, then they go', async () => {
  const first = await scan({ a: [raw('1'), raw('2')] });
  const day2 = await scan({ a: new Error('HTTP 503 x.example') }, { prev: first, now: T0 + 2 * DAY });
  assert.deepEqual(titles(day2), ['RF Engineer 1', 'RF Engineer 2']);
  assert.deepEqual(day2.snapshot.sources.acme, { ok: false, count: 2, raw: 2, error: 'HTTP 503 x.example', at: T0 + 2 * DAY, lastOk: T0 });
  assert.equal(day2.snapshot.jobs[0].lastSeen, T0); // not seen today
  assert.equal(Object.keys(day2.desc).length, 2);
  const day4 = await scan({ a: new Error('HTTP 503 x.example') }, { prev: day2, now: T0 + 4 * DAY });
  assert.deepEqual(titles(day4), []);
  assert.equal(day4.snapshot.sources.acme.ok, false);
  assert.equal(day4.snapshot.sources.acme.lastOk, T0);
});

test('a source that never answered has nothing to keep', async () => {
  const r = await scan({ a: new Error('boom') });
  assert.deepEqual(r.snapshot.jobs, []);
  assert.deepEqual(r.snapshot.sources.acme, { ok: false, count: 0, raw: 0, error: 'boom', at: T0, lastOk: null });
});

test('a source that listed five or more and now lists nothing is treated as failed, not as empty', async () => {
  const six = Array.from({ length: 6 }, (_, i) => raw(String(i)));
  const first = await scan({ a: six });
  const second = await scan({ a: [] }, { prev: first, now: T0 + DAY });
  assert.equal(second.snapshot.jobs.length, 6);
  assert.equal(second.snapshot.sources.acme.ok, false);
  assert.match(second.snapshot.sources.acme.error, /nothing/);
  // a small source really can become empty
  const small = await scan({ a: [raw('1'), raw('2')] });
  const empty = await scan({ a: [] }, { prev: small, now: T0 + DAY });
  assert.deepEqual(empty.snapshot.jobs, []);
  assert.equal(empty.snapshot.sources.acme.ok, true);
});

test('a slow source is cut off and counts as failed', async () => {
  const r = await scan({ a: () => new Promise(() => {}) }, { listTimeoutMs: 20 });
  assert.equal(r.snapshot.sources.acme.ok, false);
  assert.match(r.snapshot.sources.acme.error, /timed out/);
});

test('techmap rows are dropped for a company we read ourselves, under any of its names', async () => {
  const sources = [{ id: 'nvidia', kind: 'a', company: 'NVIDIA', techmap: 'Nvidia', aliases: ['Mellanox'] }, { id: 'amazon', kind: 'b', company: 'Amazon', aliases: ['Annapurna Labs'] }, { id: 'techmap', kind: 'techmap', company: null }];
  const tm = (company, key) => raw(key, { company, description: null, title: `Chip Design Engineer ${key}` });
  const r = await scan({ a: [raw('n1')], b: [raw('a1', { company: 'Annapurna Labs' })], techmap: [tm('Nvidia', 't1'), tm('Mellanox', 't2'), tm('NVIDIA Israel Ltd.', 't3'), tm('Annapurna Labs Ltd.', 't4'), tm('Amazon', 't5'), tm('Smart Shooter', 't6')] }, { sources });
  assert.deepEqual(r.snapshot.jobs.map((j) => [j.src, j.company]).sort(), [['amazon', 'Annapurna Labs'], ['nvidia', 'NVIDIA'], ['techmap', 'Smart Shooter']]);
  assert.equal(r.snapshot.sources.techmap.count, 1);
});

test('techmap rows stay for a company whose own site failed and has nothing kept', async () => {
  const sources = [{ id: 'nvidia', kind: 'a', company: 'NVIDIA', techmap: 'Nvidia' }, { id: 'techmap', kind: 'techmap', company: null }];
  const r = await scan({ a: new Error('down'), techmap: [raw('t1', { company: 'Nvidia', description: null })] }, { sources });
  assert.deepEqual(r.snapshot.jobs.map((j) => j.src), ['techmap']);
});

test('the same job from two direct sources is shown once, the one with a description', async () => {
  const sources = [{ id: 's1', kind: 'a', company: 'Acme' }, { id: 's2', kind: 'b', company: 'ACME Ltd.' }];
  const r = await scan({ a: [raw('1', { title: 'RF Engineer', description: null })], b: [raw('9', { title: 'RF  engineer', description: 'Full text. Electrical Engineering.' })] }, { sources });
  assert.deepEqual(r.snapshot.jobs.map((j) => [j.src, j.hasDesc]), [['s2', true]]);
});

test('descriptions that need a second request: new jobs only, within the time budget, picked up by the next scan', async () => {
  let calls = [];
  const detail = async (source, job) => { calls.push(job.ref); return { description: `Analog circuits for ${job.ref}. PLL design.`, location: 'Israel, Yokneam · Israel, Tel Aviv', posted: T0 - 5 * DAY }; };
  const list = [raw('1', { description: null, ref: 'ref-1', title: 'Hardware Engineer' }), raw('2', { description: null, ref: 'ref-2', title: 'Hardware Engineer II' })];
  const none = await scan({ a: list }, { details: { a: detail }, budgetMs: 0 });
  assert.deepEqual(calls, []);
  assert.deepEqual(none.snapshot.jobs.map((j) => [j.hasDesc, j.snippet]), [[false, ''], [false, '']]);
  const filled = await scan({ a: list }, { prev: none, details: { a: detail }, now: T0 + DAY });
  assert.deepEqual(calls.sort(), ['ref-1', 'ref-2']);
  const [j] = filled.snapshot.jobs;
  assert.equal(j.hasDesc, true);
  assert.equal(j.snippet, 'Analog circuits for ref-1. PLL design.');
  assert.deepEqual(j.fields, ['board']); // the title still decides the field
  assert.equal(j.loc, 'Israel, Yokneam · Israel, Tel Aviv');
  assert.equal(j.city, 'יקנעם');
  assert.equal(j.posted, T0 - 5 * DAY);
  assert.equal(j.firstSeen, T0);
  calls = [];
  const third = await scan({ a: list }, { prev: filled, details: { a: detail }, now: T0 + 2 * DAY });
  assert.deepEqual(calls, []); // already stored
  assert.equal(third.snapshot.jobs[0].loc, 'Israel, Yokneam · Israel, Tel Aviv'); // the fuller location the job page gave is not lost
  assert.equal(third.snapshot.jobs[0].city, 'יקנעם');
});

test('a title that is not ours is never asked for its description; a failing description request is not fatal', async () => {
  const calls = [];
  const detail = async (s, job) => { calls.push(job.ref); if (job.ref === '2') throw new Error('HTTP 429'); return { description: 'Text' }; };
  const r = await scan({ a: [raw('1', { description: null, ref: '1' }), raw('2', { description: null, ref: '2' }), raw('3', { description: null, ref: '3', title: 'Software Engineer' })] }, { details: { a: detail } });
  assert.deepEqual(calls.sort(), ['1', '2']);
  assert.deepEqual(r.snapshot.jobs.map((j) => [j.title, j.hasDesc]), [['RF Engineer 1', true], ['RF Engineer 2', false]]);
});

test('a scan that runs out of time stops starting sources; the ones left keep what they had', async () => {
  const sources = [{ id: 's1', kind: 'a', company: 'One' }, { id: 's2', kind: 'b', company: 'Two' }];
  const first = await scan({ a: [raw('1')], b: [raw('2')] }, { sources });
  let t = 0;
  const calls = [];
  const lists = { a: () => { calls.push('a'); t += 200000; return [raw('1')]; }, b: () => { calls.push('b'); return []; } };
  const second = await scan(lists, { sources, prev: first, now: T0 + DAY, concurrency: 1, clock: () => t, listBudgetMs: 170000 });
  assert.deepEqual(calls, ['a']);
  assert.equal(second.snapshot.sources.s2.ok, false);
  assert.match(second.snapshot.sources.s2.error, /out of time/);
  assert.deepEqual(titles(second), ['RF Engineer 1', 'RF Engineer 2']);
});

test('techmap rows stay hidden while a company\'s own source is only having a bad day', async () => {
  const sources = [{ id: 'board', kind: 'a', company: 'Acme' }, { id: 'techmap', kind: 'techmap', company: null }];
  const tm = [raw('t1', { company: 'Acme', description: null })];
  const first = await scan({ a: [raw('x', { title: 'Account Executive' })], techmap: tm }, { sources }); // answered, nothing of ours
  assert.deepEqual(first.snapshot.jobs, []);
  const bad = await scan({ a: new Error('HTTP 503'), techmap: tm }, { sources, prev: first, now: T0 + DAY });
  assert.deepEqual(bad.snapshot.jobs, []);
  const gone = await scan({ a: new Error('HTTP 503'), techmap: tm }, { sources, prev: bad, now: T0 + 4 * DAY });
  assert.deepEqual(gone.snapshot.jobs.map((j) => j.src), ['techmap']); // after three days techmap is the truth again
});

test('when no source answers at all, the list keeps the time of its last real scan', async () => {
  const first = await scan({ a: [raw('1')] });
  const dark = await scan({ a: new Error('offline') }, { prev: first, now: T0 + DAY });
  assert.equal(dark.snapshot.scannedAt, T0);
  assert.deepEqual(titles(dark), ['RF Engineer 1']);
  assert.equal((await scan({ a: new Error('offline') })).snapshot.scannedAt, T0); // nothing before: this attempt is all there is
});

test('storage: a read that fails is an error, never "nothing stored"; a damaged file is nothing stored', async () => {
  const broken = { shared: () => ({ getFile: async () => { throw new Error('db down'); } }) };
  await assert.rejects(loadSnapshot(broken), /db down/);
  await assert.rejects(loadDesc(broken), /db down/);
  const damaged = { shared: () => ({ getFile: async () => Buffer.from('not gzip') }) };
  assert.equal(await loadSnapshot(damaged), null);
  const wrong = { shared: () => ({ getFile: async () => zlib.gzipSync(Buffer.from('{"v":7}')) }) };
  assert.equal(await loadSnapshot(wrong), null);
});

test('two openings with one title at one source are two jobs', async () => {
  const r = await scan({ a: [raw('1', { title: 'RF Engineer' }), raw('2', { title: 'RF Engineer' })] });
  assert.equal(r.snapshot.jobs.length, 2);
});

test('storage: a scan is saved and read back; the lock holds until it is released or expires', async () => {
  const store = new FileStore(fs.mkdtempSync(path.join(os.tmpdir(), 'mo-jobs-')));
  assert.equal(await loadSnapshot(store), null);
  assert.deepEqual(await loadDesc(store), {});
  const r = await scan({ a: [raw('1')] });
  await saveScan(store, r);
  assert.deepEqual(await loadSnapshot(store), r.snapshot);
  assert.deepEqual(await loadDesc(store), r.desc);
  await saveDesc(store, { ...r.desc, extra: 'more' });
  assert.equal((await loadDesc(store)).extra, 'more');
  assert.equal(await tryLock(store, T0), true);
  assert.equal(await tryLock(store, T0 + 1000), false);
  assert.equal(await tryLock(store, T0 + 360001), true); // a scan that died does not block forever
  await unlock(store);
  assert.equal(await tryLock(store, T0 + 360002), true);
});
