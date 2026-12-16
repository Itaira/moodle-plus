// Push notifications (lib/push.js, docs/app-polish.md): what is pushed and when, each thing once, devices that are
// gone are dropped. The polish is for everyone; with POLISH_FOR_EVERYONE=0 nobody outside the preview can sign up.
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
delete process.env.PREVIEW_UIDS;
process.env.SESSION_SECRET = 'push-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-push-'));
process.env.VAPID_PUBLIC_KEY = 'BPublicKeyForTests';
process.env.VAPID_PRIVATE_KEY = 'private-key-for-tests';
process.env.CRON_SECRET = 'push-cron';

const { fakeFetch, DEMO_TOKEN } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { handleApi } = await import('../lib/app.js');
const { pushEvents, pushPass, cleanSub, addSub, _setPushSender, DIGEST_HOUR } = await import('../lib/push.js');
const OWNER = moodleUid(TAU_BASE, 7);
process.env.OWNER_MOODLE_UID = OWNER;

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

const SUB = { endpoint: 'https://web.push.apple.com/QGx0abc123', keys: { p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM', auth: 'tBHItJI5svbpez7KI4CCXg' } };
let sent = [];
_setPushSender(async (sub, payload) => { sent.push({ to: sub.endpoint, ...payload }); });

let app, base, cookie;
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  const res = await realFetch(`${base}/api/signin`, { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ token: DEMO_TOKEN }) });
  cookie = res.headers.get('set-cookie').split(';')[0];
});
after(() => { globalThis.fetch = realFetch; _setPushSender(null); app.close(); });
const call = async (method, p, body, headers = {}) => {
  const res = await realFetch(`${base}${p}`, { method, headers: { 'x-mo': '1', cookie, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
};

// Israel time, winter (UTC+2): a fixed day so the hours are known.
const IL = (h, m = 0, day = 26) => Date.UTC(2026, 10, day, h - 2, m);
const state = (over = {}) => ({
  push: { subs: [{ ...SUB, createdAt: IL(8) }], prefs: {}, seen: {} },
  moodle: { news: [] },
  ...over,
});
const view = (o = {}) => ({ tasks: [], courses: [{ id: 1, shortname: 'מכניקה', hidden: false }, { id: 2, shortname: 'מוסתר', hidden: true }], libNews: [], tz: 'Asia/Jerusalem', ...o });

test('only the browsers’ push services are accepted as a device address', () => {
  assert.deepEqual(cleanSub(SUB), SUB);
  assert.ok(cleanSub({ ...SUB, endpoint: 'https://fcm.googleapis.com/fcm/send/abc' }));
  for (const endpoint of ['https://evil.example/push', 'http://web.push.apple.com/x', 'https://127.0.0.1/x', 'not a url']) {
    assert.throws(() => cleanSub({ ...SUB, endpoint }), /מינוי/);
  }
  assert.throws(() => cleanSub({ ...SUB, keys: { p256dh: '<script>', auth: 'x' } }), /מינוי/);
});

test('a device signed up again replaces itself; at most 5 are kept', () => {
  const s = {};
  for (let i = 0; i < 7; i++) addSub(s, { ...SUB, endpoint: `${SUB.endpoint}${i}` });
  addSub(s, { ...SUB, endpoint: `${SUB.endpoint}6` });
  assert.equal(s.push.subs.length, 5);
  assert.equal(s.push.subs.filter((d) => d.endpoint.endsWith('6')).length, 1);
});

test('what is pushed: library news and announcements after sign-up, not hidden courses, not at night', () => {
  const s = state({ moodle: { news: [
    { id: 'forum-1', source: 'forum', courseId: 1, subject: 'השיעור מחר בוטל', time: IL(10) },
    { id: 'forum-2', source: 'forum', courseId: 2, subject: 'בקורס מוסתר', time: IL(10) },
    { id: 'forum-3', source: 'forum', courseId: 1, subject: 'ישנה', time: IL(7) },
    { id: 'notif-4', source: 'notification', courseId: null, subject: 'ציון', time: IL(10) },
  ] } });
  const v = view({ libNews: [{ id: 'lib-a-1', subject: 'הוזמן חדר 019 ליום רביעי, 19:00–21:00', message: 'x', time: IL(9) }] });
  const ev = pushEvents(s, v, IL(11));
  assert.deepEqual(ev.map((e) => e.key).sort(), ['lib:lib-a-1', 'news:forum-1']);
  assert.equal(ev.find((e) => e.kind === 'news').title, 'הודעה חדשה · מכניקה');
  assert.deepEqual(pushEvents(s, v, IL(23, 30)), [], 'quiet at 23:30');
  assert.deepEqual(pushEvents(s, v, IL(6, 59)), [], 'quiet at 06:59');
  assert.deepEqual(pushEvents({ ...s, push: { ...s.push, prefs: { library: false, news: false } } }, v, IL(11)), []);
  assert.deepEqual(pushEvents({ ...s, push: { subs: [] } }, v, IL(11)), [], 'no device, nothing');
});

test('the morning news: once, after the quiet hours, with a badge for the icon; not when already read', () => {
  const daily = { date: '2026-11-26', lead: 'TSMC מתחילה ייצור המוני ב־2 ננומטר' };
  const s = state({ user: { settings: {} } });
  const ev = pushEvents(s, view({ daily }), IL(7, 30));
  assert.equal(ev.length, 1);
  assert.deepEqual(ev[0], { key: 'daily:2026-11-26', kind: 'daily', title: 'חדשות הבוקר', body: daily.lead, url: '/#/daily', badge: 1 });
  assert.deepEqual(pushEvents(s, view({ daily }), IL(6, 30)), [], 'not before 07:00');
  assert.deepEqual(pushEvents(state({ user: { settings: { newsSeen: '2026-11-26' } } }), view({ daily }), IL(9)), [], 'already read');
  assert.deepEqual(pushEvents({ ...s, push: { ...s.push, prefs: { daily: false } } }, view({ daily }), IL(9)), [], 'switched off');
  assert.deepEqual(pushEvents(s, view({ daily: { ...daily, date: '2026-11-25' } }), IL(9)), [], 'yesterday’s edition is not this morning’s news');
  assert.deepEqual(pushEvents(s, view(), IL(9)), [], 'no edition (or not in the trial): nothing');
});

test('the evening digest: from 20:00, only what is due tomorrow and still open', () => {
  const tasks = [
    { id: 'a', title: 'תרגיל 3', courseId: 1, due: IL(23, 59, 27) },
    { id: 'b', title: 'דוח מעבדה', courseId: 1, due: IL(12, 0, 27) },
    { id: 'c', title: 'הוגש', courseId: 1, due: IL(12, 0, 27), done: true },
    { id: 'd', title: 'מחרתיים', courseId: 1, due: IL(12, 0, 28) },
    { id: 'e', title: 'מוסתר', courseId: 2, due: IL(12, 0, 27) },
  ];
  assert.equal(pushEvents(state(), view({ tasks }), IL(DIGEST_HOUR - 1, 30)).length, 0, 'not before 20:00');
  const [d] = pushEvents(state(), view({ tasks }), IL(DIGEST_HOUR, 30));
  assert.equal(d.key, 'due:2026-11-27');
  assert.equal(d.title, 'מחר 2 הגשות');
  assert.match(d.body, /^דוח מעבדה · תרגיל 3$/);
  const [one] = pushEvents(state(), view({ tasks: tasks.slice(0, 1) }), IL(21));
  assert.equal(one.title, 'מחר: תרגיל 3');
  assert.equal(one.body, 'מכניקה · עד 23:59');
});

function memStore(s) {
  return { load: async () => structuredClone(s), update: async (fn) => { fn(s); return structuredClone(s); }, get s() { return s; } };
}

test('each thing is pushed once; a device the service says is gone is removed', async () => {
  const st = memStore(state({ moodle: { news: [{ id: 'forum-1', source: 'forum', courseId: 1, subject: 'חדש', time: IL(10) }] } }));
  sent = [];
  assert.equal((await pushPass(st, () => view(), { now: IL(11) })).sent, 1);
  assert.equal((await pushPass(st, () => view(), { now: IL(12) })).sent, 0, 'second pass: nothing new');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, '/#/news');

  st.s.moodle.news.push({ id: 'forum-2', source: 'forum', courseId: 1, subject: 'עוד', time: IL(12) });
  _setPushSender(async () => { throw Object.assign(new Error('gone'), { statusCode: 410 }); });
  await pushPass(st, () => view(), { now: IL(13) });
  assert.equal(st.s.push.subs.length, 0);
  _setPushSender(async (sub, payload) => { sent.push({ to: sub.endpoint, ...payload }); });
});

test('quiet: what the person just did in the app is remembered, not pushed', async () => {
  const st = memStore(state());
  sent = [];
  const v = () => view({ libNews: [{ id: 'lib-b-1', subject: 'הוזמן', message: '', time: IL(10) }] });
  assert.equal((await pushPass(st, v, { now: IL(11), quiet: true })).marked, 1);
  assert.equal((await pushPass(st, v, { now: IL(12) })).sent, 0);
  assert.equal(sent.length, 0);
});

test('more than 4 at once: the first 3 and one "and N more"', async () => {
  const news = Array.from({ length: 6 }, (_, i) => ({ id: `forum-${i}`, source: 'forum', courseId: 1, subject: `הודעה ${i}`, time: IL(10) }));
  const st = memStore(state({ moodle: { news } }));
  sent = [];
  await pushPass(st, () => view(), { now: IL(11) });
  assert.equal(sent.length, 4);
  assert.equal(sent[3].title, 'ועוד 3 עדכונים');
});

test('API: a device is signed up; everyone gets the polish, and POLISH_FOR_EVERYONE=0 takes it back', async () => {
  let r = await call('GET', '/api/state');
  assert.equal(r.data.preview, true);
  assert.deepEqual(r.data.push, { configured: true, publicKey: 'BPublicKeyForTests', devices: 0, prefs: { library: true, deadlines: true, news: true, daily: true } });
  assert.equal((await call('POST', '/api/push/subscribe', { subscription: { ...SUB, endpoint: 'https://evil.example/x' } })).status, 400);
  r = await call('POST', '/api/push/subscribe', { subscription: SUB });
  assert.equal(r.status, 200);
  assert.equal(r.data.push.devices, 1);
  assert.equal(JSON.stringify(r.data).includes(SUB.endpoint), false, 'the device address never goes back to the browser');
  r = await call('PUT', '/api/push/prefs', { news: false, bogus: true });
  assert.deepEqual(r.data.push.prefs, { library: true, deadlines: true, news: false, daily: true });
  sent = [];
  r = await call('POST', '/api/push/test');
  assert.equal(r.data.sent, 1);
  assert.equal(sent[0].tag, 'test');

  process.env.OWNER_MOODLE_UID = 'someoneelse';
  try {
    r = await call('GET', '/api/state');
    assert.equal(r.data.preview, true, 'not the owner, and still the polish');
    assert.equal(r.data.lab, true, 'and the later trials too');
    process.env.LAB_FOR_EVERYONE = '0';
    assert.equal((await call('GET', '/api/state')).data.lab, false, 'LAB_FOR_EVERYONE=0: the trials are the owner’s again');
    assert.equal((await call('GET', '/api/daily-news')).status, 403);
    delete process.env.LAB_FOR_EVERYONE;
    assert.equal(r.data.push.configured, true);
    process.env.POLISH_FOR_EVERYONE = '0';
    r = await call('GET', '/api/state');
    assert.equal(r.data.preview, false);
    assert.equal(r.data.push, null);
    assert.equal((await call('POST', '/api/push/subscribe', { subscription: SUB })).status, 403);
    assert.equal((await call('POST', '/api/push/test')).status, 403);
    process.env.PREVIEW_UIDS = `x1, ${OWNER}`;
    assert.equal((await call('GET', '/api/state')).data.preview, true, 'PREVIEW_UIDS lets someone in');
  } finally { process.env.OWNER_MOODLE_UID = OWNER; delete process.env.PREVIEW_UIDS; delete process.env.POLISH_FOR_EVERYONE; }

  r = await call('DELETE', '/api/push/subscribe', { endpoint: SUB.endpoint });
  assert.equal(r.data.push.devices, 0);
});

test('the hourly push run needs the cron secret', async () => {
  assert.equal((await call('GET', '/api/cron/push')).status, 401);
  const r = await call('GET', '/api/cron/push', undefined, { authorization: 'Bearer push-cron' });
  assert.equal(r.status, 200);
  assert.equal(r.data.ok, true);
});

test('lighter state: materials come on their own, and an unchanged state answers 304', async () => {
  const st = await realFetch(`${base}/api/state`, { headers: { 'x-mo': '1', cookie } });
  const tag = st.headers.get('etag');
  const data = await st.json();
  assert.equal(data.moodle.contents, undefined, 'no materials tree in the state');
  assert.equal(typeof data.moodle.contentsRev, 'string');
  const again = await realFetch(`${base}/api/state`, { headers: { 'x-mo': '1', cookie, 'if-none-match': tag } });
  assert.equal(again.status, 304);
  const c = await call('GET', '/api/contents');
  assert.equal(c.data.rev, data.moodle.contentsRev);
  assert.ok(Object.keys(c.data.contents).length > 0, 'the demo courses have materials');

  process.env.OWNER_MOODLE_UID = 'someoneelse';
  process.env.POLISH_FOR_EVERYONE = '0';
  try {
    const out = (await call('GET', '/api/state')).data;
    assert.ok(out.moodle.contents && Object.keys(out.moodle.contents).length, 'polish taken back: the state is as before');
    assert.equal(out.moodle.contentsRev, undefined);
  } finally { process.env.OWNER_MOODLE_UID = OWNER; delete process.env.POLISH_FOR_EVERYONE; }
});
