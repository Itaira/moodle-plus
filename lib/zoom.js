// Zoom links of a course (owner 2026-12-14: "add the link to each lecturer's zoom inside each course"; docs/zoom.md).
// Lecturers post them in three places in Moodle: a link activity (mod_url), inside the text of the course or of a
// section ("<a href=…>זום ההרצאה</a>"), or as a Zoom activity (mod_zoom). The sync turns Moodle's HTML into plain text,
// which drops every href, so the links are collected here first, from the raw HTML.
// Each link: { url, label, role: 'lecture' | 'tutorial' | 'office' | '', who, id, where }
//   label: what the course calls it (the link's text or the activity's name), who: a lecturer from the course's own
//   contacts when the text around the link names them, id: the meeting number (for de-duplication and display),
//   where: the section it was found in.

const ZOOM_HOST = /^(?:[\w-]+\.)*zoom(?:gov)?\.(?:us|com)$/i;
export function isZoomUrl(u) {
  try { const x = new URL(String(u)); return /^https?:$/.test(x.protocol) && ZOOM_HOST.test(x.hostname); } catch { return false; }
}
/** The meeting number in /j/123…, /w/123…, /s/123… or ?confno=123; null for a personal link name (/my/name). */
export function meetingId(u) {
  try {
    const x = new URL(String(u));
    const m = /\/(?:j|w|s|wc\/join|wc)\/(\d{9,12})\b/.exec(x.pathname) || /^(\d{9,12})$/.exec(x.searchParams.get('confno') || '');
    return m ? m[1] : null;
  } catch { return null; }
}
/**
 * A link that keeps working. Zoom inside Moodle (the LTI tool) hands out applications.zoom.us/lti/rich/j/<number>?…
 * with a session token that expires within the hour; the meeting itself is zoom.us/j/<number>.
 */
export function stableZoom(u) {
  try {
    const x = new URL(String(u));
    const m = /^applications\.zoom\.us$/i.test(x.hostname) && /\/j\/(\d{9,12})\b/.exec(x.pathname);
    return m ? `https://zoom.us/j/${m[1]}` : String(u);
  } catch { return String(u); }
}
/** "123 4567 8901" as Zoom shows it. */
export function formatId(id) {
  const s = String(id || '');
  if (s.length === 11) return `${s.slice(0, 3)} ${s.slice(3, 7)} ${s.slice(7)}`;
  if (s.length === 10) return `${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}`;
  if (s.length === 9) return `${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}`;
  return s;
}
const key = (u) => meetingId(u) || (() => { try { const x = new URL(u); return (x.hostname.replace(/^[\w-]+\.(?=zoom)/, '') + x.pathname).toLowerCase().replace(/\/$/, ''); } catch { return u; } })();

const ROLE = [
  ['office', /שעות\s*קבלה|שעת\s*קבלה|office\s*hours?/i],
  ['tutorial', /תרגול|תרגולים|מתרגל|מתרגלת|תרגיל|recitation|tutorial|\bTA\b|exercise\s*session/i],
  ['lecture', /הרצא|מרצה|lecture|lecturer|class\s*meeting/i],
];
/** What a link is for, from the words around it. Office hours win (they mention the lecturer too), then tutorial. */
export function zoomRole(text) {
  for (const [role, re] of ROLE) if (re.test(text || '')) return role;
  return '';
}
const TITLES = /^(?:ד["״׳']?ר|דר'?|פרופ['׳]?|פרופסור|prof\.?|dr\.?|mr\.?|ms\.?|מר|גב['׳]?)\s+/i;
const bare = (n) => String(n || '').replace(TITLES, '').trim();
/** A lecturer of the course named in the text (full name, or the family name alone when it is not too short). */
export function zoomWho(text, contacts = []) {
  const t = String(text || '');
  let best = null;
  const word = (w) => new RegExp(`(^|[^\\p{L}])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}($|[^\\p{L}])`, 'u').test(t);
  const firsts = contacts.map((c) => bare(c).split(/\s+/)[0]);
  for (const c of contacts) {
    const name = bare(c);
    if (!name) continue;
    const parts = name.split(/\s+/);
    const last = parts.at(-1);
    const first = parts.length > 1 ? parts[0] : '';
    // Full name; else the family name (3+ letters); else the first name, when no other lecturer shares it ("של מייק").
    const hit = t.includes(name) ? 3 : last && last.length >= 3 && word(last) ? 2
      : first && first.length >= 2 && firsts.filter((f) => f === first).length === 1 && word(first) ? 1 : 0;
    if (hit && (!best || hit > best.hit)) best = { name: c, hit };
  }
  return best?.name || null;
}

const urlsInText = (t) => [...String(t || '').matchAll(/https?:\/\/[^\s<>"')\]]+/g)].map((m) => m[0].replace(/[.,;:!?]+$/, ''));
const decode = (s) => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const plain = (html) => decode(String(html || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
/**
 * Zoom links in a piece of Moodle HTML: anchors and bare addresses. `near` is the text of the block the link sits in
 * (its paragraph, list item or line), which usually says whose it is ("הרצאה – ד״ר לוי: <link>").
 */
export function zoomInHtml(html) {
  let src = String(html || '');
  const out = [];
  // A staff table (name | role | e-mail | Zoom | office hours…): a cell's link says only "לינק לזום"; what it is for
  // and whose it is are in its row (מרצה / מתרגל, the name) and its column's header (שעות קבלה). owner 2026-12-14.
  for (const t of src.match(/<table\b[\s\S]*?<\/table>/gi) || []) {
    const rows = t.match(/<tr\b[\s\S]*?<\/tr>/gi) || [];
    const cellsOf = (r) => (r.match(/<t[hd]\b[\s\S]*?<\/t[hd]>/gi) || []);
    const headRow = rows.find((r) => /<th\b/i.test(r)) || null;
    const heads = headRow ? cellsOf(headRow).map(plain) : [];
    for (const r of rows) {
      if (r === headRow) continue;
      const cells = cellsOf(r);
      const texts = cells.map(plain);
      const rowText = texts.join(' · ');
      cells.forEach((c, i) => {
        const head = heads[i] || '';
        const links = [...c.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ url: decode(m[2]).trim(), text: plain(m[3]) }))
          .concat(urlsInText(decode(c.replace(/<a\b[\s\S]*?<\/a>/gi, ' ').replace(/<[^>]+>/g, ' '))).map((url) => ({ url, text: '' })));
        for (const l of links) {
          if (!isZoomUrl(l.url)) continue;
          const role = /שעות\s*קבלה|שעת\s*קבלה|office/i.test(head) ? 'office' : zoomRole(texts.filter((_, j) => j !== i).join(' ')) || zoomRole(head);
          out.push({ url: l.url, text: l.text, near: `${head} · ${rowText}`, role, who: i > 0 && texts[0] && texts[0].length <= 40 && !/https?:/.test(texts[0]) ? texts[0] : null });
        }
      });
    }
    src = src.replace(t, ' ');
  }
  const blocks = src.split(/<\/(?:p|div|li|h\d|tr|td)>|<br\s*\/?>|\n/i);
  for (const b of blocks) {
    const near = plain(b);
    for (const m of b.matchAll(/<a\b[^>]*\bhref\s*=\s*(["'])(.*?)\1[^>]*>([\s\S]*?)<\/a>/gi)) {
      const url = decode(m[2]).trim();
      if (isZoomUrl(url)) out.push({ url, text: plain(m[3]), near });
    }
    const textOnly = b.replace(/<a\b[\s\S]*?<\/a>/gi, ' ').replace(/<[^>]+>/g, ' ');
    for (const m of decode(textOnly).matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
      const url = m[0].replace(/[.,;:!?]+$/, '');
      if (isZoomUrl(url)) out.push({ url, text: '', near });
    }
  }
  return out;
}

/**
 * The person a link's own label names, when it is not one of the course's listed lecturers: "תרגולים של יואב",
 * "תרגול קבוצה 03 (אלעד)", "תרגולי יום שני- נגה", "QM&SSP - Ofer Kfir". One or two words, no digits, not a weekday
 * or a word like הרצאה / שעות / קבוצה.
 */
export function whoInLabel(label) {
  const t = String(label || '').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const ok = (w) => !!w && w.length <= 30 && w.split(' ').length <= 2 && !/\d/.test(w)
    && !/^(יום|ה?הרצא|הרצאות|ה?תרגול|תרגולים|שעות|שעת|קבוצה|ה?מרצ|ה?מתרגל|zoom|זום|קישור|לינק|link|lecture|tutorial)/i.test(w);
  const L = "[\\p{L}'\"״׳.]+";
  for (const re of [new RegExp(`(?:^|\\s)של\\s+(${L}(?:\\s+${L})?)`, 'u'), /\(([^)]{2,30})\)/u, new RegExp(`[-–]\\s*(${L}(?:\\s+${L})?)\\s*$`, 'u'),
    // "שעות קבלה רונית", "קישור עדכני לאבי": the name right after the words for what it is
    new RegExp(`^(?:שעות קבלה|שעת קבלה|תרגולים|תרגול|הרצאות|הרצאה)\\s+(${L})$`, 'u'), new RegExp(`^קישור(?:\\s+\\p{L}+)?\\s+ל(${L})$`, 'u')]) {
    const m = re.exec(t);
    if (m && ok(m[1].trim())) return m[1].trim();
  }
  return null;
}

/**
 * Zoom links pasted by the person (owner 2026-12-14): the lines a course or Zoom's own page shows ("הרצאות במרוכבות -
 * דני: <link>"), a calendar-like list where the label is on the line above ("תרגולי יום שני- נגה" then "900 0178 0393:
 * <link>"), or a course's HTML (a staff table). Each with its label, role and person as for links found in Moodle.
 */
export function zoomFromPaste(text, contacts = []) {
  const src = String(text || '');
  if (/<(a|td|table|p|br|div)\b/i.test(src)) return courseZoom({ summary: src, contacts, max: 30 });
  const pasted = [];
  let prev = '';
  const noise = (l) => /^(today|tomorrow|yesterday|mon|tue|wed|thu|fri|sat|sun)\b|recurring|^\d{1,2}:\d{2}\s*(am|pm)?$|^(היום|מחר|אתמול)\b/i.test(l);
  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trim();
    const urls = urlsInText(line).filter(isZoomUrl);
    if (!urls.length) { if (line && !noise(line)) prev = line.replace(/[:：]\s*$/, '').trim(); continue; }
    const before = line.slice(0, line.search(/https?:\/\//)).replace(/\d[\d ]{7,}\d/g, ' ').replace(/[\s:：\-–]+$/, '').trim();
    // A label that starts with the course's number ("05122830 - Quantum…") names the course's own meeting: the lecture.
    const label = before || prev;
    const byCode = /^\d{6,}\b/.test(label);
    for (const url of urls) pasted.push({ url, label: label.replace(/^\d{6,}\s*[-–]?\s*/, '').trim() || label, role: byCode && !zoomRole(label) ? 'lecture' : undefined });
    prev = '';
  }
  return courseZoom({ contacts, pasted, max: 30 });
}

const ROLE_ORDER = { lecture: 0, tutorial: 1, office: 2, '': 3 };
/**
 * A course's Zoom links from its raw Moodle data: the course summary, each section's summary, link activities and
 * Zoom activities, and the descriptions of activities. One entry per meeting (the first place it was found gives the
 * section; labels and roles are taken from wherever they say the most). Lecture first, then tutorial, office hours.
 */
export function courseZoom({ summary = '', sections = [], contacts = [], files = [], pasted = [], max = 12 } = {}) {
  const found = [];
  const add = (url, label, context, where, kind = 'link', hint = {}) => {
    if (!url) return;
    const text = `${label || ''} ${context || ''}`;
    found.push({ url: stableZoom(url), label: String(label || '').trim(), role: hint.role ?? zoomRole(text), who: zoomWho(text, contacts) || hint.who || whoInLabel(label) || null, id: meetingId(url), where: where || null, kind });
  };
  const addFile = (l) => {
    add(l.url, l.text || '', `${l.near || ''} ${l.item || ''} ${l.filename || ''}`, l.where, 'file', l);
    found.at(-1).file = l.filename;
  };
  for (const l of zoomInHtml(summary)) add(l.url, l.text, l.near, null, 'link', l);
  for (const s of sections || []) {
    const where = plain(s.name) || null;
    for (const l of zoomInHtml(s.summary)) add(l.url, l.text, l.near, where, 'link', l);
    for (const m of s.modules || []) {
      if (m.uservisible === false) continue;
      const name = plain(m.name);
      // A Zoom activity, or Zoom added as an external tool (LTI) or as a link whose own name says Zoom: no zoom.us
      // address to read, so its Moodle page (which goes on to the meeting) stands in.
      const named = /zoom|זום/i.test(name);
      if (m.modname === 'zoom' || (m.modname === 'lti' && named)) add(m.url, name, plain(m.description), where, 'activity');
      else if (m.modname === 'url' && named && !(m.contents || []).some((f) => f.type === 'url' && isZoomUrl(f.fileurl))) add(m.url, name, plain(m.description), where, 'activity');
      for (const f of m.contents || []) if (f.type === 'url' && isZoomUrl(f.fileurl)) add(decode(f.fileurl), name, plain(m.description), where);
      for (const l of zoomInHtml(m.description)) add(l.url, l.text || name, `${name} ${l.near}`, where, 'link', l);
    }
  }
  // Links read from the course's files: the file's name stands in as the label when the link has no words of its own.
  for (const l of files) addFile(l);
  for (const l of pasted) add(l.url, l.label, '', null, 'link', l.role ? { role: l.role } : {});
  const byKey = new Map();
  for (const z of found) {
    const k = z.kind === 'activity' ? z.url : key(z.url);
    const was = byKey.get(k);
    if (!was) { byKey.set(k, { ...z }); continue; }
    if (!was.role && z.role) was.role = z.role;
    if (!was.who && z.who) was.who = z.who;
    if ((!was.label || /^https?:/.test(was.label)) && z.label) was.label = z.label;
  }
  // A course with one lecturer: a lecture link that names nobody is theirs.
  const only = contacts.length === 1 ? contacts[0] : null;
  return [...byKey.values()]
    .map(({ kind, file, ...z }) => ({ ...z, who: z.who || (z.role === 'lecture' ? only : null), label: /^https?:/.test(z.label) ? '' : z.label.slice(0, 120), activity: kind === 'activity', ...(file ? { file } : {}) }))
    .sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role])
    .slice(0, max);
}

// ---- Zoom links inside course files (owner 2026-12-14: "usually the zoom links are in files in the מבוא section") ----
// A syllabus or "links" file: a PDF (its text, and its clickable links, which pdf.js keeps apart from the text), a Word
// or PowerPoint file (hyperlinks and the paragraph around them), or plain text. Each link comes with the line it sits
// on, which usually says what it is for ("הרצאה – לחצו כאן", "שעות קבלה: …").
const urlsIn = (text) => [...String(text || '').matchAll(/https?:\/\/[^\s<>"')\]]+/g)].map((m) => m[0].replace(/[.,;:!?]+$/, ''));
function linksInText(text) {
  const out = [];
  for (const line of String(text || '').split(/\r?\n/)) for (const url of urlsIn(line)) if (isZoomUrl(url)) out.push({ url, text: '', near: line.trim().slice(0, 300) });
  return out;
}
let pdfLib;
async function linksInPdf(buf) {
  if (pdfLib === undefined) pdfLib = await import('unpdf').catch(() => null);
  if (!pdfLib) return [];
  const out = [];
  try {
    const pdf = await pdfLib.getDocumentProxy(new Uint8Array(buf));
    for (let n = 1; n <= Math.min(pdf.numPages, 12); n++) {
      const page = await pdf.getPage(n);
      const items = (await page.getTextContent()).items.filter((i) => typeof i.str === 'string');
      // Lines: text items whose baselines are within 3 points of each other.
      const lines = [];
      for (const it of items) {
        const y = it.transform[5];
        const line = lines.find((l) => Math.abs(l.y - y) < 3);
        if (line) line.items.push(it); else lines.push({ y, items: [it] });
      }
      const lineText = (l) => l.items.sort((a, b) => b.transform[4] - a.transform[4]).map((i) => i.str).join(' ').replace(/\s+/g, ' ').trim();
      for (const l of lines) for (const url of urlsIn(l.items.map((i) => i.str).join(''))) if (isZoomUrl(url)) out.push({ url, text: '', near: lineText(l) });
      for (const a of await page.getAnnotations()) {
        if (a.subtype !== 'Link' || !isZoomUrl(a.url)) continue;
        const [, y1, , y2] = a.rect;
        const on = lines.filter((l) => l.y >= Math.min(y1, y2) - 3 && l.y <= Math.max(y1, y2) + 3);
        out.push({ url: a.url, text: '', near: on.map(lineText).join(' ') });
      }
    }
  } catch { /* an unreadable PDF has no links for us */ }
  return out;
}
function linksInOffice(buf, ext) {
  const { unzip } = filetextLib;
  const out = [];
  const parts = unzip(buf, (n) => /^(word\/document\.xml|word\/_rels\/document\.xml\.rels|ppt\/slides\/slide\d+\.xml|ppt\/slides\/_rels\/slide\d+\.xml\.rels)$/.test(n));
  const rels = (xml) => new Map([...String(xml || '').matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map((m) => [m[1], decode(m[2])]));
  const docs = ext === 'docx'
    ? [[parts.get('word/document.xml'), parts.get('word/_rels/document.xml.rels'), /<\/w:p>/, /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g]]
    : [...parts.keys()].filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).map((k) => [parts.get(k), parts.get(k.replace('slides/', 'slides/_rels/') + '.rels'), /<\/a:p>/, /<a:t>([^<]*)<\/a:t>/g]);
  for (const [xmlBuf, relBuf, para, run] of docs) {
    if (!xmlBuf) continue;
    const map = rels(relBuf?.toString('utf8'));
    for (const p of xmlBuf.toString('utf8').split(para)) {
      const near = decode([...p.matchAll(run)].map((m) => m[1]).join('')).replace(/\s+/g, ' ').trim();
      for (const m of p.matchAll(/r:id="([^"]+)"/g)) { const url = map.get(m[1]); if (url && isZoomUrl(url)) out.push({ url, text: '', near }); }
      for (const url of urlsIn(near)) if (isZoomUrl(url)) out.push({ url, text: '', near });
    }
  }
  return out;
}
let filetextLib = null;
/** Zoom links in one course file. Never throws. */
export async function zoomInFile(buf, name, type = '') {
  try {
    filetextLib ||= await import('./filetext.js');
    const kind = filetextLib.fileKind(name, type);
    if (kind === 'pdf') return await linksInPdf(buf);
    if (kind === 'docx' || kind === 'pptx') return linksInOffice(buf, kind);
    if (kind === 'text') return /\.html?$/i.test(name) ? zoomInHtml(buf.toString('utf8')) : linksInText(buf.toString('utf8'));
  } catch { /* nothing */ }
  return [];
}
/** The files of a course worth opening for Zoom links: those in its opening section(s), and any whose name says so. */
export function zoomFileCandidates(sections = []) {
  const INTRO = /מבוא|כללי|general|intro|סילבוס|syllabus|מידע|פתיחה|הודעות/i;
  const NAMED = /zoom|זום|קישור|קישורים|links?|סילבוס|syllabus/i;
  const out = [];
  sections.forEach((s, i) => {
    const intro = i === 0 || s.section === 0 || INTRO.test(plain(s.name));
    for (const m of s.modules || []) {
      if (m.uservisible === false) continue;
      for (const f of m.contents || []) {
        if (f.type !== 'file' || !f.fileurl || (f.filesize || 0) > 8 * 1048576) continue;
        if (!/\.(pdf|docx|pptx|txt|html?)$/i.test(f.filename || '')) continue;
        if (intro || NAMED.test(`${f.filename} ${plain(m.name)}`)) out.push({ fileurl: f.fileurl, filename: f.filename, timemodified: f.timemodified || 0, where: plain(s.name) || null, item: plain(m.name) });
      }
    }
  });
  return out.slice(0, 8);
}
