// Greenhouse job boards: `{ board }`. One public request returns every opening with its description.
import { getJson, safeUrl, textOf } from '../http.js';
import { inIsrael } from '../classify.js';

// Greenhouse sends the description as HTML that is itself entity-encoded ("&lt;p&gt;A &amp;amp; B&lt;/p&gt;").
const decode = (s) => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');

export async function list(source, { fetch }) {
  const data = await getJson(fetch, `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(source.board)}/jobs?content=true`, { timeout: 30000 });
  const out = [];
  for (const j of data.jobs || []) {
    const url = safeUrl(j.absolute_url);
    const location = j.location?.name || '';
    if (!url || !j.title || !inIsrael(location).ok) continue;
    const posted = Date.parse(j.first_published || j.updated_at || '');
    out.push({ key: String(j.id), title: j.title, location, url, posted: Number.isNaN(posted) ? null : posted, description: textOf(decode(j.content)) || null, level: null });
  }
  return out;
}
