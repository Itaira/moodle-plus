// Library study rooms: the booking engine against a fake copy of the library's Booked Scheduler site
// (form login, the 7-day rule on the END of a booking, one booking a day, room conflicts), with a fake clock.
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
process.env.SESSION_SECRET = 'test-secret';
delete process.env.LIBRARY_USER;
delete process.env.LIBRARY_PASSWORD;
process.env.TZ = 'UTC'; // like a Vercel function; the library's times must still be Israel time
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-lib-'));

const L = await import('../lib/library.js');
const { sessionCookie } = await import('../lib/auth.js');
const SESSION = sessionCookie('testuser', false).split(';')[0];
const { emptyState } = await import('../lib/store.js');

const HOUR = 3600_000;
const WEEK = 7 * 24 * HOUR;
const IL = (date, h, m = 0, s = 0) => L.zoned(date, h) + m * 60_000 + s * 1000;

function memStore() {
  let state = emptyState();
  return {
    load: async () => structuredClone(state),
    update: async (fn) => { const s = structuredClone(state); await fn(s); state = s; return structuredClone(s); },
    get lib() { return L.getLib(state); },
  };
}

/** A fake library site + a fake clock. Each request takes 50 ms; `skew` makes the site's clock run behind ours. */
function world(startAt, { skew = 0, lag = 0 } = {}) {
  const w = { now: startAt, reservations: [], saves: [], logins: 0, loginsBy: [], deleted: [], nextRef: 1, feedCalls: 0 };
  const ACCOUNTS = { stud: 'pw', friend: 'pw2' };
  w.clock = () => w.now;
  // `lag`: the site decides a booking request when it arrives but answers `lag` ms later (as at a real opening second).
  // A held answer is released when the fake clock reaches it, or, if the engine only waits for answers, at once.
  const held = [];
  const release = () => { for (const h of held.splice(0)) { if (h.at <= w.now) h.go(); else held.push(h); } };
  const answerLater = () => new Promise((go) => {
    const h = { at: w.now + lag, go };
    held.push(h);
    setImmediate(() => { if (held.includes(h)) { held.splice(held.indexOf(h), 1); w.now = Math.max(w.now, h.at); go(); } });
  });
  w.sleep = async (ms) => { w.now += Math.max(0, ms); release(); };
  const resp = (status, body, cookies = []) => ({
    ok: status < 400, status, headers: { getSetCookie: () => cookies, get: () => null },
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)), json: async () => (typeof body === 'string' ? JSON.parse(body) : body),
  });
  w.fetch = async (url, opts = {}) => {
    w.now += 25;
    try {
      const u = new URL(url);
      const p = u.pathname.replace('/scilib/Web/', '');
      const who = /PHPSESSID=ok-(\w+)/.exec(opts.headers?.cookie || '')?.[1] || null;
      const signedIn = !!who;
      if (p === 'index.php' && opts.method === 'POST') {
        const b = new URLSearchParams(opts.body);
        w.logins++;
        const ok = ACCOUNTS[b.get('email')] !== undefined && ACCOUNTS[b.get('email')] === b.get('password');
        if (ok) w.loginsBy.push(b.get('email'));
        return resp(302, '', ok ? [`PHPSESSID=ok-${b.get('email')}; path=/scilib/Web; HttpOnly`] : []);
      }
      if (p === 'index.php') return resp(200, 'log in');
      if (p === 'reservation/') return resp(200, signedIn ? 'const csrf = "TOK";\n const userId = 777;' : 'Log In');
      if (p === 'schedule.php') return resp(200, { reservations: signedIn ? w.reservations.map((r) => ({ ResourceId: r.roomId, StartDate: String(r.start / 1000), EndDate: String(r.end / 1000), ReferenceNumber: r.ref, IsOwner: !!r.mine })) : [] });
      if (p === 'view-schedule.php') {
        w.feedCalls++;
        return resp(200, { reservations: w.reservations.map((r) => ({ ResourceId: r.roomId, StartDate: String(r.start / 1000), EndDate: String(r.end / 1000), ReferenceNumber: r.ref, Label: 'Another Student' })) });
      }
      if (p === 'api/reservation.php') {
        if (!signedIn || opts.headers['x-csrf-token'] !== 'TOK') return resp(403, 'no');
        if (u.searchParams.get('api') === 'delete') {
          const { referenceNumber } = JSON.parse(opts.body);
          w.reservations = w.reservations.filter((r) => r.ref !== referenceNumber);
          w.deleted.push(referenceNumber);
          return resp(200, { data: { success: true, errors: [] } });
        }
        const action = u.searchParams.get('action');
        const { reservation: r } = JSON.parse(opts.body.get('request'));
        const start = Date.parse(r.start);
        const end = Date.parse(r.end);
        const roomId = r.resourceIds[0];
        const fail = async (msg) => { w.saves.push({ action, roomId, start, end, at: w.now, ok: false, msg }); if (lag) await answerLater(); return resp(200, { success: true, data: { referenceNumber: null, success: false, errors: [msg] } }); };
        if (end > w.now - skew + WEEK) return fail('This reservation cannot be made this far in the future. The latest date and time that can be reserved is soon.');
        const others = w.reservations.filter((x) => x.ref !== r.referenceNumber);
        if (action === 'create' && others.some((x) => x.mine && (x.by ?? 'stud') === who && L.localDate(x.start) === L.localDate(start))) return fail('On All Schedules for All Resources users in All Groups are limited to 1.00 reservations every 1 days Including Completed Reservations.');
        if (others.some((x) => x.roomId === roomId && x.start < end && x.end > start)) return fail('There are conflicting reservations on the following dates: Room');
        let ref = r.referenceNumber;
        if (action === 'create') { ref = `REF${w.nextRef++}`; w.reservations.push({ ref, roomId, start, end, mine: true, by: who }); } else Object.assign(w.reservations.find((x) => x.ref === ref), { start, end });
        w.saves.push({ action, roomId, start, end, at: w.now, ok: true });
        if (lag) await answerLater();
        return resp(200, { success: true, data: { referenceNumber: ref, success: true, errors: [] } });
      }
      return resp(404, 'nope');
    } finally { w.now += 25; }
  };
  w.store = memStore();
  w.run = (extra = {}) => L.runLibrary({
    store: w.store, clock: w.clock, sleep: w.sleep, feed: (date) => L.fetchBusy(date, w.fetch),
    makeClient: () => new L.LibraryClient({ user: 'stud', password: 'pw', fetchImpl: w.fetch }), ...extra,
  });
  w.other = (roomId, date, h0, h1) => w.reservations.push({ ref: `OTHER${w.reservations.length}`, roomId, start: IL(date, h0), end: IL(date, h1) });
  w.booking = () => w.store.lib.bookings.find((b) => b.date === '2026-11-18');
  return w;
}
/** Each distinct change the site accepted, in order: on the hour the bot sends a burst, so one change may arrive several times. */
const accepted = (w) => [...new Set(w.saves.filter((x) => x.ok).map((x) => `${x.action}@${new Date(x.end).getUTCHours()}`))].map((k) => k.split('@')[0]);
const R018 = 28;
const R019 = 29;
async function addRule(w, rule = { day: 3, start: '18:00', end: '21:00', rooms: [R018, R019] }) {
  await w.store.update((s) => { const lib = L.getLib(s); lib.rules.push({ id: 'r1', ...L.cleanRule(rule) }); L.ensureInstances(lib, w.now); });
}

test('library times are Israel wall-clock, in winter and summer, whatever the server zone', () => {
  assert.equal(new Date(L.zoned('2026-11-18', 18)).toISOString(), '2026-11-18T16:00:00.000Z');
  assert.equal(new Date(L.zoned('2026-07-01', 18)).toISOString(), '2026-07-01T15:00:00.000Z');
  assert.equal(L.localDate(Date.UTC(2026, 10, 18, 22, 30)), '2026-11-19');
  assert.equal(L.dowOf('2026-11-18'), 3);
});

test('a booking opens by its END: each hour of 18–21 opens one hour later', () => {
  const b = { date: '2026-11-18', start: '18:00', end: '21:00' };
  assert.equal(L.allowedEndHour(b, IL('2026-11-11', 18, 59, 59)), null);
  assert.equal(L.allowedEndHour(b, IL('2026-11-11', 19)), 19);
  assert.equal(L.allowedEndHour(b, IL('2026-11-11', 20, 30)), 20);
  assert.equal(L.allowedEndHour(b, IL('2026-11-11', 23)), 21);
});

test('requests are validated: days, hours, length, rooms', () => {
  assert.throws(() => L.cleanRule({ day: 5, start: '10:00', end: '12:00', rooms: [R018] }));
  assert.throws(() => L.cleanRule({ day: 3, start: '10:00', end: '14:00', rooms: [R018] }), /3/);
  assert.throws(() => L.cleanRule({ day: 3, start: '19:00', end: '22:00', rooms: [R018] }));
  assert.throws(() => L.cleanRule({ day: 3, start: '10:00', end: '12:00', rooms: [9999] }));
  assert.deepEqual(L.cleanRule({ day: 3, start: '18:00', end: '21:00', rooms: [R018, R018, R019] }).rooms, [R018, R019]);
  assert.throws(() => L.cleanBooking({ date: '2026-11-20', start: '10:00', end: '11:00', rooms: [R018] }, IL('2026-11-11', 12)), /א׳ עד ה׳/);
  assert.throws(() => L.cleanBooking({ date: '2026-11-10', start: '10:00', end: '11:00', rooms: [R018] }, IL('2026-11-11', 12)), /עבר/);
});

test('a weekly rule becomes the next two weeks, and nothing happens before the hour opens', async () => {
  const w = world(IL('2026-11-11', 18, 30));
  await addRule(w);
  assert.deepEqual(w.store.lib.bookings.map((b) => b.date), ['2026-11-18', '2026-11-25']);
  const out = await w.run();
  assert.equal(w.logins, 0, 'no login when nothing can be booked');
  assert.equal(out.did, 0);
  assert.equal(w.booking().status, 'waiting');
});

test('at the exact hour: waits, books the first hour in the first-choice room, retries "too early" answers', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20), { skew: 180 }); // the site's clock is 180 ms behind ours
  await addRule(w);
  await w.run();
  const T = IL('2026-11-11', 19);
  const b = w.booking();
  assert.equal(b.status, 'booked');
  assert.equal(b.roomId, R018);
  assert.equal(b.bookedEnd, '19:00');
  assert.equal(b.ref, 'REF1');
  assert.ok(w.saves.length >= 2 && !w.saves[0].ok && /far in the future/.test(w.saves[0].msg), 'first tries were too early and were retried');
  const win = w.saves.find((x) => x.ok);
  assert.ok(win.at >= T && win.at < T + 1000, `booked within a second of the opening (${win.at - T} ms)`);
  assert.ok(w.saves[0].at > T - 500, 'did not start hammering long before the hour');
  assert.equal(w.feedCalls, 0, 'no availability read at the opening second');
  const news = w.store.lib.news;
  assert.equal(news.length, 1);
  assert.match(news[0].subject, /הוזמן חדר 018 ליום ד׳ 18\.11, 18:00–19:00/);
  assert.match(news[0].message, /תוארך/);
  assert.equal(news[0].source, 'library');
});

test('then extends the same booking hour by hour and reports when it is complete', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  await w.run();
  w.now = IL('2026-11-11', 19, 59, 30);
  await w.run();
  assert.equal(w.booking().bookedEnd, '20:00');
  w.now = IL('2026-11-11', 20, 59, 30);
  await w.run();
  const b = w.booking();
  assert.equal(b.bookedEnd, '21:00');
  assert.equal(w.reservations.filter((r) => r.mine).length, 1, 'still one booking at the library');
  assert.equal(w.reservations[0].end, IL('2026-11-18', 21));
  assert.deepEqual(accepted(w), ['create', 'update', 'update']);
  assert.match(w.store.lib.news.at(-1).subject, /ההזמנה הושלמה: חדר 018, יום ד׳ 18\.11, 18:00–21:00/);
  assert.equal(w.store.lib.news.length, 2, 'one message when booked, one when complete');
  w.now = IL('2026-11-11', 21, 59, 30);
  const logins = w.logins;
  await w.run();
  assert.equal(w.logins, logins, 'nothing left to do: no login');
});

test('first choice taken at the opening second: falls back to the next room in the student’s order', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  w.other(R018, '2026-11-18', 18, 19);
  await w.run();
  assert.equal(w.booking().roomId, R019);
  assert.match(w.store.lib.news[0].subject, /חדר 019/);
});

test('extension blocked by someone else: keeps what it has, says so once, the day shows only the booked hour', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  await w.run();
  w.other(R018, '2026-11-18', 19, 21);
  w.now = IL('2026-11-11', 19, 59, 30);
  await w.run();
  w.now = IL('2026-11-11', 20, 59, 30);
  await w.run();
  const b = w.booking();
  assert.equal(b.status, 'booked');
  assert.equal(b.bookedEnd, '19:00');
  assert.equal(b.blocked, true);
  assert.equal(w.store.lib.news.filter((n) => /לא הוארכה/.test(n.subject)).length, 1);
});

test('the library’s one-a-day limit ends the attempt with a clear message', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  w.reservations.push({ ref: 'MINE', roomId: 23, start: IL('2026-11-18', 9), end: IL('2026-11-18', 10), mine: true });
  await w.run();
  const b = w.booking();
  assert.equal(b.status, 'failed');
  assert.match(b.note, /אחת ביום/);
  assert.equal(w.store.lib.news.at(-1).ok, false);
});

test('a booking that already exists at the library (same start) is taken over and extended, not reported as a failure', async () => {
  const w = world(IL('2026-11-11', 19, 30));
  w.reservations.push({ ref: 'HAND', roomId: 125, start: IL('2026-11-18', 18), end: IL('2026-11-18', 19), mine: true });
  await addRule(w);
  await w.run();
  let b = w.booking();
  assert.equal(b.status, 'booked');
  assert.equal(b.ref, 'HAND');
  assert.equal(b.roomId, 125);
  assert.equal(b.bookedEnd, '19:00');
  assert.match(w.store.lib.news.at(-1).subject, /נמצאה הזמנה קיימת שלך: חדר 108/);
  w.now = IL('2026-11-11', 19, 59, 30);
  await w.run();
  b = w.booking();
  assert.equal(b.bookedEnd, '20:00');
  assert.equal(w.reservations.length, 1);
});

test('already open (added late): reads the public schedule and takes the best free room, no blind tries', async () => {
  const w = world(IL('2026-11-12', 10, 5));
  await w.store.update((s) => { L.getLib(s).bookings.push({ id: 'b1', ruleId: null, ...L.cleanBooking({ date: '2026-11-18', start: '18:00', end: '21:00', rooms: [R018, R019, 125] }, w.now), status: 'waiting' }); });
  w.other(R018, '2026-11-18', 18, 19); // first choice taken from the start
  w.other(R019, '2026-11-18', 20, 21); // second choice free for two hours only
  await w.run();
  const b = w.booking();
  assert.equal(b.roomId, 125, 'the room with the whole block free wins over the order');
  assert.equal(b.bookedEnd, '21:00');
  assert.deepEqual(w.saves.map((x) => [x.action, x.roomId, x.ok]), [['create', 125, true]]);
});

test('everything taken: keeps watching every hour and books when someone cancels; gives up at the start time', async () => {
  const w = world(IL('2026-11-12', 10, 5));
  await w.store.update((s) => { L.getLib(s).bookings.push({ id: 'b1', ruleId: null, ...L.cleanBooking({ date: '2026-11-18', start: '18:00', end: '20:00', rooms: [R018] }, w.now), status: 'waiting' }); });
  w.other(R018, '2026-11-18', 17, 20);
  await w.run();
  assert.equal(w.booking().status, 'trying');
  assert.equal(w.booking().start, '19:00', '18:00 taken: the next hour is tried too, and it is taken as well');
  assert.equal(w.booking().wantedStart, '18:00');
  assert.equal(w.saves.length, 0, 'no write attempts while the schedule shows the room taken');
  w.now += HOUR;
  await w.run();
  assert.equal(w.store.lib.news.length, 2, 'told once that it moved and once that it is full, not every hour');
  w.reservations.length = 0; // the other group cancelled
  w.now += HOUR;
  await w.run();
  assert.equal(w.booking().status, 'booked');
  assert.equal(w.booking().start, '18:00', 'the freed first hour brings the start back');
  assert.equal(w.booking().bookedEnd, '20:00');

  const w2 = world(IL('2026-11-12', 10, 5));
  await w2.store.update((s) => { L.getLib(s).bookings.push({ id: 'b1', ruleId: null, ...L.cleanBooking({ date: '2026-11-18', start: '18:00', end: '20:00', rooms: [R018] }, w2.now), status: 'waiting' }); });
  w2.other(R018, '2026-11-18', 17, 20);
  await w2.run();
  w2.now = IL('2026-11-18', 19, 0, 5);
  await w2.run();
  assert.equal(w2.booking().status, 'failed');
});

test('wrong password: one clear message, bookings stay waiting', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  const bad = () => new L.LibraryClient({ user: 'stud', password: 'wrong', fetchImpl: w.fetch });
  await w.run({ makeClient: bad });
  w.now = IL('2026-11-11', 19, 59, 20);
  await w.run({ makeClient: bad });
  assert.equal(w.booking().status, 'waiting');
  assert.equal(w.store.lib.news.length, 1);
  assert.match(w.store.lib.lastError, /נכשלה/);
});

test('cancelling removes the booking at the library; a rule’s week stays skipped and is not booked again', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  await w.run();
  const id = w.booking().id;
  await L.cancelBooking({ store: w.store, id, clock: w.clock, makeClient: () => new L.LibraryClient({ user: 'stud', password: 'pw', fetchImpl: w.fetch }) });
  assert.deepEqual(w.deleted, ['REF1']);
  assert.equal(w.booking().status, 'skipped');
  w.now = IL('2026-11-11', 19, 59, 30);
  await w.run();
  assert.equal(w.reservations.length, 0);
  assert.equal(w.store.lib.bookings.filter((b) => b.date === '2026-11-18').length, 1);
});

test('the public schedule is reduced to rooms and hours: other students’ names never leave this module', async () => {
  const w = world(IL('2026-11-12', 10));
  w.other(R018, '2026-11-18', 18, 20);
  const busy = await L.fetchBusy('2026-11-18', w.fetch);
  assert.ok(!JSON.stringify(busy).includes('Another Student'));
  const taken = L.busyHours(busy, '2026-11-18');
  assert.deepEqual(taken[R018], [18, 19]);
  assert.deepEqual(taken[R019], []);
});

// ---- through the HTTP API ----
let app;
let base;
const call = async (method, p, body, headers = {}) => {
  const res = await fetch(`${base}${p}`, { method, headers: { 'x-mo': '1', cookie: SESSION, ...(body ? { 'content-type': 'application/json' } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
};
before(async () => {
  const { handleApi } = await import('../lib/app.js');
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => app.close());

test('API: rules and one-off bookings are saved, shown as blocks the planner avoids, and can be adjusted per week', async () => {
  await call('PUT', '/api/settings', { autoPlan: true });
  let r = await call('POST', '/api/library/rules', { day: 3, start: '18:00', end: '21:00', rooms: [R018, R019] });
  assert.equal(r.status, 200);
  assert.equal(r.data.library.configured, false);
  assert.equal(r.data.library.rooms.length, 11);
  const lib = r.data.user.library;
  assert.equal(lib.rules.length, 1);
  assert.ok(lib.bookings.length >= 2 && lib.bookings.every((b) => b.status === 'waiting' && L.dowOf(b.date) === 3));
  const blk = r.data.library.blocks[0];
  assert.equal(blk.id, `lib-${lib.bookings[0].id}`);
  assert.equal(blk.end - blk.start, 3 * HOUR);
  assert.equal(blk.state, 'עוד לא הוזמן');
  assert.ok(!r.data.plan.sessions.some((s) => s.start < blk.end && s.end > blk.start), 'no auto study on the room time');

  const first = lib.bookings[0];
  r = await call('PUT', `/api/library/bookings/${first.id}`, { start: '17:00', end: '19:00', rooms: [125] });
  assert.equal(r.data.user.library.bookings.find((b) => b.id === first.id).start, '17:00');
  r = await call('DELETE', `/api/library/bookings/${first.id}`);
  assert.equal(r.data.user.library.bookings.find((b) => b.id === first.id).status, 'skipped');
  assert.ok(!r.data.library.blocks.some((b) => b.bookingId === first.id));
  r = await call('PUT', `/api/library/bookings/${first.id}`, { restore: true });
  assert.equal(r.data.user.library.bookings.find((b) => b.id === first.id).status, 'waiting');

  r = await call('PUT', `/api/library/rules/${lib.rules[0].id}`, { active: false });
  assert.equal(r.data.user.library.bookings.filter((b) => b.status === 'waiting').length, 0, 'pausing a rule removes its unbooked weeks');
  r = await call('DELETE', `/api/library/rules/${lib.rules[0].id}`);
  assert.equal(r.data.user.library.rules.length, 0);

  assert.equal((await call('POST', '/api/library/rules', { day: 6, start: '18:00', end: '21:00', rooms: [R018] })).status, 400);
  assert.equal((await call('POST', '/api/library/bookings', { date: '2020-01-01', start: '10:00', end: '11:00', rooms: [R018] })).status, 400);
});

test('API: the hourly trigger needs its secret, and the library password never reaches the browser', async () => {
  assert.equal((await call('POST', '/api/cron/library')).status, 401);
  process.env.LIBRARY_CRON_SECRET = 'cron-secret';
  assert.equal((await call('POST', '/api/cron/library', null, { authorization: 'Bearer wrong' })).status, 401);
  const ok = await call('POST', '/api/cron/library', null, { authorization: 'Bearer cron-secret' });
  assert.deepEqual(ok.data, { skipped: 'not configured' });
  process.env.LIBRARY_USER = 'stud-user-name';
  process.env.LIBRARY_PASSWORD = 'super-secret-pw';
  assert.equal((await call('GET', '/api/state')).data.library.configured, false, 'the server\'s library login is the owner\'s alone');
  process.env.OWNER_MOODLE_UID = 'testuser';
  const st = await call('GET', '/api/state');
  assert.equal(st.data.library.configured, true);
  assert.ok(!JSON.stringify(st.data).includes('super-secret-pw') && !JSON.stringify(st.data).includes('stud-user-name'));
  const run = await call('GET', '/api/cron/library', null, { authorization: 'Bearer cron-secret' });
  assert.equal(run.data.ok, true); // nothing to book: returns without contacting the library
  delete process.env.LIBRARY_USER; delete process.env.LIBRARY_PASSWORD; delete process.env.LIBRARY_CRON_SECRET; delete process.env.OWNER_MOODLE_UID;
});

// Without a trigger nothing books by itself (2026-11-16: a friend's bookings only moved when they pressed "בדיקה עכשיו").
test('the deployed app carries its own hourly trigger, and the route answers it', async () => {
  const cfg = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
  const hourly = Object.values(cfg.schedules || {}).filter((s) => s.path === '/api/cron/library');
  assert.equal(hourly.length, 1, 'one schedule calls the library run');
  assert.match(hourly[0].schedule, /^\d+ \* \* \* \*$/, 'every hour');
  assert.equal(hourly[0].requestMethod, 'GET');
  // Vercel sends a path schedule `Authorization: Bearer $CRON_SECRET`.
  process.env.CRON_SECRET = 'vercel-cron-secret';
  const r = await call(hourly[0].requestMethod, hourly[0].path, null, { authorization: 'Bearer vercel-cron-secret' });
  assert.equal(r.status, 200);
  delete process.env.CRON_SECRET;
});

// ---- each person's own library login (sealed), and the hourly run for everyone ----
const OWNER = 'testuser';
const FRIEND = 'friend1';
const FRIEND_SESSION = sessionCookie(FRIEND, false).split(';')[0];
const asFriend = { cookie: FRIEND_SESSION };
const waiting = (date = '2026-11-18') => ({ id: `b-${Math.random().toString(36).slice(2, 8)}`, ruleId: null, date, start: '18:00', end: '19:00', rooms: [R018, R019], status: 'waiting', createdAt: 1 });
async function perUserWorld() {
  const { _setLibraryEnv, getStore } = await import('../lib/app.js');
  const w = world(IL('2026-11-12', 10));
  _setLibraryEnv({ fetchImpl: w.fetch, clock: w.clock, sleep: w.sleep });
  process.env.OWNER_MOODLE_UID = OWNER;
  process.env.LIBRARY_ENC_KEY = 'e'.repeat(40);
  process.env.LIBRARY_CRON_SECRET = 'cron-secret';
  const mine = (uid) => getStore().forUser(uid);
  const done = () => { _setLibraryEnv(null); for (const k of ['OWNER_MOODLE_UID', 'LIBRARY_ENC_KEY', 'LIBRARY_CRON_SECRET', 'LIBRARY_USER', 'LIBRARY_PASSWORD']) delete process.env[k]; };
  return { w, mine, done, getStore };
}
const cron = () => call('POST', '/api/cron/library', null, { authorization: 'Bearer cron-secret' });

test('saving a library login seals it and never sends it back', async () => {
  const x = await perUserWorld();
  try {
    const r = await call('PUT', '/api/library/account', { user: 'friend', password: 'pw2' }, asFriend);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.equal(r.data.library.configured, true);
    assert.deepEqual(r.data.library.account, { user: 'fr•••', source: 'saved' });
    assert.equal(r.data.library.canSave, true);
    const saved = (await x.mine(FRIEND).load()).libraryCred;
    assert.equal(saved.user, 'friend');
    assert.match(saved.enc, /^v1\./);
    assert.ok(!JSON.stringify(saved).includes('pw2'), 'the password is not stored in the clear');
    const st = await call('GET', '/api/state', null, asFriend);
    for (const body of [JSON.stringify(r.data), JSON.stringify(st.data)]) {
      assert.ok(!body.includes('pw2') && !body.includes(saved.enc) && !body.includes('libraryCred') && !body.includes('"friend"'));
    }
    assert.equal((await x.getStore().users()).find((u) => u.uid === FRIEND).hasLibrary, true);
    assert.equal((await call('GET', '/api/state')).data.library.configured, false, 'someone else is not configured by my login');
  } finally { x.done(); }
});

test('a wrong library password is refused and nothing is saved', async () => {
  const x = await perUserWorld();
  try {
    await x.mine(FRIEND).update((s) => { s.libraryCred = null; });
    const r = await call('PUT', '/api/library/account', { user: 'friend', password: 'nope' }, asFriend);
    assert.equal(r.status, 400);
    assert.equal(r.data.code, 'badlogin');
    assert.equal((await x.mine(FRIEND).load()).libraryCred, null);
    for (const body of [{ user: '', password: 'x' }, { user: 'friend' }, { user: 'u'.repeat(201), password: 'x' }, { user: 'friend', password: 'p'.repeat(201) }]) {
      assert.equal((await call('PUT', '/api/library/account', body, asFriend)).data.code, 'badinput');
    }
  } finally { x.done(); }
});

test('without LIBRARY_ENC_KEY the login cannot be saved', async () => {
  const x = await perUserWorld();
  try {
    delete process.env.LIBRARY_ENC_KEY;
    const r = await call('PUT', '/api/library/account', { user: 'friend', password: 'pw2' }, asFriend);
    assert.equal(r.status, 400);
    assert.equal(r.data.code, 'nokey');
    assert.equal((await call('GET', '/api/state', null, asFriend)).data.library.canSave, false);
  } finally { x.done(); }
});

test('a login that can no longer be opened is reported, not fatal', async () => {
  const x = await perUserWorld();
  try {
    assert.equal((await call('PUT', '/api/library/account', { user: 'friend', password: 'pw2' }, asFriend)).status, 200);
    process.env.LIBRARY_ENC_KEY = 'z'.repeat(40); // the server key changed
    const st = await call('GET', '/api/state', null, asFriend);
    assert.equal(st.status, 200);
    assert.equal(st.data.library.configured, false);
    assert.equal(st.data.library.accountBroken, true);
    assert.equal(st.data.library.account.user, 'fr•••');
    await x.mine(FRIEND).update((s) => { L.getLib(s).bookings = [waiting()]; });
    const run = await cron();
    assert.equal(run.status, 200);
    assert.equal(x.w.logins, 1, 'only the sign-in check when saving: nothing is tried with a login that cannot be opened');
    assert.equal((await call('DELETE', '/api/library/account', null, asFriend)).data.library.account, null);
    assert.equal((await x.getStore().users()).find((u) => u.uid === FRIEND).hasLibrary, false);
    await x.mine(FRIEND).update((s) => { L.getLib(s).bookings = []; });
  } finally { x.done(); }
});

test('the server\'s own library login belongs to the owner only', async () => {
  const x = await perUserWorld();
  try {
    process.env.LIBRARY_USER = 'stud';
    process.env.LIBRARY_PASSWORD = 'pw';
    const owner = (await call('GET', '/api/state')).data.library;
    assert.equal(owner.configured, true);
    assert.deepEqual(owner.account, { user: 'st•••', source: 'env' });
    const friend = (await call('GET', '/api/state', null, asFriend)).data.library;
    assert.equal(friend.configured, false);
    assert.equal(friend.account, null);
  } finally { x.done(); }
});

test('the hourly run books for each person with their own login, the owner first', async () => {
  const x = await perUserWorld();
  try {
    process.env.LIBRARY_USER = 'stud'; // the owner's login still comes from the server
    process.env.LIBRARY_PASSWORD = 'pw';
    assert.equal((await call('PUT', '/api/library/account', { user: 'friend', password: 'pw2' }, asFriend)).status, 200);
    x.w.loginsBy.length = 0;
    await x.mine(OWNER).update((s) => { L.getLib(s).bookings = [waiting()]; });
    await x.mine(FRIEND).update((s) => { L.getLib(s).bookings = [waiting()]; });
    const run = await cron();
    assert.equal(run.status, 200, JSON.stringify(run.data));
    assert.deepEqual(run.data, { ok: true, did: 2, users: 2, failed: 0 });
    assert.deepEqual(x.w.loginsBy, ['stud', 'friend'], 'the owner goes first');
    const made = x.w.reservations.filter((r) => r.mine);
    assert.deepEqual(made.map((r) => r.by).sort(), ['friend', 'stud']);
    assert.equal(made.find((r) => r.by === 'stud').roomId, R018);
    assert.equal(made.find((r) => r.by === 'friend').roomId, R019, 'the friend gets the next room in their list');
    assert.equal(L.getLib(await x.mine(OWNER).load()).bookings[0].status, 'booked');
    assert.equal(L.getLib(await x.mine(FRIEND).load()).bookings[0].status, 'booked');
    assert.notEqual(L.getLib(await x.mine(OWNER).load()).bookings[0].ref, L.getLib(await x.mine(FRIEND).load()).bookings[0].ref);
  } finally { x.done(); }
});

test('one person\'s trouble does not stop the others', async () => {
  const x = await perUserWorld();
  try {
    process.env.LIBRARY_USER = 'stud';
    process.env.LIBRARY_PASSWORD = 'pw';
    const { seal } = await import('../lib/secretbox.js');
    // The friend's password stopped working at the library; a third person's data is unreadable.
    await x.mine(FRIEND).update((s) => { s.libraryCred = { user: 'friend', enc: seal('changed-at-the-library') }; L.getLib(s).bookings = [waiting('2026-11-17')]; });
    await x.getStore().putUser('broken1', { hasLibrary: true });
    const brokenStore = x.mine('broken1');
    const realLoad = brokenStore.load;
    brokenStore.load = async () => { throw new Error('storage down'); };
    await x.mine(OWNER).update((s) => { L.getLib(s).bookings = [waiting('2026-11-17')]; });
    const run = await cron();
    brokenStore.load = realLoad;
    assert.equal(run.status, 200, JSON.stringify(run.data));
    assert.equal(run.data.failed, 1);
    assert.equal(L.getLib(await x.mine(OWNER).load()).bookings[0].status, 'booked');
    const friendLib = L.getLib(await x.mine(FRIEND).load());
    assert.equal(friendLib.bookings[0].status, 'waiting');
    assert.match(friendLib.lastError, /שם המשתמש והסיסמה/);
    assert.ok(!JSON.stringify(run.data).includes('changed-at-the-library'));
  } finally { x.done(); }
});

test('the hourly run does not depend on the index flag: a saved login is found from the person\'s own data', async () => {
  const x = await perUserWorld();
  try {
    assert.equal((await call('PUT', '/api/library/account', { user: 'friend', password: 'pw2' }, asFriend)).status, 200);
    await x.getStore().putUser(FRIEND, { hasLibrary: false }); // the flag was lost (two devices writing the entry at once)
    await x.mine(FRIEND).update((s) => { L.getLib(s).bookings = [waiting('2026-11-16')]; });
    const run = await cron();
    assert.equal(run.status, 200, JSON.stringify(run.data));
    assert.equal(L.getLib(await x.mine(FRIEND).load()).bookings[0].status, 'booked');
  } finally { x.done(); }
});

test('the owner\'s server login still works when a login they saved in the app can no longer be opened', async () => {
  const x = await perUserWorld();
  try {
    const { seal } = await import('../lib/secretbox.js');
    await x.mine(OWNER).update((s) => { s.libraryCred = { user: 'stud', enc: seal('pw') }; });
    process.env.LIBRARY_ENC_KEY = 'y'.repeat(40); // key changed: the saved one is unreadable
    process.env.LIBRARY_USER = 'stud';
    process.env.LIBRARY_PASSWORD = 'pw';
    const lib = (await call('GET', '/api/state')).data.library;
    assert.equal(lib.configured, true);
    assert.equal(lib.account.source, 'env');
    assert.equal(lib.accountBroken, false);
    await x.mine(OWNER).update((s) => { s.libraryCred = null; });
  } finally { x.done(); }
});

// ---- on the hour (2026-11-22): every run started at hh:01:35, so the wait for the hour had never run from a trigger ----
test('the hourly run queues the next one to start before the hour, wherever the 15-minute jitter lands', async () => {
  const { nextTick } = await import('../lib/library-trigger.js');
  const top = IL('2026-11-22', 18);
  for (let off = 0; off <= 900; off++) {
    const now = top + off * 1000 + 337;
    const { hour, delaySeconds } = nextTick(now);
    assert.equal(hour, top + HOUR);
    const early = hour - (now + delaySeconds * 1000);
    assert.ok(early > 70_000 && early <= 75_000, `${off}: ${early}`); // inside runLibrary's 100 s lead, with room for a late delivery
  }
  assert.equal(nextTick(top + HOUR - 30_000), null, 'already inside the window: this run does the waiting itself');
});

test('the cron route queues the next tick; a queue that is down never stops the booking', async () => {
  const x = await perUserWorld();
  const { _setLibraryEnv } = await import('../lib/app.js');
  try {
    process.env.LIBRARY_USER = 'stud'; process.env.LIBRARY_PASSWORD = 'pw';
    x.w.now = IL('2026-11-12', 10, 1, 35);
    const sent = [];
    const env = (send) => _setLibraryEnv({ fetchImpl: x.w.fetch, clock: x.w.clock, sleep: x.w.sleep, send });
    env(async (...a) => { sent.push(a); });
    await x.mine(OWNER).update((s) => { L.getLib(s).bookings = []; });
    assert.equal((await cron()).data.queued, true);
    const [topic, payload, opts] = sent[0];
    assert.equal(topic, 'library-tick');
    assert.equal(payload.hour, IL('2026-11-12', 11));
    assert.equal(opts.idempotencyKey, `library-tick-${payload.hour}`);
    assert.ok(opts.delaySeconds > 3400 && opts.delaySeconds < 3500);

    x.w.now = IL('2026-11-12', 12, 1, 35);
    env(async () => { throw new Error('queue down'); });
    await x.mine(OWNER).update((s) => { L.getLib(s).bookings = [waiting('2026-11-17')]; });
    const run = await cron();
    assert.equal(run.status, 200);
    assert.equal(run.data.queued, false);
    assert.equal(L.getLib(await x.mine(OWNER).load()).bookings[0].status, 'booked');
  } finally { x.done(); }
});

test('the queued tick books as the hour turns, and says how late it was', async () => {
  const x = await perUserWorld();
  try {
    const { runLibraryHour } = await import('../lib/app.js');
    process.env.LIBRARY_USER = 'stud'; process.env.LIBRARY_PASSWORD = 'pw';
    x.w.now = IL('2026-11-25', 18, 58, 45);
    await x.mine(OWNER).update((s) => { const l = L.getLib(s); l.bookings = [waiting('2026-12-02')]; delete l.runningUntil; });
    const out = await runLibraryHour();
    const save = x.w.saves.find((s) => s.ok);
    assert.ok(save.at - IL('2026-11-25', 19) < 1000, 'within the first second');
    const a = out.attempts.find((t) => t.result === 'ok');
    assert.ok(a.late >= 0 && a.late < 1, JSON.stringify(out));
  } finally { x.done(); }
});

test('the queue is wired: a private consumer for the topic the cron sends to', async () => {
  const { TOPIC } = await import('../lib/library-trigger.js');
  const fn = JSON.parse(fs.readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')).functions['api/library-tick.js'];
  assert.deepEqual(fn.experimentalTriggers.map((t) => [t.type, t.topic]), [['queue/v2beta', TOPIC]]);
  assert.equal(fn.maxDuration, 300);
});

// The queue package is for the hosted app only: local runs and this suite work without npm install.
const queueInstalled = fs.existsSync(new URL('../node_modules/@vercel/queue', import.meta.url));
test('the queue consumer loads', { skip: !queueInstalled && 'needs npm install' }, async () => {
  assert.equal(typeof (await import('../api/library-tick.js')).default, 'function');
});

const duringWait = (w, change) => {
  let done = false;
  return async (ms) => { if (!done) { done = true; await change(); } await w.sleep(ms); };
};
async function waitingWorld(extra = {}) {
  const w = world(IL('2026-11-11', 18, 58, 45));
  await w.store.update((s) => { L.getLib(s).bookings.push({ ...waiting(), id: 'one', rooms: [R018], ...extra }); });
  return w;
}

test('cancelled during the wait: nothing is booked', async () => {
  const w = await waitingWorld();
  await w.run({ sleep: duringWait(w, () => L.cancelBooking({ store: w.store, id: 'one', clock: w.clock })) });
  assert.equal(w.reservations.length, 0);
  assert.equal(w.store.lib.bookings.length, 0);
});

test('a week skipped during the wait stays skipped', async () => {
  const w = world(IL('2026-11-11', 18, 58, 45));
  await addRule(w);
  await w.run({ sleep: duringWait(w, () => L.cancelBooking({ store: w.store, id: w.booking().id, clock: w.clock })) });
  assert.equal(w.reservations.length, 0);
  assert.equal(w.booking().status, 'skipped');
});

test('rooms changed during the wait: the new room is booked', async () => {
  const w = await waitingWorld();
  await w.run({ sleep: duringWait(w, () => w.store.update((s) => { L.getLib(s).bookings[0].rooms = [R019]; })) });
  assert.deepEqual(w.reservations.map((r) => r.roomId), [R019]);
});

test('moved to a later hour during the wait: not booked this hour', async () => {
  const w = await waitingWorld();
  await w.run({ sleep: duringWait(w, () => w.store.update((s) => { Object.assign(L.getLib(s).bookings[0], { start: '20:00', end: '21:00' }); })) });
  assert.equal(w.saves.length, 0);
});

test('what was booked before the wait is kept, extended on the hour, and announced once', async () => {
  const w = await waitingWorld({ start: '17:00', end: '19:00' }); // 17–18 is already open, 18–19 opens at 19:00
  await w.run();
  assert.equal(w.reservations.length, 1);
  assert.deepEqual(accepted(w), ['create', 'update']);
  assert.equal(w.store.lib.bookings[0].bookedEnd, '19:00');
  const ids = w.store.lib.news.map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(ids.length, 2);
});

test('booked before the wait, cancelled during it: stays cancelled', async () => {
  const w = await waitingWorld({ start: '17:00', end: '19:00' });
  const makeClient = () => new L.LibraryClient({ user: 'stud', password: 'pw', fetchImpl: w.fetch });
  await w.run({ sleep: duringWait(w, () => L.cancelBooking({ store: w.store, id: 'one', clock: w.clock, makeClient })) });
  assert.equal(w.reservations.length, 0);
  assert.equal(w.store.lib.bookings.length, 0);
});

test('cancelled in the last seconds and no room was free: a skipped week is not revived as "searching"', async () => {
  const w = world(IL('2026-11-11', 18, 58, 45));
  await addRule(w);
  w.other(R018, '2026-11-18', 18, 19); w.other(R019, '2026-11-18', 18, 19);
  const id = w.booking().id;
  await w.run({ sleep: async (ms) => {
    await w.sleep(ms);
    if (w.now >= IL('2026-11-11', 18, 59, 59) && w.booking().status !== 'skipped') await L.cancelBooking({ store: w.store, id, clock: w.clock });
  } });
  assert.equal(w.booking().status, 'skipped');
});

test('a failed warm-up request does not cost the slot', async () => {
  const w = await waitingWorld();
  const client = new L.LibraryClient({ user: 'stud', password: 'pw', fetchImpl: async (url, o = {}) => { if (o.method === 'HEAD') throw new Error('ECONNRESET'); return w.fetch(url, o); } });
  await w.run({ makeClient: () => client });
  assert.equal(w.reservations.length, 1);
});

test('the run\'s answer tells a refused login from a success', async () => {
  const w = await waitingWorld({ start: '08:00', end: '09:00' });
  const out = await w.run({ makeClient: () => new L.LibraryClient({ user: 'stud', password: 'wrong', fetchImpl: w.fetch }) });
  assert.equal(out.error, 'login');
});

test('the run\'s answer tells "taken" from an answer it does not recognise', async () => {
  for (const [msg, result] of [['There are conflicting reservations on the following dates: Room', 'conflict'], ['Some new rule of the library', 'other']]) {
    const w = await waitingWorld({ start: '08:00', end: '09:00' });
    const fetchImpl = async (url, o = {}) => (String(url).includes('action=create')
      ? { status: 200, headers: { getSetCookie: () => [] }, json: async () => ({ data: { success: false, errors: [msg] } }) }
      : w.fetch(url, o));
    const out = await w.run({ makeClient: () => new L.LibraryClient({ user: 'stud', password: 'pw', fetchImpl }) });
    assert.equal(out.attempts[0].result, result);
  }
});

// ---- only what opens at that second is fired on the hour (seen live 2026-11-22 21:00: six blind requests for a slot open for four days) ----
const SIX = [28, 29, 125, 126, 127, 128];
function fullSlotWorld() {
  const w = world(IL('2026-11-22', 20, 58, 45));
  for (const r of SIX) w.other(r, '2026-11-25', 18, 21); // the whole wanted time, so no later hour is free either
  return w;
}
const longOpen = () => ({ ...waiting('2026-11-25'), id: 'long-open', end: '21:00', rooms: SIX, status: 'trying' });
const opensNow = () => ({ ...waiting('2026-11-29'), id: 'opens-now', start: '20:00', end: '21:00' });

test('a long-open full slot sends no booking request and does not hold the run until the hour', async () => {
  const w = fullSlotWorld();
  await w.store.update((s) => { L.getLib(s).bookings = [longOpen()]; });
  await w.run();
  assert.equal(w.saves.length, 0);
  assert.ok(w.now < IL('2026-11-22', 20, 59));
});

test('a long-open full slot does not delay the one that opens now', async () => {
  const w = fullSlotWorld();
  await w.store.update((s) => { L.getLib(s).bookings = [longOpen(), opensNow()]; });
  await w.run();
  assert.ok(w.saves.every((x) => x.start === IL('2026-11-29', 20)), 'nothing is sent for the long-open slot');
  assert.equal(w.reservations.filter((r) => r.mine).length, 1);
  const first = w.saves.find((x) => x.ok);
  assert.ok(first.at - IL('2026-11-22', 21) < 100);
});

test('the owner\'s long-open full slot does not hold back a friend\'s that opens now', async () => {
  const x = await perUserWorld();
  try {
    process.env.LIBRARY_USER = 'stud'; process.env.LIBRARY_PASSWORD = 'pw';
    const { seal } = await import('../lib/secretbox.js');
    const { runLibraryHour } = await import('../lib/app.js');
    x.w.now = IL('2026-11-22', 20, 58, 45);
    for (const r of SIX) x.w.other(r, '2026-11-25', 18, 20);
    await x.mine(OWNER).update((s) => { const l = L.getLib(s); l.bookings = [longOpen()]; delete l.runningUntil; });
    await x.mine(FRIEND).update((s) => { s.libraryCred = { user: 'friend', enc: seal('pw2') }; const l = L.getLib(s); l.bookings = [opensNow()]; delete l.runningUntil; });
    await runLibraryHour();
    assert.ok(x.w.saves.find((s) => s.ok).at - IL('2026-11-22', 21) < 100);
  } finally { x.done(); }
});

test('an extension blocked long ago is not retried blind on the hour', async () => {
  const w = fullSlotWorld();
  w.other(26, '2026-11-25', 19, 20);
  w.reservations.push({ ref: 'MINE', roomId: 26, start: IL('2026-11-25', 18), end: IL('2026-11-25', 19), mine: true, by: 'stud' });
  await w.store.update((s) => { L.getLib(s).bookings = [{ ...longOpen(), status: 'booked', ref: 'MINE', roomId: 26, bookedEnd: '19:00', blocked: true }]; });
  await w.run();
  assert.equal(w.saves.length, 0);
});

test('a cancellation in a long-open full slot is still picked up', async () => {
  const w = fullSlotWorld();
  w.reservations = w.reservations.filter((r) => r.roomId !== 125);
  await w.store.update((s) => { L.getLib(s).bookings = [longOpen()]; });
  await w.run();
  assert.equal(w.store.lib.bookings.find((b) => b.id === 'long-open').status, 'booked');
});

// ---------- one live booking a day (2026-11-25: copies seen in production) ----------
test('copies of one day collapse to one: identical rules merge, the same reservation is listed once', () => {
  const lib = { rules: [], bookings: [], news: [] };
  const rooms = [28, 29, 125];
  lib.rules.push({ id: 'ra', day: 3, start: '09:00', end: '12:00', rooms, active: true }, { id: 'rb', day: 3, start: '09:00', end: '12:00', rooms, active: true });
  const b = (id, date, extra) => ({ id, date, start: '09:00', end: '12:00', rooms, status: 'waiting', createdAt: 1, ...extra });
  lib.bookings.push(
    // a Thursday with two one-offs and a rule's week, all holding the same reservation (as Friend B's 26.11)
    b('o1', '2026-11-26', { status: 'booked', ref: 'SAME', roomId: 127, bookedEnd: '10:00' }),
    b('o2', '2026-11-26', { status: 'booked', ref: 'SAME', roomId: 127, bookedEnd: '10:00' }),
    b('w1', '2026-11-26', { status: 'booked', ref: 'SAME', roomId: 127, bookedEnd: '10:00', ruleId: 'rt' }),
    // a Wednesday booked by one rule and adopted by its identical twin (as Friend B's 2.12)
    b('a1', '2026-12-02', { status: 'booked', ref: 'WED', roomId: 29, bookedEnd: '10:00', ruleId: 'ra' }),
    b('b1', '2026-12-02', { status: 'booked', ref: 'WED', roomId: 29, bookedEnd: '10:00', ruleId: 'rb' }),
    // two waiting copies of a later Wednesday
    b('a2', '2026-12-09', { ruleId: 'ra' }), b('b2', '2026-12-09', { ruleId: 'rb' }),
    // a different reservation on a day is real: never dropped
    b('x1', '2026-12-10', { status: 'booked', ref: 'ONE', roomId: 23, bookedEnd: '10:00' }),
    b('x2', '2026-12-10', { status: 'booked', ref: 'TWO', roomId: 24, bookedEnd: '10:00' }),
    // a failed try next to a live one stays (history), and does not count as live
    b('f1', '2026-12-02', { status: 'failed' }),
  );
  L.ensureInstances(lib, IL('2026-11-25', 18));
  assert.deepEqual(lib.rules.map((r) => r.id), ['ra']);
  const on = (date) => lib.bookings.filter((x) => x.date === date && ['waiting', 'trying', 'booked'].includes(x.status));
  assert.deepEqual(on('2026-11-26').map((x) => x.id), ['w1'], 'the rule\'s copy is kept, so cancelling it skips the week');
  assert.deepEqual(on('2026-12-02').map((x) => x.ref), ['WED']);
  assert.equal(on('2026-12-09').length, 1);
  assert.deepEqual(on('2026-12-10').map((x) => x.ref).sort(), ['ONE', 'TWO']);
  assert.ok(lib.bookings.some((x) => x.id === 'f1'));
  L.ensureInstances(lib, IL('2026-11-25', 18));
  assert.equal(on('2026-12-09').length, 1, 'and the merged rule does not bring the copy back');
});

test('a weekly rule added over a one-off does not add a second booking that day', () => {
  const lib = { rules: [], bookings: [], news: [] };
  lib.bookings.push({ id: 'one', ruleId: null, date: '2026-12-02', start: '18:00', end: '21:00', rooms: [125], status: 'waiting', createdAt: 1 });
  lib.rules.push({ id: 'r', day: 3, start: '18:00', end: '21:00', rooms: [125], active: true });
  L.ensureInstances(lib, IL('2026-11-25', 18, 30));
  assert.deepEqual(lib.bookings.filter((b) => b.date === '2026-12-02').map((b) => b.id), ['one']);
  assert.ok(lib.bookings.some((b) => b.date === '2026-12-09' && b.ruleId === 'r'), 'the other weeks still come from the rule');
});

test('a run with copies of one day books it once', async () => {
  const w = world(IL('2026-11-11', 19, 30));
  await addRule(w);
  await w.store.update((s) => { const lib = L.getLib(s); const first = lib.bookings[0]; lib.bookings.push({ ...first, id: 'copy', ruleId: null }); });
  await w.run();
  const day = w.store.lib.bookings.filter((b) => b.date === '2026-11-18' && b.status !== 'failed');
  assert.equal(day.length, 1);
  assert.equal(day[0].status, 'booked');
  assert.equal(w.reservations.length, 1);
});

test('API: one weekly rule a weekday', async () => {
  let r = await call('POST', '/api/library/rules', { day: 1, start: '10:00', end: '12:00', rooms: [R018] });
  assert.equal(r.status, 200);
  const first = r.data.user.library.rules.find((x) => x.day === 1);
  r = await call('POST', '/api/library/rules', { day: 1, start: '14:00', end: '15:00', rooms: [R018] });
  assert.equal(r.status, 400);
  assert.match(r.data.error, /כבר יש הזמנה קבועה ליום שני/);
  r = await call('POST', '/api/library/rules', { day: 2, start: '10:00', end: '12:00', rooms: [R018] });
  const second = r.data.user.library.rules.find((x) => x.day === 2);
  assert.equal((await call('PUT', `/api/library/rules/${second.id}`, { day: 1 })).status, 400);
  assert.equal((await call('PUT', `/api/library/rules/${first.id}`, { start: '11:00' })).status, 200, 'changing its own hours is fine');
  await call('DELETE', `/api/library/rules/${first.id}`);
  await call('DELETE', `/api/library/rules/${second.id}`);
});

// ---------- the burst on the hour (2026-11-25) ----------
test('on the hour: shots start before the second, and the room is won within a shot of it opening', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w);
  await w.run();
  const T = IL('2026-11-11', 19);
  const sentBefore = w.saves.filter((x) => x.at < T);
  assert.ok(sentBefore.length > 0 && sentBefore.every((x) => !x.ok && /far in the future/.test(x.msg)), 'early shots are answered "too early"');
  const won = w.saves.find((x) => x.ok);
  assert.ok(won.at - T >= 0 && won.at - T < 100, `won ${won.at - T} ms after the hour`);
  assert.equal(w.reservations.filter((r) => r.mine).length, 1);
  assert.ok(w.saves.length <= L.SHOT.MAX + 6, 'bounded');
});

test('every room in the list is tried: five taken at the opening second, the sixth is booked', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w, { day: 3, start: '18:00', end: '19:00', rooms: SIX });
  for (const r of SIX.slice(0, 5)) w.other(r, '2026-11-18', 18, 19);
  await w.run();
  assert.equal(w.booking().roomId, SIX[5]);
  assert.deepEqual([...new Set(w.saves.filter((x) => !/far in the future/.test(x.msg || '')).map((x) => x.roomId))], SIX, 'asked in the student\'s order');
});

test('all taken: every room was asked before giving up for this hour', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w, { day: 3, start: '18:00', end: '19:00', rooms: SIX });
  for (const r of SIX) w.other(r, '2026-11-18', 18, 19);
  await w.run();
  assert.equal(w.booking().status, 'trying');
  assert.deepEqual([...new Set(w.saves.filter((x) => /conflicting/.test(x.msg || '')).map((x) => x.roomId))], SIX);
});

/** A client whose answers the test decides: `answer(roomId, n)` → a save result. Counts removes. */
function scriptedClient(answer) {
  const c = { saves: [], removed: [] };
  Object.assign(c, {
    login: async () => {}, ping: async () => 5, mine: async () => [],
    save: async (action, { roomId }) => { c.saves.push(roomId); return answer(roomId, c.saves.length); },
    remove: async (ref) => { c.removed.push(ref); },
  });
  return c;
}

test('two shots both accepted (the site raced): the extra reservation is cancelled at once', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w, { day: 3, start: '18:00', end: '19:00', rooms: [R018] });
  let held = [];
  const c = scriptedClient((roomId, n) => new Promise((resolve) => { held.push(() => resolve({ ok: true, ref: `R${n}` })); }));
  // Answers come back only after two shots are out, so both are accepted.
  const sleep = async (ms) => { w.now += Math.max(0, ms); if (held.length >= 2) { const h = held; held = []; h.forEach((f) => f()); } };
  await w.run({ makeClient: () => c, sleep });
  const b = w.booking();
  assert.equal(b.status, 'booked');
  const acceptedRefs = c.saves.map((_, i) => `R${i + 1}`).filter((r) => r === b.ref || c.removed.includes(r));
  assert.ok(acceptedRefs.length >= 2, 'more than one shot was accepted');
  assert.ok(!c.removed.includes(b.ref), 'the kept one stays');
  assert.equal(c.removed.length, acceptedRefs.length - 1, 'every other accepted shot is cancelled');
});

test('shots that get error pages are misses: the run goes on and still asks every room', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w, { day: 3, start: '18:00', end: '19:00', rooms: [R018, R019] });
  const c = scriptedClient((roomId) => {
    if (roomId === R018) throw new L.LibraryError('אתר הספרייה החזיר תשובה לא צפויה (502).', 'site');
    return { ok: true, ref: 'GOT019' };
  });
  const out = await w.run({ makeClient: () => c });
  assert.equal(out.error, null);
  assert.equal(w.booking().roomId, R019);
  assert.equal(w.booking().ref, 'GOT019');
});

// ---------- the next hour as well (2026-11-25) ----------
test('first hour gone in every room at its opening: the next hour is booked at ITS opening, then extended', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20));
  await addRule(w); // 18–21, rooms 018, 019
  w.other(R018, '2026-11-18', 18, 19);
  w.other(R019, '2026-11-18', 18, 19);
  await w.run();
  let b = w.booking();
  assert.equal(b.status, 'waiting');
  assert.equal(b.start, '19:00');
  assert.equal(b.wantedStart, '18:00');
  assert.match(w.store.lib.news.at(-1).subject, /18:00 תפוס, מנסים מ־19:00/);
  w.now = IL('2026-11-11', 19, 59, 20); // 19–20 opens at 20:00
  await w.run();
  b = w.booking();
  assert.equal(b.status, 'booked');
  assert.equal(b.roomId, R018);
  assert.equal(b.bookedEnd, '20:00');
  const won = w.saves.find((x) => x.ok);
  assert.equal(won.start, IL('2026-11-18', 19));
  assert.ok(won.at - IL('2026-11-11', 20) < 100, 'with the burst, on the second');
  w.now = IL('2026-11-11', 20, 59, 20);
  await w.run();
  assert.equal(w.booking().bookedEnd, '21:00');
  assert.equal(w.reservations.filter((r) => r.mine).length, 1);
});

test('a late check: the first hour full, the next already open and free: booked from the next hour right away', async () => {
  const w = world(IL('2026-11-12', 10, 5)); // everything on 18.11 is open by now
  await w.store.update((s) => { L.getLib(s).bookings.push({ id: 'b1', ruleId: null, ...L.cleanBooking({ date: '2026-11-18', start: '18:00', end: '21:00', rooms: [R018, R019] }, w.now), status: 'waiting' }); });
  w.other(R018, '2026-11-18', 18, 19);
  w.other(R019, '2026-11-18', 17, 19);
  await w.run();
  const b = w.booking();
  assert.equal(b.status, 'booked');
  assert.equal(b.start, '19:00');
  assert.equal(b.bookedEnd, '21:00');
  assert.ok(w.saves.every((x) => x.start === IL('2026-11-18', 19)), 'no blind tries at the taken hour');
});

test('only the last hour left and it is taken too: keeps watching it, no further move', async () => {
  const w = world(IL('2026-11-12', 10, 5));
  await w.store.update((s) => { L.getLib(s).bookings.push({ id: 'b1', ruleId: null, ...L.cleanBooking({ date: '2026-11-18', start: '18:00', end: '20:00', rooms: [R018] }, w.now), status: 'waiting' }); });
  w.other(R018, '2026-11-18', 18, 20);
  await w.run();
  await w.run();
  const b = w.booking();
  assert.equal(b.status, 'trying');
  assert.equal(b.start, '19:00');
  assert.equal(b.end, '20:00');
});

// ---------- one accepted change per opening (2026-12-01) ----------
// Every change the library accepts sends the student a mail ("Reservation created / updated / deleted"). On 1.12 at 21:00
// the burst extended the owner's 8.12 booking (room 019, 19–20 → 21) and the site, answering slowly, accepted 16+ copies
// of the same update: 16+ mails, and a pattern the library could block. Each opening must change the booking ONCE.
test('a slow site at the opening second: the first hour is created once, nothing is cancelled', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20), { lag: 1500 });
  await addRule(w);
  await w.run();
  const T = IL('2026-11-11', 19);
  assert.equal(w.booking().status, 'booked');
  assert.equal(w.saves.filter((x) => x.ok).length, 1, 'one accepted create = one mail');
  assert.equal(w.deleted.length, 0, 'no extra reservation to cancel');
  assert.ok(w.saves.find((x) => x.ok).at - T < 100, 'still on the second');
});

test('a slow site at the opening second: an extension is sent until it lands once, never accepted twice', async () => {
  const w = world(IL('2026-11-11', 18, 59, 20), { lag: 1500 });
  await addRule(w);
  await w.run();
  w.now = IL('2026-11-11', 19, 59, 20);
  const before = w.saves.length;
  await w.run();
  const T = IL('2026-11-11', 20);
  const ups = w.saves.slice(before).filter((x) => x.ok);
  assert.equal(w.booking().bookedEnd, '20:00');
  assert.equal(ups.length, 1, `one accepted update = one mail (got ${ups.length})`);
  assert.ok(ups[0].at - T < 600, `extended ${ups[0].at - T} ms after the hour`);
});

test('the site\'s clock behind ours, slow answers: still one accepted change per opening', async () => {
  for (const skew of [0, 120, 400, 900]) {
    const w = world(IL('2026-11-11', 18, 59, 20), { lag: 1500, skew });
    await addRule(w);
    await w.run();
    w.now = IL('2026-11-11', 19, 59, 20);
    await w.run();
    w.now = IL('2026-11-11', 20, 59, 20);
    await w.run();
    assert.equal(w.booking().bookedEnd, '21:00', `skew ${skew}`);
    assert.deepEqual(w.saves.filter((x) => x.ok).map((x) => x.action), ['create', 'update', 'update'], `skew ${skew}`);
    assert.equal(w.deleted.length, 0, `skew ${skew}`);
  }
});
