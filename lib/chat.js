// The group chat everyone in the app shares (docs/social.md): the rules that do not need the store or HTTP.
// Routes live in lib/app.js ("the group chat"); messages are entries in the shared log store.shared('chat').
import crypto from 'node:crypto';

export const TEXT_MAX = 2000;        // characters in one message
export const MEDIA_MAX = 3_500_000;  // bytes; Vercel refuses request bodies over ~4.5 MB
export const KEEP = 400;             // newest messages kept; older ones are removed with their media (it all lives in the app's database)
export const MEDIA_BUDGET = 100_000_000; // bytes of pictures and recordings kept in total; the oldest make room for new ones
export const NOTE_TTL = 3600_000;    // how long a "this message was removed" note is kept for screens that are still open
export const CAPTION_MAX = 500;      // characters of text sent together with a picture or recording
export const PAGE = 50;              // messages per load
export const RATE = 30;              // messages one person may send per minute
export const CONV_MEDIA_BUDGET = 30_000_000; // a private chat's pictures and recordings (each conversation has its own)
export const CONV_MAX_MEMBERS = 30;  // people in one private chat
export const CONV_PER_PERSON = 60;   // private chats one person may be in

/** Ids sort by time: 9 base-36 digits of milliseconds, then 8 random hex digits. */
export const newId = (now = Date.now()) => now.toString(36).padStart(9, '0') + crypto.randomBytes(4).toString('hex');
export const isMsgId = (v) => typeof v === 'string' && /^[0-9a-z]{17}$/.test(v);

const NOT_AUDIO_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'mif1', 'msf1', 'avif', 'avis', 'qt  ']);

/**
 * What a file really is, from its first bytes. The sender's own content type is never trusted: whatever is stored
 * here is later served from the app's own address, so only real pictures and recordings may pass (no SVG, no HTML).
 */
export function sniffMedia(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  const at = (i, str) => buf.subarray(i, i + str.length).toString('latin1') === str;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: 'image', type: 'image/jpeg' };
  if (at(0, '\x89PNG\r\n\x1a\n')) return { kind: 'image', type: 'image/png' };
  if (at(0, 'GIF87a') || at(0, 'GIF89a')) return { kind: 'gif', type: 'image/gif' };
  if (at(0, 'RIFF') && at(8, 'WEBP')) return { kind: 'image', type: 'image/webp' };
  // iPhone / Safari recordings (AAC in MP4). The same container also holds iPhone photos and videos: not those.
  if (at(4, 'ftyp')) return NOT_AUDIO_BRANDS.has(buf.subarray(8, 12).toString('latin1')) ? null : { kind: 'audio', type: 'audio/mp4' };
  if (at(0, '\x1a\x45\xdf\xa3')) return { kind: 'audio', type: 'audio/webm' }; // Chrome recordings (Opus in WebM)
  if (at(0, 'OggS')) return { kind: 'audio', type: 'audio/ogg' };             // Firefox recordings
  return null;
}

/** A message's text, trimmed; null when it is not text or too long. Empty is allowed only next to media. */
export function cleanText(v, { allowEmpty = false } = {}) {
  if (v == null && allowEmpty) return '';
  if (typeof v !== 'string') return null;
  const t = v.replace(/\r\n?/g, '\n').trim();
  if (t.length > TEXT_MAX || (!t && !allowEmpty)) return null;
  return t;
}

/** The short quote a reply shows of the message it answers. */
export function quoteOf(m) {
  const chars = Array.from(m.text); // whole characters, so an emoji is never cut in half
  return { id: m.id, name: m.name, text: chars.length > 140 ? `${chars.slice(0, 140).join('')}…` : m.text, kind: m.media?.kind || null };
}

/**
 * What must go so the room stays small, given everything in the log (oldest first) and a message about to be added:
 * messages beyond the newest `keep`, then the oldest pictures and recordings until the total fits `budget`, and
 * removal notes older than an hour. Notes never count as messages, so deleting cannot push real messages out.
 */
export function roomOverflow(entries, { keep = KEEP, budget = MEDIA_BUDGET, incoming = 0, now = Date.now() } = {}) {
  const drop = entries.filter((e) => e.t && now - e.at > NOTE_TTL);
  const msgs = entries.filter((e) => !e.t);
  let over = msgs.length - (keep - 1);
  let bytes = msgs.reduce((n, m) => n + (m.media?.size || 0), 0) + incoming;
  for (const m of msgs) {
    if (over > 0) { drop.push(m); over--; bytes -= m.media?.size || 0; } else if (bytes > budget && m.media) { drop.push(m); bytes -= m.media.size || 0; }
  }
  return drop;
}

const num = (v, lo, hi) => { const n = v == null || v === '' ? NaN : Number(v); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
/** What the sender tells us about a file (it only shapes the bubble before the file loads, so it is merely clamped). */
export function mediaMeta(q) {
  const w = num(q.get('w'), 1, 10000);
  const h = num(q.get('h'), 1, 10000);
  const dur = num(q.get('dur'), 0, 600);
  return { w: w && h ? Math.round(w) : null, h: w && h ? Math.round(h) : null, dur: dur == null ? null : Math.round(dur * 10) / 10 };
}

/** A stored message as the browser gets it (the file id becomes an address; nothing else is added or hidden). */
export const chatOut = (m, base = '/api/chat') => ({
  id: m.id, uid: m.uid, name: m.name, at: m.at, text: m.text, replyTo: m.replyTo || null, card: m.card || null,
  media: m.media ? { kind: m.media.kind, type: m.media.type, w: m.media.w ?? null, h: m.media.h ?? null, dur: m.media.dur ?? null, url: `${base}/media/${m.media.fid}` } : null,
});

/** `bytes=a-b` of a file of `size` bytes → [start, end] (inclusive), null for "send it all", false when it cannot be met. */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || '').trim());
  if (!m || (!m[1] && !m[2])) return null;
  let start;
  let end;
  if (!m[1]) { start = Math.max(0, size - Number(m[2])); end = size - 1; } else { start = Number(m[1]); end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1; }
  return start >= size || start > end ? false : [start, end];
}
