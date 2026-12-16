// Lever job boards: `{ board, eu? }` (Mobileye is on the EU instance). One public request, descriptions included.
import { getJson, safeUrl, textOf } from '../http.js';
import { inIsrael } from '../classify.js';

export async function list(source, { fetch }) {
  const data = await getJson(fetch, `https://api.${source.eu ? 'eu.' : ''}lever.co/v0/postings/${encodeURIComponent(source.board)}?mode=json`, { timeout: 30000 });
  const out = [];
  for (const p of Array.isArray(data) ? data : []) {
    const all = [...new Set([p.categories?.location, ...(p.categories?.allLocations || [])].filter(Boolean))];
    const here = all.filter((l) => inIsrael(l).ok);
    const url = safeUrl(p.hostedUrl);
    if (!url || !p.text || (!here.length && p.country !== 'IL')) continue;
    // The posting's own text and its lists ("What will your job look like?", "All you need is:"). `additional` is the
    // same company paragraph on every posting, so it is left out.
    const parts = [String(p.descriptionPlain || '').trim(), ...(p.lists || []).map((l) => `${String(l.text || '').trim()}\n${textOf(l.content)}`.trim())].filter(Boolean);
    out.push({ key: String(p.id), title: p.text, location: here.join(' · ') || 'Israel', url, posted: Number(p.createdAt) || null, description: parts.join('\n\n') || null, level: null });
  }
  return out;
}
