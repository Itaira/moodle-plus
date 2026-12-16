// amazon.jobs has its own public search answer in JSON. In Israel most hardware roles are Annapurna Labs (the chip
// group), which the answer names in `company_name`; those jobs are shown under that name.
import { getJson, textOf } from '../http.js';

const PAGE = 100;
const city = (raw) => { try { return JSON.parse(raw).city || ''; } catch { return ''; } };

export async function list(source, { fetch }) {
  const out = [];
  for (let offset = 0; offset < 2000; offset += PAGE) {
    const data = await getJson(fetch, `https://www.amazon.jobs/en/search.json?country=ISR&result_limit=${PAGE}&offset=${offset}`, { timeout: 30000 });
    const rows = data.jobs || [];
    for (const j of rows) {
      if (!j.id_icims || !j.title || !j.job_path || (j.country_code && j.country_code !== 'ISR')) continue;
      const cities = [...new Set([j.city, ...(j.locations || []).map(city)].filter(Boolean))];
      const posted = Date.parse(`${j.posted_date || ''} UTC`);
      const parts = [textOf(j.description), j.basic_qualifications && `Basic qualifications\n${textOf(j.basic_qualifications)}`, j.preferred_qualifications && `Preferred qualifications\n${textOf(j.preferred_qualifications)}`].filter(Boolean);
      const job = { key: String(j.id_icims), title: j.title, location: `${cities.join(' · ')}${cities.length ? ', ' : ''}Israel`, url: `https://www.amazon.jobs${j.job_path}`, posted: Number.isNaN(posted) ? null : posted, description: parts.join('\n\n') || null, level: null };
      if (/^annapurna/i.test(j.company_name || '')) job.company = 'Annapurna Labs';
      out.push(job);
    }
    if (rows.length < PAGE || offset + PAGE >= (Number(data.hits) || 0)) break;
  }
  return out;
}
