// Google careers: the results page for Israel carries its rows inside a script,
//   AF_initDataCallback({key: 'ds:1', …, data:[rows, null, total, pageSize], sideChannel: {}});
// each row an array: [0] id, [1] title, [3] responsibilities, [4] qualifications, [9] locations, [10] description,
// [12] when it was published. Checked live 2026-11-15 (67 openings in Israel).
import { getText, textOf, jsonAt } from '../http.js';
import { inIsrael } from '../classify.js';

const RESULTS = 'https://www.google.com/about/careers/applications/jobs/results/';
const MAX_PAGES = 15;
const html = (cell) => (Array.isArray(cell) ? cell[1] : cell) || '';

function pageData(page) {
  const at = page.indexOf("AF_initDataCallback({key: 'ds:1'");
  const data = at < 0 ? -1 : page.indexOf('data:', at);
  if (data < 0) throw new Error('google: no page data');
  const value = jsonAt(page, page.indexOf('[', data));
  if (!Array.isArray(value?.[0])) throw new Error('google: no page data');
  return value;
}

export async function list(source, { fetch }) {
  const out = [];
  let read = 0;
  for (let page = 1; page <= MAX_PAGES; page++) {
    const [rows, , total] = pageData(await getText(fetch, `${RESULTS}?location=Israel&page=${page}`, { timeout: 30000 }));
    read += rows.length;
    for (const r of rows) {
      const here = (r[9] || []).map((l) => l?.[0]).filter((name) => name && inIsrael(name).ok);
      if (!r[0] || !r[1] || !here.length) continue;
      const duties = textOf(html(r[3]));
      const parts = [textOf(html(r[10])), duties ? `Responsibilities\n${duties}` : '', textOf(html(r[4]))].filter(Boolean);
      out.push({ key: String(r[0]), title: String(r[1]), location: here.join(' · '), url: `${RESULTS}${encodeURIComponent(r[0])}`, posted: r[12]?.[0] ? Number(r[12][0]) * 1000 : null, level: null, description: parts.join('\n\n') || null });
    }
    if (!rows.length || read >= (Number(total) || 0)) break;
  }
  return out;
}
