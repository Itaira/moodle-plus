// Persistence. Two backends with the same async interface (see docs/deploy.md):
//   FileStore  – local runs: data/store.json + data/uploads/ (chmod 600)
//   NeonStore  – Vercel: Neon Postgres (one key/value table) via @neondatabase/serverless
//   RedisStore – Vercel alternative: Upstash Redis over its REST API
//
// Every store is also the ROOT of per-user scopes (docs/multi-user.md): store.forUser(uid) is a store with the same
// interface that reads and writes only that person's state and files. The root's own state is the single-user data
// from before (kept as it was; the owner's scope starts as a copy of it, see lib/users.js). The root also keeps the
// users index, one entry per user, so adding a user can never drop another.
//
//                      state                     files                          users index
//   FileStore   root   data/store.json           data/uploads/<id>              data/users.json
//               user   data/users/<uid>/store.json  data/users/<uid>/uploads/<id>
//   Neon/Redis  root   mo:state                  mo:file:<id>                   Neon rows mo:users:<uid> / Redis hash mo:users
//               user   mo:user:<uid>:state       mo:user:<uid>:file:<id>
//
// store.shared(name) is a scope that belongs to everyone (the group chat, docs/social.md): its own files, plus a LOG,
// entries that are only ever added or removed one at a time (never load-change-save, so people writing at the same
// moment cannot lose each other's entries). Ids sort by time; logList returns them oldest first.
//   FileStore   data/shared/<name>/log.json, data/shared/<name>/uploads/<id>
//   Neon        rows mo:shared:<name>:log:<id>, mo:shared:<name>:file:<id>      Redis: hash mo:shared:<name>:log
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { DEFAULT_PLANNER_SETTINGS } from './planner.js';

export function emptyMoodle() {
  return { user: null, courses: [], tasks: [], calendarEvents: [], contents: {}, news: [], warnings: [], syncedAt: null };
}

export function emptyState() {
  return {
    version: 1,
    connection: null, // { baseUrl, token, privateToken, demo }
    gmail: null,      // { email, refreshToken, connectedAt, messages: [alert items], syncedAt, error }, see lib/gmail.js
    libraryCred: null, // { user, enc, savedAt }: this person's library login, password sealed (lib/secretbox.js). Never sent to the browser.
    claudeLink: null,  // { secret, createdAt, lastUsedAt }: their Claude connector link (lib/mcp.js). Only GET /api/claude sends it.
    scheduleSource: null, // { url, frameUrl, hash, title, count, checkedAt, changedAt, error }: a Claude artifact page holding this person's weekly schedule (lib/artifact-schedule.js). Set by hand, Friend A only (2026-12-03).
    push: null,        // { subs: [{ endpoint, keys, createdAt, ua }], prefs, seen: { key: time } }: push notifications (lib/push.js). Never sent whole.
    moodle: emptyMoodle(),
    user: {
      settings: {
        ...DEFAULT_PLANNER_SETTINGS,
        autoPlan: false,       // the automatic study planner, off unless the person turns it on (owner, 2026-12-02)
        weekStart: 0,          // 0 = Sunday, 1 = Monday
        semester: { start: null, end: null },
        autoSyncHours: 6,
        dayStartHour: 8,       // timetable grid
        dayEndHour: 21,
        timeZone: null,        // IANA zone, set from the browser on first load
      },
      courseSettings: {},    // courseId -> { hidden, color }
      taskOverrides: {},     // taskId -> { estimateMin, doneMin, done, hidden }
      customTasks: [],       // user-created homework / to-dos
      priority: [],          // task ids pinned to the priority list on היום, in the person's order
      exams: [],             // { id, courseId, title, date, prepHours, doneMin, location }
      timetable: [],         // weekly classes of the active schedule
      avatarV: null,         // the person's own uploaded avatar, its version (lib/app.js /api/me/avatar); null = the cartoon
      classChanges: [],      // one-off changes to classes (cancelled, moved, extra, notice), lib/classchanges.js
      schedules: [],         // saved schedules [{ id, name, entries (null for the active one) }], see app.js
      activeSchedule: null,  // id of the schedule that drives the app
      dayPlans: [],          // my own blocks on a day: { id, title, start, end, courseId, done }
      learn: {},             // "<course>:<question or lesson>" -> 1: solved / understood in ללמוד (docs/learn.md)
      progress: {},          // courseId -> [{ id, t, done }]: the course's topics and which are covered (docs/progress.md)
      notes: {},             // courseId -> markdown
      uploads: {},           // courseId -> [{ id, name, size, time, type }]
      newsRead: {},          // newsId -> true
      starred: {},           // fileurl -> true
    },
  };
}

/** Merge saved state over defaults so new settings appear after upgrades. */
function hydrate(saved) {
  const base = emptyState();
  if (!saved) return base;
  return {
    ...base, ...saved,
    moodle: { ...base.moodle, ...saved.moodle },
    user: { ...base.user, ...saved.user, settings: { ...base.user.settings, ...saved.user?.settings } },
  };
}

/** A user id is safe to put in a key or a path: lowercase letters and digits only. */
export const isUid = (uid) => typeof uid === 'string' && /^[a-z0-9]{1,32}$/.test(uid);
const pack = (state) => zlib.gzipSync(JSON.stringify(state)).toString('base64');
const unpack = (raw) => hydrate(JSON.parse(zlib.gunzipSync(Buffer.from(raw, 'base64')).toString('utf8')));

/** Entries [id, value] → the values in id order, within (after, before), keeping the newest `limit`. */
function pickLog(entries, { after = '', before = '~', limit = 0 } = {}) {
  const xs = entries.filter(([id]) => id > after && id < before).sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([, v]) => v);
  return limit ? xs.slice(-limit) : xs;
}

class BaseStore {
  /** Load fresh state, apply fn, save. Returns the new state. */
  async update(fn) {
    const s = await this.load();
    await fn(s);
    await this.save(s);
    return s;
  }

  /** The store of one user: same interface, that user's state and files only. Always the same object for a uid. */
  forUser(uid) {
    if (!isUid(uid)) throw new Error('bad uid');
    const root = this.root || this;
    root.scopes ||= new Map();
    if (!root.scopes.has(uid)) root.scopes.set(uid, Object.assign(root.scoped(uid), { root }));
    return root.scopes.get(uid);
  }

  /** A scope shared by everyone (see the top of this file). Always the same object for a name. */
  shared(name) {
    if (!isUid(name)) throw new Error('bad name');
    const root = this.root || this;
    root.sharedScopes ||= new Map();
    if (!root.sharedScopes.has(name)) root.sharedScopes.set(name, Object.assign(root.sharedScoped(name), { root }));
    return root.sharedScopes.get(name);
  }

  /** Users index (root): merge `patch` into this one user's entry, creating it when new. */
  async putUser(uid, patch = {}) {
    if (!isUid(uid)) throw new Error('bad uid');
    const root = this.root || this;
    const next = { createdAt: Date.now(), ...(await root.getUser(uid)), ...patch, uid };
    await root.setUser(uid, next);
    return next;
  }
}

export class FileStore extends BaseStore {
  constructor(dir) {
    super();
    this.dir = dir;
    this.file = path.join(dir, 'store.json');
    this.filesDir = path.join(dir, 'uploads');
    this.maxUpload = 100 * 1024 * 1024;
    this.kind = 'file';
  }

  async load() {
    if (!fs.existsSync(this.file)) return emptyState();
    try {
      return hydrate(JSON.parse(fs.readFileSync(this.file, 'utf8')));
    } catch (e) {
      const backup = `${this.file}.corrupt-${Date.now()}`;
      fs.copyFileSync(this.file, backup);
      console.error(`store.json was unreadable (${e.message}); backed up to ${backup}`);
      return emptyState();
    }
  }

  /** Folders appear on the first write, so merely looking at a scope leaves nothing behind. */
  mkdirs() { fs.mkdirSync(this.filesDir, { recursive: true }); }

  async save(state) {
    this.mkdirs();
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }

  async exists() { return fs.existsSync(this.file); }
  /** Write the state only when this scope has none (a hard link fails when the file is already there). */
  async saveIfAbsent(state) {
    this.mkdirs();
    const tmp = `${this.file}.new-${process.pid}-${Date.now()}`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 1), { mode: 0o600 });
    try { fs.linkSync(tmp, this.file); return true; } catch (e) { if (e.code === 'EEXIST') return false; throw e; } finally { fs.rmSync(tmp, { force: true }); }
  }

  async putFile(id, buf) { this.mkdirs(); fs.writeFileSync(path.join(this.filesDir, id), buf, { mode: 0o600 }); }
  async getFile(id) { const p = path.join(this.filesDir, id); return fs.existsSync(p) ? fs.readFileSync(p) : null; }
  async delFile(id) { fs.rmSync(path.join(this.filesDir, id), { force: true }); }

  scoped(uid) { return new FileStore(path.join(this.dir, 'users', uid)); }
  sharedScoped(name) { return new FileStore(path.join(this.dir, 'shared', name)); }
  logMap() { const f = path.join(this.dir, 'log.json'); try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; } catch { return {}; } }
  logWrite(map) { this.mkdirs(); const f = path.join(this.dir, 'log.json'); fs.writeFileSync(`${f}.tmp`, JSON.stringify(map), { mode: 0o600 }); fs.renameSync(`${f}.tmp`, f); }
  async logAdd(id, value) { this.logWrite({ ...this.logMap(), [id]: value }); }
  async logGet(id) { return this.logMap()[id] ?? null; }
  async logDel(id) { const m = this.logMap(); delete m[id]; this.logWrite(m); }
  async logList(range) { return pickLog(Object.entries(this.logMap()), range); }
  usersMap() { const f = path.join(this.dir, 'users.json'); try { return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : {}; } catch { return {}; } }
  async users() { return Object.values(this.usersMap()); }
  async getUser(uid) { const m = this.usersMap(); return Object.hasOwn(m, uid) ? m[uid] : null; }
  async setUser(uid, entry) {
    const f = path.join(this.dir, 'users.json');
    this.mkdirs();
    fs.writeFileSync(`${f}.tmp`, JSON.stringify({ ...this.usersMap(), [uid]: entry }, null, 1), { mode: 0o600 });
    fs.renameSync(`${f}.tmp`, f);
  }
}

export class RedisStore extends BaseStore {
  constructor(url, token, prefix = 'mo') {
    super();
    this.url = url.replace(/\/+$/, '');
    this.token = token;
    this.prefix = prefix;
    this.ns = prefix; // the root's keys; a user's scope uses mo:user:<uid>
    // Vercel functions accept request bodies up to ~4.5 MB; base64 adds a third.
    this.maxUpload = 4 * 1024 * 1024;
    this.kind = 'redis';
  }

  async cmd(...args) {
    const res = await fetch(this.url, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(15000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) throw new Error(`שגיאת אחסון: ${data.error || res.status}`);
    return data.result;
  }

  async load() {
    const raw = await this.cmd('GET', `${this.ns}:state`);
    return raw ? unpack(raw) : emptyState();
  }

  async save(state) { await this.cmd('SET', `${this.ns}:state`, pack(state)); }
  async exists() { return (await this.cmd('EXISTS', `${this.ns}:state`)) === 1; }
  async saveIfAbsent(state) { return (await this.cmd('SET', `${this.ns}:state`, pack(state), 'NX')) === 'OK'; }

  async putFile(id, buf) { await this.cmd('SET', `${this.ns}:file:${id}`, buf.toString('base64')); }
  async getFile(id) { const r = await this.cmd('GET', `${this.ns}:file:${id}`); return r ? Buffer.from(r, 'base64') : null; }
  async delFile(id) { await this.cmd('DEL', `${this.ns}:file:${id}`); }

  scoped(uid) { return Object.assign(new RedisStore(this.url, this.token, this.prefix), { ns: `${this.prefix}:user:${uid}` }); }
  sharedScoped(name) { return Object.assign(new RedisStore(this.url, this.token, this.prefix), { ns: `${this.prefix}:shared:${name}` }); }
  async logEntries() {
    const flat = (await this.cmd('HGETALL', `${this.ns}:log`)) || []; // [id, json, id, json, …]
    const out = [];
    for (let i = 0; i < flat.length; i += 2) out.push([flat[i], JSON.parse(flat[i + 1])]);
    return out;
  }
  async logAdd(id, value) { await this.cmd('HSET', `${this.ns}:log`, id, JSON.stringify(value)); }
  async logGet(id) { const v = await this.cmd('HGET', `${this.ns}:log`, id); return v ? JSON.parse(v) : null; }
  async logDel(id) { await this.cmd('HDEL', `${this.ns}:log`, id); }
  async logList(range) { return pickLog(await this.logEntries(), range); }
  async users() {
    const flat = (await this.cmd('HGETALL', `${this.prefix}:users`)) || []; // [uid, json, uid, json, …]
    return flat.filter((_, i) => i % 2 === 1).map((v) => JSON.parse(v));
  }
  async getUser(uid) { const v = await this.cmd('HGET', `${this.prefix}:users`, uid); return v ? JSON.parse(v) : null; }
  async setUser(uid, entry) { await this.cmd('HSET', `${this.prefix}:users`, uid, JSON.stringify(entry)); }
}

export class NeonStore extends BaseStore {
  constructor(databaseUrl, prefix = 'mo') {
    super();
    this.databaseUrl = databaseUrl;
    this.prefix = prefix;
    this.ns = prefix; // the root's keys; a user's scope uses mo:user:<uid>
    this.maxUpload = 4 * 1024 * 1024; // Vercel request bodies are capped at ~4.5 MB
    this.kind = 'neon';
    this.ready = null;
  }

  async sql() {
    if (this.root) return this.root.sql(); // one connection and one table check for all scopes
    // Loaded lazily so local runs need no npm install.
    this.ready ||= (async () => {
      const { neon } = await import('@neondatabase/serverless');
      const sql = neon(this.databaseUrl);
      await sql`create table if not exists mo_kv (k text primary key, v text not null, updated_at timestamptz not null default now())`;
      return sql;
    })().catch((e) => { this.ready = null; throw e; });
    return this.ready;
  }

  async get(k) { const sql = await this.sql(); const rows = await sql`select v from mo_kv where k = ${k}`; return rows[0]?.v ?? null; }
  async set(k, v) { const sql = await this.sql(); await sql`insert into mo_kv (k, v) values (${k}, ${v}) on conflict (k) do update set v = excluded.v, updated_at = now()`; }
  async del(k) { const sql = await this.sql(); await sql`delete from mo_kv where k = ${k}`; }

  async load() {
    const raw = await this.get(`${this.ns}:state`);
    return raw ? unpack(raw) : emptyState();
  }
  async save(state) { await this.set(`${this.ns}:state`, pack(state)); }
  async exists() { const sql = await this.sql(); return (await sql`select 1 from mo_kv where k = ${`${this.ns}:state`}`).length > 0; }
  async saveIfAbsent(state) {
    const sql = await this.sql();
    const rows = await sql`insert into mo_kv (k, v) values (${`${this.ns}:state`}, ${pack(state)}) on conflict (k) do nothing returning k`;
    return rows.length > 0;
  }
  async putFile(id, buf) { await this.set(`${this.ns}:file:${id}`, buf.toString('base64')); }
  async getFile(id) { const r = await this.get(`${this.ns}:file:${id}`); return r ? Buffer.from(r, 'base64') : null; }
  async delFile(id) { await this.del(`${this.ns}:file:${id}`); }

  scoped(uid) { return Object.assign(new NeonStore(this.databaseUrl, this.prefix), { ns: `${this.prefix}:user:${uid}` }); }
  sharedScoped(name) { return Object.assign(new NeonStore(this.databaseUrl, this.prefix), { ns: `${this.prefix}:shared:${name}` }); }
  // The log: one row per entry. Ids are compared as plain bytes (collate "C"), whatever the database's own collation.
  async logAdd(id, value) { await this.set(`${this.ns}:log:${id}`, JSON.stringify(value)); }
  async logGet(id) { const v = await this.get(`${this.ns}:log:${id}`); return v ? JSON.parse(v) : null; }
  async logDel(id) { await this.del(`${this.ns}:log:${id}`); }
  async logList({ after = '', before = '~', limit = 0 } = {}) {
    const sql = await this.sql();
    const p = `${this.ns}:log:`;
    const rows = limit
      ? await sql`select v from mo_kv where k like ${`${p}%`} and k collate "C" > ${p + after} and k collate "C" < ${p + before} order by k collate "C" desc limit ${limit}`
      : await sql`select v from mo_kv where k like ${`${p}%`} and k collate "C" > ${p + after} and k collate "C" < ${p + before} order by k collate "C" desc`;
    return rows.reverse().map((r) => JSON.parse(r.v));
  }
  async users() { const sql = await this.sql(); return (await sql`select v from mo_kv where k like ${`${this.prefix}:users:%`}`).map((r) => JSON.parse(r.v)); }
  async getUser(uid) { const v = await this.get(`${this.prefix}:users:${uid}`); return v ? JSON.parse(v) : null; }
  async setUser(uid, entry) { await this.set(`${this.prefix}:users:${uid}`, JSON.stringify(entry)); }
}

/** Neon or Upstash when their env vars are present (Vercel), otherwise local files. */
export function createStore({ dataDir }) {
  // Safety: the test runner must never reach a real database, even if credentials leak into the shell.
  if (process.env.NODE_TEST_CONTEXT && !process.env.MO_ALLOW_REAL_DB) {
    delete process.env.DATABASE_URL; delete process.env.POSTGRES_URL;
    // Redis URLs may only point at a local mock (test/hosted.test.js runs one on 127.0.0.1).
    for (const k of ['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL']) {
      const v = process.env[k];
      if (v && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/|$)/.test(v)) delete process.env[k];
    }
  }
  const pg = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (pg) return new NeonStore(pg);
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) return new RedisStore(url, token);
  if (process.env.VERCEL) throw new Error('No storage configured: connect a Neon (or Upstash Redis) database to this Vercel project.');
  return new FileStore(dataDir);
}
