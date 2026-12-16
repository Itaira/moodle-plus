// Where the jobs come from (lib/jobs/sources.js, lib/jobs/readers/techmap.js, docs/jobs.md).
import test from 'node:test';
import assert from 'node:assert/strict';
import { READERS } from '../lib/jobs/readers/index.js';
import { parseCsv, list as techmapList, LISTS } from '../lib/jobs/readers/techmap.js';
import { HAND, allSources, companyInfo, normCompany } from '../lib/jobs/sources.js';

test('parseCsv: quoted commas, doubled quotes, the byte-order mark, Hebrew', () => {
  const csv = '﻿"company","title","city"\n"Acme, Inc.","Engineer ""II""","תל אביב-יפו"\n"B","Line\nbreak","חיפה"\n';
  assert.deepEqual(parseCsv(csv), [{ company: 'Acme, Inc.', title: 'Engineer "II"', city: 'תל אביב-יפו' }, { company: 'B', title: 'Line\nbreak', city: 'חיפה' }]);
  assert.deepEqual(parseCsv(''), []);
});

const HEAD = '"company","category","size","title","level","city","url","updated"\n';
const row = (company, title, url, level = 'Engineer', city = 'חיפה') => `"${company}","Semiconductors","l","${title}","${level}","${city}","${url}","2026-11-15"\n`;
const tmFetch = (files) => async (url) => {
  const name = String(url).match(/\/jobs\/([a-z-]+)\.csv$/)?.[1];
  return name in files ? new Response(files[name]) : new Response(HEAD);
};
// techmap's "updated" column is the day techmap last saw the job, not the day it was posted, so `posted` stays unknown.
test('techmap: hardware rows as they are, other lists only when the title is ours; links cleaned', async () => {
  const fetch = tmFetch({
    hardware: HEAD + row('Smart Shooter', 'Board Design Engineer', 'https://il.linkedin.com/jobs/view/board-design-engineer-at-smart-shooter-4489?utm_source=techmap&utm_medium=csv&utm_campaign=github&utm_term=apply', 'Student'),
    software: HEAD + row('Claroty', 'Backend Developer', 'https://www.comeet.com/jobs/Claroty/F2.004/backend/58.479?utm_source=techmap') + row('Claroty', 'Embedded Software Engineer', 'https://www.comeet.com/jobs/Claroty/F2.004/embedded/58.480?utm_source=techmap&x=1'),
    qa: HEAD + row('Evil', 'Verification Engineer', 'javascript:alert(1)'),
  });
  const jobs = await techmapList({ id: 'techmap' }, { fetch, now: 0 });
  assert.deepEqual(jobs, [
    { key: 'https://il.linkedin.com/jobs/view/board-design-engineer-at-smart-shooter-4489', company: 'Smart Shooter', title: 'Board Design Engineer', location: 'חיפה', level: 'Student', posted: null, description: null,
      url: 'https://il.linkedin.com/jobs/view/board-design-engineer-at-smart-shooter-4489' },
    { key: 'https://www.comeet.com/jobs/Claroty/F2.004/embedded/58.480', company: 'Claroty', title: 'Embedded Software Engineer', location: 'חיפה', level: 'Engineer', posted: null, description: null,
      url: 'https://www.comeet.com/jobs/Claroty/F2.004/embedded/58.480?x=1' },
  ]);
  assert.ok(LISTS.includes('hardware') && !LISTS.includes('hr') && !LISTS.includes('sales'));
});
test('techmap: the same job in two lists is listed once; a missing hardware list is a failure', async () => {
  const u = 'https://www.comeet.com/jobs/a/1.1/x/2.2';
  const jobs = await techmapList({ id: 'techmap' }, { fetch: tmFetch({ hardware: HEAD + row('A', 'RF Engineer', u), qa: HEAD + row('A', 'RF Engineer', u) }), now: 0 });
  assert.equal(jobs.length, 1);
  await assert.rejects(techmapList({ id: 'techmap' }, { fetch: async () => new Response('Not found', { status: 404 }), now: 0 }), /HTTP 404/);
});
test('techmap: a list that fails to load fails the whole reading (its jobs must not look closed); a list that no longer exists is skipped', async () => {
  const ok = tmFetch({ hardware: HEAD + row('A', 'RF Engineer', 'https://www.comeet.com/jobs/a/1.1/x/2.2') });
  const flaky = async (url) => (/software\.csv$/.test(url) ? new Response('oops', { status: 503 }) : ok(url));
  await assert.rejects(techmapList({ id: 'techmap' }, { fetch: flaky, now: 0 }), /HTTP 503/);
  const gone = async (url) => (/support\.csv$/.test(url) ? new Response('Not found', { status: 404 }) : ok(url));
  assert.equal((await techmapList({ id: 'techmap' }, { fetch: gone, now: 0 })).length, 1);
});

test('sources: every source has a reader, ids are unique, the hand-listed employers come first', () => {
  const all = allSources();
  assert.equal(new Set(all.map((s) => s.id)).size, all.length);
  for (const s of all) assert.ok(READERS[s.kind]?.list, `reader for ${s.id} (${s.kind})`);
  assert.deepEqual(all.slice(0, HAND.length), HAND);
  assert.equal(all[HAND.length].kind, 'techmap'); // right after the big employers, so it is never the one cut when a scan runs out of time
  assert.ok(all.slice(HAND.length + 1).every((s) => s.generated === true) && all.slice(0, HAND.length + 1).every((s) => !s.generated));
  for (const id of ['nvidia', 'intel', 'marvell', 'amat', 'kla', 'cisco', 'amazon', 'microsoft', 'mobileye', 'renesas', 'apple', 'elbit', 'google', 'broadcom']) assert.ok(HAND.find((s) => s.id === id), id);
  assert.ok(all.filter((s) => s.kind === 'comeet').length > 100);
  assert.ok(all.find((s) => s.id === 'comeet:SolarEdge/71.00A' && s.company === 'SolarEdge Technologies'));
  for (const s of HAND) assert.ok(s.company && /^https:\/\//.test(s.site), `${s.id} has a name and a careers link`);
});
test('sources: a company listed by hand gets no second, generated source', () => {
  const hand = new Set(HAND.flatMap((s) => [s.company, ...(s.aliases || [])]).map(normCompany));
  for (const s of allSources().filter((x) => x.generated)) assert.equal(hand.has(normCompany(s.company)), false, s.id);
});

test('normCompany: spelling, suffixes and "Israel" do not make a different company', () => {
  assert.equal(normCompany('NVIDIA Israel Ltd.'), normCompany('Nvidia'));
  assert.equal(normCompany('Cisco Systems'), normCompany('Cisco'));
  assert.equal(normCompany('Annapurna Labs Ltd.'), normCompany('Annapurna Labs'));
  assert.notEqual(normCompany('Applied Materials'), normCompany('Applied Spectral Imaging'));
  assert.equal(normCompany('Labs'), 'labs');
  assert.equal(normCompany('אלביט מערכות'), 'אלביטמערכות');
});
test('companyInfo: our own logo file for hand-listed employers, techmap\'s for the rest, none when unknown', () => {
  const nvidia = HAND.find((s) => s.id === 'nvidia');
  assert.deepEqual(companyInfo('NVIDIA', nvidia), { logo: '/logos/nvidia.webp', site: nvidia.site });
  const solar = companyInfo('SolarEdge Technologies');
  assert.match(solar.logo, /^https:\/\/raw\.githubusercontent\.com\/mluggy\/techmap\/main\/logos\/solaredge[\w.-]+$/);
  assert.deepEqual(companyInfo('No Such Company Anywhere'), { logo: null, site: null });
  assert.equal(companyInfo('Annapurna Labs', HAND.find((s) => s.id === 'amazon')).logo, '/logos/amazon.webp');
});
