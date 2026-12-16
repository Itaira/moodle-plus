// Moodle+ landing page (docs/landing/plan.md): theme, hero entrance, one camera over one satellite picture (the world)
// from the coast down onto the campus, the dive (the week ring) and the four chapters. No libraries: the stage is pinned
// with position: sticky, and every frame is computed from a smoothed scroll position (plan.md §22).
const root = document.documentElement;
const reduce = matchMedia('(prefers-reduced-motion: reduce)');
const phone = matchMedia('(max-width: 760px)');
const themeColor = document.getElementById('themeColor');
const isDark = () => root.dataset.theme === 'dark';
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);        // cubic in-out
const seg = (p, a, b) => ease(clamp((p - a) / (b - a)));                         // 0→1 between two scroll points

/* ---------- pictures: only the active theme's are fetched ---------- */
function loadLayer(scope, name) {
  document.querySelectorAll(`${scope} .layer.${name} [data-srcset]`).forEach((el) => {
    el.srcset = el.dataset.srcset;
    el.removeAttribute('data-srcset');
  });
}
let diveActive = false;

/* ---------- theme ---------- */
const btn = document.getElementById('themeBtn');
function paintThemeChrome() {
  themeColor.content = isDark() ? '#0B0C14' : '#F4F5F7';
  btn.setAttribute('aria-pressed', String(isDark()));
  btn.setAttribute('aria-label', isDark() ? 'מצב בהיר' : 'מצב כהה');
}
function setTheme(theme) {
  loadLayer('.world', theme === 'dark' ? 'night' : 'day');
  setTimeout(upgradeWorld, 400);
  root.classList.add('theme-swap');
  root.dataset.theme = theme;
  paintThemeChrome();
  // The app reads the same key, so the choice carries into Moodle+ itself.
  try { localStorage.setItem('mo-theme', theme); } catch { /* private mode */ }
  clearTimeout(setTheme.t);
  setTheme.t = setTimeout(() => root.classList.remove('theme-swap'), 1000);
  if (diveActive) loadDive();
  buildRing(); // its colours come from the theme
  frame(sy);
}
btn.addEventListener('click', () => setTheme(isDark() ? 'light' : 'dark'));
paintThemeChrome();

/* ---------- hero entrance (waits ≤ 900 ms for the headline's font) ---------- */
Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 900))]).then(() => requestAnimationFrame(() => root.classList.add('go')));

/* ---------- the week ring: a diagram of a demo student's week, centred on the real campus ---------- */
const ring = document.getElementById('ring');
const ringDesc = ring.querySelector('desc').outerHTML;
const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const CLASSES = [ // the app's built-in demo semester
  { d: 0, h: 10, t: 'מעגלים', k: '#5A7FA8' }, { d: 1, h: 12, t: 'מרוכבות', k: '#B86158' },
  { d: 2, h: 10, t: 'הסתברות', k: '#4E8457' }, { d: 2, h: 14, t: 'מעגלים · תרגול', k: '#5A7FA8' },
  { d: 3, h: 12, t: 'מרוכבות · תרגול', k: '#B86158', moved: '10:00 → 12:00' }, { d: 4, h: 16, t: 'קוונטים', k: '#A07A35' },
];
const NOW = { d: 2, h: 20 };
const R = 250;
const STEP = 360 / 7;
// RTL: the week runs counter-clockwise from the top (right to left across the top)
const ang = (day, hour = 8) => ((-90 - (day + (hour - 8) / 14) * STEP) * Math.PI) / 180;
const pt = (a, r) => [Math.cos(a) * r, Math.sin(a) * r];
const css = (v) => getComputedStyle(root).getPropertyValue(v).trim();
let ringParts = null;
function buildRing() {
  const f = phone.matches ? 1.7 : 1; // the ring is drawn smaller on a phone: its words are not
  const ink = css('--ink'); const ink2 = css('--ink-2'); const hair = css('--hair-2'); const acc = css('--acc'); const bg = css('--bg');
  let s = ringDesc;
  s += '<defs><linearGradient id="rg" x1="-250" y1="250" x2="250" y2="-250" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4C6FF0"/><stop offset=".55" stop-color="#6A5AE0"/><stop offset="1" stop-color="#9A5BD8"/></linearGradient></defs>';
  s += `<circle class="r-outer" r="${R + 30}" fill="none" stroke="${hair}" stroke-width="1" stroke-dasharray="1 5"/>`;
  // drawn from the top, counter-clockwise (the reading direction)
  s += `<circle class="r-line" r="${R}" fill="none" stroke="url(#rg)" stroke-width="1.5" pathLength="1" stroke-dasharray="1 1" transform="scale(-1,1) rotate(-90)"/>`;
  const [x0, y0] = pt(ang(NOW.d), R); const [x1, y1] = pt(ang(NOW.d, NOW.h), R);
  s += `<path class="r-today" d="M${x0} ${y0} A${R} ${R} 0 0 0 ${x1} ${y1}" fill="none" stroke="url(#rg)" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1 1"/>`;
  s += '<g class="r-days">';
  DAYS.forEach((d, i) => {
    const [ax, ay] = pt(ang(i), R - 8); const [bx, by] = pt(ang(i), R + 8); const [tx, ty] = pt(ang(i, 15), R + 40 + 16 * f);
    s += `<line x1="${ax}" y1="${ay}" x2="${bx}" y2="${by}" stroke="${ink2}" stroke-width="1.2"/>`;
    s += `<text x="${tx}" y="${ty}" text-anchor="middle" dominant-baseline="middle" font-size="${15 * f}" font-weight="${i === NOW.d ? 600 : 400}" fill="${i === NOW.d ? ink : ink2}">${d}</text>`;
  });
  s += '</g>';
  CLASSES.forEach((c, i) => {
    const a = ang(c.d, c.h); const [x, y] = pt(a, R);
    const sameDay = i > 0 && CLASSES[i - 1].d === c.d; // two classes on one day: the second label sits further in
    const [lx, ly] = pt(sameDay ? a - 0.17 : a, R - 40 - 10 * f - (sameDay ? 16 * f : 0));
    s += `<g class="r-cls" style="transform-origin:${x}px ${y}px">`;
    s += `<circle cx="${x}" cy="${y}" r="11" fill="${c.k}" opacity=".18"/><circle cx="${x}" cy="${y}" r="5" fill="${c.k}"/>`;
    s += `<text x="${lx}" y="${ly - 7 * f}" text-anchor="middle" font-size="${12.5 * f}" font-weight="500" fill="${ink}">${c.t}</text>`;
    s += `<text class="mono" x="${lx}" y="${ly + 9 * f}" text-anchor="middle" direction="ltr" font-size="${10.5 * f}" fill="${c.moved ? acc : ink2}">${c.moved || `${String(c.h).padStart(2, '0')}:00`}</text>`;
    s += '</g>';
  });
  const [hx, hy] = pt(ang(NOW.d, NOW.h), R + 18); const [nx, ny] = pt(ang(NOW.d, NOW.h), R + 46 + 16 * f);
  s += `<g class="r-now"><line x1="0" y1="0" x2="${hx}" y2="${hy}" stroke="${ink}" stroke-width="1" opacity=".35"/>`;
  s += `<circle cx="${x1}" cy="${y1}" r="6.5" fill="${bg}" stroke="${ink}" stroke-width="1.6"/>`;
  s += `<text x="${nx}" y="${ny + 4}" text-anchor="middle" font-size="${12.5 * f}" font-weight="600" fill="${ink}">עכשיו <tspan class="mono" font-weight="400">20:00</tspan></text></g>`;
  s += `<g class="r-center"><text y="-6" text-anchor="middle" font-family="IBM Plex Sans Hebrew, system-ui" font-size="${58 * Math.min(f, 1.3)}" font-weight="500" fill="${ink}">שבוע 7</text>`;
  s += `<text y="${32 * Math.min(f, 1.3)}" text-anchor="middle" font-size="${14 * f}" fill="${ink2}"><tspan class="mono" direction="ltr">13–19.12</tspan> · 6 שיעורים</text></g>`;
  ring.innerHTML = s;
  ringParts = {
    outer: ring.querySelector('.r-outer'), line: ring.querySelector('.r-line'), today: ring.querySelector('.r-today'),
    days: ring.querySelector('.r-days'), cls: [...ring.querySelectorAll('.r-cls')], now: ring.querySelector('.r-now'), center: ring.querySelector('.r-center'),
  };
}
buildRing();

/* ---------- dive + chapters: one pinned stage ---------- */
const dive = document.querySelector('.dive');
const stage = document.querySelector('.dive-stage');
const worldImgs = document.querySelectorAll('.world .layer img');
const worldMove = document.querySelector('.world-move');
const worldWash = document.querySelector('.world-wash');
const diveCopy = document.querySelector('.dive-copy');
const device = document.querySelector('.device');
const screenEl = device.querySelector('.screen');
const cam = device.querySelector('.cam');
const cursor = device.querySelector('.cursor');
const pulse = device.querySelector('.pulse');
const chapters = document.getElementById('chapters');
const chItems = [...chapters.querySelectorAll('.ch-list li')];
const chBars = chItems.map((li) => li.querySelector('.ch-line i'));
const chDots = [...chapters.querySelectorAll('.ch-dots i')];
// The world picture and where Tel Aviv University is in it (fractions; media/landing-footage/real/grade_full.py).
const WIDE = { w: 4400, h: 2475, tx: 0.5056, ty: 0.4198 };
const TALL = { w: 2000, h: 3556, tx: 0.5204, ty: 0.4258 }; // shown when the screen is taller than 4:5 (the <source> media)
const tallMQ = matchMedia('(max-aspect-ratio: 4/5)');
const DIVE_LEN = 2.8; const CHAP_LEN = 4.9;  // screens of scroll (the section is 1 + 2.8 + 4.9 = 8.7 screens: .dive height 870vh)
const INTRO = 0.06;                          // of the chapters' scroll: the app glides aside and the list appears

// What each chapter shows: the real screen (demo data), where the camera looks and where the cursor clicks.
// Coordinates are fractions of the screenshot (1280×800 on the Mac); phones play the same screens without camera or cursor.
const CHAPTERS = [
  [{ k: 'today', f: [0.42, 0.07, 0.41, 0.28], c: [0.95, 0.124] }, { k: 'week', f: [0.28, 0.2, 0.42, 0.45], c: [0.4, 0.39] }],
  [{ k: 'planner', f: [0.4, 0.24, 0.42, 0.5], c: [0.42, 0.284] }, { k: 'study', f: [0.4, 0.25, 0.41, 0.32], c: [0.79, 0.516] }],
  [{ k: 'library', f: [0.16, 0.1, 0.52, 0.44], c: [0.647, 0.254] }],
  [{ k: 'course', f: [0.38, 0.34, 0.45, 0.3], c: [0.444, 0.472] }, { k: 'course', f: [0.02, 0.36, 0.36, 0.14], c: [0.35, 0.44] }],
];
const SHOTS = CHAPTERS.flatMap((shots, ci) => shots.map((sh, j) => ({ ...sh, ci, a: (ci + j / shots.length) / CHAPTERS.length, b: (ci + (j + 1) / shots.length) / CHAPTERS.length })));
const KEYS = [...new Set(['today', ...SHOTS.map((s) => s.k)])];
let camImgs = {};
function buildCam() {
  const kind = phone.matches ? 'phone' : 'mac';
  cam.innerHTML = KEYS.map((k) => `<img alt="" decoding="async" data-k="${k}">`).join('');
  camImgs = Object.fromEntries([...cam.querySelectorAll('img')].map((img) => [img.dataset.k, img]));
  loadCam();
  camImgs.today.style.opacity = '1';
  buildCam.kind = kind;
}
function loadCam() {
  const kind = phone.matches ? 'phone' : 'mac';
  for (const [k, img] of Object.entries(camImgs)) {
    const want = `/welcome/media/app/${k}-${kind}-${isDark() ? 'dark' : 'light'}.webp`;
    if (img.getAttribute('src') !== want) img.src = want;
  }
}
function loadDive() {
  if (!buildCam.kind) buildCam(); else loadCam();
}

// After the page has settled, the full-resolution world (4400 / 2000 px) replaces the first one, so the zoom stays sharp.
function upgradeWorld() {
  if (navigator.connection?.saveData) return;
  const name = isDark() ? 'night' : 'day';
  const layer = document.querySelector(`.world .layer.${name}`);
  const url = tallMQ.matches ? `/welcome/media/hero-${name}-tall-2000.webp` : `/welcome/media/hero-${name}-4400.webp`;
  if (layer.dataset.big === url) return;
  const pre = new Image();
  pre.src = url;
  pre.decode().then(() => {
    layer.dataset.big = url;
    layer.querySelector('source').srcset = `/welcome/media/hero-${name}-tall-2000.webp 2000w`;
    layer.querySelector('img').srcset = `/welcome/media/hero-${name}-4400.webp 4400w`;
  }).catch(() => { /* the first picture stays */ });
}
addEventListener('load', () => setTimeout(upgradeWorld, 600));

let L = null;
function layout() {
  const W = innerWidth; const H = stage.clientHeight || innerHeight;
  const small = phone.matches;
  if (buildCam.kind && buildCam.kind !== (small ? 'phone' : 'mac')) buildCam();
  // the world: laid out to cover the screen; the camera ends zoomed in with the campus where the ring goes
  const IMG = tallMQ.matches ? TALL : WIDE;
  const bs = Math.max(W / IMG.w, H / IMG.h);
  const iw = IMG.w * bs; const ih = IMG.h * bs; const bx = (W - iw) / 2; const by = (H - ih) / 2;
  worldImgs.forEach((img) => Object.assign(img.style, { width: `${iw}px`, height: `${ih}px`, left: `${bx}px`, top: `${by}px` }));
  const tau0 = { x: bx + IMG.tx * iw, y: by + IMG.ty * ih };
  const Zf = reduce.matches ? 1 : small ? 3 : 2.6;
  const want = reduce.matches ? tau0 : small ? { x: W * 0.5, y: H * 0.7 } : { x: W * 0.31, y: H * 0.53 };
  const cover = (T, Z) => ({ x: clamp(T.x, W - (bx + iw) * Z, -bx * Z), y: clamp(T.y, H - (by + ih) * Z, -by * Z) }); // never show an edge
  const Tf = cover({ x: want.x - Zf * tau0.x, y: want.y - Zf * tau0.y }, Zf);
  const cx = Tf.x + Zf * tau0.x; const cy = Tf.y + Zf * tau0.y;
  const size = small ? Math.min(W * 0.98, H * 0.56) : Math.min(H * 0.9, W * 0.52, 780);
  Object.assign(ring.style, { width: `${size}px`, height: `${size}px`, left: `${cx - size / 2}px`, top: `${cy - size / 2}px` });
  const CAM = { tau0, Zf, end: { x: cx, y: cy }, cover };
  // the device: B = its place beside the chapter list (its real width), A = where it ends the dive (drawn scaled)
  let B; let A;
  if (small) {
    const w = Math.min(260, (H - 300 - 16) / 2.164 + 16); const h = (w - 16) * 2.164 + 16;
    B = { x: (W - w) / 2, y: H - h - 22, w };
    const aw = Math.min(300, W * 0.74); A = { x: (W - aw) / 2, y: H * 0.2, w: aw };
  } else {
    const w = Math.min(900, W * 0.54); const h = 30 + w * 0.625;
    B = { x: W * 0.38 - w / 2, y: (H - h) / 2 + 12, w };
    const aw = Math.min(1100, W * 0.74); A = { x: (W - aw) / 2, y: H * 0.13, w: aw };
  }
  device.style.width = `${B.w}px`;
  const sw = screenEl.clientWidth || B.w; const sh = screenEl.clientHeight || sw * 0.625;
  const total = dive.offsetHeight - H;
  L = { W, H, A, B, sw, sh, CAM, diveTop: dive.offsetTop, total, dlen: total * DIVE_LEN / (DIVE_LEN + CHAP_LEN) };
}

// The camera: zoom so a part of the screenshot fills most of the screen, kept inside the picture.
const camFor = (f) => {
  if (!f || phone.matches) return { z: 1, x: 0, y: 0 };
  const z = clamp(Math.min(0.92 / f[2], 0.92 / f[3]), 1, 2.1);
  const x = clamp(L.sw / 2 - z * (f[0] + f[2] / 2) * L.sw, L.sw - z * L.sw, 0);
  const y = clamp(L.sh / 2 - z * (f[1] + f[3] / 2) * L.sh, L.sh - z * L.sh, 0);
  return { z, x, y };
};
const lerpCam = (a, b, t) => ({ z: lerp(a.z, b.z, t), x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
const toScreen = (c, p) => [c.x + c.z * p[0] * L.sw, c.y + c.z * p[1] * L.sh];
const START_CURSOR = [0.5, 0.92];

function chaptersFrame(pc) {
  const on = seg(pc, 0, INTRO);
  chapters.style.opacity = String(on);
  chapters.style.transform = `translate3d(0, ${(1 - on) * 24}px, 0)`;
  const q = clamp((pc - INTRO) / (1 - INTRO));                 // 0..1 across the four chapters
  const i = pc <= INTRO ? -1 : Math.min(SHOTS.length - 1, SHOTS.findIndex((sh) => q < sh.b) === -1 ? SHOTS.length - 1 : SHOTS.findIndex((sh) => q < sh.b));
  const ci = i < 0 ? 0 : SHOTS[i].ci;
  const local = clamp(q * CHAPTERS.length - ci);
  chItems.forEach((li, j) => li.classList.toggle('on', j === ci));
  chBars.forEach((bar, j) => { bar.style.transform = `scaleY(${pc <= INTRO ? 0 : j < ci ? 1 : j > ci ? 0 : local})`; });
  chDots.forEach((d, j) => d.style.setProperty('--f', String(pc <= INTRO ? 0 : j < ci ? 1 : j > ci ? 0 : local)));
  // screens, camera and cursor
  const sh = i < 0 ? null : SHOTS[i];
  const prev = i > 0 ? SHOTS[i - 1] : null;
  const next = sh && i < SHOTS.length - 1 ? SHOTS[i + 1] : null;
  const u = sh ? clamp((q - sh.a) / (sh.b - sh.a)) : 0;
  const curK = sh ? sh.k : 'today';
  const prevK = prev ? prev.k : 'today';
  const fade = sh && prevK !== curK ? seg(u, 0, 0.1) : 1;
  for (const [k, img] of Object.entries(camImgs)) img.style.opacity = String(k === curK ? fade : k === prevK && fade < 1 ? 1 - fade : 0);
  const rest = { z: 1, x: 0, y: 0 };
  const from = prev && prev.k === curK ? camFor(prev.f) : rest;
  let c = sh ? lerpCam(from, camFor(sh.f), seg(u, 0.06, 0.34)) : rest;
  if (sh) c = lerpCam(c, next && next.k === curK ? camFor(next.f) : rest, next && next.k === curK ? 0 : seg(u, 0.86, 1));
  cam.style.transform = `translate3d(${c.x}px, ${c.y}px, 0) scale(${c.z})`;
  if (!sh || phone.matches) { cursor.style.opacity = '0'; pulse.style.opacity = '0'; return; }
  const p0 = prev && prev.k === curK ? prev.c : START_CURSOR;
  const pt0 = prev && prev.k === curK ? toScreen(c, p0) : [START_CURSOR[0] * L.sw, START_CURSOR[1] * L.sh];
  const pt1 = toScreen(c, sh.c);
  const m = seg(u, 0.36, 0.56);
  const [x, y] = [lerp(pt0[0], pt1[0], m), lerp(pt0[1], pt1[1], m)];
  cursor.style.opacity = String(seg(u, 0.02, 0.12) * (1 - seg(u, 0.9, 1)));
  cursor.style.transform = `translate3d(${x - 2}px, ${y - 2}px, 0)`;
  const k = clamp((u - 0.58) / 0.16);
  pulse.style.opacity = String(k > 0 && k < 1 ? 0.9 * (1 - k) : 0);
  pulse.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${0.4 + 1.2 * k})`;
}

/* The camera: one move from the whole coast down onto the campus, from the top of the page to early in the dive.
   The zoom grows evenly (log scale) while the campus glides on a straight line to where the ring is drawn. */
function camFrame(y) {
  const C = L.CAM;
  const t = reduce.matches ? 1 : ease(clamp(y / (L.diveTop + 0.42 * L.dlen)));
  const Z = Math.exp(Math.log(C.Zf) * t);
  const S = { x: lerp(C.tau0.x, C.end.x, t), y: lerp(C.tau0.y, C.end.y, t) };
  const T = C.cover({ x: S.x - Z * C.tau0.x, y: S.y - Z * C.tau0.y }, Z);
  worldMove.style.transform = `translate3d(${T.x}px, ${T.y}px, 0) scale(${Z})`;
}

function diveFrame(y) {
  // With reduced motion the dive is one still composition (not pinned): the week drawn, the app aside with its first chapter.
  const p = reduce.matches ? 0.75 : clamp((y - L.diveTop) / L.dlen);
  const pc = reduce.matches ? INTRO + 0.01 : clamp((y - L.diveTop - L.dlen) / (L.total - L.dlen));
  // a soft veil of the page colour over the world, so the ring and then the app read clearly
  worldWash.style.opacity = String(0.62 * seg(p, 0.06, 0.34) + 0.22 * seg(pc, 0, INTRO));
  const copyIn = seg(p, 0.1, 0.26); const copyOut = seg(p, 0.84, 0.95);
  diveCopy.style.opacity = String(copyIn * (1 - copyOut));
  diveCopy.style.transform = `translate3d(0, ${(1 - copyIn) * 26 - copyOut * 30}px, 0)`;
  const P = ringParts;
  P.line.style.strokeDashoffset = String(1 - seg(p, 0.14, 0.4));
  P.outer.style.opacity = String(0.9 * seg(p, 0.26, 0.4));
  P.days.style.opacity = String(seg(p, 0.3, 0.42));
  P.center.style.opacity = String(seg(p, 0.32, 0.44));
  P.cls.forEach((g, i) => {
    const t = seg(p, 0.38 + i * 0.035, 0.44 + i * 0.035);
    g.style.opacity = String(t);
    g.style.transform = `scale(${0.6 + 0.4 * t})`;
  });
  P.today.style.strokeDashoffset = String(1 - seg(p, 0.6, 0.68));
  P.now.style.opacity = String(seg(p, 0.65, 0.72));
  const ringOut = seg(p, 0.84, 0.97);
  ring.style.opacity = String((1 - 0.8 * ringOut) * (1 - seg(pc, 0, INTRO)));
  ring.style.transform = `scale(${0.96 + 0.04 * seg(p, 0.14, 0.4) + 0.06 * ringOut})`;
  // the app rises from below (dive), then glides to its place beside the chapter list
  const { A, B, H } = L;
  const up = reduce.matches ? 1 : seg(p, 0.7, 0.98);
  const aside = reduce.matches ? 1 : seg(pc, 0, INTRO);
  const sA = A.w / B.w;
  const dx = lerp(A.x, B.x, aside);
  const dy = lerp(lerp(H + 40, A.y, up), B.y, aside);
  const sc = lerp(lerp(0.9 * sA, sA, up), 1, aside);
  device.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sc})`;
  chaptersFrame(pc);
}

/* ---------- scroll: smoothed, so a mouse wheel's jumps become one glide (the page itself scrolls natively) ---------- */
const hero = document.querySelector('.hero');
const copy = document.querySelector('.hero-copy');
const shade = hero.querySelector('.scrim');
const extras = document.querySelectorAll('.coords > b, .coords > span, .scroll-cue'); // the credit too: the footer carries it for the rest of the page
const bar = document.querySelector('.bar');
let settled = false;
function frame(y) {
  if (!L) layout();
  bar.classList.toggle('scrolled', scrollY > 12);
  if (!reduce.matches) {
    const h = hero.offsetHeight;
    const p = clamp(y / h);
    if (!settled && y > 0) { settled = true; [copy, ...extras].forEach((e) => { e.style.transition = 'none'; }); }
    copy.style.transform = `translate3d(0, ${-p * h * 0.08}px, 0)`;
    copy.style.opacity = String(Math.max(0, 1 - p * 2.2));
    shade.style.opacity = String(Math.max(0, 1 - p * 1.6));
    extras.forEach((e) => { e.style.opacity = String(Math.max(0, 1 - p * 3)); });
  }
  camFrame(y);
  diveFrame(y);
}
let sy = scrollY; let raf = 0; let last = 0;
function tick(t) {
  raf = 0;
  const target = scrollY;
  const dt = last ? Math.min(64, t - last) : 16;
  last = t;
  sy = reduce.matches ? target : sy + (target - sy) * (1 - Math.exp(-dt * 0.0105)); // ≈ 16 % of the way per 60 Hz frame
  if (Math.abs(target - sy) < 0.4) sy = target;
  frame(sy);
  if (sy !== target) raf = requestAnimationFrame(tick); else last = 0;
}
const kick = () => { if (!raf) raf = requestAnimationFrame(tick); };
addEventListener('scroll', kick, { passive: true });
addEventListener('resize', () => { layout(); frame(sy); });
phone.addEventListener('change', () => { buildRing(); layout(); frame(sy); });
tallMQ.addEventListener('change', () => { layout(); upgradeWorld(); frame(sy); });
reduce.addEventListener('change', () => { layout(); frame(sy); });
layout();
frame(sy);

// The dive's pictures load when it comes within a screen of view.
new IntersectionObserver((entries, io) => {
  if (!entries.some((e) => e.isIntersecting)) return;
  io.disconnect();
  diveActive = true;
  loadDive();
}, { rootMargin: '100% 0px' }).observe(dive);

/* ---------- the rest of the page: each block rises in once, as it comes into view ---------- */
const reveal = new IntersectionObserver((entries) => {
  entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); reveal.unobserve(e.target); } });
}, { rootMargin: '0px 0px -15% 0px' });
document.querySelectorAll('.reveal').forEach((el) => reveal.observe(el));
