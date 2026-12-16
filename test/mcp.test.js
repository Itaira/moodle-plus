// The Claude connector (lib/mcp.js, docs/claude-connector.md): a person's own link serves their data, and only theirs.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.VERCEL;
delete process.env.VERCEL_PROJECT_PRODUCTION_URL;
process.env.SESSION_SECRET = 'mcp-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-mcp-'));

const { fakeFetch, DEMO_TOKEN, DEMO_TOKEN_2 } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { handleApi } = await import('../lib/app.js');
const { when } = await import('../lib/mcp.js');

const A = moodleUid(TAU_BASE, 7);
const B = moodleUid(TAU_BASE, 8);
process.env.OWNER_MOODLE_UID = A;

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { globalThis.fetch = realFetch; app.close(); });

async function call(method, p, body, cookie) {
  const res = await realFetch(`${base}${p}`, {
    method,
    headers: { 'x-mo': '1', ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, setCookie: res.headers.get('set-cookie'), data: await res.json().catch(() => null) };
}
const signin = async (token) => { const r = await call('POST', '/api/signin', { token }); return { ...r, cookie: r.setCookie?.split(';')[0] }; };

/** One JSON-RPC request to a connector link, as Claude sends it. */
let rpcId = 0;
async function rpc(link, method, params = {}) {
  const res = await realFetch(link, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18' },
    body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, params }),
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const tool = async (link, name, args = {}) => {
  const r = await rpc(link, 'tools/call', { name, arguments: args });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.ok(!r.data.result.isError, JSON.stringify(r.data.result));
  return JSON.parse(r.data.result.content[0].text);
};

let a;
let b;
let linkA;
test('a person makes their link; it is never in the app state', async () => {
  a = await signin(DEMO_TOKEN);
  b = await signin(DEMO_TOKEN_2);
  assert.equal(a.status, 200);
  assert.equal(a.data.claude.on, false);
  assert.equal((await call('GET', '/api/claude', null, a.cookie)).data.link, null);

  const made = await call('POST', '/api/claude', null, a.cookie);
  assert.equal(made.status, 200);
  linkA = made.data.link;
  assert.match(linkA, new RegExp(`^${base}/api/mcp/${A}\\.[0-9a-f]{48}$`));
  assert.equal(made.data.claude.on, true);
  assert.equal((await call('GET', '/api/claude', null, a.cookie)).data.link, linkA, 'the same link can be copied again');

  const st = await call('GET', '/api/state', null, a.cookie);
  assert.ok(!JSON.stringify(st.data).includes(linkA.split('.').at(-1)), 'the secret is not in the state');
  assert.equal((await call('GET', '/api/claude')).status, 401, 'signed out: no link');
});

test('Claude can connect and list the tools', async () => {
  const init = await rpc(linkA, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
  assert.equal(init.status, 200, JSON.stringify(init.data));
  assert.equal(init.data.result.serverInfo.name, 'moodle-plus');
  assert.ok(init.data.result.capabilities.tools);
  const list = await rpc(linkA, 'tools/list');
  const names = list.data.result.tools.map((t) => t.name).sort();
  assert.deepEqual(names, ['add_classes', 'get_course_materials', 'get_file', 'get_my_notes', 'get_overview', 'get_study_plan', 'get_timetable', 'list_announcements', 'list_assignments', 'list_class_changes', 'list_courses', 'list_exams', 'remove_class', 'sync_class_changes', 'sync_moodle', 'update_class']);
  assert.equal((await realFetch(linkA)).status, 405, 'GET (a server stream) is not offered');
});

test('the tools answer with the person\'s own data', async () => {
  const ov = await tool(linkA, 'get_overview');
  assert.equal(ov.student, 'נועם ישראלי');
  assert.ok(ov.courses.length > 0);
  assert.match(ov.now, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2} \w{3}$/);

  const courses = await tool(linkA, 'list_courses');
  const cid = courses[0].id;
  const tasks = await tool(linkA, 'list_assignments', { status: 'all' });
  assert.ok(tasks.length > 0);
  assert.ok(tasks.every((t) => 'due' in t && 'done' in t && 'course' in t));
  const mine = await tool(linkA, 'list_assignments', { status: 'all', courseId: cid });
  assert.ok(mine.every((t) => t.course === courses[0].name));

  await call('PUT', `/api/notes/${cid}`, { text: 'סיכום שלי' }, a.cookie);
  const mats = await tool(linkA, 'get_course_materials', { courseId: cid });
  assert.equal(mats.course, courses[0].name);
  assert.equal(mats.mySummary, 'סיכום שלי');
  assert.deepEqual((await tool(linkA, 'get_my_notes')).map((n) => n.text), ['סיכום שלי']);

  const tt = await tool(linkA, 'get_timetable', { days: 14 });
  assert.ok(Array.isArray(tt.weekly) && Array.isArray(tt.items));
  const plan = await tool(linkA, 'get_study_plan');
  assert.ok(Array.isArray(plan.sessions) && Array.isArray(plan.warnings));
  assert.equal(plan.paused, true, 'the planner is off unless the person turns it on');
  assert.match(plan.note, /off/);
  assert.ok(Array.isArray((await tool(linkA, 'list_exams')).exams));
  assert.ok(Array.isArray(await tool(linkA, 'list_announcements', { limit: 5 })));

  const bad = await rpc(linkA, 'tools/call', { name: 'get_course_materials', arguments: { courseId: 999999 } });
  assert.equal(bad.data.result.isError, true);
});

test('course files: a download link per file, and get_file reads one', async () => {
  const cid = (await tool(linkA, 'list_courses'))[0].id;
  const mats = await tool(linkA, 'get_course_materials', { courseId: cid });
  const files = mats.sections.flatMap((sec) => sec.items.flatMap((i) => i.files));
  const f = files.find((x) => x.downloadUrl);
  assert.ok(f, 'Moodle files carry a download link');
  assert.ok(files.some((x) => x.externalUrl), 'an outside link is given as it is, not signed');
  assert.match(f.downloadUrl, new RegExp(`^${base}/api/mcp-file/${A}\\.\\d+\\.[0-9a-f]{40}\\?u=`));
  assert.ok(!f.downloadUrl.includes(linkA.split('.').at(-1)), 'the connector secret is not in the file link');

  const dl = await realFetch(f.downloadUrl); // no cookie, no header: Claude hands it to the person
  assert.equal(dl.status, 200);
  assert.match(dl.headers.get('content-disposition'), /^attachment; filename\*=UTF-8''/);
  assert.match(await dl.text(), new RegExp(f.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));

  const tampered = f.downloadUrl.replace(/u=[^&]+/, `u=${encodeURIComponent('https://evil.example/x')}`);
  assert.equal((await realFetch(tampered)).status, 404, 'the link is for that one file');
  const expired = f.downloadUrl.replace(/(\/api\/mcp-file\/[a-z0-9]+)\.\d+\./, '$1.1000000000.');
  assert.equal((await realFetch(expired)).status, 404);

  const read = await tool(linkA, 'get_file', { courseId: cid, file: f.name });
  assert.equal(read.name, f.name);
  assert.equal(read.kind, 'text');
  assert.match(read.text, /קובץ לדוגמה/);
  assert.match(read.downloadUrl, /\/api\/mcp-file\//);
  const vague = await rpc(linkA, 'tools/call', { name: 'get_file', arguments: { courseId: cid, file: 'nothing like this' } });
  assert.equal(vague.data.result.isError, true);
  const many = await rpc(linkA, 'tools/call', { name: 'get_file', arguments: { courseId: cid, file: 'הרצאה' } });
  assert.equal(many.data.result.isError, true);
  assert.ok(JSON.parse(many.data.result.content[0].text).matches.length > 1, 'several matches are listed to choose from');

  // One zip for the whole course, one per section: unzip reads them back, Hebrew names and folders intact.
  assert.match(mats.downloadAllUrl, /\/api\/mcp-zip\//);
  const sec = mats.sections.find((x) => x.downloadAllUrl && x.items.some((i) => i.files.some((y) => y.downloadUrl)));
  const secNames = sec.items.flatMap((i) => i.files.filter((y) => y.downloadUrl).map((y) => y.name)).sort();
  const listZip = async (u) => {
    const r = await realFetch(u);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('content-type'), 'application/zip');
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mcpzip-')), 'z.zip');
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
    const { execFileSync } = await import('node:child_process');
    execFileSync('unzip', ['-tq', file]); // CRCs and structure check out
    // Apple's unzip ignores the UTF-8 flag on names; Python's zipfile honours it (as Finder and Windows do).
    return JSON.parse(execFileSync('python3', ['-I', '-c', 'import sys,zipfile,json;print(json.dumps(zipfile.ZipFile(sys.argv[1]).namelist()))', file], { encoding: 'utf8' })).sort();
  };
  assert.deepEqual(await listZip(sec.downloadAllUrl), secNames, 'a section zip holds exactly its files');
  const whole = await listZip(mats.downloadAllUrl);
  assert.equal(whole.length, files.filter((x) => x.downloadUrl).length);
  assert.ok(whole.every((n) => n.includes('/')), 'the course zip has a folder per section');
  const otherCourse = mats.downloadAllUrl.replace(/c=\d+/, 'c=1');
  assert.equal((await realFetch(otherCourse)).status, 404, 'a zip link is for that course only');

  // A new connector link ends the old file links too.
  const again = await call('POST', '/api/claude', null, a.cookie);
  assert.equal((await realFetch(f.downloadUrl)).status, 404);
  assert.equal((await realFetch(mats.downloadAllUrl)).status, 404);
  linkA = again.data.link;
});

test('sync_moodle refreshes the person\'s data', async () => {
  const out = await tool(linkA, 'sync_moodle');
  assert.equal(out.ok, true);
  assert.ok(out.courses > 0);
});

test('sync_class_changes mirrors one-off class changes (only the person\'s own), and the app shows them', async () => {
  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const day1 = new Date(); day1.setDate(day1.getDate() + 1); day1.setHours(0, 0, 0, 0);
  const st = await call('POST', '/api/timetable', { day: day1.getDay(), start: '10:00', end: '12:00', title: 'מעגלים', type: 'lecture', location: 'חדר 1' }, a.cookie);
  const cls = st.data.user.timetable.at(-1);
  const out = await tool(linkA, 'sync_class_changes', { changes: [
    { classId: cls.id, type: 'cancel', date: ymd(day1), note: 'המרצה במילואים' },
    { classId: cls.id, type: 'extra', date: ymd(day1), newStart: '18:00', newEnd: '20:00', title: 'תרגול השלמה' },
    { classId: 'nope', type: 'cancel', date: ymd(day1) },
    { classId: cls.id, type: 'cancel', date: '2020-01-0' },
  ] });
  assert.equal(out.saved, 2);
  assert.equal(out.skipped.length, 2);
  assert.equal((await tool(linkA, 'list_class_changes')).length, 2);

  const tt = await tool(linkA, 'get_timetable', { from: ymd(day1), days: 1 });
  const mine = tt.items.filter((x) => x.classId === cls.id);
  assert.equal(mine.length, 2);
  assert.equal(mine[0].cancelled, true);
  assert.equal(mine[0].changeNote, 'המרצה במילואים');
  assert.equal(mine[1].extraSession, true);
  assert.equal(mine[1].change, 'תרגול השלמה');
  assert.ok(tt.weekly.some((w) => w.id === cls.id), 'the weekly list carries the ids');

  const sched = await call('GET', `/api/schedule?from=${day1.getTime()}&to=${day1.getTime() + 86400_000}`, null, a.cookie);
  const app = sched.data.classes.filter((x) => x.entryId === cls.id);
  assert.equal(app[0].cancelled, true);
  assert.equal(app[0].change.label, 'בוטל');
  assert.equal(app[1].location, 'חדר 1');

  assert.equal((await call('GET', '/api/state', null, b.cookie)).data.user.classChanges.length, 0, 'B is untouched');
  assert.equal((await tool(linkA, 'sync_class_changes', { changes: [] })).saved, 0);
  assert.equal((await tool(linkA, 'list_class_changes')).length, 0, 'an empty list clears them');
  await call('DELETE', `/api/timetable/${cls.id}`, null, a.cookie);
});

test('Claude writes the weekly timetable: add, change and remove classes (the person\'s own only)', async () => {
  const cid = (await tool(linkA, 'list_courses'))[0].id;
  const before = (await call('GET', '/api/state', null, a.cookie)).data.user.timetable.length;
  const bBefore = (await call('GET', '/api/state', null, b.cookie)).data.user.timetable.length;

  const add = await tool(linkA, 'add_classes', { classes: [
    { day: 'Sunday', start: '10:00', end: '12:00', title: 'אינפי 1', type: 'lecture', courseId: cid, location: 'שרייבר 006', lecturer: 'ד״ר כהן' },
    { day: 'Sunday', start: '11:00', end: '13:00', title: 'תרגול אינפי', type: 'tutorial' },
    { day: 'Monday', start: '14:00', end: '13:00', title: 'הפוך' },
    { day: 'Monday', start: '08:00', end: '09:00', title: 'קורס לא קיים', courseId: 999999 },
  ] });
  assert.equal(add.added.length, 2);
  assert.equal(add.skipped.length, 2);
  assert.match(add.skipped.map((x) => x.reason).join('|'), /end is not after start/);
  assert.match(add.skipped.map((x) => x.reason).join('|'), /no course with id 999999/);
  assert.ok(add.overlaps.length >= 1, 'the two Sunday classes overlap');
  const [lec, tut] = add.added;
  assert.equal(lec.day, 'Sunday');
  assert.equal(lec.courseId, cid);
  assert.equal(lec.location, 'שרייבר 006');

  const again = await tool(linkA, 'add_classes', { classes: [{ day: 'Sunday', start: '10:00', end: '12:00', title: 'אינפי 1', courseId: cid }] });
  assert.equal(again.added.length, 0, 'the same class twice is skipped');
  assert.equal(again.skipped[0].id, lec.id);
  assert.equal(again.ok, true);

  const bad = await rpc(linkA, 'tools/call', { name: 'add_classes', arguments: { classes: [{ day: 'Funday', start: '10:00', end: '11:00', title: 'x' }] } });
  assert.ok(bad.data.error || bad.data.result?.isError, 'an unknown day is refused');

  const st = (await call('GET', '/api/state', null, a.cookie)).data.user.timetable;
  assert.equal(st.length, before + 2, 'the app shows the new classes');
  const saved = st.find((e) => e.id === lec.id);
  assert.equal(saved.day, 0);
  assert.equal(saved.type, 'lecture');
  assert.equal(st.find((e) => e.id === tut.id).courseId, null);

  const up = await tool(linkA, 'update_class', { classId: tut.id, day: 'Tuesday', start: '16:00', end: '18:00', courseId: cid, location: 'דן דוד 101' });
  assert.equal(up.class.day, 'Tuesday');
  assert.equal(up.class.title, 'תרגול אינפי', 'fields not given stay');
  assert.equal(up.class.courseId, cid);
  assert.deepEqual(up.overlaps, []);
  const tt = await tool(linkA, 'get_timetable');
  assert.equal(tt.weekly.find((e) => e.id === tut.id).location, 'דן דוד 101');
  const upBad = await rpc(linkA, 'tools/call', { name: 'update_class', arguments: { classId: tut.id, end: '15:00' } });
  assert.equal(upBad.data.result.isError, true, 'end before start is refused');
  assert.equal((await rpc(linkA, 'tools/call', { name: 'update_class', arguments: { classId: 'nope', title: 'x' } })).data.result.isError, true);
  assert.equal((await rpc(linkA, 'tools/call', { name: 'update_class', arguments: { classId: tut.id } })).data.result.isError, true, 'nothing to change');

  const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const sun = new Date(); sun.setDate(sun.getDate() + ((7 - sun.getDay()) % 7 || 7));
  await tool(linkA, 'sync_class_changes', { changes: [{ classId: lec.id, type: 'cancel', date: ymd(sun) }] });
  const rm = await tool(linkA, 'remove_class', { classId: lec.id });
  assert.equal(rm.removed.id, lec.id);
  assert.equal(rm.oneOffChangesRemoved, 1, 'its one-off changes go with it');
  assert.equal((await tool(linkA, 'list_class_changes')).length, 0);
  assert.equal((await rpc(linkA, 'tools/call', { name: 'remove_class', arguments: { classId: lec.id } })).data.result.isError, true, 'already gone');
  await tool(linkA, 'remove_class', { classId: tut.id });

  assert.equal((await call('GET', '/api/state', null, a.cookie)).data.user.timetable.length, before);
  assert.equal((await call('GET', '/api/state', null, b.cookie)).data.user.timetable.length, bBefore, 'B is untouched');
});

test('one person\'s link never shows another\'s data, and a wrong, replaced or removed link is a 404', async () => {
  const linkB = (await call('POST', '/api/claude', null, b.cookie)).data.link;
  assert.equal((await tool(linkB, 'get_overview')).student, 'מאיה כהן');
  assert.equal((await tool(linkA, 'get_overview')).student, 'נועם ישראלי');

  const secretB = linkB.split('.').at(-1);
  assert.equal((await rpc(`${base}/api/mcp/${A}.${secretB}`, 'tools/list')).status, 404, 'B\'s secret with A\'s id');
  assert.equal((await rpc(`${base}/api/mcp/${A}.${'0'.repeat(48)}`, 'tools/list')).status, 404);
  assert.equal((await rpc(`${base}/api/mcp/${A}`, 'tools/list')).status, 404);
  assert.equal((await rpc(`${base}/api/mcp/nobody.${'a'.repeat(48)}`, 'tools/list')).status, 404);

  const fresh = (await call('POST', '/api/claude', null, a.cookie)).data.link;
  assert.notEqual(fresh, linkA);
  assert.equal((await rpc(linkA, 'tools/list')).status, 404, 'the old link stops working');
  assert.equal((await rpc(fresh, 'tools/list')).status, 200);
  assert.ok((await call('GET', '/api/state', null, a.cookie)).data.claude.lastUsedAt, 'last use is shown');

  const off = await call('DELETE', '/api/claude', null, a.cookie);
  assert.equal(off.data.claude.on, false);
  assert.equal((await rpc(fresh, 'tools/list')).status, 404);
  assert.equal((await rpc(linkB, 'tools/list')).status, 200, 'B is unaffected');
});

test('times read in the person\'s zone', () => {
  assert.equal(when(Date.UTC(2026, 10, 27, 21, 59), 'Asia/Jerusalem'), '2026-11-27 23:59 Fri');
  assert.equal(when(null), null);
});

test('a newer client\'s protocol version is served, not refused; a refusal is logged without content or the link', async () => {
  const link = (await call('POST', '/api/claude', null, b.cookie)).data.link;
  const post = (headers, body) => realFetch(link, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body });
  const r = await post({ accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2099-01-01' }, JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }));
  assert.equal(r.status, 200);
  assert.ok((await r.json()).result.tools.length);

  const lines = [];
  const warn = console.warn;
  console.warn = (...a) => lines.push(a.join(' '));
  try {
    assert.equal((await post({ accept: 'application/json' }, JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list' }))).status, 406);
    assert.equal((await post({ accept: 'application/json, text/event-stream' }, '{not json')).status, 400);
  } finally { console.warn = warn; }
  const refused = lines.filter((l) => l.startsWith('[mcp] refused'));
  assert.equal(refused.length, 2, lines.join('\n'));
  assert.match(refused[0], /"status":406.*"methods":\["tools\/list"\].*Not Acceptable/);
  assert.match(refused[1], /"status":400.*body is not JSON/);
  const secret = link.split('.').at(-1);
  assert.ok(refused.every((l) => !l.includes(secret)), 'the link never reaches the log');
});
