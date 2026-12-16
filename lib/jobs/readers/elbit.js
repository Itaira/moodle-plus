// Elbit Systems: its careers site (elbitsystemscareer.com) loads every opening from one public file. Each has its full
// text and a region, but no town, and the site has no address for a single opening: the link goes to the site's jobs
// page, and the description starts with the job number to look for there. Checked live 2026-11-15 (543 openings).
import { getJson, textOf } from '../http.js';

const FILE = 'https://elbitsystemscareer.com/cron/jobs.json';
const JOBS_PAGE = 'https://elbitsystemscareer.com/jobs';
// Elbit's region → [what we show, our area key]. Other values ("Relocation", "DataMigration") are not jobs in Israel.
const REGIONS = { North: ['צפון', 'north'], Haifa: ['חיפה', 'haifa'], Sharon: ['שרון', 'sharon'], Center: ['מרכז', 'center'], Shfela: ['שפלה', 'center'], 'Jerusalem Area': ['אזור ירושלים', 'jerusalem'], South: ['דרום', 'south'], 'Nationwide deployment': ['כל הארץ', 'other'] };
const decode = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export async function list(source, { fetch }) {
  const rows = await getJson(fetch, FILE, { timeout: 45000 });
  if (!Array.isArray(rows)) throw new Error('elbit: no job list');
  const out = [];
  for (const r of rows) {
    const region = REGIONS[r.area];
    if (!r.jobId || !r.jobTitle || !region) continue;
    const posted = Date.parse(`${r.openDate || ''}Z`);
    const body = textOf(decode(r.description));
    const needs = textOf(decode(r.requirements));
    const parts = [r.jobCode ? `מספר המשרה באתר אלביט: ${r.jobCode}` : '', body, needs ? `דרישות\n${needs}` : ''].filter(Boolean);
    out.push({ key: String(r.jobId), title: String(r.jobTitle).trim(), location: `${region[0]}, ישראל`, area: region[1], url: JOBS_PAGE, posted: Number.isNaN(posted) ? null : posted, level: null, description: body || needs ? parts.join('\n\n') : null });
  }
  return out;
}
