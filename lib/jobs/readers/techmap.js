// techmap (github.com/mluggy/techmap, Open Database License): an open list of Israeli tech companies and their open
// jobs, refreshed every few days. It gives a title, a town and a link, never a description. It is the net under the
// direct readers: every company we do not read ourselves still shows up through it.
import { getText, safeUrl } from '../http.js';
import { isEE } from '../classify.js';

const RAW = 'https://raw.githubusercontent.com/mluggy/techmap/main/jobs';
/** The lists that can hold a job for an electrical engineer. "hardware" is taken whole, the rest by title. */
export const LISTS = ['hardware', 'software', 'qa', 'design', 'data-science', 'security', 'devops', 'product', 'project-management', 'support'];

/** A CSV with a header row → objects. Fields may be quoted, hold commas, line breaks and doubled quotes. */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const s = String(text || '').replace(/^﻿/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return head ? body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? '']))) : [];
}

/** The link without techmap's own tracking parameters. */
function cleanUrl(u) {
  const safe = safeUrl(u);
  if (!safe) return null;
  const url = new URL(safe);
  for (const k of [...url.searchParams.keys()]) if (k.startsWith('utm_')) url.searchParams.delete(k);
  return url.href;
}

export async function list(source, { fetch }) {
  const seen = new Set();
  const out = [];
  for (const name of LISTS) {
    let text;
    // A list that is gone from techmap (404) is skipped. Any other failure fails the whole reading: carrying on would
    // make that list's jobs look closed, and they would come back tomorrow marked new.
    try { text = await getText(fetch, `${RAW}/${name}.csv`, { timeout: 30000 }); } catch (e) { if (name !== 'hardware' && /HTTP 404/.test(e.message)) continue; throw e; }
    for (const r of parseCsv(text)) {
      const url = cleanUrl(r.url);
      if (!url || !r.company || !r.title || (name !== 'hardware' && !isEE({ title: r.title }))) continue;
      const key = url.split('?')[0];
      if (seen.has(key)) continue;
      seen.add(key);
      // `updated` is the day techmap last saw the job, not the day it was posted, so the posting date stays unknown.
      out.push({ key, company: r.company, title: r.title, location: r.city || 'ישראל', level: r.level || null, posted: null, description: null, url });
    }
  }
  return out;
}
