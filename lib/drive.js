// הדרייב המלא: the degree's shared Google Drive ("הנדסת חשמל", made by a student and shared by link), browsed live
// inside the app (docs/drive.md). Nothing is copied: each folder is read when it is opened, from Google's public view
// of link-shared folders (no key, no sign-in), and kept for an hour. Only folders inside this Drive can be read: a
// request carries the path of ids from the top, and every step must be a folder listed in the one before it.
export const DRIVE_ROOT = process.env.DRIVE_ROOT_ID || 'YOUR_DRIVE_FOLDER_ID';
const UA = 'Mozilla/5.0 (compatible; MoodlePlus/1.0)';
const TTL = 60 * 60_000;
export const isDriveId = (id) => typeof id === 'string' && /^[\w-]{10,80}$/.test(id);

const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decode = (s) => String(s || '').replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENT[e.toLowerCase()] ?? m));

// The view does not say what a file is; its name does.
const KINDS = [['pdf', /\.pdf$/i], ['doc', /\.(docx?|odt|rtf)$/i], ['slides', /\.(pptx?|key|odp)$/i], ['sheet', /\.(xlsx?|csv|ods)$/i],
  ['image', /\.(png|jpe?g|gif|heic|webp|svg)$/i], ['video', /\.(mp4|mov|mkv|avi|webm)$/i], ['code', /\.(py|ipynb|m|c|cpp|h|java|js|v|vhd|asm|mat)$/i],
  ['zip', /\.(zip|rar|7z|tar|gz)$/i], ['text', /\.(txt|md)$/i]];
export const fileKind = (name, label = '') => (KINDS.find(([, re]) => re.test(name))?.[0]) || (/google docs/i.test(label) ? 'doc' : /google sheets/i.test(label) ? 'sheet' : /google slides/i.test(label) ? 'slides' : 'file');

/** The entries of Google's embedded folder view: folders first, then files, each sorted by name (numbers in order). */
export function parseFolder(html) {
  const out = [];
  for (const m of html.matchAll(/<div class="flip-entry" id="entry-([\w-]+)"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>[\s\S]*?<div class="flip-entry-last-modified"><div>([\s\S]*?)<\/div>/g)) {
    const [block, id, title, modified] = m;
    const href = /href="([^"]+)"/.exec(block)?.[1] || '';
    const label = /aria-label="([^"]+)"/.exec(block)?.[1] || '';
    const folder = href.includes('/drive/folders/');
    const name = decode(title).replace(/[\u0000-\u001f\u007f\ue000-\uf8ff\ufffd]/g, '').trim(); // stray control and private-use characters
    out.push({
      id, name, folder, type: folder ? 'folder' : fileKind(name, label), modified: decode(modified).trim(),
      url: folder ? `https://drive.google.com/drive/folders/${id}` : `https://drive.google.com/file/d/${id}/view`,
    });
  }
  const coll = new Intl.Collator('he', { numeric: true, sensitivity: 'base' });
  return out.filter((e) => e.name).sort((a, b) => (b.folder - a.folder) || coll.compare(a.name, b.name));
}

const cache = new Map(); // id → { at, entries }
export async function listFolder(id, { fetchImpl = fetch, now = Date.now() } = {}) {
  const hit = cache.get(id);
  if (hit && now - hit.at < TTL) return hit.entries;
  const r = await fetchImpl(`https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(id)}`, { headers: { 'user-agent': UA }, redirect: 'follow', signal: AbortSignal.timeout(12000) });
  if (!r.ok) throw Object.assign(new Error(`Google Drive answered ${r.status}`), { status: 502 });
  const html = await r.text();
  const entries = parseFolder(html);
  if (!entries.length) console.warn(`[drive] ${id}: no entries in ${html.length} bytes (${JSON.stringify(html.slice(0, 160))})`);
  if (cache.size > 500) cache.clear();
  cache.set(id, { at: now, entries });
  return entries;
}

/**
 * A folder by its path of ids from the top of the Drive. Every step must be a folder the step before lists, so the
 * app can only ever read inside this Drive. → { path: [{ id, name }], entries }
 */
export async function driveFolder(ids, opts = {}) {
  const path = ids.length ? ids : [DRIVE_ROOT];
  if (path[0] !== DRIVE_ROOT || path.length > 12 || !path.every(isDriveId)) {
    console.warn(`[drive] refused ${JSON.stringify(path).slice(0, 300)} (top ${DRIVE_ROOT})`);
    throw Object.assign(new Error('תיקייה לא מוכרת.'), { status: 404 });
  }
  const crumbs = [{ id: DRIVE_ROOT, name: 'הדרייב המלא' }];
  let entries = await listFolder(DRIVE_ROOT, opts);
  for (const id of path.slice(1)) {
    const step = entries.find((e) => e.folder && e.id === id);
    if (!step) throw Object.assign(new Error('התיקייה לא נמצאה בדרייב (אולי הועברה).'), { status: 404 });
    crumbs.push({ id, name: step.name });
    entries = await listFolder(id, opts);
  }
  return { path: crumbs, entries };
}
