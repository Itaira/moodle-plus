// Eightfold career sites: `{ origin, domain }` (Microsoft: apply.careers.microsoft.com / microsoft.com). The site's own
// search answers in JSON, ten positions at a time. It refuses fast repeats (HTTP 429), so pages are read one by one.
import { getJson, textOf } from '../http.js';
import { inIsrael } from '../classify.js';

const PAGE = 10;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** Ask again after "too many requests" (HTTP 429): twice, 3 then 6 seconds later. */
async function patient(ask, wait = pause) {
  for (let tries = 0; ; tries++) {
    try { return await ask(); } catch (e) {
      if (!/HTTP 429/.test(e.message) || tries >= 2) throw e;
      await wait(3000 * (tries + 1));
    }
  }
}

export async function list(source, { fetch, wait }) {
  const out = [];
  for (let start = 0; start < 1000; start += PAGE) {
    const data = (await patient(() => getJson(fetch, `${source.origin}/api/pcsx/search?domain=${encodeURIComponent(source.domain)}&query=&location=Israel&start=${start}`), wait)).data || {};
    const rows = data.positions || [];
    for (const p of rows) {
      const here = (p.locations || []).filter((l) => inIsrael(l).ok);
      if (!p.id || !p.name || !here.length) continue;
      // "Israel, Tel Aviv, Herzliya" → "Herzliya"; "Israel, Multiple Locations, …" names no town.
      const towns = [...new Set(here.map((l) => l.split(',').pop().trim()).filter((t) => t && !/multiple locations|^israel$/i.test(t)))];
      out.push({
        key: String(p.id), title: p.name, location: `${towns.join(' · ')}${towns.length ? ', ' : ''}Israel`,
        url: `${source.origin}${p.positionUrl || `/careers/job/${p.id}`}`, posted: p.postedTs ? Number(p.postedTs) * 1000 : null, description: null, level: null, ref: String(p.id),
      });
    }
    if (rows.length < PAGE || start + PAGE >= (Number(data.count) || 0)) break;
  }
  return out;
}

export async function detail(source, job, { fetch, wait }) {
  const data = (await patient(() => getJson(fetch, `${source.origin}/api/pcsx/position_details?position_id=${encodeURIComponent(job.ref)}&domain=${encodeURIComponent(source.domain)}`), wait)).data || {};
  return { description: textOf(data.jobDescription) };
}
