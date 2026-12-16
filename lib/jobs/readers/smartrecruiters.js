// SmartRecruiters: `{ companyId }` (Renesas is "RenesasElectronics"). The public postings API filters by country;
// the description needs one more request per posting.
import { getJson, textOf } from '../http.js';

const api = (s) => `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(s.companyId)}/postings`;
const PAGE = 100;

export async function list(source, { fetch }) {
  const out = [];
  for (let offset = 0; offset < 1000; offset += PAGE) {
    const data = await getJson(fetch, `${api(source)}?country=il&limit=${PAGE}&offset=${offset}`);
    const rows = data.content || [];
    for (const p of rows) {
      if (!p.id || !p.name) continue;
      const posted = Date.parse(p.releasedDate || '');
      out.push({
        key: String(p.id), title: p.name, location: [p.location?.city, 'Israel'].filter(Boolean).join(', '),
        url: `https://jobs.smartrecruiters.com/${encodeURIComponent(source.companyId)}/${encodeURIComponent(p.id)}`,
        posted: Number.isNaN(posted) ? null : posted, description: null, level: p.experienceLevel?.label || null, ref: String(p.id),
      });
    }
    if (rows.length < PAGE || offset + PAGE >= (Number(data.totalFound) || 0)) break;
  }
  return out;
}

export async function detail(source, job, { fetch }) {
  const s = (await getJson(fetch, `${api(source)}/${encodeURIComponent(job.ref)}`)).jobAd?.sections || {};
  const parts = [s.jobDescription, s.qualifications, s.additionalInformation].map((x) => [x?.title, textOf(x?.text)]).filter(([, body]) => body).map(([title, body]) => `${title || ''}\n${body}`.trim());
  return { description: parts.join('\n\n') };
}
