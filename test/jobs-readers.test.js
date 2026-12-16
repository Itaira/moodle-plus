// The readers behind the משרות screen (lib/jobs/readers/*, docs/jobs.md). Each one is given a fake `fetch` that
// answers with what the real site answered when it was recorded (shapes checked live on 2026-11-15), so no test
// touches the network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { safeUrl, textOf, relDate, getJson } from '../lib/jobs/http.js';
import * as workday from '../lib/jobs/readers/workday.js';

const FIX = new URL('./fixtures/jobs/', import.meta.url);
export const fixture = (name) => fs.readFileSync(new URL(name, FIX), 'utf8');
const NOW = Date.UTC(2026, 10, 15, 12);
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const text = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html' } });
/** A fetch that records every call and answers from `route(url, init)`. */
function fake(route) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init, body: init.body ? JSON.parse(init.body) : null });
    const out = await route(String(url), init, calls.length);
    if (out === undefined) throw new Error(`unexpected request ${url}`);
    return out;
  };
  return Object.assign(fn, { calls });
}

// ---- toolkit ----
test('safeUrl: only http and https links survive', () => {
  assert.equal(safeUrl('https://example.com/job/1'), 'https://example.com/job/1');
  assert.equal(safeUrl('http://example.com/a b'), 'http://example.com/a%20b');
  for (const bad of ['javascript:alert(1)', 'data:text/html,<script>1</script>', 'JaVaScRiPt:alert(1)', '//evil.example', '/relative', '', null, 'ftp://x']) assert.equal(safeUrl(bad), null, String(bad));
});

test('textOf: HTML becomes plain text, scripts are dropped, long text is cut', () => {
  assert.equal(textOf('<script>alert(1)</script><p>Design chips</p>'), 'Design chips');
  assert.equal(textOf('<ul><li>One</li><li>Two &amp; three</li></ul>'), '• One\n• Two & three');
  assert.equal(textOf('<p>x</p>'.repeat(10000)).length <= 12000, true);
  assert.equal(textOf(null), '');
});

test('relDate: Workday\'s "Posted … Ago" becomes a time, "30+" is unknown', () => {
  const day = 86400000;
  assert.equal(relDate('Posted Today', NOW), NOW);
  assert.equal(relDate('Posted Yesterday', NOW), NOW - day);
  assert.equal(relDate('Posted 14 Days Ago', NOW), NOW - 14 * day);
  assert.equal(relDate('Posted 30+ Days Ago', NOW), null);
  assert.equal(relDate('', NOW), null);
});

test('getJson: a refused request is an error that names the status', async () => {
  await assert.rejects(getJson(fake(() => json({ message: 'no' }, 403)), 'https://x.example/a'), /HTTP 403/);
});

// ---- Workday ----
const WD = { id: 'nvidia', kind: 'workday', company: 'NVIDIA', host: 'nvidia.wd5', tenant: 'nvidia', wdSite: 'NVIDIAExternalCareerSite' };
const IL = '2fcb99c455831013ea52bbe14cf9326c';
const wdFacets = [
  { facetParameter: 'jobFamilyGroup', descriptor: 'Job Category', values: [{ descriptor: 'Engineering', id: 'e1', count: 1700 }] },
  { facetParameter: 'locationMainGroup', values: [
    { facetParameter: 'locationHierarchy1', descriptor: 'Locations', values: [{ descriptor: 'Armenia', id: 'am', count: 4 }, { descriptor: 'Israel', id: IL, count: 45 }] },
    { facetParameter: 'locations', descriptor: 'Sites', values: [{ descriptor: 'Israel, Yokneam', id: 'yok', count: 30 }, { descriptor: 'Israel, Tel Aviv', id: 'tlv', count: 20 }] },
  ] },
];
const posting = (n, over = {}) => ({ title: `ASIC Design Engineer ${n}`, externalPath: `/job/Israel-Yokneam/ASIC-Design-Engineer-${n}_JR${1000 + n}`, locationsText: 'Israel, Yokneam', postedOn: 'Posted 3 Days Ago', bulletFields: [`JR${1000 + n}`], ...over });
/** A Workday site with `total` Israel jobs. Like the real one, only the first page of a search says the total. */
const wdSite = (total, { facets = wdFacets, first = {} } = {}) => fake((url, init) => {
  if (!url.endsWith('/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs')) return undefined;
  const b = JSON.parse(init.body);
  if (!Object.keys(b.appliedFacets).length) return json({ total: 2000, jobPostings: [posting(900, { locationsText: 'US, CA, Santa Clara' })], facets });
  const page = Array.from({ length: Math.max(0, Math.min(b.limit, total - b.offset)) }, (_, i) => posting(b.offset + i, b.offset + i === 0 ? first : {}));
  return json({ total: b.offset === 0 ? total : 0, jobPostings: page, facets });
});

test('workday list: applies the Israel filter it discovered, and reads every page', async () => {
  const fetch = wdSite(45);
  const jobs = await workday.list(WD, { fetch, now: NOW });
  assert.equal(jobs.length, 45);
  assert.equal(fetch.calls.length, 4); // one to discover the filter, three pages of 20
  assert.deepEqual(fetch.calls[1].body.appliedFacets, { locationHierarchy1: [IL] });
  assert.deepEqual(fetch.calls.slice(1).map((c) => c.body.offset), [0, 20, 40]);
  assert.deepEqual(jobs[0], {
    key: 'JR1000', title: 'ASIC Design Engineer 0', location: 'Israel, Yokneam', posted: NOW - 3 * 86400000, description: null, level: null,
    url: 'https://nvidia.wd5.myworkdayjobs.com/NVIDIAExternalCareerSite/job/Israel-Yokneam/ASIC-Design-Engineer-0_JR1000',
    ref: '/job/Israel-Yokneam/ASIC-Design-Engineer-0_JR1000',
  });
  assert.equal(new Set(jobs.map((j) => j.key)).size, 45);
});

test('workday list: a job in several countries takes its town from the link', async () => {
  const jobs = await workday.list(WD, { fetch: wdSite(1, { first: { locationsText: '5 Locations' } }), now: NOW });
  assert.equal(jobs[0].location, 'Israel, Yokneam');
  const place = async (externalPath) => (await workday.list(WD, { fetch: wdSite(1, { first: { locationsText: '2 Locations', externalPath } }), now: NOW }))[0].location;
  assert.equal(await place('/job/Israel-Tel-Aviv/X_JR1'), 'Israel, Tel Aviv');
  assert.equal(await place('/job/Kiryat-GatISR/X_JR1'), 'Kiryat GatISR');
});

test('workday list: a site with only town-level filters uses all its Israeli towns', async () => {
  const facets = [{ facetParameter: 'locationMainGroup', values: [{ facetParameter: 'locations', descriptor: 'Locations', values: [
    { descriptor: 'Israel, Haifa', id: 'h', count: 11 }, { descriptor: 'US, Oregon, Hillsboro', id: 'o', count: 90 }, { descriptor: 'Israel, Petah Tikva', id: 'p', count: 6 }] }] }];
  const fetch = wdSite(3, { facets });
  await workday.list(WD, { fetch, now: NOW });
  assert.deepEqual(fetch.calls[1].body.appliedFacets, { locations: ['h', 'p'] });
});

test('workday list: a site with no Israel filter is a failure, not an empty list', async () => {
  const facets = [{ facetParameter: 'timeType', descriptor: 'Time Type', values: [{ descriptor: 'Full time', id: 'f', count: 9 }] }];
  await assert.rejects(workday.list(WD, { fetch: wdSite(3, { facets }), now: NOW }), /no Israel filter/);
});

test('workday detail: the description as plain text, and only the Israeli locations', async () => {
  const fetch = fake((url) => (url === 'https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/job/Israel-Yokneam/X_JR1'
    ? json({ jobPostingInfo: { title: 'X', jobDescription: '<script>alert(1)</script><p>Design chips</p><ul><li>RTL</li></ul>', location: 'US, CA, Santa Clara', additionalLocations: ['Israel, Yokneam', 'Israel, Tel Aviv', 'India, Bengaluru'], startDate: '2026-11-02' } })
    : undefined));
  const d = await workday.detail(WD, { key: 'JR1', ref: '/job/Israel-Yokneam/X_JR1' }, { fetch });
  assert.equal(d.description, 'Design chips\n• RTL');
  assert.equal(d.location, 'Israel, Yokneam · Israel, Tel Aviv');
  assert.equal(d.posted, Date.parse('2026-11-02'));
});

// ---- Greenhouse ----
const { list: ghList } = await import('../lib/jobs/readers/greenhouse.js');
test('greenhouse: Israel jobs only, the description decoded twice into plain text', async () => {
  const fetch = fake((url) => (url === 'https://boards-api.greenhouse.io/v1/boards/acme/jobs?content=true' ? json({ jobs: [
    { id: 7939091, title: 'Hardware Engineer', location: { name: 'Tel Aviv/ Netanya, Israel' }, absolute_url: 'https://join.acme.com/job/?gh_jid=7939091', updated_at: '2026-10-26T06:22:19-04:00', first_published: '2026-10-20T06:00:00-04:00', content: '&lt;p&gt;A &amp;amp; B&lt;/p&gt;&lt;ul&gt;&lt;li&gt;PCB design&lt;/li&gt;&lt;/ul&gt;' },
    { id: 2, title: 'Hardware Engineer', location: { name: 'Sunnyvale, CA' }, absolute_url: 'https://join.acme.com/job/?gh_jid=2', updated_at: '2026-10-26T06:22:19-04:00', content: '&lt;p&gt;x&lt;/p&gt;' },
    { id: 3, title: 'RF Engineer', location: { name: 'Haifa' }, absolute_url: 'javascript:alert(1)', updated_at: '2026-10-26T06:22:19-04:00', content: '' },
  ] }) : undefined));
  const jobs = await ghList({ id: 'greenhouse:acme', board: 'acme' }, { fetch, now: NOW });
  assert.deepEqual(jobs, [{ key: '7939091', title: 'Hardware Engineer', location: 'Tel Aviv/ Netanya, Israel', url: 'https://join.acme.com/job/?gh_jid=7939091', posted: Date.parse('2026-10-20T06:00:00-04:00'), description: 'A & B\n• PCB design', level: null }]);
});

// ---- Lever ----
const { list: leverList } = await import('../lib/jobs/readers/lever.js');
const leverPosting = (over) => ({ id: 'e3011eb4', text: 'Analog Design Engineer', country: 'IL', categories: { location: 'Jerusalem, Israel', allLocations: ['Jerusalem, Israel', 'Munich, Germany', 'Haifa, Israel'], commitment: 'Full time' }, createdAt: 1791279238155,
  descriptionPlain: 'We design chips.', additionalPlain: 'Company boilerplate.', lists: [{ text: 'All you need is:', content: '<li>B.Sc. in EE</li><li>3 years</li>' }], hostedUrl: 'https://jobs.eu.lever.co/mobileye/e3011eb4', ...over });
test('lever: the EU host when asked, Israel only, the lists folded into the description', async () => {
  const fetch = fake((url) => (url === 'https://api.eu.lever.co/v0/postings/mobileye?mode=json' ? json([leverPosting({}), leverPosting({ id: 'x2', country: 'IN', categories: { location: 'Mumbai, India', allLocations: ['Mumbai, India'] } })]) : undefined));
  const jobs = await leverList({ id: 'mobileye', board: 'mobileye', eu: true }, { fetch, now: NOW });
  assert.deepEqual(jobs, [{ key: 'e3011eb4', title: 'Analog Design Engineer', location: 'Jerusalem, Israel · Haifa, Israel', url: 'https://jobs.eu.lever.co/mobileye/e3011eb4', posted: 1791279238155, level: null,
    description: 'We design chips.\n\nAll you need is:\n• B.Sc. in EE\n• 3 years' }]);
});
test('lever: the ordinary host by default', async () => {
  const fetch = fake((url) => (url === 'https://api.lever.co/v0/postings/acme?mode=json' ? json([]) : undefined));
  assert.deepEqual(await leverList({ id: 'lever:acme', board: 'acme' }, { fetch, now: NOW }), []);
});

// ---- SmartRecruiters ----
const smart = await import('../lib/jobs/readers/smartrecruiters.js');
test('smartrecruiters: lists Israel, then the description comes from the posting itself', async () => {
  const fetch = fake((url) => {
    if (url === 'https://api.smartrecruiters.com/v1/companies/RenesasElectronics/postings?country=il&limit=100&offset=0') return json({ offset: 0, limit: 100, totalFound: 1, content: [
      { id: '744000157749981', name: 'Experienced RF/Analog Engineer', releasedDate: '2026-10-26T09:01:58.395Z', location: { city: 'Raanana', country: 'il', fullLocation: 'Raanana, , Israel' }, experienceLevel: { id: 'mid_senior_level', label: 'Mid-Senior Level' } }] });
    if (url === 'https://api.smartrecruiters.com/v1/companies/RenesasElectronics/postings/744000157749981') return json({ jobAd: { sections: {
      companyDescription: { title: 'Company Description', text: '<p>About us</p>' }, jobDescription: { title: 'Job Description', text: '<p>Pre/Post silicon RF work</p>' },
      qualifications: { title: 'Qualifications', text: '<ul><li>RF, HW (&gt;3 years)</li></ul>' }, additionalInformation: { title: 'Additional Information', text: '' } } } });
    return undefined;
  });
  const src = { id: 'renesas', company: 'RenesasElectronics' };
  const jobs = await smart.list({ ...src, company: 'Renesas', companyId: 'RenesasElectronics' }, { fetch, now: NOW });
  assert.deepEqual(jobs, [{ key: '744000157749981', title: 'Experienced RF/Analog Engineer', location: 'Raanana, Israel', url: 'https://jobs.smartrecruiters.com/RenesasElectronics/744000157749981', posted: Date.parse('2026-10-26T09:01:58.395Z'), description: null, level: 'Mid-Senior Level', ref: '744000157749981' }]);
  const d = await smart.detail({ ...src, companyId: 'RenesasElectronics' }, jobs[0], { fetch });
  assert.equal(d.description, 'Job Description\nPre/Post silicon RF work\n\nQualifications\n• RF, HW (>3 years)');
});

// ---- Amazon ----
const { list: amazonList } = await import('../lib/jobs/readers/amazon.js');
const amazonJob = (n, over = {}) => ({ id_icims: String(10605544 + n), title: 'Verification Engineer, Graviton Team', company_name: 'Annapurna Labs Ltd.', city: 'Haifa', country_code: 'ISR', normalized_location: 'Haifa, Haifa, ISR',
  locations: ['{"city":"Haifa","countryIso3a":"ISR"}', '{"city":"Tel Aviv","countryIso3a":"ISR"}'], job_path: `/en/jobs/${10605544 + n}/verification-engineer-graviton-team`, posted_date: 'November 15, 2026',
  description: 'Annapurna Labs builds SoCs.<br/>Join us.', basic_qualifications: '- 5+ years of RTL verification<br/>- SystemVerilog', preferred_qualifications: '- PCIe', ...over });
test('amazon: every page, Annapurna under its own name, the three text parts joined', async () => {
  const fetch = fake((url) => {
    const u = new URL(url);
    if (u.origin + u.pathname !== 'https://www.amazon.jobs/en/search.json' || u.searchParams.get('country') !== 'ISR') return undefined;
    const offset = Number(u.searchParams.get('offset'));
    return json({ hits: 101, jobs: offset === 0 ? Array.from({ length: 100 }, (_, i) => amazonJob(i)) : [amazonJob(100, { company_name: 'Amazon Web Services Israel', city: 'Tel Aviv', locations: [], title: 'Hardware Engineer' })] });
  });
  const jobs = await amazonList({ id: 'amazon', company: 'Amazon' }, { fetch, now: NOW });
  assert.equal(jobs.length, 101);
  assert.equal(fetch.calls.length, 2);
  assert.deepEqual(jobs[0], { key: '10605544', title: 'Verification Engineer, Graviton Team', company: 'Annapurna Labs', location: 'Haifa · Tel Aviv, Israel', url: 'https://www.amazon.jobs/en/jobs/10605544/verification-engineer-graviton-team',
    posted: Date.parse('November 15, 2026 UTC'), level: null, description: 'Annapurna Labs builds SoCs.\nJoin us.\n\nBasic qualifications\n- 5+ years of RTL verification\n- SystemVerilog\n\nPreferred qualifications\n- PCIe' });
  assert.equal(jobs[100].company, undefined);
  assert.equal(jobs[100].location, 'Tel Aviv, Israel');
});

// ---- Eightfold (Microsoft) ----
const eightfold = await import('../lib/jobs/readers/eightfold.js');
const EF = { id: 'microsoft', company: 'Microsoft', origin: 'https://apply.careers.microsoft.com', domain: 'microsoft.com' };
const efPos = (n, over = {}) => ({ id: 1970393557025159 + n, name: `Silicon Engineer ${n}`, locations: ['Israel, Multiple Locations, Multiple Locations', 'Israel, Haifa, Haifa', 'Israel, Tel Aviv, Herzliya', 'India, Karnataka, Bangalore'], postedTs: 1792068352, positionUrl: `/careers/job/${1970393557025159 + n}`, ...over });
test('eightfold list: reads ten at a time until the count is reached, towns in Israel only', async () => {
  const fetch = fake((url) => {
    const u = new URL(url);
    if (u.origin + u.pathname !== 'https://apply.careers.microsoft.com/api/pcsx/search' || u.searchParams.get('domain') !== 'microsoft.com' || u.searchParams.get('location') !== 'Israel') return undefined;
    const start = Number(u.searchParams.get('start'));
    return json({ status: 200, data: { count: 21, positions: Array.from({ length: Math.min(10, 21 - start) }, (_, i) => efPos(start + i)) } });
  });
  const jobs = await eightfold.list(EF, { fetch, now: NOW });
  assert.equal(jobs.length, 21);
  assert.deepEqual(fetch.calls.map((c) => new URL(c.url).searchParams.get('start')), ['0', '10', '20']);
  assert.deepEqual(jobs[0], { key: '1970393557025159', title: 'Silicon Engineer 0', location: 'Haifa · Herzliya, Israel', url: 'https://apply.careers.microsoft.com/careers/job/1970393557025159', posted: 1792068352000, description: null, level: null, ref: '1970393557025159' });
});
test('eightfold list: a position with no Israeli location is skipped', async () => {
  const fetch = fake(() => json({ data: { count: 1, positions: [efPos(0, { locations: ['United States, Washington, Redmond'] })] } }));
  assert.deepEqual(await eightfold.list(EF, { fetch, now: NOW }), []);
});
test('eightfold detail: the description as plain text', async () => {
  const fetch = fake((url) => (url === 'https://apply.careers.microsoft.com/api/pcsx/position_details?position_id=1970393557025159&domain=microsoft.com'
    ? json({ data: { jobDescription: '<b>Overview</b><br><div><p>Design silicon.</p></div>' } }) : undefined));
  assert.deepEqual(await eightfold.detail(EF, { ref: '1970393557025159' }, { fetch }), { description: 'Overview\n\nDesign silicon.' });
});

// ---- Comeet ----
const comeet = await import('../lib/jobs/readers/comeet.js');
const CM = { id: 'comeet:retym/C6.003', company: 'Retym', path: 'retym/C6.003' };
const cmPos = (uid, over = {}) => ({ name: 'Analog Design Engineer', uid, location: { name: 'Ramat-Gan (Tel-Aviv area)', country: 'IL', city: 'Ramat Gan' }, experience_level: null, time_updated: '2026-11-14T03:37:11Z',
  url_comeet_hosted_page: `https://www.comeet.com/jobs/retym/C6.003/analog-design-engineer/${uid}`, url_active_page: 'https://retym.com/careers-2/x', details: [], ...over });
const cmPage = (positions, token = '6C32892D861B0C1B0C28926C336183CDB3618') => `<html><script>
       var COMPANY_DATA ;
       var COMPANY_POSITIONS_DATA ;
       COMPANY_DATA = {"name": "Retym", "company_uid": "C6.003", "token": "${token}", "slug": "retym"};
       COMPANY_POSITIONS_DATA = ${JSON.stringify(positions)};
       POSITION_DATA = null;
</script></html>`;
const CM_PAGE = 'https://www.comeet.com/jobs/retym/C6.003';
const CM_API = 'https://www.comeet.co/careers-api/2.0/company/C6.003/positions?token=6C32892D861B0C1B0C28926C336183CDB3618&details=true';
test('comeet: the page gives the key, the careers API gives the descriptions', async () => {
  const fetch = fake((url) => {
    if (url === CM_PAGE) return text(cmPage([cmPos('67.051')]));
    if (url === CM_API) return json([
      cmPos('67.051', { details: [{ name: 'Description', value: '<p>Design analog circuits [PLL, "ADC"].</p>' }, { name: 'Requirements', value: '<ul><li>5+ years</li></ul>' }, { name: 'Empty', value: '' }] }),
      cmPos('99.001', { name: 'Field Engineer', location: { name: 'Austin', country: 'US', city: 'Austin' } }),
    ]);
    return undefined;
  });
  const jobs = await comeet.list(CM, { fetch, now: NOW });
  assert.deepEqual(jobs, [{ key: '67.051', title: 'Analog Design Engineer', location: 'Ramat Gan, Israel', url: 'https://www.comeet.com/jobs/retym/C6.003/analog-design-engineer/67.051', posted: Date.parse('2026-11-14T03:37:11Z'), level: null,
    description: 'Description\nDesign analog circuits [PLL, "ADC"].\n\nRequirements\n• 5+ years' }]);
});
test('comeet: when the API refuses, the jobs on the page are still listed, without descriptions', async () => {
  const fetch = fake((url) => (url === CM_PAGE ? text(cmPage([cmPos('67.051', { name: 'RF "Lead" [5G] Engineer' }), cmPos('67.052')])) : json({ error: 'no' }, 403)));
  const jobs = await comeet.list(CM, { fetch, now: NOW });
  assert.deepEqual(jobs.map((j) => [j.key, j.title, j.description]), [['67.051', 'RF "Lead" [5G] Engineer', null], ['67.052', 'Analog Design Engineer', null]]);
});
test('comeet: a page without the job data is a failure', async () => {
  await assert.rejects(comeet.list(CM, { fetch: fake(() => text('<html>Careers</html>')), now: NOW }), /comeet: no positions data/);
});

// ---- Apple ----
const apple = await import('../lib/jobs/readers/apple.js');
/** Apple's pages carry their data as a JSON string inside a JS string: window.__staticRouterHydrationData = JSON.parse("…"). */
const applePage = (loaderData) => `<html><script nonce="x">window.__staticRouterHydrationData = JSON.parse(${JSON.stringify(JSON.stringify({ loaderData }))});</script></html>`;
const appleRow = (n, over = {}) => ({ id: `2006951${n}-0865`, positionId: `2006951${n}`, postingTitle: `Silicon "Validation" Engineer ${n}`, transformedPostingTitle: `silicon-validation-engineer-${n}`,
  jobSummary: 'We build chips.', postDateInGMT: '2026-11-15T16:31:03.470Z', locations: [{ name: 'Herzliya', countryName: 'Israel' }], team: { teamName: 'Hardware' }, ...over });
test('apple list: reads every page of the Israel search', async () => {
  const fetch = fake((url) => {
    const u = new URL(url);
    if (u.origin + u.pathname !== 'https://jobs.apple.com/en-il/search' || u.searchParams.get('location') !== 'israel-ISR') return undefined;
    const page = Number(u.searchParams.get('page') || 1);
    return text(applePage({ root: {}, search: { totalRecords: 25, page, searchResults: Array.from({ length: page === 1 ? 20 : 5 }, (_, i) => appleRow((page - 1) * 20 + i + 10)) } }));
  });
  const jobs = await apple.list({ id: 'apple', company: 'Apple' }, { fetch, now: NOW });
  assert.equal(jobs.length, 25);
  assert.equal(fetch.calls.length, 2);
  assert.deepEqual(jobs[0], { key: '200695110-0865', title: 'Silicon "Validation" Engineer 10', location: 'Herzliya, Israel', url: 'https://jobs.apple.com/en-il/details/200695110-0865/silicon-validation-engineer-10',
    posted: Date.parse('2026-11-15T16:31:03.470Z'), description: null, level: null, ref: '200695110-0865/silicon-validation-engineer-10' });
});
test('apple list: a search page without its data is a failure', async () => {
  await assert.rejects(apple.list({ id: 'apple' }, { fetch: fake(() => text('<html>Sorry</html>')), now: NOW }), /apple: no page data/);
});
test('apple detail: summary, description, responsibilities and both qualification lists', async () => {
  const fetch = fake((url) => (url === 'https://jobs.apple.com/en-il/details/200695110-0865/silicon-validation-engineer-10' ? text(applePage({ root: {}, jobDetails: { jobsData: {
    jobSummary: 'We build chips.', description: 'You will validate silicon.', responsibilities: 'Bring-up\nDebug', minimumQualifications: 'B.Sc. in Electrical Engineering', preferredQualifications: 'M.Sc.' } } })) : undefined));
  const d = await apple.detail({ id: 'apple' }, { ref: '200695110-0865/silicon-validation-engineer-10' }, { fetch });
  assert.equal(d.description, 'We build chips.\n\nYou will validate silicon.\n\nResponsibilities\nBring-up\nDebug\n\nMinimum qualifications\nB.Sc. in Electrical Engineering\n\nPreferred qualifications\nM.Sc.');
});

// ---- Elbit ----
const { list: elbitList } = await import('../lib/jobs/readers/elbit.js');
test('elbit: every opening from the site\'s own file, text decoded, the region kept, moves abroad skipped', async () => {
  const row = (jobId, over = {}) => ({ jobId, jobTitle: 'Board Design Engineer', jobCode: '7380', openDate: '2026-11-08T01:46:00', area: 'North', employerName: 'יבשה ותעש',
    description: 'Design boards.&lt;div&gt;Join us&lt;/div&gt;', requirements: '&lt;ul&gt;&lt;li&gt;B.Sc. in Electrical Engineering&lt;/li&gt;&lt;/ul&gt;', ...over });
  const fetch = fake((url) => (url === 'https://elbitsystemscareer.com/cron/jobs.json' ? json([row(21204), row(2, { area: 'Shfela', requirements: '&lt;br&gt;' }), row(3, { area: 'Relocation' }), row(4, { jobTitle: '' })]) : undefined));
  const jobs = await elbitList({ id: 'elbit', company: 'Elbit Systems' }, { fetch, now: NOW });
  assert.deepEqual(jobs, [
    { key: '21204', title: 'Board Design Engineer', location: 'צפון, ישראל', area: 'north', url: 'https://elbitsystemscareer.com/jobs', posted: Date.parse('2026-11-08T01:46:00Z'), level: null,
      description: 'מספר המשרה באתר אלביט: 7380\n\nDesign boards.\nJoin us\n\nדרישות\n• B.Sc. in Electrical Engineering' },
    { key: '2', title: 'Board Design Engineer', location: 'שפלה, ישראל', area: 'center', url: 'https://elbitsystemscareer.com/jobs', posted: Date.parse('2026-11-08T01:46:00Z'), level: null,
      description: 'מספר המשרה באתר אלביט: 7380\n\nDesign boards.\nJoin us' },
  ]);
});
test('elbit: an answer that is not a list is a failure', async () => {
  await assert.rejects(elbitList({ id: 'elbit' }, { fetch: fake(() => json({ error: 'x' })), now: NOW }), /elbit: no job list/);
});

// ---- Google ----
const { list: googleList } = await import('../lib/jobs/readers/google.js');
/** Google's results page carries its rows in a script: AF_initDataCallback({key: 'ds:1', …, data:[rows, null, total, pageSize], sideChannel: {}}); */
const gRow = (n, over = {}) => { const r = new Array(21).fill(null); Object.assign(r, { 0: String(86308939288715974n + BigInt(n)), 1: `Silicon Design Engineer ${n}`, 3: [null, '<ul><li>Design RTL.</li></ul>'], 4: [null, "<h3>Minimum qualifications:</h3><ul><li>Bachelor's degree in Electrical Engineering</li></ul>"],
  7: 'Google', 9: [['Tel Aviv, Israel', ['Yigal Alon St 98'], 'Tel Aviv-Yafo', null, 'Tel Aviv District', 'IL'], ['Haifa, Israel', ['Haifa, Israel'], 'Haifa', null, 'Haifa District', 'IL'], ['Zurich, Switzerland', [], 'Zurich', null, null, 'CH']],
  10: [null, '<p>Shape the future of AI hardware.</p>'], 12: [1792080510, 849000000] }, over); return r; };
const gPage = (rows, total) => `<html><script nonce="x">AF_initDataCallback({key: 'ds:0', hash: '1', data:[1], sideChannel: {}});</script><script nonce="x">AF_initDataCallback({key: 'ds:1', hash: '2', data:${JSON.stringify([rows, null, total, 20])}, sideChannel: {}});</script></html>`;
test('google: every page of the Israel results, Israeli towns only, the three text parts joined', async () => {
  const fetch = fake((url) => {
    const u = new URL(url);
    if (u.origin + u.pathname !== 'https://www.google.com/about/careers/applications/jobs/results/' || u.searchParams.get('location') !== 'Israel') return undefined;
    const page = Number(u.searchParams.get('page') || 1);
    return text(gPage(Array.from({ length: page === 1 ? 20 : 3 }, (_, i) => gRow((page - 1) * 20 + i)), 23));
  });
  const jobs = await googleList({ id: 'google', company: 'Google' }, { fetch, now: NOW });
  assert.equal(jobs.length, 23);
  assert.equal(fetch.calls.length, 2);
  assert.deepEqual(jobs[0], { key: '86308939288715974', title: 'Silicon Design Engineer 0', location: 'Tel Aviv, Israel · Haifa, Israel', url: 'https://www.google.com/about/careers/applications/jobs/results/86308939288715974', posted: 1792080510000, level: null,
    description: "Shape the future of AI hardware.\n\nResponsibilities\n• Design RTL.\n\nMinimum qualifications:\n• Bachelor's degree in Electrical Engineering" });
});
test('google: a page without its data is a failure; a row with no Israeli town is skipped', async () => {
  await assert.rejects(googleList({ id: 'google' }, { fetch: fake(() => text('<html>consent</html>')), now: NOW }), /google: no page data/);
  const abroad = gRow(1, { 9: [['Zurich, Switzerland', [], 'Zurich', null, null, 'CH']] });
  assert.deepEqual(await googleList({ id: 'google' }, { fetch: fake(() => text(gPage([abroad], 1))), now: NOW }), []);
});

// ---- things the live scans taught ----
test('eightfold: "too many requests" is waited out and asked again', async () => {
  let n = 0;
  const waits = [];
  const fetch = fake(() => (++n < 3 ? json({ message: 'slow down' }, 429) : json({ data: { count: 1, positions: [efPos(0)] } })));
  const jobs = await eightfold.list(EF, { fetch, now: NOW, wait: async (ms) => { waits.push(ms); } });
  assert.equal(jobs.length, 1);
  assert.deepEqual(waits, [3000, 6000]);
  await assert.rejects(eightfold.list(EF, { fetch: fake(() => json({}, 429)), now: NOW, wait: async () => {} }), /HTTP 429/);
});
test('workday list: a site that writes Israel as "ISR" is recognised too', async () => {
  const facets = [{ facetParameter: 'locationMainGroup', values: [{ facetParameter: 'locations', descriptor: 'Locations', values: [{ descriptor: 'ISR-Tel Aviv University', id: 'tau', count: 1 }, { descriptor: 'USA-California-Irvine', id: 'irv', count: 40 }] }] }];
  const fetch = wdSite(1, { facets });
  await workday.list(WD, { fetch, now: NOW });
  assert.deepEqual(fetch.calls[1].body.appliedFacets, { locations: ['tau'] });
});

// ---- found by the whole-branch review (2026-11-15) ----
test('workday list: the Israel filter decides, even when the link or the site name does not say Israel', async () => {
  const place = async (over) => (await workday.list(WD, { fetch: wdSite(1, { first: over }), now: NOW }))[0].location;
  assert.equal(await place({ locationsText: '2 Locations', externalPath: '/job/US-CA-Santa-Clara/X_JR1' }), 'Israel');
  assert.equal(await place({ locationsText: 'Kfar Yona Site' }), 'Kfar Yona Site, Israel');
  assert.equal(await place({ locationsText: 'Israel, Yokneam' }), 'Israel, Yokneam');
});
test('workday list: an answer that stops short of the total is a failure, not a shorter list', async () => {
  const fetch = fake((url, init) => {
    const b = JSON.parse(init.body);
    if (!Object.keys(b.appliedFacets).length) return json({ total: 2000, jobPostings: [], facets: wdFacets });
    return json({ total: b.offset === 0 ? 45 : 0, jobPostings: b.offset === 0 ? Array.from({ length: 20 }, (_, i) => posting(i)) : [], facets: wdFacets });
  });
  await assert.rejects(workday.list(WD, { fetch, now: NOW }), /short answer \(20 of 45\)/);
});
test('textOf: hostile or broken markup is neither slow nor fatal', () => {
  const t = Date.now();
  assert.equal(textOf('<'.repeat(80000)).length > 0, true);
  assert.ok(Date.now() - t < 500, `took ${Date.now() - t} ms`);
  assert.equal(textOf('a &#x110000; b &#99999999; c &#65;'), 'a b c A');
  assert.equal(textOf('x < 5 and y > 3 <b>bold</b>'), 'x < 5 and y > 3 bold');
});
