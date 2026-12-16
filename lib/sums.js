// סיכומים של סטודנטים: summaries people share per course (docs/summaries.md, owner's request 2026-12-01).
// The rules that need neither the store nor HTTP. Routes live in lib/app.js ("shared summaries").
//
// Files live in the app's own database (no new service, no cost), so the space is kept small: SUMS_BUDGET in total,
// SUM_MAX per file. Vercel refuses request bodies over ~4.5 MB, so a file comes in PART-sized pieces.

export const SUMS_BUDGET = 200_000_000; // bytes of summaries kept in total, across every course
export const SUM_MAX = 20_000_000;      // one file
export const PART = 3_000_000;          // one upload request
export const PENDING_TTL = 3600_000;    // an upload not finished within an hour is removed
export const TITLE_MAX = 120;

/** What a file really is, from its first bytes and (for Office files, which are zips) its name. Never what the sender
 *  says. Whatever passes is later served from the app's own address, so no HTML, SVG or scripts. */
export function sniffSummary(buf, name = '') {
  if (!Buffer.isBuffer(buf) || buf.length < 4) return null;
  const at = (i, str) => buf.subarray(i, i + str.length).toString('latin1') === str;
  const ext = String(name).toLowerCase().split('.').pop();
  if (at(0, '%PDF-')) return { kind: 'pdf', type: 'application/pdf', ext: 'pdf' };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { kind: 'image', type: 'image/jpeg', ext: 'jpg' };
  if (at(0, '\x89PNG\r\n\x1a\n')) return { kind: 'image', type: 'image/png', ext: 'png' };
  if (at(0, 'RIFF') && at(8, 'WEBP')) return { kind: 'image', type: 'image/webp', ext: 'webp' };
  if (at(0, 'PK\x03\x04')) { // Word, PowerPoint and Excel files are zips; only those, by their name
    const office = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
    return office[ext] ? { kind: 'office', type: office[ext], ext } : null;
  }
  return null;
}

/** A file name that is safe in a header and on a disk. */
export const cleanName = (v) => String(v || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'summary';
/** A summary's title: one line of text, or the file name without its extension. */
export function cleanTitle(title, name) {
  const t = String(title || '').replace(/\s+/g, ' ').trim().slice(0, TITLE_MAX);
  return t || cleanName(name).replace(/\.[a-z0-9]{1,5}$/i, '').slice(0, TITLE_MAX);
}
/** Bytes in use: finished summaries, and uploads still on their way (they hold their space). */
export const usedBytes = (entries) => entries.reduce((n, e) => n + (Number(e.size) || 0), 0);
export const partsOf = (size) => Math.max(1, Math.ceil(size / PART));
/** As the browser gets it: who shared it by name, never their id unless it is the person asking. */
export const sumOut = (e, me, owner) => ({
  id: e.id, title: e.title, name: e.name, size: e.size, type: e.type, kind: e.kind, at: e.at, by: e.by,
  mine: e.uid === me, canDelete: e.uid === me || (!!owner && me === owner),
});
