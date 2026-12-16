// In-app file viewer (חומרי לימוד): opens a file full-screen inside the app with
// סגירה (close) / הורדה (download) / שיתוף (share sheet: Notability, AirDrop, Files…).
// PDFs render with pdf.js (lazy-loaded, self-hosted in /vendor/pdfjs); images and text inline;
// anything else shows a card so it can be downloaded or shared to another app.

const IC = {
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  download: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 19.25h14"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5L12 3.5l4 4M7 11H5.75v8.25h12.5V11H17"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12M12 6v12"/></svg>',
  file: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.25 3.75h8l4.5 4.5v11.5a.5.5 0 0 1-.5.5H6.25a.5.5 0 0 1-.5-.5V4.25a.5.5 0 0 1 .5-.5z"/><path d="M14.25 3.75v4.5h4.5"/></svg>',
};
const ZOOMS = [1, 1.25, 1.5, 2, 3];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const REDUCED = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

let current = null; // { el, file, url, doc, observer, zoom, kind, returnFocus, onKey, onPop }
let pdfjsPromise = null;

function loadPdfJs() {
  pdfjsPromise ||= import('/vendor/pdfjs/pdf.min.mjs').then((m) => {
    m.GlobalWorkerOptions.workerSrc = '/vendor/pdfjs/pdf.worker.min.mjs';
    return m;
  }).catch((e) => { pdfjsPromise = null; throw e; });
  return pdfjsPromise;
}

function kindOf(name, type) {
  const ext = (name.split('.').pop() || '').toLowerCase();
  if (type === 'application/pdf' || ext === 'pdf') return 'pdf';
  if (/^image\//.test(type) || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'svg'].includes(ext)) return 'image';
  if (/^video\//.test(type) || ['mp4', 'mov', 'webm', 'm4v'].includes(ext)) return 'video';
  if (/^audio\//.test(type) || ['mp3', 'm4a', 'wav', 'ogg'].includes(ext)) return 'audio';
  if (/^text\//.test(type) || ['txt', 'md', 'csv', 'tex', 'py', 'm', 'c', 'cpp', 'java', 'json'].includes(ext)) return 'text';
  return 'other';
}

const fmtSize = (b) => (b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b > 1e3 ? `${Math.round(b / 1e3)} KB` : `${b} B`);

/** Open a file. opts: { src, name, mime?, size? } */
export function openViewer(opts) {
  closeViewer(true);
  const el = document.createElement('div');
  el.className = 'viewer';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'viewerTitle');
  el.innerHTML = `
    <header class="viewer-bar">
      <button type="button" class="vbtn" data-v="close" aria-label="סגירה וחזרה לאפליקציה">${IC.close}<span>סגירה</span></button>
      <h2 id="viewerTitle" dir="auto">${esc(opts.name)}</h2>
      <div class="viewer-actions">
        <span class="vzoom" hidden><button type="button" class="vbtn icon" data-v="zout" aria-label="הקטנה">${IC.minus}</button><span class="vzoom-val" aria-live="polite">100%</span><button type="button" class="vbtn icon" data-v="zin" aria-label="הגדלה">${IC.plus}</button></span>
        <button type="button" class="vbtn" data-v="download" disabled>${IC.download}<span>הורדה</span></button>
        <button type="button" class="vbtn" data-v="share" disabled hidden>${IC.share}<span>שיתוף</span></button>
      </div>
    </header>
    <div class="viewer-body" tabindex="0" aria-label="תוכן הקובץ"><div class="viewer-msg" role="status"><span class="spin" aria-hidden="true"></span><span>טוען את הקובץ…</span></div></div>`;
  document.body.appendChild(el);
  document.body.classList.add('viewer-open');
  const state = { el, opts, zoom: 0, returnFocus: document.activeElement };
  current = state;

  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-v]');
    if (!b || b.disabled) return;
    const a = b.dataset.v;
    if (a === 'close') closeViewer();
    if (a === 'download') download();
    if (a === 'share') share();
    if (a === 'zin') setZoom(state.zoom + 1);
    if (a === 'zout') setZoom(state.zoom - 1);
  });
  state.onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); closeViewer(); }
    if (e.key === 'Tab') { // keep focus inside the viewer
      const f = [...el.querySelectorAll('button:not([disabled]):not([hidden]), [tabindex="0"], video, audio')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f.at(-1).focus(); }
      else if (!e.shiftKey && document.activeElement === f.at(-1)) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener('keydown', state.onKey, true);
  // Phone/browser "back" closes the viewer instead of leaving the app.
  history.pushState({ moViewer: true }, '', location.href);
  state.onPop = () => closeViewer(true);
  window.addEventListener('popstate', state.onPop);
  requestAnimationFrame(() => { el.classList.add('in'); el.querySelector('[data-v="close"]').focus(); });
  load(state);
}

export function closeViewer(fromPop = false) {
  const st = current;
  if (!st) return;
  current = null;
  document.removeEventListener('keydown', st.onKey, true);
  window.removeEventListener('popstate', st.onPop);
  if (!fromPop && history.state?.moViewer) history.back();
  st.observer?.disconnect();
  st.doc?.destroy?.();
  if (st.url) setTimeout(() => URL.revokeObjectURL(st.url), 60_000); // let a just-started download finish
  document.body.classList.remove('viewer-open');
  const done = () => st.el.remove();
  if (REDUCED()) done(); else { st.el.classList.remove('in'); setTimeout(done, 200); }
  st.returnFocus?.focus?.({ preventScroll: true });
}

async function load(st) {
  const body = st.el.querySelector('.viewer-body');
  try {
    const res = await fetch(st.opts.src, { credentials: 'same-origin' });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      throw new Error(j.error || `שגיאה ${res.status}`);
    }
    const blob = await res.blob();
    if (current !== st) return;
    const type = blob.type || st.opts.mime || 'application/octet-stream';
    st.file = new File([blob], st.opts.name, { type });
    st.url = URL.createObjectURL(st.file);
    st.kind = kindOf(st.opts.name, type);
    st.el.querySelector('[data-v="download"]').disabled = false;
    const shareBtn = st.el.querySelector('[data-v="share"]');
    if (navigator.canShare?.({ files: [st.file] })) { shareBtn.hidden = false; shareBtn.disabled = false; }

    if (st.kind === 'pdf') await renderPdf(st, body);
    else if (st.kind === 'image') { body.innerHTML = `<div class="viewer-img"><img src="${st.url}" alt="${esc(st.opts.name)}"></div>`; showZoom(st); }
    else if (st.kind === 'video') body.innerHTML = `<div class="viewer-media"><video src="${st.url}" controls playsinline></video></div>`;
    else if (st.kind === 'audio') body.innerHTML = `<div class="viewer-media"><audio src="${st.url}" controls></audio></div>`;
    else if (st.kind === 'text') body.innerHTML = `<pre class="viewer-text" dir="auto">${esc((await blob.text()).slice(0, 2_000_000))}</pre>`;
    else other(st, body);
  } catch (e) {
    if (current !== st) return;
    body.innerHTML = `<div class="viewer-msg err" role="alert"><p>לא הצלחנו לפתוח את הקובץ.</p><p class="small">${esc(e.message)}</p>
      <button type="button" class="btn" data-v-retry>לנסות שוב</button></div>`;
    body.querySelector('[data-v-retry]').addEventListener('click', () => { body.innerHTML = '<div class="viewer-msg" role="status"><span>טוען את הקובץ…</span></div>'; load(st); });
  }
}

function other(st, body) {
  body.innerHTML = `<div class="viewer-card">
    <span class="viewer-file-ic">${IC.file}</span>
    <p class="vname" dir="auto">${esc(st.opts.name)}</p>
    <p class="small">${fmtSize(st.file.size)}</p>
    <p>אין תצוגה מקדימה לסוג הקובץ הזה. אפשר ${st.el.querySelector('[data-v="share"]').hidden ? 'להוריד אותו' : 'לשתף אותו לאפליקציה אחרת (למשל Notability או Word), לשלוח ב־AirDrop או להוריד'}.</p>
  </div>`;
}

function showZoom(st) { st.el.querySelector('.vzoom').hidden = false; }

function setZoom(i) {
  const st = current;
  if (!st) return;
  st.zoom = Math.max(0, Math.min(ZOOMS.length - 1, i));
  const z = ZOOMS[st.zoom];
  st.el.querySelector('.vzoom-val').textContent = `${Math.round(z * 100)}%`;
  st.el.querySelector('[data-v="zout"]').disabled = st.zoom === 0;
  st.el.querySelector('[data-v="zin"]').disabled = st.zoom === ZOOMS.length - 1;
  st.el.querySelector('.viewer-body').style.setProperty('--vz', z);
  if (st.kind === 'pdf') { st.pages?.forEach((p) => { p.rendered = 0; }); st.pages?.filter((p) => p.visible).forEach((p) => renderPage(st, p)); }
}

async function renderPdf(st, body) {
  const pdfjs = await loadPdfJs();
  const data = new Uint8Array(await st.file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data, isEvalSupported: false, standardFontDataUrl: '/vendor/pdfjs/standard_fonts/' }).promise;
  if (current !== st) { doc.destroy(); return; }
  st.doc = doc;
  body.innerHTML = `<div class="viewer-pages" role="group" aria-label="${doc.numPages} עמודים"></div>`;
  const wrap = body.querySelector('.viewer-pages');
  st.pages = [];
  const first = await doc.getPage(1);
  const vp1 = first.getViewport({ scale: 1 });
  for (let n = 1; n <= doc.numPages; n++) {
    const holder = document.createElement('div');
    holder.className = 'viewer-page';
    holder.style.aspectRatio = `${vp1.width} / ${vp1.height}`;
    holder.setAttribute('role', 'img');
    holder.setAttribute('aria-label', `עמוד ${n} מתוך ${doc.numPages}`);
    holder.innerHTML = `<span class="pno">${n}</span>`;
    wrap.appendChild(holder);
    st.pages.push({ n, holder, rendered: 0, visible: false });
  }
  st.observer = new IntersectionObserver((entries) => {
    for (const en of entries) {
      const p = st.pages.find((x) => x.holder === en.target);
      if (!p) continue;
      p.visible = en.isIntersecting;
      if (en.isIntersecting) renderPage(st, p);
    }
  }, { root: body, rootMargin: '600px 0px' });
  st.pages.forEach((p) => st.observer.observe(p.holder));
  showZoom(st);
}

async function renderPage(st, p) {
  const z = ZOOMS[st.zoom];
  if (p.rendered === z || p.busy) return;
  p.busy = true;
  try {
    const page = await st.doc.getPage(p.n);
    const base = page.getViewport({ scale: 1 });
    p.holder.style.aspectRatio = `${base.width} / ${base.height}`;
    const cssW = p.holder.clientWidth || 360;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    const scale = Math.min((cssW / base.width) * dpr, 4);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width); canvas.height = Math.floor(vp.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
    if (current !== st) return;
    p.holder.querySelector('canvas')?.remove();
    p.holder.prepend(canvas);
    p.rendered = z;
  } catch { /* page failed: leave the placeholder */ } finally { p.busy = false; }
  if (current === st && p.visible && p.rendered !== ZOOMS[st.zoom]) renderPage(st, p);
}

function download() {
  const st = current;
  if (!st?.url) return;
  const a = document.createElement('a');
  a.href = st.url; a.download = st.opts.name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}

async function share() {
  const st = current;
  if (!st?.file) return;
  try {
    await navigator.share({ files: [st.file], title: st.opts.name });
  } catch (e) {
    if (e?.name !== 'AbortError') console.warn('share failed', e);
  }
}

/** Download a file without leaving the app (works in the iPhone home-screen app too). */
export async function downloadFromUrl(src, name) {
  const res = await fetch(src, { credentials: 'same-origin' });
  if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || `שגיאה ${res.status}`); }
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = name; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
