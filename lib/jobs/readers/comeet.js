// Comeet (the hiring system of many Israeli companies): `{ path }` like "retym/C6.003" (name / company id, as techmap
// lists it). The company's page on comeet.com carries a public key for Comeet's careers API, and that API returns every
// opening with its description. If the API refuses, the openings on the page itself are used (they have no text).
import { getJson, getText, safeUrl, textOf, jsonAt } from '../http.js';
import { inIsrael } from '../classify.js';

function toJob(p) {
  const loc = p.location || {};
  const place = [loc.city, loc.name].filter(Boolean).join(', ');
  const url = safeUrl(p.url_comeet_hosted_page) || safeUrl(p.url_active_page);
  if (!p.uid || !p.name || !url || !(loc.country === 'IL' || inIsrael(place).ok)) return null;
  const posted = Date.parse(p.time_updated || '');
  const parts = (p.details || []).map((d) => [d.name, textOf(d.value)]).filter(([, body]) => body).map(([name, body]) => `${name || ''}\n${body}`.trim());
  return { key: String(p.uid), title: p.name, location: `${loc.city || loc.name || ''}${loc.city || loc.name ? ', ' : ''}Israel`, url, posted: Number.isNaN(posted) ? null : posted, level: p.experience_level || null, description: parts.join('\n\n') || null };
}

export async function list(source, { fetch }) {
  const page = await getText(fetch, `https://www.comeet.com/jobs/${source.path}`, { timeout: 30000 });
  const at = page.search(/COMPANY_POSITIONS_DATA\s*=\s*\[/);
  if (at < 0) throw new Error('comeet: no positions data');
  let positions = jsonAt(page, page.indexOf('[', at));
  const token = (page.match(/"token"\s*:\s*"([A-Za-z0-9]+)"/) || [])[1];
  const uid = source.path.split('/')[1];
  if (token && uid) {
    try {
      const full = await getJson(fetch, `https://www.comeet.co/careers-api/2.0/company/${encodeURIComponent(uid)}/positions?token=${token}&details=true`, { timeout: 30000 });
      if (Array.isArray(full)) positions = full;
    } catch { /* the page's own list stands */ }
  }
  return positions.map(toJob).filter(Boolean);
}
