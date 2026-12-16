// jobs.apple.com: the search page and each job page carry their data inside the HTML, as
//   window.__staticRouterHydrationData = JSON.parse("…a JSON document as a JS string…")
// so it is read twice: once as a string, once as the document. Checked live 2026-11-15 (151 jobs in Israel).
import { getText, textOf } from '../http.js';

const SITE = 'https://jobs.apple.com/en-il';
const MAX_PAGES = 20;

function pageData(html) {
  const mark = 'window.__staticRouterHydrationData = JSON.parse(';
  const at = html.indexOf(mark);
  if (at < 0) throw new Error('apple: no page data');
  const start = at + mark.length; // the opening quote of the JS string
  let end = start + 1;
  while (end < html.length && html[end] !== '"') end += html[end] === '\\' ? 2 : 1;
  return JSON.parse(JSON.parse(html.slice(start, end + 1))).loaderData || {};
}

export async function list(source, { fetch }) {
  const out = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const search = pageData(await getText(fetch, `${SITE}/search?location=israel-ISR&page=${page}`, { timeout: 30000 })).search || {};
    const rows = search.searchResults || [];
    for (const r of rows) {
      if (!r.id || !r.postingTitle) continue;
      const towns = [...new Set((r.locations || []).filter((l) => !l.countryName || /israel/i.test(l.countryName)).map((l) => l.name).filter(Boolean))];
      const posted = Date.parse(r.postDateInGMT || r.postingDate || '');
      const ref = `${r.id}/${r.transformedPostingTitle || ''}`;
      out.push({ key: String(r.id), title: r.postingTitle, location: `${towns.join(' · ')}${towns.length ? ', ' : ''}Israel`, url: `${SITE}/details/${ref}`, posted: Number.isNaN(posted) ? null : posted, description: null, level: null, ref });
    }
    if (!rows.length || out.length >= (Number(search.totalRecords) || 0)) break;
  }
  return out;
}

export async function detail(source, job, { fetch }) {
  const d = pageData(await getText(fetch, `${SITE}/details/${job.ref}`, { timeout: 30000 })).jobDetails?.jobsData || {};
  const part = (title, body) => (body ? `${title ? `${title}\n` : ''}${textOf(String(body).replace(/\n/g, '<br>'))}` : '');
  return { description: [part('', d.jobSummary), part('', d.description), part('Responsibilities', d.responsibilities), part('Minimum qualifications', d.minimumQualifications), part('Preferred qualifications', d.preferredQualifications)].filter(Boolean).join('\n\n') };
}
