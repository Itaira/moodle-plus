// Workday career sites (NVIDIA, Intel, Marvell, KLA, Applied Materials…): `{ host, tenant, wdSite }`, e.g.
// nvidia.wd5 / nvidia / NVIDIAExternalCareerSite. The site's own search answers in JSON. Checked live 2026-11-15.
import { postJson, getJson, relDate, textOf } from '../http.js';
import { inIsrael } from '../classify.js';

const PAGE = 20;      // the most a Workday site gives per request
const MAX_JOBS = 1000;
const api = (s) => `https://${s.host}.myworkdayjobs.com/wday/cxs/${s.tenant}/${s.wdSite}`;

/**
 * Which filter means "Israel" on this site. Every tenant names its location filters differently (locationCountry,
 * Country, locationHierarchy1, locations…), so it is found, not configured: a country-level value called exactly
 * "Israel" when there is one, otherwise every town-level value that mentions Israel under the filter that has them.
 */
function israelFacet(facets) {
  const groups = new Map(); // filter name -> [{ id, descriptor, count }]
  const walk = (node, param) => {
    for (const v of node.values || []) {
      if (v.values) walk(v, v.facetParameter || param);
      else if ((/israel/i.test(v.descriptor || '') || /\bISR\b/.test(v.descriptor || '')) && v.id) groups.set(param, [...(groups.get(param) || []), v]);
    }
  };
  for (const f of facets || []) walk(f, f.facetParameter);
  for (const [param, vals] of groups) {
    const country = vals.find((v) => /^\s*israel\s*$/i.test(v.descriptor));
    if (country) return { [param]: [country.id] };
  }
  const best = [...groups].sort((a, b) => b[1].length - a[1].length)[0];
  return best ? { [best[0]]: best[1].map((v) => v.id) } : null;
}

/** "/job/Israel-Tel-Aviv/Title_JR1" → "Israel, Tel Aviv" (the first place in the link is where the job is listed). */
const placeFromPath = (path) => decodeURIComponent((String(path).match(/^\/job\/([^/]+)\//) || [])[1] || '').replace(/^Israel-+/i, 'Israel, ').replace(/-+/g, ' ').trim();

export async function list(source, { fetch, now }) {
  const url = `${api(source)}/jobs`;
  const first = await postJson(fetch, url, { appliedFacets: {}, limit: 1, offset: 0, searchText: '' });
  const appliedFacets = israelFacet(first.facets);
  if (!appliedFacets) throw new Error('no Israel filter');
  const out = [];
  let total = Infinity;
  let read = 0;
  for (let offset = 0; offset < Math.min(total, MAX_JOBS); offset += PAGE) {
    const page = await postJson(fetch, url, { appliedFacets, limit: PAGE, offset, searchText: '' });
    if (offset === 0) total = Number(page.total) || 0; // later pages answer total: 0
    const rows = page.jobPostings || [];
    read += rows.length;
    for (const p of rows) {
      if (!p.title || !p.externalPath) continue;
      // The Israel filter already chose this job. Its place text may still not say so: a job in several countries is
      // linked by its first one, and a site may be named after a campus. Then the town comes later, from the job page.
      const many = /^\d+ Locations$/i.test(p.locationsText || '') || !p.locationsText;
      const place = many ? placeFromPath(p.externalPath) : p.locationsText;
      out.push({
        key: p.bulletFields?.[0] || p.externalPath, title: p.title,
        location: inIsrael(place).ok ? place : many ? 'Israel' : `${place}, Israel`,
        posted: relDate(p.postedOn, now), description: null, level: null,
        url: `https://${source.host}.myworkdayjobs.com/${source.wdSite}${p.externalPath}`, ref: p.externalPath,
      });
    }
    if (rows.length < PAGE) break;
  }
  // Stopping short would make the unread jobs look closed.
  if (read < Math.min(total, MAX_JOBS)) throw new Error(`short answer (${read} of ${total})`);
  return out;
}

export async function detail(source, job, { fetch }) {
  const info = (await getJson(fetch, `${api(source)}${job.ref}`)).jobPostingInfo || {};
  const places = [info.location, ...(info.additionalLocations || [])].filter((l) => /israel/i.test(l || ''));
  const posted = Date.parse(info.startDate || '');
  return { description: textOf(info.jobDescription), location: places.join(' · ') || undefined, posted: Number.isNaN(posted) ? undefined : posted };
}
