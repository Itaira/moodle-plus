// What every job reader shares (docs/jobs.md): plain requests that say nothing about who is asking, and the two
// cleaners that make text from a job site safe to keep (HTML to plain text, links to http/https only).
import { htmlToText } from '../moodle.js';

/** A plain desktop browser. No cookies, no account, nothing about the person using the app. */
export const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

async function request(fetch, url, { timeout = 15000, headers = {}, method = 'GET', body } = {}) {
  const res = await fetch(url, { method, body, redirect: 'follow', signal: AbortSignal.timeout(timeout), headers: { 'user-agent': UA, 'accept-language': 'en-US,en;q=0.9,he;q=0.8', ...headers } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${new URL(url).host}`);
  return res;
}
export async function getJson(fetch, url, opts = {}) {
  return (await request(fetch, url, { ...opts, headers: { accept: 'application/json', ...opts.headers } })).json();
}
export async function postJson(fetch, url, body, opts = {}) {
  return (await request(fetch, url, { ...opts, method: 'POST', body: JSON.stringify(body), headers: { accept: 'application/json', 'content-type': 'application/json', ...opts.headers } })).json();
}
export async function getText(fetch, url, opts = {}) {
  return (await request(fetch, url, { ...opts, headers: { accept: 'text/html,application/xhtml+xml,*/*;q=0.8', ...opts.headers } })).text();
}

/** The link if it is an absolute http(s) one, else null. Nothing else is ever shown as a link. */
export function safeUrl(u) {
  try {
    const url = new URL(String(u || ''));
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch { return null; }
}

const MAX_TEXT = 12000;
const MAX_HTML = 100000; // no real job description is near this; more is cut before any work is done on it
/** A description from a job site as plain text: no tags, no scripts, bullets kept as "• ". */
export function textOf(html) {
  const safe = String(html || '').slice(0, MAX_HTML)
    // A "<" that does not start a tag, or never closes, is text ("x < 5"). Left alone it would be cut out with whatever
    // follows it, and thousands of them send the tag patterns hunting for a ">" that is not there.
    .replace(/<(?![a-zA-Z\/!])/g, '&lt;').replace(/<(?![^<>]*>)/g, '&lt;')
    .replace(/&#(\d+);/g, (m, n) => (Number(n) <= 0x10ffff ? m : '')) // a character number that does not exist
    .replace(/&#x([0-9a-f]+);/gi, (m, h) => (parseInt(h, 16) <= 0x10ffff ? m : ''));
  const t = htmlToText(safe.replace(/<\/(ul|ol|h\d)>/gi, '\n').replace(/<div\b[^>]*>/gi, '\n')) // a <div> starts a new line too
    .replace(/&(?:rsquo|lsquo|#8217|#8216);/g, "'").replace(/&(?:rdquo|ldquo|#8220|#8221);/g, '"').replace(/&(?:ndash|#8211);/g, '–').replace(/&(?:mdash|#8212);/g, '—')
    .replace(/&bull;/g, '•').replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n').replace(/\n{3,}/g, '\n\n').replace(/\n{2,}(?=• )/g, '\n').trim();
  return t.length > MAX_TEXT ? `${t.slice(0, MAX_TEXT - 1).trimEnd()}…` : t;
}

const DAY = 86400000;
/** Workday's "Posted 14 Days Ago" as a time. "30+ Days" only says "old", so it is unknown (null). */
export function relDate(text, now) {
  const s = String(text || '').toLowerCase();
  if (/today|just posted/.test(s)) return now;
  if (/yesterday/.test(s)) return now - DAY;
  const m = s.match(/(\d+)(\+?)\s+days?\s+ago/);
  return m && !m[2] ? now - Number(m[1]) * DAY : null;
}

/** The JSON value that starts at `text[start]`, read to its matching bracket (brackets inside strings do not count). */
export function jsonAt(text, start) {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) { if (c === '\\') i++; else if (c === '"') inString = false; continue; }
    if (c === '"') inString = true;
    else if (c === '[' || c === '{') depth++;
    else if ((c === ']' || c === '}') && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error('unfinished data');
}
