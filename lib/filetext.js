// The text inside a course file, for the Claude connector's get_file tool (docs/claude-connector.md).
// Plain text and Office files (docx, pptx, xlsx) are read here with Node's own zlib: they are zip archives of XML.
// PDFs are read by `unpdf` (pdf.js for servers); a PDF with no text (scanned) goes to Claude as the PDF itself.

import zlib from 'node:zlib';

const TEXT_EXT = /\.(txt|md|csv|tsv|json|xml|html?|tex|py|m|c|h|cpp|hpp|java|js|ts|sql|r|ipynb|log|srt|vtt)$/i;

/** The files of a zip archive, by name → Buffer. Reads the central directory, so data descriptors do not matter. */
export function unzip(buf, want = () => true) {
  const out = new Map();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65_557); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return out;
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; n++) {
    const method = buf.readUInt16LE(p + 10);
    const size = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const local = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen);
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name) || local + 30 > buf.length || buf.readUInt32LE(local) !== 0x04034b50) continue;
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    try {
      if (method === 0) out.set(name, raw);
      else if (method === 8) out.set(name, zlib.inflateRawSync(raw, { maxOutputLength: 64 * 1048576 }));
    } catch { /* a damaged entry is skipped */ }
  }
  return out;
}

const decode = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&amp;/g, '&');
/** Text of an Office XML part: paragraphs become lines, runs are joined. */
const xmlText = (xml, para, run) => xml.split(para).map((chunk) => [...chunk.matchAll(run)].map((m) => decode(m[1])).join(''))
  .map((l) => l.trim()).filter(Boolean).join('\n');
const byNumber = (re) => (a, b) => Number(re.exec(a)?.[1] || 0) - Number(re.exec(b)?.[1] || 0);

function officeText(buf, ext) {
  if (ext === 'docx') {
    const doc = unzip(buf, (n) => n === 'word/document.xml').get('word/document.xml');
    return doc ? xmlText(doc.toString('utf8'), /<\/w:p>/, /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>/g) : '';
  }
  if (ext === 'pptx') {
    const re = /^ppt\/slides\/slide(\d+)\.xml$/;
    const slides = unzip(buf, (n) => re.test(n));
    return [...slides.keys()].sort(byNumber(re)).map((k, i) => `--- Slide ${i + 1} ---\n${xmlText(slides.get(k).toString('utf8'), /<\/a:p>/, /<a:t>([^<]*)<\/a:t>/g)}`).join('\n\n');
  }
  if (ext === 'xlsx') {
    const parts = unzip(buf, (n) => n === 'xl/sharedStrings.xml' || /^xl\/worksheets\/sheet\d+\.xml$/.test(n));
    const shared = [...(parts.get('xl/sharedStrings.xml')?.toString('utf8') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)]
      .map((m) => [...m[1].matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((t) => decode(t[1])).join(''));
    const re = /^xl\/worksheets\/sheet(\d+)\.xml$/;
    return [...parts.keys()].filter((k) => re.test(k)).sort(byNumber(re)).map((k, i) => {
      const rows = [...parts.get(k).toString('utf8').matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)].map((r) => [...r[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)].map((c) => {
        const v = /<v>([^<]*)<\/v>/.exec(c[2] || '')?.[1] ?? /<t[^>]*>([^<]*)<\/t>/.exec(c[2] || '')?.[1] ?? '';
        return /t="s"/.test(c[1]) ? shared[Number(v)] ?? '' : decode(v);
      }).join('\t'));
      return `--- Sheet ${i + 1} ---\n${rows.join('\n')}`;
    }).join('\n\n');
  }
  return '';
}

let pdfLib; // undefined: not tried yet; null: not installed
async function pdfText(buf) {
  if (pdfLib === undefined) pdfLib = await import('unpdf').catch(() => null);
  if (!pdfLib) return null;
  try {
    const pdf = await pdfLib.getDocumentProxy(new Uint8Array(buf));
    const { text } = await pdfLib.extractText(pdf, { mergePages: false });
    return text.map((t, i) => `--- Page ${i + 1} ---\n${t.trim()}`).join('\n\n');
  } catch { return null; }
}

/** What a file is, as far as Claude is concerned. */
export function fileKind(name, type = '') {
  const ext = (/\.([a-z0-9]+)$/i.exec(name)?.[1] || '').toLowerCase();
  if (ext === 'pdf' || /pdf/.test(type)) return 'pdf';
  if (['docx', 'pptx', 'xlsx'].includes(ext)) return ext;
  if (/^image\/(png|jpe?g|gif|webp)/.test(type) || /^(png|jpe?g|gif|webp)$/.test(ext)) return 'image';
  if (TEXT_EXT.test(name) || /^text\//.test(type)) return 'text';
  return 'other';
}

/** The file's text, or null when it cannot be read here (scanned PDF, PDF without unpdf, old .doc/.ppt, archives…). */
export async function fileText(buf, name, type) {
  const kind = fileKind(name, type);
  if (kind === 'text') return buf.toString('utf8');
  if (kind === 'pdf') { const t = await pdfText(buf); return t && t.replace(/--- Page \d+ ---\s*/g, '').trim() ? t : null; }
  if (['docx', 'pptx', 'xlsx'].includes(kind)) { const t = officeText(buf, kind); return t.trim() ? t : null; }
  return null;
}
