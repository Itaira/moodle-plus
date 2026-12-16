// One scan: read every source, keep what an electrical engineer in Israel would apply to, and merge it with the last
// snapshot (docs/jobs.md "The merge rules"). Nothing here touches storage or the network directly: sources, readers
// and fetch are handed in.
import crypto from 'node:crypto';
import { inIsrael, isEE, fieldsOf, levelOf, AREAS } from './classify.js';
import { safeUrl } from './http.js';
import { companyInfo, normCompany } from './sources.js';

const DAY = 86400000;
const KEEP_FAILED_MS = 3 * DAY; // a source that fails keeps its jobs this long
const SUSPICIOUS_EMPTY = 5;     // a source that listed this many and now lists none has probably changed its page
const SNIPPET = 200;

/** A job's id: stable for the same posting at the same source. */
export const jobId = (sourceId, key) => crypto.createHash('sha1').update(`${sourceId}|${key}`).digest('hex').slice(0, 16);

const AREA_KEYS = new Set(AREAS.map(([k]) => k));
const snippetOf = (text) => String(text || '').replace(/\s+/g, ' ').trim().slice(0, SNIPPET);

async function pool(items, size, fn) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; await fn(items[i], i); }
  }));
}
function withTimeout(promise, ms, what) {
  let timer;
  const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(`${what} timed out`)), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

/** What a source's raw job becomes, or null when it is not ours (abroad, another profession, no usable link). */
function toJob(source, raw, { now, old, text, firstReading }) {
  const url = safeUrl(raw.url);
  const where = inIsrael(raw.location);
  if (!url || !raw.title || !raw.key || !where.ok || !isEE({ title: raw.title, description: text })) return null;
  const job = {
    id: jobId(source.id, raw.key), src: source.id, company: raw.company || source.company, title: String(raw.title).trim(),
    loc: String(raw.location || '').trim(), city: where.city,
    area: !where.city && AREA_KEYS.has(raw.area) ? raw.area : where.area, // a source may know the region without the town (Elbit)
    level: levelOf({ title: raw.title, level: raw.level }),
    fields: fieldsOf({ title: raw.title, description: text }), posted: old?.posted ?? raw.posted ?? null, // once known it stays (some sources only say "3 days ago")
    firstSeen: old?.firstSeen ?? now, lastSeen: now, url, snippet: snippetOf(text), hasDesc: !!text,
  };
  if (raw.ref !== undefined) job.ref = raw.ref;
  // The job's own page listed every location; the list names one. Keep the fuller one once we have it.
  if (old?.locFull) Object.assign(job, { loc: old.loc, city: old.city, area: old.area, locFull: true });
  // What a source lists the first time we read it was there before: it is not "new" (the screen's חדש chip).
  if (old ? old.baseline : firstReading) job.baseline = true;
  return job;
}

/** Fold a description that arrived later into its job (the title still decides the field when it names one). */
export function applyDetail(job, d) {
  const text = String(d?.description || '').trim();
  if (d?.location && inIsrael(d.location).ok) { const where = inIsrael(d.location); Object.assign(job, { loc: d.location, city: where.city, area: where.area, locFull: true }); }
  if (job.posted == null && d?.posted) job.posted = d.posted;
  if (!text) return '';
  job.fields = fieldsOf({ title: job.title, description: text });
  job.snippet = snippetOf(text);
  job.hasDesc = true;
  return text;
}

/**
 * @param prev      the last snapshot, or null
 * @param prevDesc  the descriptions stored with it, by job id
 * @param now       the time of this scan (ms)
 * @param budgetMs  how long the scan may spend before it stops asking for descriptions (the rest wait for the next scan)
 * @returns {{ snapshot, desc }}
 * @param listBudgetMs  after this long no further source is started; the ones left count as failed and keep their jobs
 */
export async function runScan({ prev = null, prevDesc = {}, sources, readers, fetch, now = Date.now(), budgetMs = 240000, listBudgetMs = 170000, concurrency = 8, listTimeoutMs = 60000, clock = Date.now }) {
  const started = clock();
  const oldById = new Map((prev?.jobs || []).map((j) => [j.id, j]));
  const oldBySrc = new Map();
  for (const j of prev?.jobs || []) oldBySrc.set(j.src, [...(oldBySrc.get(j.src) || []), j]);
  const desc = {};
  const report = {};
  const bySource = new Map(); // source id -> jobs, in the order of `sources`

  await pool(sources, concurrency, async (source) => {
    const before = prev?.sources?.[source.id];
    let raws = null;
    let error = null;
    try {
      // The function that runs this is stopped at 300 s, and a stopped scan saves nothing. So: no new source late on.
      if (clock() - started >= listBudgetMs) throw new Error('out of time');
      const reader = readers[source.kind];
      if (!reader?.list) throw new Error(`no reader for ${source.kind}`);
      raws = await withTimeout(reader.list(source, { fetch, now }), listTimeoutMs, source.id);
      if (!Array.isArray(raws)) throw new Error('bad answer');
      if (!raws.length && (before?.raw || 0) >= SUSPICIOUS_EMPTY) { error = `listed nothing (had ${before.raw})`; raws = null; }
    } catch (e) { error = String(e?.message || e).slice(0, 200); }

    if (raws) {
      const jobs = [];
      const seen = new Set();
      for (const raw of raws) {
        const id = raw?.key ? jobId(source.id, raw.key) : null;
        if (!id || seen.has(id)) continue;
        const text = String(raw.description || prevDesc[id] || '').trim();
        const job = toJob(source, raw, { now, old: oldById.get(id), text, firstReading: before?.lastOk == null });
        if (!job) continue;
        seen.add(id);
        if (text) desc[id] = text;
        jobs.push(job);
      }
      bySource.set(source.id, jobs);
      report[source.id] = { ok: true, count: jobs.length, raw: raws.length, error: null, at: now, lastOk: now };
      return;
    }
    // Failed: what it had stays for a while, exactly as it was.
    const lastOk = before?.lastOk ?? null;
    const kept = lastOk != null && now - lastOk <= KEEP_FAILED_MS ? (oldBySrc.get(source.id) || []).map((j) => ({ ...j })) : [];
    for (const j of kept) if (prevDesc[j.id]) desc[j.id] = prevDesc[j.id];
    bySource.set(source.id, kept);
    report[source.id] = { ok: false, count: kept.length, raw: before?.raw || 0, error, at: now, lastOk };
  });

  // techmap is the net: its rows go when we read that company ourselves (and it answered, or still has jobs kept).
  const covered = new Set();
  for (const s of sources) {
    // …or failed only lately: one bad day must not bring its techmap rows up (they would show as new, then vanish).
    const lately = report[s.id]?.lastOk != null && now - report[s.id].lastOk <= KEEP_FAILED_MS;
    if (s.kind === 'techmap' || !(report[s.id]?.ok || bySource.get(s.id)?.length || lately)) continue;
    for (const n of [s.company, s.techmap, ...(s.aliases || []), ...(bySource.get(s.id) || []).map((j) => j.company)]) if (n) covered.add(normCompany(n));
  }
  let jobs = [];
  for (const s of sources) {
    const mine = bySource.get(s.id) || [];
    jobs.push(...(s.kind === 'techmap' ? mine.filter((j) => !covered.has(normCompany(j.company))) : mine));
  }
  // The same posting from two sources: keep the source that has its text. (Two openings with one title at ONE source
  // are two jobs and both stay.)
  const sameKey = (j) => `${normCompany(j.company)}|${j.title.toLowerCase().replace(/\s+/g, ' ')}|${j.city}`;
  const chosen = new Map();
  for (const j of jobs) {
    const cur = chosen.get(sameKey(j));
    if (!cur || (cur.src !== j.src && j.hasDesc && !cur.hasDesc)) chosen.set(sameKey(j), j);
  }
  jobs = jobs.filter((j) => chosen.get(sameKey(j)).src === j.src);

  // Descriptions that need a request of their own: newest jobs first, until the time budget is spent.
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const need = jobs.filter((j) => !j.hasDesc && readers[sourceById.get(j.src)?.kind]?.detail && report[j.src]?.ok).sort((a, b) => b.firstSeen - a.firstSeen);
  await pool(need, concurrency, async (job) => {
    if (clock() - started >= budgetMs) return;
    const source = sourceById.get(job.src);
    try {
      const text = applyDetail(job, await withTimeout(readers[source.kind].detail(source, job, { fetch }), 20000, job.id));
      if (text) desc[job.id] = text;
    } catch { /* stays without text; the next scan, or opening the job, tries again */ }
  });

  const live = new Set(jobs.map((j) => j.id));
  for (const id of Object.keys(desc)) if (!live.has(id)) delete desc[id];
  const counts = new Map();
  for (const j of jobs) counts.set(j.src, (counts.get(j.src) || 0) + 1);
  for (const s of sources) if (report[s.id]) report[s.id].count = counts.get(s.id) || 0;
  const companies = {};
  for (const j of jobs) companies[j.company] ||= companyInfo(j.company, sourceById.get(j.src));
  // When nothing answered (no network), the list keeps the time of its last real scan, so its age shows honestly.
  const anyOk = Object.values(report).some((s) => s.ok);
  return { snapshot: { v: 1, scannedAt: anyOk || !prev ? now : prev.scannedAt, jobs, companies, sources: report }, desc };
}
