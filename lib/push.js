// Web Push to the home-screen app (docs/app-polish.md). For everyone previewOn() lets in (everyone since 2026-11-26).
// Three kinds, each sent once: the library bot's news (booked, extended, taken…), an evening "due tomorrow" digest, and
// new Moodle announcements (course forum posts). What was sent is remembered by key in s.push.seen, so a pass can run
// as often as anything likes (after a library run, after a sync, hourly) and never repeats itself.
import webpush from 'web-push';

export const PUSH_KINDS = ['library', 'deadlines', 'news', 'daily'];
export const DIGEST_HOUR = 20;          // the "due tomorrow" digest goes out from 20:00, the person's time
const QUIET_FROM = 23, QUIET_TO = 7;    // nothing is sent 23:00–07:00; it waits for the first pass after
const MAX_SUBS = 5;                     // devices per person
const MAX_PER_PASS = 4;                 // more than this in one pass: the first 3 and one "and N more"
const SEEN_DAYS = 60;
const FRESH_MS = 3 * 86400_000;         // older news is never pushed (e.g. after the app was off for days)
const DEFAULT_TZ = 'Asia/Jerusalem';

export const pushConfigured = () => !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY);
export const pushPublicKey = () => (pushConfigured() ? process.env.VAPID_PUBLIC_KEY : null);

let sender = null; // tests replace the network
export const _setPushSender = (fn) => { sender = fn; };
function deliver(sub, payload) {
  if (sender) return sender(sub, payload);
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'https://moodle-organizer.vercel.app';
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || site, process.env.VAPID_PUBLIC_KEY, process.env.VAPID_PRIVATE_KEY);
  return webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, JSON.stringify(payload), { TTL: 6 * 3600, urgency: 'normal' });
}

// The server POSTs to a subscription's endpoint, so only the browsers' own push services are accepted (no request
// to an address someone typed in).
const PUSH_HOSTS = [/^web\.push\.apple\.com$/, /^[a-z0-9-]+\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /^[a-z0-9-]+\.notify\.windows\.com$/];
const B64URL = /^[A-Za-z0-9_-]{8,200}={0,2}$/;
/** A browser's PushSubscription JSON, checked; or a 400. */
export function cleanSub(sub) {
  const bad = () => Object.assign(new Error('המכשיר לא החזיר מינוי תקין להתראות.'), { status: 400 });
  let u;
  try { u = new URL(String(sub?.endpoint || '')); } catch { throw bad(); }
  if (u.protocol !== 'https:' || String(sub.endpoint).length > 1000 || !PUSH_HOSTS.some((re) => re.test(u.hostname))) throw bad();
  const { p256dh, auth } = sub.keys || {};
  if (!B64URL.test(p256dh || '') || !B64URL.test(auth || '')) throw bad();
  return { endpoint: u.href, keys: { p256dh, auth } };
}

export const pushPrefs = (s) => ({ library: true, deadlines: true, news: true, daily: true, ...(s.push?.prefs || {}) });

/** s.push after adding this device (same endpoint: replaced; over MAX_SUBS: the oldest goes). */
export function addSub(s, sub, { now = Date.now(), ua = '' } = {}) {
  const p = (s.push ||= { subs: [], prefs: {}, seen: {} });
  p.subs = (p.subs || []).filter((x) => x.endpoint !== sub.endpoint);
  p.subs.push({ ...sub, createdAt: now, ua: String(ua).slice(0, 120) });
  p.subs = p.subs.slice(-MAX_SUBS);
  p.seen ||= {};
  return p;
}

function localParts(ms, tz) {
  let parts;
  try { parts = new Intl.DateTimeFormat('en-CA', { timeZone: tz || DEFAULT_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(ms); } catch { return localParts(ms, DEFAULT_TZ); }
  const g = (t) => parts.find((x) => x.type === t)?.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hour: Number(g('hour')), hm: `${g('hour')}:${g('minute')}` };
}
const cut = (t, n) => { const s = String(t || '').replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/**
 * What is due to be pushed now, unsent or not: [{ key, kind, title, body, url }].
 * view = { tasks (merged), courses (with hidden), libNews, tz }.
 */
export function pushEvents(s, view, now = Date.now()) {
  const subs = s.push?.subs || [];
  if (!subs.length) return [];
  const local = localParts(now, view.tz);
  if (local.hour >= QUIET_FROM || local.hour < QUIET_TO) return [];
  const prefs = pushPrefs(s);
  const since = Math.min(...subs.map((x) => x.createdAt || now)); // nothing from before the first device signed up
  const fresh = (t) => Number.isFinite(t) && t > since && t > now - FRESH_MS;
  const shown = new Map((view.courses || []).filter((c) => !c.hidden).map((c) => [c.id, c]));
  const name = (cid) => cut(shown.get(cid)?.shortname || shown.get(cid)?.fullname || '', 40);
  const out = [];

  if (prefs.library) {
    for (const n of view.libNews || []) {
      if (fresh(n.time)) out.push({ key: `lib:${n.id}`, kind: 'library', title: cut(n.subject, 80), body: cut(n.message, 180), url: '/#/library' });
    }
  }
  if (prefs.news) {
    for (const n of s.moodle?.news || []) {
      if (n.source === 'forum' && shown.has(n.courseId) && fresh(n.time)) {
        out.push({ key: `news:${n.id}`, kind: 'news', title: `הודעה חדשה · ${name(n.courseId)}`, body: cut(n.subject, 140), url: '/#/news' });
      }
    }
  }
  // חדשות הבוקר (docs/news.md): once a day, after the quiet hours, when today's edition is ready and still unread. It
  // carries badge 1, so the app's icon shows it on the Home Screen (iOS sets badges only when a notification comes).
  if (prefs.daily && view.daily && view.daily.date === local.date && s.user?.settings?.newsSeen !== view.daily.date) {
    out.push({ key: `daily:${view.daily.date}`, kind: 'daily', title: 'חדשות הבוקר', body: cut(view.daily.lead, 160), url: '/#/daily', badge: 1 });
  }
  if (prefs.deadlines && local.hour >= DIGEST_HOUR) {
    const tomorrow = localParts(now + 24 * 3600_000, view.tz).date;
    const due = (view.tasks || [])
      .filter((t) => !t.done && !t.hidden && Number.isFinite(t.due) && (!t.courseId || shown.has(t.courseId)) && localParts(t.due, view.tz).date === tomorrow)
      .sort((a, b) => a.due - b.due);
    if (due.length === 1) {
      const t = due[0];
      out.push({ key: `due:${tomorrow}`, kind: 'deadlines', title: `מחר: ${cut(t.title, 70)}`, body: [name(t.courseId), `עד ${localParts(t.due, view.tz).hm}`].filter(Boolean).join(' · '), url: '/#/planner' });
    } else if (due.length > 1) {
      out.push({ key: `due:${tomorrow}`, kind: 'deadlines', title: `מחר ${due.length} הגשות`, body: cut(due.map((t) => t.title).join(' · '), 180), url: '/#/planner' });
    }
  }
  return out;
}

/**
 * Push what is new to every device of this person. `quiet`: only remember it as sent (they made it happen in the app
 * and are looking at it). Never throws for one bad device; a device the push service says is gone is removed.
 */
export async function pushPass(store, view, { now = Date.now(), quiet = false } = {}) {
  if (!pushConfigured()) return { sent: 0 };
  const s = await store.load();
  if (!s.push?.subs?.length) return { sent: 0 };
  const events = pushEvents(s, view(s), now).filter((e) => !s.push.seen?.[e.key]);
  if (!events.length) return { sent: 0 };
  // Marked before sending: a crash halfway may lose one notification, but never sends the same one twice.
  await store.update((x) => {
    if (!x.push) return;
    x.push.seen ||= {};
    for (const e of events) x.push.seen[e.key] = now;
    for (const [k, t] of Object.entries(x.push.seen)) if (t < now - SEEN_DAYS * 86400_000) delete x.push.seen[k];
  });
  if (quiet) return { sent: 0, marked: events.length };
  const batch = events.length > MAX_PER_PASS
    ? [...events.slice(0, MAX_PER_PASS - 1), { key: 'more', kind: 'more', title: `ועוד ${events.length - MAX_PER_PASS + 1} עדכונים`, body: 'פותחים את Moodle+ כדי לראות הכול', url: '/#/news' }]
    : events;
  return sendAll(store, s.push.subs, batch.map(({ title, body, url, kind, key, badge }) => ({ title, body, url, tag: key, kind, ...(badge ? { badge } : {}) })));
}

/** Send payloads to these devices; remove the ones that are gone. → { sent, failed } */
export async function sendAll(store, subs, payloads) {
  let sent = 0, failed = 0;
  const gone = new Set();
  for (const sub of subs) {
    for (const p of payloads) {
      try { await deliver(sub, p); sent++; } catch (e) {
        failed++;
        if (e?.statusCode === 404 || e?.statusCode === 410) { gone.add(sub.endpoint); break; }
        console.warn(`[push] ${e?.statusCode || ''} ${e?.message || e}`);
      }
    }
  }
  if (gone.size) await store.update((x) => { if (x.push) x.push.subs = (x.push.subs || []).filter((d) => !gone.has(d.endpoint)); });
  return { sent, failed, gone: gone.size };
}

/**
 * One notification to someone else's devices, now (a friend shared their library rooms, docs/library-share.md). It
 * follows their own choices: the kind must be on, and nothing goes out in the quiet hours (the notice still waits in
 * הודעות). Never throws.
 */
export async function pushNote(store, kind, payload, now = Date.now()) {
  try {
    if (!pushConfigured()) return { sent: 0 };
    const s = await store.load();
    if (!s.push?.subs?.length || !pushPrefs(s)[kind]) return { sent: 0 };
    const local = localParts(now, s.user?.settings?.timeZone);
    if (local.hour >= QUIET_FROM || local.hour < QUIET_TO) return { sent: 0 };
    return await sendAll(store, s.push.subs, [{ ...payload, kind }]);
  } catch (e) { console.warn('[push]', e?.message || e); return { sent: 0 }; }
}
