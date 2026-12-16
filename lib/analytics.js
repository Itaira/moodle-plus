// The owner's admin panel and analytics (docs/admin.md, owner 2026-12-03: "an analytics tab … logs, user data and log
// in info and statistics", then "like an admin panel, split it to 2 parts, top part will be the admin, bottom analytics
// and logs"). This file keeps the event log and turns it into numbers; lib/app.js records the events and serves the
// panel (owner only).
//
// The log is one shared scope, shared('analytics'), one entry per event, ids time-ordered (newId), kept 30 days:
//   { id, at, t, uid?, ok?, ms?, why?, dev?, path?, msg?, job?, out? }
//   t: signin | signin_fail | visit | sync | error | cron | admin | submit (homework handed in from the app)
// No names, tokens or content: who someone is comes from the users registry when the panel is drawn.
import { newId } from './chat.js';

export const KEEP_DAYS = 30;
const DAY = 86400_000;
const TZ = 'Asia/Jerusalem';
export const EVENT_TYPES = ['signin', 'signin_fail', 'visit', 'sync', 'error', 'cron', 'admin', 'submit'];

const clip = (v, n) => (v == null ? undefined : String(v).slice(0, n));

/** The device and app a request came from, from its user agent (and the app's own x-mo-d header: pwa or web). */
export function deviceOf(ua = '', mode = '') {
  const s = String(ua);
  let dev = 'אחר';
  if (/MaagalMac\//.test(s)) dev = 'אפליקציית Mac';
  else if (/iPhone/.test(s)) dev = 'iPhone';
  else if (/iPad/.test(s)) dev = 'iPad';
  else if (/Android/.test(s)) dev = 'Android';
  else if (/Macintosh/.test(s)) dev = 'Mac';
  else if (/Windows/.test(s)) dev = 'Windows';
  else if (/Linux|CrOS/.test(s)) dev = 'Linux';
  let browser = '';
  if (dev !== 'אפליקציית Mac') {
    if (/Edg\//.test(s)) browser = 'Edge';
    else if (/(Chrome|CriOS)\//.test(s)) browser = 'Chrome';
    else if (/(Firefox|FxiOS)\//.test(s)) browser = 'Firefox';
    else if (/Safari\//.test(s)) browser = 'Safari';
  }
  const app = dev === 'אפליקציית Mac' ? 'mac' : mode === 'pwa' ? 'pwa' : 'web';
  return { dev, browser, app };
}

// A background job's answer, kept small: numbers, short words and flat maps of them (no lists, no long text).
const prim = (v) => v == null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string';
function smallOut(o) {
  const out = {};
  for (const [k, v] of Object.entries(o).slice(0, 20)) {
    if (prim(v)) out[k] = typeof v === 'string' ? v.slice(0, 160) : v;
    else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = Object.fromEntries(Object.entries(v).slice(0, 10).filter(([, x]) => prim(x)).map(([kk, x]) => [kk, typeof x === 'string' ? x.slice(0, 80) : x]));
    else if (Array.isArray(v)) out[k] = v.length; // a list becomes its length
  }
  return out;
}

/** Records one event. Never throws: the panel must never break what it watches. */
export async function track(box, ev, now = Date.now(), { pruneNow = Math.random() < 0.02 } = {}) { // now and then: drop old ones
  try {
    const e = { id: newId(now), at: now, t: ev.t };
    for (const [k, n] of [['uid', 32], ['why', 40], ['dev', 40], ['browser', 20], ['app', 8], ['path', 120], ['msg', 300], ['job', 30]]) if (ev[k] != null && ev[k] !== '') e[k] = clip(ev[k], n);
    if (typeof ev.ok === 'boolean') e.ok = ev.ok;
    if (Number.isFinite(ev.ms)) e.ms = Math.round(ev.ms);
    if (ev.out && typeof ev.out === 'object') e.out = smallOut(ev.out);
    await box.logAdd(e.id, e);
    if (pruneNow) await prune(box, now);
    return e;
  } catch (err) {
    console.warn('[analytics]', err.message);
    return null;
  }
}

/** Drops events older than KEEP_DAYS (a few hundred at a time; called now and then by track). */
export async function prune(box, now = Date.now(), max = 500) {
  const cut = newId(now - KEEP_DAYS * DAY).slice(0, 9); // the time part of an id
  const old = (await box.logList({ before: cut })).slice(0, max);
  for (const e of old) await box.logDel(e.id);
  return old.length;
}

const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const dayKey = (ms) => dayFmt.format(new Date(ms));

/**
 * The numbers for the panel's lower half.
 * events: the log (any order); users: [{ uid, createdAt, seenAt, dev, … }] from the registry plus each person's
 * summary; chatTimes: when each message in the shared chat was written.
 */
export function buildStats({ events = [], users = [], chatTimes = [], now = Date.now(), days = KEEP_DAYS }) {
  const keys = Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY));
  const row = () => Object.fromEntries(keys.map((k) => [k, 0]));
  const series = { visits: row(), active: row(), signins: row(), signups: row(), syncOk: row(), syncFail: row(), errors: row(), chat: row() };
  const activeBy = Object.fromEntries(keys.map((k) => [k, new Set()]));
  const bump = (name, at) => { const k = dayKey(at); if (k in series[name]) series[name][k]++; };
  for (const e of events) {
    const k = dayKey(e.at);
    if (e.t === 'visit') bump('visits', e.at);
    if (e.t === 'signin') bump('signins', e.at);
    if (e.t === 'sync') bump(e.ok ? 'syncOk' : 'syncFail', e.at);
    if (e.t === 'error' || (e.t === 'cron' && e.ok === false)) bump('errors', e.at);
    if (e.uid && (e.t === 'visit' || e.t === 'signin' || (e.t === 'sync' && e.why === 'manual')) && activeBy[k]) activeBy[k].add(e.uid);
  }
  for (const k of keys) series.active[k] = activeBy[k].size;
  for (const u of users) if (u.createdAt) bump('signups', u.createdAt);
  for (const at of chatTimes) bump('chat', at);

  const since = (ms) => events.filter((e) => e.at >= now - ms);
  const seen = (u) => Math.max(u.seenAt || 0, u.lastSignInAt || 0);
  const week = since(7 * DAY);
  const syncs7 = week.filter((e) => e.t === 'sync');
  const timed = syncs7.filter((e) => e.ok && e.ms);
  const kpi = {
    users: users.length,
    active1: users.filter((u) => seen(u) >= now - DAY).length,
    active7: users.filter((u) => seen(u) >= now - 7 * DAY).length,
    active30: users.filter((u) => seen(u) >= now - 30 * DAY).length,
    new7: users.filter((u) => (u.createdAt || 0) >= now - 7 * DAY).length,
    signins7: week.filter((e) => e.t === 'signin').length,
    signinFails7: week.filter((e) => e.t === 'signin_fail').length,
    visits7: week.filter((e) => e.t === 'visit').length,
    syncs7: syncs7.length,
    syncFails7: syncs7.filter((e) => !e.ok).length,
    syncMs: timed.length ? Math.round(timed.reduce((n, e) => n + e.ms, 0) / timed.length) : null,
    errors1: since(DAY).filter((e) => e.t === 'error').length,
    errors7: week.filter((e) => e.t === 'error').length,
    chat7: chatTimes.filter((t) => t >= now - 7 * DAY).length,
  };
  const count = (xs) => Object.entries(xs.reduce((m, x) => { if (x) m[x] = (m[x] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
  // Hour of day (Israel time) of visits and sign-ins in the last 30 days: when people use the app.
  const hourFmt = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });
  const hours = Array(24).fill(0);
  for (const e of events) if (e.t === 'visit' || e.t === 'signin') hours[Number(hourFmt.format(new Date(e.at))) % 24]++;
  // Where errors come from, the last 7 days.
  const errorPaths = count(week.filter((e) => e.t === 'error').map((e) => e.path || '?')).slice(0, 8);
  return {
    days: keys,
    series: Object.fromEntries(Object.entries(series).map(([n, m]) => [n, keys.map((k) => m[k])])),
    kpi,
    devices: count(users.map((u) => u.dev)),
    apps: count(users.map((u) => u.app)),
    hours,
    errorPaths,
    since: events.length ? Math.min(...events.map((e) => e.at)) : null,
  };
}
