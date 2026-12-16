// Moodle+ (was "מעגל" until 2026-11-12; repo: moodle-organizer) · round-3 variation A "ארנק" (Wallet): Revolut-led glossy card carousel, Structured×Linear timeline,
// Flighty compact rows. Plain ES modules, no build step. Same API and data shape as public/app.js; only the presentation changes.
// Direction: docs/design/round3/directions/a.md · specs: docs/design/round3/research.md. Built on the round-2 "ציר" code (sheets, pill, pager).
import { openViewer, downloadFromUrl } from './viewer.js';
import { zipBlob, zipName } from './zip.js';
import { checkAnswer } from './learn-check.js';

// The app's name (2026-11-12; was "מעגל"). In Hebrew (RTL) text a trailing "+" jumps to the wrong side of "Moodle":
// in markup wrap it in <bdi>, in plain strings (document.title) use APP_NAME_TXT, which ends with a left-to-right mark.
const APP_NAME = 'Moodle+';
const APP_NAME_TXT = `${APP_NAME}‎`;

const DAY = 86400_000;
const L = 'he-IL';
const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const DAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const KIND_LABEL = { assign: 'מטלה', quiz: 'בוחן', event: 'פעילות', custom: 'משימה', exam: 'הכנה למבחן', review: 'חזרה שבועית' };
const TYPE_LABEL = { lecture: 'הרצאה', tutorial: 'תרגול', lab: 'מעבדה', seminar: 'סמינר', other: 'אחר', moodle: 'מהיומן של Moodle' };
// Server default palette (lib/app.js COLORS) -> deepened course tokens (--k0..--k7, research §8: white glyph ≥3:1 on each).
const DEFAULT_COLORS = ['#4f6bed', '#d9534f', '#2e9d6b', '#c27c0e', '#8e5bd6', '#1a9bb0', '#c2477f', '#6b7a8f'];
const COURSE_LIGHT = ['#5A7FA8', '#B86158', '#4E8457', '#A07A35', '#7069C2', '#3B7F86', '#9C5872', '#4A6688'];
const REDUCED = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Round 4: the Mac layout (≥ 900px). Every Mac branch checks this; below 900px the phone design is unchanged.
const MAC = window.matchMedia('(min-width: 900px) and (min-height: 520px)');
const isMac = () => MAC.matches;

const IC = {
  clock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.25"/><path d="M12 7.5V12l3 2"/></svg>',
  pin: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s6.25-5.4 6.25-10.25a6.25 6.25 0 0 0-12.5 0C5.75 15.1 12 20.5 12 20.5z"/><circle cx="12" cy="10.25" r="2.25"/></svg>',
  person: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.75a7 7 0 0 1 14 0"/></svg>',
  chev: '<svg class="ic chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>',
  prev: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>', // RTL: "previous" points right
  next: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>',
  plus: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>',
  sync: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 0 1-12.2 4.7M5 12a7 7 0 0 1 12.2-4.7"/><path d="M17.5 3.75v3.75h-3.75M6.5 20.25V16.5h3.75"/></svg>',
};
const dots = () => '';

let S = null;           // state from the server
let weekEvents = [];    // events in the currently rendered week (for click lookup)
let live = null;        // data for the once-a-minute ring update on Today
let lastRoute = null;
const ui = loadUi();
// Mac floating sidebar (Settings → מראה → תפריט צף, off by default; mac.css "floating sidebar"): per device, in ui.sbFloat.
const applySbFloat = () => document.documentElement.toggleAttribute('data-sbfloat', !!ui.sbFloat);
applySbFloat();

function loadUi() {
  const d = { weekOffset: 0, course: null, matSearch: '', newsCourse: 'all', newsSource: 'all', newsUnread: false, showDone: false, showStudy: true, notesPreview: false, starredOnly: false, matPane: 'moodle' };
  try { return { ...d, ...JSON.parse(localStorage.getItem('mo-ui') || '{}'), weekOffset: 0, matSearch: '' }; } catch { return d; }
}
function saveUi() { try { localStorage.setItem('mo-ui', JSON.stringify(ui)); } catch { /* private mode */ } }

// ---------- utils ----------
const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const now = () => Date.now();
function sod(ms) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }
function addDays(ms, n) { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); }
const F_TIME = new Intl.DateTimeFormat(L, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const F_DAY = new Intl.DateTimeFormat(L, { weekday: 'short', day: 'numeric', month: 'short' });
const F_LONG = new Intl.DateTimeFormat(L, { weekday: 'long', day: 'numeric', month: 'long' });
const F_DM = new Intl.DateTimeFormat(L, { day: 'numeric', month: 'long' });
const fmtTime = (ms) => F_TIME.format(new Date(ms));
const fmtDay = (ms) => F_DAY.format(new Date(ms));
const fmtLongDay = (ms) => F_LONG.format(new Date(ms));
const fmtWhen = (ms) => `${fmtDay(ms)}, ${fmtTime(ms)}`;
// Every time range reads LTR inside RTL text (research: ranges flip under bidi).
const tr = (a, b) => `<bdi dir="ltr" class="tr">${a}–${b}</bdi>`;
const trMs = (a, b) => tr(fmtTime(a), fmtTime(b));
const t1 = (s) => `<bdi dir="ltr" class="tr">${s}</bdi>`;
// Durations in words, never decimal hours: "50 דק׳", "שעה", "שעתיים", "3 ש׳ 20 דק׳", "4 שעות".
function dur(min) {
  min = Math.round(min);
  if (min < 60) return `${min} דק׳`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!m) return h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
  return `${h === 1 ? 'שעה' : `${h} ש׳`} ${m} דק׳`;
}
// Number/time runs inside Hebrew text stay LTR: ranges (16:00–15:00 → 15:00–16:00), times, dates, scores, sizes, URLs.
const LTR_RE = /(https?:\/\/[^\s<]+)|(?<![\w&#])(\d{1,2}:\d{2}\s*[–—-]\s*\d{1,2}:\d{2}|\d+(?:[.,]\d+)?\s*[–—-]\s*\d+(?:[.,]\d+)?|\d{1,2}[/.]\d{1,2}(?:[/.]\d{2,4})?|\d+\/\d+|\d{1,2}:\d{2}|\d+(?:[.,]\d+)?\s?(?:KB|MB|GB|%))(?![\w;])/g;
function ltrRuns(escaped) {
  return String(escaped).replace(LTR_RE, (m, url) => (url ? `<bdi dir="ltr" class="ltr-url">${m}</bdi>` : `<bdi dir="ltr" class="tr">${m}</bdi>`));
}
// Apply ltrRuns to text between tags only (for HTML we built, e.g. the Markdown preview).
const ltrHtml = (html) => html.split(/(<[^>]+>)/).map((part) => (part.startsWith('<') ? part : ltrRuns(part))).join('');
const tx = (v) => ltrRuns(esc(v)); // escaped user/Moodle text, numbers kept LTR
const fmtSize = (b) => (b ? t1(b > 1e6 ? `${(b / 1e6).toFixed(1)} MB` : b > 1e3 ? `${Math.round(b / 1e3)} KB` : `${b} B`) : '');
function toInput(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
const toDateInput = (ms) => (ms ? toInput(ms).slice(0, 10) : '');

function inPhrase(diffMs) { // "בעוד 25 דק׳", "בעוד שעה", "בעוד 3 שעות"
  const m = Math.max(1, Math.round(diffMs / 60000));
  if (m < 60) return `בעוד ${m} דק׳`;
  const h = Math.round(m / 60);
  return h === 1 ? 'בעוד שעה' : h === 2 ? 'בעוד שעתיים' : `בעוד ${h} שעות`;
}
function rel(ms) {
  const diff = ms - now();
  const today = sod(now());
  if (Math.abs(diff) < 60000) return 'עכשיו';
  if (diff < 0) {
    const ago = -diff;
    if (ago < 3600_000) return `לפני ${Math.round(ago / 60000)} דק׳`;
    if (ago < DAY) { const h = Math.round(ago / 3600_000); return h === 1 ? 'לפני שעה' : h === 2 ? 'לפני שעתיים' : `לפני ${h} שעות`; }
    const n = Math.round((today - sod(ms)) / DAY);
    return n <= 1 ? 'אתמול' : n === 2 ? 'לפני יומיים' : `לפני ${n} ימים`;
  }
  if (diff < 90 * 60000) return inPhrase(diff);
  if (ms < addDays(today, 1)) return `היום ב־${fmtTime(ms)}`;
  if (ms < addDays(today, 2)) return `מחר ב־${fmtTime(ms)}`;
  const days = Math.round((sod(ms) - today) / DAY);
  return days < 7 ? `ביום ${DAYS[new Date(ms).getDay()]} ב־${fmtTime(ms)}` : `בעוד ${days} ימים`;
}
function daysPhrase(n) { return n <= 0 ? 'היום' : n === 1 ? 'מחר' : n === 2 ? 'בעוד יומיים' : `בעוד ${n} ימים`; }

function toast(msg, err = false) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = `toast show${err ? ' err' : ''}`;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.className = 'toast'; }, err ? 5000 : 2200);
}

// How the app is open (the admin panel's device numbers): from the home screen (pwa) or in a browser tab (web).
const MO_D = (window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone) ? 'pwa' : 'web';
async function api(method, path, body, headers = {}) {
  const isBlob = body instanceof Blob;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers: { 'x-mo': '1', 'x-mo-d': MO_D, ...(body !== undefined && !isBlob ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : isBlob ? body : JSON.stringify(body),
    });
  } catch { throw new Error('לא הצלחנו להתחבר לשרת. אפשר לנסות שוב בעוד רגע.'); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'auth') { showLogin(); throw new Error('צריך להיכנס שוב'); }
  if (!res.ok) throw Object.assign(new Error(data.error || `משהו השתבש (${res.status})`), { status: res.status, code: data.code });
  if (data?.moodle && 'contentsRev' in data.moodle) withContents(data);
  if (data?.avatars && typeof data.avatars === 'object') avV = data.avatars; // who uploaded their own photo (chat answers)
  return data;
}

// Preview: the course-materials tree comes on its own (/api/contents), once per sync, and is put back into every state
// that arrives. Until it is here the materials screen shows its list as empty for a moment, then redraws.
let contentsCache = { rev: null, contents: {}, loading: null };
function withContents(st) {
  st.moodle.contents = contentsCache.contents;
  if (contentsCache.rev === st.moodle.contentsRev || contentsCache.loading === st.moodle.contentsRev) return;
  const rev = st.moodle.contentsRev;
  contentsCache.loading = rev;
  fetch('/api/contents', { headers: { 'x-mo': '1' } }).then((r) => (r.ok ? r.json() : null)).then((d) => {
    if (!d || contentsCache.loading !== rev) return;
    contentsCache = { rev: d.rev, contents: d.contents || {}, loading: null };
    if (S?.moodle) { S.moodle.contents = contentsCache.contents; saveLastState(S); }
    if (currentRoute() === 'materials' && $('#modal').hidden && !sheetEl.open && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) render();
  }).catch(() => { if (contentsCache.loading === rev) contentsCache.loading = null; });
}

// ---------- theme: לפי המכשיר -> בהיר -> כהה ----------
const THEME_LABEL = { system: 'לפי המכשיר', light: 'בהיר', dark: 'כהה' };
const PALETTE_SCHEME = {}; // a theme that fixes its mode, e.g. { key: 'light' } (none now; נתונים did, removed 2026-12-10)
function themePref() { try { return localStorage.getItem('mo-theme') || 'system'; } catch { return 'system'; } }
function applyTheme(pref, animate = false) {
  const root = document.documentElement;
  if (animate && !REDUCED()) {
    root.classList.add('theme-anim');
    clearTimeout(applyTheme.t);
    applyTheme.t = setTimeout(() => root.classList.remove('theme-anim'), 260);
  }
  const eff = PALETTE_SCHEME[root.dataset.palette] || pref; // e.g. the white-and-orange theme is always light
  if (eff === 'light' || eff === 'dark') root.setAttribute('data-theme', eff); else root.removeAttribute('data-theme');
  root.dataset.themePref = pref;
  const dark = eff === 'dark' || (eff === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  root.style.colorScheme = dark ? 'dark' : 'light';
  const m = $('#themeColor');
  if (m) m.content = dark ? '#15171B' : '#F3F4F7';
  const b = $('#themeBtn');
  if (b) { b.setAttribute('aria-label', `ערכת צבעים: ${THEME_LABEL[pref]}. לחיצה מחליפה`); b.title = `ערכת צבעים: ${THEME_LABEL[pref]}`; }
  const l = $('#themeLbl');
  if (l) l.textContent = THEME_LABEL[pref];
}
applyTheme(themePref());
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => applyTheme(themePref()));

// ---------- sign-in (guided copy of the Moodle launch link) ----------
const TAU_LAUNCH = () => `https://moodle.tau.ac.il/admin/tool/mobile/launch.php?service=moodle_mobile_app&passport=${Math.floor(Math.random() * 1e9)}&urlscheme=moodleplus&confirmed=1`;
const SIGNIN_ERR = {
  badtoken: 'לא הצלחנו לקרוא את מה שהודבק. צריך להעתיק את הקישור הכחול מדף Moodle (מתחיל ב־moodlemobile://) ולהדביק אותו כאן.',
  tokeninvalid: 'Moodle לא קיבל את המפתח. כדאי ללחוץ שוב על "התחברות עם TAU" וליצור קישור חדש.',
  noconfig: 'השרת עוד לא הוגדר, ולכן אי אפשר להתחבר כרגע.',
  nodemo: 'מצב הדגמה זמין רק בהרצה מקומית.',
};
let hostedCloud = true; // unknown until a state arrives (the signed-out API says nothing); assume hosted
// The demo is refused on hosted (403 nodemo). Signed out we can't ask, so a loopback host counts as local dev.
const demoAllowed = () => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\]|[^.]+\.local)$/.test(location.hostname) || !hostedCloud;
// ---- the sign-in guide: real screenshots that play in order, with the same steps written next to them ----
// The pictures are in public/guide/*.webp. "compass", "press" and "copy" are the owner's own annotated phone screenshots
// (2026-11-12; name blurred, initials covered, the key removed); "start" and "paste" are screenshots of this screen marked the
// same way. What they taught us: from an iPhone home-screen web app Moodle opens in a sheet where the link cannot be copied,
// so that case gets one extra step (the compass, which opens the page in the phone's browser). TAU always answers with a
// moodlemobile:// link, so a phone that has the Moodle app may jump into it: the note under the steps covers that.
const isHomeScreenApp = () => navigator.standalone === true; // only an iPhone / iPad web app opened from the home screen
const isTouch = () => window.matchMedia('(pointer: coarse)').matches;
function signinSteps() {
  const touch = isTouch();
  // zoom: the point of the picture the camera moves in on (x y, as in CSS transform-origin)
  const steps = [{ shot: 'start', zoom: '50% 37%', alt: 'מסך הכניסה של Moodle+. הכפתור "התחברות עם TAU" מסומן.',
    t: '<b>לוחצים "התחברות עם TAU"</b> ונכנסים ל־Moodle כרגיל', d: 'הפרטים של האוניברסיטה נשארים ב־Moodle ולא מגיעים אלינו.' }];
  // The "open in the phone's browser" step. Inside the iPhone home-screen app it is always needed (Moodle opens in a
  // sheet where the link cannot be copied). On any other phone it is shown too, worded as "if": a link opened from
  // WhatsApp or another app lands in the same kind of sheet, and this page cannot tell (2026-11-13: the owner looked for
  // the step outside the home-screen app and it was not there).
  if (isHomeScreenApp()) steps.push({ shot: 'compass', zoom: '94% 98%', alt: 'דף Moodle בחלון שנפתח. חץ אדום מצביע על סמל המצפן בפינה התחתונה.',
    t: '<b>לוחצים על המצפן</b> בפינה למטה', d: 'הדף נפתח בדפדפן של הטלפון.' });
  else if (touch) steps.push({ shot: 'compass', zoom: '94% 98%', alt: 'דף Moodle בחלון שנפתח בתוך אפליקציה. חץ אדום מצביע על סמל המצפן בפינה התחתונה.',
    t: 'נפתח חלון בלי שורת כתובת? <b>לוחצים על המצפן</b> בפינה למטה', d: 'הדף עובר לדפדפן של הטלפון (Safari). אם הוא כבר נפתח בדפדפן, מדלגים על השלב הזה.' });
  steps.push(
    { shot: 'press', zoom: '50% 41%', alt: 'דף Moodle בדפדפן. הקישור הכחול מוקף באדום, ולידו כתוב "לחיצה ארוכה".',
      t: `<b>${touch ? 'לחיצה ארוכה' : 'קליק ימני'}</b> על הקישור הכחול`, d: 'הקישור הכחול הארוך באמצע הדף. לא לוחצים עליו לחיצה רגילה.' },
    { shot: 'copy', zoom: '56% 72%', alt: 'התפריט שנפתח מהקישור. השורה Copy Link Address מוקפת באדום.',
      t: touch ? 'בוחרים <b>"Copy Link Address"</b>' : 'בוחרים <b>"העתקת כתובת הקישור"</b>', d: touch ? 'בטלפון בעברית: "העתקת כתובת הקישור".' : 'באנגלית: "Copy Link Address".' },
    { shot: 'paste', zoom: '24% 53%', alt: 'מסך הכניסה של Moodle+ עם הקישור מודבק בשדה. הכפתור "התחברות" מסומן.',
      t: '<b>חוזרים לכאן ומדביקים</b>', d: 'בשדה שלמעלה, ואז "התחברות".' },
  );
  return steps;
}
const GD_IC = {
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="gd-fillic" d="M8.5 5.75v12.5L18.5 12z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>',
};
let guideTimer = 0;
/** Show step i of the guide (wraps around). While playing, the next step follows by itself. */
function guideGo(i) {
  clearTimeout(guideTimer);
  const root = $('#signinGuide');
  if (!root) return;
  const steps = [...root.querySelectorAll('.gd-step')];
  const n = steps.length;
  const at = ((i % n) + n) % n;
  const scene = steps[at].dataset.scene;
  root.dataset.at = String(at);
  root.querySelectorAll('.gd-scene').forEach((s) => s.classList.toggle('on', s.dataset.scene === scene));
  steps.forEach((s, k) => { s.classList.toggle('on', k === at); s.firstElementChild.setAttribute('aria-current', k === at ? 'step' : 'false'); });
  if (root.dataset.play === '1') guideTimer = setTimeout(() => guideGo(at + 1), 4600);
}
function guidePlay(on) {
  const root = $('#signinGuide');
  if (!root) return;
  root.dataset.play = on ? '1' : '0';
  const b = root.querySelector('.gd-play');
  b.innerHTML = on ? GD_IC.pause : GD_IC.play;
  b.setAttribute('aria-label', on ? 'עצירת ההדגמה' : 'הפעלת ההדגמה');
  guideGo(Number(root.dataset.at) || 0);
}
function showLogin(message = '') {
  document.body.classList.add('locked');
  forgetLastState(); // whoever signs in next must not see this person's saved data
  chatReset(); // the chat stops asking for news, and nothing of it stays for whoever signs in next
  if ($('#sb')) $('#sb').hidden = true;
  document.body.dataset.route = 'login';
  document.title = `כניסה · ${APP_NAME_TXT}`;
  setWall({ indigo: 1 }); setSkin('indigo');
  const steps = signinSteps();
  // Sign-in, redesigned 2026-12-16 in the landing page's look (docs/landing/plan.md §20): the real city, softly out of focus,
  // behind one panel; the guide beside it (wide) or under it (phone). Every id, form and action below is unchanged.
  $('#app').innerHTML = `<div class="login signin si2">
    <div class="si-bg" aria-hidden="true"></div>
    <header class="si-top"><a class="si-brand" href="/welcome/" aria-label="${APP_NAME}: על האפליקציה"><img src="/logo.svg" alt="" width="30" height="30"><b><bdi>${APP_NAME}</bdi></b></a><a class="si-about" href="/welcome/">מה זה <bdi>${APP_NAME}</bdi>?</a></header>
    <div class="si-main">
      <section class="si-panel login-tile" aria-labelledby="loginH">
        <h1 id="loginH">כניסה</h1>
        <p class="si-sub">עם חשבון ה־TAU שלך. הסיסמה נשארת אצל האוניברסיטה, ואלינו מגיע רק מפתח גישה.</p>
        <button type="button" class="si-pill" data-action="launchLink">התחברות עם TAU <span class="si-arr" aria-hidden="true">←</span></button>
        <form class="signin-form" data-form="signin">
          <label class="si-or" id="signinPasteH" for="signinToken">העתקת את הקישור? מדביקים כאן</label>
          <div class="si-field">
            <input type="text" name="token" id="signinToken" aria-labelledby="signinPasteH" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="moodlemobile://token=…" required ${message ? 'aria-invalid="true" aria-describedby="signinErr"' : ''}>
            <button class="si-go" type="submit">התחברות</button>
          </div>
          <p class="status bad" id="signinErr" role="alert" ${message ? '' : 'hidden'}><span dir="auto">${esc(message)}</span></p>
        </form>
        ${demoAllowed() ? '<button type="button" class="si-demo" data-action="demo">עיון בנתוני הדגמה</button>' : ''}
        <p class="si-trust login-foot"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3Z"/></svg><span>כל אחד נכנס עם החשבון שלו ורואה רק את הנתונים שלו. לא אתר רשמי של אוניברסיטת תל אביב. <a href="/welcome/#trust">איך זה עובד</a></span></p>
      </section>
      <section class="gd si-guide" id="signinGuide" data-play="0" data-at="0" aria-labelledby="gdH">
        <h2 class="gd-h2" id="gdH">איך מתחברים, ב־${steps.length} שלבים</h2>
        <div class="si-guide-body">
          <ol class="gd-steps">
            ${steps.map((s, i) => `<li class="gd-step" data-scene="${s.shot}"><button type="button" data-action="guideStep" data-i="${i}"><span class="gd-num" aria-hidden="true">${String(i + 1).padStart(2, '0')}</span><span class="gd-txt"><span class="gd-t">${s.t}</span><span class="gd-d">${s.d}</span></span></button></li>`).join('')}
          </ol>
          <div class="gd-stage">
            <div class="gd-screen">
              ${steps.map((st) => `<img class="gd-scene" data-scene="${st.shot}" src="/guide/${st.shot}.webp" width="592" height="1226" alt="${esc(st.alt)}" style="--zo: ${st.zoom}">`).join('')}
            </div>
            <button type="button" class="gd-play" data-action="guideToggle" aria-label="הפעלת ההדגמה">${GD_IC.play}</button>
          </div>
        </div>
        <p class="gd-note"><b>אפליקציית Moodle נפתחה בטעות?</b> חוזרים לדפדפן וממשיכים מאותו שלב.</p>
      </section>
    </div>
  </div>`;
  guidePlay(!REDUCED()); // plays by itself unless the device asks for less motion; the round button stops and starts it
}
async function signin(form) {
  const btn = form.querySelector('[type=submit]');
  const err = $('#signinErr');
  const fail = (m) => { err.hidden = false; err.firstElementChild.textContent = m; form.token.setAttribute('aria-invalid', 'true'); form.token.setAttribute('aria-describedby', 'signinErr'); };
  err.hidden = true;
  btn.disabled = true;
  btn.textContent = 'מתחברים ומסנכרנים…';
  try {
    let res;
    try { res = await fetch('/api/signin', { method: 'POST', headers: { 'content-type': 'application/json', 'x-mo': '1', 'x-mo-d': MO_D }, body: JSON.stringify({ token: form.token.value.trim() }) }); }
    catch { return fail('לא הצלחנו להתחבר לשרת. אפשר לנסות שוב בעוד רגע.'); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) return fail(SIGNIN_ERR[d.code] || d.error || `משהו השתבש (${res.status})`);
    document.body.classList.remove('locked');
    await refresh({ allowAutoSync: false });
    location.hash = '#/today';
    if (d.ownerUid) openModal({ title: 'התחברת', skin: 'indigo', body: `<p class="small muted">לבעל האפליקציה: המזהה שלך ב־Moodle הוא <code class="k" dir="ltr">${esc(d.ownerUid)}</code>. אפשר להגדיר אותו כ־OWNER_MOODLE_UID בשרת.</p>`, submit: 'הבנתי', onSubmit: () => {} });
  } finally { btn.disabled = false; btn.textContent = 'התחברות'; }
}

async function mutate(method, path, body, msg) {
  try {
    const st = await api(method, path, body);
    if (st && st.plan) S = st;
    await render();
    if (msg) toast(msg);
    return true;
  } catch (e) {
    toast(e.message, true);
    if (document.documentElement.classList.contains('v2')) { stateTag = ''; refresh(); } // undo what optimistic() showed
    return false;
  }
}

// ---------- domain helpers ----------
const courses = () => S.courses;
const visibleCourses = () => S.courses.filter((c) => !c.hidden);
const course = (id) => S.courses.find((c) => String(c.id) === String(id));
function cval(id, fallback) {
  const c = course(id);
  if (!c) return fallback || 'var(--ink-2)';
  const i = DEFAULT_COLORS.indexOf(String(c.color).toLowerCase());
  return i >= 0 ? `var(--k${i})` : c.color;
}
const cstyle = (id, fallback) => `--c:${esc(cval(id, fallback))}`;
function courseHex(c) { const i = DEFAULT_COLORS.indexOf(String(c.color).toLowerCase()); return i >= 0 ? COURSE_LIGHT[i] : c.color; }
const cname = (id) => course(id)?.shortname || course(id)?.fullname || '';
function courseChip(id) {
  const c = course(id);
  if (!c) return '';
  return `<span class="chip" title="${esc(c.fullname)}" style="${cstyle(id)}"><span class="res" aria-hidden="true"></span><span dir="auto">${esc(c.shortname || c.fullname)}</span></span>`;
}
const isUnread = (n) => !S.user.newsRead[n.id] && !n.moodleRead && !n.sourceRead;
// Every alert: Moodle (course posts + notifications) and university Gmail (2026-11-10), newest first.
const allNews = () => [...S.moodle.news, ...(S.mail || []), ...(S.user.library?.news || []), ...lshNews(), ...fbNews()].sort((a, b) => b.time - a.time);
// Feedback friends send from the משוב circle (docs/feedback.md). Only the owner's app loads it; there it joins the alerts.
let fbItems = [];
const fbNews = () => (S.isOwner ? fbItems.map((f) => ({ id: `fb-${f.id}`, fid: f.id, source: 'feedback', courseId: null, subject: `משוב מאת ${f.name || 'מישהו באפליקציה'}`, message: f.text, author: '', time: f.at, pinned: false })) : []);
async function fbLoad() {
  if (!S?.isOwner) { fbItems = []; return false; }
  try {
    const items = (await api('GET', '/api/feedback')).items || [];
    const changed = items.map((f) => f.id).join() !== fbItems.map((f) => f.id).join();
    fbItems = items;
    return changed;
  } catch { return false; }
}
const FB_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5.25h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4.25 3v-3H5.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/><path d="M8 9.75h8M8 13h5"/></svg>';
const MAIL_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.75" y="5.75" width="16.5" height="12.5" rx="2.5"/><path d="M4.5 7.5l7.5 5.5 7.5-5.5"/></svg>';
// The small source mark on each alert: Moodle (orange "M") or Gmail (red envelope).
const srcMark = (n) => (n.source === 'library'
  ? '<span class="src-mark src-lib" title="הספרייה"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 3.5v9M7 5v7.5M10 3.5v9M12.4 5.2l1.4 7.1" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/></svg><span class="sr">הספרייה</span></span>'
  : n.source === 'gmail'
  ? '<span class="src-mark src-gmail" title="Gmail"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4.5h12v7.5H2z" fill="#fff"/><path d="M2 4.5l6 4.5 6-4.5" fill="none" stroke="#EA4335" stroke-width="1.6" stroke-linejoin="round"/></svg><span class="sr">Gmail</span></span>'
  : n.source === 'feedback' ? ''
  : '<span class="src-mark src-moodle" title="Moodle" aria-hidden="true">M</span>');
const srcIcon = (n, def) => (n.source === 'gmail' ? MAIL_IC : n.source === 'library' ? LIB_IC : n.source === 'feedback' ? FB_IC : def);
const srcWord = (n) => (n.source === 'library' ? 'הספרייה' : n.source === 'gmail' ? 'Gmail' : n.source === 'feedback' ? 'משוב' : n.source === 'notification' ? 'התראה' : 'הודעת קורס');
// Where an alert came from, for the one-line rows (Today's card, the Mac panel).
const srcLabel = (n) => (n.courseId ? cname(n.courseId) : n.source === 'gmail' ? n.author || 'Gmail' : n.source === 'library' ? 'הספרייה' : n.source === 'feedback' ? 'משוב' : 'התראה');
// What an alert says, in the list itself (2026-11-16): the start of its text on one line; nothing when it only repeats the title.
const newsPreview = (n) => {
  const t = String(n.message || '').replace(/\s+/g, ' ').trim();
  return t && t !== String(n.subject || '').trim() ? t.slice(0, 220) : '';
};
// Longer text to read: escaped, with web addresses as links.
const prose = (t) => String(t).split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/).map((part, i) => (i % 2 ? `<a href="${esc(part)}" target="_blank" rel="noopener noreferrer" dir="ltr">${esc(part)}</a>` : tx(part))).join('');
// Open deadlines. `hidden` ("הסתרה מהתכנית") only keeps a task out of the study plan; its deadline still counts (2026-11-10).
const openTasks = () => S.tasks.filter((t) => !t.done && t.due > now() && !course(t.courseId)?.hidden);

function taskState(t) {
  if (t.done) return { cls: 'ok', label: 'הושלם' };
  if (t.due && t.due < now()) return { cls: 'bad', label: 'עבר המועד' };
  const st = S.plan.status[t.id];
  if (!st) return { cls: '', label: '' };
  return { 'on-track': { cls: 'ok', label: '' }, tight: { cls: 'warn', label: 'צפוף' }, 'at-risk': { cls: 'bad', label: 'צריך עוד זמן' } }[st.state] || { cls: '', label: '' };
}

function lecturersDatalist() {
  const all = [...new Set(S.courses.flatMap((c) => c.contacts || []))];
  return `<datalist id="lecturers">${all.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>`;
}
function courseOptions(selected, allowNone = true) {
  return `${allowNone ? '<option value="">ללא קורס</option>' : ''}${courses().map((c) => `<option value="${c.id}" ${String(c.id) === String(selected) ? 'selected' : ''}>${esc(c.fullname)}</option>`).join('')}`;
}

function weekStartOf(ms) {
  const ws = Number(S.user.settings.weekStart) || 0;
  let d = sod(ms);
  while (new Date(d).getDay() !== ws) d = addDays(d, -1);
  return d;
}

// Tiny, safe markdown: headings, bold, italic, code, lists, links.
function md(src) {
  const inline = (s) => esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
    .replace(/(^|[^*])\*([^*]+)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = [];
  let list = null;
  for (const line of String(src || '').split('\n')) {
    const h = /^(#{1,3})\s+(.*)$/.exec(line);
    const li = /^\s*[-*]\s+(.*)$/.exec(line) || /^\s*\d+\.\s+(.*)$/.exec(line);
    if (li) { if (!list) { list = []; } list.push(`<li dir="auto">${inline(li[1])}</li>`); continue; }
    if (list) { out.push(`<ul>${list.join('')}</ul>`); list = null; }
    if (h) out.push(`<h${h[1].length + 1} dir="auto">${inline(h[2])}</h${h[1].length + 1}>`);
    else if (line.trim()) out.push(`<p dir="auto">${inline(line)}</p>`);
  }
  if (list) out.push(`<ul>${list.join('')}</ul>`);
  return out.join('') || '<p class="muted">עוד לא נכתב כאן כלום.</p>';
}

// ---------- modal ----------
let modalHandlers = null;
let modalOpener = null;
function openModal({ title, body, submit = 'שמירה', onSubmit, danger, wide = false, skin = 'graphite' }) {
  const m = $('#modal');
  modalOpener = document.activeElement;
  m.innerHTML = `<form class="box skin-${skin}${wide ? ' wide' : ''}" novalidate role="dialog" aria-modal="true" aria-labelledby="modalTitle">
    <div class="sh-grab" aria-hidden="true"></div>
    <header class="mh gloss skin-${skin}"><h2 id="modalTitle"><span dir="auto">${tx(title)}</span></h2><button type="button" class="sh-close" data-modal="cancel" aria-label="סגירה">${IC3.close}</button></header>
    <div class="mb">${body}</div>
    <div class="actions">${danger ? `<button type="button" class="btn danger start" data-modal="danger">${esc(danger.label)}</button>` : ''}
      ${onSubmit ? `<button type="button" class="btn ghost" data-modal="cancel">ביטול</button><button class="btn primary">${esc(submit)}</button>` : '<button type="button" class="btn" data-modal="cancel">סגירה</button>'}</div></form>`;
  m.hidden = false;
  m.classList.remove('modal-in'); void m.offsetWidth; m.classList.add('modal-in');
  modalHandlers = { onSubmit, danger };
  // Focus the first field, else a button that does nothing drastic (so Enter on open never signs out or deletes).
  setTimeout(() => (m.querySelector('.mb input:not([type=hidden]),.mb select,.mb textarea') || m.querySelector('.btn:not(.danger)') || m.querySelector('.btn'))?.focus(), 0);
  return m.querySelector('form');
}
function closeModal() {
  $('#modal').hidden = true; $('#modal').innerHTML = ''; modalHandlers = null;
  if (modalOpener?.isConnected) modalOpener.focus();
  modalOpener = null;
}
$('#modal').addEventListener('click', async (e) => {
  if (e.target.id === 'modal') return closeModal();
  const b = e.target.closest('[data-modal]');
  if (!b) return;
  if (b.dataset.modal === 'cancel') closeModal();
  if (b.dataset.modal === 'danger' && modalHandlers?.danger) { await modalHandlers.danger.onClick(); closeModal(); }
});
$('#modal').addEventListener('change', (e) => {
  if (!e.target.matches('[data-nodue]')) return;
  const due = e.target.form?.elements.due;
  if (due) due.disabled = e.target.checked;
});
$('#modal').addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  e.target.querySelectorAll('input[type=checkbox][name]').forEach((c) => { data[c.name] = c.checked; });
  const keep = await modalHandlers?.onSubmit?.(data, e.target);
  if (keep !== false) closeModal();
});
document.addEventListener('keydown', (e) => {
  if ($('#modal').hidden) return;
  if (e.key === 'Escape') closeModal();
  if (e.key === 'Tab') { // keep focus inside the dialog
    const f = [...$('#modal').querySelectorAll('button, input, select, textarea, a[href]')].filter((x) => !x.disabled && x.offsetParent);
    if (!f.length) return;
    if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
    else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
  }
});

// ---------- views ----------

function onboarding() {
  return `<section class="hero" aria-labelledby="heroH">
    <span class="hero-stack" aria-hidden="true"><i class="gloss skin-ember"></i><i class="gloss skin-lagoon"></i><i class="gloss skin-indigo"><span class="k-ic">${GLYPH.lecture}</span></i></span>
    <div class="hero-text"><h1 id="heroH">כל הסמסטר, במקום אחד</h1>
    <p>מחברים את ה־Moodle של האוניברסיטה ומקבלים מערכת שעות עם מרצים וכיתות, תכנית יומית לשיעורי הבית, הכנה למבחנים, חומרי לימוד והודעות.</p>
    <div class="row"><a class="btn primary" href="#/settings">חיבור ל־Moodle</a><button class="btn" data-action="demo">ניסיון עם נתוני הדגמה</button></div></div>
  </section>
  <ul class="group hero-list">
    <li class="set-row"><span class="set-ic skin-indigo">${GLYPH.lecture}</span><span class="set-l"><b>מערכת שעות</b><span>שיעורים, מרצים וכיתות, מה־Moodle או ידנית</span></span></li>
    <li class="set-row"><span class="set-ic skin-lagoon">${GLYPH.study}</span><span class="set-l"><b>שיעורי בית</b><span>תכנית יומית שמתעדכנת לבד לפי המועדים</span></span></li>
    <li class="set-row"><span class="set-ic skin-ember">${GLYPH.exam}</span><span class="set-l"><b>מבחנים</b><span>הכנה שמתפזרת על השבועות שלפני כל מבחן</span></span></li>
  </ul>`;
}

// ===== Today: "ציר", the day as one living line =====
// Board (now card) → day ticker → the spine: capsule height ∝ duration, past dimmed, the current capsule fills,
// free time drawn as a dashed spine. Signature: the gap offer (free time → a one-tap homework session).
// The focus session lives only on this device (localStorage 'mo-focus'); "עשיתי" logs its minutes through the existing API.

const FOCUS_KEY = 'mo-focus';
function loadFocus() {
  try {
    const f = JSON.parse(localStorage.getItem(FOCUS_KEY) || 'null');
    if (!f || !f.start || !f.end || f.end < now() - 12 * 3600_000) return null;
    return f;
  } catch { return null; }
}
function saveFocus(f) { try { if (f) localStorage.setItem(FOCUS_KEY, JSON.stringify(f)); else localStorage.removeItem(FOCUS_KEY); } catch { /* private mode */ } }

function availOf(d0) {
  const a = S.user.settings.availability?.[new Date(d0).getDay()];
  if (!a) return null;
  const hm = (s) => { const [h, m] = String(s).split(':').map(Number); const d = new Date(d0); d.setHours(h, m || 0, 0, 0); return d.getTime(); };
  return { start: hm(a.start), end: hm(a.end) };
}
// Deleting one week of a weekly item, or all of them (spec: "רק השבוע" / "כל השבועות").
function askWeeks(p, occ) {
  openModal({ title: 'למחוק?', skin: 'indigo', submit: 'רק השבוע',
    body: `<p class="sch-confirm"><span dir="auto">${esc(p.title)}</span> חוזר כל שבוע. למחוק רק את ${esc(dayWord(new Date(`${occ}T12:00`).getTime()))}, או את כל השבועות?</p>`,
    onSubmit: () => { mutate('PUT', `/api/dayPlans/${p.id}`, { skip: occ }, 'נמחק השבוע'); },
    danger: { label: 'כל השבועות', onClick: () => mutate('DELETE', `/api/dayPlans/${p.id}`, undefined, 'נמחק מכל השבועות') } });
}
// My own items as dated occurrences (owner, 2026-12-02): a weekly one (`weekly`) repeats every 7 days from its first
// occurrence at the same local time, minus `skip`; `doneOn` marks single weeks. The server twin is lib/dayplans.js.
function planOccurrences(d0, d1) {
  const out = [];
  for (const p of S.user.dayPlans || []) {
    if (!p.weekly) { if (p.end > d0 && p.start < d1) out.push({ ...p, occ: null, done: !!p.done }); continue; }
    const a = new Date(p.start);
    const b = new Date(p.end);
    const spanDays = Math.round((sod(p.end) - sod(p.start)) / DAY);
    const d = new Date(sod(p.start));
    if (d0 - 8 * DAY > p.start) d.setDate(d.getDate() + Math.floor((d0 - p.start) / (7 * DAY) - 1) * 7);
    for (let n = 0; n < 1000; n++, d.setDate(d.getDate() + 7)) {
      const st = new Date(d); st.setHours(a.getHours(), a.getMinutes(), 0, 0);
      if (st.getTime() >= d1) break;
      const en = new Date(d); en.setDate(en.getDate() + spanDays); en.setHours(b.getHours(), b.getMinutes(), 0, 0);
      const occ = ymd(d.getTime());
      if (en.getTime() <= d0 || (p.skip || []).includes(occ)) continue;
      out.push({ ...p, start: st.getTime(), end: en.getTime(), occ, done: (p.doneOn || []).includes(occ) });
    }
  }
  return out;
}
// Planned study for the counts (week KPIs, homework summary, per-course hours): the planner's sessions plus my own
// sessions placed for a homework or an exam, so a paused planner does not read 0 (review fix, 2026-12-02).
function studyIn(from, to) {
  const own = planOccurrences(from, to).filter((p) => p.kind && p.start >= from && p.start < to).map((p) => ({
    start: p.start, end: p.end, refId: p.refId, courseId: p.courseId, title: p.title, own: true,
    kind: p.kind === 'exam' ? 'exam' : S.tasks.find((k) => String(k.id) === String(p.refId))?.kind || 'assign',
  }));
  return [...S.plan.sessions.filter((x) => x.start >= from && x.start < to), ...own].sort((a, b) => a.start - b.start);
}
// Exams are busy for their whole length (the planner's 180 minutes by default), though the week draws a short marker.
const examBusy = (d) => (S.user.exams || []).map((e) => ({ start: e.date, end: e.date + (e.durationMin || 180) * 60000, _t: 'exam' }))
  .filter((e) => e.start < addDays(d, 1) && e.end > d);
function dayItems(d0, classes, { study = true } = {}) {
  const d1 = addDays(d0, 1);
  const items = [
    ...classes.filter((c) => c.start >= d0 && c.start < d1).map((c) => ({ ...c, _t: 'class' })),
    ...(study ? S.plan.sessions.filter((s) => s.start >= d0 && s.start < d1).map((s) => ({ ...s, _t: 'study' })) : []),
    ...planOccurrences(d0, d1).filter((p) => p.start >= d0 && p.start < d1).map((p) => ({ ...p, _t: 'mine' })),
    // library study rooms (wanted or booked): drawn like my own items, opened as a library sheet
    ...(S.library?.blocks || []).filter((p) => p.start >= d0 && p.start < d1).map((p) => ({ ...p, _t: 'mine' })),
  ];
  const f = loadFocus();
  if (f && f.start >= d0 && f.start < d1) items.push({ ...f, _t: 'focus' });
  return items.sort((a, b) => a.start - b.start);
}
const itemKey = (x) => `${x._t}-${x.start}-${x._t === 'mine' ? `${x.id}@${x.occ || ''}` : x.refId || x.entryId || x.courseId || ''}`;
// Course colour; my own items without a course take the accent.
const istyle = (x) => (x._t === 'mine' && !course(x.courseId) ? '--c:var(--acc)' : cstyle(x.courseId, x.color));
const isStudy = (x) => x._t === 'study' || x._t === 'focus';

// What to suggest for free time: a task that needs more time than planned, else whatever the plan does next.
function suggestion() {
  const t = now();
  const risky = openTasks().filter((k) => S.plan.status[k.id]?.state === 'at-risk').sort((a, b) => a.due - b.due)[0];
  if (risky) return { kind: risky.kind, refId: risky.id, title: risky.title, courseId: risky.courseId, task: risky };
  const next = S.plan.sessions.filter((s) => s.start > t && s.kind !== 'review').sort((a, b) => a.start - b.start)[0];
  if (next) {
    if (next.kind === 'exam') { const e = S.user.exams.find((x) => x.id === next.refId); if (e) return { kind: 'exam', refId: e.id, title: next.title, courseId: next.courseId, exam: e }; }
    const k = S.tasks.find((x) => x.id === next.refId);
    if (k) return { kind: k.kind, refId: k.id, title: k.title, courseId: k.courseId, task: k };
  }
  const k = openTasks().sort((a, b) => a.due - b.due)[0];
  return k ? { kind: k.kind, refId: k.id, title: k.title, courseId: k.courseId, task: k } : null;
}

// ---- glyphs inside the capsules (self-drawn) ----
const GLYPH = {
  lecture: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="10.5" rx="2.5"/><path d="M12 15.5v3.5M8.75 19h6.5"/></svg>',
  tutorial: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 18.5l.9-3.6 9.2-9.2a2 2 0 0 1 2.8 2.8l-9.2 9.2z"/></svg>',
  lab: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 4.5h5M10.5 4.5V9.5l-4.6 8.2A1.5 1.5 0 0 0 7.2 20h9.6a1.5 1.5 0 0 0 1.3-2.3L13.5 9.5V4.5"/></svg>',
  study: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7c-2-1.6-4.5-1.9-7.25-1.6v12.4c2.75-.3 5.25 0 7.25 1.6 2-1.6 4.5-1.9 7.25-1.6V5.4C16.5 5.1 14 5.4 12 7zM12 7v12.4"/></svg>',
  exam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20V4.5M7 5h10l-2 3.75L17 12.5H7"/></svg>',
  moodle: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4.5" y="5.5" width="15" height="14" rx="3.5"/><path d="M4.5 10h15"/></svg>',
  mine: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="5.5" width="13" height="13" rx="4"/></svg>',
  mineDone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5.5" y="5.5" width="13" height="13" rx="4"/><path d="M9 12.25l2.1 2.1L15.25 10"/></svg>',
};
function glyphOf(x) {
  if (x._t === 'class') return x.source === 'moodle' ? GLYPH.moodle : GLYPH[x.type] || GLYPH.lecture;
  if (x._t === 'mine') return x.lib ? LIB_GLYPH : x.done ? GLYPH.mineDone : GLYPH.mine;
  return x.kind === 'exam' || x.kind === 'review' ? GLYPH.exam : GLYPH.study;
}
const IC3 = {
  close: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>',
  plus: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg>',
  person: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.75a7 7 0 0 1 14 0"/></svg>',
  pin: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5s6.25-5.4 6.25-10.25a6.25 6.25 0 0 0-12.5 0C5.75 15.1 12 20.5 12 20.5z"/><circle cx="12" cy="10.25" r="2.25"/></svg>',
  clock: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.25"/><path d="M12 7.5V12l3 2"/></svg>',
  book: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7c-2-1.6-4.5-1.9-7.25-1.6v12.4c2.75-.3 5.25 0 7.25 1.6 2-1.6 4.5-1.9 7.25-1.6V5.4C16.5 5.1 14 5.4 12 7zM12 7v12.4"/></svg>',
  flag: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20V4.5M7 5h10l-2 3.75L17 12.5H7"/></svg>',
  stack: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5l8 4-8 4-8-4z"/><path d="M4 12.5l8 4 8-4M4 16.5l8 4 8-4"/></svg>',
  done: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>',
  chevL: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>',
  grip: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg>',
  tack: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4.5h6M10 4.5v5.25L7 13.5h10l-3-3.75V4.5M12 13.5v6"/></svg>',
};

function itemTitle(x) { return x._t === 'class' ? chgPre(x) + (x.title || course(x.courseId)?.fullname || 'שיעור') : x.title; }
// A one-off change to a class (cancelled, moved, extra; lib/classchanges.js) leads its title on every screen.
function chgPre(x) { return x._t === 'class' && x.change && x.change.type !== 'info' ? `${x.change.label} · ` : ''; }
function typeWord(x) {
  if (x._t === 'class') return x.source === 'moodle' ? 'מהיומן של Moodle' : TYPE_LABEL[x.type] || 'שיעור';
  if (x._t === 'focus') return 'מפגש עבודה';
  if (x._t === 'mine') return x.lib ? x.state || 'חדר לימוד' : x.done ? 'בוצע' : 'תכנון שלי';
  return KIND_LABEL[x.kind] || 'לימוד';
}
// One secondary line per capsule: where (class) or what kind (study), plus the length.
function itemSub(x) {
  const len = dur((x.end - x.start) / 60000);
  if (x._t === 'class') return [x.location ? `<span dir="auto">${esc(x.location)}</span>` : esc(typeWord(x)), len].join(' · ');
  if (x._t === 'focus') return ['מפגש עבודה', len].join(' · ');
  if (x._t === 'mine') return [course(x.courseId) ? `<span dir="auto">${esc(cname(x.courseId))}</span>` : esc(typeWord(x)), len, course(x.courseId) && x.done ? 'בוצע' : ''].filter(Boolean).join(' · ');
  return [esc(KIND_LABEL[x.kind] || 'לימוד'), len].join(' · ');
}

// The board's state machine (pure; the minute ticker re-runs it).
function nowState(l) {
  const t = now();
  const cur = l.items.filter((x) => !x.cancelled && x.start <= t && x.end > t).sort((a, b) => (a._t === 'class' ? -1 : 1) - (b._t === 'class' ? -1 : 1))[0];
  const later = l.upcoming.find((x) => !x.cancelled && x.start >= l.d1);
  if (cur) return { kind: 'now', key: `now-${itemKey(cur)}`, item: cur, p: (t - cur.start) / Math.max(60000, cur.end - cur.start), left: cur.end - t };
  const nextToday = l.items.find((x) => !x.cancelled && x.start > t);
  if (nextToday) return { kind: 'wait', key: `wait-${itemKey(nextToday)}`, item: nextToday, left: nextToday.start - t };
  const due = l.dueTonight.find((k) => k.due > t);
  if (due) return { kind: 'due', key: `due-${due.id}`, item: due, left: due.due - t };
  if (!later) return { kind: 'off', key: 'off', item: null, left: 0 };
  return { kind: l.items.some((x) => x._t === 'class') ? 'later' : 'off', key: `later-${later.start}`, item: later, left: later.start - t };
}
function countParts(ms) {
  const m = Math.max(1, Math.ceil(ms / 60000));
  return m < 60 ? { num: String(m), unit: 'דק׳', sr: `${m} דקות` } : { num: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, unit: 'שעות', sr: dur(m) };
}
// Digit roll (Revolut, research §1.6): each digit is a 0–9 strip moved with translateY(-n·1em); the least significant digit
// leads (25ms stagger); unchanged digits don't move; tabular figures keep the width still. Screen readers get an .sr twin.
const STRIP = `<span class="rs">${[...'0123456789'].map((d) => `<span>${d}</span>`).join('')}</span>`;
function roll(str, fromZero = false) {
  const chars = [...String(str)];
  let k = chars.filter((c) => /\d/.test(c)).length;
  return `<span class="roll" aria-hidden="true" data-v="${esc(str)}">${chars.map((c) => (/\d/.test(c)
    ? `<span class="rd" style="--i:${--k};--d:${fromZero ? 0 : c}" data-to="${c}">${STRIP}</span>` : `<span class="rp">${esc(c)}</span>`)).join('')}</span>`;
}
function rollIn(root = document) { // after insertion: strips rendered at 0 roll to their digit
  const els = [...root.querySelectorAll('.rd[data-to]')].filter((e) => e.style.getPropertyValue('--d') !== e.dataset.to);
  if (els.length) requestAnimationFrame(() => requestAnimationFrame(() => els.forEach((e) => e.style.setProperty('--d', e.dataset.to))));
}
function rollTo(el, str) {
  str = String(str);
  if (!el || el.dataset.v === str) return;
  const a = [...el.dataset.v];
  const b = [...str];
  if (a.length !== b.length || a.some((c, i) => /\d/.test(c) !== /\d/.test(b[i]))) { el.outerHTML = roll(str, !REDUCED()); rollIn(); return; }
  el.dataset.v = str;
  const ds = b.filter((c) => /\d/.test(c));
  el.querySelectorAll('.rd').forEach((r, i) => { r.dataset.to = ds[i]; r.style.setProperty('--d', ds[i]); });
}

// ===== the wallet: a swipeable deck of satin gradient cards (now/next class · next deadline · next exam) =====
// Signature: swiping the deck relights the page. The soft wallpaper behind it blends from one card's hue into the next
// with the finger, and the accent of the page follows the card that settles (opacity / transform only).
const SKINS = ['indigo', 'lagoon', 'ember', 'graphite'];
function dueParts(ms) {
  const diff = ms - now();
  if (diff < 3600_000) { const m = Math.max(1, Math.ceil(diff / 60000)); return { num: String(m), unit: 'דק׳', sr: `${m} דקות` }; }
  if (diff < DAY) { const m = Math.ceil(diff / 60000); return { num: `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`, unit: 'שעות', sr: dur(m) }; }
  const d = Math.max(1, Math.round((sod(ms) - sod(now())) / DAY));
  return { num: String(d), unit: d === 1 ? 'יום' : 'ימים', sr: d === 1 ? 'יום אחד' : `${d} ימים` };
}
function dayWord(ms) {
  const d = Math.round((sod(ms) - sod(now())) / DAY);
  return d === 0 ? 'היום' : d === 1 ? 'מחר' : `יום ${DAYS[new Date(ms).getDay()]}`;
}
const nextTask = () => openTasks().sort((a, b) => a.due - b.due)[0] || null;
const nextExam = () => [...S.user.exams].filter((e) => e.date > now() && !course(e.courseId)?.hidden).sort((a, b) => a.date - b.date)[0] || null;
const pct = (a, b) => Math.max(0, Math.min(1, b > 0 ? a / b : 0)).toFixed(3);

function kcard(c, i, enter) {
  const n = c.num;
  return `<button type="button" class="kcard gloss skin-${c.skin}" id="kc${i}" data-i="${i}" data-skin="${c.skin}" ${c.action}>
    
    <span class="k-top"><span class="k-label">${c.label}</span><span class="k-ic" aria-hidden="true">${c.glyph}</span></span>
    <span class="k-title" dir="auto">${c.title}</span>
    <span class="k-mid">${n ? `<span class="k-num"><span class="sr">${n.sr}</span>${roll(n.num, enter)}<span class="k-unit" aria-hidden="true">${n.unit}</span></span>` : ''}${c.cap ? `<span class="k-cap">${c.cap}</span>` : ''}</span>
    <span class="k-foot">${c.p != null ? `<span class="k-bar" aria-hidden="true"><i style="--p:${c.p}"></i></span>` : ''}<span class="k-meta">${c.meta || ''}</span></span>
  </button>`;
}
function classCardData(st) {
  let x = st.item;
  let kind = st.kind;
  if (kind === 'due') { x = live.upcoming.find((y) => !y.cancelled && y.start >= live.d1) || null; kind = x ? 'later' : 'off'; }
  const where = (y) => (y._t === 'class' && y.location ? `<span dir="auto">${esc(y.location)}</span>` : esc(cname(y.courseId) || ''));
  const base = { skin: 'indigo', glyph: x ? glyphOf(x) : GLYPH.lecture, dots: 'שיעור' };
  if (x && (kind === 'now' || kind === 'wait')) {
    const isNow = kind === 'now';
    const c = countParts(st.left);
    spineMap.set(itemKey(x), x);
    return { ...base, action: `data-action="openItem" data-k="${esc(itemKey(x))}"`, label: `${isNow ? 'עכשיו' : 'הבא בתור'} · ${esc(typeWord(x))}`,
      title: tx(x._t === 'class' ? chgPre(x) + (course(x.courseId)?.fullname || itemTitle(x)) : itemTitle(x)),
      num: { ...c, sr: `${isNow ? 'נשארו' : 'מתחיל בעוד'} ${c.sr}` }, cap: isNow ? 'נשארו' : 'עד ההתחלה',
      meta: [where(x), isNow ? `עד ${t1(fmtTime(x.end))}` : trMs(x.start, x.end)].filter(Boolean).join(' · '), p: isNow ? st.p.toFixed(3) : null, live: isNow };
  }
  if (x) {
    spineMap.set(itemKey(x), x);
    return { ...base, action: `data-action="openItem" data-k="${esc(itemKey(x))}"`, label: `${st.kind === 'off' ? 'יום פנוי' : 'אין עוד שיעורים היום'} · הבא`,
      title: tx(course(x.courseId)?.fullname || itemTitle(x)), num: { num: fmtTime(x.start), unit: '', sr: fmtTime(x.start) }, cap: dayWord(x.start),
      meta: [where(x), esc(typeWord(x))].filter(Boolean).join(' · ') };
  }
  return { ...base, action: 'data-action="go" data-href="#/planner"', label: 'יום פנוי', title: 'אין שיעורים היום', cap: 'זמן טוב להתקדם במשימות', meta: '' };
}
function taskCardData(k) {
  const s = taskState(k);
  const bad = s.cls === 'bad' || s.cls === 'warn';
  const n = dueParts(k.due);
  return { skin: 'lagoon', glyph: GLYPH.study, dots: 'הגשה', action: `data-action="openTask" data-id="${esc(k.id)}"`,
    label: `ההגשה הבאה${bad ? ` · <b class="k-warn">${s.label}</b>` : cname(k.courseId) ? ` · <span dir="auto">${esc(cname(k.courseId))}</span>` : ''}`,
    title: tx(k.title), num: { ...n, sr: `בעוד ${n.sr}` }, cap: `${dayWord(k.due)} ${t1(fmtTime(k.due))}`,
    meta: `נעשו ${k.doneMin ? dur(k.doneMin) : '0'} מתוך ${dur(k.estimateMin || 0)}`, p: pct(k.doneMin || 0, k.estimateMin || 0) };
}
function examCardData(e) {
  const d = Math.max(0, Math.round((sod(e.date) - sod(now())) / DAY));
  const prep = (e.prepHours ?? 10) * 60;
  return { skin: 'ember', glyph: GLYPH.exam, dots: 'מבחן', action: `data-action="openExam" data-id="${esc(e.id)}"`,
    label: `מבחן${cname(e.courseId) ? ` · <span dir="auto">${esc(cname(e.courseId))}</span>` : ''}`, title: tx(e.title || 'מבחן'),
    num: { num: String(d), unit: d === 1 ? 'יום' : 'ימים', sr: `בעוד ${d === 1 ? 'יום אחד' : `${d} ימים`}` }, cap: `${esc(fmtDay(e.date))} · ${t1(fmtTime(e.date))}`,
    meta: prep > 0 ? `הכנה ${e.doneMin ? dur(e.doneMin) : '0'} מתוך ${dur(prep)}${e.location ? ` · <span dir="auto">${esc(e.location)}</span>` : ''}` : (e.location ? `<span dir="auto">${esc(e.location)}</span>` : ''),
    p: prep > 0 ? pct(e.doneMin || 0, prep) : null };
}
function deckHtml(st, enter) {
  const k = nextTask();
  const e = nextExam();
  const cards = [classCardData(st), k && taskCardData(k), e && examCardData(e)].filter(Boolean);
  live.cards = cards.length;
  const idx = Math.min(ui.deckIdx || 0, cards.length - 1);
  return `<section class="deck" aria-roledescription="קרוסלה" aria-label="הכרטיסים שלך" style="--n:${cards.length}">
    <div class="deck-track" id="deck" data-idx="${idx}">${cards.map((c, i) => kcard(c, i, enter)).join('')}</div>
    ${cards.length > 1 ? `<div class="deck-dots" role="group" aria-label="מעבר בין הכרטיסים">${cards.map((c, i) => `<button type="button" class="dot" data-action="deckGo" data-i="${i}" aria-label="כרטיס ${i + 1} מתוך ${cards.length}: ${c.dots}" ${i === idx ? 'aria-current="true"' : ''}><i></i></button>`).join('')}</div>` : ''}
  </section>`;
}

// The wallpaper (index.html #wall): four pre-rendered hue layers; only their opacity changes (research §6).
function setWall(weights) {
  const wall = $('#wall');
  if (!wall) return;
  SKINS.forEach((s, i) => { const w = weights[s] || 0; wall.children[i].style.opacity = w.toFixed(3); });
}
function setSkin(skin) {
  if (document.body.dataset.skin !== skin) document.body.dataset.skin = skin;
}
let deckAbort = null;
function initDeck() {
  deckAbort?.abort();
  const track = $('#deck');
  if (!track) return;
  deckAbort = new AbortController();
  const cards = [...track.children];
  const skins = cards.map((c) => c.dataset.skin);
  const dots = [...document.querySelectorAll('.deck-dots .dot')];
  const step = () => (cards[1] ? Math.abs(cards[1].offsetLeft - cards[0].offsetLeft) : 1);
  let last = -1;
  const update = () => {
    // Snap targets: the last card can only reach the end edge, so map the scroll offset piecewise onto card indices.
    const max = track.scrollWidth - track.clientWidth;
    const tg = cards.map((_, i) => Math.min(i * step(), max));
    const pos = Math.abs(track.scrollLeft);
    let f = cards.length - 1;
    for (let k = 0; k < tg.length - 1; k++) if (pos <= tg[k + 1]) { f = k + (tg[k + 1] > tg[k] ? (pos - tg[k]) / (tg[k + 1] - tg[k]) : 1); break; }
    f = Math.max(0, Math.min(cards.length - 1, f));
    const idx = Math.round(f);
    if (!REDUCED()) {
      const w = {};
      skins.forEach((s, i) => { w[s] = (w[s] || 0) + Math.max(0, 1 - Math.abs(f - i)); });
      setWall(w);
      cards.forEach((c, i) => {
        const d = Math.max(-1.4, Math.min(1.4, f - i));
        c.style.setProperty('--k', Math.min(1, Math.abs(d)).toFixed(3)); // side cards recede
      });
    }
    if (idx !== last) {
      last = idx;
      ui.deckIdx = idx;
      setSkin(skins[idx]);
      if (REDUCED()) setWall({ [skins[idx]]: 1 });
      dots.forEach((d, i) => { if (i === idx) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
      cards.forEach((c, i) => c.classList.toggle('on', i === idx));
    }
  };
  let raf = 0;
  let settle = 0;
  track.addEventListener('scroll', () => {
    cancelAnimationFrame(raf); raf = requestAnimationFrame(update);
    clearTimeout(settle); settle = setTimeout(update, 120); // the last frame of a fling can land before the final position
  }, { passive: true, signal: deckAbort.signal });
  track.addEventListener('scrollend', update, { signal: deckAbort.signal });
  const idx = Number(track.dataset.idx) || 0;
  track.scrollLeft = -idx * step(); // RTL: scrollLeft runs negative
  update();
}
function deckGo(i) {
  const track = $('#deck');
  if (!track) return;
  const c = track.children[i];
  if (!c) return;
  track.scrollTo({ left: -Math.abs(c.offsetLeft - track.children[0].offsetLeft), behavior: REDUCED() ? 'instant' : 'smooth' });
}

// ---- the spine ----
// Structured capsules, compact for the Today tile: height ∝ duration (px/min), clamped so the tile stays calm.
const SP = { px: 0.55, min: 52, max: 104, gpx: 0.28, gmin: 38, gmax: 64 };
const capH = (min) => Math.round(Math.max(SP.min, Math.min(SP.max, min * SP.px)));
const gapH = (min) => Math.round(Math.max(SP.gmin, Math.min(SP.gmax, min * SP.gpx)));
let spineMap = new Map(); // key -> item, for taps
let motionFlags = {};      // { settle, lift, drop } for the next render only

function spineRow(x) {
  const t = now();
  const key = itemKey(x);
  spineMap.set(key, x);
  const isNow = x.start <= t && x.end > t;
  const past = x.end <= t;
  const late = x._t === 'study' && x.late;
  const p = isNow ? (t - x.start) / (x.end - x.start) : past ? 1 : 0;
  const cls = [`sp-${x._t}`, isNow ? 'now' : '', past ? 'past' : '', late ? 'late' : '', x._t === 'mine' && x.done ? 'done' : '', x._t === 'class' && x.source === 'moodle' ? 'moodle' : '', x.cancelled ? 'cx-off' : '', x.change && !x.cancelled ? 'cx-chg' : '',
    motionFlags.settle === key ? 'settle' : '', motionFlags.lift === key ? 'lift' : '', motionFlags.drop === key ? 'drop-in' : ''].filter(Boolean).join(' ');
  const h = capH((x.end - x.start) / 60000);
  const log = x._t === 'focus' && x.start <= t ? `<button type="button" class="sp-log" data-action="logFocus">${IC3.done}<span>עשיתי</span></button>` : '';
  return `<li class="sp-row ${cls}" style="--h:${h}px;${istyle(x)}" data-s="${x.start}" data-e="${x.end}" data-key="${esc(key)}">
    <button type="button" class="sp-hit" data-action="openItem" data-k="${esc(key)}">
      <span class="sp-time vt-time"><bdi dir="ltr">${fmtTime(x.start)}</bdi></span>
      <span class="sp-cap" aria-hidden="true"><span class="sp-fill" style="--p:${p.toFixed(3)}"></span><span class="sp-gl">${glyphOf(x)}</span></span>
      <span class="sp-text"><span class="sp-title vt-title" dir="auto">${tx(itemTitle(x))}</span><span class="sp-sub">${isNow && x._t !== 'focus' ? `<span class="live">עכשיו</span> · ` : ''}${itemSub(x)}</span></span>
    </button>${log}</li>`;
}
function freeMin(g, av) {
  const from = Math.max(g.start, now(), av ? av.start : -Infinity);
  const to = Math.min(g.end, av ? av.end : Infinity);
  return Math.max(0, Math.round((to - from) / 60000));
}
let offerGap = null; // the gap that carries the offer on Today
function gapRow(g, av, offer) {
  const t = now();
  const past = g.end <= t;
  const free = freeMin(g, av);
  const h = gapH((g.end - g.start) / 60000);
  const label = past || free < 15 ? '' : `${dur(free)} פנויות`;
  if (offer) {
    offerGap = { ...g, free, sug: offer };
    return `<li class="sp-row sp-gap offer${g.start <= t ? ' cur' : ''}" style="--h:${Math.max(h, 56)}px" data-s="${g.start}" data-e="${g.end}" data-gap>
      <span class="sp-time"><bdi dir="ltr">${fmtTime(g.start)}</bdi></span><span class="sp-cap" aria-hidden="true"></span>
      <button type="button" class="sp-offer" data-action="openOffer" aria-label="${esc(`${dur(free)} פנויות. להציע לעבוד על ${offer.title}?`)}">
        <span class="o-text"><span class="o-free" id="gapFree">${label}</span><span class="o-q" dir="auto">${tx(offer.title)}?</span></span>
        <span class="o-plus" aria-hidden="true">${IC3.plus}</span></button></li>`;
  }
  return `<li class="sp-row sp-gap${past ? ' past' : ''}" style="--h:${h}px" data-s="${g.start}" data-e="${g.end}" data-gap>
    <span class="sp-time">${past ? '' : `<bdi dir="ltr">${fmtTime(g.start)}</bdi>`}</span><span class="sp-cap" aria-hidden="true"></span>
    <span class="sp-gap-l">${label}</span></li>`;
}
// Builds the spine for one day. Today: leading gap from now, trailing gap to the end of study hours, one offer.
function spine(items, d0, { today = false } = {}) {
  const t = now();
  const av = availOf(d0);
  const segs = [];
  if (today && av) {
    const first = items[0]?.start ?? av.end;
    const from = Math.max(av.start, Math.floor(t / 300000) * 300000);
    if (first - from >= 20 * 60000) segs.push({ gap: true, start: from, end: first });
  }
  items.forEach((x, i) => {
    segs.push(x);
    const nx = items[i + 1];
    const end = Math.max(...items.slice(0, i + 1).map((y) => y.end));
    if (nx && nx.start - end >= 10 * 60000) segs.push({ gap: true, start: end, end: nx.start });
  });
  if (today && av && items.length) {
    const lastEnd = Math.max(...items.map((y) => y.end));
    if (av.end - Math.max(lastEnd, t) >= 20 * 60000) segs.push({ gap: true, start: lastEnd, end: av.end });
  }
  if (!segs.length) return '';
  const hasFocus = items.some((x) => x._t === 'focus' && x.end > t);
  let offered = !today || hasFocus;
  const sug = offered ? null : suggestion();
  if (!sug) offered = true;
  const rows = segs.map((s) => {
    if (!s.gap) return spineRow(s);
    const free = freeMin(s, av);
    const can = !offered && s.end > t && free >= 25;
    if (can) offered = true;
    return gapRow(s, av, can ? sug : null);
  }).join('');
  const showNow = today && t >= segs[0].start - 30 * 60000 && t <= segs[segs.length - 1].end + 30 * 60000;
  return `<div class="spine"><ol class="sp-list" role="list">${rows}</ol>${showNow ? `<div class="sp-now" id="spNow" aria-hidden="true"><span class="sp-now-t"><bdi dir="ltr">${fmtTime(t)}</bdi></span></div>` : ''}</div>`;
}
// The hairline now-line: position inside the item/gap that contains "now" (glides each minute).
function placeNow() {
  const line = $('#spNow');
  if (!line) return;
  const t = now();
  const rows = [...document.querySelectorAll('.sp-list > .sp-row')];
  if (!rows.length) return;
  let y;
  const row = rows.find((r) => Number(r.dataset.s) <= t && Number(r.dataset.e) > t);
  if (row) {
    const span = row.offsetHeight - (row.hasAttribute('data-gap') ? 0 : 8);
    y = row.offsetTop + ((t - Number(row.dataset.s)) / (Number(row.dataset.e) - Number(row.dataset.s))) * span;
  } else if (t < Number(rows[0].dataset.s)) y = rows[0].offsetTop;
  else { const last = rows[rows.length - 1]; y = last.offsetTop + last.offsetHeight; }
  line.style.transform = `translateY(${Math.round(y)}px)`;
  line.querySelector('bdi').textContent = fmtTime(t);
  line.classList.add('on');
  hideUnderNow(rows, y);
}
function hideUnderNow(rows, y) { // the now chip replaces a gutter time it would overlap
  rows.forEach((r) => r.querySelector('.sp-time')?.classList.toggle('under-now', Math.abs(r.offsetTop + 12 - y) < 22));
}

// The week ticker: א׳–ו׳ with a load capsule (hours of classes).
function ticker(ws, classes, sel, { link = false } = {}) {
  const today = sod(now());
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i)).filter((d, i) => i < 6 || classes.some((c) => c.start >= d && c.start < addDays(d, 1)));
  return { days, html: days.map((d, i) => {
    const evs = classes.filter((c) => c.start >= d && c.start < addDays(d, 1));
    const lbl = `יום ${DAYS[new Date(d).getDay()]}, ${F_DM.format(new Date(d))}${d === today ? ', היום' : ''}${evs.length ? `, ${evs.length === 1 ? 'שיעור אחד' : `${evs.length} שיעורים`}` : ', בלי שיעורים'}`;
    return `<${link ? 'a href="#/timetable"' : 'button type="button"'} class="tk${d === today ? ' today' : ''}${d < today ? ' before' : ''}" data-action="${link ? 'goDay' : 'pickDay'}" data-d="${d}" data-i="${i}" ${link ? '' : `aria-pressed="${d === sel}"`} aria-label="${esc(lbl)}">
      <span class="tk-d" aria-hidden="true">${DAYS_SHORT[new Date(d).getDay()]}</span><span class="tk-n" aria-hidden="true">${new Date(d).getDate()}</span>
      <span class="tk-dots" aria-hidden="true">${evs.slice(0, 4).map((c) => `<i style="${cstyle(c.courseId)}"></i>`).join('')}</span></${link ? 'a' : 'button'}>`;
  }).join('') };
}

const QA = {
  task: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5.5v13M5.5 12h13"/></svg>',
  tt: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.25" width="16" height="14.5" rx="3.5"/><path d="M4 10h16M8.5 3.5v3.5M15.5 3.5v3.5"/></svg>',
  exam: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 20.25V4.25M7 5h10.5l-2.25 3.75 2.25 3.75H7"/></svg>',
  sync: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12a7 7 0 0 1-12.2 4.7M5 12a7 7 0 0 1 12.2-4.7"/><path d="M17.5 3.75v3.75h-3.75M6.5 20.25V16.5h3.75"/></svg>',
  bell: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.75 16.25V11a5.25 5.25 0 0 1 10.5 0v5.25l1.5 1.75H5.25z"/><path d="M10 20.25a2.2 2.2 0 0 0 4 0"/></svg>',
};
// The circles under the cards on היום (owner, 2026-12-01: which ones and in what order, in Settings → עיגולים).
// user.settings.qa = { order: [keys], hidden: [keys] }; a circle added later lands where it is in QA_ITEMS.
const QA_DOTS = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5.5" cy="12" r="2.5"/><circle cx="12" cy="12" r="2.5"/><circle cx="18.5" cy="12" r="2.5"/></svg>';
// ניהול (the owner's admin panel, docs/admin.md): a small bar chart.
const ADM_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.75 19.25V12.5M9.5 19.25V8.5M14.25 19.25v-5M19 19.25V4.75"/><path d="M3.5 19.25h17"/></svg>';
// ---- הקלטות: TAU's Panopto, the lecture recordings (owner 2026-12-06, docs/recordings.md) ----
// Panopto signs people in through Moodle (one provider per academic year, "Moodle2026" for 2026/27). Login.aspx with
// that instance and AllowBounce=true goes straight to Moodle's Panopto SSO page, so a browser already signed in to
// Moodle lands in Panopto with no login screen; otherwise Moodle's own login comes first, then back. The Moodle token the
// app holds cannot do this (Moodle's autologin key is for the Moodle app only, tied to the IP that asked for it).
const PANOPTO = 'https://tau.cloud.panopto.eu';
const REC_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5.25" width="17" height="13.5" rx="3.75"/><path d="M10.25 9.35v5.3l4.4-2.65z" class="ic-fill"/></svg>';
const panoptoYear = () => { const d = new Date(now()); return d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; }; // the year turns in September
const panoptoUrl = (path = '/Panopto/Pages/Home.aspx') => `${PANOPTO}/Panopto/Pages/Auth/Login.aspx?${new URLSearchParams({ instance: `Moodle${panoptoYear()}`, ReturnUrl: path, AllowBounce: 'true' })}`;
// One course: Panopto's own search for the course's Moodle name (its folders are made from the Moodle course).
const panoptoCourseUrl = (c) => panoptoUrl(`/Panopto/Pages/Sessions/List.aspx?${new URLSearchParams({ query: String(c.fullname || c.shortname || '').trim() })}`);
function recSheet() {
  const list = visibleCourses().filter((c) => c.fullname || c.shortname);
  const rows = list.map((c) => `<li><a class="rec-row" href="${esc(panoptoCourseUrl(c))}" target="_blank" rel="noopener" style="${cstyle(c.id)}">
      <span class="rec-b" aria-hidden="true">${REC_IC}</span><span class="rec-n" dir="auto">${esc(c.fullname || c.shortname)}</span>
      <span class="rec-go" aria-hidden="true">${IC2.ext}</span><span class="sr"> (נפתח ב־Panopto)</span></a></li>`).join('');
  return sheetFrame({
    skin: 'indigo', glyph: REC_IC, kind: 'שרת הוידאו', title: 'הקלטות ההרצאות',
    sub: '<bdi>Panopto</bdi> · שרת הוידאו של אוניברסיטת תל אביב',
    actions: `<a class="btn primary wide" href="${esc(panoptoUrl())}" target="_blank" rel="noopener">כל ההקלטות ב־Panopto</a>`,
    body: `${rows ? `<section class="sy-sec"><h3 class="sy-h">לפי קורס</h3><ul class="sh-list rec-list">${rows}</ul></section>` : ''}
      <p class="sh-note">נכנסים דרך Moodle, בלי לבחור שנה ובלי מסך התחברות של Panopto. אם כבר נכנסת ל־Moodle בדפדפן, ההקלטות נפתחות מיד.${rows ? ' כל קורס פותח את החיפוש שלו ב־Panopto.' : ''}</p>`,
  });
}
const QA_ITEMS = [ // default order, right to left (the owner, 2026-12-01)
  { k: 'task', l: 'משימה', ic: () => QA.task, html: () => `<button type="button" data-action="addTask"><span class="qa-c">${QA.task}</span><span class="qa-l">משימה</span></button>` },
  { k: 'news', l: 'חדשות', ic: () => NEWS_IC, lab: true, html: () => `<a href="#/daily"><span class="qa-c">${NEWS_IC}${newsUnread() ? '<span class="qa-dot" aria-hidden="true"></span>' : ''}</span><span class="qa-l">חדשות${newsUnread() ? '<span class="sr"> (חדשות שלא נקראו)</span>' : ''}</span></a>` },
  { k: 'tt', l: 'מערכת', ic: () => QA.tt, html: () => `<a href="#/timetable"><span class="qa-c">${QA.tt}</span><span class="qa-l">מערכת</span></a>` },
  { k: 'library', l: 'ספרייה', ic: () => LIB_IC, html: () => `<a href="#/library"><span class="qa-c">${LIB_IC}</span><span class="qa-l">ספרייה</span></a>` },
  { k: 'progress', l: 'התקדמות', ic: () => PG_IC, html: () => pgCircle() },
  { k: 'career', l: 'קריירה', ic: () => CR_IC.qa, html: () => `<a href="#/career"><span class="qa-c">${CR_IC.qa}</span><span class="qa-l">קריירה</span></a>` },
  // after the first five (owner 2026-12-06: "not of the first 5 circles, keep them the default ones")
  { k: 'rec', l: 'שרת הוידאו', ic: () => REC_IC, html: () => `<button type="button" data-action="recordings"><span class="qa-c">${REC_IC}</span><span class="qa-l">שרת הוידאו</span></button>` },
  { k: 'sync', l: 'סנכרון', ic: () => QA.sync, html: () => `<button type="button" data-action="syncQa" id="qaSync"><span class="qa-c">${QA.sync}</span><span class="qa-l">${S.syncing ? 'מסנכרן…' : 'סנכרון'}</span></button>` },
  { k: 'study', l: 'מבחנים', ic: () => QA.exam, html: () => `<a href="#/study"><span class="qa-c">${QA.exam}</span><span class="qa-l">מבחנים</span></a>` },
  { k: 'feedback', l: 'משוב', ic: () => FB_IC, html: () => `<button type="button" data-action="feedback"><span class="qa-c">${FB_IC}${S.isOwner && fbNews().some(isUnread) ? '<span class="qa-dot" aria-hidden="true"></span>' : ''}</span><span class="qa-l">משוב</span></button>` },
  // The owner's admin panel (docs/admin.md) moved from here to Settings on the phone (owner 2026-12-05).
];
function qaAll() {
  const items = QA_ITEMS.filter((x) => (!x.lab || S.lab) && (!x.owner || S.isOwner));
  const saved = (S.user.settings.qa?.order || []).filter((k) => items.some((x) => x.k === k));
  const order = [...saved];
  items.forEach((x, i) => { if (x.owner && !order.includes(x.k)) { order.push(x.k); return; } // the owner's own circle starts last
    if (!order.includes(x.k)) { const after = items.slice(0, i).map((y) => y.k).filter((k) => order.includes(k)).at(-1); order.splice(after ? order.indexOf(after) + 1 : 0, 0, x.k); } });
  return order.map((k) => items.find((x) => x.k === k));
}
const qaHidden = () => new Set(S.user.settings.qa?.hidden || []);
const qaShown = () => { const h = qaHidden(); return qaAll().filter((x) => !h.has(x.k)); };
function qaSave(patch) {
  const qa = { order: qaAll().map((x) => x.k), hidden: [...qaHidden()], ...patch };
  S.user.settings.qa = qa;
  return api('PUT', '/api/settings', { qa }).catch((e) => { toast(e.message, true); refresh(); });
}

async function viewToday() {
  if (!S.connection) return onboarding();
  const d0 = sod(now());
  const d1 = addDays(d0, 1);
  const ws = weekStartOf(now());
  const { classes } = await api('GET', `/api/schedule?from=${Math.min(ws, d0)}&to=${Math.max(addDays(ws, 7), addDays(d0, 8))}`);
  spineMap = new Map();
  offerGap = null;
  const items = dayItems(d0, classes);
  const upcoming = classes.map((c) => ({ ...c, _t: 'class' })).sort((a, b) => a.start - b.start);
  const dueTonight = openTasks().filter((k) => k.due < d1).sort((a, b) => a.due - b.due);
  live = { d0, d1, items, upcoming, dueTonight };
  const st = nowState(live);
  live.key = st.key;
  if (st.item && st.item._t) spineMap.set(itemKey(st.item), st.item);
  const enter = lastRoute !== 'today' && !REDUCED();

  const week = openTasks().filter((t) => t.due < addDays(d0, 7)).sort((a, b) => a.due - b.due);
  const ex = nextExam();
  const exD = ex ? Math.max(0, Math.round((sod(ex.date) - d0) / DAY)) : 0;
  const unread = allNews().filter(isUnread);
  const sp = spine(items, d0, { today: true });
  const nCls = items.filter((x) => x._t === 'class').length;
  const hasPrio = prioTasks().length > 0; // עדיפות shows only once something is pinned (owner, 2026-12-01)
  motionFlags = {};
  return `
  <h1 class="sr">היום, ${fmtLongDay(now())}</h1>
  <p class="w-date" aria-hidden="true">${esc(fmtLongDay(now()))}</p>
  <div class="today-wrap">
    <div class="today-main">
      ${deckHtml(st, enter)}
      <nav class="qa${ui.qaOpen ? ' open' : ''}" id="qaNav" aria-label="פעולות מהירות">
        ${qaShown().map((x) => x.html()).join('')}
      </nav>
      <button type="button" class="qa-fold" data-action="qaFold" aria-controls="qaNav" aria-expanded="${!!ui.qaOpen}" aria-label="${ui.qaOpen ? 'קיפול העיגולים לשורה אחת' : 'פתיחת כל העיגולים'}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button>
    </div>
    <div class="today-side">
      <div class="tmods" data-sort="mods">${todayMods().filter((m) => m !== 'prio' || hasPrio).map((m) => (m === 'prio' ? prioTile() : `
      <section class="tile lit tl-tile tmod" data-sort-item="day" aria-labelledby="dayH">
        <div class="tile-h tl-h"><h2 id="dayH">הלו״ז של היום</h2><span class="tile-sub">${nCls ? (nCls === 1 ? 'שיעור אחד' : `${nCls} שיעורים`) : 'בלי שיעורים'}</span><button type="button" class="tile-add" data-action="addMine" aria-label="הוספה ללו״ז של היום" title="הוספה ללו״ז">${IC3.plus}</button>${hasPrio ? gripBtn('הלו״ז של היום') : ''}</div>
        ${sp || `<p class="quiet">${S.user.timetable.length ? 'אין שום דבר מתוכנן להיום.' : 'עוד אין שיעורים במערכת. <a href="#/timetable">להוספת שיעורים</a>'}</p>`}
      </section>`)).join('')}</div>
      <div class="stats">
        <a class="stat skin-lagoon" href="#/planner">
          <span class="st-l">להגשה השבוע</span>
          <span class="st-n"><span class="sr">${week.length}</span>${roll(String(week.length), enter)}<span class="st-u" aria-hidden="true">${week.length === 1 ? 'משימה' : 'משימות'}</span></span>
          <span class="st-s">${week[0] ? `הבאה ${dayWord(week[0].due)} ${t1(fmtTime(week[0].due))}` : 'אין הגשות השבוע'}</span></a>
        <a class="stat skin-ember" href="#/study">
          <span class="st-l">מבחן קרוב</span>
          ${ex ? `<span class="st-n"><span class="sr">בעוד ${exD} ימים</span>${roll(String(exD), enter)}<span class="st-u" aria-hidden="true">${exD === 1 ? 'יום' : 'ימים'}</span></span>
          <span class="st-s" dir="auto">${tx(ex.title || 'מבחן')}</span>` : '<span class="st-n"><span class="st-u">אין</span></span><span class="st-s">עוד לא נוספו מבחנים</span>'}</a>
      </div>
      ${libTile()}
      ${unread.length ? `<button type="button" class="news-row tile" data-action="openNewsSheet" data-id="${esc(unread[0].id)}">
        <span class="nr-ic" aria-hidden="true">${srcIcon(unread[0], QA.bell)}${srcMark(unread[0])}</span>
        <span class="nr-main"><span class="nr-t" dir="auto">${tx(unread[0].subject)}</span>${newsPreview(unread[0]) ? `<span class="nr-p" dir="auto">${tx(newsPreview(unread[0]))}</span>` : ''}<span class="nr-s"><span dir="auto">${esc(srcLabel(unread[0]))}</span> · ${rel(unread[0].time)}${unread.length > 1 ? ` · עוד ${unread.length - 1} חדשות` : ''}</span></span></button>` : ''}
      ${syncLine()}
    </div>
  </div>`;
}
// ---- עדיפות: the priority list on היום (Friend B, 2026-12-01) ----
// Tasks the person pinned (S.user.priority, their own order), with or without a due date. The list and the day's
// schedule are modules: each has a grip, and dragging it (or the arrow keys on it) puts it above or below the other.
const MODS = ['prio', 'day'];
function todayMods() {
  const saved = (S.user.settings.todayOrder || []).filter((m) => MODS.includes(m));
  return [...new Set([...saved, ...MODS])];
}
const gripBtn = (what) => `<button type="button" class="grip" data-grip aria-label="הזזת ${esc(what)}: גרירה, או חץ למעלה ולמטה" title="גרירה להזזה">${IC3.grip}</button>`;
function prioTasks() {
  const byId = new Map(S.tasks.map((t) => [t.id, t]));
  return (S.user.priority || []).map((id) => byId.get(id)).filter((t) => t && !t.done);
}
function prioRow(t) {
  const late = t.due && t.due < now();
  return `<li class="pr${late ? ' bad' : ''}" data-sort-item="${esc(t.id)}" style="${cstyle(t.courseId)}">
    <button class="check-ring" type="button" data-action="checkTask" data-id="${esc(t.id)}" aria-pressed="false" aria-label="סיימתי את ״${esc(t.title)}״">
      <svg viewBox="0 0 30 30" aria-hidden="true"><circle class="cr-track" cx="15" cy="15" r="12"/><circle class="cr-fill" cx="15" cy="15" r="13.1"/><path class="cr-check" d="M9.5 15.5l3.6 3.4 7.2-7.6" pathLength="20"/></svg></button>
    <button type="button" class="pr-open" data-action="openTask" data-id="${esc(t.id)}">
      <span class="pr-t" dir="auto">${tx(t.title)}</span>
      <span class="pr-s"><span class="cdot" aria-hidden="true"></span><span dir="auto">${esc(cname(t.courseId) || 'ללא קורס')}</span> · ${t.due ? `${late ? '<b class="fr-flag">עבר המועד</b> · ' : ''}${esc(dayWord(t.due))} ${t1(fmtTime(t.due))}` : 'בלי מועד'}</span></button>
    ${gripBtn(`״${t.title}״`)}</li>`;
}
function prioTile() { // only drawn when something is pinned (owner, 2026-12-01: no empty tile)
  const list = prioTasks();
  return `<section class="tile prio-tile tmod" data-sort-item="prio" aria-labelledby="prioH">
    <div class="tile-h tl-h"><h2 id="prioH">עדיפות</h2><span class="tile-sub">${list.length ? (list.length === 1 ? 'משימה אחת' : `${list.length} משימות`) : ''}</span><button type="button" class="tile-add" data-action="addPrio" aria-label="משימה חדשה בעדיפות" title="משימה חדשה">${IC3.plus}</button>${gripBtn('העדיפות')}</div>
    ${list.length ? `<ol class="prio-list" data-sort="prio">${list.map(prioRow).join('')}</ol>`
      : '<p class="quiet prio-empty">מה שהכי חשוב לך עכשיו, עם מועד או בלי. אפשר להוסיף משימה חדשה, או לבחור ״נעיצה בעדיפות״ בכל משימה קיימת.</p>'}
  </section>`;
}
// Drag to reorder: a grip inside a [data-sort] list moves its [data-sort-item] up and down, the others make room, and
// the new order is saved. Arrow keys on a grip do the same one step at a time.
async function saveOrder(list) {
  const ids = [...list.children].map((x) => x.dataset.sortItem).filter(Boolean);
  try {
    let st;
    if (list.dataset.sort === 'qa') { await qaSave({ order: ids }); return; }
    if (list.dataset.sort === 'mods') { S.user.settings.todayOrder = ids; st = await api('PUT', '/api/settings', { todayOrder: ids }); }
    else { S.user.priority = [...ids, ...(S.user.priority || []).filter((x) => !ids.includes(x))]; st = await api('PUT', '/api/priority', { ids: S.user.priority }); }
    if (st?.plan) S = st; // the page already shows this order: no re-render
  } catch (e) { toast(e.message, true); refresh(); }
}
document.addEventListener('keydown', (e) => {
  const g = e.target.closest?.('[data-grip]');
  if (!g || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
  const item = g.closest('[data-sort-item]');
  const list = item?.parentElement;
  if (!list?.dataset.sort) return;
  e.preventDefault();
  const sib = e.key === 'ArrowUp' ? item.previousElementSibling : item.nextElementSibling;
  if (!sib) return;
  if (e.key === 'ArrowUp') list.insertBefore(item, sib); else list.insertBefore(sib, item);
  g.focus();
  saveOrder(list);
});
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest('[data-grip]');
  if (!g || e.button > 0) return;
  const item = g.closest('[data-sort-item]');
  const list = item?.parentElement;
  if (!list?.dataset.sort) return;
  e.preventDefault();
  const items = [...list.children].filter((x) => x.dataset.sortItem);
  if (items.length < 2) return;
  const from = items.indexOf(item);
  const rects = items.map((x) => x.getBoundingClientRect());
  const gap = items.length > 1 ? rects[1].top - rects[0].bottom : 0;
  const step = rects[from].height + gap;
  const y0 = e.clientY;
  let to = from;
  g.setPointerCapture?.(e.pointerId);
  list.classList.add('sorting');
  item.classList.add('lifted');
  haptic();
  const move = (ev) => {
    const dy = Math.max(rects[0].top - rects[from].top, Math.min(rects[rects.length - 1].bottom - rects[from].bottom, ev.clientY - y0));
    item.style.transform = `translateY(${dy}px)`;
    // Where the finger is: past a neighbour's middle, or 56px into it for a tall one (a long day schedule can be taller
    // than the screen, and the list should still go below it).
    const y = rects[from].top + (y0 - rects[from].top) + dy;
    to = from;
    items.forEach((x, i) => {
      if (i > from && y > Math.min(rects[i].top + rects[i].height / 2, rects[i].top + 56)) to = Math.max(to, i);
      if (i < from && y < Math.max(rects[i].bottom - rects[i].height / 2, rects[i].bottom - 56)) to = Math.min(to, i);
    });
    items.forEach((x, i) => {
      if (x === item) return;
      const shift = from < to && i > from && i <= to ? -step : from > to && i >= to && i < from ? step : 0;
      x.style.transform = shift ? `translateY(${shift}px)` : '';
    });
  };
  const end = () => {
    g.removeEventListener('pointermove', move);
    g.removeEventListener('pointerup', end);
    g.removeEventListener('pointercancel', end);
    list.classList.remove('sorting');
    item.classList.remove('lifted');
    items.forEach((x) => { x.style.transform = ''; });
    if (to === from) return;
    const rest = items.filter((x) => x !== item);
    list.insertBefore(item, rest[to] || null);
    haptic();
    saveOrder(list);
  };
  g.addEventListener('pointermove', move);
  g.addEventListener('pointerup', end);
  g.addEventListener('pointercancel', end);
});

function syncLine() {
  if (!S.connection) return '';
  return `<p class="sync-line" id="syncLine">${S.connection.demo ? 'נתוני הדגמה · ' : ''}<span>${S.syncing ? 'מסנכרן…' : S.moodle.syncedAt ? `סונכרן ${rel(S.moodle.syncedAt)}` : 'עוד לא סונכרן'}</span> · <button type="button" class="linkbtn" data-action="sync">סנכרון עכשיו</button></p>`;
}

// Once a minute: fills, now-line, countdown digits; a full re-render (with settle/lift) only when "now" changes.
function tickToday() {
  if (!live || currentRoute() !== 'today' || !$('#deck')) return;
  const st = nowState(live);
  if (st.key !== live.key) {
    const prev = live.key.startsWith('now-') ? live.key.slice(4) : null;
    motionFlags = REDUCED() ? {} : { settle: prev, lift: st.kind === 'now' ? itemKey(st.item) : st.kind === 'wait' ? itemKey(st.item) : null };
    render();
    return;
  }
  const t = now();
  document.querySelectorAll('.sp-list > .sp-row:not(.sp-gap)').forEach((r) => {
    const s = Number(r.dataset.s); const e = Number(r.dataset.e);
    const f = r.querySelector('.sp-fill');
    if (f) f.style.setProperty('--p', Math.max(0, Math.min(1, (t - s) / (e - s))).toFixed(3));
  });
  // The class card: digit roll on the countdown, progress creeps.
  const card = $('#kc0');
  if (card && (st.kind === 'now' || st.kind === 'wait')) {
    const c = countParts(st.left);
    rollTo(card.querySelector('.roll'), c.num);
    const u = card.querySelector('.k-unit'); if (u) u.textContent = c.unit;
    const sr = card.querySelector('.k-num .sr'); if (sr) sr.textContent = `${st.kind === 'now' ? 'נשארו' : 'מתחיל בעוד'} ${c.sr}`;
    const bar = card.querySelector('.k-bar i'); if (bar && st.p != null) bar.style.setProperty('--p', st.p.toFixed(3));
  }
  if (offerGap) {
    const g = $('#gapFree');
    const free = freeMin(offerGap, availOf(live.d0));
    if (g) g.textContent = free >= 15 ? `${dur(free)} פנויות` : '';
  }
  placeNow();
}
function tickTimetable() {
  if (currentRoute() !== 'timetable') return;
  placeNowIn([...document.querySelectorAll('.page')].find((p) => !p.inert));
  document.querySelectorAll('.wk-now').forEach((el) => { const [h0, h1] = el.dataset.r.split(',').map(Number); el.style.top = `${((now() - sod(now())) / 3600_000 - h0) / (h1 - h0) * 100}%`; });
}
(function minuteTicker() {
  setTimeout(() => { tickToday(); tickTimetable(); macTick(); minuteTicker(); }, 60000 - (Date.now() % 60000) + 50);
})();

// ---- the detail sheet (<dialog>): class, deadline, planned session, focus session, gap offer, news ----
const sheetEl = $('#sheet');
let sheetOpener = null;
// The sheet's header is a glossy card in the item's skin (class = indigo, deadline = lagoon, exam = ember, news = graphite).
// The tapped card / block / row morphs into it (View Transition, ≤420ms, --ease-sheet).
let sheetSpec = null; // () => html, to refresh an open sheet after a change
const INSP_KIND = { indigo: 'שיעור', lagoon: 'שיעורי בית', ember: 'מבחנים', graphite: 'הודעה' };
function sheetFrame({ time = '', title, sub = '', body = '', actions = '', tone = '', skin = 'indigo', glyph = '', kind = '' }) {
  if (isMac()) { // the inspector: a plain 52px header (close clear of the traffic lights), a satin strip, actions on top
    return `<header class="in-h"><span class="in-k skin-${skin}">${glyph ? `<span class="in-g" aria-hidden="true">${glyph}</span>` : ''}${kind || INSP_KIND[skin] || 'פרטים'}</span>
      <button type="button" class="in-x" data-action="closeSheet" aria-label="סגירה" title="סגירה (Esc)">${IC3.close}</button></header>
      <div class="sh-card gloss skin-${skin}${tone ? ` tone-${tone}` : ''}">${time ? `<div class="sh-time">${time}</div>` : ''}
        <h2 class="sh-title" id="sheetTitle" dir="auto" tabindex="-1">${title}</h2>${sub ? `<p class="sh-sub">${sub}</p>` : ''}</div>
      <div class="sh-body">${actions ? `<div class="sh-actions">${actions}</div>` : ''}${body}</div>`;
  }
  return `<div class="sh-grab" data-sheet-drag aria-hidden="true"></div>
    <header class="sh-head" data-sheet-drag>
      <div class="sh-card gloss skin-${skin}${tone ? ` tone-${tone}` : ''}">
        
        <div class="sh-top">${glyph ? `<span class="k-ic" aria-hidden="true">${glyph}</span>` : '<span></span>'}<button type="button" class="sh-close" data-action="closeSheet" aria-label="סגירה">${IC3.close}</button></div>
        ${time ? `<div class="sh-time">${time}</div>` : ''}
        <h2 class="sh-title" id="sheetTitle" dir="auto" tabindex="-1">${title}</h2>
        ${sub ? `<p class="sh-sub">${sub}</p>` : ''}
      </div>
    </header>
    <div class="sh-body">${body}${actions ? `<div class="sh-actions">${actions}</div>` : ''}</div>`;
}
const shRow = (ic, k, v) => (v ? `<li><span class="sh-ic">${ic}</span><span class="sh-k">${k}</span><span class="sh-v">${v}</span></li>` : '');
function openSheet(html, from, spec = null) {
  if (isMac()) return openInspector(html, spec); // Mac: the inspector at the inline-end edge, not a bottom sheet
  if (!sheetEl.open) sheetOpener = document.activeElement;
  sheetSpec = spec;
  const fill = () => {
    sheetEl.innerHTML = html;
    sheetEl.dataset.skin = /skin-(\w+)/.exec(html)?.[1] || 'indigo';
    sheetEl.style.transform = '';
    // Preview (owner 2026-11-26: "smoother, like more fps"): the first frame (laying out and drawing the whole sheet) is
    // the heavy one, and the slide's clock would already be running through it, so its first frames were skipped. The
    // slide starts paused at the bottom and runs from the next frame, once the sheet is drawn.
    const smooth = !sheetEl.open && document.documentElement.classList.contains('v2') && !REDUCED();
    if (smooth) sheetEl.classList.add('pre');
    if (!sheetEl.open) sheetEl.showModal();
    if (smooth) requestAnimationFrame(() => requestAnimationFrame(() => sheetEl.classList.remove('pre')));
    sheetEl.querySelector('.sh-title')?.focus({ preventScroll: true }); // land on the heading, not on "סגירה"
    sheetEl.querySelector('.sh-body')?.scrollTo?.(0, 0);
    rollIn(sheetEl);
  };
  // Preview (owner 2026-11-26: "takes a second until the card shows… the card loads before and then shows on the
  // slide-up"): no morph. The morph had to snapshot the whole screen first (the delay on an iPhone) and flew the card
  // separately from the sheet sliding up under it. As in iOS's own sheets, the sheet slides up in one piece, at once.
  const morph = !document.documentElement.classList.contains('v2');
  if (!morph || !document.startViewTransition || REDUCED() || !from || sheetEl.open) { sheetEl.classList.remove('vt'); fill(); return; }
  // Shared-element morph: the tapped card becomes the sheet's glossy header card.
  from.style.viewTransitionName = 'hero-card';
  sheetEl.classList.add('vt');
  const vt = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    fill();
    const card = sheetEl.querySelector('.sh-card');
    if (card) card.style.viewTransitionName = 'hero-card';
    sheetEl.style.viewTransitionName = 'sheet';
  });
  vt.finished.finally(() => {
    sheetEl.style.viewTransitionName = '';
    const card = sheetEl.querySelector('.sh-card');
    if (card) card.style.viewTransitionName = '';
    from.style.viewTransitionName = '';
    // Preview (owner 2026-11-26: "it opens twice"): taking .vt off turns the sheet's own slide-up animation back on,
    // and the browser plays it again from the bottom. vt-done keeps it off until the sheet closes.
    if (document.documentElement.classList.contains('v2') && sheetEl.open) sheetEl.classList.add('vt-done');
    sheetEl.classList.remove('vt');
  });
}
function refreshSheet() { // after a change made from inside the sheet: re-fill it in place
  if (!sheetEl.open || !sheetSpec) return;
  const html = sheetSpec();
  if (!html) return;
  const fid = sheetEl.contains(document.activeElement) ? document.activeElement.id : '';
  const top = sheetEl.querySelector('.sh-body')?.scrollTop || 0;
  sheetEl.innerHTML = html;
  const b = sheetEl.querySelector('.sh-body'); if (b) b.scrollTop = top;
  if (fid) sheetEl.querySelector(`#${CSS.escape(fid)}`)?.focus({ preventScroll: true });
}
function closeSheet(after) {
  if (!sheetEl.open) { after?.(); return; }
  const done = () => { sheetEl.classList.remove('closing'); sheetEl.style.transform = ''; sheetEl.close(); after?.(); };
  if (REDUCED()) { done(); return; }
  sheetEl.classList.add('closing');
  setTimeout(done, 260);
}
sheetEl.addEventListener('close', () => {
  sheetEl.classList.remove('vt-done', 'pre');
  sheetEl.innerHTML = '';
  sheetSpec = null;
  if (sheetOpener?.isConnected) sheetOpener.focus({ preventScroll: true });
  sheetOpener = null;
});
sheetEl.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
sheetEl.addEventListener('click', (e) => { // tap on the dimmed backdrop
  if (e.target !== sheetEl) return;
  const r = sheetEl.getBoundingClientRect();
  if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) closeSheet();
});
// Drag the grabber/header down to dismiss (25% of the height or a quick flick); otherwise spring back.
(function sheetDrag() {
  let d = null;
  sheetEl.addEventListener('pointerdown', (e) => {
    if (isMac()) return;
    if (!e.target.closest('[data-sheet-drag]') || e.target.closest('button')) return;
    d = { id: e.pointerId, y0: e.clientY, t0: performance.now(), y: 0, h: sheetEl.offsetHeight };
    sheetEl.setPointerCapture(e.pointerId);
    sheetEl.classList.add('dragging');
  });
  sheetEl.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    const dy = e.clientY - d.y0;
    d.v = (dy - d.y) / Math.max(1, performance.now() - (d.tl || d.t0));
    d.tl = performance.now();
    d.y = dy;
    sheetEl.style.transform = `translateY(${dy > 0 ? dy : dy / 4}px)`;
  });
  const end = (e) => {
    if (!d || e.pointerId !== d.id) return;
    const { y, h, v } = d;
    d = null;
    sheetEl.classList.remove('dragging');
    if (y > h * 0.25 || (v > 0.5 && y > 20)) {
      sheetEl.style.transform = `translateY(${h + 40}px)`;
      setTimeout(() => { sheetEl.style.transform = ''; sheetEl.close(); }, REDUCED() ? 0 : 280);
    } else sheetEl.style.transform = '';
  };
  sheetEl.addEventListener('pointerup', end);
  sheetEl.addEventListener('pointercancel', end);
})();

// What changed in this class this time (from the mails, via Friend A's schedule page; docs/artifact-schedule.md).
function chgNotes(x) {
  const mail = (c) => (/^https:\/\/mail\.google\.com\//.test(c.mailUrl || '') ? ` <a href="${esc(c.mailUrl)}" target="_blank" rel="noopener">למייל</a>` : '');
  const one = (c) => `<p class="sh-note cx-note"><b>${esc(c.label)}</b>${c.note ? ` · <span dir="auto">${esc(c.note)}</span>` : ''}${c.low ? ' · כדאי לבדוק' : ''}${c.source ? `<br><small dir="auto">${esc(c.source)}</small>` : ''}${mail(c)}</p>`;
  return [x.change, ...(x.notices || [])].filter(Boolean).map(one).join('');
}
function stateWord(x) {
  const t = now();
  if (x.start <= t && x.end > t) return `<span class="live">עכשיו</span> · נשארו ${dur((x.end - t) / 60000)}`;
  if (x.end <= t) return 'הסתיים';
  return rel(x.start);
}
function itemSheet(x) {
  const time = trMs(x.start, x.end);
  const c = course(x.courseId);
  const isNow = x.start <= now() && x.end > now();
  if (x._t === 'class') {
    const lect = x.lecturer || c?.contacts?.join(', ') || '';
    const entry = x.source === 'timetable' ? S.user.timetable.find((e) => e.id === x.entryId) : null;
    const showCourse = c && !(x.title || '').includes(c.shortname || c.fullname);
    const p = isNow ? (now() - x.start) / (x.end - x.start) : null;
    return sheetFrame({
      skin: 'indigo', glyph: glyphOf(x), time, title: tx(itemTitle(x)), sub: `${esc(typeWord(x))} · ${stateWord(x)}`, tone: isNow ? 'live' : '',
      body: `${p != null ? `<div class="sh-prog" aria-hidden="true"><span class="k-bar"><i style="--p:${p.toFixed(3)}"></i></span></div>` : ''}
        <ul class="sh-list">${shRow(IC3.person, 'מרצה', lect ? `<span dir="auto">${esc(lect)}</span>` : '')}${shRow(IC3.pin, 'מיקום', x.location ? `<span dir="auto">${esc(x.location)}</span>` : '')}
        ${shRow(IC3.clock, 'מתי', `יום ${DAYS[new Date(x.start).getDay()]} · ${dur((x.end - x.start) / 60000)}`)}${showCourse || x.source === 'moodle' ? shRow(IC3.book, 'קורס', `<span dir="auto">${esc(c?.fullname || '')}</span>`) : ''}</ul>
        ${x.source === 'moodle' ? '<p class="sh-note">מהיומן של Moodle.</p>' : ''}${chgNotes(x)}`,
      actions: `${(() => { const z = zoomForClass(x); return z ? `<a class="btn ${isNow || (x.start > now() && x.start - now() < 15 * 60000) ? 'primary ' : ''}wide" href="${esc(z.url)}" target="_blank" rel="noopener">הצטרפות לזום${z.who && z.who !== lect ? ` · ${esc(firstName(z.who.replace(/^(ד["״׳']?ר|פרופ['׳]?)\s+/, '')))}` : ''}</a>` : ''; })()}${entry ? `<button type="button" class="btn wide" data-action="editClass" data-id="${esc(entry.id)}">עריכת השיעור</button>`
        : x.source === 'moodle' ? `<button type="button" class="btn wide" data-action="adoptClass" data-k="${esc(itemKey(x))}">הוספה כשיעור קבוע</button>` : ''}`,
    });
  }
  if (x._t === 'focus') {
    const t = now();
    const started = x.start <= t;
    const mins = Math.max(1, Math.round((Math.min(t, x.end) - x.start) / 60000));
    return sheetFrame({
      skin: 'lagoon', glyph: GLYPH.study, time, title: tx(x.title), sub: started ? (x.end > t ? `בעבודה · נשארו ${dur((x.end - t) / 60000)}` : 'המפגש הסתיים') : `מתחיל ${rel(x.start)}`,
      body: `<ul class="sh-list">${shRow(IC3.book, 'קורס', `<span dir="auto">${esc(cname(x.courseId) || 'ללא קורס')}</span>`)}${shRow(IC3.clock, 'נעשה עד עכשיו', started ? dur(mins) : 'עוד לא')}</ul>
        <p class="sh-note">״עשיתי״ רושם את הזמן במשימה, והתכנית מתעדכנת לבד.</p>`,
      actions: `${started ? `<button type="button" class="btn primary wide" data-action="logFocus">עשיתי · לרשום ${dur(mins)}</button>` : ''}<button type="button" class="btn ghost wide" data-action="cancelFocus">ביטול המפגש</button>`,
    });
  }
  if (x._t === 'mine' && x.lib) {
    const b = libData().bookings.find((y) => y.id === x.bookingId);
    if (b) return libSheet(b);
  }
  if (x._t === 'mine') {
    // x is one occurrence (its own start / end / done); the stored item (p) holds the series. owner, 2026-12-02
    const p = (S.user.dayPlans || []).find((y) => y.id === x.id) || x;
    const task = p.kind === 'task' ? S.tasks.find((k) => k.id === p.refId) : null;
    const exam = p.kind === 'exam' ? (S.user.exams || []).find((e) => String(e.id) === String(p.refId)) : null;
    const mins = Math.round((x.end - x.start) / 60000);
    const ids = `data-id="${esc(p.id)}" data-occ="${esc(x.occ || '')}"`;
    const when = `${esc(dayWord(x.start))} · ${dur(mins)}${p.weekly ? ` · כל שבוע ביום ${DAYS[new Date(x.start).getDay()]}` : ''}`;
    return sheetFrame({
      skin: 'indigo', kind: task || exam ? 'מפגש לימוד שלי' : 'תכנון שלי', glyph: task || exam ? GLYPH.study : glyphOf({ ...p, _t: 'mine' }), time: trMs(x.start, x.end), title: tx(p.title),
      sub: `${x.done ? 'בוצע' : p.weekly ? 'כל שבוע' : 'תכנון שלי'} · ${stateWord(x)}`,
      body: `<ul class="sh-list">${shRow(IC3.clock, 'מתי', when)}${task ? shRow(IC3.flag, 'שיעורי בית', `<span dir="auto">${esc(task.title)}</span>${task.due ? ` · להגשה ${rel(task.due)}` : ''}`) : ''}${exam ? shRow(IC3.flag, 'מבחן', `<span dir="auto">${esc(exam.title || cname(exam.courseId) || 'מבחן')}</span> · ${esc(fmtLongDay(exam.date))}`) : ''}${course(p.courseId) ? shRow(IC3.book, 'קורס', `<span dir="auto">${esc(course(p.courseId).fullname)}</span>`) : ''}</ul>
        <p class="sh-note">${task || exam ? '״עשיתי״ רושם את הזמן ב' + (task ? 'שיעורי הבית' : 'הכנה למבחן') + '.' : 'הזמן הזה שמור לך.'}</p>`,
      actions: `${(task || exam) && !x.done && x.start <= now() ? `<button type="button" class="btn primary wide" data-action="mineLog" ${ids} data-ref="${esc(p.refId)}" data-kind="${task ? 'task' : 'exam'}" data-min="${mins}">עשיתי · לרשום ${dur(mins)}</button>` : `<button type="button" class="btn primary wide" data-action="mineDone" ${ids}>${x.done ? 'להחזיר ללא בוצע' : 'סיימתי'}</button>`}
        <div class="sh-actions-row"><button type="button" class="btn" data-action="editMine" ${ids}>עריכה</button><button type="button" class="btn ghost" data-action="delMine" ${ids}>מחיקה</button></div>`,
    });
  }

  const task = S.tasks.find((k) => k.id === x.refId);
  const exam = x.kind === 'exam' ? S.user.exams.find((e) => e.id === x.refId) : null;
  return sheetFrame({
    skin: x.kind === 'exam' || x.kind === 'review' ? 'ember' : 'lagoon', glyph: glyphOf(x),
    time, title: tx(x.title), sub: `${esc(KIND_LABEL[x.kind] || 'לימוד')} · ${stateWord(x)}`,
    body: `<ul class="sh-list">${shRow(IC3.book, 'קורס', `<span dir="auto">${esc(c?.fullname || 'ללא קורס')}</span>`)}
      ${task ? shRow(IC3.flag, 'להגשה', rel(task.due)) : exam ? shRow(IC3.flag, 'המבחן', `${fmtLongDay(exam.date)}`) : ''}
      ${x.kind !== 'review' ? shRow(IC3.stack, 'בתכנית', sessNo(x)) : ''}</ul>
      ${x.late ? '<p class="sh-note late">המפגש הזה אחרי מרווח הביטחון שהוגדר.</p>' : ''}
      <p class="sh-note">זמן לימוד שתוכנן אוטומטית. הוא זז כשמועדים או שעות פנויות משתנים.</p>`,
    actions: x.kind !== 'review' && x.start <= now() ? `<button type="button" class="btn primary wide" data-action="didSession" data-ref="${esc(x.refId)}" data-kind="${x.kind}" data-min="${(x.end - x.start) / 60000}">עשיתי</button>` : `<a class="btn ghost wide" href="${x.kind === 'exam' ? '#/study' : '#/planner'}" data-action="go" data-href="${x.kind === 'exam' ? '#/study' : '#/planner'}">לתכנית</a>`,
  });
}
// Deadline sheet: everything that used to live in the expanding row (hours, plan status, edit / hide, Moodle link).
// ---- handing in from the app (docs/submit.md, owner 2026-12-04) ----
// The assignment's sheet → "הגשה": what is handed in now, the files to keep, new files, the text, and one button
// (two where Moodle keeps drafts: save a draft, hand in). Files go up one at a time (POST /api/assign/:id/files), then
// one save (POST /api/assign/:id/save). The token never reaches the browser.
const subUi = { id: null, data: null, err: '', files: [], keep: new Set(), text: null, accept: false, busy: '' };
const subTask = () => S.tasks.find((t) => t.id === subUi.id);
const subAid = () => subTask()?.moodleId;
function subTypesOk(types, name) {
  const list = String(types || '').split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.startsWith('.'));
  return !list.length || list.some((ext) => name.toLowerCase().endsWith(ext));
}
// A file's name without its extension (a Hebrew name ending in "2.pdf" reads backwards in a right-to-left line), and
// the type beside the size instead.
const subStem = (n) => String(n).replace(/\.[a-z0-9]{1,5}$/i, '');
const subExt = (n) => (/\.([a-z0-9]{1,5})$/i.exec(String(n))?.[1] || '').toUpperCase();
function subPaint() { const k = subTask(); if (k && subUi.id && (sheetEl.open || isMac())) openSheet(submitSheet(k), null, () => submitSheet(k)); }
async function subLoad() {
  subUi.data = null; subUi.err = '';
  try {
    subUi.data = await api('GET', `/api/assign/${encodeURIComponent(subAid())}`);
    subUi.keep = new Set(subUi.data.submission.files.map((f) => f.filename));
    subUi.text = subUi.data.submission.text || '';
  } catch (e) { subUi.err = e.message; }
  subPaint();
}
function submitSheet(k) {
  const d = subUi.data;
  const head = (body, actions = '') => sheetFrame({ skin: 'lagoon', glyph: GLYPH.study, kind: 'הגשה', title: tx(k.title), sub: `${esc(cname(k.courseId) || '')}${k.due ? ` · עד ${esc(dayWord(k.due))} ${t1(fmtTime(k.due))}` : ''}`, body, actions });
  if (subUi.err) return head(`<div class="banner" dir="auto">${esc(subUi.err)}</div>`, k.url ? `<a class="btn wide" href="${esc(k.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : '');
  if (!d) return head('<div class="dn-wait"><span class="spin" aria-hidden="true"></span><p>בודק מה כבר הוגש…</p></div>');
  const r = d.rules || {};
  const sub = d.submission;
  const cap = Math.min(r.maxBytes || Infinity, S.hosted?.maxUpload || 4 * 1024 * 1024);
  const kept = sub.files.filter((f) => subUi.keep.has(f.filename));
  const total = kept.length + subUi.files.length;
  const maxFiles = r.maxFiles || 1;
  const bad = subUi.files.find((f) => f.size > cap || !subTypesOk(r.types, f.name));
  const tooMany = r.file !== false && total > maxFiles;
  const status = sub.status === 'submitted' ? `<span class="sub-st ok">✓ הוגש${sub.modifiedAt ? ` ${esc(rel(sub.modifiedAt))}` : ''}</span>`
    : sub.status === 'draft' ? '<span class="sub-st warn">טיוטה: עוד לא הוגש לבדיקה</span>' : '<span class="sub-st">עוד לא הוגש</span>';
  if (!sub.canEdit || sub.locked) {
    return head(`<div class="sub-box">${status}<p class="sub-note">אי אפשר לשנות את ההגשה הזאת (היא נעולה, או שעבר המועד).</p></div>`, k.url ? `<a class="btn wide" href="${esc(k.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : '');
  }
  const limits = [r.file !== false ? (maxFiles === 1 ? 'קובץ אחד' : `עד ${maxFiles} קבצים`) : '', r.types ? `<span dir="ltr">${esc(r.types)}</span>` : '', cap < Infinity ? `עד ${fmtSize(cap)} לקובץ` : ''].filter(Boolean).join(' · ');
  const curRows = sub.files.map((f) => { const on = subUi.keep.has(f.filename); return `<li class="sub-f${on ? '' : ' off'}"><span class="sub-fn">${fileLink(f, subStem(f.filename))}</span><span class="sub-fs">${[subExt(f.filename), fmtSize(f.filesize)].filter(Boolean).join(' · ')}</span>
    <button type="button" class="sub-x" data-action="subKeep" data-name="${esc(f.filename)}">${on ? 'הסרה' : 'החזרה'}</button></li>`; }).join('');
  const newRows = subUi.files.map((f, i) => { const err = f.size > cap ? 'גדול מדי' : !subTypesOk(r.types, f.name) ? 'סוג לא מתאים' : ''; return `<li class="sub-f new${err ? ' bad' : ''}"><span class="sub-fn" dir="auto">${esc(subStem(f.name))}</span><span class="sub-fs">${err ? `<b>${err}</b>` : [subExt(f.name), fmtSize(f.size)].filter(Boolean).join(' · ')}</span>
    <button type="button" class="sub-x" data-action="subDrop" data-i="${i}" aria-label="להוציא את ${esc(f.name)}">✕</button></li>`; }).join('');
  const changed = subUi.files.length || kept.length !== sub.files.length || (r.text && (subUi.text ?? '') !== (sub.text || ''));
  const canSend = !subUi.busy && !bad && !tooMany && (changed || (r.drafts && sub.status === 'draft'));
  const body = `<div class="sub-box">${status}${limits ? `<span class="sub-lim">${limits}</span>` : ''}</div>
    ${r.file !== false ? `<h3 class="sub-h">קבצים</h3><ul class="sub-files">${curRows}${newRows}${!curRows && !newRows ? '<li class="sub-empty">עוד אין קובץ</li>' : ''}</ul>
      <input type="file" id="subPick" hidden ${maxFiles > 1 ? 'multiple' : ''} ${r.types ? `accept="${esc(r.types)}"` : ''} data-change="subFiles">
      <button type="button" class="btn sub-pick" data-action="subPick" ${subUi.busy ? 'disabled' : ''}>${total ? (maxFiles > 1 ? 'הוספת קובץ' : 'החלפת הקובץ') : 'בחירת קובץ'}</button>
      ${tooMany ? `<p class="sub-err">אפשר להגיש ${maxFiles === 1 ? 'קובץ אחד בלבד: להסיר את הקודם' : `עד ${maxFiles} קבצים`}.</p>` : ''}` : ''}
    ${r.text ? `<h3 class="sub-h">טקסט</h3><textarea class="sub-text" rows="5" dir="auto" data-input="subText" ${subUi.busy ? 'disabled' : ''}>${esc(subUi.text ?? '')}</textarea>` : ''}
    ${r.drafts && r.statement ? `<label class="sub-accept">${switchOnly('data-change="subAccept"', 'הצהרה', subUi.accept)}<span>אני מצהיר/ה שזו עבודה שלי, ושעבדתי לפי כללי הקורס.</span></label>` : ''}
    ${subUi.busy ? `<p class="sub-busy"><span class="spin" aria-hidden="true"></span>${esc(subUi.busy)}</p>` : ''}`;
  const label = sub.status === 'submitted' ? 'עדכון ההגשה' : 'הגשה';
  const actions = r.drafts
    ? `<button type="button" class="btn primary wide" data-action="subSend" data-final="1" ${canSend && (!r.statement || subUi.accept) ? '' : 'disabled'}>${label} לבדיקה</button>
       <button type="button" class="btn wide" data-action="subSend" ${canSend && changed ? '' : 'disabled'}>שמירה כטיוטה</button>`
    : `<button type="button" class="btn primary wide" data-action="subSend" data-final="1" ${canSend ? '' : 'disabled'}>${label}</button>`;
  return head(body, `${actions}${k.url ? `<a class="btn ghost wide" href="${esc(k.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : ''}`);
}
async function subSend(final) {
  const k = subTask();
  const d = subUi.data;
  if (!k || !d || subUi.busy) return;
  const aid = encodeURIComponent(k.moodleId);
  try {
    let itemid = 0;
    for (const [i, f] of subUi.files.entries()) {
      subUi.busy = subUi.files.length > 1 ? `מעלה קובץ ${i + 1} מתוך ${subUi.files.length}…` : 'מעלה את הקובץ…'; subPaint();
      itemid = (await api('POST', `/api/assign/${aid}/files?name=${encodeURIComponent(f.name)}${itemid ? `&item=${itemid}` : ''}`, f, { 'content-type': f.type || 'application/octet-stream' })).itemid;
    }
    subUi.busy = 'שולח ל־Moodle…'; subPaint();
    const keep = d.submission.files.filter((f) => subUi.keep.has(f.filename)).map((f) => f.filename);
    const r = await api('POST', `/api/assign/${aid}/save`, {
      itemid, keep: itemid || keep.length !== d.submission.files.length ? keep : [], final: !!final, accept: subUi.accept,
      ...(d.rules?.text ? { text: subUi.text ?? '' } : {}), removeAll: !itemid && !keep.length && d.submission.files.length > 0,
    });
    S = r.state; d.submission = r.submission;
    subUi.files = []; subUi.keep = new Set(r.submission.files.map((f) => f.filename)); subUi.text = r.submission.text || '';
    subUi.busy = '';
    haptic();
    toast(r.submission.status === 'submitted' ? 'הוגש ל־Moodle ✓' : 'נשמר כטיוטה ב־Moodle');
    render(); subPaint();
  } catch (e) { subUi.busy = ''; subPaint(); toast(e.message, true); }
}

function taskSheet(k) {
  const st = S.plan.status[k.id];
  const s = taskState(k);
  const bad = s.cls === 'bad' || s.cls === 'warn';
  const c = course(k.courseId);
  const sid = String(k.id).replace(/[^\w-]/g, '_');
  const n = dueParts(k.due);
  return sheetFrame({
    skin: 'lagoon', glyph: GLYPH.study, tone: bad ? 'late' : '',
    time: k.done ? 'הושלם' : !k.due ? 'ללא מועד' : k.due > now() ? `<span class="sr">בעוד ${n.sr}</span><span aria-hidden="true">${roll(n.num)}<small>${n.unit}</small></span>` : 'עבר המועד',
    title: tx(k.title), sub: `${esc(KIND_LABEL[k.kind] || 'משימה')} · ${bad ? `<b class="k-warn">${s.label}</b>` : k.due ? `${esc(dayWord(k.due))} ${t1(fmtTime(k.due))}` : k.source === 'custom' ? 'בלי מועד הגשה' : 'אין מועד הגשה ב־Moodle'}${k.pinned ? ' · בעדיפות' : ''}${k.hidden ? ' · לא בתכנית' : ''}`,
    body: `<div class="sh-prog"><span class="k-bar" aria-hidden="true"><i style="--p:${pct(k.doneMin || 0, k.estimateMin || 0)}"></i></span><span class="sh-prog-l">נעשו ${k.doneMin ? dur(k.doneMin) : '0'} מתוך ${dur(k.estimateMin || 0)}</span></div>
      <ul class="sh-list">${shRow(IC3.flag, 'מועד', `${k.due ? `${fmtLongDay(k.due)}, ${t1(fmtTime(k.due))}` : k.source === 'custom' ? 'בלי מועד (לא נכנס לתכנית)' : 'לא נקבע ב־Moodle'}${k.dueEdited ? `<span class="sh-vnote">קבעת בעצמך · ב־Moodle: ${k.moodleDue ? `${esc(fmtDay(k.moodleDue))} ${t1(fmtTime(k.moodleDue))}` : 'אין מועד'}</span>` : ''}`)}${shRow(IC3.book, 'קורס', `<span dir="auto">${esc(c?.fullname || 'ללא קורס')}</span>`)}
      ${st && !k.done ? shRow(IC3.stack, 'בתכנית', `${st.planned === 1 ? 'מפגש אחד' : `${st.planned} מפגשים`}${st.unplaced ? `, <span class="late">${st.unplaced === 1 ? 'אחד לא נכנס' : `${st.unplaced} לא נכנסים`} לפני המועד</span>` : ''}`) : ''}
      ${st?.finishBy && !k.done ? shRow(IC3.done, 'לסיים עד', fmtWhen(st.finishBy)) : ''}</ul>
      ${!k.done ? `<div class="sh-hours">
        <label class="inline-field">צריך <input id="est-${sid}" class="num" type="number" min="0" step="0.5" value="${k.estimateMin / 60}" data-change="estimate" data-id="${esc(k.id)}"> שעות</label>
        <label class="inline-field">עשיתי <input id="done-${sid}" class="num" type="number" min="0" step="0.5" value="${(k.doneMin || 0) / 60}" data-change="doneHours" data-id="${esc(k.id)}"> שעות</label></div>` : ''}
      ${k.description ? `<p class="sh-note" dir="auto">${tx(k.description)}</p>` : ''}`,
    actions: taskActions(k),
  });
}
// The opened homework's buttons, in three groups (owner, 2026-12-13): what you do (hand in, done), the homework
// itself (its files, open or download, so you need not go through Moodle), then the rest in an even grid.
function taskActions(k) {
  const id = esc(k.id);
  const canSubmit = k.kind === 'assign' && S.connection && k.submit?.file !== false;
  const main = `<div class="sh-act-main">${canSubmit ? `<button type="button" class="btn primary" data-action="openSubmit" data-id="${id}">${k.submitted ? 'עדכון ההגשה' : 'הגשה'}</button>` : ''}<button type="button" class="btn${canSubmit ? '' : ' primary'}" data-action="taskDoneSheet" data-id="${id}">${k.done ? 'להחזיר לרשימה' : 'סיימתי'}</button></div>`;
  const files = (k.files || []).filter((f) => f.fileurl);
  const filesHtml = files.length ? `<ul class="sh-list sh-files" aria-label="קבצי המטלה">${files.map((f) => {
    // the name without its extension, which a Hebrew name would show reversed ("תרגיל בית txt.3"); the type goes below
    const [, name, ext] = /^(.*?)(?:\.([a-z0-9]{1,5}))?$/i.exec(f.filename);
    const meta = [ext ? ext.toUpperCase() : '', fmtSize(f.filesize)].filter(Boolean).join(' · ');
    return `<li><span class="sh-file-ic" aria-hidden="true">${IC2.file}</span><span class="sh-file-n">${fileLink(f, name || f.filename)}${meta ? `<small>${meta}</small>` : ''}</span>${downloadLink(f)}</li>`;
  }).join('')}</ul>` : '';
  const more = [
    k.url ? `<a class="btn" href="${esc(k.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : '',
    k.source !== 'custom' && !k.done ? `<button type="button" class="btn" data-action="editDue" data-id="${id}">${k.due ? 'שינוי מועד' : 'קביעת מועד'}</button>` : '',
    !k.done || k.pinned ? `<button type="button" class="btn" data-action="pinTask" data-id="${id}">${k.pinned ? 'הוצאה מהעדיפות' : 'נעיצה בעדיפות'}</button>` : '',
    k.source === 'custom' ? `<button type="button" class="btn" data-action="editTask" data-id="${id}">עריכה</button>`
      : k.hidden ? `<button type="button" class="btn" data-action="unhideTask" data-id="${id}">החזרה לתכנית</button>`
      : `<button type="button" class="btn quiet" data-action="hideTask" data-id="${id}">הסתרה מהתכנית</button>`,
  ].filter(Boolean);
  return `${main}${filesHtml}${more.length ? `<div class="sh-act-more">${more.join('')}</div>` : ''}`;
}
function examSheet(e) {
  const st = S.plan.status[e.id];
  const prep = (e.prepHours ?? 10) * 60;
  const d = Math.max(0, Math.round((sod(e.date) - sod(now())) / DAY));
  const next = S.plan.sessions.filter((x) => x.kind === 'exam' && x.refId === e.id && x.start > now()).sort((a, b) => a.start - b.start)[0];
  const [cls, lbl] = st ? ({ 'on-track': ['', ''], tight: ['warn', 'צפוף'] }[st.state] || ['bad', 'אין מספיק זמן']) : ['', ''];
  return sheetFrame({
    skin: 'ember', glyph: GLYPH.exam,
    time: e.date > now() ? `<span class="sr">בעוד ${d} ימים</span><span aria-hidden="true">${roll(String(d))}<small>${d === 1 ? 'יום' : 'ימים'}</small></span>` : 'עבר',
    title: tx(e.title || 'מבחן'), sub: `${esc(fmtLongDay(e.date))} · ${t1(fmtTime(e.date))}${lbl ? ` · <b class="k-warn">${lbl}</b>` : ''}`,
    body: `${prep > 0 ? `<div class="sh-prog"><span class="k-bar" aria-hidden="true"><i style="--p:${pct(e.doneMin || 0, prep)}"></i></span><span class="sh-prog-l">הכנה ${e.doneMin ? dur(e.doneMin) : '0'} מתוך ${dur(prep)}</span></div>` : ''}
      <ul class="sh-list">${shRow(IC3.book, 'קורס', `<span dir="auto">${esc(course(e.courseId)?.fullname || 'ללא קורס')}</span>`)}${shRow(IC3.pin, 'מיקום', e.location ? `<span dir="auto">${esc(e.location)}</span>` : '')}
      ${st ? shRow(IC3.stack, 'בתכנית', st.planned === 1 ? 'מפגש לימוד אחד' : `${st.planned} מפגשי לימוד`) : ''}${next ? shRow(IC3.clock, 'המפגש הבא', `${esc(fmtDay(next.start))}, ${trMs(next.start, next.end)}`) : ''}</ul>`,
    actions: `<button type="button" class="btn primary wide" data-action="editExam" data-id="${esc(e.id)}">עריכת המבחן</button><a class="btn ghost wide" href="#/study" data-action="go" data-href="#/study">לתכנית ההכנה</a>`,
  });
}
function offerSheet() {
  const g = offerGap;
  const sg = g.sug;
  const t = now();
  const start = Math.max(g.start, Math.floor(t / 60000) * 60000);
  const len = Math.min(g.free, Number(S.user.settings.sessionMin) || 50);
  const k = sg.task;
  const e = sg.exam;
  const st = k ? S.plan.status[k.id] : null;
  const left = k ? Math.max(0, (k.estimateMin || 0) - (k.doneMin || 0)) : e ? Math.max(0, (e.prepHours ?? 10) * 60 - (e.doneMin || 0)) : 0;
  const isNow = g.start <= t;
  return sheetFrame({
    skin: 'lagoon', glyph: GLYPH.study,
    time: `${t1(`${fmtTime(start)}–${fmtTime(g.end)}`)}`,
    title: tx(sg.title), sub: `${dur(g.free)} פנויות${isNow ? ' עכשיו' : ` ${rel(g.start)}`}`,
    body: `<ul class="sh-list">${shRow(IC3.book, 'קורס', `<span dir="auto">${esc(cname(sg.courseId) || 'ללא קורס')}</span>`)}
      ${k ? shRow(IC3.flag, 'להגשה', rel(k.due)) : e ? shRow(IC3.flag, 'המבחן', fmtLongDay(e.date)) : ''}
      ${left ? shRow(IC3.clock, 'נשאר לעשות', dur(left)) : ''}
      ${st?.unplaced ? shRow(IC3.stack, 'בתכנית', `<span class="late">${st.unplaced === 1 ? 'מפגש אחד לא נכנס' : `${st.unplaced} מפגשים לא נכנסים`} לפני המועד</span>`) : ''}</ul>
      <p class="sh-note">מפגש של ${dur(len)}, עד ${t1(fmtTime(start + len * 60000))}. בסוף, ״עשיתי״ רושם את הזמן.</p>`,
    actions: `<button type="button" class="btn primary wide" data-action="startFocus" data-s="${start}" data-len="${len}">${isNow ? 'לעבוד על זה עכשיו' : `לעבוד על זה ב־${fmtTime(start)}`}</button>
      <button type="button" class="btn ghost wide" data-action="closeSheet">לא עכשיו</button>`,
  });
}
function newsSheet(n) {
  if (n.source === 'feedback') return sheetFrame({
    skin: 'indigo', glyph: FB_IC, kind: 'משוב',
    title: tx(n.subject), sub: esc(fmtWhen(n.time)),
    body: `<div class="sh-prose" dir="auto">${prose(n.message)}</div>`,
    actions: `<a class="btn wide" href="#/news" data-action="go" data-href="#/news">לכל ההודעות</a><button type="button" class="btn danger wide" data-action="fbDelete" data-id="${esc(n.fid)}">מחיקת המשוב</button>`,
  });
  if (n.source === 'library') return sheetFrame({
    skin: 'indigo', glyph: LIB_GLYPH, kind: 'הספרייה', tone: n.ok === false ? 'late' : '',
    title: tx(n.subject), sub: `חדרי לימוד · ${rel(n.time)}`,
    body: `${n.message ? `<div class="sh-prose" dir="auto">${tx(n.message)}</div>` : ''}`,
    actions: n.ask ? (libSh().asks.some((a) => a.id === n.ask) ? `<button type="button" class="btn primary wide" data-action="lshApprove" data-id="${esc(n.ask)}">אישור</button>
        <button type="button" class="btn ghost wide" data-action="lshDecline" data-id="${esc(n.ask)}">לא עכשיו</button>` : '<a class="btn wide" href="#/library" data-action="go" data-href="#/library">לחדרי לימוד</a>')
      : n.pair ? '<a class="btn primary wide" href="#/library" data-action="go" data-href="#/library">לראות את ההזמנות שלו/ה</a>'
      : `<a class="btn primary wide" href="#/library" data-action="go" data-href="#/library">להזמנות שלי</a>${n.url ? `<a class="btn ghost wide" href="${esc(n.url)}" target="_blank" rel="noopener">פתיחה באתר הספרייה</a>` : ''}`,
  });
  if (n.source === 'gmail') return sheetFrame({
    skin: 'graphite', glyph: MAIL_IC, kind: 'Gmail',
    title: tx(n.subject), sub: `<span dir="auto">${esc(n.author || n.fromEmail)}</span> · ${rel(n.time)}`,
    body: `<ul class="sh-list">${shRow(IC3.person, 'מאת', `<span dir="auto">${esc(n.author)}</span>${n.fromEmail && n.fromEmail !== n.author ? ` <bdi dir="ltr" class="muted">${esc(n.fromEmail)}</bdi>` : ''}`)}${shRow(IC3.clock, 'התקבל', esc(fmtWhen(n.time)))}</ul>
      ${n.message ? `<div class="sh-prose" dir="auto">${tx(n.message)}…</div><p class="hint">זו תצוגה מקדימה. ההודעה המלאה ב־Gmail.</p>` : ''}`,
    actions: `<a class="btn wide" href="${esc(n.url)}" target="_blank" rel="noopener">פתיחה ב־Gmail</a><a class="btn ghost wide" href="#/news" data-action="go" data-href="#/news">לכל ההודעות</a>`,
  });
  return sheetFrame({
    skin: 'graphite', glyph: QA.bell,
    title: tx(n.subject), sub: `<span dir="auto">${esc(n.courseId ? cname(n.courseId) : 'התראה')}</span>${n.author ? ` · <span dir="auto">${esc(n.author)}</span>` : ''} · ${rel(n.time)}`,
    body: `${n.brief ? `<p class="sh-brief" dir="auto">${tx(n.brief)}</p>` : ''}${n.message ? `<div class="sh-prose" dir="auto">${prose(n.message)}</div>` : ''}`,
    actions: `${n.url ? `<a class="btn wide" href="${esc(n.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : ''}<a class="btn ghost wide" href="#/news" data-action="go" data-href="#/news">לכל ההודעות</a>`,
  });
}

// ===== Timetable =====

function layoutDay(evts) {
  // Assign overlapping events to side-by-side lanes.
  const sorted = [...evts].sort((a, b) => a.start - b.start || b.end - a.end);
  let cluster = [];
  let clusterEnd = -Infinity;
  const flush = () => {
    const lanes = [];
    for (const e of cluster) {
      let lane = lanes.findIndex((end) => end <= e.start);
      if (lane === -1) { lane = lanes.length; lanes.push(0); }
      lanes[lane] = e.end;
      e._lane = lane;
    }
    for (const e of cluster) e._lanes = lanes.length;
    cluster = [];
  };
  for (const e of sorted) {
    if (e.start >= clusterEnd) { flush(); clusterEnd = -Infinity; }
    cluster.push(e);
    clusterEnd = Math.max(clusterEnd, e.end);
  }
  flush();
  return sorted;
}

function evTitle(e) { return e._t === 'study' ? e.title : (e.title || course(e.courseId)?.fullname || 'שיעור'); }
function evClass(e) {
  const t = now();
  return [e._t === 'study' ? 'study' : e._t === 'moodle' ? 'moodle' : '', e.end <= t ? 'past' : '', e.start <= t && e.end > t ? 'now' : ''].filter(Boolean).join(' ');
}
function evAria(e) {
  const parts = [evTitle(e), `${DAYS[new Date(e.start).getDay()]} ${fmtTime(e.start)} עד ${fmtTime(e.end)}`];
  if (e._t === 'study') parts.push(`לימוד מתוכנן, ${KIND_LABEL[e.kind] || ''}`);
  else { if (e.location) parts.push(`מיקום ${e.location}`); if (e.lecturer) parts.push(`מרצה ${e.lecturer}`); if (e._t === 'moodle') parts.push('מהיומן של Moodle'); }
  return parts.join(', ');
}

async function viewTimetable() {
  const set = S.user.settings;
  const sv = viewedSched();
  if (sv && !sv.active) return `${largeTitle('מערכת שעות', `<span dir="auto">${esc(sv.name)}</span> · ${nClasses(sv.entries.length)} בשבוע`, '', true)}${schedBar(sv)}${schedPreview(sv)}`;
  const ws = addDays(weekStartOf(now()), ui.weekOffset * 7);
  const we = addDays(ws, 7);
  const { classes } = await api('GET', `/api/schedule?from=${ws}&to=${we}`);
  const today = sod(now());
  spineMap = new Map();
  offerGap = null;
  motionFlags = {};
  weekEvents = [...classes.map((c) => ({ ...c, _t: c.source })), ...(ui.showStudy ? S.plan.sessions.filter((s) => s.start >= ws && s.start < we).map((s) => ({ ...s, _t: 'study' })) : [])];
  const tk = ticker(ws, classes, null);
  const days = tk.days;
  const sel = days.includes(ui.ttDay) ? ui.ttDay : days.includes(today) ? today : days[0];
  const selIdx = days.indexOf(sel);
  const tkHtml = ticker(ws, classes, sel).html;

  const pages = days.map((d) => {
    const items = dayItems(d, classes, { study: ui.showStudy });
    const cls = items.filter((x) => x._t === 'class');
    const mins = cls.reduce((a, x) => a + (x.end - x.start) / 60000, 0);
    return `<section class="page" data-day="${d}" aria-label="יום ${DAYS[new Date(d).getDay()]}, ${F_DM.format(new Date(d))}">
      <h2 class="page-h">יום ${DAYS[new Date(d).getDay()]}<span class="ph-d">${F_DM.format(new Date(d))}${d === today ? ' · היום' : ''}</span><span class="ph-s">${cls.length ? `${cls.length === 1 ? 'שיעור אחד' : `${cls.length} שיעורים`} · ${dur(mins)}` : ''}</span></h2>
      ${dayBlocks(d, items)}</section>`;
  }).join('');

  // Week overview (pull the ticker down): 6 columns of thin, time-proportional capsules.
  let h0 = Number(set.dayStartHour) || 8;
  let h1 = Number(set.dayEndHour) || 21;
  for (const e of weekEvents) { h0 = Math.min(h0, new Date(e.start).getHours()); h1 = Math.max(h1, Math.ceil(new Date(e.end).getHours() + new Date(e.end).getMinutes() / 60)); }
  h1 = Math.min(24, Math.max(h1, h0 + 1));
  const pct = (ms, d) => (((ms - d) / 3600_000 - h0) / (h1 - h0)) * 100;
  const week = `<div class="wk${ui.wkOpen ? ' open' : ''}" id="wk" ${ui.wkOpen ? '' : 'inert'}><div class="wk-in"><div class="wk-grid" style="--n:${days.length}">${days.map((d, i) => {
    const evs = weekEvents.filter((e) => e.start >= d && e.start < addDays(d, 1));
    return `<button type="button" class="wk-col${d === today ? ' today' : ''}" data-action="wkPick" data-i="${i}" aria-label="יום ${DAYS[new Date(d).getDay()]}: ${evs.filter((e) => e._t !== 'study').length} שיעורים">
      ${evs.map((e) => `<i class="wk-cap${e._t === 'study' ? ' study' : ''}${e.end <= now() ? ' past' : ''}" style="${cstyle(e.courseId, e.color)};top:${pct(e.start, d).toFixed(2)}%;height:${Math.max(2.5, pct(e.end, d) - pct(e.start, d)).toFixed(2)}%"></i>`).join('')}
      ${d === today && now() > d + h0 * 3600_000 && now() < d + h1 * 3600_000 ? `<i class="wk-now" data-r="${h0},${h1}" style="top:${pct(now(), d).toFixed(2)}%"></i>` : ''}</button>`;
  }).join('')}</div></div></div></div>`;

  const entries = [...S.user.timetable].sort((a, b) => ((Number(a.day) - Number(set.weekStart) + 7) % 7) - ((Number(b.day) - Number(set.weekStart) + 7) % 7) || a.start.localeCompare(b.start));
  const sug = S.timetableSuggestions;
  const range = ltrRuns(esc((() => { try { return F_DM.formatRange(new Date(ws), new Date(addDays(ws, 6))); } catch { return `${F_DM.format(new Date(ws))} – ${F_DM.format(new Date(addDays(ws, 6)))}`; } })()));
  return `
  ${largeTitle('מערכת שעות', range, `<button type="button" class="tint-btn" data-action="addClass" aria-label="הוספת שיעור">${IC3.plus}</button>`, true)}
  ${sv ? schedBar(sv) : ''}
  <div class="tt">
    <div class="tt-tick" id="ttTick">
      <div class="ticker" role="group" aria-label="בחירת יום" style="--sel:${selIdx}"><span class="tk-ind" aria-hidden="true"></span>${tkHtml}</div>
      <button type="button" class="wk-handle" data-action="wkToggle" aria-expanded="${!!ui.wkOpen}" aria-controls="wk"><span class="sr">תצוגת שבוע</span><i aria-hidden="true"></i></button>
      ${week}
    </div>
    <div class="pager" id="pager" tabindex="-1">${pages}</div>
  </div>
  <div class="tt-tools">
    <div class="seg" role="group" aria-label="ניווט בין שבועות"><button type="button" data-action="week" data-d="-1" aria-label="שבוע קודם">${IC.prev}</button><button type="button" data-action="week" data-d="0" class="${ui.weekOffset === 0 ? 'on' : ''}" aria-pressed="${ui.weekOffset === 0}">השבוע</button><button type="button" data-action="week" data-d="1" aria-label="שבוע הבא">${IC.next}</button></div>
    ${switchInput('data-change="toggleStudy" id="toggleStudy"', 'זמני לימוד', ui.showStudy)}
  </div>
  ${sug.length ? `<div class="banner info"><span>נמצאו ${sug.length} שיעורים קבועים ביומן של Moodle.</span><button class="btn sm" data-action="importClasses">בדיקה והוספה</button></div>` : ''}
  <section class="group-sec" aria-labelledby="clsH">
    <h2 class="group-h" id="clsH">שיעורים קבועים</h2>
    ${entries.length ? `<ul class="group">${entries.map((e) => `<li><button type="button" class="g-row" data-action="editClass" data-id="${e.id}" style="${cstyle(e.courseId, e.color)}">
      <span class="g-swatch" aria-hidden="true"></span><span class="g-main"><span class="g-title" dir="auto">${esc(course(e.courseId)?.fullname || e.title)}</span>
      <span class="g-sub">יום ${DAYS_SHORT[e.day]} · ${tr(esc(e.start), esc(e.end))} · ${TYPE_LABEL[e.type] || esc(e.type || '')}</span></span>${IC3.chevL}</button></li>`).join('')}</ul>
      <p class="group-foot">לחיצה על שורה לעריכה.</p>`
    : `<p class="quiet">עוד אין שיעורים קבועים. אפשר להוסיף עם הכפתור ״+״ למעלה${sug.length ? ', או לייבא את מה שנמצא ב־Moodle' : ''}.</p>`}
  </section>`;
}

// A day page: Linear-style blocks on an hour grid (radius 8, veil fill, hairline, a course-colour tail at 20%; research §3.2).
const BLK_PX = 1.1; // px per minute
// Tap a free time on a day's grid (owner's request, 2026-12-01): a sheet offers the open homework and the coming exams,
// or anything else, and puts it in that slot as an own item (user.dayPlans). ttDayItems keeps what each page shows.
const ttDayItems = new Map();
function dayBlocks(d, items) {
  ttDayItems.set(d, items);
  const set = S.user.settings;
  const hOf = (ms) => (ms - d) / 3600_000;
  let h0;
  let h1;
  if (!items.length) { // an empty day still gets its study hours, so a free slot can be tapped
    h0 = Math.max(0, Math.min(23, Number(set.dayStartHour) || 8));
    h1 = Math.min(24, Math.max(h0 + 5, Number(set.dayEndHour) || 21));
  } else {
    h0 = Math.max(0, Math.floor(Math.min(...items.map((x) => hOf(x.start)))) - 1);
    h1 = Math.min(24, Math.ceil(Math.max(...items.map((x) => hOf(x.end)))) + 1);
  }
  items.forEach((x) => spineMap.set(itemKey(x), x));
  if (h1 - h0 < 5) h1 = Math.min(24, h0 + 5);
  const y = (ms) => (hOf(ms) - h0) * 60 * BLK_PX;
  const t = now();
  const lines = Array.from({ length: h1 - h0 + 1 }, (_, i) => `<i class="hl" style="top:${(i * 60 * BLK_PX).toFixed(1)}px"><span><bdi dir="ltr">${String(h0 + i).padStart(2, '0')}:00</bdi></span></i>`).join('');
  const blocks = layoutDay(items).map((x) => {
    const top = y(x.start);
    const h = Math.max(46, y(x.end) - top - 3);
    const isNow = x.start <= t && x.end > t;
    const cls = ['blk', `b-${x._t}`, isNow ? 'now' : '', x.end <= t ? 'past' : '', x._t === 'class' && x.source === 'moodle' ? 'moodle' : '', x.cancelled ? 'cx-off' : '', x.change && !x.cancelled ? 'cx-chg' : ''].filter(Boolean).join(' ');
    const lane = x._lanes > 1 ? `--lane:${x._lane};--lanes:${x._lanes};` : '';
    const sub = x._t === 'class' ? (x.location ? `<span dir="auto">${esc(x.location)}</span>` : esc(typeWord(x))) : esc(KIND_LABEL[x.kind] || typeWord(x));
    return `<button type="button" class="${cls}" style="top:${top.toFixed(1)}px;height:${h.toFixed(1)}px;${lane}${cstyle(x.courseId, x.color)};--p:${isNow ? ((t - x.start) / (x.end - x.start)).toFixed(3) : 0}" data-action="openItem" data-k="${esc(itemKey(x))}" data-s="${x.start}" data-e="${x.end}">
      <span class="blk-t" dir="auto">${tx(itemTitle(x))}</span><span class="blk-m">${isNow ? '<b class="live">עכשיו</b> · ' : ''}${trMs(x.start, x.end)} · ${sub}</span></button>`;
  }).join('');
  return `${items.length ? '' : '<p class="quiet day-empty">אין שיעורים ביום הזה. לחיצה על שעה פנויה מוסיפה לה משהו.</p>'}<div class="grid" style="height:${((h1 - h0) * 60 * BLK_PX).toFixed(1)}px" data-h0="${h0}" data-h1="${h1}" data-d="${d}" data-action="ttSlot" aria-label="לחיצה על שעה פנויה להוספה">${lines}${blocks}</div>`;
}
// The free span around a tapped time on day d: from the half hour tapped to the next busy item (or the day's end).
// Past hours too (owner 2026-12-02): a weekly session can start on a day that already went by.
function freeSlotAt(d, ms) {
  const items = [...(ttDayItems.get(d) || []).filter((x) => x._t !== 'exam' && !x.lib && !x.cancelled), ...examBusy(d)].filter((x) => !(x._t === 'mine' && x.done));
  let start = Math.floor(ms / (30 * 60000)) * 30 * 60000;
  const inside = items.find((x) => x.start <= start && x.end > start);
  if (inside) start = inside.end;
  const end = Math.min(addDays(d, 1) - 60000, ...items.filter((x) => x.start >= start).map((x) => x.start));
  return end - start >= 15 * 60000 ? { start, end } : null;
}
// Length and "every week" for the item to place (owner, 2026-12-02): only lengths that fit the free time, plus "until"
// its end. The choice lives in ttSlotNow ({ start, end, len, weekly }) and moves the dashed rectangle as it changes.
const SLOT_LENS = [30, 45, 60, 90, 120];
const slotWin = (slot) => Math.round((slot.end - slot.start) / 60000);
// The default is the button nearest the session length setting (50 min by default → 45′), so one is always chosen.
const slotDefaultLen = (slot) => {
  const want = Number(S.user.settings.sessionMin) || 50;
  const win = slotWin(slot);
  return [...SLOT_LENS.filter((m) => m < win), win].reduce((a, m) => (Math.abs(m - want) < Math.abs(a - want) ? m : a));
};
const lenLabel = (m) => (m < 60 ? `${m}′` : `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`);
function slotLenRow(slot) {
  const win = slotWin(slot);
  const opts = SLOT_LENS.filter((m) => m < win);
  return `<div class="slot-len" role="group" aria-label="כמה זמן">${[...opts, win].map((m) => `<button type="button" class="chip" data-action="slotLen" data-min="${m}" aria-pressed="${m === slot.len}">${m === win ? `עד ${t1(fmtTime(slot.end))}` : lenLabel(m)}</button>`).join('')}</div>`;
}
function slotSheet(slot) {
  const len = slot.len;
  // Every open task (also those without a due date), soonest first; the list scrolls and has a search.
  const tasks = S.tasks.filter((t) => !t.done && (!t.due || t.due > now()) && !course(t.courseId)?.hidden).sort((a, b) => (a.due || Infinity) - (b.due || Infinity));
  const exams = (S.user.exams || []).filter((e) => e.date > slot.start && e.date - slot.start < 60 * DAY).sort((a, b) => a.date - b.date).slice(0, 4);
  const row = (kind, id, courseId, title, sub) => `<li data-hay="${esc(`${title} ${cname(courseId) || ''}`.toLowerCase())}"><button type="button" class="g-row" data-action="slotPick" data-kind="${kind}" data-id="${esc(id)}" style="${cstyle(courseId)}">
    <span class="g-swatch" aria-hidden="true"></span><span class="g-main"><span class="g-title" dir="auto">${tx(title)}</span><span class="g-sub">${sub}</span></span>${IC3.plus}</button></li>`;
  return sheetFrame({
    skin: 'indigo', glyph: GLYPH.mine, kind: 'זמן פנוי', tone: 'compact',
    title: `מה לעשות ב־<span id="slotRange">${t1(`${fmtTime(slot.start)}–${fmtTime(slot.start + len * 60000)}`)}</span>?`,
    sub: `יום ${DAYS[new Date(slot.start).getDay()]}, ${F_DM.format(new Date(slot.start))} · זמן פנוי: ${dur((slot.end - slot.start) / 60000)}`,
    body: `${slotLenRow(slot)}<div class="slot-wk">${switchInput('data-change="slotWeekly" id="slotWeekly"', 'כל שבוע', !!slot.weekly)}</div>
      ${tasks.length + exams.length > 3 ? `<label class="search slot-search"><span class="sr">חיפוש משימה</span>${IC2.search}<input type="search" id="slotSearch" placeholder="חיפוש משימה או קורס" autocomplete="off" data-input="slotSearch"></label>` : ''}
      <div class="slot-scroll" id="slotScroll">
      ${tasks.length ? `<h3 class="slot-h">שיעורי בית</h3><ul class="group slot-list">${tasks.map((k) => row('task', k.id, k.courseId, k.title, [cname(k.courseId) ? `<span dir="auto">${esc(cname(k.courseId))}</span>` : '', k.due ? `להגשה ${rel(k.due)}` : 'בלי מועד'].filter(Boolean).join(' · '))).join('')}</ul>` : ''}
      ${exams.length ? `<h3 class="slot-h">הכנה למבחן</h3><ul class="group slot-list">${exams.map((e) => row('exam', e.id, e.courseId, e.title || cname(e.courseId) || 'מבחן', `<span>המבחן ${fmtLongDay(e.date)}</span>`)).join('')}</ul>` : ''}
      <p class="quiet slot-none" hidden>לא נמצאה משימה כזו. ״משהו אחר…״ מוסיף כל דבר.</p></div>`,
    actions: `<button type="button" class="btn primary wide" data-action="slotOther">משהו אחר…</button>`,
  });
}
let ttSlotNow = null; // the slot the open sheet is about
// While the sheet is open, a dashed rectangle on the day's grid shows exactly where the item will go (owner,
// 2026-12-01). The page scrolls so it sits in the part of the screen the sheet leaves free.
function slotGhost(grid, d, slot) {
  document.querySelectorAll('.slot-ghost').forEach((x) => x.remove());
  const len = slot.len;
  const top = ((slot.start - d) / 60000 - Number(grid.dataset.h0) * 60) * BLK_PX;
  const g = document.createElement('div');
  g.className = 'blk slot-ghost';
  g.setAttribute('aria-hidden', 'true');
  g.style.cssText = `top:${top.toFixed(1)}px;height:${Math.max(30, len * BLK_PX - 3).toFixed(1)}px`;
  g.innerHTML = `<span class="blk-t">${IC3.plus}כאן</span><span class="blk-m">${trMs(slot.start, slot.start + len * 60000)}</span>`;
  grid.appendChild(g);
  return g;
}
// Once the sheet has risen, put the rectangle in the middle of what is left between the top bar and the sheet.
function slotReveal(g) {
  setTimeout(() => {
    if (!g.isConnected) return;
    const topBar = ($('.topbar')?.getBoundingClientRect().bottom || 80) + 8;
    const sheetTop = sheetEl.open && !isMac() ? sheetEl.getBoundingClientRect().top : window.innerHeight;
    const r = g.getBoundingClientRect();
    const target = topBar + Math.max(0, (sheetTop - topBar - r.height) / 2);
    window.scrollBy({ top: r.top - target, behavior: REDUCED() ? 'auto' : 'smooth' });
  }, 380);
}
sheetEl.addEventListener('close', () => { document.querySelectorAll('.slot-ghost, .wk-ghost').forEach((x) => x.remove()); });
// Open the free-time panel for `slot` on day d, with the dashed rectangle on whatever shows that day (Mac week card or
// phone day grid). Used by the Mac week click and the library room's card.
// The free span a click at height y (clientY; NaN = the window's start) of a Mac week free window would open.
function wkSlotAt(el, y) {
  const d = Number(el.dataset.d);
  const s0 = Number(el.dataset.s);
  const e0 = Number(el.dataset.e);
  const r = el.getBoundingClientRect();
  const at = Number.isFinite(y) ? s0 + Math.max(0, Math.min(1, (y - r.top) / r.height)) * (e0 - s0) : s0;
  const f = freeSlotAt(d, Math.max(at, s0));
  if (!f) return null;
  const slot = { start: Math.max(f.start, s0), end: Math.min(f.end, e0) };
  return slot.end - slot.start < 15 * 60000 ? null : slot;
}
// Hovering free time on the Mac week (owner 2026-12-02: "show which hours I'm selecting"): the dashed box a click would
// place, at the half hour under the mouse and the default length, with its hours. Gone while the panel is open.
let wkHoverKey = '';
function wkHover(e) {
  const wf = e.pointerType === 'mouse' && e.target.closest?.('.wf');
  const old = $('.wk-hover');
  const slot = wf && !$('.wk-ghost:not(.wk-hover)') ? wkSlotAt(wf, e.clientY) : null;
  if (!slot) { if (old) old.remove(); wkHoverKey = ''; return; }
  const len = slotDefaultLen(slot);
  const key = `${wf.dataset.d}:${slot.start}:${len}`;
  if (key === wkHoverKey && old) return;
  wkHoverKey = key;
  const d = Number(wf.dataset.d);
  const h0 = Number($('.wk-board')?.dataset.h0) || 0;
  const sm = Math.round((slot.start - d) / 60000 - h0 * 60);
  const html = `<div class="wb wb-mine wk-ghost wk-hover" aria-hidden="true" style="--s:${sm};--e:${sm + len};--lane:0;--lanes:1"><span class="wb-t">${IC3.plus}${trMs(slot.start, slot.start + len * 60000)}</span></div>`;
  if (old) old.remove();
  wf.parentElement.insertAdjacentHTML('beforeend', html);
}
document.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && (e.target.closest?.('.wf') || $('.wk-hover'))) wkHover(e); }, { passive: true });
document.addEventListener('pointerleave', () => { $('.wk-hover')?.remove(); wkHoverKey = ''; });
function openSlot(d, slot, opener = null) {
  ttSlotNow = { ...slot, len: slotDefaultLen(slot), weekly: false };
  document.querySelectorAll('.wk-ghost, .slot-ghost').forEach((x) => x.remove());
  const track = $(`.wd[data-d="${d}"] .wd-tr`);
  if (track) {
    const h0 = Number($('.wk-board')?.dataset.h0) || 0;
    const sm = Math.round((slot.start - d) / 60000 - h0 * 60);
    track.insertAdjacentHTML('beforeend', `<div class="wb wb-mine wk-ghost" aria-hidden="true" style="--s:${sm};--e:${sm + ttSlotNow.len};--lane:0;--lanes:1"><span class="wb-t">${IC3.plus}כאן</span><span class="wb-m">${trMs(slot.start, slot.start + ttSlotNow.len * 60000)}</span></div>`);
  }
  const grid = !isMac() && $(`.grid[data-d="${d}"]`);
  const ghost = grid ? slotGhost(grid, d, ttSlotNow) : null;
  openSheet(slotSheet(ttSlotNow), opener);
  if (ghost) slotReveal(ghost);
}
// The chosen length changed: the sheet's time range, its buttons and the rectangle follow, without rebuilding the list.
function slotLenChanged() {
  const slot = ttSlotNow;
  const r = $('#slotRange');
  if (r) r.innerHTML = t1(`${fmtTime(slot.start)}–${fmtTime(slot.start + slot.len * 60000)}`);
  document.querySelectorAll('[data-action="slotLen"]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.min) === slot.len)));
  const g = $('.slot-ghost');
  if (g) { g.style.height = `${Math.max(30, slot.len * BLK_PX - 3).toFixed(1)}px`; g.querySelector('.blk-m').innerHTML = trMs(slot.start, slot.start + slot.len * 60000); }
  const w = $('.wk-ghost');
  if (w) { w.style.setProperty('--e', String(Number(w.style.getPropertyValue('--s')) + slot.len)); w.querySelector('.wb-m').innerHTML = trMs(slot.start, slot.start + slot.len * 60000); }
}

// Pager ⇄ ticker: the indicator follows the scroll continuously; the selected day is stored when the scroll settles.
function initPager() {
  const pager = $('#pager');
  const tick = $('#ttTick .ticker');
  if (!pager || !tick) return;
  const btns = [...tick.querySelectorAll('.tk')];
  const ind = tick.querySelector('.tk-ind');
  const pages = [...pager.children];
  const w = () => pager.clientWidth || 1;
  const posAt = (f) => {
    const i = Math.max(0, Math.min(btns.length - 1, Math.floor(f)));
    const j = Math.min(btns.length - 1, i + 1);
    const k = f - i;
    return btns[i].offsetLeft + (btns[j].offsetLeft - btns[i].offsetLeft) * k;
  };
  // Preview (owner 2026-11-26: "it sometimes passes the next day and lands in between"): while a swipe runs only the
  // indicator moves; changing the pager's height and the pages' inert state mid-swipe changed the snap container under
  // the finger, which can break iOS's snapping. Those wait for the scroll to settle (sync(true)), and a swipe that still
  // ends between two days glides onto the nearest one.
  const calm = document.documentElement.classList.contains('v2');
  const sync = (settled = !calm) => {
    const f = Math.abs(pager.scrollLeft) / w();
    ind.style.transform = `translateX(${posAt(f)}px)`;
    ind.style.width = `${btns[0].offsetWidth}px`;
    const idx = Math.round(f);
    btns.forEach((b, i) => b.setAttribute('aria-pressed', String(i === idx)));
    if (!settled) return;
    pages.forEach((p, i) => { p.inert = i !== idx; });
    if (pages[idx]) pager.style.height = `${pages[idx].offsetHeight}px`;
  };
  const sel = Math.max(0, btns.findIndex((b) => b.getAttribute('aria-pressed') === 'true'));
  pager.scrollLeft = -sel * w(); // RTL: scrollLeft runs negative
  ind.classList.remove('ready');
  sync(true);
  requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.add('ready')));
  let raf = 0;
  let settle = 0;
  pager.addEventListener('scroll', () => {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => sync());
    clearTimeout(settle);
    settle = setTimeout(() => {
      const f = Math.abs(pager.scrollLeft) / w();
      const idx = Math.round(f);
      if (calm && Math.abs(f - idx) > 0.01) { goToPage(idx); return; } // stopped between two days: onto the nearest (its scroll settles again)
      sync(true);
      ui.ttDay = Number(pages[idx]?.dataset.day);
      placeNowIn(pages[idx]);
    }, calm ? 160 : 120);
  }, { passive: true });
  placeNowIn(pages[sel]);
  // Pull the ticker down → week overview; push it up → close.
  const tt = $('#ttTick');
  let pull = null;
  tt.addEventListener('pointerdown', (e) => { if (e.target.closest('.wk')) return; pull = { y: e.clientY, x: e.clientX, id: e.pointerId }; });
  tt.addEventListener('pointermove', (e) => {
    if (!pull || e.pointerId !== pull.id) return;
    const dy = e.clientY - pull.y;
    if (Math.abs(e.clientX - pull.x) > Math.abs(dy)) return;
    if ((dy > 28 && !ui.wkOpen) || (dy < -28 && ui.wkOpen)) { pull = null; toggleWeek(); }
  });
  ['pointerup', 'pointercancel'].forEach((t) => tt.addEventListener(t, () => { pull = null; }));
}
function placeNowIn(page) { // only the visible day carries the now-line (if it is today)
  document.querySelectorAll('.page .now-l').forEach((n) => n.remove());
  if (!page || Number(page.dataset.day) !== sod(now())) return;
  const grid = page.querySelector('.grid');
  if (!grid) return;
  const t = now();
  const y = ((t - sod(t)) / 3600_000 - Number(grid.dataset.h0)) * 60 * BLK_PX;
  if (y < 0 || y > grid.offsetHeight) return;
  grid.insertAdjacentHTML('beforeend', `<div class="now-l" aria-hidden="true" style="transform:translateY(${y.toFixed(1)}px)"><span><bdi dir="ltr">${fmtTime(t)}</bdi></span></div>`);
  grid.querySelectorAll('.hl').forEach((h) => h.querySelector('span').style.visibility = Math.abs(parseFloat(h.style.top) - y) < 16 ? 'hidden' : '');
  grid.querySelectorAll('.blk.now').forEach((b) => b.style.setProperty('--p', Math.max(0, Math.min(1, (t - b.dataset.s) / (b.dataset.e - b.dataset.s))).toFixed(3)));
}
function toggleWeek(force) {
  ui.wkOpen = force ?? !ui.wkOpen;
  const wk = $('#wk');
  const h = $('.wk-handle');
  if (!wk) return;
  wk.classList.toggle('open', !!ui.wkOpen);
  wk.inert = !ui.wkOpen;
  h?.setAttribute('aria-expanded', String(!!ui.wkOpen));
}
function goToPage(i, smooth = true) {
  const pager = $('#pager');
  if (!pager) return;
  pager.scrollTo({ left: -i * pager.clientWidth, behavior: smooth && !REDUCED() ? 'smooth' : 'instant' });
}

function classForm(e = {}) {
  const c = course(e.courseId);
  return `<div class="form">${lecturersDatalist()}
    <label class="field">קורס<select name="courseId" data-fill-lecturer>${courseOptions(e.courseId)}</select></label>
    <div class="two"><label class="field">שם<input type="text" name="title" value="${esc(e.title || '')}" placeholder="${esc(c ? c.fullname : 'לדוגמה: הרצאה')}" dir="auto"></label>
    <label class="field">סוג<select name="type">${['lecture', 'tutorial', 'lab', 'seminar', 'other'].map((t) => `<option value="${t}" ${e.type === t ? 'selected' : ''}>${TYPE_LABEL[t]}</option>`).join('')}</select></label></div>
    <div class="two"><label class="field">יום<select name="day">${DAYS.map((d, i) => `<option value="${i}" ${Number(e.day) === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
    <div class="two"><label class="field">התחלה<input type="time" name="start" value="${esc(e.start || '10:00')}" required></label><label class="field">סיום<input type="time" name="end" value="${esc(e.end || '12:00')}" required></label></div></div>
    <label class="field">מיקום (בניין, חדר)<input type="text" name="location" value="${esc(e.location || '')}" placeholder="לדוגמה: וולפסון 206" dir="auto"></label>
    <label class="field">מרצה<input type="text" name="lecturer" list="lecturers" value="${esc(e.lecturer || '')}" dir="auto"></label>
  </div>`;
}
function classPayload(d) {
  const c = course(d.courseId);
  return { ...d, day: Number(d.day), courseId: d.courseId ? Number(d.courseId) : null, title: d.title || c?.fullname || TYPE_LABEL[d.type] };
}
function validClass(d) {
  if (!d.start || !d.end || d.end <= d.start) { toast('שעת הסיום צריכה להיות אחרי שעת ההתחלה.', true); return false; }
  return true;
}

function openClassModal(entry) {
  openModal({
    title: entry?.id ? 'עריכת שיעור' : 'הוספת שיעור קבוע', skin: 'indigo',
    body: classForm(entry || { day: new Date().getDay() }),
    onSubmit: (d) => {
      if (!validClass(d)) return false;
      if (entry?.id) mutate('PUT', `/api/timetable/${entry.id}`, classPayload(d), 'השיעור עודכן');
      else mutate('POST', '/api/timetable', classPayload(d), 'השיעור נוסף');
    },
    danger: entry?.id ? { label: 'מחיקה', onClick: () => mutate('DELETE', `/api/timetable/${entry.id}`, undefined, 'השיעור נמחק') } : null,
  });
}

// ===== shared pieces for the inner screens =====

// Large title (iOS): scrolls away with the content; the inline title fades into the top bar (scroll-driven, IO fallback).
function largeTitle(title, sub, actions = '', wall = true) {
  return `<header class="lt${wall ? ' on-wall' : ''}"><div class="lt-text"><h1 class="lt-h">${title}</h1>${sub ? `<p class="lt-sub">${sub}</p>` : ''}</div>${actions ? `<div class="lt-actions">${actions}</div>` : ''}</header>`;
}
function pageHead(title, sub, actions = '') { return largeTitle(title, sub, actions); }
// A quiet empty state: one sentence (and an action when there is one).
function emptyState(text, action = '') {
  return `<div class="empty-state"><span class="es-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.5l4 4 10-10"/></svg></span><p>${text}</p>${action}</div>`;
}
const IC2 = {
  check: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4 4 9-9.5"/></svg>',
  edit: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19l1-4.25L15.75 5a1.77 1.77 0 0 1 2.5 0l.75.75a1.77 1.77 0 0 1 0 2.5L9.25 18 5 19z"/><path d="M14 6.75l3.25 3.25"/></svg>',
  hide: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12s3-6 8.5-6 8.5 6 8.5 6-3 6-8.5 6-8.5-6-8.5-6z"/><circle cx="12" cy="12" r="2.5"/><path d="M4.5 19.5l15-15"/></svg>',
  ext: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 5.5h5v5M18.5 5.5l-8 8M16 13.5v4a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 5 17.5v-8A1.5 1.5 0 0 1 6.5 8h4"/></svg>',
  search: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l4.5 4.5"/></svg>',
  star: '<svg class="ic star-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.9l2.45 5 5.5.8-3.98 3.88.94 5.48L12 16.48l-4.91 2.58.94-5.48L4.05 9.7l5.5-.8z"/></svg>',
  upload: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15.5V5M7.5 9.5L12 5l4.5 4.5M5 15.5v2A1.5 1.5 0 0 0 6.5 19h11a1.5 1.5 0 0 0 1.5-1.5v-2"/></svg>',
  trash: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l.75 12h8.5L17 7"/></svg>',
  download: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v10.5M7.5 11L12 15.5 16.5 11M5 19h14"/></svg>',
  file: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.75h7l4 4v11a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5 18.75v-13.5a1.5 1.5 0 0 1 1.5-1.5z"/><path d="M13.5 3.75v4h4"/></svg>',
  link: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.54 3.54 0 0 0-5-5l-1 1"/><path d="M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.54 3.54 0 0 0 5 5l1-1"/></svg>',
  folder: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.75 7.25a1.5 1.5 0 0 1 1.5-1.5h4l2 2h7.5a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5h-13.5a1.5 1.5 0 0 1-1.5-1.5z"/></svg>',
  page: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="3.75" width="14" height="16.5" rx="1.5"/><path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4"/></svg>',
  quiz: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.25"/><path d="M9.75 9.75a2.25 2.25 0 1 1 3 2.1c-.5.2-.75.6-.75 1.15v.5"/><circle cx="12" cy="16.25" r=".9" class="ic-fill"/></svg>',
  forum: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.25a1.5 1.5 0 0 1 1.5-1.5h12a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4 3.25v-3.25H6a1.5 1.5 0 0 1-1.5-1.5z"/></svg>',
  assign: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.25"/><path d="M8.25 12.25l2.5 2.5 5-5.25"/></svg>',
  logout: '<svg class="ic ic-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4.75H6.5A1.5 1.5 0 0 0 5 6.25v11.5a1.5 1.5 0 0 0 1.5 1.5H14M10 12h10M16.5 8.5L20 12l-3.5 3.5"/></svg>',
};
// In preview the hidden checkbox is a native switch: iOS 18 then gives the haptic tick a real switch gives.
const swAttr = () => (document.documentElement.classList.contains('v2') ? ' switch' : '');
const switchInput = (attrs, label, checked) => `<label class="switch"><input type="checkbox"${swAttr()} ${attrs} ${checked ? 'checked' : ''}><span class="knob" aria-hidden="true"></span><span>${label}</span></label>`;

// Rows that the user expanded stay open across re-renders (spatial memory).
const openRows = new Set();
function restoreOpenRows() {
  document.querySelectorAll('[data-key]').forEach((li) => {
    if (!openRows.has(li.dataset.key)) return;
    const x = li.querySelector('.expand');
    const b = li.querySelector('[data-action="expand"]');
    if (!x || !b) return;
    x.style.transition = 'none';
    li.classList.add('open'); b.setAttribute('aria-expanded', 'true'); x.removeAttribute('inert');
    requestAnimationFrame(() => requestAnimationFrame(() => { x.style.transition = ''; }));
  });
}

// ===== שיעורי בית (homework plan) =====

// Flighty row: big leading countdown, one title line, one meta line; colour only when tight or late (research §4).
function leadParts(t) {
  if (t.done) return { n: '✓', u: 'הושלם' };
  if (!t.due) return { n: '–', u: 'ללא מועד' };
  const diff = t.due - now();
  if (diff <= 0) return { n: '!', u: 'עבר' };
  if (diff < 3600_000) return { n: String(Math.max(1, Math.ceil(diff / 60000))), u: 'דק׳' };
  if (diff < DAY) { const h = Math.round(diff / 3600_000); return { n: String(h), u: h === 1 ? 'שעה' : 'שעות' }; }
  const d = Math.max(1, Math.round((sod(t.due) - sod(now())) / DAY));
  return { n: String(d), u: d === 1 ? 'יום' : 'ימים' };
}
function flightRow(t) {
  const s = taskState(t);
  const tone = t.done ? 'done' : s.cls === 'bad' ? 'bad' : s.cls === 'warn' ? 'warn' : '';
  const l = leadParts(t);
  const st = S.plan.status[t.id];
  const left = Math.max(0, (t.estimateMin || 0) - (t.doneMin || 0));
  return `<li class="fr${tone ? ` ${tone}` : ''}" style="${cstyle(t.courseId)}">
    <button type="button" class="fr-open" data-action="openTask" data-id="${esc(t.id)}">
      <span class="fr-lead" aria-hidden="true"><span class="fr-n">${l.n}</span><span class="fr-u">${l.u}</span></span>
      <span class="fr-main"><span class="fr-t" dir="auto">${tx(t.title)}</span>
        <span class="fr-s"><span class="cdot" aria-hidden="true"></span><span dir="auto">${esc(cname(t.courseId) || 'ללא קורס')}</span> · ${t.due ? `${esc(dayWord(t.due))} ${t1(fmtTime(t.due))}` : 'ללא מועד הגשה'}${t.hidden && !t.done ? ' · לא בתכנית' : s.label && !t.done ? ` · <b class="fr-flag">${s.label}</b>` : !t.done && left ? ` · נשארו ${dur(left)}` : ''}${t.submitted ? ' · הוגש' : ''}</span></span>
      <span class="sr">${t.done ? 'הושלם' : !t.due ? 'ללא מועד הגשה' : t.due < now() ? 'עבר המועד' : `בעוד ${l.n} ${l.u}`}${st?.planned && !t.done ? `, ${st.planned} מפגשים בתכנית` : ''}</span>
    </button>
    <button class="check-ring${t.done ? ' done' : ''}" type="button" data-action="checkTask" data-id="${esc(t.id)}" aria-pressed="${!!t.done}" aria-label="סיימתי את ״${esc(t.title)}״">
      <svg viewBox="0 0 30 30" aria-hidden="true"><circle class="cr-track" cx="15" cy="15" r="12"/><circle class="cr-fill" cx="15" cy="15" r="13.1"/><path class="cr-check" d="M9.5 15.5l3.6 3.4 7.2-7.6" pathLength="20"/></svg>
    </button></li>`;
}

// The day plan as a small Structured timeline: gutter time · course capsule · one line + meta · "עשיתי".
function planDay(k, d, full = true) {
  const today = sod(now());
  const mins = d.sessions.reduce((a, s) => a + (s.end - s.start) / 60000, 0);
  const label = k === today ? 'היום' : k === addDays(today, 1) ? 'מחר' : fmtLongDay(k);
  const rows = [
    ...d.due.map((t) => ({ at: t.due, html: `<li class="tl-item due" style="${cstyle(t.courseId)}"><div class="tl-row">
      <span class="tl-time"><bdi dir="ltr">${fmtTime(t.due)}</bdi></span><span class="tl-node" aria-hidden="true"><i>${GLYPH.exam}</i></span>
      <span class="tl-main"><span class="tl-title" dir="auto">${tx(t.title)}</span><span class="meta"><b class="duemark">הגשה</b><span dir="auto">${esc(cname(t.courseId) || 'ללא קורס')}</span></span></span></div></li>` })),
    ...d.sessions.map((s) => ({ at: s.start, html: `<li class="tl-item study${s.end <= now() ? ' past' : ''}${s.late ? ' late' : ''}" style="${cstyle(s.courseId)};--h:${Math.round(Math.max(44, Math.min(72, (s.end - s.start) / 60000 * 0.8)))}px"><div class="tl-row">
      <span class="tl-time"><bdi dir="ltr">${fmtTime(s.start)}</bdi></span><span class="tl-node" aria-hidden="true"><i>${GLYPH[s.kind === 'exam' || s.kind === 'review' ? 'exam' : 'study']}</i></span>
      <span class="tl-main"><span class="tl-title" dir="auto">${tx(s.title)}</span><span class="meta"><span>${dur((s.end - s.start) / 60000)}</span><span dir="auto">${esc(cname(s.courseId) || 'ללא קורס')}</span>${s.late ? '<b class="fr-flag">אחרי מרווח הביטחון</b>' : ''}</span></span>
      ${!full ? '' : s.kind !== 'review' ? `<button class="did" type="button" data-action="didSession" data-ref="${esc(s.refId)}" data-kind="${s.kind}" data-min="${(s.end - s.start) / 60000}" aria-label="עשיתי: ${esc(s.title)}, ${fmtTime(s.start)}">${IC2.check}<span>עשיתי</span></button>` : ''}
      </div></li>` })),
  ].sort((a, b) => a.at - b.at);
  const nSess = d.sessions.length;
  const summary = [nSess ? (nSess === 1 ? 'מפגש אחד' : `${nSess} מפגשים`) : '', mins ? dur(mins) : '', d.due.length ? (d.due.length === 1 ? 'הגשה אחת' : `${d.due.length} הגשות`) : ''].filter(Boolean).join(' · ');
  const list = `<ul class="tl">${rows.map((r) => r.html).join('')}</ul>`;
  if (full) {
    return `<section class="pday" aria-label="${esc(label)}"><div class="pday-h"><h3>${label}</h3><span class="pday-sum">${summary}</span></div>${list}</section>`;
  }
  const id = `pd-${k}`;
  const short = `יום ${DAYS_SHORT[new Date(k).getDay()]}, ${F_DM.format(new Date(k))}`;
  return `<section class="pday pday-c" data-key="${id}">
    <button class="pday-toggle" type="button" data-action="expand" aria-expanded="false" aria-controls="${id}">
      <span class="pday-name">${short}</span><span class="pday-sum">${summary}</span>${IC.chev}</button>
    <div class="expand" id="${id}" inert><div>${list}</div></div></section>`;
}

function viewPlanner() {
  if (!S.connection && !S.user.customTasks.length) return onboarding();
  const list = S.tasks.filter((t) => !course(t.courseId)?.hidden && (ui.showDone || (!t.done && (!t.due || t.due > now() - 3 * DAY))))
    .sort((a, b) => (a.done - b.done) || (!a.due - !b.due) || (a.due - b.due));
  const byDay = new Map();
  for (const s of S.plan.sessions) {
    const k = sod(s.start);
    if (!byDay.has(k)) byDay.set(k, { sessions: [], due: [] });
    byDay.get(k).sessions.push(s);
  }
  for (const t of openTasks()) {
    const k = sod(t.due);
    if (k > addDays(sod(now()), 14)) continue;
    if (!byDay.has(k)) byDay.set(k, { sessions: [], due: [] });
    byDay.get(k).due.push(t);
  }
  const days = [...byDay.entries()].sort((a, b) => a[0] - b[0]).filter(([k]) => k < addDays(sod(now()), 15));
  const open = list.filter((t) => !t.done).length;
  // The glossy summary: hours planned this week, the next deadline, a 7-day load strip.
  const ws = weekStartOf(now());
  const enter = lastRoute !== 'planner' && !REDUCED();
  const wk = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const dayMin = wk.map((d) => studyIn(d, addDays(d, 1)).reduce((a, x) => a + (x.end - x.start) / 60000, 0));
  const weekMin = dayMin.reduce((a, b) => a + b, 0);
  const nSess = studyIn(ws, addDays(ws, 7)).length;
  const cap = Math.max(...dayMin, Number(S.user.settings.maxDailyMin) || 240);
  const hm = `${Math.floor(weekMin / 60)}:${String(Math.round(weekMin % 60)).padStart(2, '0')}`;
  const nk = nextTask();
  const nd = nk ? dueParts(nk.due) : null;
  const today = sod(now());
  return `
  ${pageHead('שיעורי בית', 'מתי לעבוד על מה, בלי לחץ של הרגע האחרון', `<button class="tint-btn" data-action="addTask" aria-label="הוספת משימה">${IC3.plus}</button>`)}
  <section class="sum gloss skin-lagoon" aria-labelledby="sumH">
    
    <div class="sum-top">
      <div class="sum-a"><h2 class="k-label" id="sumH">השבוע בתכנית</h2>
        <span class="k-num"><span class="sr">${dur(weekMin) || '0 דק׳'}</span>${roll(hm, enter)}<span class="k-unit" aria-hidden="true">שעות</span></span>
        <span class="k-cap">${nSess === 1 ? 'מפגש אחד' : `${nSess} מפגשים`}</span></div>
      ${nk ? `<button type="button" class="sum-b" data-action="openTask" data-id="${esc(nk.id)}"><span class="k-label">ההגשה הבאה</span>
        <span class="sum-n"><span class="sr">בעוד ${nd.sr}</span>${roll(nd.num, enter)}<span class="k-unit" aria-hidden="true">${nd.unit}</span></span>
        <span class="sum-t" dir="auto">${tx(nk.title)}</span></button>` : ''}
    </div>
    <div class="sum-bars" aria-hidden="true">${wk.map((d, i) => `<span class="sb${d === today ? ' today' : ''}${d < today ? ' before' : ''}"><i style="--h:${(dayMin[i] / cap).toFixed(3)}"></i><b>${DAYS_SHORT[new Date(d).getDay()]}</b></span>`).join('')}</div>
  </section>
  ${S.plan.warnings.length ? `<div class="banner" role="note"><div><b>אין מספיק זמן פנוי לכל המשימות.</b> כדאי לפנות זמן או להוריד את ההערכה.<ul>${S.plan.warnings.map((w) => `<li dir="auto">${tx(w)}</li>`).join('')}</ul></div></div>` : ''}
  <div class="split">
    <section aria-labelledby="ddH">
      <div class="sec-top"><h2 class="sec-h" id="ddH">מועדי הגשה <span class="count-pill">${open}</span></h2>${switchInput('data-change="showDone" id="showDone"', 'גם מה שהושלם', ui.showDone)}</div>
      ${list.length ? `<ul class="fl tile">${list.map((t) => flightRow(t)).join('')}</ul>` : `<div class="tile">${emptyState(ui.showDone ? 'אין מועדי הגשה.' : 'אין הגשות פתוחות. אפשר לנשום.')}</div>`}
      ${practiceHtml()}
    </section>
    <section aria-labelledby="pdH">
      <div class="sec-top"><h2 class="sec-h" id="pdH">יום אחר יום</h2><a class="sec-more" href="#/settings">שעות לימוד</a></div>
      <div class="tile lit plan-tile">${days.length ? days.map(([k, d]) => planDay(k, d, k <= addDays(today, 1))).join('') : emptyState('אין כרגע שיעורי בית לתכנן.', `<button class="btn sm" data-action="addTask">${IC.plus}הוספת משימה</button>`)}</div>
    </section>
  </div>`;
}

// Homework not handed in (owner 2026-12-04: "מטלות בית לא להגשה … usually published inside the course material"):
// S.practice, found by the server in the course materials (lib/practice.js, docs/practice.md); done is kept like a
// task's (PUT /api/tasks/:id).
const pracNum = (t) => Number(/(\d{1,3})(?!\d)/.exec(String(t).replace(/20\d\d/g, ' '))?.[1] ?? 999);
function pracLink(x, label, cls = '') {
  if (x.file) return fileLink(x.file, label).replace('<a ', `<a class="${cls}" `);
  return x.url ? `<a class="${cls}" href="${esc(x.url)}" target="_blank" rel="noopener" dir="auto">${esc(label)}</a>` : `<span class="${cls}" dir="auto">${esc(label)}</span>`;
}
// A sheet's short name: its topic after " - " dropped, unless the number is there.
function pracShort(t) {
  const [a, b] = String(t).split(/\s[-–]\s/);
  const cut = (x) => String(x || '').replace(/\s*\(.*$/, '').trim();
  // "קובץ תרגילים - שבוע 6 (…)": the number is in the second part, so it stays
  const short = /\d/.test(a) || !b ? cut(a) : `${cut(a)} - ${cut(b)}`;
  return short || t;
}
// A course's name without its number and English half ("05092801 - מבוא להסתברות…05092801 - Intro…").
const pracCourse = (cid) => String(cname(cid) || 'קורס').replace(/^\s*\d{6,}\s*-\s*/, '').split(/\d{6,}/)[0].trim();
// Owner 2026-12-04: "foldable … and designed in the same format and size as the [due] section so it won't look weird".
// So each sheet is a row exactly like a due one (.fr): the big number on the side is the sheet's own number, then the
// short name, the course and whether there is a solution, and the done ring. A tap opens its sheet (pracSheet): open the
// sheet, its solution, done, and "the whole course is done". Rows are kept together by course; the first PRAC_SHOWN
// show and "עוד" the rest. The heading folds the section (ui.pracFold, kept on the device).
function pracFr(x) {
  const n = pracNum(x.title);
  const fresh = !x.done && x.publishedAt && x.publishedAt > now() - 7 * DAY;
  return `<li class="fr${x.done ? ' done' : ''}" style="${cstyle(x.courseId)}">
    <button type="button" class="fr-open" data-action="pracOpen" data-id="${esc(x.id)}">
      <span class="fr-lead" aria-hidden="true"><span class="fr-n">${x.done ? '✓' : n < 999 ? n : '·'}</span><span class="fr-u">${x.done ? 'הושלם' : 'תרגיל'}</span></span>
      <span class="fr-main"><span class="fr-t" dir="auto">${esc(pracShort(x.title))}</span>
        <span class="fr-s"><span class="cdot" aria-hidden="true"></span><span dir="auto">${esc(pracCourse(x.courseId))}</span> · ${x.solution ? 'יש פתרון' : 'עוד אין פתרון'}${fresh ? ' · <b class="fr-flag pr-fresh">חדש</b>' : ''}</span></span>
    </button>
    <button class="check-ring${x.done ? ' done' : ''}" type="button" data-action="checkTask" data-id="${esc(x.id)}" aria-pressed="${!!x.done}" aria-label="סיימתי את ״${esc(x.title)}״">
      <svg viewBox="0 0 30 30" aria-hidden="true"><circle class="cr-track" cx="15" cy="15" r="12"/><circle class="cr-fill" cx="15" cy="15" r="13.1"/><path class="cr-check" d="M9.5 15.5l3.6 3.4 7.2-7.6" pathLength="20"/></svg>
    </button></li>`;
}
const PRAC_SHOWN = 6;
let pracAllShown = false;
function practiceHtml() {
  const all = (S.practice || []).filter((x) => !course(x.courseId)?.hidden);
  if (!all.length) return '';
  const latest = new Map();
  for (const x of all) latest.set(x.courseId, Math.max(latest.get(x.courseId) || 0, x.publishedAt || 0));
  const list = all.filter((x) => ui.showDone || !x.done)
    .sort((a, b) => (a.done - b.done) || (latest.get(b.courseId) - latest.get(a.courseId)) || (a.courseId - b.courseId)
      || (pracNum(a.title) - pracNum(b.title)) || a.title.localeCompare(b.title, 'he', { numeric: true }));
  const open = all.filter((x) => !x.done).length;
  const folded = !!ui.pracFold;
  const shown = pracAllShown ? list : list.slice(0, PRAC_SHOWN);
  const more = list.length - shown.length;
  return `<div class="sec-top pr-top"><h2 class="sec-h"><button type="button" class="sec-fold" data-action="pracFold" aria-expanded="${!folded}" aria-controls="prList" id="prH">תרגילים לא להגשה <span class="count-pill">${open}</span><svg class="sec-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg></button></h2></div>
    <div id="prList"${folded ? ' hidden' : ''}>${list.length
      ? `<ul class="fl tile">${shown.map(pracFr).join('')}${more > 0 || pracAllShown ? `<li class="fr-more"><button type="button" class="btn ghost sm" data-action="pracMore">${pracAllShown ? 'פחות' : `עוד ${more}`}</button></li>` : ''}</ul>`
      : `<div class="tile">${emptyState('כל התרגילים סומנו כבוצעו.')}</div>`}</div>`;
}
function pracSheet(x) {
  const c = x.courseId;
  const left = (S.practice || []).filter((y) => y.courseId === c && !y.done).length;
  const btn = (link, cls) => link.replace('<a ', `<a class="btn ${cls}" `).replace(/<span class="([^"]*)"/, '<span class="btn $1"');
  return sheetFrame({
    skin: 'lagoon', glyph: GLYPH.study, kind: 'תרגיל', title: tx(pracShort(x.title)),
    sub: `${esc(pracCourse(c))} · לא להגשה${x.done ? ' · הושלם' : ''}`,
    body: `<ul class="sh-list">${shRow(IC3.book, 'שם מלא', `<span dir="auto">${esc(x.title)}</span>`)}${x.publishedAt ? shRow(IC3.clock, 'עלה', esc(rel(x.publishedAt))) : ''}${shRow(IC3.done, 'פתרון', x.solution ? 'יש' : 'עוד לא עלה')}</ul>`,
    actions: `${btn(pracLink(x, 'פתיחת התרגיל'), 'primary wide')}
      ${x.solution ? btn(pracLink(x.solution, 'פתיחת הפתרון'), 'wide') : ''}
      <button type="button" class="btn wide" data-action="pracDone" data-id="${esc(x.id)}">${x.done ? 'להחזיר לרשימה' : 'סיימתי'}</button>
      <div class="sh-actions-row">${left > 1 || (left === 1 && x.done) ? `<button type="button" class="btn" data-action="pracAll" data-cid="${esc(c)}">כל תרגילי הקורס בוצעו (${left})</button>` : ''}${x.url ? `<a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : ''}</div>`,
  });
}

// A task's due date is optional (Friend B, 2026-12-01): "בלי מועד" turns the field off; such a task is not planned and waits
// in the lists, or in the priority list on היום when pinned. `pin` (new tasks only) offers that list.
function taskForm(t = {}, { pin = null } = {}) {
  const noDue = t.id ? !t.due : false;
  return `<div class="form">
    <label class="field">מה צריך לעשות<input type="text" name="title" value="${esc(t.title || '')}" required dir="auto"></label>
    <label class="field">קורס<select name="courseId">${courseOptions(t.courseId)}</select></label>
    <div class="two"><label class="field">מועד<input type="datetime-local" name="due" value="${toInput(t.due || addDays(sod(now()), 7) + 23 * 3600_000 + 59 * 60000)}"${noDue ? ' disabled' : ''}></label>
    <label class="field">כמה שעות צריך<input type="number" name="hours" min="0.5" step="0.5" value="${t.estimateMin ? t.estimateMin / 60 : 2}"></label></div>
    ${switchInput('name="noDue" data-nodue', 'בלי מועד הגשה', noDue)}
    ${pin !== null ? switchInput('name="pin"', 'נעיצה בעדיפות, למעלה במסך היום', pin) : ''}
  </div>`;
}
function taskPayload(d) {
  if (!d.title?.trim()) { toast('צריך לכתוב מה לעשות.', true); return null; }
  const due = d.noDue ? null : d.due ? new Date(d.due).getTime() : NaN;
  if (due !== null && !Number.isFinite(due)) { toast('צריך לבחור מועד, או לסמן ״בלי מועד הגשה״.', true); return null; }
  return { title: d.title.trim(), courseId: d.courseId ? Number(d.courseId) : null, due, estimateMin: Math.round(Number(d.hours || 2) * 60), ...(d.pin ? { pin: true } : {}) };
}

// My own items on a day ("+" on today's schedule): what, when (from–to), optional course.
const hhmm = (ms) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const ymd = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function mineForm(p = {}) {
  const t = now();
  let start = p.start;
  if (start == null) { start = Math.ceil((t + 60000) / (15 * 60000)) * 15 * 60000; if (start >= addDays(sod(t), 1) - 30 * 60000) start = sod(t) + 23 * 3600_000; }
  const end = p.end ?? Math.min(start + 60 * 60000, sod(start) + (23 * 60 + 59) * 60000);
  return `<div class="form">
    <label class="field">מה מתכננים<input type="text" name="title" value="${esc(p.title || '')}" required dir="auto" maxlength="200" placeholder="חדר כושר, לסכם הרצאה, קניות…"></label>
    <label class="field">יום<input type="date" name="date" value="${ymd(start)}" required></label>
    <div class="two"><label class="field">משעה<input type="time" name="from" value="${hhmm(start)}" step="300" required></label>
    <label class="field">עד שעה<input type="time" name="to" value="${hhmm(end)}" step="300" required></label></div>
    <label class="field">קורס (לא חובה)<select name="courseId">${courseOptions(p.courseId)}</select></label>
    ${switchInput('name="weekly"', 'כל שבוע, באותו יום ובאותה שעה', !!p.weekly)}
    ${p.id && p.weekly ? '<p class="muted small">השינוי חל על כל השבועות.</p>' : ''}
  </div>`;
}
function minePayload(d) {
  const title = String(d.title || '').trim();
  if (!title || !d.date || !d.from || !d.to) { toast('צריך למלא מה מתכננים ומתי.', true); return null; }
  const start = new Date(`${d.date}T${d.from}`).getTime();
  const end = new Date(`${d.date}T${d.to}`).getTime();
  if (!(end > start)) { toast('שעת הסיום צריכה להיות אחרי שעת ההתחלה.', true); return null; }
  return { title, start, end, courseId: d.courseId ? Number(d.courseId) : null, weekly: !!d.weekly };
}

// ===== מבחנים (study plan) =====

// The exam card: a satin ember card with the countdown big, the date/place line and the prep progress.
function examCard(e, animate, i = 0) {
  const st = S.plan.status[e.id];
  const prepMin = (e.prepHours ?? 10) * 60;
  const c = course(e.courseId);
  const prepFrom = addDays(sod(e.date), -(Number(S.user.settings.examSpreadDays) || 14));
  const prepLine = prepMin <= 0 ? 'בלי זמן הכנה מתוכנן. אפשר להוסיף בעריכה.'
    : st ? (st.planned === 1 ? 'מפגש לימוד אחד מתוכנן' : `${st.planned} מפגשי לימוד מתוכננים`)
    : e.date > now() ? (S.plan.paused ? 'אפשר להוסיף מפגשי הכנה בלחיצה על זמן פנוי.' : `ההכנה תתוכנן החל מ־${fmtLongDay(prepFrom)}`) : '';
  const daysLeft = Math.max(0, Math.round((sod(e.date) - sod(now())) / DAY));
  const lbl = st ? ({ 'on-track': '', tight: 'צפוף' }[st.state] ?? 'אין מספיק זמן') : '';
  return `<article class="exam-card gloss skin-ember${i ? ' sm' : ''}" style="${cstyle(e.courseId, e.color)}" aria-labelledby="ex-${esc(e.id)}">
    <div class="k-top"><span class="k-label">מבחן${c ? ` · <span dir="auto">${esc(c.shortname || c.fullname)}</span>` : ''}${lbl ? ` · <b class="k-warn">${lbl}</b>` : ''}</span><span class="k-ic" aria-hidden="true">${GLYPH.exam}</span></div>
    <h3 class="exam-title" id="ex-${esc(e.id)}" dir="auto">${tx(e.title || 'מבחן')}</h3>
    <div class="ex-mid"><span class="k-num"><span class="sr">בעוד ${daysLeft === 1 ? 'יום אחד' : `${daysLeft} ימים`}</span>${roll(String(daysLeft), animate && !REDUCED())}<span class="k-unit" aria-hidden="true">${daysLeft === 1 ? 'יום' : 'ימים'}</span></span>
      <span class="ex-when"><span>${esc(fmtLongDay(e.date))}</span><span>${t1(fmtTime(e.date))}${e.location ? ` · <span dir="auto">${esc(e.location)}</span>` : ''}</span></span></div>
    ${prepMin > 0 ? `<div class="ex-prep"><span class="k-bar" aria-hidden="true"><i style="--p:${pct(e.doneMin || 0, prepMin)}"></i></span><span class="ex-prep-l">הכנה ${e.doneMin ? dur(e.doneMin) : '0'} מתוך ${dur(prepMin)}${prepLine ? ` · ${prepLine}` : ''}</span></div>` : `<p class="ex-prep-l">${prepLine}</p>`}
    <div class="ex-act"><button class="btn sm" type="button" data-action="openExam" data-id="${esc(e.id)}">פרטים</button><button class="btn sm" type="button" data-action="editExam" data-id="${esc(e.id)}" aria-label="עריכת ${esc(e.title || 'מבחן')}">${IC2.edit}עריכה</button></div>
  </article>`;
}

// "מפגש 3 מתוך 14": position of a session among the planned sessions for the same exam/task.
function sessNo(x) {
  if (x.kind === 'review') return KIND_LABEL.review;
  const all = S.plan.sessions.filter((y) => y.refId === x.refId && y.kind === x.kind).sort((a, b) => a.start - b.start);
  const i = all.findIndex((y) => y.start === x.start);
  return `מפגש ${i + 1} מתוך ${all.length}`;
}

function viewStudy() {
  const exams = [...S.user.exams].sort((a, b) => a.date - b.date);
  const upcoming = exams.filter((e) => e.date > now());
  const past = exams.filter((e) => e.date <= now());
  const week = addDays(now(), 7);
  const studySessions = S.plan.sessions.filter((s) => s.kind === 'exam' || s.kind === 'review').slice(0, 8);
  const animate = lastRoute !== 'study';
  const rows = visibleCourses().map((c) => {
    const open = openTasks().filter((t) => t.courseId === c.id);
    const mins = studyIn(now(), week).filter((s) => s.courseId === c.id).reduce((a, s) => a + (s.end - s.start) / 60000, 0);
    const ex = upcoming.find((e) => e.courseId === c.id);
    const h = `${Math.floor(mins / 60)}:${String(Math.round(mins % 60)).padStart(2, '0')}`;
    return `<li class="fr" style="${cstyle(c.id)}"><div class="fr-open static">
      <span class="fr-lead" aria-hidden="true"><span class="fr-n sm">${mins ? h : '–'}</span><span class="fr-u">${mins ? 'שעות' : 'אין'}</span></span>
      <span class="fr-main"><span class="fr-t" dir="auto"><span class="cdot" aria-hidden="true"></span>${esc(c.fullname)}</span>
        <span class="fr-s">${open.length === 1 ? 'משימה פתוחה אחת' : `${open.length} משימות פתוחות`}${open[0] ? ` · הבאה ${rel(open[0].due)}` : ''}${ex ? ` · מבחן ${esc(fmtDay(ex.date))}` : ''}</span></span>
      <span class="sr">${mins ? `${dur(mins)} מתוכננות השבוע` : 'אין זמן מתוכנן השבוע'}</span></div></li>`;
  }).join('');
  let lastDay = null;
  const sess = studySessions.map((s) => {
    const d = sod(s.start);
    const head = d !== lastDay ? `<li class="tl-day">${esc(d === sod(now()) ? 'היום' : d === addDays(sod(now()), 1) ? 'מחר' : fmtLongDay(s.start))}</li>` : '';
    lastDay = d;
    return `${head}<li class="tl-item study" style="${cstyle(s.courseId)}"><div class="tl-row">
      <span class="tl-time"><bdi dir="ltr">${fmtTime(s.start)}</bdi></span><span class="tl-node" aria-hidden="true"><i>${GLYPH.exam}</i></span>
      <span class="tl-main"><span class="tl-title" dir="auto">${tx(s.title)}</span><span class="meta"><span>${dur((s.end - s.start) / 60000)}</span><span>${sessNo(s)}</span></span></span></div></li>`;
  }).join('');
  return `
  ${pageHead('מבחנים', 'הכנה שמתפזרת על פני השבועות שלפני כל מבחן', `<button class="tint-btn" data-action="addExam" aria-label="הוספת מבחן">${IC3.plus}</button>`)}
  ${S.examSuggestions.length ? `<section class="tile sugg" aria-labelledby="sgH"><div class="tile-h"><h2 id="sgH">נמצא ביומן של Moodle</h2><span class="tile-sub">${S.examSuggestions.length === 1 ? 'הצעה אחת' : `${S.examSuggestions.length} הצעות`}</span></div>
    <ul>${S.examSuggestions.map((x) => `<li class="sg-row"><span class="set-ic skin-ember" aria-hidden="true">${GLYPH.exam}</span><span class="sg-main"><b dir="auto">${tx(x.title)}</b><span>${esc(fmtWhen(x.date))} · לתכנן לו לימוד?</span></span>
      <span class="sg-act"><button class="btn sm primary" data-action="acceptExam" data-ev="${x.moodleEventId}">הוספה</button><button class="btn sm ghost" data-action="dismissExam" data-ev="${x.moodleEventId}">לא עכשיו</button></span></li>`).join('')}</ul></section>` : ''}
  <div class="split">
    <div class="stack">
      <section aria-labelledby="upH" class="exams-sec">
        <div class="sec-top"><h2 class="sec-h" id="upH">מבחנים קרובים${upcoming.length ? ` <span class="count-pill">${upcoming.length}</span>` : ''}</h2></div>
        ${upcoming.length ? `<div class="exam-grid">${upcoming.map((e, i) => examCard(e, animate, i)).join('')}</div>`
          : `<div class="tile">${emptyState('עוד אין מבחנים. אחרי שמוסיפים מועד, התכנית מפזרת הכנה על הימים שלפניו.', `<button class="btn sm" data-action="addExam">${IC.plus}הוספת מבחן</button>`)}</div>`}
      </section>
      <section aria-labelledby="cwH">
        <div class="sec-top"><h2 class="sec-h" id="cwH">הקורסים השבוע</h2></div>
        ${rows ? `<ul class="fl tile">${rows}</ul>` : `<div class="tile">${emptyState('עוד אין קורסים.')}</div>`}
      </section>
    </div>
    <div class="stack">
      <section aria-labelledby="nsH">
        <div class="sec-top"><h2 class="sec-h" id="nsH">מפגשי ההכנה הבאים</h2></div>
        <div class="tile lit plan-tile">${sess ? `<ul class="tl">${sess}</ul>` : emptyState('עוד לא תוכננו מפגשי הכנה או חזרה.')}</div>
      </section>
      <section aria-labelledby="wrH">
        <div class="sec-top"><h2 class="sec-h" id="wrH">חזרה שבועית</h2></div>
        <ul class="group"><li class="set-row"><label class="set-l" for="weeklyReview"><b>לכל קורס, בכל שבוע</b><span>זמן קבוע לעבור על החומר, כדי שלא יצטבר לפני המבחנים</span></label>
          <span class="set-v"><input id="weeklyReview" class="num" type="number" min="0" step="15" value="${S.user.settings.weeklyReviewMin}" data-change="setting" data-key="weeklyReviewMin"> דק׳</span></li></ul>
      </section>
      ${past.length ? `<section aria-labelledby="pxH"><div class="sec-top"><h2 class="sec-h" id="pxH">מבחנים שעברו</h2></div><ul class="group">${past.reverse().map((e) => `<li class="set-row" style="${cstyle(e.courseId, e.color)}"><span class="g-swatch" aria-hidden="true"></span><span class="set-l"><b dir="auto">${tx(e.title)}</b><span><span dir="auto">${esc(cname(e.courseId))}</span> · ${esc(fmtDay(e.date))}</span></span><button class="btn sm ghost" data-action="editExam" data-id="${e.id}" aria-label="עריכת ${esc(e.title)}">${IC2.edit}עריכה</button></li>`).join('')}</ul></section>` : ''}
    </div>
  </div>`;
}

function examForm(e = {}) {
  return `<div class="form">
    <label class="field">קורס<select name="courseId">${courseOptions(e.courseId)}</select></label>
    <label class="field">שם<input type="text" name="title" value="${esc(e.title || '')}" placeholder="לדוגמה: מבחן אמצע, מועד א׳" dir="auto"></label>
    <div class="two"><label class="field">תאריך ושעה<input type="datetime-local" name="date" value="${toInput(e.date || addDays(sod(now()), 21) + 9 * 3600_000)}" required></label>
    <label class="field">מיקום<input type="text" name="location" value="${esc(e.location || '')}" dir="auto"></label></div>
    <div class="two"><label class="field">כמה שעות הכנה<input type="number" name="prepHours" min="1" step="1" value="${e.prepHours ?? 12}"></label>
    <label class="field">כמה שעות כבר נעשו<input type="number" name="doneHours" min="0" step="0.5" value="${(e.doneMin || 0) / 60}"></label></div>
  </div>`;
}
function examPayload(d, extra = {}) {
  if (!d.date) { toast('צריך לבחור תאריך למבחן.', true); return null; }
  const c = course(d.courseId);
  return { ...extra, courseId: d.courseId ? Number(d.courseId) : null, title: d.title || (c ? `מבחן ב${c.shortname || c.fullname}` : 'מבחן'), date: new Date(d.date).getTime(), location: d.location, prepHours: Number(d.prepHours) || 10, doneMin: Math.round(Number(d.doneHours || 0) * 60) };
}
function openExamModal(e, extra = {}) {
  openModal({
    title: e?.id ? 'עריכת מבחן' : 'הוספת מבחן', skin: 'ember',
    body: examForm(e || {}),
    onSubmit: (d) => {
      const p = examPayload(d, extra);
      if (!p) return false;
      if (e?.id) mutate('PUT', `/api/exams/${e.id}`, p, 'המבחן עודכן');
      else mutate('POST', '/api/exams', p, 'המבחן נוסף ומפגשי לימוד תוכננו');
    },
    danger: e?.id ? { label: 'מחיקה', onClick: () => mutate('DELETE', `/api/exams/${e.id}`, undefined, 'המבחן נמחק') } : null,
  });
}

// ===== חומרי לימוד (materials) =====

const MOD_ICON = { resource: 'file', url: 'link', page: 'page', folder: 'folder', assign: 'assign', quiz: 'quiz', forum: 'forum' };
const MOD_LABEL = { resource: 'קובץ', url: 'קישור', page: 'דף', folder: 'תיקייה', assign: 'מטלה', quiz: 'בוחן', forum: 'פורום', book: 'ספר', lesson: 'שיעור' };
function fileLink(f, label) {
  if (f.external) return `<a href="${esc(f.fileurl)}" target="_blank" rel="noopener" dir="auto">${esc(label || f.filename)}</a>`;
  const q = `url=${encodeURIComponent(f.fileurl)}&name=${encodeURIComponent(f.filename)}`;
  return `<a href="/api/file?${q}" data-action="openFile" data-src="/api/file?${esc(q)}" data-name="${esc(f.filename)}" data-mime="${esc(f.mimetype || '')}" dir="auto">${esc(label || f.filename)}</a>`;
}
function downloadLink(f) {
  if (f.external) return '';
  const q = `url=${encodeURIComponent(f.fileurl)}&name=${encodeURIComponent(f.filename)}`;
  return `<a class="icon-link" href="/api/file?${q}&download=1" data-action="dlFile" data-src="/api/file?${esc(q)}" data-name="${esc(f.filename)}" aria-label="הורדת ${esc(f.filename)}" title="הורדה">${IC2.download}</a>`;
}

// Download a whole topic at once (owner's request, 2026-12-01): every Moodle file in the topic, fetched through the
// same proxy as one file, packed into "<course> - <topic>.zip" in the browser (public/zip.js). A folder module's files
// go in a folder of its name. Links and pages (no file) are left out.
const secFiles = (mods) => mods.flatMap((m) => (m.files || []).filter((f) => !f.external && f.fileurl).map((f) => ({ f, folder: m.files.length > 1 ? m.name : '' })));
const dlBusy = new Set();
async function downloadSection(el) {
  const [cid, sid] = String(el.dataset.sk).split(':');
  const secs = S.moodle.contents[cid] || [];
  const sec = secs.find((x, i) => String(x.id ?? i) === sid);
  if (!sec || dlBusy.has(el.dataset.sk)) return;
  const list = secFiles(sec.modules.filter((m) => m.modname !== 'label'));
  if (!list.length) return;
  const total = list.reduce((n, x) => n + (Number(x.f.filesize) || 0), 0);
  if (total > 400 * 1024 * 1024) { toast(`${fmtSize(total)} זה יותר מדי להורדה אחת. אפשר להוריד קבצים בודדים.`, true); return; }
  dlBusy.add(el.dataset.sk);
  const mark = (txt) => document.querySelectorAll(`.sec-dl[data-sk="${CSS.escape(el.dataset.sk)}"]`).forEach((b) => { b.classList.toggle('busy', !!txt); const n = b.querySelector('.sec-dl-n'); if (n) n.textContent = txt || ''; });
  const taken = new Set();
  const out = new Array(list.length);
  let done = 0;
  let failed = 0;
  mark(`0/${list.length}`);
  try {
    let next = 0;
    const worker = async () => {
      while (next < list.length) {
        const i = next++;
        const { f, folder } = list[i];
        try {
          const r = await fetch(`/api/file?url=${encodeURIComponent(f.fileurl)}&name=${encodeURIComponent(f.filename)}`, { credentials: 'same-origin' });
          if (!r.ok) throw new Error(String(r.status));
          out[i] = { f, folder, data: new Uint8Array(await r.arrayBuffer()) };
        } catch { failed++; }
        mark(`${++done}/${list.length}`);
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const files = out.filter(Boolean).map(({ f, folder, data }) => ({ name: zipName(f.filename, taken, folder), data, time: f.timemodified || undefined }));
    if (!files.length) throw new Error('אף קובץ לא ירד');
    const c = course(cid);
    const url = URL.createObjectURL(zipBlob(files));
    const a = document.createElement('a');
    a.href = url; a.download = `${zipName(`${c?.shortname || c?.fullname || 'קורס'} - ${String(sec.name || 'נושא').replace(/<[^>]*>/g, '')}`, new Set())}.zip`; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 120_000);
    toast(failed ? `ירדו ${files.length} קבצים, ${failed} לא הצליחו` : files.length === 1 ? 'ירד קובץ אחד' : `ירדו ${files.length} קבצים`, !!failed);
  } catch (e) { toast(`ההורדה נכשלה: ${e.message}`, true); } finally { dlBusy.delete(el.dataset.sk); mark(''); }
}

// סיכומים של סטודנטים (owner's request, 2026-12-01; docs/summaries.md): summaries people share per course, under the
// course's Moodle topics. Everyone in the course sees them with the sharer's name. Files go up in 3 MB pieces.
const sumsCache = new Map(); // course id → { list, used, budget, max } | { loading } | { error }
const SUM_IC = { pdf: 'PDF', image: 'IMG', office: 'DOC' };
async function sumsLoad(cid, force = false) {
  const k = String(cid);
  const have = sumsCache.get(k);
  if (have?.loading || (have && !force && !have.error)) return;
  sumsCache.set(k, { ...(have || {}), loading: true });
  try { const d = await api('GET', `/api/courses/${k}/sums`); sumsCache.set(k, { list: d.sums, used: d.used, budget: d.budget, max: d.max }); }
  catch (e) { sumsCache.set(k, { error: e.message }); }
  if (String(ui.course) === k && currentRoute() === 'materials') sumsPaint(k);
}
function sumsPaint(cid) { const el = $('#sums'); if (el && el.dataset.cid === String(cid)) el.outerHTML = sumsSection(cid); }
const sumUp = { cid: null, name: '', pct: 0 }; // the upload on its way (one at a time)
function sumsSection(cid) {
  const st = sumsCache.get(String(cid));
  if (!st) queueMicrotask(() => sumsLoad(cid));
  const up = sumUp.cid === String(cid);
  const list = st?.list || [];
  const row = (x) => {
    const src = `/api/courses/${cid}/sums/${x.id}`;
    return `<li class="mod"><span class="mod-ic k-sum" aria-hidden="true">${IC2.file}</span>
      <div class="grow"><div class="mod-name"><a href="${src}" data-action="openFile" data-src="${src}" data-name="${esc(x.name)}" data-mime="${esc(x.type || '')}" dir="auto">${esc(x.title)}</a></div>
        <div class="mod-meta"><span dir="auto">${esc(x.mine ? 'שיתפת' : x.by)}</span> · ${esc(SUM_IC[x.kind] || '')} · ${fmtSize(x.size)} · ${esc(matDate(x.at))}</div></div>
      <a class="icon-link" href="${src}?download=1" data-action="dlFile" data-src="${src}?download=1" data-name="${esc(x.name)}" aria-label="הורדת ${esc(x.title)}" title="הורדה">${IC2.download}</a>
      ${x.canDelete ? `<button class="icon-link danger" type="button" data-action="sumDel" data-cid="${esc(cid)}" data-id="${esc(x.id)}" aria-label="מחיקת ${esc(x.title)}" title="מחיקה">${IC2.trash}</button>` : ''}</li>`;
  };
  return `<div class="tile flush sums" id="sums" data-cid="${esc(cid)}">
    <div class="sums-h"><h2>סיכומים של סטודנטים${list.length ? ` <span class="n">${list.length}</span>` : ''}</h2>
      <label class="btn sm sums-up${up ? ' busy' : ''}">${IC2.upload}${up ? `מעלה… ${sumUp.pct}%` : 'שיתוף סיכום'}<input type="file" class="sr" data-change="sumUpload" data-cid="${esc(cid)}" accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.pptx,.xlsx,application/pdf,image/*" ${up ? 'disabled' : ''} aria-label="שיתוף סיכום עם כל מי שבקורס"></label></div>
    ${st?.loading && !st.list ? '<p class="quiet sums-note" role="status">טוען…</p>' : st?.error ? `<p class="quiet sums-note">${esc(st.error)} <button type="button" class="res-link" data-action="sumsRetry" data-cid="${esc(cid)}">לנסות שוב</button></p>`
      : list.length ? `<ul class="plain">${list.map(row).join('')}</ul>` : '<p class="quiet sums-note">עוד אין סיכומים בקורס הזה. סיכמת משהו? אפשר לשתף אותו כאן עם כל מי שבקורס.</p>'}
  </div>`;
}
async function sumUpload(cid, file, title) {
  const k = String(cid);
  Object.assign(sumUp, { cid: k, name: file.name, pct: 0 });
  sumsPaint(k);
  try {
    const start = await api('POST', `/api/courses/${k}/sums`, { name: file.name, title, size: file.size });
    let d;
    for (let i = 0; i < start.parts; i++) {
      d = await api('PUT', `/api/courses/${k}/sums/${start.id}/${i}`, file.slice(i * start.part, (i + 1) * start.part), { 'content-type': 'application/octet-stream' });
      sumUp.pct = Math.round(((i + 1) / start.parts) * 100);
      const b = $('#sums .sums-up'); if (b?.firstChild) b.childNodes[1].textContent = `מעלה… ${sumUp.pct}%`;
    }
    const st = sumsCache.get(k);
    if (st?.list && d?.sum) st.list.unshift(d.sum);
    toast('הסיכום שותף עם כל מי שבקורס');
  } catch (e) { toast(e.message, true); }
  Object.assign(sumUp, { cid: null, name: '', pct: 0 });
  sumsPaint(k);
  sumsLoad(k, true);
}

// The screen (docs/ui.md "חומרי לימוד", redesigned 2026-11-15 the same way as קריירה): search with a starred toggle,
// a chip per course, a three-number band that is also the switch between the course's three parts (what Moodle has,
// my summary, my own files), a result line, then the list. The Mac shows the three parts side by side.
const MAT_PANES = [['moodle', 'מ־Moodle'], ['notes', 'מילים בסיכום'], ['files', 'קבצים שלי']];
const matPane = () => (MAT_PANES.some(([k]) => k === ui.matPane) ? ui.matPane : 'moodle');
const matMods = (cid) => (S.moodle.contents[cid] || []).flatMap((s) => s.modules.filter((m) => m.modname !== 'label'));
const matDate = (ms) => new Date(ms).toLocaleDateString('he-IL', { day: 'numeric', month: 'short' }); // "27 באוק׳"
const matKey = (m, cid) => m.files?.[0]?.fileurl || m.url || `${cid}-${m.id}`;
// ---------- תרשים התקדמות (owner's request, 2026-12-01; docs/progress.md) ----------
// Each course's topics, ticked off by hand, with a ring per course and one for everything on the Today circle. A course's
// list starts from its syllabus ("תוכן הקורס", numbered) or Moodle's topic names (GET /api/courses/:cid/topics), and is
// then the person's own: add, remove, tick. Saved whole per course (PUT /api/progress/:cid), one save at a time.
const PG_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.75a8.25 8.25 0 1 0 8.25 8.25"/><path d="M12 3.75A8.25 8.25 0 0 1 20.25 12H12z"/></svg>';
const pgList = (cid) => S.user.progress?.[cid] || [];
// Labs have no topics to cover (the owner, 2026-12-01: "without the physics lab"): they are left off this screen.
const pgIsLab = (c) => /מעבד|\blab\b/i.test(`${c.fullname} ${c.shortname}`);
const pgCourses = () => visibleCourses().filter((c) => !pgIsLab(c));
function pgTotals() {
  let done = 0; let all = 0;
  for (const c of pgCourses()) { const l = pgList(c.id); all += l.length; done += l.filter((x) => x.done).length; }
  return { done, all, p: all ? done / all : 0 };
}
const pgPct = (p) => `${Math.round(p * 100)}%`;
function pgRing(p, size = 56, stroke = 5) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<svg class="pg-ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" aria-hidden="true"><circle class="pg-rt" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}"/><circle class="pg-rf" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" style="stroke-dasharray:${c.toFixed(2)};stroke-dashoffset:${(c * (1 - p)).toFixed(2)}"/></svg>`;
}
function pgCircle() { // the symbol only (the owner, 2026-12-01: "don't show the percentage in the circle menu")
  return `<a href="#/progress"><span class="qa-c">${PG_IC}</span><span class="qa-l">התקדמות</span></a>`;
}
const pgOpen = new Set(); // course ids whose list is open on the screen
const pgBusy = new Set(); // course ids whose topics are being fetched
const pgQueue = new Map(); // course id → the save in flight (saves of one course go one after the other)
function pgSave(cid) {
  const run = () => api('PUT', `/api/progress/${cid}`, { topics: pgList(cid) }).catch((e) => { toast(e.message, true); refresh(); });
  const next = (pgQueue.get(cid) || Promise.resolve()).then(run);
  pgQueue.set(cid, next);
  return next;
}
const pgId = () => Math.random().toString(36).slice(2, 10);
function pgSet(cid, list) { S.user.progress ||= {}; S.user.progress[cid] = list; }
// Each university course gets its syllabus's topic list on its own the first time this screen is shown (one course at
// a time). Only courses that never had a list: a list cleared on purpose stays empty ([] is kept).
const pgTried = new Set();
// Courses that have study material (docs/learn.md) take its weeks' topics, ids "s<week>t<i>", instead of the syllabus's
// (the owner, 2026-12-01: "use the subjects for each course instead of the existing ones"). Done once per course
// (settings.pgLearn lists those replaced); later imports only add new topics, ticks are kept.
const LRN_TOPIC = /^s\d+t\d+$/;
async function pgLearnSync() {
  const idx = await learnIndex();
  if (!idx) return;
  const replaced = new Set(S.user.settings.pgLearn || []);
  let changedSettings = false;
  for (const c of pgCourses()) {
    const lc = learnOf(c);
    if (!lc) continue;
    const k = String(c.id);
    const want = lc.weeks.flatMap((w) => w.topics.map((t, i) => ({ id: `s${w.n}t${i}`, t, w: w.n, done: false })));
    const have = pgList(k);
    let next = null;
    if (!replaced.has(k)) { next = want; replaced.add(k); changedSettings = true; }
    else if (have.length) { const ids = new Set(have.map((x) => x.id)); const add = want.filter((x) => !ids.has(x.id)); if (add.length) next = [...have, ...add]; }
    if (next) { const old = new Map(have.map((x) => [x.id, x])); pgSet(k, next.map((x) => ({ ...x, done: !!old.get(x.id)?.done }))); await pgSave(k); }
  }
  if (changedSettings) { S.user.settings.pgLearn = [...replaced]; await api('PUT', '/api/settings', { pgLearn: [...replaced] }).catch(() => {}); }
}
async function pgAutoFill() {
  if (!pgAutoFill.learned) { pgAutoFill.learned = true; await pgLearnSync().catch(() => {}); if (currentRoute() === 'progress') render(); }
  for (const c of pgCourses()) {
    if (learnOf(c)) continue; // its topics come from the study material
    const k = String(c.id);
    if (!c.tau || pgTried.has(k) || (S.user.progress && k in S.user.progress)) continue;
    pgTried.add(k); pgBusy.add(k);
    if (currentRoute() === 'progress') render();
    try {
      const r = await api('GET', `/api/courses/${k}/topics?only=syllabus`);
      if (r.topics?.length && !(S.user.progress && k in S.user.progress)) { pgSet(k, r.topics.map((t) => ({ id: pgId(), t, done: false }))); await pgSave(k); }
    } catch { /* the university's site is down: the button stays */ }
    pgBusy.delete(k);
    if (currentRoute() === 'progress') render();
  }
}
// Linking a course to study material by hand, when its name and number are not recognised (settings.learnMap).
function pgLinkSelect(c) {
  if (!learn.idx) return '';
  const cur = S.user.settings.learnMap?.[c.id] || (learnOf(c)?.id ?? 'none');
  return `<label class="pg-link"><span>חומר לימוד</span><select data-change="learnLink" data-cid="${c.id}">
    <option value="none"${cur === 'none' ? ' selected' : ''}>ללא</option>${learn.idx.courses.map((x) => `<option value="${x.id}"${cur === x.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>`;
}
const tdir = (t) => (/[\u0590-\u05FF]/.test(t) ? 'rtl' : 'auto'); // "ket ו־bra" is a Hebrew line that starts in Latin
function pgRows(c, l, editing) {
  return l.map((x) => `<li class="pg-row${x.done ? ' done' : ''}">
        <button type="button" class="pg-check" data-action="pgToggle" data-cid="${c.id}" data-tid="${esc(x.id)}" role="checkbox" aria-checked="${x.done}"><span class="pg-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span><span class="pg-t" dir="${tdir(x.t)}">${esc(x.t)}</span></button>
        ${editing ? `<button type="button" class="icon-link danger" data-action="pgDel" data-cid="${c.id}" data-tid="${esc(x.id)}" aria-label="מחיקת הנושא ${esc(x.t)}">${IC2.trash}</button>` : ''}</li>`).join('');
}
// The screen (redesigned 2026-12-01, the owner: "prettier, more comfortable, smarter, heavier, in the app's style"):
// the overview #/progress (a satin summary, a "continue here" card that picks the course whose exam is nearest, one
// patterned card per course with a ring, an exam countdown and a strip with one segment per week) and a page per
// course #/progress?c=<id> (one card per week: a ring, ללמוד, the week's topics to tick; then own topics and tools).
const pgCourseInHash = () => /[?&]c=(\d+)/.exec(location.hash)?.[1] || '';
const pgExam = (c) => (S.user.exams || []).filter((e) => String(e.courseId) === String(c.id) && e.date > now()).sort((a, b) => a.date - b.date)[0] || null;
const pgDays = (ms) => Math.max(0, Math.ceil((sod(ms) - sod(now())) / DAY));
const pgExamChip = (e) => (e ? `<span class="pg-exam${pgDays(e.date) <= 7 ? ' soon' : ''}">${pgDays(e.date) === 0 ? 'המבחן היום' : pgDays(e.date) === 1 ? 'המבחן מחר' : `מבחן בעוד ${pgDays(e.date)} ימים`}</span>` : '');
/** Solved questions of a study course, in one week or in all. Question ids start with their week ("s3q2"). */
function pgSolved(lc, w = null) {
  if (!lc) return 0;
  const pre = `${lc.id}:s`;
  let n = 0;
  for (const k of Object.keys(S.user.learn || {})) {
    if (!k.startsWith(pre)) continue;
    const m = /^(\d+)/.exec(k.slice(pre.length));
    if (m && (w == null || Number(m[1]) === w)) n++;
  }
  return n;
}
function pgStats(c) {
  const l = pgList(c.id);
  const lc = learnOf(c);
  const done = l.filter((x) => x.done).length;
  return { l, lc, done, all: l.length, p: l.length ? done / l.length : 0, solved: pgSolved(lc), qs: lc?.questions || 0, exam: pgExam(c), weeks: [...new Set(l.filter((x) => x.w).map((x) => x.w))] };
}
const pgPat = (c) => `pat-${crsPattern(c)}`;
function pgStrip(c, st) {
  if (!st.weeks.length) return st.all ? `<span class="pg-strip one"><i style="--p:${st.p.toFixed(3)}"></i></span>` : '';
  return `<span class="pg-strip" aria-hidden="true">${st.weeks.map((w) => { const wl = st.l.filter((x) => x.w === w); const p = wl.filter((x) => x.done).length / wl.length; return `<i style="--p:${p.toFixed(3)}" class="${p >= 1 ? 'full' : ''}"></i>`; }).join('')}</span>`;
}
function viewProgress() {
  const cid = pgCourseInHash();
  if (cid && course(cid)) return viewProgressCourse(course(cid));
  const vc = pgCourses();
  setTimeout(pgAutoFill, 0);
  if (!vc.length) return `${pageHead('התקדמות')}<div class="tile">${emptyState('עוד לא סונכרנו קורסים.', '<a class="btn sm" href="#/settings">להגדרות ←</a>')}</div>`;
  const t = pgTotals();
  const solved = vc.reduce((n, c) => n + pgSolved(learnOf(c)), 0);
  const exams = vc.map(pgExam).filter(Boolean).sort((a, b) => a.date - b.date);
  const full = vc.filter((c) => pgList(c.id).length && pgList(c.id).every((x) => x.done)).length;
  const withList = vc.filter((c) => pgList(c.id).length).length;
  const card = (c) => {
    const st = pgStats(c);
    const pct = st.all ? Math.round(st.p * 100) : null;
    return `<a class="pg-crs ${pgPat(c)}${pct === 100 ? ' full' : ''}" href="#/progress?c=${c.id}" style="${cstyle(c.id)}">
      <span class="crs-ban" aria-hidden="true">${st.exam ? pgExamChip(st.exam) : ''}</span>
      <span class="pg-crs-ring">${pgRing(st.p, 64, 6)}<b>${pct ?? '–'}${pct != null ? '<small>%</small>' : ''}</b></span>
      <span class="pg-crs-b"><b class="pg-crs-t" dir="auto">${esc(c.fullname)}</b>
        <span class="pg-crs-m">${st.all ? `${st.done}/${st.all} נושאים` : 'אין עדיין נושאים'}${st.lc ? ` · ${st.solved}/${st.qs} שאלות` : ''}${st.weeks.length ? ` · ${st.weeks.length} שבועות` : ''}</span>
        ${pgStrip(c, st)}</span></a>`;
  };
  return `
  ${pageHead('התקדמות', t.all ? `${t.done} מתוך ${t.all} נושאים בכל הקורסים` : 'הנושאים של כל קורס, ומה כבר עברת')}
  <section class="pg-hero gloss skin-indigo" aria-label="ההתקדמות בכל הקורסים">
    <div class="pg-hm"><span class="k-label">כל הקורסים</span>
      <span class="pg-big">${t.all ? Math.round(t.p * 100) : 0}<small>%</small></span>
      <span class="pg-cap">${t.all ? `${t.done === 1 ? 'נושא אחד' : `${t.done} נושאים`} מתוך ${t.all}` : 'הנושאים נטענים מהסילבוס של כל קורס'}</span>
      <span class="k-bar" aria-hidden="true"><i style="--p:${t.p.toFixed(3)}"></i></span></div>
    <span class="pg-rw pg-hr">${pgRing(t.p, 104, 10)}<span class="pg-n">${full}/${withList}<small>קורסים הושלמו</small></span></span>
  </section>
  <div class="sum-band tile pg-band" role="group" aria-label="סיכום">
    <div class="sum-stat"><b>${t.done}<small>/${t.all}</small></b><span>נושאים סומנו</span></div>
    <div class="sum-stat"><b>${solved.toLocaleString('he-IL')}</b><span>שאלות נפתרו</span></div>
    <div class="sum-stat"><b>${exams.length ? pgDays(exams[0].date) : '–'}</b><span>${exams.length ? `ימים למבחן ב${esc(cname(exams[0].courseId) || 'קורס')}` : 'אין מבחן קרוב'}</span></div>
  </div>
  <h2 class="pg-sec-h">הקורסים</h2>
  <div class="pg-grid">${vc.map(card).join('')}</div>`;
}
function viewProgressCourse(c) {
  setTimeout(pgAutoFill, 0);
  const st = pgStats(c);
  const { l, lc } = st;
  const editing = ui.pgEdit === String(c.id);
  const firstOpen = l.find((x) => x.w && !x.done)?.w;
  const weekCard = (w) => {
    const wl = l.filter((x) => x.w === w);
    const wd = wl.filter((x) => x.done).length;
    const wk = lc?.weeks.find((y) => y.n === w);
    const sq = pgSolved(lc, w);
    const k = `${c.id}:${w}`;
    const open = pgOpen.has(k) || (!pgOpen.size && w === firstOpen);
    const p = wl.length ? wd / wl.length : 0;
    return `<details class="pg-week${p >= 1 ? ' full' : ''}" data-pg="${k}" ${open ? 'open' : ''}>
      <summary><span class="pg-wring">${pgRing(p, 46, 5)}<b>${p >= 1 ? '✓' : w}</b></span>
        <span class="pg-wh"><b>שבוע ${w}${wk ? ` · <span dir="auto">${esc(wk.title)}</span>` : ''}</b>
          <span>${wd}/${wl.length} נושאים${wk ? ` · ${sq}/${wk.nq} שאלות` : ''}</span></span></summary>
      <ol class="pg-list plain">${pgRows(c, wl, editing)}</ol>
      ${lc ? `<a class="pg-learn-big" href="#/learn?c=${c.id}&w=${w}">${LRN_IC}<span>ללמוד את שבוע ${w}</span>${IC3.chevL}</a>` : ''}
    </details>`;
  };
  const own = l.filter((x) => !x.w);
  const nextW = l.find((x) => x.w && !x.done)?.w || lc?.weeks[0]?.n;
  return `
  <nav class="set-back"><a href="#/progress">${SIC.back}התקדמות</a></nav>
  <header class="pg-cover ${pgPat(c)}" style="${cstyle(c.id)}">
    <span class="crs-ban" aria-hidden="true"></span>
    <div class="pg-cover-b">
      <span class="pg-crs-ring big">${pgRing(st.p, 84, 8)}<b>${st.all ? Math.round(st.p * 100) : '–'}${st.all ? '<small>%</small>' : ''}</b></span>
      <h1 class="pg-cover-t" dir="auto">${esc(c.fullname)}</h1>
      <span class="pg-cover-m">${st.all ? `${st.done} מתוך ${st.all} נושאים` : 'אין עדיין נושאים'}${lc ? ` · ${st.solved} מתוך ${st.qs} שאלות` : ''}</span>
      <span class="pg-cover-row">${st.exam ? pgExamChip(st.exam) : ''}${lc && nextW ? `<a class="btn primary sm pg-cover-go" href="#/learn?c=${c.id}&w=${nextW}">${LRN_IC}ללמוד · שבוע ${nextW}</a>` : ''}</span>
    </div>
  </header>
  ${st.weeks.length ? `<div class="pg-weeks">${st.weeks.map(weekCard).join('')}</div>` : ''}
  ${own.length ? `<section class="tile pg-own"><h2 class="pg-sec-h in">${st.weeks.length ? 'נושאים שלי' : 'הנושאים'}</h2><ol class="pg-list plain">${pgRows(c, own, editing)}</ol></section>` : ''}
  ${!l.length ? `<div class="tile pg-empty"><p>${pgBusy.has(String(c.id)) ? 'טוען את הנושאים מהסילבוס…' : 'עוד אין נושאים לקורס הזה.'}</p>${c.tau || (S.moodle.contents[c.id] || []).length > 1 ? `<button type="button" class="btn sm" data-action="pgLoad" data-cid="${c.id}" ${pgBusy.has(String(c.id)) ? 'disabled' : ''}>${pgBusy.has(String(c.id)) ? 'טוען…' : c.tau ? 'טעינת הנושאים מהסילבוס' : 'טעינת הנושאים מ־Moodle'}</button>` : ''}</div>` : ''}
  <div class="tile pg-tools"><label class="pg-add"><span class="sr">נושא חדש</span><input type="text" placeholder="הוספת נושא משלך…" maxlength="200" dir="auto" data-pg-add="${c.id}"></label>
    <button type="button" class="btn sm" data-action="pgAdd" data-cid="${c.id}">הוספה</button>
    ${l.length ? `<button type="button" class="btn sm ghost" data-action="pgEdit" data-cid="${c.id}" aria-pressed="${editing}">${editing ? 'סיום' : 'עריכה'}</button>` : ''}
    ${editing ? `<button type="button" class="btn sm ghost danger" data-action="pgClear" data-cid="${c.id}">ניקוי הרשימה</button>` : ''}
    ${editing || !l.length ? pgLinkSelect(c) : ''}</div>`;
}
document.addEventListener('toggle', (e) => {
  const k = e.target?.dataset?.pg;
  if (k && e.target.matches('details.pg-week')) { if (e.target.open) pgOpen.add(k); else pgOpen.delete(k); }
}, true);
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing || !e.target.matches?.('[data-pg-add]')) return;
  e.preventDefault();
  pgAddTopic(e.target.dataset.pgAdd, e.target);
});
function pgAddTopic(cid, input) {
  const v = String(input?.value || '').trim();
  if (!v) { input?.focus(); return; }
  if (pgList(cid).length >= 80) { toast('אפשר עד 80 נושאים בקורס.', true); return; }
  pgSet(cid, [...pgList(cid), { id: pgId(), t: v.slice(0, 200), done: false }]);
  pgOpen.add(String(cid));
  pgSave(cid);
  render();
  requestAnimationFrame(() => document.querySelector(`[data-pg-add="${CSS.escape(String(cid))}"]`)?.focus());
}

// ---------- קורסים, like Moodle's "My courses" (owner only: S.lab, 2026-11-26) ----------
// The tab shows the courses as cards (a patterned banner in the course's colour, name, code, Moodle's category, the
// completion progress); a card opens the course's materials at #/materials?c=<id>, with a back link to the list.
// (i) on a course card (owner, 2026-12-01): the syllabus and what is good to know, in the sheet (lib/syllabus.js).
const INFO_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.75"/><path d="M12 11v5.25"/><circle cx="12" cy="7.9" r=".55" fill="currentColor"/></svg>';
const crsInfoCache = new Map(); // course id → { data } | { error } | { loading }
const MOED = { 'א': 'מועד א׳', 'ב': 'מועד ב׳', 'ג': 'מועד ג׳', 'מ': 'מועד מיוחד' };
const nameKey = (n) => String(n || '').replace(/^(ד"ר|ד״ר|פרופ'|פרופ׳|מר|גב'|גב׳|דר')\s*/, '').split(/\s+/).filter(Boolean).sort().join(' ');
function crsInfoSheet(c) {
  const st = crsInfoCache.get(String(c.id)) || { loading: true };
  const info = st.data;
  const sy = info?.syllabus?.found ? info.syllabus : null;
  const semWord = (sem) => (sem?.endsWith('a') ? 'סמסטר א׳' : sem?.endsWith('b') ? 'סמסטר ב׳' : '');
  const head = { skin: 'indigo', glyph: INFO_IC, kind: 'על הקורס', title: tx(c.fullname),
    sub: info ? `<bdi dir="ltr">${esc(info.code)}</bdi>${semWord(info.semester) ? ` · ${semWord(info.semester)}` : ''}${sy?.sessions?.[0]?.hours ? ` · ${esc(sy.sessions[0].hours)} ש״ס` : ''}` : '' };
  if (st.loading) return sheetFrame({ ...head, body: '<p class="sh-note sy-wait">טוען את הסילבוס מאתר האוניברסיטה…</p>' });
  if (st.error) return sheetFrame({ ...head, body: `<p class="sh-note">${esc(st.error)}</p>`, actions: `<button type="button" class="btn wide" data-action="crsInfo" data-id="${esc(c.id)}" data-retry="1">לנסות שוב</button>` });
  const sec = (title, html) => (html ? `<section class="sy-sec"><h3 class="sy-h">${title}</h3>${html}</section>` : '');
  // Staff: the syllabus's lecturers (with e-mail and office hours), then the rest of the catalogue's staff.
  const lect = sy?.lecturers || [];
  const known = new Set(lect.map((l) => nameKey(l.name)));
  const others = (info.staff || []).filter((p) => !known.has(nameKey(p.name)));
  const role = (r) => (r.includes('שיעור') ? 'מרצה' : r.includes('מעבדה') ? 'מעבדה' : r.includes('תרגיל') ? 'תרגול' : r[0] || '');
  const staff = [
    ...lect.map((l) => `<li class="sy-p"><span class="sy-pn" dir="auto">${esc(l.name)}</span><span class="sy-pr">${esc(l.role || 'מרצה')}</span>
      ${l.email ? `<a class="sy-pm" href="mailto:${esc(l.email)}" dir="ltr">${esc(l.email)}</a>` : ''}${l.hours ? `<span class="sy-ph">שעות קבלה: <span dir="auto">${esc(l.hours)}</span></span>` : ''}</li>`),
    ...others.map((p) => `<li class="sy-p"><span class="sy-pn" dir="auto">${esc(p.name)}</span><span class="sy-pr">${esc(role(p.roles))}</span></li>`),
  ].join('');
  const when = (sy?.sessions || []).map((x) => shRow(IC3.clock, esc(x.mode || 'שיעור'), `יום ${esc(x.day)}׳ <bdi dir="ltr">${esc(x.time)}</bdi>${x.building || x.room ? `<span class="sh-vnote" dir="auto">${esc([x.building, x.room].filter(Boolean).join(' '))}</span>` : ''}`)).join('');
  // Official exam dates (Arazim), each against the person's own list: in it, in it at another time, or "add".
  const mine = S.user.exams.filter((e) => String(e.courseId) === String(c.id));
  const exams = (info.exams || []).map((x) => {
    const have = mine.find((e) => sod(e.date) === sod(x.at));
    const v = have ? (have.date === x.at ? '<span class="sy-ok">ברשימה שלך ✓</span>' : `<span class="sy-warn">אצלך ב־${t1(fmtTime(have.date))}</span>`)
      : x.at > now() ? `<button type="button" class="btn sm" data-action="addOfficialExam" data-cid="${esc(c.id)}" data-at="${x.at}" data-moed="${esc(x.moed)}">הוספה למבחנים</button>` : '';
    return `<li class="sy-ex"><span class="sy-exk">${esc(MOED[x.moed] || `מועד ${x.moed}`)}</span><span class="sy-exd">${esc(fmtDay(x.at))}<span class="sy-ext">${t1(fmtTime(x.at))}</span></span><span class="sy-exv">${v}</span></li>`;
  }).join('');
  const tasks = sy?.tasks?.length ? `<p class="sy-tasks">${sy.tasks.map((t) => `<span class="sy-chip" dir="auto">${esc(t)}</span>`).join('')}</p>${sy.taskNote ? `<p class="sh-note">${esc(sy.taskNote)}</p>` : ''}` : '';
  const facts = [shRow(IC3.book, 'מספר קורס', `<bdi dir="ltr">${esc(info.code)}</bdi>`), sy?.unit ? shRow(IC3.stack, 'יחידה', `<span dir="auto">${esc(sy.unit)}</span>`) : ''].join('');
  const body = `
    ${!sy ? `<p class="sh-note">${info.syllabus ? 'לקורס הזה אין סילבוס באתר האוניברסיטה.' : 'אתר הסילבוסים של האוניברסיטה לא ענה עכשיו.'} מה שיש בקטלוג הקורסים מופיע כאן.</p>` : ''}
    ${sec('מבחנים', exams ? `<ul class="sy-exams">${exams}</ul>` : '')}
    ${sec('סגל', staff ? `<ul class="sy-people">${staff}</ul>` : '')}
    ${sec('מתי ואיפה', when ? `<ul class="sh-list">${when}</ul>` : '')}
    ${sec('על מה הקורס', sy?.content ? `<div class="sh-prose sy-prose${sy.content.length > 320 ? ' clamp' : ''}" dir="auto">${esc(sy.content)}</div>${sy.content.length > 320 ? '<button type="button" class="linkbtn sy-morebtn" data-action="syMore">להמשך הקריאה</button>' : ''}` : '')}
    ${sec('מטלות וציון', tasks)}
    ${sec('דרישות קדם', sy?.prereq ? `<p class="sy-pre" dir="auto">${esc(sy.prereq)}</p>` : '')}
    <ul class="sh-list">${facts}</ul>`;
  const actions = `${sy?.fullUrl ? `<a class="btn primary wide" href="${esc(sy.fullUrl)}" target="_blank" rel="noopener">לסילבוס המפורט</a>` : ''}
    <div class="sh-actions-row"><a class="btn" href="${esc(info.syllabusUrl)}" target="_blank" rel="noopener">באתר האוניברסיטה</a>${c.url ? `<a class="btn" href="${esc(c.url)}" target="_blank" rel="noopener">פתיחה ב־Moodle</a>` : ''}</div>`;
  return sheetFrame({ ...head, body, actions });
}
const CAP_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M2.75 9.25 12 5l9.25 4.25L12 13.5z" class="ic-fill-soft"/><path d="M2.75 9.25 12 5l9.25 4.25L12 13.5z"/><path d="M6.5 11.3v4.45c0 1.45 2.45 2.75 5.5 2.75s5.5-1.3 5.5-2.75V11.3M21.25 9.25v5.25"/></svg>';
// A pattern that fits the course, chosen from its name (Hebrew or English); anything else gets the geometric one.
// Order matters: "...להנדסת חשמל ואלקטרוניקה" is in many course names, so electricity and electronics only count when
// nothing more specific matched (2026-11-27: algebra and mechanics had come out as circuits).
const CRS_PATTERNS = [
  ['circuit', /מעגל|circuit/i],
  ['lab', /מעבד|lab/i],
  ['complex', /מרוכב|אנליז|חדו|חשבון דיפ|אינפי|complex|analysis|calculus/i],
  ['prob', /הסתבר|סטטיסט|probab|statist/i],
  ['quantum', /קוו?א?נט|מצב מוצק|פיזיק|פיסיק|מכניק|quantum|physic|mechanic/i],
  ['algebra', /אלגבר|ליניאר|מטריצ|algebra|linear|matri/i],
  ['code', /תכנות|מחשב|אלגוריתם|נתונים|תוכנה|python|פייתון|matlab|program|comput|algorithm|software|data/i],
  ['circuit', /אלקטרו|חשמל|electr/i],
];
const crsPattern = (c) => { const s = `${c.fullname} ${c.shortname}`; return (CRS_PATTERNS.find(([, re]) => re.test(s)) || ['geo'])[0]; };
// Back by swiping from the right edge to the left (owner only: S.lab, 2026-11-26: "change it to right to left"). iOS's
// own back gesture comes from the left edge (LTR) and cannot be turned around; this one suits a Hebrew app: on a course
// (#/materials?c=) or a Settings page (#/settings?p=), a swipe that starts at the right edge moves the page with the
// finger and, past a third of the screen or with a quick flick, slides it away and returns to the list.
// Library and Career are opened from Today's shortcuts (the library also from Settings), not from the tab bar: going
// back returns to the screen they were opened from (remembered on the way in), else to Today.
const BACK_FROM_ANYWHERE = new Set(['library', 'career', 'daily']);
let cameFrom = '';
window.addEventListener('hashchange', (e) => {
  const to = currentRoute(), from = routeOf(e.oldURL);
  if (BACK_FROM_ANYWHERE.has(to) && from && from !== to) cameFrom = `#${String(e.oldURL).split('#')[1] || '/today'}`;
});
const backTarget = () => {
  const h = location.hash, r = currentRoute();
  if (r === 'materials' && /[?&]c=/.test(h)) return '#/materials';
  if (r === 'settings' && /[?&]p=/.test(h)) return '#/settings';
  if (r === 'admin') return '#/settings'; // opened from Settings (owner 2026-12-05)
  if (r === 'learn') return /[?&]c=(\d+)/.test(h) ? `#/progress?c=${/[?&]c=(\d+)/.exec(h)[1]}` : '#/progress';
  if (r === 'progress' && /[?&]c=/.test(h)) return '#/progress';
  if (r === 'drive') { const k = /[?&]p=([\w.-]+)/.exec(h)?.[1] || ''; if (!k) return '#/materials'; const up = k.split('.').slice(0, -1).join('.'); return up ? `#/drive?p=${up}` : '#/drive'; }
  if (BACK_FROM_ANYWHERE.has(r)) return cameFrom && !BACK_FROM_ANYWHERE.has(routeOf(location.origin + '/' + cameFrom)) ? cameFrom : '#/today';
  return null;
};
(function edgeBack() {
  let g = null;
  const app = () => $('#app');
  document.addEventListener('touchstart', (e) => {
    g = null;
    if (!S?.lab || e.touches.length !== 1 || sheetEl.open || !$('#modal')?.hidden || REDUCED()) return;
    const t = e.touches[0];
    if (t.clientX < window.innerWidth - 28 || !backTarget()) return;
    g = { x0: t.clientX, y0: t.clientY, dx: 0, t0: performance.now(), on: false };
  }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (!g) return;
    const t = e.touches[0];
    const dx = t.clientX - g.x0, dy = t.clientY - g.y0;
    if (!g.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } // scrolling, not going back
      if (dx > -8) return;
      g.on = true;
      app().classList.remove('enter');
      app().style.transition = 'none';
    }
    g.dx = Math.min(0, dx);
    app().style.transform = `translateX(${g.dx}px)`;
    if (e.cancelable) e.preventDefault();
  }, { passive: false });
  const end = () => {
    if (!g) return;
    const { dx, t0, on } = g;
    g = null;
    if (!on) return;
    const el = app();
    const v = dx / Math.max(1, performance.now() - t0);
    if (dx < -window.innerWidth * 0.3 || (v < -0.45 && dx < -40)) {
      const to = backTarget();
      el.style.transition = 'transform .2s cubic-bezier(.3, .7, .4, 1)';
      el.style.transform = `translateX(${-window.innerWidth}px)`;
      setTimeout(() => { el.style.transition = ''; el.style.transform = ''; if (to) location.hash = to; }, 190);
    } else {
      el.style.transition = 'transform .32s var(--ease-snappy)';
      el.style.transform = '';
      setTimeout(() => { el.style.transition = ''; }, 340);
    }
  };
  document.addEventListener('touchend', end);
  document.addEventListener('touchcancel', end);
})();
// ---------- הדרייב המלא: the degree's shared Google Drive, browsed live (server: lib/drive.js; docs/drive.md) ----------
// #/drive is the top; #/drive?p=a.b.c is a folder by its path of ids below the top. Folders open here; files open in
// Google Drive. Each folder answer is kept for this visit.
const DRIVE_LOGO = '<svg viewBox="0 0 87.3 78" aria-hidden="true"><path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da"/><path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0-1.2 4.5h27.5z" fill="#00ac47"/><path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335"/><path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d"/><path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc"/><path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00"/></svg>';
const DV_KIND = { pdf: 'PDF', doc: 'W', slides: 'P', sheet: 'X', image: 'IMG', video: '▶', code: '</>', zip: 'ZIP', text: 'TXT', file: '•' };
const driveUi = { cache: new Map(), loading: null, err: '' }; // loading: the key being fetched ('' is the top), null: none
const driveKey = () => /[?&]p=([\w.-]+)/.exec(location.hash)?.[1] || '';
async function driveLoad(key) {
  driveUi.loading = key; driveUi.err = '';
  try { driveUi.cache.set(key, await api('GET', `/api/drive?f=${encodeURIComponent(key)}`)); }
  catch (e) { driveUi.err = e.message || 'אי אפשר לפתוח את הדרייב כרגע.'; }
  driveUi.loading = null;
  if (currentRoute() === 'drive' && driveKey() === key) render();
}
function viewDrive() {
  const key = driveKey();
  const d = driveUi.cache.get(key);
  if (!d && driveUi.loading !== key && !driveUi.err) driveLoad(key);
  const up = key.split('.').slice(0, -1).join('.');
  const back = key ? `<nav class="set-back"><a href="#/drive${up ? `?p=${up}` : ''}">${SIC.back}${esc(d?.path.at(-2)?.name || 'הדרייב המלא')}</a></nav>`
    : `<nav class="set-back"><a href="#/materials">${SIC.back}קורסים</a></nav>`;
  const title = key ? (d?.path.at(-1)?.name || '…') : 'הדרייב המלא';
  const crumbs = d && key ? d.path.slice(1, -1).map((c) => esc(c.name)).join(' › ') : '';
  const head = `${back}${pageHead(`<span dir="auto">${esc(title)}</span>`, key ? crumbs : 'כל חומרי התואר, לפי שנה, סמסטר וקורס')}`;
  if (!d) return `${head}${driveUi.err ? `<div class="banner" dir="auto">${esc(driveUi.err)}</div>` : '<div class="dn-wait tile"><span class="spin" aria-hidden="true"></span><p>פותח את הדרייב…</p></div>'}`;
  const folders = d.entries.filter((e) => e.folder), files = d.entries.filter((e) => !e.folder);
  // Folders as small course cards (owner 2026-11-27: "like the courses design"): the purple banner with the pattern that
  // fits the name (crsPattern), a folder icon, the name; two to a row.
  const fCard = (e) => `<a class="crs dv-card pat-${crsPattern({ fullname: e.name, shortname: '' })}" href="#/drive?p=${key ? `${key}.` : ''}${esc(e.id)}">
      <span class="crs-ban" aria-hidden="true"><span class="crs-ic">${IC2.folder || ''}</span></span>
      <span class="crs-b"><b class="crs-t" dir="auto">${esc(e.name)}</b></span></a>`;
  const fileRow = (e) => `<li class="set-row"><a class="set-btn" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer"><span class="dv-ic dv-${esc(e.type)}" aria-hidden="true">${esc(DV_KIND[e.type] || '•')}</span><span class="set-l"><b dir="auto">${esc(e.name)}</b>${e.modified ? `<span dir="auto">${esc(e.modified)}</span>` : ''}</span><span class="set-chev lib-ext">${IC2.ext}</span></a></li>`;
  return `${head}
  <div class="set2 dv">
    ${folders.length ? `<div class="dv-grid">${folders.map(fCard).join('')}</div>` : ''}
    ${files.length ? `<section>${folders.length ? secH('קבצים') : ''}<ul class="group">${files.map(fileRow).join('')}</ul></section>` : ''}
    ${!d.entries.length ? `<div class="tile">${emptyState('התיקייה ריקה.')}</div>` : ''}
    <p class="dn-note muted"><a href="${esc(key ? `https://drive.google.com/drive/folders/${key.split('.').at(-1)}` : 'https://drive.google.com/drive/folders/YOUR_DRIVE_FOLDER_ID')}" target="_blank" rel="noopener noreferrer">פתיחה ב־Google Drive${IC2.ext}</a> · הדרייב נבנה בידי סטודנטים להנדסת חשמל.</p>
  </div>`;
}

const matOpen = new Set();
window.addEventListener('hashchange', () => matOpen.clear());
document.addEventListener('toggle', (e) => {
  const k = e.target.dataset?.sk;
  if (k && e.target.matches('details.sec')) { if (e.target.open) matOpen.add(k); else matOpen.delete(k); }
}, true);
const matCourseInHash = () => Number(/[?&]c=(\d+)/.exec(location.hash)?.[1]) || 0;
function viewCourses() {
  const vc = visibleCourses();
  if (!vc.length) return `${pageHead('קורסים')}<div class="tile">${emptyState('עוד לא סונכרנו קורסים.', '<a class="btn sm" href="#/settings">להגדרות ←</a>')}</div>`;
  const q = String(ui.crsSearch || '').trim().toLowerCase();
  const card = (c) => {
    const n = matMods(c.id).length;
    const sub = [c.shortname && c.shortname !== c.fullname ? `<span dir="auto">${esc(c.shortname)}</span>` : '', c.contacts?.[0] ? `<span dir="auto">${esc(c.contacts[0])}</span>` : '', n ? `${n} פריטים` : ''].filter(Boolean).join(' · ');
    const hay = `${c.fullname} ${c.shortname} ${c.category || ''} ${(c.contacts || []).join(' ')}`.toLowerCase();
    return `<a class="crs pat-${crsPattern(c)}" href="#/materials?c=${c.id}" style="${cstyle(c.id)}" data-hay="${esc(hay)}"${q && !hay.includes(q) ? ' hidden' : ''}>
      <span class="crs-ban" aria-hidden="true"><span class="crs-ic">${CAP_IC}</span></span>
      <span class="crs-b"><span class="crs-tr"><b class="crs-t" dir="auto">${esc(c.fullname)}</b>${c.tau ? `<button type="button" class="crs-info" data-action="crsInfo" data-id="${esc(c.id)}" aria-label="על הקורס: סילבוס, סגל ומבחנים" title="על הקורס">${INFO_IC}</button>` : ''}</span>${sub ? `<span class="crs-s"><span class="crs-dot" aria-hidden="true"></span>${sub}</span>` : ''}
        ${c.category ? `<span class="crs-cat" dir="auto">${esc(c.category)}</span>` : ''}
        ${c.progress != null ? `<span class="crs-p"><span class="crs-bar"><i style="--p:${(c.progress / 100).toFixed(2)}"></i></span><span class="crs-pct">${c.progress}%</span></span>` : ''}</span></a>`;
  };
  return `
  ${pageHead('קורסים', vc.length === 1 ? 'קורס אחד' : `${vc.length} קורסים`)}
  <div class="crs-wrap">
    <div class="crs-top"><label class="search crs-search"><span class="sr">חיפוש קורס</span>${IC2.search}<input type="search" id="crsSearch" placeholder="חיפוש קורס…" value="${esc(ui.crsSearch || '')}" data-input="crsSearch" autocomplete="off"></label>
      <a class="crs-drive" href="#/drive" aria-label="הדרייב המלא" title="הדרייב המלא">${DRIVE_LOGO}</a></div>
    <div class="crs-grid">${vc.map(card).join('')}</div>
    <p class="crs-none muted"${!q || vc.some((c) => `${c.fullname} ${c.shortname} ${c.category || ''} ${(c.contacts || []).join(' ')}`.toLowerCase().includes(q)) ? ' hidden' : ''}>לא נמצא קורס.</p>
  </div>`;
}
// The way into ללמוד from a course page: the first week with a topic not yet ticked (docs/learn.md).
// ===== Zoom links of a course (server: lib/zoom.js collects them at each sync; docs/zoom.md) =====
// Lecture, tutorial and office-hours links the course posts in Moodle, one row each on the course's page, and the
// matching one as "הצטרפות לזום" on a class in the timetable.
const ZOOM_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="2.75" y="6.25" width="13" height="11.5" rx="3"/><path d="M15.75 10.5l5.5-3.25v9.5l-5.5-3.25"/></svg>';
const COPY_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.25" y="8.25" width="11.5" height="11.5" rx="2.5"/><path d="M15.75 8.25V6.5a2.25 2.25 0 0 0-2.25-2.25H6.5A2.25 2.25 0 0 0 4.25 6.5v7a2.25 2.25 0 0 0 2.25 2.25h1.75"/></svg>';
const ZOOM_ROLE = { lecture: 'הרצאה', tutorial: 'תרגול', office: 'שעות קבלה' };
// Three sources, one list (docs/zoom.md): what the course posts in Moodle (the sync), Zoom addresses in the course's
// own announcements (newest first, the last 4 months), and links the person added themselves.
const ZOOM_HOST_RE = /^(?:[\w-]+\.)*zoom(?:gov)?\.(?:us|com)$/i;
const isZoomLink = (u) => { try { const x = new URL(u); return /^https?:$/.test(x.protocol) && ZOOM_HOST_RE.test(x.hostname); } catch { return false; } };
const zoomNum = (u) => { try { const x = new URL(u); return (/\/(?:j|w|s|wc\/join|wc)\/(\d{9,12})\b/.exec(x.pathname) || [])[1] || null; } catch { return null; } };
const zoomRoleOf = (t) => (/שעות\s*קבלה|שעת\s*קבלה|office\s*hours?/i.test(t) ? 'office' : /תרגול|מתרגל|recitation|tutorial|\bTA\b/i.test(t) ? 'tutorial' : /הרצא|מרצה|lecture/i.test(t) ? 'lecture' : '');
function zoomFromNews(cid) {
  const out = [];
  for (const n of allNews()) {
    if (String(n.courseId) !== String(cid) || now() - n.time > 120 * 86400000) continue;
    const text = `${n.message || ''}\n${n.brief || ''}`;
    for (const line of text.split('\n')) {
      for (const m of line.matchAll(/https?:\/\/[^\s<>"')\]]+/g)) {
        const url = m[0].replace(/[.,;:!?]+$/, '');
        if (isZoomLink(url)) out.push({ url, role: zoomRoleOf(`${line} ${n.subject}`), who: null, id: zoomNum(url), label: n.subject, news: n.time });
      }
    }
  }
  return out.sort((a, b) => b.news - a.news).slice(0, 3);
}
let zoomSharedLast = {};
// Links the people of the course added (shared with everyone in it); the server sends null until it has read them.
const zoomShared = () => { if (S?.zoomShared) zoomSharedLast = S.zoomShared; return zoomSharedLast; };
function zoomOf(cid) {
  const shared = (zoomShared()[cid] || []).map((z) => ({ ...z, id: zoomNum(z.url), zid: z.id, added: true, label: z.label || '' }));
  // From before sharing: links kept on the person's own account (only they see them).
  const own = (S.user?.zoomLinks?.[cid] || []).map((z) => ({ ...z, id: zoomNum(z.url), zid: z.id, added: true, mine: true, canEdit: true, label: z.label || '' }));
  const all = [...shared, ...own, ...(S.moodle?.zoom?.[cid] || []), ...zoomFromNews(cid)];
  const seen = new Set();
  const key = (z) => z.id || z.url.split('?')[0].toLowerCase();
  const order = { lecture: 0, tutorial: 1, office: 2 };
  return all.filter((z) => !seen.has(key(z)) && seen.add(key(z))).sort((a, b) => (order[a.role] ?? 3) - (order[b.role] ?? 3));
}
function zoomFmt(id) {
  const s = String(id || '');
  return s.length === 11 ? `${s.slice(0, 3)} ${s.slice(3, 7)} ${s.slice(7)}` : s.length >= 9 ? `${s.slice(0, 3)} ${s.slice(3, 6)} ${s.slice(6)}` : s;
}
/** "הרצאה · ד״ר נועה לוי"; a link with no known role goes by its own name. */
const zoomTitle = (z) => {
  const head = ZOOM_ROLE[z.role] || z.label || 'זום';
  return z.who && !head.includes(z.who) ? `${head} · ${z.who}` : head;
};
function zoomSub(z) {
  const parts = [];
  if (z.news) parts.push(`מהודעה ${esc(rel(z.news))}`); // first: it says how fresh it is
  else if (ZOOM_ROLE[z.role] && z.label && !/^(ב?זום|zoom|קישור|לינק|כניסה|לחצו כאן|here|link)(\s+ל?זום)?$/i.test(z.label.trim())) parts.push(esc(z.label));
  parts.push(z.id ? `מזהה <bdi dir="ltr">${esc(zoomFmt(z.id))}</bdi>` : z.activity ? 'נפתח דרך Moodle' : 'חדר אישי');
  if (z.added) parts.push(z.mine ? 'הוספת' : z.by ? `הוסיף/ה ${esc(firstName(z.by))}` : 'נוסף בקורס');
  else if (z.file) parts.push(`מתוך ${esc(z.file.replace(/\.[a-z0-9]{2,5}$/i, ''))}`); // no extension: it flips around in Hebrew
  else if (z.where && !z.news) parts.push(`ב${esc(z.where)}`);
  return parts.join(' · ');
}
/** The course page's "זום" group (nothing when the course posts no Zoom links). */
function crsZoom(c, compact = false) {
  const list = zoomOf(c.id);
  // Folds (owner 2026-12-14), on the phone and the Mac alike: one row with the camera icon, how many links and of what
  // kind, and a chevron. Closed until opened; the choice is remembered (ui.zoomOpen).
  const open = !!ui.zoomOpen;
  const kinds = [...new Set(list.map((z) => ZOOM_ROLE[z.role]).filter(Boolean))];
  const summary = list.length ? [list.length === 1 ? 'קישור אחד' : `${list.length} קישורים`, ...kinds].join(' · ') : 'עוד אין קישורים לקורס';
  const empty = list.length ? '' : '<li class="set-row zm-empty"><span class="set-l"><span>לא נמצא קישור זום בקורס ב־Moodle, בקבצים של המבוא או בהודעות. אפשר להדביק כאן קישור, או רשימה שלמה מעמוד הזום של הקורס.</span></span></li>';
  return `<section class="zm${compact ? ' zm-compact' : ''}${open ? ' open' : ''}" style="${cstyle(c.id)}" aria-label="קישורי זום של הקורס">
    <ul class="group zm-list">
      <li class="set-row zm-headrow"><button type="button" class="set-btn zm-head" data-action="zoomFold" aria-expanded="${open}" aria-controls="zmBody-${esc(c.id)}">
        <span class="zm-ic" aria-hidden="true">${ZOOM_IC}</span>
        <span class="set-l"><b>זום</b><span>${esc(summary)}</span></span><span class="zm-chev" aria-hidden="true">${IC3.chevL}</span></button></li>
      <li class="zm-body" id="zmBody-${esc(c.id)}"><ul class="zm-inner">${list.map((z, i) => `<li class="set-row zm-row">
      <a class="set-btn zm-open" href="${esc(z.url)}" target="_blank" rel="noopener"><span class="zm-ic" aria-hidden="true">${ZOOM_IC}</span>
        <span class="set-l"><b dir="auto">${esc(zoomTitle(z))}</b><span dir="auto">${zoomSub(z)}</span></span><span class="zm-join">הצטרפות</span></a>
      ${z.canEdit ? `<button type="button" class="zm-copy" data-action="zoomEdit" data-c="${esc(c.id)}" data-z="${esc(z.zid)}" aria-label="עריכת הקישור: ${esc(zoomTitle(z))}" title="עריכה">${ZOOM_EDIT_IC}</button>`
        : `<button type="button" class="zm-copy" data-action="zoomCopy" data-c="${esc(c.id)}" data-i="${i}" aria-label="העתקת הקישור: ${esc(zoomTitle(z))}" title="העתקת הקישור">${COPY_IC}</button>`}</li>`).join('')}
      ${empty}<li class="set-row"><button type="button" class="set-btn set-act lib-add" data-action="zoomAdd" data-c="${esc(c.id)}"><span class="lib-plus" aria-hidden="true">${IC3.plus}</span><span class="set-l"><b>הוספת קישורי זום</b></span></button></li>
      <li class="zm-note"><p>מ־Moodle (תיאור הקורס, היחידות, הקבצים של המבוא), מההודעות של הקורס, ומה שהוסיפו אנשים בקורס, לכולם. מתעדכן בכל סנכרון.</p></li></ul></li></ul></section>`;
}
const ZOOM_EDIT_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.75 19.25l1-4 9.5-9.5a2.1 2.1 0 0 1 3 3l-9.5 9.5z"/><path d="M13.75 7.25l3 3"/></svg>';
/**
 * Add links (one, or a pasted block: a course's "label: link" lines, Zoom's own list, a staff table; the server reads
 * each link's label, role and person), or change one of your own.
 */
function zoomForm(c, z) {
  // Adding: "אוטומטי" reads each link's own label (and covers "other"); changing one link: what it is, or "אחר".
  const roles = z ? [['lecture', 'הרצאה'], ['tutorial', 'תרגול'], ['office', 'שעות קבלה'], ['', 'אחר']] : [['auto', 'אוטומטי'], ['lecture', 'הרצאה'], ['tutorial', 'תרגול'], ['office', 'שעות קבלה']];
  const cur = z ? z.role ?? '' : 'auto';
  openModal({
    title: z ? 'קישור זום' : 'הוספת קישורי זום', skin: 'indigo', submit: 'שמירה',
    body: `<div class="form zm-form">
      ${z ? `<label class="field">הקישור<input type="url" name="url" dir="ltr" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" required value="${esc(z.url)}"></label>`
        : `<label class="field">קישור אחד, או כמה יחד<textarea name="text" rows="5" dir="auto" required spellcheck="false" placeholder="הרצאות - דני: https://…zoom.us/j/…&#10;תרגולים של מייק: https://…zoom.us/j/…"></textarea></label>
      <p class="hint">אפשר להדביק רשימה מהקורס או מעמוד הזום ב־Moodle: כל קישור נשמר עם השם שלידו, ומזוהה אם הוא הרצאה, תרגול או שעות קבלה, ושל מי.</p>`}
      <fieldset class="field"><legend>בשביל מה${z ? '' : ' (כשיש קישור אחד)'}</legend><div class="seg zm-roles" role="radiogroup">${roles.map(([k, l]) => `<label><input type="radio" name="role" value="${k}" ${cur === k ? 'checked' : ''}><span>${l}</span></label>`).join('')}</div></fieldset>
      <label class="field">של מי <span class="muted">(לא חובה)</span><input type="text" name="who" dir="auto" maxlength="80" list="zmWho" value="${esc(z?.who || '')}" placeholder="${esc(c.contacts?.[0] || 'שם המרצה')}"><datalist id="zmWho">${(c.contacts || []).map((n) => `<option value="${esc(n)}">`).join('')}</datalist></label>
      <p class="hint">${z ? 'השינוי מופיע אצל כל מי שבקורס.' : `הקישורים נשמרים לכל מי שלומד ${esc(c.shortname || c.fullname)} באפליקציה, עם השם שלך, ומופיעים גם בכפתור ״הצטרפות לזום״ של השיעורים. רק את/ה יכול/ה לשנות או למחוק אותם.`}</p></div>`,
    onSubmit: async (d) => {
      if (z) {
        const body = { url: String(d.url || '').trim(), role: d.role ?? '', who: d.who || '' };
        if (!isZoomLink(body.url)) { toast('זה לא קישור של Zoom.', true); return false; }
        return mutate('PUT', `/api/courses/${c.id}/zoom/${z.zid}`, body, 'נשמר');
      }
      const text = String(d.text || '').trim();
      if (!/zoom\.(us|com)\//i.test(text)) { toast('לא נמצא קישור של Zoom בטקסט.', true); return false; }
      try {
        const st = await api('POST', `/api/courses/${c.id}/zoom`, { text, role: d.role ?? 'auto', who: d.who || '' });
        const n = st.zoomAdded || 0;
        S = st;
        await render();
        toast(n > 1 ? `נוספו ${n} קישורים, לכל מי שבקורס` : n === 1 ? 'הקישור נוסף, לכל מי שבקורס' : st.zoomUpdated ? 'הקישורים כבר היו ברשימה, והפרטים שלהם עודכנו' : 'הקישורים האלה כבר ברשימה');
        return true;
      } catch (e) { toast(e.message, true); return false; }
    },
    danger: z ? { label: 'מחיקה', onClick: () => mutate('DELETE', `/api/courses/${c.id}/zoom/${z.zid}`, undefined, 'הקישור נמחק') } : undefined,
  });
}
/** The link for a class in the timetable: its own kind (lecture / tutorial), or the course's only link. */
function zoomForClass(x) {
  const list = zoomOf(x.courseId);
  // A class from the Moodle calendar has no type, only a title such as "מעגלים: הרצאה".
  const type = x.type && x.type !== 'moodle' ? x.type : /תרגול|tutorial|recitation/i.test(x.title || '') ? 'tutorial' : /הרצא|lecture/i.test(x.title || '') ? 'lecture' : '';
  return list.find((z) => z.role && z.role === type) || (list.length === 1 && !list[0].role ? list[0] : null);
}

function lrnCta(c) {
  if (!learn.idx) { if (!learn.idxP) learnIndex().then((d) => { if (d && currentRoute() === 'materials') render(); }); return ''; }
  const lc = learnOf(c);
  if (!lc || pgIsLab(c)) return '';
  const next = pgList(c.id).find((x) => x.w && !x.done)?.w || lc.weeks[0]?.n || 1;
  const wk = lc.weeks.find((x) => x.n === next);
  // Built like the "זום" row (owner 2026-12-14: "same size and format"): the same icon, text and height; the arrow
  // points left because this one opens a page.
  return `<section class="zm lrn-row" style="${cstyle(c.id)}"><ul class="group zm-list"><li class="set-row zm-headrow"><a class="set-btn zm-head" href="#/learn?c=${c.id}&w=${next}">
    <span class="zm-ic" aria-hidden="true">${LRN_IC}</span>
    <span class="set-l"><b>ללמוד את החומר</b><span>שבוע ${next}${wk ? ` · ${esc(wk.title)}` : ''} · ${lc.weeks.length} שבועות, ${lc.questions} שאלות</span></span><span class="zm-chev" aria-hidden="true">${IC3.chevL}</span></a></li></ul></section>`;
}
function viewMaterials() {
  if (!S.connection) return onboarding();
  if (S.lab) {
    const hc = matCourseInHash(); if (!hc || !course(hc)) return viewCourses();
    // Mac (owner 2026-12-14): a course opens with its Zoom section closed (it still opens with a click).
    if (isMac() && (hc !== ui.course || lastRoute !== 'materials')) ui.zoomOpen = false;
    ui.course = hc;
  }
  const vc = visibleCourses();
  if (!vc.length) return `${pageHead('חומרי לימוד')}<div class="tile">${emptyState('עוד לא סונכרנו קורסים.', '<a class="btn sm" href="#/settings">להגדרות ←</a>')}</div>`;
  if (!ui.course || !course(ui.course)) ui.course = vc[0].id;
  const q = ui.matSearch.trim().toLowerCase();
  const starred = S.user.starred;
  const finding = !!q || ui.starredOnly; // a search or the starred list: results from every course
  const nStarred = vc.reduce((n, c) => n + matMods(c.id).filter((m) => starred[matKey(m, c.id)]).length, 0);

  // One item: its kind's icon, its name (opens in the viewer), then one quiet line: kind · size · date (· course · topic).
  const modRow = (m, cid, extra = []) => {
    const files = m.files || [];
    const key = matKey(m, cid);
    const on = !!starred[key];
    const one = files.length === 1 ? files[0] : null;
    const main = one ? fileLink(one, m.name) : m.url ? `<a href="${esc(m.url)}" target="_blank" rel="noopener" dir="auto">${tx(m.name)}</a>` : `<span dir="auto">${tx(m.name)}</span>`;
    // in a course: kind · size · date. In results from every course: where it is (course · topic) · size.
    const meta = (extra.length ? [...extra, one?.filesize ? fmtSize(one.filesize) : '']
      : [esc(MOD_LABEL[m.modname] || m.modname), one?.filesize ? fmtSize(one.filesize) : '', files.length > 1 ? `${files.length} קבצים` : '', one?.timemodified ? esc(matDate(one.timemodified)) : '']).filter(Boolean).join(' · ');
    return `<li class="mod"><span class="mod-ic k-${esc(m.modname)}" aria-hidden="true">${IC2[MOD_ICON[m.modname]] || IC2.page}</span>
      <div class="grow"><div class="mod-name">${main}</div>
        ${files.length > 1 ? `<div class="mod-files">${files.map((f) => fileLink(f)).join('<span aria-hidden="true"> · </span>')}</div>` : ''}
        <div class="mod-meta">${meta}</div></div>
      ${one ? downloadLink(one) : ''}
      <button class="star${on ? ' on' : ''}" type="button" data-action="star" data-key="${esc(key)}" aria-pressed="${on}" aria-label="סימון בכוכב: ${esc(m.name)}">${IC2.star}</button></li>`;
  };

  const c = course(ui.course);
  let bar;
  let list;
  if (finding) {
    const hits = [];
    for (const x of vc) {
      for (const sec of S.moodle.contents[x.id] || []) {
        for (const m of sec.modules) {
          if (m.modname === 'label') continue;
          const text = `${m.name} ${sec.name} ${(m.files || []).map((f) => f.filename).join(' ')}`.toLowerCase();
          if ((!q || text.includes(q)) && (!ui.starredOnly || starred[matKey(m, x.id)])) hits.push({ c: x, sec, m });
        }
      }
    }
    bar = `<p class="res-bar-t" role="status">${hits.length === 1 ? 'תוצאה אחת' : `${hits.length} תוצאות`}${ui.starredOnly ? (hits.length === 1 ? ' מסומנת בכוכב' : ' מסומנות בכוכב') : ''}${q ? ` ל־״<span dir="auto">${esc(ui.matSearch.trim())}</span>״` : ''} · בכל הקורסים</p>
      <button type="button" class="res-link" data-action="matClear">ניקוי</button>`;
    list = `<div class="tile flush mat-list">${hits.length ? `<ul class="plain">${hits.slice(0, 200).map(({ c: x, sec, m }) => modRow(m, x.id, [`<span class="mod-c" style="${cstyle(x.id)}"><span class="res" aria-hidden="true"></span><span dir="auto">${esc(x.shortname || x.fullname)}</span></span>`, `<span dir="auto">${tx(sec.name)}</span>`])).join('')}</ul>`
      : emptyState(ui.starredOnly && !q ? 'עוד לא סומנו קבצים בכוכב.' : 'לא נמצא כלום.')}</div>`;
  } else {
    const secs = (S.moodle.contents[ui.course] || []).map((sec) => ({ sec, mods: sec.modules.filter((m) => m.modname !== 'label') })).filter((x) => x.mods.length);
    const n = secs.reduce((sum, x) => sum + x.mods.length, 0);
    bar = `<p class="res-bar-t" role="status">${n === 1 ? 'פריט אחד' : `${n} פריטים`}${secs.length > 1 ? ` ב־${secs.length} נושאים` : ''}</p>
      ${c?.url ? `<a class="res-link" href="${esc(c.url)}" target="_blank" rel="noopener">הקורס ב־Moodle${IC2.ext}</a>` : ''}`;
    // Owner only (S.lab, 2026-11-26: "begin closed when entering, don't open them for me"): every topic starts closed;
    // what is opened stays open through redraws until the screen is left (matOpen, cleared on navigation).
    const secOpen = (sec, i) => (S.lab ? matOpen.has(`${ui.course}:${sec.id ?? i}`) : i < 2);
    list = `<div class="tile flush mat-list">${secs.length ? secs.map(({ sec, mods }, i) => `<details class="sec" data-sk="${esc(`${ui.course}:${sec.id ?? i}`)}" ${secOpen(sec, i) ? 'open' : ''}><summary><span dir="auto">${tx(sec.name)}</span>${secFiles(mods).length > 1 ? `<button type="button" class="sec-dl" data-action="dlSection" data-sk="${esc(`${ui.course}:${sec.id ?? i}`)}" aria-label="${esc(`הורדת כל הקבצים בנושא ${sec.name} (${secFiles(mods).length})`)}" title="הורדת הכול">${IC2.download}<span class="sec-dl-n"></span></button>` : ''}<span class="n">${mods.length}</span></summary>
      ${sec.summary ? `<p class="sec-sum" dir="auto">${tx(sec.summary)}</p>` : ''}<ul class="plain">${mods.map((m) => modRow(m, ui.course)).join('')}</ul></details>`).join('')
      : emptyState('עוד אין חומרים בקורס הזה.')}</div>`;
  }

  const ups = S.user.uploads[ui.course] || [];
  const words = (String(S.user.notes[ui.course] || '').match(/\S+/g) || []).length;
  const pane = finding || S.lab ? 'moodle' : matPane(); // owner only: just the materials, no switch (2026-11-26)
  const count = { moodle: matMods(ui.course).length, notes: words, files: ups.length };
  const head = `<label class="search"><span class="sr">חיפוש בכל הקורסים</span>${IC2.search}<input type="search" id="matSearch" placeholder="חיפוש בכל הקורסים…" value="${esc(ui.matSearch)}" data-input="matSearch"></label>
    <button type="button" class="btn mat-starbtn${ui.starredOnly ? ' on' : ''}" data-action="starredOnly" aria-pressed="${ui.starredOnly}" aria-label="רק מה שסומן בכוכב (${nStarred})" title="רק מה שסומן בכוכב">${IC2.star}<span class="lbl">מסומנים</span>${nStarred ? `<span class="cnt-badge">${nStarred}</span>` : ''}</button>`;
  const labHead = S.lab && c ? `<nav class="set-back"><a href="#/materials">${SIC.back}קורסים</a></nav>
  <header class="crs-hero pat-${crsPattern(c)}" style="${cstyle(c.id)}"><span class="crs-ban" aria-hidden="true"><span class="crs-ic">${CAP_IC}</span></span>
    <span class="crs-b"><span class="crs-tr"><h1 class="crs-t" dir="auto">${esc(c.fullname)}</h1>${c.tau ? `<button type="button" class="crs-info" data-action="crsInfo" data-id="${esc(c.id)}" aria-label="על הקורס: סילבוס, סגל ומבחנים" title="על הקורס">${INFO_IC}</button>` : ''}</span><span class="crs-s"><span class="crs-dot" aria-hidden="true"></span>${[c.shortname && c.shortname !== c.fullname ? `<span dir="auto">${esc(c.shortname)}</span>` : '', c.contacts?.length ? `<span dir="auto">${esc(c.contacts.join(', '))}</span>` : ''].filter(Boolean).join(' · ')}</span>
    ${c.category || c.progress != null ? `<span class="crs-row">${c.category ? `<span class="crs-cat" dir="auto">${esc(c.category)}</span>` : ''}${c.progress != null ? `<span class="crs-p"><span class="crs-bar"><i style="--p:${(c.progress / 100).toFixed(2)}"></i></span><span class="crs-pct">${c.progress}%</span></span>` : ''}</span>` : ''}</span></header>
  <div class="crs-tools">${head}</div>` : ''; // Mac: both in the left column; phone: both at the bottom (below)
  return `
  ${labHead || pageHead('חומרי לימוד', null, head)}
  ${labHead ? '' : `<div class="pills mat-pills" role="group" aria-label="קורסים" data-scroll-x>${vc.map((x) => { const on = !finding && x.id === ui.course; return `<button type="button" class="pill${on ? ' on' : ''}" data-action="pickCourse" data-id="${x.id}" aria-pressed="${on}" style="${cstyle(x.id)}"><span class="res" aria-hidden="true"></span><span dir="auto">${esc(x.shortname || x.fullname)}</span> <span class="pill-n">${matMods(x.id).length}</span></button>`; }).join('')}</div>`}
  ${finding || S.lab ? '' : `<div class="sum-band tile mat-band" role="group" aria-label="מה להציג בקורס">${MAT_PANES.map(([k, l]) => `<button type="button" class="sum-stat" data-action="matPane" data-k="${k}" aria-pressed="${pane === k}"><b>${count[k].toLocaleString('he-IL')}</b><span>${l}</span></button>`).join('')}</div>`}
  <div class="mat-cols" data-pane="${pane}"${finding ? ' data-finding' : ''}>
    <section class="mat-pane p-moodle" aria-label="${finding ? 'תוצאות' : 'החומרים מ־Moodle'}"><div class="res-bar">${bar}</div>${list}
      ${S.lab && c && !finding && !isMac() ? `<div class="crs-foot">${lrnCta(c)}${crsZoom(c)}</div>` : ''}${finding ? '' : sumsSection(ui.course)}</section>
    <div class="stack">
      ${S.lab && c && !finding && isMac() ? `<div class="crs-side">${lrnCta(c)}${crsZoom(c, true)}</div>` : ''}
      <section class="tile notes-tile mat-pane p-notes" aria-labelledby="ntH">
        <div class="card-head"><h2 class="sec-title" id="ntH">הסיכום שלי <span class="muted" style="font-weight:400" dir="auto">· ${esc(c?.shortname || c?.fullname || '')}</span></h2>
          <div class="seg" role="group" aria-label="מצב הסיכום"><button data-action="notesMode" data-p="0" class="${!ui.notesPreview ? 'on' : ''}" aria-pressed="${!ui.notesPreview}">כתיבה</button><button data-action="notesMode" data-p="1" class="${ui.notesPreview ? 'on' : ''}" aria-pressed="${ui.notesPreview}">תצוגה</button></div></div>
        ${ui.notesPreview ? `<div class="md">${ltrHtml(md(S.user.notes[ui.course])) || '<p class="muted">עוד לא נכתב סיכום לקורס הזה.</p>'}</div>` : `<textarea class="notes" id="notes" data-input="notes" dir="auto" aria-label="הסיכום שלי" placeholder="הרצאה 3: הגדרות חשובות, נוסחאות מרכזיות…" aria-describedby="mdHint">${esc(S.user.notes[ui.course] || '')}</textarea>
        <p class="hint" id="mdHint">אפשר לכתוב ב־Markdown: <bdi dir="ltr">#</bdi> לכותרת, <bdi dir="ltr">**מודגש**</bdi>, <bdi dir="ltr">-</bdi> לרשימה, <bdi dir="ltr">[קישור](https://…)</bdi>. נשמר אוטומטית. <span id="noteStatus" role="status" aria-live="polite"></span></p>`}
      </section>
      <section class="tile files-tile mat-pane p-files" aria-labelledby="fH">
        <div class="card-head"><h2 id="fH">הקבצים שלי <span class="muted" style="font-weight:400" dir="auto">· ${esc(c?.shortname || c?.fullname || '')}</span></h2><label class="btn sm more">${IC2.upload}העלאה<input type="file" multiple class="sr" data-change="upload" aria-label="העלאת קבצים"></label></div>
        <div class="drop" data-drop>${IC2.upload}<span>אפשר לגרור לכאן סיכומים, סריקות או מצגות</span></div>
        ${ups.length ? `<ul class="plain files">${ups.map((u) => `<li class="mod"><span class="mod-ic k-upload" aria-hidden="true">${IC2.file}</span><div class="grow"><div class="mod-name"><a href="/api/uploads/${ui.course}/${u.id}" data-action="openFile" data-src="/api/uploads/${ui.course}/${u.id}" data-name="${esc(u.name)}" data-mime="${esc(u.type || '')}" dir="auto">${esc(u.name)}</a></div><div class="mod-meta">${[fmtSize(u.size), esc(matDate(u.time))].filter(Boolean).join(' · ')}</div></div>
          <button class="icon-link danger" type="button" data-action="delUpload" data-id="${u.id}" aria-label="מחיקת ${esc(u.name)}" title="מחיקה">${IC2.trash}</button></li>`).join('')}</ul>` : ''}
      </section>
    </div>
  </div>`;
}

// ===== הודעות (news) =====

function viewNews() {
  if (!S.connection && !S.gmail?.connected && !S.user.library?.news?.length) return onboarding();
  let items = allNews().filter((n) => !n.courseId || !course(n.courseId)?.hidden);
  if (ui.newsCourse !== 'all') items = items.filter((n) => String(n.courseId) === String(ui.newsCourse));
  if (ui.newsSource !== 'all') items = items.filter((n) => n.source === ui.newsSource);
  if (ui.newsUnread) items = items.filter(isUnread);
  items.sort((a, b) => (b.pinned - a.pinned) || (b.time - a.time));
  const unread = allNews().filter(isUnread).length;
  const from = S.gmail?.connected ? 'מ־Moodle ומהמייל' : 'מהמרצים ומ־Moodle';
  return `
  ${pageHead('הודעות', unread ? `${unread === 1 ? 'הודעה אחת חדשה' : `${unread} הודעות חדשות`} ${from}` : `הודעות והתראות ${from}`, `<button class="btn" data-action="readAll" ${unread ? '' : 'disabled'}>${IC2.check}הכול נקרא</button>`)}
  <div class="filters">
    <label class="select-wrap"><span class="sr">קורס</span><select data-change="newsCourse" id="newsCourse"><option value="all">כל הקורסים</option>${visibleCourses().map((c) => `<option value="${c.id}" ${String(ui.newsCourse) === String(c.id) ? 'selected' : ''}>${esc(c.fullname)}</option>`).join('')}</select></label>
    <div class="seg" role="group" aria-label="סוג">${[['all', 'הכול'], ['forum', 'הודעות קורס'], ['notification', 'התראות'], ...(S.gmail?.connected ? [['gmail', 'Gmail']] : []), ...(S.user.library?.news?.length ? [['library', 'ספרייה']] : []), ...(S.isOwner ? [['feedback', 'משוב']] : [])].map(([k, l]) => `<button data-action="newsSource" data-k="${k}" class="${ui.newsSource === k ? 'on' : ''}" aria-pressed="${ui.newsSource === k}">${l}</button>`).join('')}</div>
    ${switchInput('data-change="newsUnread" id="newsUnread"', `רק שלא נקראו${unread ? ` (${unread})` : ''}`, ui.newsUnread)}
  </div>
  ${items.length ? `<ul class="fl tile news-list" aria-label="רשימת ההודעות">${items.map((n) => {
    const u = isUnread(n);
    return `<li class="fr news-item${u ? ' unread' : ''}" data-id="${esc(n.id)}" style="${n.courseId ? cstyle(n.courseId) : ''}">
      <button type="button" class="fr-open" data-action="openNewsSheet" data-id="${esc(n.id)}">
        <span class="nl-lead"><span class="nl-ic" aria-hidden="true">${srcIcon(n, n.source === 'notification' ? QA.bell : IC2.forum)}</span>${srcMark(n)}</span>
        <span class="fr-main"><span class="fr-t" dir="auto">${n.pinned ? '<span class="pin">נעוץ · </span>' : ''}${tx(n.subject)}</span>
          ${newsPreview(n) ? `<span class="fr-p" dir="auto">${tx(newsPreview(n))}</span>` : ''}
          <span class="fr-s">${n.courseId ? `<span class="cdot" aria-hidden="true"></span><span dir="auto">${esc(cname(n.courseId))}</span> · ` : ''}${srcWord(n)}${n.author ? ` · <span dir="auto">${esc(n.author)}</span>` : ''}</span></span>
        <time class="nl-time" datetime="${new Date(n.time).toISOString()}" title="${esc(fmtWhen(n.time))}">${rel(n.time)}</time>
        ${u ? '<span class="sr">לא נקראה</span>' : ''}
      </button></li>`;
  }).join('')}</ul>` : `<div class="tile">${emptyState(ui.newsUnread ? 'קראת הכול.' : ui.newsSource === 'feedback' ? 'עוד לא נשלח משוב. חברים שולחים אותו מהעיגול ״משוב״ במסך היום.' : 'אין כאן הודעות.')}</div>`}`;
}

// ===== הגדרות (settings) =====

// University Gmail (lib/gmail.js): connect through Google's own consent page; read-only; mail shows in הודעות.
function gmailSection() {
  const g = S.gmail || {};
  if (g.connected) return `
      <div class="conn-card gloss skin-graphite">
        <div class="k-top"><span class="k-label">${g.error ? '<b class="k-warn">יש בעיה בחיבור</b>' : 'Gmail · מחובר'}</span><span class="k-ic" aria-hidden="true">${MAIL_IC}</span></div>
        <bdi class="cc-site" dir="ltr">${esc(g.email || '')}</bdi>
        <span class="cc-foot">${g.syncedAt ? `עודכן ${rel(g.syncedAt)}` : 'עוד לא עודכן'} · ${(S.mail || []).length} הודעות מ־3 השבועות האחרונים</span>
      </div>
      ${g.error ? `<div class="banner" dir="auto">${esc(g.error)}${/מחדש/.test(g.error) ? ' <a href="/api/gmail/connect">לחיבור מחדש</a>' : ''}</div>` : ''}
      <ul class="group">
        <li class="set-row"><button type="button" class="set-btn" data-action="gmailSync"><span class="set-ic skin-indigo">${SET_IC.sync}</span><span class="set-l"><b>בדיקת דואר עכשיו</b><span>גם כל סנכרון של Moodle בודק את הדואר</span></span></button></li>
        <li class="set-row"><button type="button" class="set-btn danger" data-action="gmailDisconnect"><span class="set-ic skin-ember">${SET_IC.unlink}</span><span class="set-l"><b>ניתוק Gmail</b></span></button></li>
      </ul>
      <p class="group-foot">קריאה בלבד: האפליקציה רואה נושא, שולח ושורת פתיחה של הודעות בתיבת הדואר הנכנס, ולא משנה ולא שולחת דבר.</p>`;
  return `
      <div class="tile connect">
        <p class="gm-intro">${MAIL_IC}<span>מחברים את ה־Gmail של האוניברסיטה (<bdi dir="ltr">@mail.tau.ac.il</bdi>), והמיילים שמגיעים יופיעו בהודעות, עם סימן קטן שמראה אם זה מ־Moodle או מהמייל.</span></p>
        ${g.configured
    ? '<div class="row"><a class="btn primary" href="/api/gmail/connect?hint=%40mail.tau.ac.il">חיבור Gmail</a></div><p class="hint">נפתח דף ההתחברות של Google. מאשרים ״צפייה בהודעות האימייל״ וחוזרים לכאן. אם Google מזהיר שהאפליקציה לא אומתה: ״מתקדם״ ← ״מעבר אל <bdi>Moodle+</bdi>״ (זו האפליקציה שלך).</p>'
    : '<p class="hint">עוד לא הוגדרו פרטי ההתחברות של Google בשרת (<bdi dir="ltr">GOOGLE_CLIENT_ID</bdi>, <bdi dir="ltr">GOOGLE_CLIENT_SECRET</bdi>). ההוראות ב־<bdi dir="ltr">docs/gmail.md</bdi>.</p>'}
      </div>`;
}
const GMAIL_BACK = {
  ok: ['ה־Gmail חובר. המיילים מופיעים בהודעות.', false],
  denied: ['החיבור בוטל ב־Google.', true],
  state: ['פג תוקף החיבור. אפשר ללחוץ שוב על ״חיבור Gmail״.', true],
  notconfigured: ['פרטי ההתחברות של Google עוד לא הוגדרו בשרת.', true],
  scope: ['לא אושרה קריאה של הדואר. צריך לסמן את ההרשאה ב־Google ולחבר שוב.', true],
  norefresh: ['Google לא החזיר הרשאה קבועה. אפשר לנסות שוב.', true],
  google: ['Google החזיר שגיאה. אפשר לנסות שוב.', true],
};
/** Back from Google: #/settings?gmail=<result> → a message, and a clean address. */
function gmailReturn() {
  const m = /[?&]gmail=([\w-]+)/.exec(location.hash);
  if (!m) return;
  history.replaceState(null, '', document.documentElement.classList.contains('v2') ? '#/settings?p=gmail' : '#/settings');
  const [msg, err] = GMAIL_BACK[m[1]] || ['החיבור ל־Gmail נכשל. אפשר לנסות שוב.', true];
  setTimeout(() => toast(msg, err), 300);
}

// Claude connector (docs/claude-connector.md): the person's own link, added in Claude as a custom connector. The link
// itself is fetched only when they ask to copy it; the state just says whether one exists.
const CLAUDE_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.75v4.5M12 15.75v4.5M3.75 12h4.5M15.75 12h4.5M6.2 6.2l3.1 3.1M14.7 14.7l3.1 3.1M17.8 6.2l-3.1 3.1M9.3 14.7l-3.1 3.1"/></svg>';
function claudeSection() {
  const c = S.claude || {};
  const local = !S.hosted?.cloud ? '<p class="group-foot">הקישור עובד רק בגרסה המקוונת: Claude לא יכול להגיע למחשב הזה.</p>' : '';
  if (!c.on) return `
        <ul class="group"><li class="set-row"><button type="button" class="set-btn" data-action="claudeMake"><span class="set-ic skin-indigo">${CLAUDE_IC}</span><span class="set-l"><b>יצירת קישור ל־Claude</b><span>ואז אפשר לשאול את Claude על המטלות, המבחנים והמערכת שלך</span></span></button></li></ul>
        <p class="group-foot">הקישור אישי: מי שיש לו אותו יכול לקרוא את הנתונים שלך כאן (לא את הסיסמאות). אפשר לבטל אותו בכל רגע.</p>${local}`;
  return `
        <ul class="group">
          <li class="set-row"><button type="button" class="set-btn" data-action="claudeCopy"><span class="set-ic skin-indigo">${CLAUDE_IC}</span><span class="set-l"><b>העתקת הקישור ל־Claude</b><span>${c.lastUsedAt ? `Claude השתמש בו ${rel(c.lastUsedAt)}` : `נוצר ${rel(c.createdAt)} · עוד לא בשימוש`}</span></span></button></li>
          <li class="set-row"><button type="button" class="set-btn" data-action="claudeMake" data-again="1"><span class="set-ic skin-lagoon">${SET_IC.sync}</span><span class="set-l"><b>קישור חדש</b><span>הקישור הקודם יפסיק לעבוד</span></span></button></li>
          <li class="set-row"><button type="button" class="set-btn danger" data-action="claudeOff"><span class="set-ic skin-ember">${SET_IC.unlink}</span><span class="set-l"><b>ביטול הקישור</b></span></button></li>
        </ul>
        <p class="group-foot">Claude קורא בלבד: מערכת, מטלות, מבחנים, תכנית לימוד, הודעות וחומרי לימוד. הוא לא רואה את הסיסמאות ולא משנה כלום, חוץ מסנכרון עם Moodle.</p>${local}`;
}
function claudeLinkModal(link) {
  openModal({
    title: 'חיבור ל־Claude', skin: 'indigo',
    body: `<label class="field">הקישור האישי שלך<input id="claudeLink" type="text" dir="ltr" readonly autocomplete="off" spellcheck="false" value="${esc(link)}"></label>
      <div class="row"><button type="button" class="btn primary" data-action="claudeCopyNow">העתקה</button></div>
      <ol class="small claude-steps">
        <li>ב־Claude (באתר או באפליקציה למחשב): <b><bdi dir="ltr">Settings → Connectors → Add custom connector</bdi></b></li>
        <li>שם: <bdi dir="ltr">Moodle+</bdi>. בשדה הכתובת מדביקים את הקישור, ושומרים.</li>
        <li>בשיחה חדשה שואלים, למשל: ״מה יש לי להגיש השבוע?״</li>
      </ol>
      <p class="hint">לא לשתף את הקישור: הוא כמו סיסמה לנתונים שלך כאן.</p>`,
  });
}

// "שעון ישראל" instead of "Asia/Jerusalem" (the IANA id stays visible, small).
function tzName(tz) {
  if (!tz) return 'לא הוגדר';
  try { return new Intl.DateTimeFormat('he', { timeZone: tz, timeZoneName: 'longGeneric' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value || tz; } catch { return tz; }
}

const switchOnly = (attrs, label, checked) => `<label class="switch"><input type="checkbox"${swAttr()} ${attrs} ${checked ? 'checked' : ''}><span class="knob" aria-hidden="true"></span><span class="sr">${label}</span></label>`;
const SET_IC = {
  sync: IC.sync.replace('ic ic-sm', 'ic'),
  auto: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.25"/><path d="M12 7.5V12l3 2"/></svg>',
  unlink: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10 14a3.5 3.5 0 0 0 5 0l3-3a3.54 3.54 0 0 0-5-5l-1 1"/><path d="M14 10a3.5 3.5 0 0 0-5 0l-3 3a3.54 3.54 0 0 0 5 5l1-1"/><path d="M4 4l16 16"/></svg>',
  out: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4.75H6.5A1.5 1.5 0 0 0 5 6.25v11.5a1.5 1.5 0 0 0 1.5 1.5H14M10 12h10M16.5 8.5L20 12l-3.5 3.5"/></svg>',
};
// iOS Settings-style grouped rows: label on the leading side, the control on the trailing side, one line each.
// The automatic planner's switch (owner, 2026-12-02: off unless the person turns it on). Its own settings show only while on.
const autoPlanRow = () => `<li class="set-row"><label class="set-l" for="autoPlan"><b>תכנון לימוד אוטומטי</b><span>${S.user.settings.autoPlan ? 'מפגשי לימוד נקבעים לבד בזמנים הפנויים.' : 'כבוי: לא נקבעים מפגשי לימוד לבד. מוסיפים מפגשים בלחיצה על זמן פנוי.'}</span></label><span class="set-v">${switchOnly('data-change="autoPlan" id="autoPlan"', 'תכנון לימוד אוטומטי', !!S.user.settings.autoPlan)}</span></li>`;
const setRow = (id, label, control, sub = '') => `<li class="set-row"><label class="set-l" for="${id}"><b>${label}</b>${sub ? `<span>${sub}</span>` : ''}</label><span class="set-v">${control}</span></li>`;
const numIn = (id, val, attrs, unit = '') => `<input id="${id}" class="num" type="number" value="${esc(val)}" ${attrs}>${unit ? `<span class="unit">${unit}</span>` : ''}`;
// ---------- profile: who is signed in (docs/ui.md "Profile control") ----------
// Every person has their own data on the server; this is where they see whose account this device is in, and sign out.
// The avatar is the Moodle photo (served by /api/me/photo) over the initials, so a missing photo just shows the initials.
const initials = (name) => { const w = String(name || '').trim().split(/\s+/).filter(Boolean); return ((w[0]?.[0] || '') + (w.length > 1 ? w.at(-1)[0] : '')) || '·'; };
// /api/avatar/<uid> is the photo the person uploaded, else their cartoon (lib/avatar.js); `v` changes with each upload,
// so the browser's long cache never shows an old one. avV: others' versions, from the chat answers ({ uid: v }).
let avV = {};
const avSrc = (uid) => `/api/avatar/${encodeURIComponent(uid)}?v=${encodeURIComponent((uid === S?.profile?.uid ? S?.user?.avatarV : avV[uid]) || 0)}`;
function avatar(cls = '') {
  const p = S?.profile;
  // The cartoon (everyone since 2026-11-26) or the person's own uploaded photo, instead of the Moodle photo.
  const toon = !!p?.uid && (S?.lab || !!S?.user?.avatarV);
  const src = toon ? avSrc(p.uid) : p?.photoUrl;
  return `<span class="me-av ${cls}${toon ? ' toon' : ''}" aria-hidden="true"><span class="me-in">${esc(initials(p?.name))}</span>${src ? `<img src="${esc(src)}" alt="" decoding="async">` : ''}</span>`;
}
// Own avatar (2026-12-03): a picture from the phone or Mac, cropped to the middle square and shrunk to 320px here, so
// what is sent is a small JPEG. "חזרה לדמות" deletes it and the cartoon comes back.
const AV_PX = 320;
async function avatarBlob(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => { throw new Error('לא הצלחנו לפתוח את התמונה. אפשר לנסות תמונה אחרת (JPEG או PNG).'); });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    if (!side) throw new Error('התמונה ריקה.');
    const c = document.createElement('canvas');
    c.width = c.height = Math.min(AV_PX, side);
    c.getContext('2d').drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.86));
    if (!blob) throw new Error('לא הצלחנו להכין את התמונה.');
    return blob;
  } finally { URL.revokeObjectURL(url); }
}
async function avatarUpload(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.type && !file.type.startsWith('image/')) return toast('צריך לבחור תמונה.', true);
  const btn = input.parentElement?.querySelector('.av-pick');
  btn?.classList.add('busy');
  try {
    S = await api('POST', '/api/me/avatar', await avatarBlob(file), { 'content-type': 'application/octet-stream' });
    render(); openProfile(); toast('התמונה עודכנה');
  } catch (e) { btn?.classList.remove('busy'); toast(e.message, true); }
}
document.addEventListener('error', (e) => {
  if (!(e.target instanceof HTMLImageElement) || !e.target.closest('.me-av')) return;
  if (e.target.dataset.uid) chat.noPhoto.add(e.target.dataset.uid); // a chat member without a photo: not asked again
  e.target.remove();
}, true);
function openProfile() {
  const p = S?.profile;
  if (!p) return;
  const demo = !!S.connection?.demo;
  openModal({
    title: 'הפרופיל שלי', skin: 'indigo',
    body: `<div class="me-card">${avatar('lg')}<b class="me-name" dir="auto">${esc(p.name || '')}</b><span class="me-sub">${demo ? 'נתוני הדגמה' : 'חשבון TAU Moodle'}</span>
      ${demo ? '' : `<span class="av-acts"><button type="button" class="btn ghost av-pick" data-action="avatarPick">${S.user.avatarV ? 'החלפת תמונה' : 'העלאת תמונה משלי'}</button><input type="file" accept="image/*" data-change="avatarFile" hidden>${S.user.avatarV ? '<button type="button" class="btn ghost" data-action="avatarReset">חזרה לדמות</button>' : ''}</span>
      <span class="me-sub av-note">התמונה מוצגת גם לאחרים בצ׳אט, ליד ההודעות שלך.</span>`}</div>
      ${demo ? '' : `<ul class="group"><li class="set-row"><span class="set-l"><b>מזהה החשבון</b><span><code class="k" dir="ltr" style="user-select: all; -webkit-user-select: all">${esc(p.uid)}</code></span></span></li></ul>`}
      <p class="group-foot">הנתונים שלך נשמרים בנפרד משל כל אחד אחר. התנתקות לא מוחקת אותם: בכניסה הבאה עם אותו חשבון הכול חוזר.</p>`,
    danger: { label: 'התנתקות מהאפליקציה', onClick: () => actions.logout() },
  });
}

// ---------- Settings like the iPhone's (preview, docs/app-polish.md) ----------
// One short list of rows with coloured icons; each opens its own page (#/settings?p=<page>) with a back link and an
// icon header. No paragraphs under the groups: a small (i) by a heading opens its explanation in place.
// Themes (owner only for now: S.lab, 2026-11-26). Saved on the account (settings.palette) and on the device (mo-palette,
// read by index.html before the first paint). The swatch is the theme's deep card colour.
const GLASS_SW = (a, b) => `linear-gradient(135deg, ${a}, ${b}); box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .55)`;
const PALETTES = [['purple', 'סגול', '#6053B9'],
  // owner 2026-12-06: the purple theme with "heavy semi transparent background blurring liquid glass design… like Apple",
  // flat, the purple-blue in the cards (themes.css, part B; docs/themes/glass.md). Limited-time at first; owner 2026-12-09:
  // "make the glass a permanent theme, call it סגול זכוכית and put it under סגול".
  ['glass', 'סגול זכוכית', 'linear-gradient(135deg, #7C64EE, #5684F6); box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / .55)'],
  // owner 2026-12-10: "add another theme for each color - like the new purple glass theme… exactly the same as the purple
  // glass in varying color themes": each colour is followed by its glass version, '<colour>-glass' (applyPalette sets
  // data-palette="<colour>" plus data-glass; themes.css part D; docs/themes/glass.md).
  ['orange', 'כתום Moodle', '#F07710'], ['orange-glass', 'כתום זכוכית', GLASS_SW('#F0781E', '#DC5028')],
  ['sea', 'כחול ים', '#19759D'], ['sea-glass', 'כחול ים זכוכית', GLASS_SW('#1E8CC0', '#1AA0A8')],
  ['forest', 'ירוק יער', '#32724B'], ['forest-glass', 'ירוק יער זכוכית', GLASS_SW('#348A58', '#1E8C80')],
  ['peach', 'אפרסק', '#B05A4A'], ['peach-glass', 'אפרסק זכוכית', GLASS_SW('#DC7864', '#CC5A84')],
  // כתום Moodle בהיר ('outline', 2026-12-02) removed by the owner 2026-12-09; whoever had it is back on סגול (applyPalette).
  // The limited-time themes נתונים ('data') and פרדס ('grove') were removed by the owner 2026-12-10; same fallback.
  // A row may still carry an owner-only flag and an end date: [key, name, swatch, ownerOnly, 'YYYY-MM-DD'].
];
// A limited-time theme lasts through its last day in Israel (UTC+2 in December: that day 22:00 UTC).
const paletteEnds = (until) => Date.parse(`${until}T22:00:00Z`);
const paletteLive = ([, , , ownerOnly, until]) => (!ownerOnly || S?.isOwner) && (!until || Date.now() < paletteEnds(until));
const palettes = () => PALETTES.filter(paletteLive);
const paletteTag = (until) => (until ? `<span class="pal-tag">לזמן מוגבל · עד ${Number(until.slice(8))}.${Number(until.slice(5, 7))}</span>` : '');
function applyPalette() {
  const k = S?.lab ? (palettes().some(([x]) => x === S.user.settings.palette) ? S.user.settings.palette : 'purple') : null;
  const root = document.documentElement, [base, glass] = (k || '').split('-'); // 'sea-glass' → sea under glass (themes.css part D)
  if (k && k !== 'purple') root.dataset.palette = base; else delete root.dataset.palette;
  if (glass === 'glass') root.dataset.glass = ''; else delete root.dataset.glass;
  try { if (k && k !== 'purple') localStorage.setItem('mo-palette', k); else localStorage.removeItem('mo-palette'); } catch { /* private mode */ }
  applyTheme(themePref()); // a palette may fix light or dark (PALETTE_SCHEME)
}
const AI = { blue: '#0A84FF', green: '#30C759', orange: '#FF9500', red: '#FF3B30', purple: '#AF52DE', indigo: '#5E5CE6', gray: '#8E8E93', teal: '#30B0C7', pink: '#FF2D55', brown: '#A2845E' };
const SIC = {
  look: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.25"/><path d="M12 3.75a8.25 8.25 0 0 1 0 16.5z" style="fill:#fff"/></svg>',
  plan: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.5 7h9M10.5 12h9M10.5 17h9"/><path d="M4.5 7l1.25 1.25L8 6M4.5 12l1.25 1.25L8 11M4.5 17l1.25 1.25L8 16"/></svg>',
  cal: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.25" rx="2.75"/><path d="M4 10.25h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  info: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.75"/><path d="M12 11v5.5"/><circle cx="12" cy="7.75" r=".4"/></svg>',
  back: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 5.5l6.5 6.5-6.5 6.5"/></svg>',
  check: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.25 4.25L18.5 7.5"/></svg>',
};
const sIc = (svg, c, cls = '') => `<span class="set-ic ai${cls}" style="--ai: ${AI[c]}">${svg}</span>`;
const CHEV = `<span class="set-chev">${IC3.chevL}</span>`;
function navRow({ href, action, ic, c, label, value = '' }) {
  const inner = `${sIc(ic, c)}<span class="set-l"><b>${label}</b></span>${value ? `<span class="set-val">${value}</span>` : ''}${CHEV}`;
  return `<li class="set-row">${href ? `<a class="set-btn" href="${href}">${inner}</a>` : `<button type="button" class="set-btn" data-action="${action}">${inner}</button>`}</li>`;
}
const valRow = (label, value) => `<li class="set-row"><span class="set-l"><b>${label}</b></span><span class="set-val sel">${value}</span></li>`;
// An action row: accent text (red when it removes something), centred when it stands alone at the end of a page.
const actRow = (label, attrs, { danger = false, center = false, value = '' } = {}) =>
  `<li class="set-row"><button type="button" class="set-btn set-act${danger ? ' danger' : ''}${center ? ' center' : ''}" ${attrs}><span class="set-l"><b>${label}</b></span>${value ? `<span class="set-val">${value}</span>` : ''}</button></li>`;
let infoSeq = 0;
function secH(title, info = '') {
  if (!info) return title ? `<h2 class="group-h">${title}</h2>` : '';
  const id = `inf-${++infoSeq}`;
  return `<h2 class="group-h">${title}<button type="button" class="info-b" data-action="setInfo" aria-controls="${id}" aria-expanded="false" aria-label="הסבר${title ? `: ${title}` : ''}">${SIC.info}</button></h2><p class="info-t" id="${id}" hidden>${info}</p>`;
}
const subHead = (ic, c, title, sub = '') => `<nav class="set-back"><a href="#/settings">${SIC.back}הגדרות</a></nav>
  <header class="set-hero">${sIc(ic, c, ' xl')}<h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</header>`;
const setPageOf = () => /[?&]p=(\w+)/.exec(location.hash)?.[1] || '';

function settingsRoot() {
  const st = S.user.settings, conn = S.connection, g = S.gmail || {};
  const name = S.profile?.name || S.moodle.user?.fullname || 'החשבון שלי';
  const mSub = !conn ? 'Moodle לא מחובר' : conn.error ? '<span class="bad-t">יש בעיה בחיבור ל־Moodle</span>'
    : S.syncing ? 'מסנכרן…' : `Moodle · ${S.moodle.syncedAt ? `סונכרן ${rel(S.moodle.syncedAt)}` : 'עוד לא סונכרן'}${conn.demo ? ' · הדגמה' : ''}`;
  const days = Object.values(st.availability || {}).filter(Boolean).length;
  const libOn = S.library?.configured && libData().rules.some((r) => r.active);
  const gmail = g.configured || g.connected ? navRow({ href: '#/settings?p=gmail', ic: MAIL_IC, c: 'blue', label: 'Gmail', value: g.connected ? (g.error ? 'בעיה' : 'מחובר') : 'לא מחובר' }) : '';
  const claude = conn && !conn.demo ? navRow({ href: '#/settings?p=claude', ic: CLAUDE_IC, c: 'orange', label: 'Claude', value: S.claude?.on ? 'מחובר' : 'כבוי' }) : '';
  return `
  ${pageHead('הגדרות', '')}
  <div class="set2">
    <ul class="group set-me"><li class="set-row"><a class="set-btn" href="#/settings?p=moodle">${avatar('av56')}<span class="set-l"><b dir="auto">${esc(name)}</b><span>${mSub}</span></span>${CHEV}</a></li></ul>
    <ul class="group">${gmail}${navRow({ href: '#/library', ic: LIB_IC, c: 'brown', label: 'חדרי לימוד בספרייה', value: S.library?.configured ? (libOn ? 'פעילה' : 'כבויה') : '' })}${claude}</ul>
    <ul class="group">
      ${S.push ? navRow({ href: '#/settings?p=push', ic: BELL_IC, c: 'red', label: 'התראות', value: pushHere ? 'פעילות' : 'כבויות' }) : ''}
      ${navRow({ href: '#/settings?p=look', ic: SIC.look, c: 'indigo', label: 'מראה', value: THEME_LABEL[themePref()] })}
      ${navRow({ href: '#/settings?p=circles', ic: QA_DOTS, c: 'blue', label: 'עיגולים במסך היום', value: `${qaShown().length}/${qaAll().length}` })}
      ${navRow({ href: '#/settings?p=courses', ic: IC3.book, c: 'purple', label: 'קורסים', value: courses().length ? String(courses().filter((c) => !c.hidden).length) : '' })}
    </ul>
    <ul class="group">
      ${navRow({ href: '#/settings?p=plan', ic: SIC.plan, c: 'teal', label: 'תכנון לימוד', value: st.autoPlan ? 'אוטומטי' : 'ידני' })}
      ${st.autoPlan ? navRow({ href: '#/settings?p=avail', ic: IC3.clock, c: 'green', label: 'זמני לימוד', value: days ? `${days} ימים` : 'אין' }) : ''}
      ${navRow({ href: '#/settings?p=calendar', ic: SIC.cal, c: 'gray', label: 'יומן ואזור זמן' })}
    </ul>
    ${macRow()}
    ${S.isOwner ? `<ul class="group">${navRow({ href: '#/admin', ic: ADM_IC, c: 'gray', label: 'אדמין', value: admUi.data ? `${admNum(admUi.data.users.length)} משתמשים` : '' })}</ul>` : ''}
    <ul class="group">${whatsNewOn() ? navRow({ href: '#/settings?p=new', ic: SPARK_IC, c: 'purple', label: 'מה חדש', value: wnUnseen() ? '<span class="whn-dot" aria-label="חדש"></span>' : '' }) : ''}${isMac() ? navRow({ action: 'introShow', ic: SPARK_IC, c: 'indigo', label: 'סיור באפליקציה' }) : ''}${navRow({ action: 'feedback', ic: FB_IC, c: 'pink', label: S.isOwner ? 'משוב מחברים' : 'משוב ורעיונות' })}</ul>
    ${S.hosted?.auth ? `<ul class="group">${actRow('התנתקות', 'data-action="logout"', { danger: true, center: true })}</ul>` : ''}
  </div>`;
}

// ---------- Moodle+ for Mac in Settings (owner 2026-12-02: "a download link … so my friends have the app like mine; make
// sure it updates as I update the app"). In a Mac browser: the download and the first-open steps, drawn as the macOS
// windows they will meet. In the app (its user agent says MaagalMac/<version> MaagalBuild/<n>): its version and update
// state; the app updates itself from /download/mac.json (mac/App.swift, docs/mac-app.md). ----------
const MAC_APP_V = /MaagalMac\/([\d.]+)/.exec(navigator.userAgent)?.[1] || null;
const MAC_APP_BUILD = MAC_APP_V ? Number(/MaagalBuild\/(\d+)/.exec(navigator.userAgent)?.[1] || 1) : 0; // 1.0 had no build
const MAC_BROWSER = !MAC_APP_V && /Macintosh/.test(navigator.userAgent) && !(navigator.maxTouchPoints > 1); // not an iPad
const MAC_ZIP = '/download/Moodle-plus-mac.zip';
let macMan = null;
let macManP = null;
function macManifest() {
  if (!macManP) {
    macManP = fetch('/download/mac.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((m) => { macMan = m || { failed: true }; if (currentRoute() === 'settings' && setPageOf() === 'mac') render(); return macMan; });
  }
  return macMan;
}
window.addEventListener('mo-mac-update', () => {
  toast(`גרסה ${window.MO_MAC_READY} של האפליקציה מוכנה · תיפתח בפעם הבאה`);
  if (currentRoute() === 'settings') render();
});
const MAC_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4.75" y="5" width="14.5" height="10" rx="1.75"/><path d="M2.75 18.25h18.5"/></svg>';
function macRow() {
  if (!MAC_APP_V && !MAC_BROWSER) return '';
  const value = MAC_APP_V ? macLtr(`גרסה ${esc(MAC_APP_V)}${window.MO_MAC_READY ? ' · עדכון מוכן' : ''}`) : 'הורדה';
  return `<ul class="group">${navRow({ href: '#/settings?p=mac', ic: MAC_IC, c: 'indigo', label: macLtr('Moodle+ ל־Mac'), value })}</ul>`;
}
// English names inside the Hebrew text (Moodle+, Open Anyway, macOS 14, 0.7 MB) read left to right, between tags only.
const macLtr = (html) => html.split(/(<[^>]+>)/).map((p) => (p.startsWith('<') ? p : p.replace(/[A-Za-z0-9][A-Za-z0-9+&;.’“” -]*[A-Za-z0-9+]|[A-Za-z]/g, (m) => `<bdi dir="ltr">${m}</bdi>`))).join('');
const macIcon = (cls = 'mi-ic') => `<img class="${cls}" src="/icon-192.png" alt="" draggable="false">`;
const macBar = (title = '') => `<div class="mw-bar"><i></i><i></i><i></i>${title ? `<span class="mw-title">${title}</span>` : ''}</div>`;
// The pictures copy macOS 15/26 in English (most Macs here run it in English); the button to press glows.
const MAC_STEPS = [
  ['מורידים', 'הכפתור למעלה מוריד קובץ zip קטן. Safari פותח אותו לבד; ב־Chrome לוחצים עליו פעמיים בתיקיית ההורדות, ומופיעה האפליקציה Moodle+.',
    `<div class="mw mw-dl">${macBar()}<div class="mw-url">moodle-organizer.vercel.app<span class="mw-dli">↓</span></div>
      <div class="mw-pop"><span class="mw-zip">ZIP</span><span class="mw-pt"><b>Moodle-plus-mac.zip</b><small>Done</small></span><span class="mw-arr">→</span>${macIcon('mi-ic sm')}<b class="mw-name">Moodle+</b></div></div>`],
  ['גוררים ל־Applications', 'פותחים את תיקיית ההורדות ב־Finder וגוררים את Moodle+ אל Applications בצד. <b>לפני הפתיחה הראשונה</b>: אפליקציה שנפתחת מתוך ההורדות לא יכולה לעדכן את עצמה.',
    `<div class="mw mw-finder">${macBar('Downloads')}<div class="mw-body"><ul class="mw-side"><li class="h">Favorites</li><li>AirDrop</li><li>Recents</li><li class="target">Applications</li><li>Desktop</li><li class="on">Downloads</li></ul>
      <div class="mw-main"><figure class="mw-file drag">${macIcon()}<figcaption>Moodle+</figcaption></figure><figure class="mw-file dim"><span class="mw-zip">ZIP</span><figcaption>Moodle-plus-mac.zip</figcaption></figure></div></div>
      <svg class="mw-path" viewBox="0 0 440 230" aria-hidden="true"><path d="M178 112 C 150 70, 130 78, 112 92"/><path class="hd" d="M120 84 L 110 93 L 123 97"/></svg></div>`],
  ['פותחים, ו־macOS עוצר', 'לוחצים פעמיים על Moodle+ ב־Applications. macOS אומר שהוא לא יכול לבדוק אותה, כי היא לא רשומה ב־Apple. לוחצים <b>Done</b>, לא Move to Trash. זה קורה רק בפעם הראשונה.',
    `<div class="md">${macIcon('md-ic')}<b>“Moodle+” Not Opened</b><p>Apple could not verify “Moodle+” is free of malware that may harm your Mac or compromise your privacy.</p><div class="md-btns"><span class="mb">Move to Trash</span><span class="mb hi">Done</span></div></div>`],
  ['מאשרים בהגדרות', 'תפריט Apple  ← System Settings ← <b>Privacy &amp; Security</b> (פרטיות ואבטחה). גוללים למטה עד Security, ולוחצים <b>Open Anyway</b> ליד השורה של Moodle+.',
    `<div class="mw mw-set">${macBar()}<div class="mw-body"><ul class="mw-side"><li class="srch">Search</li><li><s style="--c:#0A84FF"></s>Wi‑Fi</li><li><s style="--c:#0A84FF"></s>Bluetooth</li><li><s style="--c:#0A84FF"></s>Network</li><li><s style="--c:#8E8E93"></s>General</li><li><s style="--c:#1C1C1E"></s>Appearance</li><li class="on"><s style="--c:#3478F6"></s>Privacy &amp; Security</li><li><s style="--c:#1C1C1E"></s>Desktop &amp; Dock</li></ul>
      <div class="mw-main"><b class="mw-h">Privacy &amp; Security</b><span class="mw-skip"></span><span class="mw-skip short"></span><b class="mw-h2">Security</b>
        <div class="mw-card"><span>“Moodle+” was blocked to protect your Mac.</span><span class="mb hi">Open Anyway</span></div></div></div></div>`],
  ['עוד אישור אחד', 'macOS שואל שוב: לוחצים <b>Open Anyway</b> ומאשרים עם Touch ID או סיסמת המחשב. מעכשיו Moodle+ נפתחת כמו כל אפליקציה, מ־Launchpad, מ־Spotlight או מה־Dock.',
    `<div class="md">${macIcon('md-ic')}<b>Open “Moodle+”?</b><p>Apple is not able to verify that “Moodle+” is free from malware. Open it only if you trust where it came from.</p><div class="md-btns"><span class="mb hi">Open Anyway</span><span class="mb">Move to Trash</span></div><span class="md-tid"><i></i>Touch ID or password</span></div>`],
  ['מתחברים, וזהו', 'בפתיחה הראשונה מתחברים שוב, כי האפליקציה לא משתפת את ההתחברות עם הדפדפן. מכאן היא מתעדכנת לבד: כל שינוי באתר מופיע בה מיד, וגרסה חדשה של האפליקציה עצמה מותקנת ברקע.',
    `<div class="mw-dock">${['#FF9F0A', '#30C759', '#0A84FF', '#FF375F'].map((c) => `<span class="dk" style="--c:${c}"></span>`).join('')}<span class="dk me">${macIcon('mi-ic dk-ic')}<i></i></span><span class="dk" style="--c:#8E8E93"></span></div>`],
];
function macSetPage() {
  const m = macManifest();
  const meta = m && !m.failed ? macLtr(`גרסה ${esc(m.version)} · ${(m.size / 1e6).toFixed(1)} MB · macOS ${esc(String(m.minOS).replace(/\.0$/, ''))} ומעלה`) : '';
  const dlBtn = (label) => `<div class="mac-dlrow"><a class="btn primary mac-dl" href="${MAC_ZIP}" download>${IC2.download || ''}${label}</a>${meta ? `<span class="muted small">${meta}</span>` : ''}</div>`;
  if (MAC_APP_V) {
    const ready = window.MO_MAC_READY;
    const old = MAC_APP_BUILD < 2;
    const newer = m && !m.failed && m.build > MAC_APP_BUILD;
    const [title, sub] = ready ? ['עדכון מוכן', `גרסה ${esc(ready)} הותקנה ותיפתח בפעם הבאה שהאפליקציה נפתחת.`]
      : old ? ['צריך להוריד פעם אחת', 'הגרסה הזו עוד לא יודעת לעדכן את עצמה. מורידים את החדשה פעם אחת, גוררים ל־Applications ומחליפים, ומשם היא מתעדכנת לבד.']
      : !m ? ['בודק עדכונים…', '']
      : newer ? ['מתעדכנת', `גרסה ${esc(m.version)} יורדת ברקע ותיפתח בפעם הבאה.`]
      : ['מעודכנת', 'כל שינוי באתר מופיע כאן מיד. האפליקציה עצמה בודקת אם יש גרסה חדשה בכל פתיחה ופעם ביום, ומתקינה אותה לבד.'];
    return `${subHead(MAC_IC, 'indigo', macLtr('Moodle+ ל־Mac'), macLtr(`גרסה ${esc(MAC_APP_V)}`))}
      <ul class="group"><li class="set-row"><span class="set-l"><b>${title}</b>${sub ? `<span>${macLtr(sub)}</span>` : ''}</span></li>
        ${ready ? actRow('הפעלה מחדש עכשיו', 'data-action="macRelaunch"') : ''}</ul>
      ${old ? dlBtn('הורדת הגרסה החדשה') : ''}`;
  }
  return `${subHead(MAC_IC, 'indigo', macLtr('Moodle+ ל־Mac'), macLtr('אותו חשבון ואותם נתונים, בחלון משלה: ב־Dock, עם קיצורי מקלדת, ומתעדכנת לבד.'))}
    ${dlBtn('הורדה ל־Mac')}
    <section class="mac-steps">${secH('התקנה בפעם הראשונה')}
      <ol>${MAC_STEPS.map(([t, body, ill], i) => `<li class="mac-step"><span class="mac-n" aria-hidden="true">${i + 1}</span><div class="mac-t"><h3>${macLtr(t)}</h3><p>${macLtr(body)}</p></div><figure class="mac-ill" dir="ltr" aria-hidden="true">${ill}</figure></li>`).join('')}</ol>
      <p class="mac-old muted">${macLtr('ב־macOS 14 ומטה אין צורך בהגדרות: קליק ימני על Moodle+ ב־Applications ← Open ← Open.')}</p>
    </section>`;
}

const SET_PAGES = {
  mac: () => macSetPage(),
  new: () => (whatsNewOn() ? wnPage() : ''),
  moodle() {
    const conn = S.connection, st = S.user.settings;
    if (!conn) return `${subHead(SET_IC.sync, 'blue', 'Moodle', 'לא מחובר')}
      <ul class="group">${actRow('התחברות עם TAU', 'data-action="goSignin"')}${S.hosted?.cloud ? '' : actRow('עיון בנתוני הדגמה', 'data-action="demo"')}</ul>`;
    const auto = Number(st.autoSyncHours);
    return `${subHead(SET_IC.sync, 'blue', 'Moodle', `<span dir="auto">${esc(S.moodle.user?.sitename || 'Moodle')}</span>${conn.demo ? ' · נתוני הדגמה' : ''}`)}
      ${conn.error ? `<div class="banner" dir="auto">${esc(conn.error)}</div>` : ''}
      ${S.moodle.warnings?.length ? `<section>${secH(`${S.moodle.warnings.length === 1 ? 'חלק אחד' : `${S.moodle.warnings.length} חלקים`} של Moodle לא נקראו`, 'בדרך כלל האוניברסיטה כיבתה את האפשרות הזו לאפליקציות. כל השאר עובד.')}
        <ul class="group">${S.moodle.warnings.map((w) => `<li class="set-row"><span class="set-l"><span dir="auto">${tx(w)}</span></span></li>`).join('')}</ul></section>` : ''}
      <section>${secH('סנכרון', `${auto ? `סנכרון אוטומטי כל ${auto === 1 ? 'שעה' : `${auto} שעות`} כשהאפליקציה פתוחה; 0 מכבה אותו.` : 'הסנכרון האוטומטי כבוי; מספר שעות מדליק אותו.'}${S.hosted?.cloud ? ' בנוסף: סנכרון בכל פתיחה אם הנתונים ישנים, ופעם ביום ברקע.' : ''}`)}
        <ul class="group">
          ${actRow(S.syncing ? 'מסנכרן…' : 'סנכרון עכשיו', 'data-action="sync"', { value: S.moodle.syncedAt ? rel(S.moodle.syncedAt) : '' })}
          ${setRow('autoSync', 'סנכרון אוטומטי', numIn('autoSync', st.autoSyncHours, 'min="0" max="48" data-change="setting" data-key="autoSyncHours"', 'שעות'))}
        </ul></section>
      <section>${secH('חשבון', 'הנתונים שלך נשמרים בנפרד משל כל אחד אחר. התנתקות לא מוחקת אותם: בכניסה הבאה הכול חוזר.')}
        <ul class="group">
          ${S.moodle.user ? valRow('שם', `<span dir="auto">${esc(S.moodle.user.fullname)}</span>`) : ''}
          ${valRow('אתר', `<bdi dir="ltr">${esc(String(conn.baseUrl || '').replace(/^https?:\/\//, ''))}</bdi>`)}
          ${S.profile?.uid && !conn.demo ? valRow('מזהה', `<code class="k" dir="ltr" style="user-select: all; -webkit-user-select: all">${esc(S.profile.uid)}</code>`) : ''}
        </ul></section>
      <ul class="group">${actRow('ניתוק מ־Moodle', 'data-action="disconnect"', { danger: true, center: true })}</ul>`;
  },
  gmail() {
    const g = S.gmail || {};
    if (!g.connected) return `${subHead(MAIL_IC, 'blue', 'Gmail', 'המייל של האוניברסיטה, בתוך ההודעות')}
      <section>${g.configured
      ? `${secH('חיבור', 'נפתח דף ההתחברות של Google. מאשרים ״צפייה בהודעות האימייל״ וחוזרים לכאן. אם Google מזהיר שהאפליקציה לא אומתה: ״מתקדם״ ← ״מעבר אל <bdi>Moodle+</bdi>״ (זו האפליקציה שלך).')}
        <ul class="group"><li class="set-row"><a class="set-btn set-act" href="/api/gmail/connect?hint=%40mail.tau.ac.il"><span class="set-l"><b>חיבור <bdi dir="ltr">@mail.tau.ac.il</bdi></b></span></a></li></ul>`
      : `${secH('חיבור', 'חסרים בשרת <bdi dir="ltr">GOOGLE_CLIENT_ID</bdi> ו־<bdi dir="ltr">GOOGLE_CLIENT_SECRET</bdi>. ההוראות ב־<bdi dir="ltr">docs/gmail.md</bdi>.')}
        <ul class="group">${valRow('עוד לא הוגדר בשרת', '')}</ul>`}</section>`;
    return `${subHead(MAIL_IC, 'blue', 'Gmail', `<bdi dir="ltr">${esc(g.email || '')}</bdi>`)}
      ${g.error ? `<div class="banner" dir="auto">${esc(g.error)}${/מחדש/.test(g.error) ? ' <a href="/api/gmail/connect">לחיבור מחדש</a>' : ''}</div>` : ''}
      <section>${secH('דואר', 'קריאה בלבד: האפליקציה רואה נושא, שולח ושורת פתיחה של הודעות בתיבת הדואר הנכנס, ולא משנה ולא שולחת דבר. כל סנכרון של Moodle בודק גם את הדואר.')}
        <ul class="group">
          ${valRow('הודעות', `${(S.mail || []).length} מ־3 השבועות האחרונים`)}
          ${actRow('בדיקת דואר עכשיו', 'data-action="gmailSync"', { value: g.syncedAt ? rel(g.syncedAt) : '' })}
        </ul></section>
      <ul class="group">${actRow('ניתוק Gmail', 'data-action="gmailDisconnect"', { danger: true, center: true })}</ul>`;
  },
  claude() {
    const c = S.claude || {};
    const local = !S.hosted?.cloud ? ' הקישור עובד רק בגרסה המקוונת: Claude לא יכול להגיע למחשב הזה.' : '';
    const head = subHead(CLAUDE_IC, 'orange', 'Claude', 'לשאול את Claude על המטלות, המבחנים והמערכת שלך');
    if (!c.on) return `${head}
      <section>${secH('קישור אישי', `מי שיש לו את הקישור יכול לקרוא את הנתונים שלך כאן (לא את הסיסמאות). אפשר לבטל אותו בכל רגע.${local}`)}
        <ul class="group">${actRow('יצירת קישור ל־Claude', 'data-action="claudeMake"')}</ul></section>`;
    return `${head}
      <section>${secH('קישור אישי', `Claude קורא בלבד: מערכת, מטלות, מבחנים, תכנית לימוד, הודעות וחומרי לימוד. הוא לא רואה סיסמאות ולא משנה כלום, חוץ מסנכרון עם Moodle. קישור חדש מבטל את הקודם.${local}`)}
        <ul class="group">
          ${valRow('שימוש אחרון', c.lastUsedAt ? rel(c.lastUsedAt) : 'עוד לא')}
          ${actRow('העתקת הקישור', 'data-action="claudeCopy"')}
          ${actRow('קישור חדש', 'data-action="claudeMake" data-again="1"')}
        </ul></section>
      <ul class="group">${actRow('ביטול הקישור', 'data-action="claudeOff"', { danger: true, center: true })}</ul>`;
  },
  push: () => (S.push ? `${subHead(BELL_IC, 'red', 'התראות', 'חדר שהוזמן, הגשות של מחר, הודעות חדשות')}${pushSection()}` : ''),
  look() {
    const pref = themePref();
    return `${subHead(SIC.look, 'indigo', 'מראה')}
      <section>${secH('ערכת צבעים', PALETTE_SCHEME[document.documentElement.dataset.palette] ? 'הצבע שנבחר למטה תמיד בהיר; הבחירה כאן חוזרת כשמחליפים צבע.' : '״לפי המכשיר״ עוקב אחרי ההגדרה של הטלפון או המחשב. הבחירה נשמרת במכשיר הזה.')}
        <ul class="group">${['system', 'light', 'dark'].map((k) => `<li class="set-row"><button type="button" class="set-btn set-pick" data-action="setTheme" data-k="${k}" aria-pressed="${pref === k}"><span class="set-l"><b>${THEME_LABEL[k]}</b></span>${pref === k ? `<span class="set-tick">${SIC.check}</span>` : ''}</button></li>`).join('')}</ul></section>
      ${isMac() ? `<section>${secH('תפריט הצד', 'נשמר במחשב הזה.')}
        <ul class="group"><li class="set-row"><label class="set-l" for="sbFloat"><b>תפריט צף</b><span>התפריט מרחף מעל הרקע, ברווח קטן מקצות החלון.</span></label><span class="set-v">${switchOnly('data-change="sbFloat" id="sbFloat"', 'תפריט צף', !!ui.sbFloat)}</span></li></ul></section>` : ''}
      ${S.lab ? (() => {
        const cur = S.user.settings.palette || 'purple';
        return `<section>${secH('צבע', 'הצבע של הכרטיסים, הכפתורים והרקע. נשמר בחשבון שלך, ועובד גם במצב בהיר וגם בכהה.')}
        <ul class="group">${palettes().map(([k, l, sw, , until]) => `<li class="set-row"><button type="button" class="set-btn set-pick" data-action="setPalette" data-k="${k}" aria-pressed="${cur === k}"><span class="pal-sw" style="background:${sw}" aria-hidden="true"></span><span class="set-l"><b>${l}</b>${paletteTag(until)}</span>${cur === k ? `<span class="set-tick">${SIC.check}</span>` : ''}</button></li>`).join('')}</ul></section>
        <p class="group-foot dn-note">הדמויות: <bdi dir="ltr">Adventurer</bdi> מאת <bdi dir="ltr">Lisa Wischofsky</bdi>, ברישיון <bdi dir="ltr">CC BY 4.0</bdi>.</p>`;
      })() : ''}`;
  },
  circles() {
    const h = qaHidden();
    const all = qaAll();
    return `${subHead(QA_DOTS, 'blue', 'עיגולים במסך היום', `${all.length - h.size} מוצגים מתוך ${all.length}`)}
      <section>${secH('העיגולים והסדר שלהם', 'המתג מציג או מסתיר עיגול. גוררים בידית כדי לשנות את הסדר: הראשונים מופיעים בשורה הראשונה.')}
        <ul class="group qa-set" data-sort="qa">${all.map((x) => `<li class="set-row" data-sort-item="${x.k}">
          ${gripBtn(x.l)}<span class="qa-set-ic${h.has(x.k) ? ' off' : ''}" aria-hidden="true">${x.ic()}</span>
          <label class="set-l" for="qa-${x.k}"><b>${x.l}</b></label>
          <span class="set-v">${switchOnly(`data-change="qaShow" data-k="${x.k}" id="qa-${x.k}"`, `הצגת ${x.l}`, !h.has(x.k))}</span></li>`).join('')}</ul></section>
      <ul class="group">${actRow('חזרה לברירת המחדל', 'data-action="qaReset"', { center: true })}</ul>`;
  },
  courses() {
    const all = courses();
    return `${subHead(IC3.book, 'purple', 'קורסים', all.length ? `${all.filter((c) => !c.hidden).length} מוצגים מתוך ${all.length}` : '')}
      ${all.length ? `<section>${secH('הקורסים שלך', 'לחיצה על העיגול משנה את צבע הקורס. קורס כבוי יוצא מהמערכת, מהתכנית ומההודעות.')}
        <ul class="group">${all.map((c) => `<li class="set-row" style="${cstyle(c.id)}">
          <label class="swatch" title="צבע הקורס"><span class="sr">צבע הקורס ${esc(c.fullname)}</span><input type="color" value="${esc(courseHex(c))}" data-change="courseColor" data-id="${c.id}" id="color-${c.id}"></label>
          <label class="set-l" for="show-${c.id}"><b dir="auto">${esc(c.fullname)}</b>${c.shortname && c.shortname !== c.fullname ? `<span dir="auto">${esc(c.shortname)}</span>` : ''}</label>
          <span class="set-v">${switchOnly(`data-change="courseHidden" data-id="${c.id}" id="show-${c.id}"`, `הצגת ${esc(c.fullname)}`, !c.hidden)}</span></li>`).join('')}</ul></section>`
      : `<div class="tile">${emptyState('אחרי החיבור ל־Moodle הקורסים יופיעו כאן.')}</div>`}`;
  },
  avail() {
    const st = S.user.settings, av = st.availability || {};
    const order = Array.from({ length: 7 }, (_, i) => (Number(st.weekStart) + i) % 7);
    return `${subHead(IC3.clock, 'green', 'זמני לימוד', 'מתי אפשר לתכנן לך מפגשי לימוד')}
      <section>${secH('ימים ושעות', 'מפגשי לימוד מתוכננים רק בשעות האלה, ואף פעם לא על שיעורים.')}
        <ul class="group avail">${order.map((d) => {
          const a = av[d];
          return `<li class="set-row"><span class="set-v lead">${switchOnly(`data-change="availOn" data-day="${d}" id="av-${d}"`, `יום ${DAYS[d]}`, !!a)}</span><label class="set-l" for="av-${d}"><b>יום ${DAYS[d]}</b></label>
            <span class="set-v av-times">${a ? `<input type="time" id="avs-${d}" value="${esc(a.start)}" data-change="availTime" data-day="${d}" data-f="start" aria-label="יום ${DAYS[d]}, מהשעה"><span aria-hidden="true">–</span><input type="time" id="ave-${d}" value="${esc(a.end)}" data-change="availTime" data-day="${d}" data-f="end" aria-label="יום ${DAYS[d]}, עד השעה">` : '<span class="muted small">חופש</span>'}</span></li>`;
        }).join('')}</ul></section>`;
  },
  plan() {
    const st = S.user.settings;
    return `${subHead(SIC.plan, 'teal', 'תכנון לימוד', 'איך התכנית השבועית נבנית')}
      <section><ul class="group">${autoPlanRow()}</ul></section>
      ${st.autoPlan ? `<section>${secH('מפגשים')}
        <ul class="group">
          ${setRow('sessionMin', 'אורך מפגש', numIn('sessionMin', st.sessionMin, 'min="15" step="5" data-change="setting" data-key="sessionMin"', 'דק׳'))}
          ${setRow('breakMin', 'הפסקה ביניהם', numIn('breakMin', st.breakMin, 'min="0" step="5" data-change="setting" data-key="breakMin"', 'דק׳'))}
          ${setRow('maxDaily', 'לכל היותר ביום', numIn('maxDaily', st.maxDailyMin / 60, 'min="0.5" step="0.5" data-change="setting" data-key="maxDailyMin" data-scale="60"', 'שעות'))}
          ${setRow('maxTaskSess', 'מפגשים למשימה ביום', numIn('maxTaskSess', st.maxTaskSessionsPerDay, 'min="1" step="1" data-change="setting" data-key="maxTaskSessionsPerDay"'))}
        </ul></section>
      <section>${secH('מועדים', 'כמה שעות לפני כל מועד הגשה לסיים (מרווח ביטחון), וכמה ימים לפני מבחן להתחיל להתכונן.')}
        <ul class="group">
          ${setRow('buffer', 'לסיים לפני ההגשה', numIn('buffer', st.bufferHours, 'min="0" step="1" data-change="setting" data-key="bufferHours"', 'שעות'))}
          ${setRow('examSpread', 'הכנה למבחן', numIn('examSpread', st.examSpreadDays, 'min="1" step="1" data-change="setting" data-key="examSpreadDays"', 'ימים'))}
        </ul></section>
      <section>${secH('הערכת זמן לפי סוג', 'כמה זמן כל סוג משימה לוקח, כברירת מחדל. אפשר לשנות לכל משימה בנפרד, מהכרטיס שלה.')}
        <ul class="group">${['assign', 'quiz', 'event', 'custom'].map((k) => setRow(`est-def-${k}`, KIND_LABEL[k], numIn(`est-def-${k}`, st.defaultEstimateMin[k] / 60, `min="0.5" step="0.5" data-change="estDefault" data-k="${k}"`, 'שעות'))).join('')}</ul></section>` : ''}`;
  },
  calendar() {
    const st = S.user.settings, deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return `${subHead(SIC.cal, 'gray', 'יומן ואזור זמן')}
      <section>${secH('שבוע')}
        <ul class="group">
          ${setRow('weekStart', 'השבוע מתחיל ביום', `<select id="weekStart" data-change="setting" data-key="weekStart" data-num>${[0, 1, 6].map((d) => `<option value="${d}" ${Number(st.weekStart) === d ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select>`)}
          <li class="set-row"><span class="set-l"><b>אזור זמן</b></span>
            ${st.timeZone !== deviceTz ? `<span class="set-v"><button class="btn sm" data-action="useDeviceTz">${esc(tzName(deviceTz))}</button></span>` : `<span class="set-val">${esc(tzName(st.timeZone))}</span>`}</li>
        </ul></section>
      <section>${secH('סמסטר', 'שיעורים קבועים חוזרים רק בין התאריכים האלה. ריק: בלי הגבלה.')}
        <ul class="group">
          ${setRow('semStart', 'התחלה', `<input id="semStart" type="date" value="${toDateInput(st.semester?.start)}" data-change="semester" data-f="start">`)}
          ${setRow('semEnd', 'סוף', `<input id="semEnd" type="date" value="${toDateInput(st.semester?.end)}" data-change="semester" data-f="end">`)}
        </ul></section>
      <section>${secH('תצוגת המערכת', 'אילו שעות רואים במסך מערכת השעות.')}
        <ul class="group">
          ${setRow('dayStart', 'משעה', numIn('dayStart', st.dayStartHour, 'min="0" max="23" data-change="setting" data-key="dayStartHour"'))}
          ${setRow('dayEnd', 'עד שעה', numIn('dayEnd', st.dayEndHour, 'min="1" max="24" data-change="setting" data-key="dayEndHour"'))}
        </ul></section>`;
  },
};
function viewSettingsV2() {
  infoSeq = 0;
  const p = setPageOf();
  const page = SET_PAGES[p] && SET_PAGES[p]();
  return page ? `<div class="set2 set-sub">${page}</div>` : settingsRoot();
}

function viewSettings() {
  if (S.preview) return viewSettingsV2();
  const st = S.user.settings;
  const conn = S.connection;
  const av = st.availability || {};
  const order = Array.from({ length: 7 }, (_, i) => (Number(st.weekStart) + i) % 7);
  const pref = themePref();
  const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const connSec = conn ? `
      <div class="conn-card gloss skin-graphite">
        <div class="k-top"><span class="k-label">${conn.error ? '<b class="k-warn">יש בעיה בחיבור</b>' : 'Moodle · מחובר'}${conn.demo ? ' · נתוני הדגמה' : ''}</span><span class="k-ic" aria-hidden="true">${SET_IC.sync}</span></div>
        <b class="cc-site" dir="auto">${esc(S.moodle.user?.sitename || 'Moodle')}</b>
        <bdi class="cc-url" dir="ltr">${esc(conn.baseUrl)}</bdi>
        <span class="cc-foot">${S.moodle.user ? `<span dir="auto">${esc(S.moodle.user.fullname)}</span> · ` : ''}${S.syncing ? 'מסנכרן…' : S.moodle.syncedAt ? `סונכרן ${rel(S.moodle.syncedAt)}` : 'עוד לא סונכרן'}</span>
      </div>
      ${conn.error ? `<div class="banner" dir="auto">${esc(conn.error)}</div>` : ''}
      ${S.moodle.warnings?.length ? `<details class="warn-details tile"><summary>${S.moodle.warnings.length === 1 ? 'חלק אחד' : `${S.moodle.warnings.length} חלקים`} של Moodle לא נקראו</summary><ul class="small muted">${S.moodle.warnings.map((w) => `<li dir="auto">${tx(w)}</li>`).join('')}</ul><p class="small muted">בדרך כלל האוניברסיטה כיבתה את האפשרות הזו לאפליקציות. כל השאר עובד.</p></details>` : ''}
      <ul class="group">
        <li class="set-row"><button type="button" class="set-btn" data-action="sync"><span class="set-ic skin-indigo">${SET_IC.sync}</span><span class="set-l"><b>סנכרון עכשיו</b><span>${S.moodle.syncedAt ? esc(fmtWhen(S.moodle.syncedAt)) : 'עוד לא סונכרן'}</span></span></button></li>
        <li class="set-row"><span class="set-ic skin-lagoon">${SET_IC.auto}</span><label class="set-l" for="autoSync"><b>סנכרון אוטומטי</b><span id="autoSyncHelp">${Number(st.autoSyncHours) ? `כל ${st.autoSyncHours === 1 ? 'שעה' : `${st.autoSyncHours} שעות`}, כשהאפליקציה פתוחה. 0 מכבה.` : 'כבוי. מספר שעות מדליק אותו.'}</span></label>
          <span class="set-v">${numIn('autoSync', st.autoSyncHours, 'min="0" max="48" data-change="setting" data-key="autoSyncHours" aria-describedby="autoSyncHelp"', 'שעות')}</span></li>
        <li class="set-row"><button type="button" class="set-btn danger" data-action="disconnect"><span class="set-ic skin-ember">${SET_IC.unlink}</span><span class="set-l"><b>ניתוק מ־Moodle</b></span></button></li>
      </ul>
      ${S.hosted?.cloud ? '<p class="group-foot">בגרסה המקוונת: סנכרון בכל פתיחה (אם הנתונים ישנים מזה) ופעם ביום ברקע.</p>' : ''}
      ${S.profile?.uid && !conn.demo ? `<p class="group-foot">מזהה החשבון שלך: <code class="k" dir="ltr" style="user-select: all; -webkit-user-select: all">${esc(S.profile.uid)}</code></p>` : ''}`
    : `
      <div class="tile connect">
        <p class="hint">Moodle לא מחובר. ההתחברות היא דרך מסך הכניסה, עם חשבון TAU.</p>
        <div class="row"><button type="button" class="btn primary" data-action="goSignin">להתחברות עם TAU</button>${S.hosted?.cloud ? '' : '<button type="button" class="btn" data-action="demo">עיון בנתוני הדגמה</button>'}</div>
      </div>`;
  return `
  ${pageHead('הגדרות', S.moodle.user?.fullname ? `<span dir="auto">${esc(S.moodle.user.fullname)}</span>` : 'חיבור, תכנון ותצוגה')}
  <div class="split settings">
    <div class="stack">
      <section aria-labelledby="mcH"><h2 class="group-h" id="mcH">חיבור ל־Moodle</h2>${connSec}</section>
      ${S.gmail?.configured || S.gmail?.connected ? `<section aria-labelledby="gmH"><h2 class="group-h" id="gmH">המייל של האוניברסיטה</h2>${gmailSection()}</section>` : ''}
      <section aria-labelledby="lbH"><h2 class="group-h" id="lbH">חדרי לימוד בספרייה</h2>
        <ul class="group"><li class="set-row"><a class="set-btn" href="#/library"><span class="set-ic skin-indigo">${LIB_IC}</span><span class="set-l"><b>הזמנה אוטומטית של חדר לימוד</b><span>${S.library?.configured ? `${libData().rules.filter((r) => r.active).length ? 'הזמנה קבועה פעילה' : 'אין הזמנה קבועה'} · ${libUpcoming().filter(libLive).length} הזמנות קרובות` : 'צריך להוסיף את פרטי ההתחברות שלך לספרייה'}</span></span>${IC3.chevL}</a></li></ul></section>
      ${S.preview && S.push ? `<section aria-labelledby="pushH"><h2 class="group-h" id="pushH">התראות</h2>${pushSection()}</section>` : ''}
      ${conn && !conn.demo ? `<section aria-labelledby="clauH"><h2 class="group-h" id="clauH">חיבור ל־Claude</h2>${claudeSection()}</section>` : ''}
      <section aria-labelledby="thH"><h2 class="group-h" id="thH">ערכת צבעים</h2>
        <ul class="group"><li class="set-row seg-row"><div class="seg full" role="group" aria-label="ערכת צבעים">${['system', 'light', 'dark'].map((k) => `<button data-action="setTheme" data-k="${k}" class="${pref === k ? 'on' : ''}" aria-pressed="${pref === k}">${THEME_LABEL[k]}</button>`).join('')}</div></li></ul>
        <p class="group-foot">״לפי המכשיר״ עוקב אחרי ההגדרה של הטלפון או המחשב. הבחירה נשמרת במכשיר הזה.</p></section>
      <section aria-labelledby="csH"><h2 class="group-h" id="csH">קורסים</h2>
        ${courses().length ? `<ul class="group">${courses().map((c) => `<li class="set-row" style="${cstyle(c.id)}">
          <label class="swatch" title="צבע הקורס"><span class="sr">צבע הקורס ${esc(c.fullname)}</span><input type="color" value="${esc(courseHex(c))}" data-change="courseColor" data-id="${c.id}" id="color-${c.id}"></label>
          <span class="set-l"><b dir="auto">${esc(c.fullname)}</b><span><span dir="auto">${esc(c.shortname)}</span>${c.contacts?.length ? ` · <span dir="auto">${esc(c.contacts.join(', '))}</span>` : ''}</span></span>
          <span class="set-v">${switchOnly(`data-change="courseHidden" data-id="${c.id}" id="show-${c.id}"`, `הצגת ${esc(c.fullname)}`, !c.hidden)}</span></li>`).join('')}</ul>
          <p class="group-foot">לחיצה על העיגול משנה את צבע הקורס. קורס מוסתר יוצא מהמערכת ומהתכנית.</p>`
        : `<div class="tile">${emptyState('אחרי החיבור ל־Moodle הקורסים יופיעו כאן.')}</div>`}</section>
      <section aria-label="משוב"><ul class="group"><li class="set-row"><button type="button" class="set-btn" data-action="feedback"><span class="set-ic skin-indigo">${FB_IC}</span><span class="set-l"><b>משוב ורעיונות</b><span>${S.isOwner ? 'מה שחברים כתבו לך' : 'לכתוב למי שמנהל את האפליקציה'}</span></span></button></li></ul></section>
      ${S.hosted?.auth ? `<section aria-label="חשבון"><ul class="group"><li class="set-row"><button type="button" class="set-btn danger" data-action="logout"><span class="set-ic skin-graphite">${SET_IC.out}</span><span class="set-l"><b>התנתקות מהאפליקציה</b></span></button></li></ul></section>` : ''}
    </div>
    <div class="stack">
      <section aria-labelledby="apH"><h2 class="group-h" id="apH">תכנון לימוד</h2><ul class="group">${autoPlanRow()}</ul></section>
      ${st.autoPlan ? `<section aria-labelledby="avH"><h2 class="group-h" id="avH">מתי אפשר ללמוד?</h2>
        <ul class="group avail">${order.map((d) => {
          const a = av[d];
          return `<li class="set-row"><span class="set-v lead">${switchOnly(`data-change="availOn" data-day="${d}" id="av-${d}"`, `יום ${DAYS[d]}`, !!a)}</span><label class="set-l" for="av-${d}"><b>יום ${DAYS[d]}</b></label>
            <span class="set-v av-times">${a ? `<input type="time" id="avs-${d}" value="${esc(a.start)}" data-change="availTime" data-day="${d}" data-f="start" aria-label="יום ${DAYS[d]}, מהשעה"><span aria-hidden="true">–</span><input type="time" id="ave-${d}" value="${esc(a.end)}" data-change="availTime" data-day="${d}" data-f="end" aria-label="יום ${DAYS[d]}, עד השעה">` : '<span class="muted small">יום חופש</span>'}</span></li>`;
        }).join('')}</ul>
        <p class="group-foot">מפגשי לימוד מתוכננים רק בשעות האלה, אף פעם לא על שיעורים.</p></section>
      <section aria-labelledby="ppH"><h2 class="group-h" id="ppH">העדפות תכנון</h2>
        <ul class="group">
          ${setRow('sessionMin', 'אורך מפגש לימוד', numIn('sessionMin', st.sessionMin, 'min="15" step="5" data-change="setting" data-key="sessionMin"', 'דק׳'))}
          ${setRow('breakMin', 'הפסקה בין מפגשים', numIn('breakMin', st.breakMin, 'min="0" step="5" data-change="setting" data-key="breakMin"', 'דק׳'))}
          ${setRow('maxDaily', 'הכי הרבה לימוד ביום', numIn('maxDaily', st.maxDailyMin / 60, 'min="0.5" step="0.5" data-change="setting" data-key="maxDailyMin" data-scale="60"', 'שעות'))}
          ${setRow('maxTaskSess', 'מפגשים למשימה ביום', numIn('maxTaskSess', st.maxTaskSessionsPerDay, 'min="1" step="1" data-change="setting" data-key="maxTaskSessionsPerDay"', 'לכל היותר'))}
          ${setRow('buffer', 'לסיים שיעורי בית מוקדם', numIn('buffer', st.bufferHours, 'min="0" step="1" data-change="setting" data-key="bufferHours"', 'שעות'), 'מרווח ביטחון לפני כל מועד')}
          ${setRow('examSpread', 'להתחיל הכנה למבחן', numIn('examSpread', st.examSpreadDays, 'min="1" step="1" data-change="setting" data-key="examSpreadDays"', 'ימים לפני'))}
        </ul></section>` : ''}
      <section aria-labelledby="edH"><h2 class="group-h" id="edH">הערכות זמן ברירת מחדל</h2>
        <ul class="group">${['assign', 'quiz', 'event', 'custom'].map((k) => setRow(`est-def-${k}`, KIND_LABEL[k], numIn(`est-def-${k}`, st.defaultEstimateMin[k] / 60, `min="0.5" step="0.5" data-change="estDefault" data-k="${k}"`, 'שעות'))).join('')}</ul>
        <p class="group-foot">אפשר לשנות לכל משימה בנפרד, מתוך הכרטיס שלה.</p></section>
      <section aria-labelledby="clH"><h2 class="group-h" id="clH">יומן ואזור זמן</h2>
        <ul class="group">
          ${setRow('weekStart', 'השבוע מתחיל ביום', `<select id="weekStart" data-change="setting" data-key="weekStart" data-num>${[0, 1, 6].map((d) => `<option value="${d}" ${Number(st.weekStart) === d ? 'selected' : ''}>${DAYS[d]}</option>`).join('')}</select>`)}
          <li class="set-row"><span class="set-l"><b>אזור זמן</b><span>${esc(tzName(st.timeZone))} · <bdi dir="ltr">${esc(st.timeZone || '')}</bdi></span></span>
            <span class="set-v">${st.timeZone !== deviceTz ? `<button class="btn sm" data-action="useDeviceTz">לפי המכשיר: ${esc(tzName(deviceTz))}</button>` : '<span class="status ok">כמו במכשיר</span>'}</span></li>
          ${setRow('semStart', 'תחילת הסמסטר', `<input id="semStart" type="date" value="${toDateInput(st.semester?.start)}" data-change="semester" data-f="start">`)}
          ${setRow('semEnd', 'סוף הסמסטר', `<input id="semEnd" type="date" value="${toDateInput(st.semester?.end)}" data-change="semester" data-f="end">`)}
          ${setRow('dayStart', 'המערכת מוצגת משעה', numIn('dayStart', st.dayStartHour, 'min="0" max="23" data-change="setting" data-key="dayStartHour"'))}
          ${setRow('dayEnd', 'עד שעה', numIn('dayEnd', st.dayEndHour, 'min="1" max="24" data-change="setting" data-key="dayEndHour"'))}
        </ul>
        <p class="group-foot">שיעורים קבועים חוזרים רק בין תאריכי הסמסטר (ריק = בלי הגבלה).</p></section>
    </div>
  </div>`;
}

// ---------- router ----------

const VIEWS = { today: viewToday, week: viewWeek, timetable: viewTimetable, builder: viewBuilder, planner: viewPlanner, study: viewStudy, materials: viewMaterials, news: viewNews, settings: viewSettings, social: () => viewSocial() };
const TITLES = { today: 'היום', week: 'שבוע', timetable: 'מערכת שעות', builder: 'בניית מערכת', planner: 'שיעורי בית', study: 'מבחנים', materials: 'חומרי לימוד', news: 'הודעות', settings: 'הגדרות', social: 'חברתי' };
const currentRoute = () => { const r = location.hash.replace(/^#\/?/, '').split('?')[0]; return VIEWS[r] ? r : 'today'; };

// Phone tab pill: slide the glass indicator under the active tab (no slide on first placement).
function placeNavIndicator() {
  const ind = document.querySelector('.nav-ind');
  if (!ind) return;
  const a = document.querySelector('.nav-items a.active');
  if (!a || getComputedStyle(ind).display === 'none' || !a.offsetWidth) { ind.classList.remove('on'); return; }
  ind.style.width = `${a.offsetWidth}px`;
  ind.style.transform = `translateX(${a.offsetLeft}px)`;
  ind.classList.add('on');
  if (!ind.classList.contains('ready')) requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.add('ready')));
}
window.addEventListener('resize', () => { const ind = document.querySelector('.nav-ind'); ind?.classList.remove('ready'); placeNavIndicator(); });
// Phone tab pill: press the glass indicator (or anywhere on the bar) and slide it to another tab.
(function navDrag() {
  const nav = document.querySelector('.nav-items');
  const ind = nav?.querySelector('.nav-ind');
  if (!nav || !ind) return;
  let drag = null;
  let suppressClickUntil = 0;
  const tabs = () => [...nav.querySelectorAll('a[data-nav]')].filter((t) => t.offsetWidth);
  const nearest = (x) => tabs().reduce((best, t) => {
    const r = t.getBoundingClientRect();
    const d = Math.abs(x - (r.left + r.width / 2));
    return !best || d < best.d ? { t, d } : best;
  }, null)?.t;
  const clearHover = () => tabs().forEach((t) => t.classList.remove('hover'));
  nav.addEventListener('pointerdown', (e) => {
    if (getComputedStyle(ind).display === 'none' || (e.pointerType === 'mouse' && e.button !== 0)) return;
    drag = { id: e.pointerId, x0: e.clientX, moved: false };
  });
  nav.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.moved) {
      if (Math.abs(e.clientX - drag.x0) < 8) return;
      drag.moved = true;
      try { nav.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      ind.classList.remove('ready');
      ind.classList.add('on', 'dragging');
      if (!ind.style.width) ind.style.width = `${tabs()[0].offsetWidth}px`;
    }
    const r = nav.getBoundingClientRect();
    const w = ind.offsetWidth;
    const x = Math.max(0, Math.min(r.width - w, e.clientX - r.left - w / 2));
    ind.style.transform = `translateX(${x}px)`;
    const t = nearest(e.clientX);
    tabs().forEach((tab) => tab.classList.toggle('hover', tab === t));
  });
  const finish = (e, cancelled) => {
    if (!drag || e.pointerId !== drag.id) return;
    const moved = drag.moved;
    drag = null;
    if (!moved) return;
    suppressClickUntil = Date.now() + 400; // the release must not also count as a tap
    clearHover();
    ind.classList.remove('dragging');
    ind.classList.add('ready');
    const t = cancelled ? null : nearest(e.clientX);
    const target = t?.getAttribute('href');
    if (target && location.hash !== target) location.hash = target;
    else placeNavIndicator();
  };
  nav.addEventListener('pointerup', (e) => finish(e, false));
  nav.addEventListener('pointercancel', (e) => finish(e, true));
  // Springy tabs (owner only for now, 2026-11-26: "react with touch and jumpy like Instagram and Facebook"). Driven from
  // here, not CSS :active, which this bar's own touch handling keeps iOS from applying: finger down squeezes the icon,
  // finger up bounces it (past its size, back under, settle); turning the tap into a drag of the pill cancels it.
  const springOn = () => document.documentElement.classList.contains('lab') && !REDUCED();
  let pressed = null;
  const release = (bounce) => {
    const a = pressed;
    pressed = null;
    if (!a) return;
    a.classList.remove('press');
    const ic = a.querySelector('.ic');
    if (bounce && ic?.animate) {
      ic.animate([
        { transform: 'scale(.76)' }, { transform: 'scale(1.24)', offset: 0.38 }, { transform: 'scale(.92)', offset: 0.66 },
        { transform: 'scale(1.05)', offset: 0.84 }, { transform: 'scale(1)' },
      ], { duration: 560, easing: 'cubic-bezier(.25, .8, .35, 1)' });
    }
  };
  nav.addEventListener('pointerdown', (e) => {
    if (!springOn()) return;
    const a = e.target.closest('a[data-nav]');
    if (!a) return;
    pressed = a;
    a.classList.add('press');
  });
  nav.addEventListener('pointermove', (e) => { if (pressed && drag?.moved) release(false); });
  nav.addEventListener('pointerup', () => release(true));
  nav.addEventListener('pointercancel', () => release(false));
  nav.addEventListener('pointerleave', () => release(false));
  nav.addEventListener('click', (e) => {
    if (Date.now() < suppressClickUntil) { e.preventDefault(); e.stopPropagation(); }
  }, true);
})();
// No pinch-zoom (iOS Safari ignores user-scalable=no without this).
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false });

let renderSeq = 0;
async function render() {
  const seq = ++renderSeq;
  const route = currentRoute();
  const navRoute = route === 'builder' ? 'timetable' : route;
  document.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === navRoute;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // preview: the chat tab is called צ׳אט (owner 2026-11-26); everyone else still sees חברתי
  const chatWord = S?.preview ? 'צ׳אט' : 'חברתי';
  TITLES.social = chatWord;
  // owner only (S.lab): חומרי לימוד becomes קורסים, with Moodle's graduation cap
  TITLES.materials = S?.lab ? 'קורסים' : 'חומרי לימוד';
  document.querySelectorAll('[data-nav="materials"]').forEach((a) => {
    const want = S?.lab ? 'lab' : 'std';
    if (a.dataset.look === want) return;
    if (a.closest('.tabbar')) { a.dataset.orig ??= a.innerHTML; a.innerHTML = S?.lab ? `${CAP_IC}<span class="lbl">קורסים</span>` : a.dataset.orig; }
    else { const l = a.querySelector('.lbl'); if (l) l.textContent = TITLES.materials; }
    a.dataset.look = want;
  });
  document.querySelectorAll('[data-nav="social"]').forEach((a) => { const l = a.querySelector('.lbl'); if (l && l.textContent !== chatWord) l.textContent = chatWord; if (a.title) a.title = chatWord; });
  document.title = `${TITLES[route]} · ${APP_NAME_TXT}`;
  placeNavIndicator();
  const active = document.activeElement;
  // Focus restore on re-render: by id, or by the action/data the focused control carries.
  let focusSel = null;
  if (active && active !== document.body && $('#app').contains(active)) {
    if (active.id) focusSel = `#${CSS.escape(active.id)}`;
    else if (active.dataset?.action) focusSel = ['action', 'id', 'k', 'd', 'p', 't', 'ref'].filter((k) => active.dataset[k] !== undefined).map((k) => `[data-${k}="${CSS.escape(active.dataset[k])}"]`).join('');
  }
  const sel = active && 'selectionStart' in active ? (() => { try { return [active.selectionStart, active.selectionEnd]; } catch { return null; } })() : null;
  // Loading state (●●● in sequence) only when the view is slow to arrive.
  const slow = setTimeout(() => { if (seq === renderSeq && route !== lastRoute) $('#app').innerHTML = loadingHtml(); }, 220);
  let html;
  if (isMac() && route !== lastRoute && sheetEl.open) sheetEl.close();
  try { html = await ((isMac() && MAC_VIEWS[route]) || VIEWS[route])(); } catch (e) { html = errorState(`אי אפשר להציג את המסך הזה. ${e.message}`); }
  clearTimeout(slow);
  if (seq !== renderSeq) return; // a newer render started
  const app = $('#app');
  const entering = route !== lastRoute;
  app.innerHTML = html;
  document.body.dataset.route = route === 'social' && !chatRoomInHash() ? 'chats' : route; // the list of chats scrolls like any page
  $('#tbTitle').textContent = route === 'social' && chatRoomInHash() ? chatRoomTitle() : TITLES[route];
  if (entering && !REDUCED()) { app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); }
  lastRoute = route;
  renderChrome();
  restoreOpenRows();
  wallFor(route);
  if (route === 'today') { placeNow(); initDeck(); }
  if (route === 'timetable') initPager();
  if (route === 'library' && entering && S.connection) refresh(); // friends' shared bookings, as they are now
  if (route === 'social' && S.connection && chatRoomInHash()) { inboxLeave(); chatEnter(entering); } else { chatLeave(); if (route === 'social' && S.connection) inboxEnter(); else inboxLeave(); }
  rollIn(app);
  refreshSheet();
  watchLargeTitle();
  if (isMac()) macAfterRender(route, entering);
  if (focusSel) {
    const el = $(focusSel);
    if (el) { el.focus({ preventScroll: true }); if (sel && el.setSelectionRange) try { el.setSelectionRange(...sel); } catch { /* not text */ } }
  }
}

// Each section has its own light: Today follows the deck, Timetable indigo, homework lagoon, exams ember, the rest graphite.
const ROUTE_SKIN = { social: 'indigo', career: 'indigo', week: 'indigo', timetable: 'indigo', builder: 'indigo', planner: 'lagoon', study: 'ember', materials: 'graphite', news: 'graphite', settings: 'graphite' };
function wallFor(route) {
  if (route === 'today') { if (!$('#deck')) { setWall({ indigo: 1 }); setSkin('indigo'); } return; }
  deckAbort?.abort();
  const skin = ROUTE_SKIN[route] || 'graphite';
  setWall({ [skin]: 1 });
  setSkin(skin);
}
function loadingHtml() { return '<div class="loading" role="status"><span class="sr">טוען…</span><i class="sk sk-title"></i><i class="sk sk-card"></i><i class="sk"></i><i class="sk"></i><i class="sk short"></i></div>'; }
// Large-title collapse fallback for browsers without scroll-driven animations (iOS < 26): a sentinel under the title.
const SCROLL_TL = typeof CSS !== 'undefined' && CSS.supports?.('animation-timeline: scroll()');
let ltObserver = null;
function watchLargeTitle() {
  ltObserver?.disconnect();
  if (SCROLL_TL) return;
  document.body.classList.remove('collapsed', 'scrolled');
  const lt = $('.lt');
  if (!('IntersectionObserver' in window)) return;
  const onScroll = () => document.body.classList.toggle('scrolled', window.scrollY > 4);
  window.removeEventListener('scroll', watchLargeTitle.onScroll);
  watchLargeTitle.onScroll = onScroll;
  window.addEventListener('scroll', onScroll, { passive: true });
  if (!lt) return;
  ltObserver = new IntersectionObserver(([e]) => document.body.classList.toggle('collapsed', !e.isIntersecting), { rootMargin: '-60px 0px 0px 0px' });
  ltObserver.observe(lt.querySelector('.lt-h'));
}
function errorState(msg) {
  return `<section class="state-card" role="alert">
    <span class="state-ic gloss skin-graphite" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 7.5v5.5M12 16.4v.1"/><circle cx="12" cy="12" r="8.25"/></svg></span>
    <h1>משהו לא הסתדר</h1><p dir="auto">${esc(msg)}</p><button class="btn primary" data-action="retry">לנסות שוב</button></section>`;
}

function renderChrome() {
  const unread = allNews().filter(isUnread).length;
  const b = $('#newsBadge');
  b.hidden = !unread;
  b.textContent = unread > 99 ? '99+' : unread;
  $('#bell').setAttribute('aria-label', unread ? `הודעות, ${unread} שלא נקראו` : 'הודעות');
  // The profile circle: last in the top pill, so it sits at the left end (RTL), after the settings button.
  const me = $('#meBtn');
  if (me) {
    const html = S?.profile ? avatar() : '';
    if (me.dataset.v !== html) { me.innerHTML = html; me.dataset.v = html; }
    me.hidden = !S?.profile;
    me.setAttribute('aria-label', `הפרופיל שלי: ${S?.profile?.name || ''}`);
  }
  const sl = $('#syncLine');
  if (sl) sl.outerHTML = syncLine();
  if (isMac()) renderSidebar();
  // Something new in the chat: a dot on its tab and on its sidebar entry (after the sidebar exists).
  const fresh = chatHasNew();
  document.querySelectorAll('[data-nav="social"]').forEach((a) => a.classList.toggle('has-new', fresh));
  syncBadge(); // the app's icon follows the chat and the news (owner only for now)
}

// ---------- actions ----------

async function withBusy(el, label, fn) {
  const old = el?.innerHTML;
  if (el) { el.disabled = true; el.innerHTML = label; }
  try { await fn(); } finally { if (el && el.isConnected) { el.disabled = false; el.innerHTML = old; } }
}

function setThemePref(p) {
  try { localStorage.setItem('mo-theme', p); } catch { /* private mode */ }
  applyTheme(p, true);
  if (isMac()) renderSidebar();
}

const actions = {
  setPalette: (el) => {
    const k = el.dataset.k;
    if (!palettes().some(([x]) => x === k) || !S?.lab) return;
    S.user.settings.palette = k;
    applyPalette();
    render();
    mutate('PUT', '/api/settings', { palette: k });
  },
  setInfo: (el) => { const t = document.getElementById(el.getAttribute('aria-controls')); if (!t) return; t.hidden = !t.hidden; el.setAttribute('aria-expanded', String(!t.hidden)); },
  theme: () => { const order = ['system', 'light', 'dark']; setThemePref(order[(order.indexOf(themePref()) + 1) % 3]); toast(`ערכת צבעים: ${THEME_LABEL[themePref()]}`); },
  setTheme: (el) => { setThemePref(el.dataset.k); render(); },
  go: (el) => { const h = el.dataset.href; closeSheet(() => { if (location.hash !== h) location.hash = h; }); },
  closeSheet: () => closeSheet(),
  openItem: (el) => {
    const x = spineMap.get(el.dataset.k);
    if (x) openSheet(itemSheet(x), el.closest('.kcard, .blk') || el.closest('.sp-row')?.querySelector('.sp-cap') || el, () => itemSheet(x));
  },
  openTask: (el) => {
    const id = el.dataset.id;
    const k = S.tasks.find((t) => t.id === id);
    if (k) openSheet(taskSheet(k), el.closest('.kcard, .sum, .fr') || null, () => { const t = S.tasks.find((y) => y.id === id); return t && taskSheet(t); });
  },
  openExam: (el) => {
    const id = el.dataset.id;
    const e = S.user.exams.find((x) => x.id === id);
    if (e) openSheet(examSheet(e), el.closest('.kcard, .exam-card') || null, () => { const x = S.user.exams.find((y) => y.id === id); return x && examSheet(x); });
  },
  deckGo: (el) => deckGo(Number(el.dataset.i)),
  syncQa: (el) => {
    if (el.classList.contains('busy')) return;
    el.classList.add('busy');
    el.querySelector('.qa-l').textContent = 'מסנכרן…';
    mutate('POST', '/api/sync', undefined, 'הסנכרון הסתיים');
  },
  openOffer: (el) => { if (offerGap) openSheet(offerSheet(), el.closest('.sp-row')); },
  openNewsSheet: (el) => {
    const n = allNews().find((x) => x.id === el.dataset.id);
    if (!n) return;
    openSheet(newsSheet(n), el.closest('.news-row, .news-item'));
    if (isUnread(n)) {
      S.user.newsRead[n.id] = true; renderChrome();
      const li = document.querySelector(`.news-item[data-id="${CSS.escape(n.id)}"]`);
      li?.classList.remove('unread'); li?.querySelector('.sr')?.remove();
      api('POST', '/api/news/read', { ids: [n.id] }).catch(() => {});
    }
  },
  taskDoneSheet: (el) => {
    const k = S.tasks.find((t) => t.id === el.dataset.id);
    closeSheet(() => mutate('PUT', `/api/tasks/${k.id}`, { done: !k.done }, k.done ? 'חזר לרשימה' : 'סומן כהושלם'));
  },
  // Signature: free time → a homework session that drops into the gap.
  startFocus: (el) => {
    const g = offerGap;
    if (!g) return;
    const start = Number(el.dataset.s);
    const f = { ref: g.sug.refId, kind: g.sug.kind, title: g.sug.title, courseId: g.sug.courseId, start, end: start + Number(el.dataset.len) * 60000 };
    saveFocus(f);
    closeSheet(() => {
      motionFlags = REDUCED() ? {} : { drop: itemKey({ ...f, _t: 'focus' }) };
      render();
      toast(`נוסף מפגש עבודה עד \u2066${fmtTime(f.end)}\u2069`);
    });
  },
  cancelFocus: () => { saveFocus(null); closeSheet(() => { render(); toast('המפגש בוטל'); }); },
  logFocus: async () => {
    const f = loadFocus();
    if (!f) return;
    const min = Math.max(1, Math.round((Math.min(now(), f.end) - f.start) / 60000));
    const close = () => new Promise((r) => closeSheet(r));
    await close();
    if (f.kind === 'exam') {
      const e = S.user.exams.find((x) => x.id === f.ref);
      if (!e) { saveFocus(null); return render(); }
      saveFocus(null);
      return mutate('PUT', `/api/exams/${e.id}`, { doneMin: (e.doneMin || 0) + min }, `נרשמו ${dur(min)}, והתכנית עודכנה`);
    }
    const k = S.tasks.find((x) => x.id === f.ref);
    if (!k) { saveFocus(null); return render(); }
    const doneMin = (k.doneMin || 0) + min;
    saveFocus(null);
    return mutate('PUT', `/api/tasks/${k.id}`, { doneMin, ...(doneMin >= k.estimateMin ? { done: true } : {}) }, doneMin >= k.estimateMin ? 'המשימה הושלמה' : `נרשמו ${dur(min)}, והתכנית עודכנה`);
  },
  adoptClass: (el) => {
    const e = spineMap.get(el.dataset.k);
    if (!e) return;
    const c = course(e.courseId);
    closeSheet(() => openClassModal({ courseId: e.courseId, title: e.title, day: new Date(e.start).getDay(), start: fmtTime(e.start), end: fmtTime(e.end), location: e.location, lecturer: c?.contacts?.[0] || '', type: /tutorial|תרגול/i.test(e.title) ? 'tutorial' : 'lecture' }));
  },
  goDay: (el) => { ui.ttDay = Number(el.dataset.d); saveUi(); location.hash = '#/timetable'; },
  wkToggle: () => toggleWeek(),
  wkPick: (el) => { toggleWeek(false); goToPage(Number(el.dataset.i)); },
  expand: (el) => {
    const li = el.closest('.tl-item, .due-item, .pday-c');
    const open = !li.classList.contains('open');
    if (li.dataset.key) { if (open) openRows.add(li.dataset.key); else openRows.delete(li.dataset.key); }
    li.classList.toggle('open', open);
    el.setAttribute('aria-expanded', String(open));
    const x = li.querySelector('.expand');
    if (open) x.removeAttribute('inert'); else x.setAttribute('inert', '');
  },
  checkTask: (el) => {
    if (el.dataset.busy) return;
    el.dataset.busy = '1';
    const on = el.getAttribute('aria-pressed') !== 'true';
    el.classList.toggle('done', on);
    el.setAttribute('aria-pressed', String(on));
    setTimeout(() => mutate('PUT', `/api/tasks/${el.dataset.id}`, { done: on }, on ? 'סומן כהושלם' : 'חזר לרשימה'), REDUCED() || !on ? 0 : 420);
  },
  retry: () => refresh(),
  openSubmit: (el) => {
    const k = S.tasks.find((t) => t.id === el.dataset.id);
    if (!k) return;
    Object.assign(subUi, { id: k.id, data: null, err: '', files: [], keep: new Set(), text: null, accept: false, busy: '' });
    openSheet(submitSheet(k), null, () => submitSheet(k));
    subLoad();
  },
  subPick: () => $('#subPick')?.click(),
  subKeep: (el) => { const n = el.dataset.name; if (subUi.keep.has(n)) subUi.keep.delete(n); else subUi.keep.add(n); subPaint(); },
  subDrop: (el) => { subUi.files.splice(Number(el.dataset.i), 1); subPaint(); },
  subSend: (el) => subSend(!!el.dataset.final),
  pracMore: () => { pracAllShown = !pracAllShown; render(); },
  pracFold: () => { ui.pracFold = !ui.pracFold; saveUi(); render(); },
  pracOpen: (el) => { const x = (S.practice || []).find((y) => y.id === el.dataset.id); if (x) openSheet(pracSheet(x), el.closest('.fr'), () => { const y = (S.practice || []).find((z) => z.id === x.id); return y && pracSheet(y); }); },
  pracDone: (el) => { const x = (S.practice || []).find((y) => y.id === el.dataset.id); if (x) closeSheet(() => mutate('PUT', `/api/tasks/${x.id}`, { done: !x.done }, x.done ? 'חזר לרשימה' : 'סומן כהושלם')); },
  pracAll: (el) => {
    const c = Number(el.dataset.cid);
    const ids = (S.practice || []).filter((x) => x.courseId === c && !x.done).map((x) => x.id);
    if (ids.length) closeSheet(() => mutate('POST', '/api/practice/done', { ids, done: true }, ids.length === 1 ? 'סומן כבוצע' : `${ids.length} תרגילים סומנו כבוצעו`));
  },
  pickDay: (el) => { ui.ttDay = Number(el.dataset.d); goToPage(Number(el.dataset.i)); },
  logout: async () => { await fetch('/api/logout', { method: 'POST' }); S = null; forgetLastState(); showLogin(); },
  avatarPick: (el) => el.parentElement.querySelector('input[type=file]')?.click(),
  avatarReset: async () => {
    try { S = await api('DELETE', '/api/me/avatar'); render(); openProfile(); toast('הדמות חזרה'); } catch (e) { toast(e.message, true); }
  },
  pushOn: () => pushEnable(),
  pushOff: () => pushDisable(),
  pushTest: async () => {
    try { const r = await api('POST', '/api/push/test'); toast(r.sent ? 'נשלחה התראת בדיקה' : 'ההתראה לא נשלחה. אפשר לכבות ולהפעיל שוב.', !r.sent); } catch (e) { toast(e.message, true); }
  },
  claudeMake: (el) => {
    const make = async () => {
      try {
        const { link, createdAt, lastUsedAt, ...st } = await api('POST', '/api/claude');
        S = st; await render();
        claudeLinkModal(link);
      } catch (e) { toast(e.message, true); }
    };
    if (!el.dataset.again) return make();
    openModal({ title: 'קישור חדש ל־Claude', skin: 'indigo', body: '<p>הקישור הקודם יפסיק לעבוד, וצריך יהיה להדביק את החדש ב־Claude במקומו.</p>', submit: 'יצירת קישור חדש', onSubmit: () => { setTimeout(make, 0); } });
  },
  claudeCopy: async () => {
    try {
      const { link } = await api('GET', '/api/claude');
      if (link) claudeLinkModal(link); else toast('אין קישור פעיל.', true);
    } catch (e) { toast(e.message, true); }
  },
  claudeCopyNow: async () => {
    const inp = $('#claudeLink');
    if (!inp) return;
    try { await navigator.clipboard.writeText(inp.value); toast('הקישור הועתק'); } catch { inp.select(); toast('אפשר לסמן את הקישור ולהעתיק.', true); }
  },
  claudeOff: () => openModal({
    title: 'ביטול הקישור ל־Claude', skin: 'ember', body: '<p>Claude לא יוכל יותר לקרוא את הנתונים שלך. אפשר ליצור קישור חדש מתי שרוצים.</p>',
    submit: 'ביטול הקישור', onSubmit: () => { mutate('DELETE', '/api/claude', undefined, 'הקישור בוטל'); },
  }),
  profile: () => openProfile(),
  whatsNewShow: () => openSheet(wnSheet()),
  introShow: () => introOpen(),
  useDeviceTz: () => mutate('PUT', '/api/settings', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone }, 'אזור הזמן עודכן'),
  demo: (el) => withBusy(el, 'טוען…', async () => {
    try { const st = await api('POST', '/api/connect', { demo: true }); if (st && st.plan) S = st; }
    catch (e) { return toast(e.message || SIGNIN_ERR.nodemo, true); }
    document.body.classList.remove('locked');
    await refresh();
    location.hash = '#/today';
  }),
  goSignin: () => showLogin(),
  guideStep: (el) => { guidePlay(false); guideGo(Number(el.dataset.i)); }, // tapping a step shows it and stops the autoplay
  guideToggle: () => guidePlay($('#signinGuide')?.dataset.play !== '1'),
  sync: (el) => withBusy(el, 'מסנכרן…', () => mutate('POST', '/api/sync', undefined, 'הסנכרון הסתיים')),
  disconnect: () => openModal({ title: 'לנתק את Moodle?', skin: 'graphite', body: '<p>הקורסים, המועדים וההודעות שסונכרנו יימחקו מהאפליקציה. המערכת, המבחנים, הסיכומים והקבצים שלך נשמרים.</p>', submit: 'ניתוק', onSubmit: () => { mutate('POST', '/api/disconnect', undefined, 'נותק'); } }),
  launchLink: () => { window.open(TAU_LAUNCH(), '_blank', 'noopener'); },
  week: (el) => { const d = Number(el.dataset.d); ui.weekOffset = d === 0 ? 0 : ui.weekOffset + d; render(); },
  addClass: () => openClassModal(null),
  editClass: (el) => { const e = S.user.timetable.find((t) => t.id === el.dataset.id); closeSheet(() => openClassModal(e)); },
  openEvent: (el) => {
    const e = weekEvents[Number(el.dataset.i)];
    if (!e) return;
    if (e._t === 'timetable') return openClassModal(S.user.timetable.find((t) => t.id === e.entryId));
    const c = course(e.courseId);
    if (e._t === 'moodle') {
      return openModal({
        title: e.title, skin: 'indigo',
        body: `<div class="detail" style="margin:0"><dl><dt>קורס</dt><dd dir="auto">${esc(c?.fullname || '')}</dd><dt>מתי</dt><dd>${fmtLongDay(e.start)}, ${trMs(e.start, e.end)}</dd>${e.location ? `<dt>מיקום</dt><dd dir="auto">${esc(e.location)}</dd>` : ''}${c?.contacts?.length ? `<dt>מרצה</dt><dd dir="auto">${esc(c.contacts.join(', '))}</dd>` : ''}</dl><div class="small muted">מהיומן של Moodle.</div></div>`,
        submit: 'הוספה כשיעור קבוע',
        onSubmit: () => { setTimeout(() => openClassModal({ courseId: e.courseId, title: e.title, day: new Date(e.start).getDay(), start: fmtTime(e.start), end: fmtTime(e.end), location: e.location, lecturer: c?.contacts?.[0] || '', type: /tutorial|תרגול/i.test(e.title) ? 'tutorial' : 'lecture' }), 0); },
      });
    }
    return openModal({
      title: e.title, skin: 'lagoon',
      body: `<div class="detail" style="margin:0"><dl><dt>קורס</dt><dd dir="auto">${esc(c?.fullname || '')}</dd><dt>סוג</dt><dd>${KIND_LABEL[e.kind]}</dd><dt>מתי</dt><dd>${fmtLongDay(e.start)}, ${trMs(e.start, e.end)}</dd></dl>
        <div class="small muted">זמן לימוד שתוכנן אוטומטית. הוא זז כשמועדים או שעות פנויות משתנים. <a href="#/planner" data-modal="cancel">לתכנית ←</a></div></div>`,
    });
  },
  importClasses: () => {
    const sug = S.timetableSuggestions;
    openModal({
      title: 'הוספת שיעורים מ־Moodle', skin: 'indigo',
      wide: true,
      body: `<p class="small muted" style="margin-bottom:8px">השיעורים האלה חוזרים כל שבוע ביומן של Moodle. אפשר להוריד את הסימון ממה שלא רלוונטי ולערוך פרטים אחר כך.</p>
        <div class="list">${sug.map((s, i) => `<label class="item" style="cursor:pointer;${cstyle(s.courseId)}"><input type="checkbox" name="s${i}" checked style="margin-top:4px;width:20px;height:20px"><div class="grow"><div class="title" dir="auto">${tx(s.title)}</div>
        <div class="meta">${courseChip(s.courseId)}<span>${DAYS[s.day]} ${tr(s.start, s.end)}</span>${s.location ? `<span class="m">${IC.pin}<span dir="auto">${esc(s.location)}</span></span>` : ''}${s.lecturer ? `<span class="m">${IC.person}<span dir="auto">${esc(s.lecturer)}</span></span>` : ''}</div></div></label>`).join('')}</div>`,
      submit: 'הוספת המסומנים',
      onSubmit: (d) => {
        const items = sug.filter((_, i) => d[`s${i}`]).map(({ occurrences, fromMoodle, ...rest }) => rest);
        mutate('POST', '/api/timetable/import', { items }, `נוספו ${items.length} שיעורים`);
      },
    });
  },
  // The משוב circle: friends write to the person who runs the app; that person goes to what was written.
  recordings: (el) => openSheet(recSheet(), el, recSheet),
  macRelaunch: () => { try { window.webkit.messageHandlers.moMac.postMessage('relaunch'); } catch { toast('אפשר לסגור ולפתוח את האפליקציה מחדש.'); } },
  feedback: () => {
    if (S.isOwner) { ui.newsSource = 'feedback'; ui.newsCourse = 'all'; ui.newsUnread = false; saveUi(); if (currentRoute() === 'news') render(); else location.hash = '#/news'; return; }
    openModal({
      title: 'משוב ורעיונות', skin: 'indigo', submit: 'שליחה',
      body: `<div class="form"><label class="field">מה כדאי לשפר, להוסיף או לתקן?<textarea name="text" class="fb-text" rows="6" maxlength="2000" dir="auto" required placeholder="רעיון, באג, משהו שמציק…"></textarea></label>
        <p class="hint">המשוב נשלח, עם השם שלך, רק למי שמנהל את האפליקציה.</p></div>`,
      onSubmit: async (d, form) => {
        const text = String(d.text || '').trim();
        if (!text) { toast('כדאי לכתוב משהו לפני השליחה.', true); return false; }
        const btn = form.querySelector('.btn.primary');
        btn.disabled = true;
        try { await api('POST', '/api/feedback', { text }); toast('תודה! המשוב נשלח.'); } catch (e) { btn.disabled = false; toast(e.message, true); return false; }
      },
    });
  },
  fbDelete: (el) => {
    const id = el.dataset.id;
    openModal({ title: 'למחוק את המשוב?', skin: 'graphite', body: '<p>המשוב יימחק לגמרי. אי אפשר לבטל את זה.</p>', submit: 'מחיקה', onSubmit: async () => {
      try { await api('DELETE', `/api/feedback/${id}`); fbItems = fbItems.filter((f) => f.id !== id); closeSheet(); render(); toast('המשוב נמחק'); } catch (e) { toast(e.message, true); }
    } });
  },
  addTask: () => openModal({ title: 'הוספת משימה', skin: 'lagoon', body: taskForm({}, { pin: false }), onSubmit: (d) => { const p = taskPayload(d); if (!p) return false; mutate('POST', '/api/tasks', p, p.pin ? 'המשימה נוספה ונעוצה בעדיפות' : p.due ? 'המשימה נוספה לתכנית' : 'המשימה נוספה, בלי מועד'); } }),
  addPrio: () => openModal({ title: 'משימה בעדיפות', skin: 'lagoon', body: taskForm({}, { pin: true }), onSubmit: (d) => { const p = taskPayload(d); if (!p) return false; mutate('POST', '/api/tasks', p, p.pin ? 'נעוץ בעדיפות' : 'המשימה נוספה'); } }),
  crsInfo: async (el) => {
    const c = course(el.dataset.id);
    if (!c) return;
    const id = String(c.id);
    const spec = () => crsInfoSheet(course(id) || c);
    const st = crsInfoCache.get(id);
    if (!st?.data || el.dataset.retry) crsInfoCache.set(id, { loading: true });
    if (el.dataset.retry) refreshSheet(); else openSheet(spec(), el.closest('.crs') || el, spec);
    if (crsInfoCache.get(id).data) return;
    try { crsInfoCache.set(id, { data: await api('GET', `/api/courses/${encodeURIComponent(id)}/info`) }); }
    catch (e) { crsInfoCache.set(id, { error: e.message || 'לא הצלחנו לטעון את המידע על הקורס.' }); }
    refreshSheet();
  },
  syMore: (el) => { el.previousElementSibling?.classList.remove('clamp'); el.remove(); },
  // An official exam date from the course's (i) into the person's own exams (מועד ב׳ and later: no prep planned).
  addOfficialExam: (el) => {
    const c = course(el.dataset.cid);
    const at = Number(el.dataset.at);
    if (!c || !Number.isFinite(at)) return;
    const moed = el.dataset.moed;
    mutate('POST', '/api/exams', { courseId: c.id, title: `${c.fullname} · ${MOED[moed] || `מועד ${moed}`}`, date: at, prepHours: moed === 'א' ? 10 : 0, doneMin: 0 }, 'נוסף למבחנים שלך').then(() => refreshSheet());
  },
  pinTask: (el) => {
    const k = S.tasks.find((t) => t.id === el.dataset.id);
    if (k) closeSheet(() => mutate('PUT', `/api/tasks/${k.id}`, { pinned: !k.pinned }, k.pinned ? 'הוצא מהעדיפות' : 'נעוץ בעדיפות, למעלה במסך היום'));
  },
  editTask: async (el) => {
    const t = S.tasks.find((x) => x.id === el.dataset.id);
    await new Promise((r) => closeSheet(r));
    openModal({
      title: 'עריכת משימה', skin: 'lagoon', body: taskForm(t),
      onSubmit: (d) => { const p = taskPayload(d); if (!p) return false; mutate('PUT', `/api/tasks/${t.id}`, p, 'נשמר'); },
      danger: { label: 'מחיקה', onClick: () => mutate('DELETE', `/api/tasks/${t.id}`, undefined, 'המשימה נמחקה') },
    });
  },
  // A Moodle item's due date, set or moved by the person (lab reports come without one). Moodle's own date stays the
  // default: "back to Moodle's date" drops the change, and a new date in Moodle replaces it (docs/planner.md "Own due dates").
  editDue: async (el) => {
    const t = S.tasks.find((x) => x.id === el.dataset.id);
    if (!t) return;
    await new Promise((r) => closeSheet(r));
    const fromMoodle = t.moodleDue ? `${fmtLongDay(t.moodleDue)}, ${fmtTime(t.moodleDue)}` : 'אין מועד הגשה';
    openModal({
      title: t.due ? 'שינוי מועד ההגשה' : 'קביעת מועד הגשה', skin: 'lagoon', submit: 'שמירה',
      body: `<div class="form"><p class="hint" dir="auto">${tx(t.title)}</p>
        <label class="field">מועד ההגשה<input type="datetime-local" name="due" value="${toInput(t.due || addDays(sod(now()), 7) + 23 * 3600_000 + 59 * 60000)}" required></label>
        <p class="hint">ב־Moodle: ${esc(fromMoodle)}. אם המועד ישתנה ב־Moodle, המועד החדש משם יחליף את מה שקבעת.</p></div>`,
      onSubmit: (d) => {
        const due = d.due ? new Date(d.due).getTime() : NaN;
        if (!Number.isFinite(due)) { toast('צריך לבחור תאריך ושעה.', true); return false; }
        mutate('PUT', `/api/tasks/${t.id}`, { due }, 'המועד נשמר, והתכנית עודכנה');
      },
      ...(t.dueEdited ? { danger: { label: 'חזרה למועד מ־Moodle', onClick: () => mutate('PUT', `/api/tasks/${t.id}`, { resetDue: true }, 'חזר למועד מ־Moodle') } } : {}),
    });
  },
  ttSlot: (el, ev) => {
    if (ev.target.closest('.blk') || !Number.isFinite(ev.clientY)) return;
    const d = Number(el.dataset.d);
    const y = ev.clientY - el.getBoundingClientRect().top;
    const slot = freeSlotAt(d, d + (Number(el.dataset.h0) * 60 + y / BLK_PX) * 60000);
    if (!slot) { toast('אין כאן זמן פנוי.'); return; }
    ttSlotNow = { ...slot, len: slotDefaultLen(slot), weekly: false };
    haptic();
    const ghost = slotGhost(el, d, ttSlotNow);
    openSheet(slotSheet(ttSlotNow), null);
    slotReveal(ghost);
  },
  // From a library room's card: the panel for the room's hours (what is still free in them).
  libStudy: (el) => {
    const blk = (S.library?.blocks || []).find((x) => x.bookingId === el.dataset.id);
    if (!blk) return;
    const d = sod(blk.start);
    if (!ttDayItems.has(d)) ttDayItems.set(d, dayItems(d, []));
    const f = freeSlotAt(d, Math.max(blk.start, now()));
    const slot = f && { start: f.start, end: Math.min(f.end, blk.end) };
    if (!slot || slot.end - slot.start < 15 * 60000) { toast('אין זמן פנוי בחדר הזה.'); return; }
    openSlot(d, slot); // replaces the open card (closing first would let its close event empty the new one)
  },
  // A free window on the Mac week (owner, 2026-12-02): the same panel as the phone's tap, at the half hour clicked.
  wkSlot: (el, ev) => {
    const slot = wkSlotAt(el, ev && ev.detail ? ev.clientY : NaN);
    if (!slot) { toast('אין כאן זמן פנוי.'); return; }
    openSlot(Number(el.dataset.d), slot, el);
  },
  slotLen: (el) => { if (!ttSlotNow) return; ttSlotNow.len = Number(el.dataset.min); slotLenChanged(); },
  slotPick: (el) => {
    const slot = ttSlotNow;
    if (!slot) return;
    const len = slot.len;
    const k = el.dataset.kind === 'task' ? S.tasks.find((t) => t.id === el.dataset.id) : null;
    const e = el.dataset.kind === 'exam' ? (S.user.exams || []).find((x) => String(x.id) === el.dataset.id) : null;
    if (!k && !e) return;
    const body = { title: k ? (k.title) : `הכנה ל${e.title || cname(e.courseId) || 'מבחן'}`, courseId: (k || e).courseId ?? null, start: slot.start, end: slot.start + len * 60000,
      refId: String((k || e).id), kind: k ? 'task' : 'exam', weekly: !!slot.weekly };
    closeSheet(() => mutate('POST', '/api/dayPlans', body, `נוסף ל${dayWord(slot.start)} ב־\u2066${fmtTime(slot.start)}\u2069`));
  },
  slotOther: () => {
    const slot = ttSlotNow;
    if (!slot) return;
    closeSheet(() => openModal({ title: 'הוספה ללו״ז', skin: 'indigo', body: mineForm({ start: slot.start, end: slot.start + slot.len * 60000, weekly: slot.weekly }), submit: 'הוספה',
      onSubmit: (d) => { const p = minePayload(d); if (!p) return false; mutate('POST', '/api/dayPlans', p, `נוסף ל${dayWord(p.start)}`); } }));
  },
  addMine: () => openModal({ title: 'הוספה ללו״ז', skin: 'indigo', body: mineForm(), submit: 'הוספה',
    onSubmit: (d) => { const p = minePayload(d); if (!p) return false; mutate('POST', '/api/dayPlans', p, p.start < addDays(sod(now()), 1) && p.start >= sod(now()) ? 'נוסף ללו״ז של היום' : `נוסף ל${dayWord(p.start)}`); } }),
  editMine: (el) => {
    const p = (S.user.dayPlans || []).find((x) => x.id === el.dataset.id);
    if (!p) return;
    const occ = el.dataset.occ;
    closeSheet(() => openModal({ title: 'עריכה', skin: 'indigo', body: mineForm(p),
      onSubmit: (d) => { const b = minePayload(d); if (!b) return false; mutate('PUT', `/api/dayPlans/${p.id}`, b, 'נשמר'); },
      // a weekly item asks which weeks (after this dialog has closed itself)
      danger: { label: 'מחיקה', onClick: () => (p.weekly && occ ? setTimeout(() => askWeeks(p, occ), 0) : mutate('DELETE', `/api/dayPlans/${p.id}`, undefined, 'נמחק מהלו״ז')) } }));
  },
  mineDone: (el) => {
    const p = (S.user.dayPlans || []).find((x) => x.id === el.dataset.id);
    if (!p) return;
    const occ = el.dataset.occ;
    const was = occ ? (p.doneOn || []).includes(occ) : !!p.done;
    closeSheet(() => mutate('PUT', `/api/dayPlans/${p.id}`, occ ? { occ, done: !was } : { done: !was }, was ? 'הוחזר' : 'סומן כבוצע'));
  },
  // A session placed for a homework or an exam: log its minutes there, and mark this one (this week) done.
  mineLog: (el) => {
    const d = { ...el.dataset };
    closeSheet(async () => {
      await actions.didSession({ dataset: { ref: d.ref, kind: d.kind, min: d.min } });
      mutate('PUT', `/api/dayPlans/${d.id}`, d.occ ? { occ: d.occ, done: true } : { done: true });
    });
  },
  delMine: (el) => {
    const { id, occ } = el.dataset;
    const p = (S.user.dayPlans || []).find((x) => x.id === id);
    if (!p?.weekly || !occ) return closeSheet(() => mutate('DELETE', `/api/dayPlans/${id}`, undefined, 'נמחק מהלו״ז'));
    closeSheet(() => askWeeks(p, occ));
  },
  gmailSync: (el) => withBusy(el, 'בודק…', () => mutate('POST', '/api/gmail/sync', undefined, 'הדואר עודכן')),
  gmailDisconnect: () => openModal({
    title: 'לנתק את Gmail?', skin: 'graphite', submit: 'ניתוק',
    body: '<p class="sch-confirm">המיילים ייעלמו מההודעות וההרשאה תבוטל ב־Google. אפשר לחבר שוב בכל רגע.</p>',
    onSubmit: () => { mutate('POST', '/api/gmail/disconnect', undefined, 'Gmail נותק'); },
  }),
  hideTask: (el) => closeSheet(() => mutate('PUT', `/api/tasks/${el.dataset.id}`, { hidden: true }, 'לא יתוכנן זמן לזה. המועד נשאר ברשימה.')),
  unhideTask: (el) => closeSheet(() => mutate('PUT', `/api/tasks/${el.dataset.id}`, { hidden: false }, 'חזר לתכנית')),
  didSession: (el) => {
    if (sheetEl.open) { const d = { ...el.dataset }; return closeSheet(() => actions.didSession({ dataset: d })); }
    const min = Number(el.dataset.min);
    if (el.dataset.kind === 'exam') {
      const e = S.user.exams.find((x) => x.id === el.dataset.ref);
      return mutate('PUT', `/api/exams/${e.id}`, { doneMin: (e.doneMin || 0) + min }, 'נרשם, והתכנית עודכנה');
    }
    const t = S.tasks.find((x) => x.id === el.dataset.ref);
    const doneMin = (t.doneMin || 0) + min;
    return mutate('PUT', `/api/tasks/${t.id}`, { doneMin, ...(doneMin >= t.estimateMin ? { done: true } : {}) }, doneMin >= t.estimateMin ? 'המשימה הושלמה' : 'נרשם, והתכנית עודכנה');
  },
  addExam: () => openExamModal(null),
  editExam: (el) => { const e = S.user.exams.find((x) => x.id === el.dataset.id); closeSheet(() => openExamModal(e)); },
  acceptExam: (el) => {
    const x = S.examSuggestions.find((s) => String(s.moodleEventId) === el.dataset.ev);
    openExamModal({ ...x, id: undefined, prepHours: 12 }, { moodleEventId: x.moodleEventId, durationMin: x.durationMin });
  },
  dismissExam: (el) => mutate('POST', '/api/exams/dismiss', { moodleEventId: Number(el.dataset.ev) }),
  pickCourse: (el) => { ui.course = Number(el.dataset.id); ui.starredOnly = false; ui.matSearch = ''; saveUi(); render(); },
  starredOnly: () => { ui.starredOnly = !ui.starredOnly; saveUi(); render(); },
  matPane: (el) => { ui.matPane = el.dataset.k; saveUi(); render(); },
  matClear: () => { ui.starredOnly = false; ui.matSearch = ''; saveUi(); render(); },
  notesMode: async (el) => { await flushNotes(); ui.notesPreview = el.dataset.p === '1'; saveUi(); render(); },
  star: async (el) => {
    const key = el.dataset.key;
    const on = !S.user.starred[key];
    if (on) S.user.starred[key] = true; else delete S.user.starred[key];
    render();
    api('POST', '/api/star', { key, starred: on }).catch((e) => toast(e.message, true));
  },
  openFile: (el, ev) => {
    if (ev?.metaKey || ev?.ctrlKey) { window.open(el.getAttribute('href'), '_blank', 'noopener'); return; }
    openViewer({ src: el.dataset.src, name: el.dataset.name, mime: el.dataset.mime });
  },
  dlFile: async (el) => {
    el.classList.add('busy');
    try { await downloadFromUrl(el.dataset.src, el.dataset.name); } catch (e) { toast(`ההורדה נכשלה: ${e.message}`, true); } finally { el.classList.remove('busy'); }
  },
  delUpload: (el) => mutate('DELETE', `/api/uploads/${ui.course}/${el.dataset.id}`, undefined, 'הקובץ נמחק'),
  dlSection: (el) => downloadSection(el),
  lqPick: (el) => {
    const k = el.dataset.k; const f = lqFind(k); if (!f) return;
    const s = lqState(k); const i = Number(el.dataset.i);
    if (learnHas(k)) return; // solved: the right answer is shown, nothing more to pick
    s.picks = [...s.picks.filter((x) => x !== i), i];
    if (f.q.opts[i]?.ok && !learnHas(k)) { learnMark([k]); haptic(); }
    lqRepaint(k);
  },
  lqCheck: (el) => {
    const k = el.dataset.k; const f = lqFind(k); if (!f) return;
    const s = lqState(k);
    const box = document.querySelector(`.lq[data-k="${CSS.escape(k)}"]`);
    s.last = box?.querySelector('[data-lq]')?.value ?? s.last;
    s.lastA = box?.querySelector('[data-lqa]')?.value ?? s.lastA;
    if (!String(s.last).trim()) return;
    const r = checkAnswer(f.q, s.last, s.lastA, f.course);
    if (r.ok) { s.msg = 'ok'; if (!learnHas(k)) { learnMark([k]); haptic(); } }
    else { s.tries = (s.tries || 0) + (r.why ? 0 : 1); s.msg = LQ_WHY[r.why] || (learnHas(k) ? 'התשובה הזו לא נכונה. השאלה נשארת מסומנת כפתורה, כי כבר פתרת אותה.' : s.tries >= 2 ? 'עדיין לא. כדאי לקחת רמז, ואפשר גם לראות את הפתרון.' : 'לא בדיוק. אפשר לנסות שוב או לקחת רמז.'); }
    lqRepaint(k);
    if (r.ok) return;
    document.querySelector(`.lq[data-k="${CSS.escape(k)}"] [data-lq]`)?.focus({ preventScroll: true });
  },
  lrnJump: (el) => { const t = document.getElementById(el.dataset.to); t?.scrollIntoView({ behavior: REDUCED() ? 'auto' : 'smooth', block: 'start' }); },
  lrnNextQ: () => {
    const all = [...document.querySelectorAll('.lrn .lq:not(.solved)')];
    if (!all.length) return;
    const y = window.innerHeight * 0.3;
    const q = all.find((x) => x.getBoundingClientRect().top > y) || all[0];
    for (let d = q.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true;
    q.scrollIntoView({ behavior: REDUCED() ? 'auto' : 'smooth', block: 'center' });
    q.classList.remove('flash'); void q.offsetWidth; q.classList.add('flash');
    setTimeout(() => q.querySelector('.lq-in')?.focus({ preventScroll: true }), 450);
  },
  lqHint: (el) => { lqState(el.dataset.k).hints++; lqRepaint(el.dataset.k); },
  lqSol: (el) => { lqState(el.dataset.k).sol = true; lqRepaint(el.dataset.k); },
  lqSelf: (el) => { const k = el.dataset.k; learnMark([k], !learnHas(k)); lqState(k).sol = true; lqRepaint(k); },
  lrnDone: (el) => {
    const k = el.dataset.k; const on = !learnHas(k);
    learnMark([k], on);
    const d = el.closest('details.lrn-stage');
    if (d) {
      d.classList.toggle('done', on);
      el.classList.toggle('primary', !on); el.textContent = on ? 'סומן שהבנתי ✓' : 'הבנתי ✓';
      const sum = d.querySelector('summary'); sum.querySelector('.lrn-done')?.remove(); if (on) sum.insertAdjacentHTML('beforeend', '<span class="lrn-done">✓</span>');
      if (on) { haptic(); const next = d.nextElementSibling; d.open = false; if (next?.matches('details.lrn-stage')) { next.open = true; next.scrollIntoView({ behavior: REDUCED() ? 'auto' : 'smooth', block: 'start' }); } }
    }
  },
  qaReset: async () => { await qaSave({ order: QA_ITEMS.map((x) => x.k), hidden: [] }); render(); toast('העיגולים חזרו לברירת המחדל'); },
  sbFold: (el) => {
    ui.sbOpen = !ui.sbOpen; saveUi();
    el.closest('.sb-foot').classList.toggle('open', ui.sbOpen);
    $('#sbMore').inert = !ui.sbOpen;
    el.setAttribute('aria-expanded', String(ui.sbOpen));
    el.setAttribute('aria-label', SB_FOLD_L[ui.sbOpen]); el.title = SB_FOLD_L[ui.sbOpen];
  },
  // The circles under the cards: one row that scrolls sideways (folded), or all of them in rows (open). Animated height.
  qaFold: (el) => {
    const nav = $('#qaNav');
    if (!nav) return;
    const h0 = nav.offsetHeight;
    ui.qaOpen = !ui.qaOpen; saveUi();
    nav.classList.toggle('open', ui.qaOpen);
    if (!ui.qaOpen) nav.scrollLeft = 0;
    el.setAttribute('aria-expanded', String(ui.qaOpen));
    el.setAttribute('aria-label', ui.qaOpen ? 'קיפול העיגולים לשורה אחת' : 'פתיחת כל העיגולים');
    haptic();
    if (!REDUCED()) nav.animate([{ height: `${h0}px` }, { height: `${nav.offsetHeight}px` }], { duration: 320, easing: 'cubic-bezier(.32,.72,0,1)' });
  },
  sumsRetry: (el) => sumsLoad(el.dataset.cid, true),
  sumDel: (el) => {
    const { cid, id } = el.dataset;
    const x = sumsCache.get(String(cid))?.list?.find((y) => y.id === id);
    openModal({ title: 'למחוק את הסיכום?', skin: 'graphite', submit: 'מחיקה', body: `<p>״<span dir="auto">${esc(x?.title || '')}</span>״ יימחק אצל כל מי שבקורס.</p>`,
      onSubmit: async () => {
        try { await api('DELETE', `/api/courses/${cid}/sums/${id}`); const st = sumsCache.get(String(cid)); if (st?.list) st.list = st.list.filter((y) => y.id !== id); sumsPaint(cid); toast('הסיכום נמחק'); }
        catch (e) { toast(e.message, true); return false; }
      } });
  },
  convNew: () => openPeople(false),
  inboxRetry: () => { inbox.err = ''; inboxPaint(); inboxLoad(); },
  pplGroup: () => { inbox.group = true; inbox.pick = new Set(); peopleRefresh(); },
  pplPick: (el) => {
    const uid = el.dataset.uid;
    if (!inbox.adding && !inbox.group) { convOpenWith([uid]); return; } // one person: straight into the chat
    if (inbox.pick.has(uid)) inbox.pick.delete(uid); else inbox.pick.add(uid);
    peopleRefresh();
  },
  pplDone: async () => {
    const members = [...inbox.pick];
    if (!members.length) return;
    if (!inbox.adding) { await convOpenWith(members, String(inbox.gname || '').trim() || null); return; }
    try {
      const d = await api('PUT', `/api/convos/${chat.room}`, { add: members });
      chat.convo = d.convo;
      closeSheet(() => { chatHeadPaint(); $('#tbTitle').textContent = chatRoomTitle(); toast(members.length === 1 ? 'נוסף לשיחה' : `נוספו ${members.length} אנשים`); });
    } catch (e) { toast(e.message, true); }
  },
  convMenu: () => {
    const c = chat.convo;
    if (!c) return;
    openSheet(sheetFrame({
      skin: 'indigo', glyph: convOthers(c).length === 1 && !c.title ? CHAT_IC.tab : CHAT_IC.group, kind: 'השיחה',
      title: esc(convName(c)), sub: `${c.members.length} משתתפים`,
      body: `<ul class="group ppl-list">${c.members.map((m) => `<li><span class="g-row">${chatAvatar({ uid: m.uid, name: m.name })}<span class="g-main"><span class="g-title" dir="auto">${esc(m.me ? `${m.name} (את/ה)` : m.name)}</span></span></span></li>`).join('')}</ul>`,
      actions: `<button type="button" class="btn wide" data-action="convAdd">הוספת אנשים</button>
        <button type="button" class="btn wide" data-action="convRename">${c.title ? 'שינוי השם' : 'מתן שם לשיחה'}</button>
        <button type="button" class="btn danger wide" data-action="convLeave">יציאה מהשיחה</button>`,
    }), null);
  },
  convAdd: () => closeSheet(() => openPeople(true)),
  convRename: () => {
    const c = chat.convo;
    closeSheet(() => openModal({ title: 'שם לשיחה', skin: 'indigo', submit: 'שמירה',
      body: `<div class="form"><label class="field">שם<input type="text" name="title" value="${esc(c.title || '')}" maxlength="60" dir="auto" placeholder="${esc(convName(c))}"></label><p class="hint">בלי שם, השיחה נקראת לפי מי שבה.</p></div>`,
      onSubmit: async (d) => {
        try { const r = await api('PUT', `/api/convos/${c.id}`, { title: String(d.title || '').trim() || null }); chat.convo = r.convo; chatHeadPaint(); $('#tbTitle').textContent = chatRoomTitle(); }
        catch (e) { toast(e.message, true); return false; }
      } }));
  },
  convLeave: () => {
    const c = chat.convo;
    closeSheet(() => openModal({ title: 'לצאת מהשיחה?', skin: 'graphite', submit: 'יציאה',
      body: `<p>${c.members.length > 1 ? 'השיחה תיעלם מהרשימה שלך, ושאר המשתתפים ימשיכו בה.' : 'את/ה האחרון/ה בשיחה: היא תימחק עם כל ההודעות.'}</p>`,
      onSubmit: async () => {
        try { await api('DELETE', `/api/convos/${c.id}`); inbox.list = inbox.list.filter((x) => x.id !== c.id); location.hash = '#/social'; toast('יצאת מהשיחה'); }
        catch (e) { toast(e.message, true); return false; }
      } }));
  },
  pgToggle: (el) => {
    const { cid, tid } = el.dataset;
    const l = pgList(cid).map((x) => (x.id === tid ? { ...x, done: !x.done } : x));
    pgSet(cid, l);
    const done = l.find((x) => x.id === tid)?.done;
    if (done) haptic();
    pgSave(cid);
    render();
  },
  pgAdd: (el) => pgAddTopic(el.dataset.cid, document.querySelector(`[data-pg-add="${CSS.escape(el.dataset.cid)}"]`)),
  pgDel: (el) => { const { cid, tid } = el.dataset; pgSet(cid, pgList(cid).filter((x) => x.id !== tid)); pgSave(cid); render(); },
  pgEdit: (el) => { ui.pgEdit = ui.pgEdit === el.dataset.cid ? null : el.dataset.cid; render(); },
  pgClear: (el) => { const { cid } = el.dataset; pgSet(cid, []); ui.pgEdit = null; pgSave(cid); render(); toast('הרשימה נוקתה'); },
  pgLoad: async (el) => {
    const { cid } = el.dataset;
    if (pgBusy.has(cid)) return;
    pgBusy.add(cid); render();
    try {
      const r = await api('GET', `/api/courses/${cid}/topics`);
      if (!r.topics?.length) { toast('לא נמצאה רשימת נושאים בסילבוס או ב־Moodle. אפשר להוסיף נושאים בעצמך.'); return; }
      if (!pgList(cid).length) { pgSet(cid, r.topics.map((t) => ({ id: pgId(), t, done: false }))); pgSave(cid); }
      toast(r.from === 'syllabus' ? `נטענו ${r.topics.length} נושאים מהסילבוס` : `נטענו ${r.topics.length} נושאים מ־Moodle`);
    } catch (e) { toast(e.message, true); } finally { pgBusy.delete(cid); render(); }
  },
  newsSource: (el) => { ui.newsSource = el.dataset.k; saveUi(); render(); },
  readAll: () => {
    const ids = allNews().filter(isUnread).map((n) => n.id);
    ids.forEach((i) => { S.user.newsRead[i] = true; });
    render();
    api('POST', '/api/news/read', { ids }).then(() => toast('קראת הכול')).catch((e) => toast(e.message, true));
  },
};

const changes = {
  subFiles: (el) => {
    const max = subUi.data?.rules?.maxFiles || 1;
    const picked = [...(el.files || [])];
    el.value = '';
    if (!picked.length) return;
    if (max === 1) { subUi.files = picked.slice(0, 1); subUi.keep = new Set(); } // one file: the new one replaces the old
    else subUi.files.push(...picked);
    subPaint();
  },
  subAccept: (el) => { subUi.accept = el.checked; subPaint(); },
  avatarFile: (el) => avatarUpload(el),
  learnLink: async (el) => {
    const cid = el.dataset.cid;
    const map = { ...(S.user.settings.learnMap || {}), [cid]: el.value };
    S.user.settings.learnMap = map;
    // the topics follow the material: forget the earlier replacement so the next sync takes the new course's topics
    S.user.settings.pgLearn = (S.user.settings.pgLearn || []).filter((x) => x !== String(cid));
    await api('PUT', '/api/settings', { learnMap: map, pgLearn: S.user.settings.pgLearn }).catch((e) => toast(e.message, true));
    pgAutoFill.learned = false; pgTried.delete(String(cid));
    await pgAutoFill();
    render();
    toast(el.value === 'none' ? 'הקורס לא מקושר לחומר לימוד' : 'הקורס קושר לחומר הלימוד');
  },
  qaShow: (el) => {
    const h = qaHidden();
    if (el.checked) h.delete(el.dataset.k); else h.add(el.dataset.k);
    if (h.size >= qaAll().length) { el.checked = true; toast('צריך להשאיר לפחות עיגול אחד.', true); return; }
    qaSave({ hidden: [...h] });
    el.closest('li')?.querySelector('.qa-set-ic')?.classList.toggle('off', !el.checked);
    const sub = document.querySelector('.set-hero p'); if (sub) sub.textContent = `${qaAll().length - h.size} מוצגים מתוך ${qaAll().length}`;
  },
  sumUpload: (el) => {
    const file = el.files?.[0];
    const cid = el.dataset.cid;
    el.value = '';
    if (!file) return;
    if (file.size > 20_000_000) { toast('אפשר לשתף קובץ של עד 20 MB. קובץ גדול יותר אפשר לשים בדרייב.', true); return; }
    const c = course(cid);
    openModal({ title: 'שיתוף סיכום', skin: 'indigo', submit: 'שיתוף',
      body: `<div class="form"><label class="field">שם הסיכום<input type="text" name="title" maxlength="120" dir="auto" value="${esc(file.name.replace(/\.[a-z0-9]{1,5}$/i, ''))}"></label>
        <p class="hint">כל מי שבקורס <span dir="auto">${esc(c?.shortname || c?.fullname || '')}</span> יראה את הסיכום, עם השם שלך. אפשר למחוק אותו מתי שרוצים.</p></div>`,
      onSubmit: (d) => { sumUpload(cid, file, String(d.title || '').trim()); } });
  },
  pushPref: (el) => mutate('PUT', '/api/push/prefs', { [el.dataset.k]: el.checked }),
  toggleStudy: (el) => { ui.showStudy = el.checked; saveUi(); render(); },
  sbFloat: (el) => { ui.sbFloat = el.checked; saveUi(); applySbFloat(); },
  showDone: (el) => { ui.showDone = el.checked; saveUi(); render(); },
  taskDone: (el) => (haptic(), optimistic(() => { const t = S.tasks.find((x) => x.id === el.dataset.id); if (t) t.done = el.checked; }), mutate('PUT', `/api/tasks/${el.dataset.id}`, { done: el.checked }, el.checked ? 'סומן כהושלם' : 'חזר לרשימה')),
  estimate: (el) => mutate('PUT', `/api/tasks/${el.dataset.id}`, { estimateMin: Math.max(0, Math.round(Number(el.value) * 60)) }, 'התכנית עודכנה'),
  doneHours: (el) => mutate('PUT', `/api/tasks/${el.dataset.id}`, { doneMin: Math.max(0, Math.round(Number(el.value) * 60)) }, 'התכנית עודכנה'),
  setting: (el) => {
    let v = el.dataset.num !== undefined || el.type === 'number' ? Number(el.value) : el.value;
    if (el.dataset.scale) v = Math.round(v * Number(el.dataset.scale));
    mutate('PUT', '/api/settings', { [el.dataset.key]: v }, 'נשמר');
  },
  slotWeekly: (el) => { if (ttSlotNow) ttSlotNow.weekly = el.checked; },
  autoPlan: (el) => mutate('PUT', '/api/settings', { autoPlan: el.checked }, el.checked ? 'התכנון האוטומטי פועל' : 'התכנון האוטומטי כבוי'),
  estDefault: (el) => mutate('PUT', '/api/settings', { defaultEstimateMin: { ...S.user.settings.defaultEstimateMin, [el.dataset.k]: Math.round(Number(el.value) * 60) } }, 'נשמר'),
  availOn: (el) => {
    const av = { ...S.user.settings.availability, [el.dataset.day]: el.checked ? { start: '09:00', end: '21:00' } : null };
    mutate('PUT', '/api/settings', { availability: av }, 'נשמר');
  },
  availTime: (el) => {
    const d = el.dataset.day;
    const cur = S.user.settings.availability[d] || { start: '09:00', end: '21:00' };
    const next = { ...cur, [el.dataset.f]: el.value };
    if (next.end <= next.start) return toast('הסיום צריך להיות אחרי ההתחלה.', true);
    mutate('PUT', '/api/settings', { availability: { ...S.user.settings.availability, [d]: next } }, 'נשמר');
  },
  semester: (el) => {
    const v = el.value ? new Date(`${el.value}T00:00`).getTime() : null;
    mutate('PUT', '/api/settings', { semester: { ...S.user.settings.semester, [el.dataset.f]: v } }, 'נשמר');
  },
  courseColor: (el) => mutate('PUT', `/api/courses/${el.dataset.id}`, { color: el.value }),
  courseHidden: (el) => mutate('PUT', `/api/courses/${el.dataset.id}`, { hidden: !el.checked }),
  newsCourse: (el) => { ui.newsCourse = el.value; saveUi(); render(); },
  newsUnread: (el) => { ui.newsUnread = el.checked; saveUi(); render(); },
  upload: (el) => uploadFiles(el.files),
};

let notesTimer = null;
let notesDirty = null;
async function flushNotes() {
  clearTimeout(notesTimer);
  if (!notesDirty) return;
  const { cid, text } = notesDirty;
  notesDirty = null;
  try {
    await api('PUT', `/api/notes/${cid}`, { text });
    S.user.notes[cid] = text;
    const s = $('#noteStatus');
    if (s) s.textContent = 'נשמר';
  } catch (e) { toast(`הסיכום לא נשמר: ${e.message}`, true); }
}
const inputs = {
  subText: (el) => { subUi.text = el.value; },
  inbSearch: (el) => { inbox.q = el.value; inboxPaint(); },
  slotSearch: (el) => {
    const q = el.value.trim().toLowerCase();
    const box = $('#slotScroll');
    if (!box) return;
    box.querySelectorAll('li[data-hay]').forEach((li) => { li.hidden = !!q && !li.dataset.hay.includes(q); });
    box.querySelectorAll('.slot-list').forEach((ul) => { const any = [...ul.children].some((li) => !li.hidden); ul.hidden = !any; ul.previousElementSibling.hidden = !any; });
    box.querySelector('.slot-none').hidden = [...box.querySelectorAll('li[data-hay]')].some((li) => !li.hidden);
  },
  pplSearch: (el) => { inbox.pq = el.value; peopleRefresh(); },
  pplName: (el) => { inbox.gname = el.value; },
  matSearch: (el) => { ui.matSearch = el.value; clearTimeout(inputs.t); inputs.t = setTimeout(render, 150); },
  crsSearch: (el) => {
    ui.crsSearch = el.value;
    const q = el.value.trim().toLowerCase();
    const cards = [...document.querySelectorAll('.crs-grid .crs')];
    cards.forEach((a) => { a.hidden = !!q && !a.dataset.hay.includes(q); });
    const none = document.querySelector('.crs-none'); if (none) none.hidden = cards.some((a) => !a.hidden);
  },
  notes: (el) => {
    notesDirty = { cid: ui.course, text: el.value };
    S.user.notes[ui.course] = el.value;
    const words = $('.mat-band [data-k="notes"] b'); // the band's word count follows the typing
    if (words) words.textContent = (el.value.match(/\S+/g) || []).length.toLocaleString('he-IL');
    const s = $('#noteStatus');
    if (s) s.textContent = 'שומר…';
    clearTimeout(notesTimer);
    notesTimer = setTimeout(flushNotes, 700);
  },
};

// =====================================================================================================================
// Saved schedules ("Main", "Schedule 2", …) and the schedule builder ("בנה מערכת חדשה", route #/builder).
// The builder is the TAUy timetable builder (tauy/app/app/schedule.tsx) rebuilt in this app's design: search a TAU course
// (Arazim catalogue via /api/catalog) → pick it from the suggestions → add a whole קבוצה with "הוסף" → see the weekly grid
// (Sunday at the right; tap a block to remove it), export to a calendar (.ics), clear. Phone: חיפוש | שבועי tabs (as in TAUy);
// Mac: both side by side. Every change saves to the schedule at once. Only "החלה" makes a schedule drive the app.
// =====================================================================================================================
const SEC_TYPE = { 'שיעור': 'lecture', 'הרצאה': 'lecture', 'תרגיל': 'tutorial', 'תרגול': 'tutorial', 'מעבדה': 'lab', 'סמינר': 'seminar', 'סמינריון': 'seminar' };
const schedules = () => S.schedules || [];
const activeSched = () => schedules().find((s) => s.active) || schedules()[0] || null;
const viewedSched = () => schedules().find((s) => s.id === ui.sched) || activeSched();
const builderSched = () => schedules().find((s) => s.id === ui.bId) || viewedSched();
const nClasses = (n) => (n === 1 ? 'שיעור אחד' : `${n} שיעורים`);
const hmMin = (s) => { const [h, m] = String(s).split(':').map(Number); return h * 60 + (m || 0); };
function semLabel(sem) {
  const m = /^(\d{4})([abc])$/.exec(sem || '');
  return m ? `סמ׳ ${{ a: 'א׳', b: 'ב׳', c: 'ג׳' }[m[2]]} ${m[1].slice(2)}` : '';
}
const normName = (s) => String(s || '').toLowerCase().replace(/[״"'׳`\-–]/g, '').replace(/\s+/g, ' ').trim();
/** The Moodle course a catalogue course belongs to (by its code, else by its exact name), if you are enrolled. */
function matchCourse(code, name) {
  const digits = String(code || '').replace(/\D/g, '');
  return S.courses.find((c) => digits.length >= 6 && `${c.shortname} ${c.fullname} ${c.idnumber || ''}`.replace(/\D/g, '').includes(digits))
    || S.courses.find((c) => normName(c.fullname) === normName(name)) || null;
}
/** Colour of a class: its Moodle course's, else the colour it was given in the builder. */
const ecol = (e) => (course(e.courseId) ? cval(e.courseId) : e.color || 'var(--ink-2)');
function colorFor(code, name, entries) {
  const same = entries.find((e) => e.courseCode === code && e.color);
  if (same) return same.color;
  const c = matchCourse(code, name);
  if (c) return courseHex(c);
  const codes = new Set(entries.map((e) => e.courseCode || e.title));
  return COURSE_LIGHT[codes.size % COURSE_LIGHT.length];
}
const overlaps = (a, b) => Number(a.day) === Number(b.day) && hmMin(a.start) < hmMin(b.end) && hmMin(b.start) < hmMin(a.end);

// ---------- the bar on מערכת שעות: which schedule, edit, build a new one ----------
function schedBar(v) {
  const list = schedules();
  return `<div class="sch-bar on-wall">
    <label class="sch-pick"><span class="sr">המערכת המוצגת</span>
      <select data-change="pickSched" id="schPick">${list.map((s) => `<option value="${esc(s.id)}" ${s.id === v.id ? 'selected' : ''}>${esc(s.name)}${s.active ? ' · פעילה' : ''}</option>`).join('')}</select>${IC.chev}</label>
    <button type="button" class="btn sm sch-ic" data-action="editSched" data-id="${esc(v.id)}" aria-label="עריכת ״${esc(v.name)}״ בבונה המערכות" title="עריכה">${IC2.edit}<span class="sch-l" aria-hidden="true">עריכה</span></button>
    <button type="button" class="btn sm sch-ic" data-action="newSched" aria-label="בנה מערכת חדשה" title="בנה מערכת חדשה">${IC3.plus}<span class="sch-l" aria-hidden="true">בנה מערכת חדשה</span></button>
  </div>`;
}
function previewBanner(v) {
  const a = activeSched();
  return `<div class="banner info sch-pv" role="status"><span><b>תצוגה מקדימה.</b> ״<span dir="auto">${esc(v.name)}</span>״ עוד לא פעילה. היום, השבוע ושיעורי הבית מתוכננים לפי ״<span dir="auto">${esc(a?.name || '')}</span>״.</span>
    <span class="banner-actions"><button type="button" class="btn sm ghost danger" data-action="delSched" data-id="${esc(v.id)}">מחיקה</button><button type="button" class="btn sm primary" data-action="applySched" data-id="${esc(v.id)}">החלה</button></span></div>`;
}
// Phone: a schedule that is not active is shown as its weekly grid (it has no dated weeks yet).
function schedPreview(v) {
  const list = [...v.entries].sort((a, b) => a.day - b.day || a.start.localeCompare(b.start));
  return `${previewBanner(v)}
  ${list.length ? `<div class="tile flush bd-gw">${bdGrid(list, false)}</div>` : `<div class="tile">${emptyState('המערכת הזאת עוד ריקה.', `<button type="button" class="btn sm" data-action="editSched" data-id="${esc(v.id)}">להוספת קורסים</button>`)}</div>`}
  ${list.length ? `<section class="group-sec" aria-labelledby="pvH"><h2 class="group-h" id="pvH">שיעורים ב״<span dir="auto">${esc(v.name)}</span>״</h2><ul class="group">${list.map((e) => `<li><button type="button" class="g-row" data-action="editSched" data-id="${esc(v.id)}" style="--c:${esc(ecol(e))}">
    <span class="g-swatch" aria-hidden="true"></span><span class="g-main"><span class="g-title" dir="auto">${esc(course(e.courseId)?.fullname || e.title)}</span>
    <span class="g-sub">יום ${DAYS_SHORT[e.day]} · ${tr(esc(e.start), esc(e.end))} · ${TYPE_LABEL[e.type] || esc(e.type || '')}${e.group ? ` · קב׳ ${esc(e.group)}` : ''}</span></span>${IC3.chevL}</button></li>`).join('')}</ul></section>` : ''}`;
}

// ---------- the weekly grid (TAUy's: 08:00–21:00, Sunday at the right, the course colour as a soft fill + a leading rule) ----------
const BD_SLOT = 54; // px per hour
function bdGrid(entries, removable) {
  let h0 = 8;
  let h1 = 21;
  for (const e of entries) { h0 = Math.min(h0, Math.floor(hmMin(e.start) / 60)); h1 = Math.max(h1, Math.ceil(hmMin(e.end) / 60)); }
  const days = [0, 1, 2, 3, 4, ...(entries.some((e) => Number(e.day) === 5) ? [5] : [])];
  const hours = Array.from({ length: h1 - h0 }, (_, i) => h0 + i);
  const cols = days.map((d) => {
    const evs = entries.filter((e) => Number(e.day) === d).map((e) => ({ ...e, _s: e.start, start: hmMin(e.start), end: hmMin(e.end) }));
    const blocks = layoutDay(evs).map((e) => {
      const name = course(e.courseId)?.shortname || e.title;
      const tag = removable ? `button type="button" data-action="bdRemove" data-id="${esc(e.id)}" aria-label="${esc(`${e.title}, יום ${DAYS[d]} ${e._s}. לחיצה להסרה`)}"` : 'div';
      return `<${tag} class="bdg-b" style="--s:${e.start - h0 * 60};--e:${e.end - h0 * 60};--lane:${e._lane || 0};--lanes:${e._lanes || 1};--c:${esc(ecol(e))}">
        <b dir="auto">${esc(name)}</b><span><bdi dir="ltr">${esc(e._s)}</bdi></span>${e.lecturer ? `<span dir="auto">${esc(e.lecturer)}</span>` : ''}</${removable ? 'button' : 'div'}>`;
    }).join('');
    return `<div class="bdg-col" role="group" aria-label="יום ${DAYS[d]}">${blocks}</div>`;
  }).join('');
  return `<div class="bdg" style="--cols:${days.length};--rows:${hours.length};--slot:${BD_SLOT}px">
    <div class="bdg-hd" aria-hidden="true"><span></span>${days.map((d) => `<span>${DAYS_SHORT[d].replace('׳', '')}</span>`).join('')}</div>
    <div class="bdg-body"><div class="bdg-time" aria-hidden="true">${hours.map((h) => `<span><bdi dir="ltr">${String(h).padStart(2, '0')}:00</bdi></span>`).join('')}</div>${cols}</div></div>`;
}

// ---------- the builder screen ----------
const bd = { q: '', tab: 'search', courses: null, loading: false, err: null, code: null, name: '', lessons: null, lessonsErr: null, timer: 0 };
const bdCache = new Map(); // `q:…` / `c:…` → response
function resetBuilder() { Object.assign(bd, { q: '', courses: null, loading: false, err: null, code: null, name: '', lessons: null, lessonsErr: null }); }

async function viewBuilder() {
  const v = builderSched();
  if (!v) return errorState('אין מערכות שמורות.');
  ui.bId = v.id;
  const n = v.entries.length;
  const acts = `<button type="button" class="btn sm" data-action="renameSched" data-id="${esc(v.id)}" aria-label="שינוי שם">${IC2.edit}</button>
    ${v.active ? '' : `<button type="button" class="btn sm primary" data-action="applySched" data-id="${esc(v.id)}">החלה</button>`}
    <a class="btn sm" href="#/timetable" data-action="bdDone">סיום</a>`;
  const head = isMac()
    ? macHead(`<span dir="auto">${esc(v.name)}</span>`, `${v.active ? 'המערכת הפעילה' : 'טיוטה, לא פעילה'} · ${nClasses(n)} בשבוע`, acts)
    : largeTitle(`<span dir="auto">${esc(v.name)}</span>`, `${v.active ? 'המערכת הפעילה' : 'טיוטה, לא פעילה'} · ${nClasses(n)} בשבוע`, acts, true);
  const search = `<div class="bd-search">
      <label class="search"><span class="sr">חיפוש קורס</span>${IC2.search}<input type="search" id="bdQ" data-input="bdQ" placeholder="שם קורס, מספר קורס או מרצה" value="${esc(bd.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
    </div>
    <div id="bdRes" class="bd-res">${bdResults(v)}</div>`;
  const week = `<div class="bd-wtools"><span class="bd-hint">${n ? 'לחיצה על שיעור מסירה אותו' : ''}</span>
      ${n ? `<button type="button" class="btn sm" data-action="bdIcs">${IC2.download}<span>ייצוא ליומן</span></button><button type="button" class="btn sm ghost danger" data-action="bdClear">ניקוי</button>` : ''}</div>
    ${n ? `<div class="tile flush bd-gw">${bdGrid(v.entries, true)}</div>`
      : `<div class="tile">${emptyState('המערכת עוד ריקה. מחפשים קורס ומוסיפים קבוצה.', isMac() ? '' : '<button type="button" class="btn sm" data-action="bdTab" data-t="search">לחיפוש קורסים</button>')}</div>`}`;
  if (isMac()) {
    return `${head}${v.active ? '' : previewBanner(v)}<div class="bd-split"><section class="pn bd-pane" aria-labelledby="bdSH"><div class="pn-h"><h2 id="bdSH">קורסים באוניברסיטה</h2></div>${search}</section>
      <section class="pn bd-pane" aria-labelledby="bdWH"><div class="pn-h"><h2 id="bdWH">שבועי</h2><span class="pn-sub">${nClasses(n)}</span></div>${week}</section></div>`;
  }
  return `${head}
  <div class="seg full bd-tabs" role="tablist" aria-label="תצוגה">
    <button type="button" role="tab" data-action="bdTab" data-t="search" class="${bd.tab === 'search' ? 'on' : ''}" aria-selected="${bd.tab === 'search'}">חיפוש</button>
    <button type="button" role="tab" data-action="bdTab" data-t="week" class="${bd.tab === 'week' ? 'on' : ''}" aria-selected="${bd.tab === 'week'}">שבועי${n ? ` · ${n}` : ''}</button>
  </div>
  ${bd.tab === 'search' ? search : week}`;
}

function bdNote(title, body = '', icon = IC2.search) {
  return `<div class="bd-note"><span class="es-ic" aria-hidden="true">${icon}</span><p><b>${title}</b>${body ? `<span>${body}</span>` : ''}</p></div>`;
}
const LOAD_NOTE = () => `<div class="bd-note" role="status"><span class="bd-dots" aria-hidden="true"><i></i><i></i><i></i></span><p><b>טוענים את קורסי אוניברסיטת תל־אביב…</b><span>בפעם הראשונה זה לוקח כמה שניות.</span></p></div>`;

function bdResults(v) {
  if (bd.code) return bdCourse(v);
  const q = bd.q.trim();
  if (q.length < 2) return bdNote('מחפשים קורס לפי שם, מספר או מרצה', 'קורסי אוניברסיטת תל־אביב, בסמסטר הנוכחי ובבא. בוחרים קורס, ואז מוסיפים קבוצה.');
  if (bd.err) return bdNote('שגיאת חיבור', esc(bd.err), IC2.search);
  if (!bd.courses) return LOAD_NOTE();
  if (!bd.courses.length) return /^[a-z\s]+$/i.test(q) ? bdNote('כדאי לחפש בעברית', 'שמות הקורסים בקטלוג כתובים בעברית.') : bdNote('לא נמצאו קורסים', `אין קורס, מספר קורס או מרצה שמתאימים ל־״<span dir="auto">${esc(q)}</span>״.`);
  return `<p class="bd-count" role="status">${bd.courses.length === 1 ? 'קורס אחד' : `${bd.courses.length} קורסים`}${bd.loading ? ' · מעדכנים…' : ''}</p>
  <ul class="group bd-sug">${bd.courses.map((c) => {
    const inSched = v.entries.some((e) => e.courseCode === c.courseCode);
    return `<li><button type="button" class="g-row" data-action="bdPick" data-code="${esc(c.courseCode)}" data-name="${esc(c.courseName)}">
      <span class="bd-sic" aria-hidden="true">${IC3.book}</span><span class="g-main"><span class="g-title" dir="auto">${esc(c.courseName)}</span>
      <span class="g-sub"><bdi dir="ltr">${esc(c.courseCode)}</bdi> · ${c.semesters.map(semLabel).join(', ')}${inSched ? ' · <b class="bd-in">במערכת</b>' : ''}</span></span>${IC3.chevL}</button></li>`;
  }).join('')}</ul>`;
}

function bdGroups() {
  const m = new Map();
  for (const l of bd.lessons || []) {
    const k = `${l.semester}|${l.group}`;
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(l);
  }
  return m;
}
function bdCourse(v) {
  const top = `<div class="bd-crs"><button type="button" class="bd-back" data-action="bdBack" aria-label="חזרה לתוצאות">${IC.prev}</button>
    <div class="bd-crs-t"><b dir="auto">${esc(bd.name)}</b><span><bdi dir="ltr">${esc(bd.code)}</bdi></span></div></div>`;
  if (bd.lessonsErr) return top + bdNote('שגיאת חיבור', esc(bd.lessonsErr));
  if (!bd.lessons) return top + LOAD_NOTE();
  if (!bd.lessons.length) return top + bdNote('לא נמצאו מפגשים לקורס הזה');
  const have = new Set(v.entries.map((e) => e.catalogId).filter(Boolean));
  const cards = [...bdGroups()].map(([k, items]) => {
    const added = items.some((l) => have.has(l.id));
    const others = v.entries.filter((e) => !items.some((l) => l.id === e.catalogId));
    const clash = !added && items.some((l) => others.some((e) => (!e.semester || e.semester === l.semester) && overlaps(e, { day: l.day, start: l.startTime, end: l.endTime })));
    const lect = items.find((l) => l.sectionType === 'שיעור')?.lecturer || items[0].lecturer;
    return `<article class="bd-card${added ? ' on' : ''}">
      <div class="bd-ch"><span class="bd-grp">קב׳ <bdi dir="ltr">${esc(items[0].group)}</bdi></span><span class="bd-sem">${semLabel(items[0].semester)}</span>${clash ? '<span class="bd-clash">חופף לשיעור במערכת</span>' : ''}</div>
      <div class="bd-r1">${IC.person}<b dir="auto">${esc(lect || 'מרצה לא ידוע')}</b>
        <button type="button" class="bd-add${added ? ' rm' : ''}" data-action="bdToggle" data-k="${esc(k)}" aria-label="${added ? 'הסרת' : 'הוספת'} קבוצה ${esc(items[0].group)}">${added ? IC3.close : IC3.plus}<span>${added ? 'הסר' : 'הוסף'}</span></button></div>
      ${items.map((l) => `<div class="bd-ln"><span class="bd-type t-${SEC_TYPE[l.sectionType] || 'other'}">${esc(l.sectionType)}</span>
        <span class="bd-m">${IC.clock}יום ${DAYS_SHORT[l.day]} ${tr(esc(l.startTime), esc(l.endTime))}</span>
        ${l.room ? `<span class="bd-m">${IC.pin}<span dir="auto">${esc(l.room)}</span></span>` : ''}</div>`).join('')}
    </article>`;
  }).join('');
  return `${top}<div class="bd-cards">${cards}</div>`;
}
function bdPaint() {
  const el = $('#bdRes');
  if (el) el.innerHTML = bdResults(builderSched());
}

async function bdSearch() {
  const q = bd.q.trim();
  if (q.length < 2) { bd.courses = null; bd.err = null; bd.loading = false; return bdPaint(); }
  const key = `q:${q}`;
  if (bdCache.has(key)) { bd.courses = bdCache.get(key).courses; bd.err = null; bd.loading = false; return bdPaint(); }
  bd.loading = true; bd.err = null;
  bdPaint();
  try {
    const r = await api('GET', `/api/catalog?q=${encodeURIComponent(q)}`);
    bdCache.set(key, r);
    if (bd.q.trim() !== q) return;
    bd.courses = r.courses;
  } catch (e) { if (bd.q.trim() === q) bd.err = e.message; }
  if (bd.q.trim() === q) { bd.loading = false; bdPaint(); }
}
async function bdOpenCourse(code, name) {
  Object.assign(bd, { code, name, lessons: null, lessonsErr: null });
  bdPaint();
  const key = `c:${code}`;
  try {
    const r = bdCache.get(key) || await api('GET', `/api/catalog?code=${encodeURIComponent(code)}`);
    bdCache.set(key, r);
    if (bd.code === code) bd.lessons = r.lessons;
  } catch (e) { if (bd.code === code) bd.lessonsErr = e.message; }
  if (bd.code === code) bdPaint();
}

// Saving: optimistic (the screen changes at once), writes go out one at a time in order.
let bdQueue = Promise.resolve();
function saveEntries(v, next, msg) {
  v.entries = next;
  if (v.active) S.user.timetable = next;
  render();
  const body = { entries: next };
  bdQueue = bdQueue.then(async () => {
    try {
      const st = await api('PUT', `/api/schedules/${encodeURIComponent(v.id)}`, body);
      if (v.entries === next) { S = st; render(); }
      if (msg) toast(msg);
    } catch (e) { toast(e.message, true); refresh(); }
  });
  return bdQueue;
}
function lessonToEntry(l, color) {
  const c = matchCourse(l.courseCode, l.courseName);
  return {
    day: l.day, start: l.startTime, end: l.endTime, title: l.courseName, type: SEC_TYPE[l.sectionType] || 'other',
    location: l.room, lecturer: l.lecturer, courseId: c ? c.id : null,
    catalogId: l.id, courseCode: l.courseCode, group: l.group, semester: l.semester, sectionType: l.sectionType, color,
  };
}

// ---------- calendar export (TAUy's: weekly events from the coming Sunday, 14 weeks) ----------
const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function icsEscape(s) { return String(s || '').replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\n/g, '\\n'); }
function generateICS(v) {
  const sem = S.user.settings.semester || {};
  const n = new Date();
  const anchor = sem.start && sem.start > Date.now() ? new Date(sem.start) : new Date(n.getFullYear(), n.getMonth(), n.getDate() + ((7 - n.getDay()) % 7));
  const stamp = (d, hm) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}T${hm.replace(':', '')}00`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Maagal//Schedule//HE', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', `X-WR-CALNAME:${icsEscape(v.name)}`];
  for (const e of v.entries) {
    const d = new Date(anchor);
    d.setDate(anchor.getDate() + ((Number(e.day) - anchor.getDay() + 7) % 7));
    lines.push('BEGIN:VEVENT', `UID:${e.id}@maagal-schedule`, `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`,
      `DTSTART;TZID=Asia/Jerusalem:${stamp(d, e.start)}`, `DTEND;TZID=Asia/Jerusalem:${stamp(d, e.end)}`,
      `RRULE:FREQ=WEEKLY;BYDAY=${ICS_DAYS[e.day]};COUNT=14`,
      `SUMMARY:${icsEscape(`${e.title} (${e.sectionType || TYPE_LABEL[e.type] || ''})`)}`, `LOCATION:${icsEscape(e.location)}`,
      `DESCRIPTION:${icsEscape([e.lecturer, e.courseCode, e.group && `קב׳ ${e.group}`].filter(Boolean).join(' | '))}`, 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

function nameForm(value, hint = '') {
  return `<div class="form"><label class="field">שם המערכת<input type="text" name="name" value="${esc(value)}" maxlength="40" required dir="auto" autocomplete="off"></label>${hint ? `<p class="hint">${hint}</p>` : ''}</div>`;
}
function nextSchedName() {
  const names = new Set(schedules().map((s) => s.name.toLowerCase()));
  let i = schedules().length + 1;
  while (names.has(`schedule ${i}`)) i++;
  return `Schedule ${i}`;
}

Object.assign(actions, {
  newSched: () => openModal({
    title: 'בנה מערכת חדשה', skin: 'indigo', submit: 'יצירה',
    body: nameForm(nextSchedName(), 'מתחילים ממערכת ריקה ובונים אותה מהקורסים של האוניברסיטה. המערכת הפעילה לא משתנה עד שלוחצים ״החלה״.'),
    onSubmit: async (d) => {
      try {
        const st = await api('POST', '/api/schedules', { name: d.name });
        S = st;
        ui.bId = st.createdId; ui.sched = st.createdId; saveUi();
        resetBuilder(); bd.tab = 'search';
        if (location.hash !== '#/builder') location.hash = '#/builder'; else render();
        setTimeout(() => $('#bdQ')?.focus(), 350);
      } catch (e) { toast(e.message, true); return false; }
    },
  }),
  editSched: (el) => {
    if (ui.bId !== el.dataset.id) resetBuilder();
    ui.bId = el.dataset.id; saveUi();
    if (location.hash !== '#/builder') location.hash = '#/builder'; else render();
  },
  renameSched: (el) => {
    const v = schedules().find((s) => s.id === el.dataset.id);
    if (!v) return;
    openModal({ title: 'שינוי שם', skin: 'indigo', body: nameForm(v.name), onSubmit: async (d) => {
      try { S = await api('PUT', `/api/schedules/${encodeURIComponent(v.id)}`, { name: d.name }); render(); toast('השם עודכן'); } catch (e) { toast(e.message, true); return false; }
    } });
  },
  applySched: (el) => {
    const v = schedules().find((s) => s.id === el.dataset.id);
    const a = activeSched();
    if (!v || v.active) return;
    openModal({
      title: `להחיל את ״${v.name}״?`, skin: 'indigo', submit: 'החלה',
      body: `<p class="sch-confirm">מעכשיו היום, השבוע ושיעורי הבית יתוכננו לפי ״<span dir="auto">${esc(v.name)}</span>״ (${nClasses(v.entries.length)} בשבוע).</p>
        <p class="hint">״<span dir="auto">${esc(a?.name || '')}</span>״ נשמרת כמו שהיא, ואפשר לחזור אליה בכל רגע מהרשימה.</p>`,
      onSubmit: async () => {
        try {
          S = await api('POST', `/api/schedules/${encodeURIComponent(v.id)}/apply`);
          ui.sched = v.id; saveUi();
          render();
          toast(`״${v.name}״ היא המערכת הפעילה עכשיו`);
        } catch (e) { toast(e.message, true); return false; }
      },
    });
  },
  delSched: (el) => {
    const v = schedules().find((s) => s.id === el.dataset.id);
    if (!v || v.active) return;
    openModal({
      title: `למחוק את ״${v.name}״?`, skin: 'indigo', submit: 'מחיקה',
      body: `<p class="sch-confirm">${nClasses(v.entries.length)} יימחקו. אי אפשר לבטל את זה.</p>`,
      onSubmit: async () => {
        try {
          S = await api('DELETE', `/api/schedules/${encodeURIComponent(v.id)}`);
          ui.sched = activeSched()?.id; if (ui.bId === v.id) ui.bId = null; saveUi();
          if (currentRoute() === 'builder') location.hash = '#/timetable'; else render();
          toast('המערכת נמחקה');
        } catch (e) { toast(e.message, true); return false; }
      },
    });
  },
  bdDone: () => { ui.sched = builderSched()?.id; saveUi(); location.hash = '#/timetable'; },
  bdTab: (el) => { bd.tab = el.dataset.t; render(); if (bd.tab === 'search') setTimeout(() => $('#bdQ')?.focus({ preventScroll: true }), 0); },
  bdPick: (el) => {
    bd.q = el.dataset.name;
    const inp = $('#bdQ');
    if (inp) { inp.value = bd.q; inp.blur(); }
    bdOpenCourse(el.dataset.code, el.dataset.name);
  },
  bdBack: () => { bd.code = null; bd.lessons = null; bdPaint(); $('#bdQ')?.focus({ preventScroll: true }); },
  bdToggle: (el) => {
    const v = builderSched();
    const items = bdGroups().get(el.dataset.k);
    if (!v || !items) return;
    const ids = new Set(items.map((l) => l.id));
    if (v.entries.some((e) => ids.has(e.catalogId))) return saveEntries(v, v.entries.filter((e) => !ids.has(e.catalogId)));
    const color = colorFor(items[0].courseCode, items[0].courseName, v.entries);
    return saveEntries(v, [...v.entries, ...items.map((l) => ({ ...lessonToEntry(l, color), id: `c${Math.random().toString(36).slice(2, 10)}` }))]);
  },
  bdRemove: (el) => {
    const v = builderSched();
    const e = v?.entries.find((x) => x.id === el.dataset.id);
    if (!e) return;
    openModal({
      title: `להסיר את ״${e.title}״?`, skin: 'indigo', submit: 'הסרה',
      body: `<p class="sch-confirm">${TYPE_LABEL[e.type] || ''} ביום ${DAYS[e.day]}, ${tr(esc(e.start), esc(e.end))}${e.group ? `, קב׳ ${esc(e.group)}` : ''}.</p>`,
      onSubmit: () => { saveEntries(v, v.entries.filter((x) => x.id !== e.id), 'השיעור הוסר'); },
    });
  },
  bdClear: () => {
    const v = builderSched();
    if (!v?.entries.length) return;
    openModal({
      title: 'לנקות את המערכת?', skin: 'indigo', submit: 'ניקוי',
      body: `<p class="sch-confirm">כל ה־${nClasses(v.entries.length)} יוסרו מ״<span dir="auto">${esc(v.name)}</span>״.${v.active ? ' זו המערכת הפעילה, אז גם היום ושיעורי הבית יתעדכנו.' : ''}</p>`,
      onSubmit: () => { saveEntries(v, [], 'המערכת נוקתה'); },
    });
  },
  bdIcs: () => {
    const v = builderSched();
    if (!v?.entries.length) return;
    const url = URL.createObjectURL(new Blob([generateICS(v)], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url; a.download = `${v.name.replace(/[\\/:*?"<>|]/g, '_')}.ics`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('קובץ היומן ירד');
  },
});
Object.assign(changes, {
  pickSched: (el) => { ui.sched = el.value; saveUi(); render(); },
});
Object.assign(inputs, {
  bdQ: (el) => {
    bd.q = el.value;
    if (bd.code) { bd.code = null; bd.lessons = null; } // editing the query goes back to the suggestions (as in TAUy)
    clearTimeout(bd.timer);
    bd.timer = setTimeout(bdSearch, 300);
    if (bd.q.trim().length < 2) bdSearch();
  },
});

async function uploadFiles(files) {
  const cid = ui.course;
  const max = S.hosted?.maxUpload || Infinity;
  for (const f of files) {
    if (f.size > max) { toast(`${f.name} גדול מדי (עד ${Math.round(max / 1048576)} MB). אפשר לקשר אליו מהסיכומים.`, true); continue; }
    try {
      const st = await api('POST', `/api/uploads/${cid}`, f, { 'x-filename': encodeURIComponent(f.name), 'content-type': f.type || 'application/octet-stream' });
      S = st;
    } catch (e) { toast(`${f.name}: ${e.message}`, true); }
  }
  render();
  toast(files.length === 1 ? 'הקובץ הועלה' : `${files.length} קבצים הועלו`);
}

// ===== חדרי לימוד בספרייה (library study rooms; server side in lib/library.js, docs/library.md) =====
// Weekly rules ("every Wednesday 18:00–21:00, rooms in my order") and one-off bookings. The server books each one the
// second the library opens it (7 days ahead, by the END hour) and extends it hour by hour. This screen only edits the
// wishes and shows what happened; results also land on Today, in the week and in הודעות.

const LIB_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4.5v15M9.25 7.5v12M13.5 5v14.5M16.75 7l3.25 12.25"/></svg>';
const LIB_GLYPH = LIB_IC.replace(' class="ic"', '');
const LIB_SITE = 'https://schedule.tau.ac.il/scilib/Web/schedule.php';
const libData = () => S.user.library || { rules: [], bookings: [], news: [] };
const libRoom = (id) => (S.library?.rooms || []).find((r) => r.id === Number(id));
const libRoomName = (id) => { const r = libRoom(id); return r ? (r.booth ? r.name : `חדר ${r.name}`) : 'חדר'; };
// In order of preference; the arrow reads right-to-left like the rest of the line.
const libRoomsLine = (ids) => (ids || []).map((i) => libRoom(i)?.name).filter(Boolean).join(' ← ');
const libAt = (date, hmStr) => new Date(`${date}T${hmStr}`).getTime();
const libHours = (b) => tr(esc(b.start), esc(b.ref && b.bookedEnd && b.blocked ? b.bookedEnd : b.end));
const libLive = (b) => ['waiting', 'trying', 'booked'].includes(b.status);
// A day with a live booking shows only that one: a failed or skipped try for the same day is not listed beside it.
const libUpcoming = () => {
  const all = libData().bookings.filter((b) => libAt(b.date, b.end) > now());
  const liveDay = new Set(all.filter(libLive).map((b) => b.date));
  return all.filter((b) => libLive(b) || !liveDay.has(b.date)).sort((a, b) => libAt(a.date, a.start) - libAt(b.date, b.start));
};
/** When the library opens the first hour of this booking: a week before, at the end of that hour. */
function libOpens(b) {
  const h = Number(b.start.split(':')[0]) + 1;
  return addDays(libAt(b.date, `${String(h).padStart(2, '0')}:00`), -7);
}
function libStatus(b) {
  if (b.status === 'booked') {
    if (b.bookedEnd === b.end) return { cls: 'ok', label: 'הוזמן', long: `${libRoomName(b.roomId)} הוזמן לכל הזמן שביקשת.` };
    if (b.blocked) return { cls: 'warn', label: `הוזמן עד ${b.bookedEnd}`, long: `${libRoomName(b.roomId)} הוזמן עד ${b.bookedEnd}. השעה הבאה נתפסה; הבדיקה ממשיכה כל שעה.` };
    return { cls: 'ok', label: `הוזמן עד ${b.bookedEnd}, מאריך`, long: `${libRoomName(b.roomId)} הוזמן עד ${b.bookedEnd}. ההזמנה מוארכת לבד עד ${b.end}, ברגע שכל שעה נפתחת.` };
  }
  if (b.status === 'trying') return { cls: 'warn', label: 'מחפש חדר פנוי', long: 'כל החדרים שבחרת תפוסים כרגע. הבדיקה ממשיכה כל שעה, למקרה שמישהו יבטל.' };
  if (b.status === 'failed') return { cls: 'bad', label: 'לא הוזמן', long: b.note || 'ההזמנה לא הצליחה.' };
  if (b.status === 'skipped') return { cls: '', label: 'מדלגים השבוע', long: 'השבוע הזה לא יוזמן.' };
  const o = libOpens(b);
  return o > now()
    ? { cls: '', label: `ייפתח ${dayWord(o)} ב־${fmtTime(o)}`, long: `ההזמנה תתבצע לבד ${dayWord(o)} ב־${fmtTime(o)}, ברגע שהספרייה פותחת את השעה הראשונה, ותוארך שעה אחרי שעה.` }
    : { cls: '', label: 'בתור להזמנה', long: 'ההזמנה תתבצע בבדיקה הקרובה (כל שעה עגולה).' };
}

function libSheet(b) {
  const st = libStatus(b);
  const rule = b.ruleId && libData().rules.find((r) => r.id === b.ruleId);
  const id = esc(b.id);
  let actions;
  if (b.ref) actions = `<a class="btn wide" href="https://schedule.tau.ac.il/scilib/Web/reservation/?rn=${encodeURIComponent(b.ref)}" target="_blank" rel="noopener">פתיחה באתר הספרייה</a>
      <button type="button" class="btn ghost wide" data-action="libCancel" data-id="${id}">ביטול ההזמנה</button>`;
  else if (libLive(b)) actions = `<button type="button" class="btn primary wide" data-action="libEditWeek" data-id="${id}">שינוי שעות או חדרים${rule ? ' לשבוע הזה' : ''}</button>
      <button type="button" class="btn ghost wide" data-action="libCancel" data-id="${id}">${rule ? 'לדלג על השבוע הזה' : 'מחיקה'}</button>`;
  else actions = `<button type="button" class="btn primary wide" data-action="libRestore" data-id="${id}">${b.status === 'failed' ? 'לנסות שוב' : 'להחזיר את השבוע הזה'}</button>${rule ? '' : `<button type="button" class="btn ghost wide" data-action="libCancel" data-id="${id}">מחיקה</button>`}`;
  // A booked room is where you study, not busy time: place a session inside it (owner, 2026-12-02).
  const blk = (S.library?.blocks || []).find((x) => x.bookingId === b.id);
  if (libLive(b) && blk && blk.end > now()) actions = `<button type="button" class="btn primary wide" data-action="libStudy" data-id="${id}">מפגש לימוד בחדר</button>${actions.replace('btn primary wide', 'btn wide')}`;
  return sheetFrame({
    skin: 'indigo', kind: 'חדר לימוד', glyph: LIB_GLYPH, time: libHours(b), tone: st.cls === 'bad' ? 'late' : '',
    title: tx(b.ref ? `${libRoomName(b.roomId)} בספרייה` : 'חדר לימוד בספרייה'), sub: `${esc(fmtLongDay(libAt(b.date, b.start)))} · ${esc(st.label)}`,
    body: `<ul class="sh-list">${shRow(IC3.clock, 'מתי', `${esc(fmtLongDay(libAt(b.date, b.start)))} · ${tr(esc(b.start), esc(b.end))}`)}
      ${shRow(IC3.pin, b.ref ? 'חדר' : 'חדרים, לפי הסדר', b.ref ? `${esc(libRoomName(b.roomId))} · ${esc(libRoom(b.roomId)?.floor || '')}` : esc(libRoomsLine(b.rooms)))}
      ${rule ? shRow(IC3.stack, 'מתוך', `הזמנה קבועה, כל יום ${DAYS[rule.day]}`) : ''}
      ${libLive(b) && libClash(b).length ? shRow(IC3.person, 'גם בשעות האלה', `<span class="lsh-clash">${esc(libClash(b).join(', '))}</span>`) : ''}</ul>
      <p class="sh-note${st.cls === 'bad' ? ' late' : ''}" dir="auto">${tx(st.long)}</p>
      ${b.ref ? '<p class="sh-note">לפי נהלי הספרייה המקום נשמר 20 דקות מתחילת הזמן, והחדר מיועד ל־2 אנשים לפחות.</p>' : ''}`,
    actions,
  });
}

function libTile() {
  const next = libUpcoming().find(libLive);
  const st = next && libStatus(next);
  return `<a class="news-row tile lib-row" href="#/library">
    <span class="nr-ic" aria-hidden="true">${LIB_IC}</span>
    <span class="nr-main"><span class="nr-t">חדר לימוד בספרייה</span>
    <span class="nr-s">${next ? `${esc(dayWord(libAt(next.date, next.start)))} ${libHours(next)} · <span class="status ${st.cls}">${esc(st.label)}</span>` : 'הזמנה אוטומטית, ברגע שהחדר נפתח'}</span></span></a>`;
}

// Whose library login the bookings are made with. Everyone adds their own university username and password here (it
// is separate from the Moodle sign-in); the server keeps the password sealed and never sends it back, so all this
// screen ever knows is a masked username (S.library.account).
function libAccountSection() {
  const lb = S.library || {};
  const a = lb.account;
  const head = '<h2 class="group-h" id="lbAcH">החשבון שלך בספרייה</h2>';
  if (a && !lb.accountBroken) {
    return `<section aria-labelledby="lbAcH">${head}
      <ul class="group">
        <li class="set-row"><span class="set-ic skin-indigo">${LIB_IC}</span><span class="set-l"><b>מזמינים בשם <bdi dir="ltr">${esc(a.user)}</bdi></b><span>${a.source === 'env' ? 'פרטי ההתחברות מוגדרים בשרת' : 'הסיסמה שמורה מוצפנת, ומשמשת רק להזמנת חדרים'}</span></span></li>
        ${lb.canSave ? `<li class="set-row"><button type="button" class="set-btn" data-action="libAccount"><span class="set-ic skin-graphite">${SET_IC.sync}</span><span class="set-l"><b>החלפת פרטי ההתחברות</b></span></button></li>` : ''}
        ${a.source === 'saved' ? `<li class="set-row"><button type="button" class="set-btn danger" data-action="libAccountRemove"><span class="set-ic skin-ember">${SET_IC.unlink}</span><span class="set-l"><b>הסרת פרטי ההתחברות</b></span></button></li>` : ''}
      </ul></section>`;
  }
  // A saved login that can no longer be read can still be removed, whatever else is possible right now.
  const remove = lb.accountBroken ? '<button type="button" class="btn danger" data-action="libAccountRemove">הסרת הפרטים השמורים</button>' : '';
  if (!lb.canSave) {
    return `<section aria-labelledby="lbAcH">${head}<div class="tile connect"><p class="hint">${S.connection?.demo ? 'בנתוני ההדגמה אין הזמנת חדרים אמיתית.' : 'השרת הזה עוד לא יכול לשמור פרטי התחברות לספרייה, ולכן ההזמנה האוטומטית עוד לא זמינה.'} אפשר כבר להגדיר הזמנות ולראות איך זה נראה.</p>${remove ? `<div class="row">${remove}</div>` : ''}</div></section>`;
  }
  return `<section aria-labelledby="lbAcH">${head}<div class="tile connect">
      <p class="hint">כדי להזמין חדרים בשמך האפליקציה צריכה את שם המשתמש והסיסמה שלך באוניברסיטה. זה נפרד מהכניסה ל־Moodle+. הסיסמה נשמרת מוצפנת, משמשת רק להזמנת חדרים, ואפשר להסיר אותה בכל רגע.</p>
      <div class="row"><button type="button" class="btn primary" data-action="libAccount">${lb.accountBroken ? 'הזנה מחדש' : 'הוספת פרטי התחברות'}</button>${remove}</div>
    </div></section>`;
}
const LIB_ACCT_ERR = {
  badlogin: 'הספרייה לא קיבלה את שם המשתמש והסיסמה. כדאי לבדוק ולנסות שוב.',
  badinput: 'צריך שם משתמש וסיסמה.',
  nokey: 'השרת הזה עוד לא יכול לשמור פרטי התחברות לספרייה.',
};
function openLibAccount() {
  openModal({
    title: 'פרטי ההתחברות לספרייה', skin: 'indigo', submit: 'שמירה ובדיקה',
    body: `<div class="form">
      <p class="hint">שם המשתמש והסיסמה של האוניברסיטה, אלה שנכנסים איתם לאתר הזמנת החדרים של הספרייה. האפליקציה בודקת אותם מול הספרייה לפני השמירה.</p>
      <label class="field">שם משתמש<input type="text" name="user" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="200" required aria-describedby="libAcctErr"></label>
      <label class="field">סיסמה<input type="password" name="password" dir="ltr" autocomplete="off" maxlength="200" required aria-describedby="libAcctErr"></label>
      <p class="status bad" id="libAcctErr" role="alert" hidden></p>
    </div>`,
    onSubmit: async (d, form) => {
      const err = form.querySelector('#libAcctErr');
      const btn = form.querySelector('.btn.primary');
      const fail = (msg) => { err.textContent = msg; err.hidden = false; return false; };
      if (!String(d.user || '').trim() || !d.password) return fail(LIB_ACCT_ERR.badinput);
      err.hidden = true; btn.disabled = true; btn.textContent = 'בודקים מול הספרייה…';
      try {
        const res = await fetch('/api/library/account', { method: 'PUT', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ user: String(d.user).trim(), password: d.password }) });
        const data = await res.json().catch(() => ({}));
        if (res.status === 401 && data.code === 'auth') { closeModal(); showLogin(); return false; }
        if (!res.ok) { btn.disabled = false; btn.textContent = 'שמירה ובדיקה'; return fail(LIB_ACCT_ERR[data.code] || data.error || 'משהו השתבש. אפשר לנסות שוב.'); }
        S = data;
        await render();
        toast('נשמר. מעכשיו ההזמנות יתבצעו בשמך.');
        return true;
      } catch { btn.disabled = false; btn.textContent = 'שמירה ובדיקה'; return fail('לא הצלחנו להתחבר לשרת. אפשר לנסות שוב בעוד רגע.'); }
    },
  });
}

// ---------- the library screen, cleaner (preview, owner 2026-11-26; docs/library.md) ----------
// The next booking as the screen's one card; then the other upcoming ones, the weekly ones (each group ends with its
// own "add" row), the library login, and the library itself. Every explanation sits behind an (i).
const LIB_HOW = 'הספרייה פותחת כל שעה להזמנה שבוע מראש, לפי שעת הסיום: 18:00–19:00 של רביעי הבא נפתחת ברביעי ב־19:00. האפליקציה מזמינה את השעה הראשונה בשנייה שהיא נפתחת, מאריכה שעה אחרי שעה, ואם החדר הראשון תפוס עוברת לבא בתור.';
const LIB_RULES = 'הזמנה קבועה חוזרת כל שבוע. כיבוי עוצר את השבועות הבאים; מה שכבר הוזמן נשאר. לחיצה על שורה משנה שעות או חדרים.';
const LIB_POLICY = 'נהלי הספרייה: הזמנה אחת ביום, עד 3 שעות, עד 2 בשבוע, ל־2 אנשים לפחות. המקום נשמר 20 דקות מתחילת הזמן; אם לא מגיעים, כדאי לבטל.';
const LIB_DOT = { ok: 'ok', warn: 'warn', bad: 'bad', '': 'idle' };
const libWhere = (b) => (b.ref ? esc(libRoomName(b.roomId)) : `חדרים ${esc(libRoomsLine(b.rooms))}`);
function libHero(b) {
  const st = libStatus(b);
  const at = libAt(b.date, b.start);
  return `<button type="button" class="lib-hero gloss skin-indigo" data-action="libOpen" data-id="${esc(b.id)}">
      <span class="k-top"><span class="k-label">${b.status === 'booked' ? 'ההזמנה הבאה' : 'הבאה בתור'}</span><span class="k-ic" aria-hidden="true">${LIB_IC}</span></span>
      <span class="lh-day">${esc(dayWord(at))}<small>${esc(fmtLongDay(at).replace(/^יום \S+,?\s*/, ''))}</small></span>
      <span class="lh-hours">${libHours(b)}</span>
      <span class="lh-foot"><span class="lh-where">${libWhere(b)}${libClash(b).length ? ` · גם ${esc(libClash(b).join(', '))}` : ''}</span><span class="lh-chip lh-${LIB_DOT[st.cls]}">${esc(st.label)}</span></span>
    </button>`;
}
function libAccountV2() {
  const lb = S.library || {}, a = lb.account;
  const info = 'שם המשתמש והסיסמה שלך באוניברסיטה, אלה של אתר הזמנת החדרים. זה נפרד מהכניסה ל־Moodle+. הסיסמה נשמרת מוצפנת, משמשת רק להזמנת חדרים, ואפשר להסיר אותה בכל רגע.';
  if (a && !lb.accountBroken) return `<section>${secH('החשבון בספרייה', info)}
      <ul class="group">
        ${valRow('מזמינים בשם', `<bdi dir="ltr">${esc(a.user)}</bdi>`)}
        ${lb.canSave ? actRow('החלפת פרטי ההתחברות', 'data-action="libAccount"') : ''}
        ${a.source === 'saved' ? actRow('הסרת פרטי ההתחברות', 'data-action="libAccountRemove"', { danger: true }) : ''}
      </ul></section>`;
  const remove = lb.accountBroken ? actRow('הסרת הפרטים השמורים', 'data-action="libAccountRemove"', { danger: true }) : '';
  if (!lb.canSave) return `<section>${secH('החשבון בספרייה', `${S.connection?.demo ? 'בנתוני ההדגמה אין הזמנת חדרים אמיתית.' : 'השרת הזה עוד לא יכול לשמור פרטי התחברות לספרייה, ולכן ההזמנה האוטומטית עוד לא פועלת.'} אפשר כבר להגדיר הזמנות ולראות איך זה נראה.`)}
      <ul class="group">${valRow('הזמנה אוטומטית', 'לא זמינה כאן')}${remove}</ul></section>`;
  return `<section>${secH('החשבון בספרייה', info)}
      <ul class="group">${actRow(lb.accountBroken ? 'הזנה מחדש של פרטי ההתחברות' : 'הוספת פרטי התחברות', 'data-action="libAccount"')}${remove}</ul></section>`;
}
function viewLibraryV2() {
  infoSeq = 0;
  const L = libData(), lb = S.library || {}, cfg = lb.configured;
  const up = libUpcoming();
  const next = up.find(libLive);
  const rest = up.filter((b) => b !== next);
  const row = (b) => {
    const st = libStatus(b), at = new Date(libAt(b.date, b.start));
    return `<li class="set-row"><button type="button" class="set-btn lib-b2" data-action="libOpen" data-id="${esc(b.id)}">
      <span class="lib-cal" aria-hidden="true"><small>${DAYS_SHORT[at.getDay()]}</small><b>${at.getDate()}</b></span>
      <span class="set-l"><b>${libHours(b)}</b><span>${libWhere(b)}${libLive(b) && libClash(b).length ? ` · <span class="lsh-clash">גם ${esc(libClash(b).join(', '))}</span>` : ''}</span></span>
      <span class="lib-st lh-${LIB_DOT[st.cls]}">${esc(st.label)}</span>${CHEV}</button></li>`;
  };
  const demo = !!S.connection?.demo;
  const rule = (r) => `<li class="set-row lib-rule2">
      <button type="button" class="set-btn" data-action="libEditRule" data-id="${esc(r.id)}"><span class="set-l"><b>יום ${DAYS[r.day]} · ${tr(esc(r.start), esc(r.end))}</b><span>${esc(libRoomsLine(r.rooms))}</span></span></button>
      <span class="set-v">${switchOnly(`data-change="libRuleActive" data-id="${esc(r.id)}" id="lbr-${esc(r.id)}"`, `הזמנה קבועה ליום ${DAYS[r.day]} פעילה`, r.active)}</span></li>`;
  const addRow = (label, kind) => `<li class="set-row"><button type="button" class="set-btn set-act lib-add" data-action="libAdd" data-kind="${kind}"><span class="lib-plus" aria-hidden="true">${IC3.plus}</span><span class="set-l"><b>${label}</b></span></button></li>`;
  return `
  ${pageHead('חדרי לימוד', 'ספריית מדעים מדויקים והנדסה')}
  <div class="set2 lib2">
    ${lb.accountBroken ? `<div class="banner"><span>צריך להזין מחדש את פרטי ההתחברות לספרייה.</span>${lb.canSave ? '<button type="button" class="btn" data-action="libAccount">הזנה מחדש</button>' : ''}</div>` : ''}
    ${lb.lastError ? `<div class="banner"><span dir="auto">${tx(lb.lastError)}</span></div>` : ''}
    ${cfg ? '' : libAccountV2()}
    ${next ? libHero(next) : ''}
    <section>${secH(next ? 'עוד הזמנות' : 'הזמנות קרובות', LIB_HOW)}
      <ul class="group">${rest.map(row).join('')}${addRow('הזמנה חד־פעמית', 'once')}</ul></section>
    ${demo ? '' : lshSection()}
    <section>${secH('כל שבוע', LIB_RULES)}
      <ul class="group">${L.rules.map(rule).join('')}${addRow('הזמנה קבועה', 'rule')}</ul></section>
    ${cfg ? libAccountV2() : ''}
    <section>${secH('הספרייה', LIB_POLICY)}
      <ul class="group">
        ${cfg ? actRow('בדיקה עכשיו', 'data-action="libCheck"', { value: lb.checkedAt ? rel(lb.checkedAt) : '' }) : ''}
        <li class="set-row"><a class="set-btn set-act" href="${LIB_SITE}" target="_blank" rel="noopener"><span class="set-l"><b>אתר ההזמנות של הספרייה</b></span><span class="set-chev lib-ext">${IC2.ext || IC3.chevL}</span></a></li>
      </ul></section>
  </div>`;
}

function viewLibrary() {
  if (S.preview) return viewLibraryV2();
  const L = libData();
  const up = libUpcoming();
  const cfg = S.library?.configured;
  const row = (b) => {
    const st = libStatus(b);
    return `<li><button type="button" class="g-row lib-b" data-action="libOpen" data-id="${esc(b.id)}">
      <span class="lib-day" aria-hidden="true"><b>${new Date(libAt(b.date, b.start)).getDate()}</b><small>${DAYS_SHORT[new Date(libAt(b.date, b.start)).getDay()]}</small></span>
      <span class="g-main"><span class="g-title">${esc(fmtLongDay(libAt(b.date, b.start)))}</span>
      <span class="g-sub">${libHours(b)} · ${b.ref ? esc(libRoomName(b.roomId)) : `חדרים ${esc(libRoomsLine(b.rooms))}`}</span>
      <span class="g-sub"><span class="status ${st.cls}">${esc(st.label)}</span></span></span>${IC3.chevL}</button></li>`;
  };
  return `
  ${pageHead('חדרי לימוד', 'הזמנה אוטומטית בספריית מדעים מדויקים והנדסה', `<button type="button" class="tint-btn" data-action="libAdd" aria-label="הזמנה חדשה">${IC3.plus}</button>`)}
  ${S.library?.accountBroken ? `<div class="banner"><span>צריך להזין מחדש את פרטי ההתחברות שלך לספרייה. עד אז האפליקציה לא יכולה להזמין חדרים בשמך.</span>${S.library.canSave ? '<button type="button" class="btn" data-action="libAccount">הזנה מחדש</button>' : ''}</div>` : ''}
  ${S.library?.lastError ? `<div class="banner"><span dir="auto">${tx(S.library.lastError)}</span></div>` : ''}
  <div class="split settings">
    <div class="stack">
      ${cfg ? '' : libAccountSection()}
      <section aria-labelledby="lbUpH"><h2 class="group-h" id="lbUpH">ההזמנות הקרובות</h2>
        ${up.length ? `<ul class="group">${up.map(row).join('')}</ul>` : `<div class="tile">${emptyState('עוד אין הזמנות. מוסיפים הזמנה קבועה או חד־פעמית, והאפליקציה מזמינה לבד.')}</div>`}
        <div class="row lib-actions"><button type="button" class="btn primary" data-action="libAdd" data-kind="rule">הזמנה קבועה</button><button type="button" class="btn" data-action="libAdd" data-kind="once">הזמנה חד־פעמית</button>${cfg ? '<button type="button" class="btn ghost" data-action="libCheck">בדיקה עכשיו</button>' : ''}</div>
      </section>
      ${S.connection?.demo ? '' : lshSection()}
    </div>
    <div class="stack">
      <section aria-labelledby="lbRuH"><h2 class="group-h" id="lbRuH">הזמנות קבועות</h2>
        ${L.rules.length ? `<ul class="group">${L.rules.map((r) => `<li class="set-row lib-rule">
          <button type="button" class="set-btn" data-action="libEditRule" data-id="${esc(r.id)}"><span class="set-ic skin-indigo">${LIB_IC}</span><span class="set-l"><b>כל יום ${DAYS[r.day]} · ${tr(esc(r.start), esc(r.end))}</b><span>חדרים לפי הסדר: ${esc(libRoomsLine(r.rooms))}</span></span></button>
          <span class="set-v">${switchOnly(`data-change="libRuleActive" data-id="${esc(r.id)}" id="lbr-${esc(r.id)}"`, `הזמנה קבועה ליום ${DAYS[r.day]} פעילה`, r.active)}</span></li>`).join('')}</ul>`
    : `<div class="tile">${emptyState('הזמנה קבועה חוזרת כל שבוע, עד שמכבים אותה.')}</div>`}
        <p class="group-foot">הספרייה פותחת כל שעה להזמנה שבוע מראש, לפי שעת הסיום: 18:00–19:00 של יום רביעי הבא נפתחת ביום רביעי ב־19:00. האפליקציה מזמינה את השעה הראשונה בשנייה שהיא נפתחת, ואז מאריכה את אותה הזמנה שעה אחרי שעה. אם החדר הראשון תפוס היא עוברת לבא בתור.</p>
        <p class="group-foot lib-policy">נהלי הספרייה: הזמנה אחת ביום, עד 3 שעות, עד 2 בשבוע, ל־2 אנשים לפחות. המקום נשמר 20 דקות. אם לא מגיעים, כדאי לבטל כאן. <a href="${LIB_SITE}" target="_blank" rel="noopener">לאתר ההזמנות של הספרייה</a></p>
        ${S.library?.checkedAt ? `<p class="group-foot">בדיקה אחרונה: ${rel(S.library.checkedAt)}.</p>` : ''}
      </section>
      ${cfg ? libAccountSection() : ''}
    </div>
  </div>`;
}

// The form: weekly rule (day), one-off (date) or one week of a rule (hours and rooms only).
// Rooms are picked in order of preference: the number on each chip is its place in the order.
const LIB_DEFAULT_ROOMS = ['018', '019', '108', '109', '110', '111'];
function libForm(kind, v = {}) {
  const H = S.library?.hours || { open: 8, close: 21, max: 3 };
  const hh = (h) => `${String(h).padStart(2, '0')}:00`;
  const start = v.start || '18:00';
  const end = v.end || '21:00';
  const sel = (v.rooms || (S.library?.rooms || []).filter((r) => LIB_DEFAULT_ROOMS.includes(r.name)).sort((a, b) => LIB_DEFAULT_ROOMS.indexOf(a.name) - LIB_DEFAULT_ROOMS.indexOf(b.name)).map((r) => r.id)).map(Number);
  const opts = (from, to, cur) => Array.from({ length: to - from + 1 }, (_, i) => hh(from + i)).map((x) => `<option ${x === cur ? 'selected' : ''}>${x}</option>`).join('');
  const minDate = ymd(now());
  return `<div class="form lib-form" data-kind="${kind}">
    ${kind === 'rule' ? `<label class="field">יום בשבוע<select name="day">${[0, 1, 2, 3, 4].map((d) => `<option value="${d}" ${Number(v.day ?? 3) === d ? 'selected' : ''}>יום ${DAYS[d]}</option>`).join('')}</select></label>` : ''}
    ${kind === 'once' ? `<label class="field">תאריך<input type="date" name="date" value="${esc(v.date || '')}" min="${minDate}" required data-change="libAvail"></label>` : ''}
    ${kind === 'week' ? `<input type="hidden" name="date" value="${esc(v.date)}">` : ''}
    <div class="two"><label class="field">משעה<select name="start" data-change="libAvail">${opts(H.open, H.close - 1, start)}</select></label>
    <label class="field">עד שעה<select name="end" data-change="libAvail">${opts(H.open + 1, H.close, end)}</select></label></div>
    <fieldset class="lib-pick"><legend>חדרים, לפי סדר העדיפות${S.preview ? `<button type="button" class="info-b" data-action="setInfo" aria-controls="libHint" aria-expanded="false" aria-label="הסבר: בחירת חדרים">${SIC.info}</button>` : ''}</legend>
      <div class="lib-rooms" id="libRooms">${(S.library?.rooms || []).map((r) => {
    const i = sel.indexOf(r.id);
    return `<button type="button" class="lib-room${i >= 0 ? ' on' : ''}" data-action="libPick" data-id="${r.id}" aria-pressed="${i >= 0}">
          <b>${esc(r.name)}</b><small>${r.seats === 3 ? 'כ־3 מקומות' : r.booth ? '2–4 מקומות' : 'כ־5 מקומות'}</small><small class="lib-fl">${esc(r.floor)}</small><i class="lib-rank" aria-hidden="true">${i >= 0 ? i + 1 : ''}</i><span class="lib-taken">תפוס</span></button>`;
  }).join('')}</div>
      <input type="hidden" name="rooms" value="${sel.join(',')}">
      <p class="${S.preview ? 'info-t' : 'hint'}" id="libHint"${S.preview ? ' hidden' : ''}>לוחצים על החדרים לפי הסדר הרצוי. הראשון הוא החדר המועדף; הבאים הם גיבוי אם הוא תפוס.</p>
    </fieldset>
  </div>`;
}
function libPayload(d, kind) {
  const rooms = String(d.rooms || '').split(',').filter(Boolean).map(Number);
  const H = S.library?.hours || { max: 3 };
  const len = Number(d.end.split(':')[0]) - Number(d.start.split(':')[0]);
  if (kind === 'once' && !d.date) { toast('צריך לבחור תאריך.', true); return null; }
  if (len <= 0) { toast('שעת הסיום צריכה להיות אחרי שעת ההתחלה.', true); return null; }
  if (len > H.max) { toast(`הספרייה מאפשרת עד ${H.max} שעות להזמנה.`, true); return null; }
  if (!rooms.length) { toast('צריך לבחור לפחות חדר אחד.', true); return null; }
  const p = { start: d.start, end: d.end, rooms };
  if (kind === 'rule') p.day = Number(d.day);
  if (kind === 'once') p.date = d.date;
  return p;
}
/** In the one-off / one-week form: mark the rooms that are already taken in the chosen hours (public schedule). */
let libAvailSeq = 0;
async function libAvail() {
  const form = document.querySelector('#modal .lib-form');
  if (!form || form.dataset.kind === 'rule') return;
  const date = form.querySelector('[name=date]')?.value;
  const s = Number(form.querySelector('[name=start]').value.split(':')[0]);
  const e = Number(form.querySelector('[name=end]').value.split(':')[0]);
  const chips = [...form.querySelectorAll('.lib-room')];
  chips.forEach((c) => c.classList.remove('taken'));
  if (!date || !(e > s) || new Date(`${date}T12:00`).getTime() > addDays(now(), 8)) return;
  const seq = ++libAvailSeq;
  try {
    const { taken } = await api('GET', `/api/library/availability?date=${encodeURIComponent(date)}`);
    if (seq !== libAvailSeq) return;
    chips.forEach((c) => c.classList.toggle('taken', (taken[c.dataset.id] || []).some((h) => h >= s && h < e)));
  } catch { /* the schedule is unreachable: just don't mark anything */ }
}
async function libMutate(method, path, body, fallback) {
  const before = (S.user.library?.news || []).length;
  const ok = await mutate(method, path, body);
  if (!ok) return false;
  const news = S.user.library?.news || [];
  toast(news.length > before ? news.at(-1).subject : fallback, news.length > before && news.at(-1).ok === false);
  return true;
}
function libOpenForm(kind, v, { title, submit, onSubmit, danger }) {
  openModal({ title, skin: 'indigo', wide: true, body: libForm(kind, v), submit, onSubmit, danger });
  libAvail();
}
Object.assign(actions, {
  goLibrary: () => { location.hash = '#/library'; },
  libAdd: (el) => {
    const kind = el.dataset.kind || (libData().rules.length ? 'once' : 'rule');
    libOpenForm(kind, {}, {
      title: kind === 'rule' ? 'הזמנה קבועה חדשה' : 'הזמנה חד־פעמית', submit: 'שמירה',
      onSubmit: async (d) => { const p = libPayload(d, kind); if (!p) return false; return libMutate('POST', kind === 'rule' ? '/api/library/rules' : '/api/library/bookings', p, 'נשמר. ההזמנה תתבצע לבד ברגע שהיא נפתחת.'); },
    });
  },
  libEditRule: (el) => {
    const r = libData().rules.find((x) => x.id === el.dataset.id);
    if (!r) return;
    libOpenForm('rule', r, {
      title: 'הזמנה קבועה', submit: 'שמירה',
      onSubmit: async (d) => { const p = libPayload(d, 'rule'); if (!p) return false; return libMutate('PUT', `/api/library/rules/${r.id}`, p, 'נשמר. השבועות שעוד לא הוזמנו עודכנו.'); },
      danger: { label: 'מחיקה', onClick: () => mutate('DELETE', `/api/library/rules/${r.id}`, undefined, 'ההזמנה הקבועה נמחקה. מה שכבר הוזמן נשאר.') },
    });
  },
  libOpen: (el) => {
    const id = el.dataset.id;
    const b = libData().bookings.find((x) => x.id === id);
    if (b) openSheet(libSheet(b), el.closest('.g-row') || null, () => { const y = libData().bookings.find((x) => x.id === id); return y && libSheet(y); });
  },
  libEditWeek: (el) => {
    const b = libData().bookings.find((x) => x.id === el.dataset.id);
    if (!b) return;
    closeSheet(() => libOpenForm('week', b, {
      title: `שינוי ל${fmtLongDay(libAt(b.date, b.start))}`, submit: 'שמירה',
      onSubmit: async (d) => { const p = libPayload(d, 'week'); if (!p) return false; return libMutate('PUT', `/api/library/bookings/${b.id}`, p, 'נשמר לשבוע הזה.'); },
    }));
  },
  libCancel: (el) => {
    const b = libData().bookings.find((x) => x.id === el.dataset.id);
    if (!b) return;
    const go = () => mutate('DELETE', `/api/library/bookings/${b.id}`, undefined, b.ref ? 'ההזמנה בוטלה בספרייה' : b.ruleId ? 'מדלגים על השבוע הזה' : 'נמחק');
    if (!b.ref) return closeSheet(go);
    closeSheet(() => openModal({
      title: 'לבטל את ההזמנה?', skin: 'indigo', submit: 'ביטול ההזמנה',
      body: `<p class="sch-confirm">${esc(libRoomName(b.roomId))}, ${esc(fmtLongDay(libAt(b.date, b.start)))}, ${tr(esc(b.start), esc(b.bookedEnd || b.end))}. ההזמנה תבוטל באתר הספרייה והחדר יתפנה לאחרים.</p>`,
      onSubmit: () => { go(); },
    }));
  },
  libRestore: (el) => { const id = el.dataset.id; closeSheet(() => libMutate('PUT', `/api/library/bookings/${id}`, { restore: true }, 'הוחזר. ההזמנה תתבצע בבדיקה הקרובה.')); },
  libAccount: () => openLibAccount(),
  libAccountRemove: () => openModal({ title: 'להסיר את פרטי ההתחברות לספרייה?', skin: 'graphite', body: '<p>האפליקציה תפסיק להזמין חדרים בשמך. הזמנות שכבר בוצעו בספרייה נשארות, וההזמנות הקבועות נשמרות כאן.</p>', submit: 'הסרה', onSubmit: () => { mutate('DELETE', '/api/library/account', undefined, 'פרטי ההתחברות לספרייה הוסרו'); } }),
  libCheck: (el) => withBusy(el, 'בודק…', () => libMutate('POST', '/api/library/check', undefined, 'נבדק. אין כרגע מה להזמין.')),
  libPick: (el) => {
    const box = el.closest('.lib-pick');
    const input = box.querySelector('[name=rooms]');
    let sel = input.value.split(',').filter(Boolean);
    sel = sel.includes(el.dataset.id) ? sel.filter((x) => x !== el.dataset.id) : [...sel, el.dataset.id];
    input.value = sel.join(',');
    box.querySelectorAll('.lib-room').forEach((c) => {
      const i = sel.indexOf(c.dataset.id);
      c.classList.toggle('on', i >= 0);
      c.setAttribute('aria-pressed', String(i >= 0));
      c.querySelector('.lib-rank').textContent = i >= 0 ? String(i + 1) : '';
    });
  },
});
Object.assign(changes, {
  libAvail: () => libAvail(),
  libRuleActive: (el) => mutate('PUT', `/api/library/rules/${el.dataset.id}`, { active: el.checked }, el.checked ? 'ההזמנה הקבועה פעילה' : 'ההזמנה הקבועה כבויה. מה שכבר הוזמן נשאר.'),
});
// ---------- sharing bookings with friends (server: lib/libshare.js + lib/app.js; docs/library-share.md) ----------
// Mutual (owner 2026-12-14): one request; when the friend approves (in הודעות or on the card in your chat together),
// both see each other's day, hours and room, so nobody books the same hours twice. Either stops it, for both.
// Sending the booked rooms into a chat is a plain message, shown and editable before it goes.
const LSH_IC = {
  ask: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8.5" r="3.25"/><path d="M3.25 19.25a5.75 5.75 0 0 1 11.5 0"/><path d="M18.5 8.5v6M15.5 11.5h6"/></svg>',
  chat: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5.25h13a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4.25 3v-3H5.5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z"/></svg>',
};
let libShLast = { friends: [], asks: [], asked: [] };
// The server sends null until it has read the shares; until then the last known ones stay on screen.
const libSh = () => { if (S?.libShares) libShLast = { friends: [], asks: [], asked: [], ...S.libShares }; return libShLast; };
const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || n;
const libOver = (a, b) => a.date === b.date && a.start < b.end && b.start < a.end;
const libEnd = (b) => (b.ref && b.bookedEnd && b.blocked ? b.bookedEnd : b.end);
/** Friends with something at the same hours as this booking of mine. */
const libClash = (b) => libSh().friends.filter((f) => f.items.some((x) => libOver(x, { date: b.date, start: b.start, end: libEnd(b) }))).map((f) => firstName(f.name));
/** My live booking at the same hours as a friend's. */
const libMineAt = (x) => libData().bookings.find((b) => libLive(b) && libOver({ date: b.date, start: b.start, end: libEnd(b) }, x));
const lshWhere = (x) => (x.room ? esc(libRoomName(x.room)) : x.want?.length ? `עוד לא הוזמן · ${esc(libRoomsLine(x.want))}` : 'עוד לא הוזמן');
const lshDay = (x) => { const d = new Date(libAt(x.date, x.start)); return `${DAYS[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}`; };
const lshCount = (n) => (n === 1 ? 'הזמנה אחת' : n ? `${n} הזמנות` : 'אין הזמנות קרובות');
const lshAv = (uid, name) => chatAvatar({ uid, name });
const lshMine = () => libUpcoming().filter(libLive);
const lshAddRow = (label, action, ic) => `<li class="set-row"><button type="button" class="set-btn set-act lib-add" data-action="${action}"><span class="lib-plus" aria-hidden="true">${ic}</span><span class="set-l"><b>${label}</b></span></button></li>`;
const LSH_INFO = 'שולחים לחבר בקשה אחת. כשהוא מאשר, בהודעות או בצ׳אט, שניכם רואים זה את ההזמנות של זה: יום, שעות וחדר בלבד, לא פרטי התחברות ולא אפשרות לשנות. הזמנה שלך באותן שעות כמו של חבר מסומנת, כדי שלא תזמינו פעמיים. כל אחד מכם יכול להפסיק, וזה נפסק לשניכם.';

function lshItemRow(f, x) {
  const at = new Date(libAt(x.date, x.start));
  const st = libMineAt(x) ? '<span class="lib-st lh-warn">גם את/ה</span>' : x.room ? '<span class="lib-st lh-ok">הוזמן</span>' : '<span class="lib-st">מתוכנן</span>';
  return `<li class="set-row"><button type="button" class="set-btn lib-b2" data-action="lshFriend" data-id="${esc(f.id)}">
    <span class="lib-cal" aria-hidden="true"><small>${DAYS_SHORT[at.getDay()]}</small><b>${at.getDate()}</b></span>
    <span class="set-l"><b>${tr(esc(x.start), esc(x.end))}</b><span>${lshWhere(x)}</span></span>${st}${CHEV}</button></li>`;
}
/** The one section: requests to approve, friends and their bookings, requests waiting, and the two actions. */
function lshSection() {
  const v = libSh();
  const asks = v.asks.length ? `<ul class="group">${v.asks.map((a) => `<li class="set-row lsh-ask">${lshAv(a.from, a.fromName)}
      <span class="set-l"><b dir="auto">${esc(a.fromName)}</b><span>רוצה לשתף איתך · ${rel(a.at)}</span></span>
      <span class="lsh-ask-b"><button type="button" class="btn sm primary" data-action="lshApprove" data-id="${esc(a.id)}">אישור</button><button type="button" class="btn sm ghost" data-action="lshDecline" data-id="${esc(a.id)}" aria-label="לא עכשיו: ${esc(a.fromName)}">לא עכשיו</button></span></li>`).join('')}</ul>` : '';
  const friends = v.friends.map((f) => `<ul class="group lsh-friend">
      <li class="set-row"><button type="button" class="set-btn lsh-who" data-action="lshFriend" data-id="${esc(f.id)}">${lshAv(f.uid, f.name)}
        <span class="set-l"><b dir="auto">${esc(f.name)}</b><span>משתפים זה עם זה · ${lshCount(f.items.length)}</span></span>${CHEV}</button></li>
      ${f.items.map((x) => lshItemRow(f, x)).join('')}</ul>`).join('');
  const asked = v.asked.map((r) => `<li class="set-row lsh-ask">${lshAv(r.to, r.toName)}
      <span class="set-l"><b dir="auto">${esc(r.toName)}</b><span>ממתין לאישור · ${rel(r.at)}</span></span>
      <span class="lsh-ask-b"><button type="button" class="btn sm ghost" data-action="lshWithdraw" data-id="${esc(r.id)}" aria-label="ביטול הבקשה ל${esc(r.toName)}">ביטול</button></span></li>`).join('');
  return `<section class="lsh-sec">${secH('שיתוף עם חברים', LSH_INFO)}
    ${asks}${friends}<ul class="group">${asked}${lshAddRow('בקש שיתוף מחבר', 'lshAsk', LSH_IC.ask)}${lshAddRow('שליחת החדרים בצ׳אט', 'lshChat', LSH_IC.chat)}</ul></section>`;
}

// ---- the sheets ----
const lsh = { kind: 'ask', pick: new Set(), q: '', people: null, chats: null, to: 'general', text: '' };
async function lshPeople() {
  if (lsh.people) return;
  try { lsh.people = (await api('GET', '/api/people')).people; } catch (e) { toast(e.message, true); lsh.people = []; }
  if ($('#sheet')?.open) lshListUpdate();
}
function lshTag(u) {
  const v = libSh();
  if (v.friends.some((f) => f.uid === u.uid)) return ['כבר משתפים', true];
  if (v.asked.some((r) => r.to === u.uid)) return ['ביקשת, ממתין לאישור', true];
  if (v.asks.some((a) => a.from === u.uid)) return ['ביקש/ה לשתף איתך', false];
  return ['', false];
}
function lshPeopleList(listOnly = false) {
  const q = lsh.q.trim().toLowerCase();
  const shown = (lsh.people || []).filter((u) => !q || u.name.toLowerCase().includes(q));
  const row = (u) => {
    const on = lsh.pick.has(u.uid), [t, off] = lshTag(u);
    return `<li><button type="button" class="g-row ppl-row${on ? ' on' : ''}" data-action="lshPick" data-uid="${esc(u.uid)}" role="radio" aria-checked="${on}" ${off ? 'disabled' : ''}>${lshAv(u.uid, u.name)}
      <span class="g-main"><span class="g-title" dir="auto">${esc(u.name)}</span>${t ? `<span class="g-sub">${esc(t)}</span>` : ''}</span>
      <span class="pg-box ppl-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span></button></li>`;
  };
  const list = lsh.people == null ? '<p class="quiet" role="status">טוען…</p>' : `<ul class="group ppl-list">${shown.map(row).join('')}</ul>${shown.length ? '' : `<p class="quiet">${(lsh.people || []).length ? 'לא נמצא מישהו בשם הזה.' : 'עוד אין באפליקציה אנשים אחרים.'}</p>`}`;
  if (listOnly) return list;
  return `<label class="search ppl-search"><span class="sr">חיפוש אנשים</span>${IC2.search}<input type="search" id="lshSearch" placeholder="חיפוש לפי שם" value="${esc(lsh.q)}" data-input="lshSearch" autocomplete="off" enterkeyhint="search"></label>
    <div id="lshList">${list}</div>`;
}
function lshGoBtn() {
  const u = lsh.people?.find((x) => lsh.pick.has(x.uid));
  const theirs = u && libSh().asks.some((a) => a.from === u.uid);
  return `<button type="button" class="btn primary wide" data-action="lshGo" ${u ? '' : 'disabled'}>${!u ? 'שליחת בקשה' : theirs ? `אישור השיתוף עם ${esc(firstName(u.name))}` : `שליחת בקשה ל${esc(firstName(u.name))}`}</button>`;
}
// Typing and picking change only the list and the button (owner's iPhone, 2026-12-14): redrawing the whole sheet on
// every letter scrolled it back to the top, under the keyboard, and could drop the keyboard.
function lshListUpdate() {
  const box = $('#lshList');
  if (!box) return lshRedraw();
  box.innerHTML = lshPeopleList(true);
  const go = $('#sheet [data-action=lshGo]');
  if (go) { const tmp = document.createElement('div'); tmp.innerHTML = lshGoBtn(); go.replaceWith(tmp.firstElementChild); }
}
function lshPreview() {
  const items = lshMine();
  if (!items.length) return '<p class="lsh-prev-none">כרגע אין לך הזמנות קרובות. כל הזמנה שתוסיף/י תופיע אצלם.</p>';
  const shown = items.slice(0, 4);
  return `<ul class="lsh-prev" aria-label="מה הם יראו משלך">${shown.map((b) => `<li><b>${esc(lshDay(b))}</b> ${tr(esc(b.start), esc(libEnd(b)))} <span>${b.ref ? esc(libRoomName(b.roomId)) : 'עוד לא הוזמן'}</span></li>`).join('')}${items.length > shown.length ? `<li class="more">ועוד ${items.length - shown.length}</li>` : ''}</ul>`;
}
function lshSheet() {
  if (lsh.kind === 'chat') return lshChatSheet();
  return sheetFrame({
    skin: 'indigo', glyph: LIB_GLYPH, kind: 'חדרי לימוד', title: 'בקש שיתוף מחבר',
    sub: 'כשיאשר/תאשר, תראו זה את ההזמנות של זה',
    body: `<p class="lsh-h">עם מי</p>${lshPeopleList()}<p class="lsh-h">מה יראו משלך</p>${lshPreview()}<p class="hint">רק יום, שעות וחדר. כל אחד מכם יכול להפסיק בכל רגע.</p>`,
    actions: `${lshGoBtn()}<button type="button" class="btn ghost wide" data-action="closeSheet">ביטול</button>`,
  });
}
function lshChatText() {
  const items = lshMine();
  const booked = items.filter((b) => b.ref);
  // "עד", not a dash: in plain Hebrew text a dash between two times shows them in reverse.
  const line = (b) => `• ${lshDay(b)}, ${b.start} עד ${libEnd(b)} · ${b.ref ? libRoomName(b.roomId) : 'עוד לא הוזמן'}`;
  if (!items.length) return '';
  return `החדרים שלי בספרייה (מדעים מדויקים והנדסה):\n${(booked.length ? booked : items).map(line).join('\n')}`;
}
function lshChatSheet() {
  const chats = lsh.chats;
  const opt = (id, name, sub) => {
    const c = chats?.find((x) => x.id === id);
    const av = id !== 'general' && c?.members?.length === 2 ? lshAv(c.members.find((m) => !m.me)?.uid, name) : `<span class="me-av ch-av inb-grp all" aria-hidden="true">${CHAT_IC.group}</span>`;
    return `<li><button type="button" class="g-row ppl-row${lsh.to === id ? ' on' : ''}" data-action="lshTo" data-id="${esc(id)}" role="radio" aria-checked="${lsh.to === id}">${av}
      <span class="g-main"><span class="g-title" dir="auto">${esc(name)}</span>${sub ? `<span class="g-sub">${sub}</span>` : ''}</span>
      <span class="pg-box ppl-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span></button></li>`;
  };
  const none = !lshMine().length;
  const dest = chats?.find((c) => c.id === lsh.to);
  return sheetFrame({
    skin: 'indigo', glyph: LIB_GLYPH, kind: 'חדרי לימוד', title: 'שליחת החדרים בצ׳אט', sub: 'הודעה רגילה, ממך. אפשר לערוך לפני השליחה',
    body: none ? '<p class="lsh-prev-none">כרגע אין לך הזמנות קרובות לשלוח.</p>' : `<label class="field lsh-text">ההודעה<textarea id="lshText" rows="5" dir="auto" maxlength="2000" data-input="lshText">${esc(lsh.text)}</textarea></label>
      <p class="lsh-h">לאן</p>${chats == null ? '<p class="quiet" role="status">טוען…</p>' : `<ul class="group ppl-list">${opt('general', 'כולם', 'כל מי שבאפליקציה יראה')}${chats.map((c) => opt(c.id, convName(c), c.members.length > 2 ? `${c.members.length} משתתפים` : '')).join('')}</ul>`}`,
    actions: `<button type="button" class="btn primary wide" data-action="lshSend" ${none ? 'disabled' : ''}>שליחה${lsh.to === 'general' ? ' לכולם' : dest ? ` ל${esc(convName(dest))}` : ''}</button><button type="button" class="btn ghost wide" data-action="closeSheet">ביטול</button>`,
  });
}
const lshRedraw = () => { if ($('#sheet')?.open) { const f = document.activeElement?.id, pos = document.activeElement?.selectionStart; openSheet(lshSheet(), null); if (f) { const i = document.getElementById(f); i?.focus({ preventScroll: true }); try { i?.setSelectionRange(pos, pos); } catch { /* not text */ } } } };
function lshOpen(kind) {
  Object.assign(lsh, { kind, pick: new Set(), q: '' });
  if (kind === 'chat') { lsh.text = lshChatText(); lsh.to = 'general'; }
  openSheet(lshSheet(), null);
  if (kind === 'chat') {
    api('GET', '/api/convos').then((d) => { lsh.chats = d.convos || []; }).catch(() => { lsh.chats = []; }).then(() => { if (lsh.kind === 'chat') lshRedraw(); });
  } else lshPeople();
}
// A friend: their bookings (any clash spelled out), message them, stop sharing.
function lshFriendSheet(f) {
  return sheetFrame({
    skin: 'indigo', glyph: LIB_GLYPH, kind: 'שיתוף עם חברים', title: `<span dir="auto">${esc(f.name)}</span>`,
    sub: `משתפים זה עם זה · מ${rel(f.at)}`,
    body: `${f.items.length ? `<ul class="sh-list">${f.items.map((x) => { const mine = libMineAt(x); return shRow(IC3.clock, esc(lshDay(x)), `${tr(esc(x.start), esc(x.end))} · ${lshWhere(x)}${mine ? `<span class="lsh-clash lsh-clash-l">גם לך הזמנה: ${tr(esc(mine.start), esc(libEnd(mine)))}</span>` : ''}`); }).join('')}</ul>` : '<p class="sh-note">אין לו/ה כרגע הזמנות קרובות.</p>'}
      <p class="sh-note">${esc(firstName(f.name))} רואה גם את שלך: יום, שעות וחדר. הפסקה עוצרת את השיתוף לשניכם.</p>`,
    actions: `<button type="button" class="btn primary wide" data-action="lshDm" data-uid="${esc(f.uid)}">הודעה ל${esc(firstName(f.name))}</button>
      <button type="button" class="btn danger wide" data-action="lshStop" data-id="${esc(f.id)}">הפסקת השיתוף</button>`,
  });
}
// In a chat: the request is a card with the buttons; it shows where things stand now.
function lshCardHtml(m) {
  const v = libSh();
  const mine = m.uid === chat.me;
  const other = mine ? chat.convo?.members?.find((x) => !x.me)?.uid : m.uid;
  if (v.friends.some((f) => f.uid === other)) return '<div class="ch-card ok"><span>✓ משתפים חדרי לימוד</span><a href="#/library">לספרייה</a></div>';
  if (!mine && v.asks.some((a) => a.id === m.card.req)) return `<div class="ch-card"><button type="button" class="btn sm primary" data-action="lshApprove" data-id="${esc(m.card.req)}">אישור</button><button type="button" class="btn sm ghost" data-action="lshDecline" data-id="${esc(m.card.req)}">לא עכשיו</button></div>`;
  if (mine && v.asked.some((r) => r.id === m.card.req)) return '<div class="ch-card"><span>ממתין לאישור</span></div>';
  return '<div class="ch-card"><span>הבקשה כבר לא פעילה</span></div>';
}
// Requests and approvals as notices in הודעות (made from the request or the share itself).
const lshNews = () => {
  const v = libSh();
  return [
    ...v.asks.map((a) => ({ id: `lsq-${a.id}-${a.at}`, source: 'library', ask: a.id, subject: `${a.fromName} רוצה לשתף איתך את חדרי הלימוד`, message: 'אם תאשר/י, תראו זה את ההזמנות של זה בספרייה: יום, שעות וחדר בלבד. ככה לא תזמינו פעמיים לאותן שעות. כל אחד מכם יכול להפסיק בכל רגע.', time: a.at, ok: true, courseId: null })),
    ...v.friends.filter((f) => f.askedByMe).map((f) => ({ id: `lsp-${f.id}`, source: 'library', pair: f.id, subject: `${f.name} אישר/ה את שיתוף החדרים`, message: 'מעכשיו אתם רואים זה את ההזמנות של זה, בחדרי לימוד ← שיתוף עם חברים.', time: f.at, ok: true, courseId: null })),
  ];
};
const lshDone = (fn) => () => { if ($('#sheet')?.open) closeSheet(fn); else fn(); };
Object.assign(actions, {
  lshAsk: () => lshOpen('ask'),
  lshChat: () => lshOpen('chat'),
  lshPick: (el) => { const uid = el.dataset.uid; lsh.pick = lsh.pick.has(uid) ? new Set() : new Set([uid]); lshListUpdate(); },
  lshTo: (el) => { lsh.to = el.dataset.id; lshRedraw(); },
  lshGo: async (el) => {
    const u = lsh.people?.find((x) => lsh.pick.has(x.uid));
    if (!u) return;
    const theirs = libSh().asks.some((a) => a.from === u.uid);
    await withBusy(el, 'שולח…', async () => {
      if (await mutate('POST', '/api/library/requests', { to: u.uid }, theirs ? `מעכשיו את/ה ו${firstName(u.name)} משתפים` : `הבקשה נשלחה ל${firstName(u.name)}, בהודעות ובצ׳אט`)) closeSheet();
    });
  },
  lshSend: async (el) => {
    const text = String($('#lshText')?.value ?? lsh.text).trim();
    if (!text) { toast('ההודעה ריקה.', true); return; }
    const dest = lsh.to;
    await withBusy(el, 'שולח…', async () => {
      try {
        await api('POST', dest === 'general' ? '/api/chat' : `/api/convos/${encodeURIComponent(dest)}/chat`, { text });
        closeSheet();
        toast(dest === 'general' ? 'נשלח לכולם' : `נשלח ל${convName(lsh.chats?.find((c) => c.id === dest))}`);
      } catch (e) { toast(e.message, true); }
    });
  },
  lshApprove: (el) => { const id = el.dataset.id; lshDone(() => mutate('POST', `/api/library/requests/${id}/approve`, undefined, 'אושר. מעכשיו אתם רואים זה את ההזמנות של זה'))(); },
  lshDecline: (el) => { const id = el.dataset.id; lshDone(() => mutate('DELETE', `/api/library/requests/${id}`, undefined, 'הבקשה הוסרה'))(); },
  lshWithdraw: (el) => mutate('DELETE', `/api/library/requests/${el.dataset.id}`, undefined, 'הבקשה בוטלה'),
  lshFriend: (el) => { const id = el.dataset.id; const f = libSh().friends.find((x) => x.id === id); if (f) openSheet(lshFriendSheet(f), el, () => { const y = libSh().friends.find((x) => x.id === id); return y && lshFriendSheet(y); }); },
  lshStop: (el) => { const id = el.dataset.id; closeSheet(() => mutate('DELETE', `/api/library/shares/${id}`, undefined, 'השיתוף הופסק, לשניכם')); },
  lshDm: (el) => convOpenWith([el.dataset.uid]),
});
// On a phone the keyboard takes half the screen: the search moves to the top of the sheet so the names stay in view.
function lshSearchUp(input) {
  setTimeout(() => {
    const body = input.closest('.sh-body');
    if (!body || !input.isConnected) return;
    body.scrollTo({ top: Math.max(0, body.scrollTop + input.closest('.ppl-search').getBoundingClientRect().top - body.getBoundingClientRect().top - 8), behavior: REDUCED() ? 'auto' : 'smooth' });
  }, 320); // after the keyboard has come up and the sheet has shrunk
}
document.addEventListener('focusin', (e) => { if (e.target.id === 'lshSearch') lshSearchUp(e.target); });
document.addEventListener('pointerup', (e) => { if (e.target.id === 'lshSearch') lshSearchUp(e.target); });
Object.assign(inputs, {
  lshSearch: (el) => { lsh.q = el.value; lshListUpdate(); },
  lshText: (el) => { lsh.text = el.value; },
});
// The course page's Zoom rows (crsZoom, above): copy a link. Registered here, after `actions` exists.
Object.assign(actions, {
  zoomFold: (el) => { // opens or closes in place (no redraw), and remembers it for every course
    ui.zoomOpen = !ui.zoomOpen;
    saveUi();
    document.querySelectorAll('.zm:not(.lrn-row)').forEach((x) => x.classList.toggle('open', ui.zoomOpen));
    document.querySelectorAll('.zm-head').forEach((b) => b.setAttribute('aria-expanded', String(ui.zoomOpen)));
  },
  zoomAdd: (el) => { const c = course(el.dataset.c); if (c) zoomForm(c, null); },
  zoomEdit: (el) => { const c = course(el.dataset.c); const z = c && zoomOf(c.id).find((x) => x.canEdit && x.zid === el.dataset.z); if (z) zoomForm(c, z); },
  zoomCopy: async (el) => {
    const z = zoomOf(el.dataset.c)[Number(el.dataset.i)];
    if (!z) return;
    try { await navigator.clipboard.writeText(z.url); toast('הקישור הועתק'); } catch { toast('אי אפשר להעתיק כאן.', true); }
  },
});
Object.assign(VIEWS, { library: viewLibrary });
Object.assign(TITLES, { library: 'חדרי לימוד' });
Object.assign(ROUTE_SKIN, { library: 'indigo' });

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const fn = actions[el.dataset.action];
  if (!fn) return;
  if (el.tagName === 'A' || el.tagName === 'BUTTON') e.preventDefault();
  if (HAPTIC_ACTIONS.has(el.dataset.action)) haptic();
  fn(el, e);
});
document.addEventListener('click', (e) => { if (e.target.closest('.tabbar a[data-nav]')) haptic(); });
document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change]');
  if (el && changes[el.dataset.change]) changes[el.dataset.change](el, e);
  // Prefill lecturer when a course is chosen in the class form
  if (e.target.matches('[data-fill-lecturer]')) {
    const form = e.target.form;
    const c = course(e.target.value);
    if (c && form.lecturer && !form.lecturer.value) form.lecturer.value = c.contacts?.[0] || '';
  }
});
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input]');
  if (el && inputs[el.dataset.input]) inputs[el.dataset.input](el, e);
});
document.addEventListener('submit', (e) => {
  const sf = e.target.closest('[data-form="signin"]');
  if (sf) { e.preventDefault(); signin(sf); }
});
document.addEventListener('dragover', (e) => { const d = e.target.closest('[data-drop]'); if (d) { e.preventDefault(); d.classList.add('over'); } });
document.addEventListener('dragleave', (e) => { e.target.closest?.('[data-drop]')?.classList.remove('over'); });
document.addEventListener('drop', (e) => {
  const d = e.target.closest('[data-drop]');
  if (!d) return;
  e.preventDefault();
  d.classList.remove('over');
  if (e.dataTransfer.files.length) uploadFiles(e.dataTransfer.files);
});
window.addEventListener('pagehide', () => {
  if (!notesDirty) return;
  fetch(`/api/notes/${notesDirty.cid}`, { method: 'PUT', keepalive: true, headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ text: notesDirty.text }) });
});
window.addEventListener('hashchange', async (e) => {
  await flushNotes();
  await routeSwap(async () => { await render(); window.scrollTo(0, 0); }, e.oldURL);
  $('#app').focus({ preventScroll: true });
});

// ---------- the app polish, in preview (docs/app-polish.md) ----------
// Only where the server says S.preview (the owner for now). The device remembers it (localStorage mo-preview), so the
// next opening paints the softer look (index.html) and the last data before the server answers. Everyone else: no
// service worker (one left from an earlier preview is removed), no saved data, today's look and motion.
const PV_KEY = 'mo-preview';
const DATA_CACHE = 'mo-data';
const LAST_URL = '/__last-state';
const pvDevice = () => { try { return localStorage.getItem(PV_KEY) === '1'; } catch { return false; } };
let offlineAt = 0;      // > 0: showing the data saved at that time, the server not reached yet
let pushHere = null;    // this device has a push subscription: true / false / null (not known yet)
let swUpdated = false;  // the service worker fetched a new version: switch to it when the app goes to the background
let pvApplied = null;

function applyPreview(on) {
  document.documentElement.classList.toggle('v2', on);
  if (pvApplied === on) return;
  pvApplied = on;
  try { if (on) localStorage.setItem(PV_KEY, '1'); else localStorage.removeItem(PV_KEY); } catch { /* private mode */ }
  if (!('serviceWorker' in navigator)) return;
  if (!on) {
    navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    window.caches?.keys().then((ks) => ks.filter((k) => k.startsWith('mo-')).forEach((k) => caches.delete(k))).catch(() => {});
    return;
  }
  navigator.serviceWorker.register('/sw.js').catch((e) => console.warn('sw:', e.message));
  if ('PushManager' in window) {
    navigator.serviceWorker.ready.then((r) => r.pushManager.getSubscription()).then((sub) => {
      const was = pushHere;
      pushHere = !!sub;
      if (was !== pushHere && currentRoute() === 'settings' && $('#modal').hidden && !sheetEl.open) render();
    }).catch(() => {});
  }
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', (e) => {
    if (e.data?.type === 'updated') swUpdate();
    if (e.data?.type === 'open' && typeof e.data.url === 'string') { const u = new URL(e.data.url); if (u.origin === location.origin && u.hash) location.hash = u.hash; }
  });
  // A new service worker took over (a new sw.js): what is on screen came from the old one.
  const hadWorker = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadWorker) swUpdate(); });
}
// A new version is in. In the first seconds after opening, before anything was touched, switch to it at once (that is
// "opening the app"); later, the next time the app goes to the background, so nothing jumps under a finger.
let touched = false;
addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true });
function swUpdate() {
  swUpdated = true;
  if (!touched && performance.now() < 8000 && !sheetEl.open && $('#modal').hidden && !notesDirty) location.reload();
}
document.addEventListener('visibilitychange', () => { if (document.hidden && swUpdated && !notesDirty) location.reload(); });

async function saveLastState(st) {
  if (!st?.preview || !window.caches) return;
  try { await (await caches.open(DATA_CACHE)).put(LAST_URL, new Response(JSON.stringify({ at: Date.now(), st }), { headers: { 'content-type': 'application/json' } })); } catch { /* full or private */ }
}
async function lastState() {
  if (!pvDevice() || !window.caches) return null;
  try { const r = await (await caches.open(DATA_CACHE)).match(LAST_URL); return r ? await r.json() : null; } catch { return null; }
}
function forgetLastState() { stateTag = ''; window.caches?.delete(DATA_CACHE).catch(() => {}); }

// GET /api/state. Preview, with a state already on screen: asks "changed since?" (ETag); null = no change.
let stateTag = '';
async function stateFetch() {
  if (!pvDevice() || !S || offlineAt) { const st = await api('GET', '/api/state'); stateTag = ''; return st; }
  let res;
  try { res = await fetch('/api/state', { headers: { 'x-mo': '1', 'x-mo-d': MO_D, ...(stateTag ? { 'if-none-match': stateTag } : {}) } }); } catch { throw new Error('לא הצלחנו להתחבר לשרת. אפשר לנסות שוב בעוד רגע.'); }
  if (res.status === 304) return null;
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'auth') { showLogin(); throw new Error('צריך להיכנס שוב'); }
  if (!res.ok) throw new Error(data.error || `משהו השתבש (${res.status})`);
  stateTag = res.headers.get('etag') || '';
  if (data?.moodle && 'contentsRev' in data.moodle) withContents(data);
  return data;
}

// Moving between screens: the page slides a little toward where you are going (RTL: the next tab is to the left) while
// the bars stay put. Preview only, and never with reduced motion or a sheet open.
const ROUTE_ORDER = ['today', 'timetable', 'planner', 'social', 'materials'];
const routeOf = (u) => { const r = String(u || '').split('#')[1]?.replace(/^\/?/, '').split('?')[0] || ''; return VIEWS[r] ? r : u ? 'today' : null; };
async function routeSwap(update, oldUrl) {
  const to = currentRoute();
  const from = routeOf(oldUrl);
  // How deep a screen is: a Settings page (?p=…), a course (?c=…), a Drive folder (?p=a.b.c, one level per id).
  const subOf = (u) => { const m = /[?&][pc]=([\w.-]+)/.exec(String(u || '').split('#')[1] || ''); return m ? m[1].split('.').length : 0; };
  const inner = from === to && ['settings', 'materials', 'drive'].includes(to) && subOf(oldUrl) !== subOf(location.href);
  if (!document.documentElement.classList.contains('v2') || REDUCED() || sheetEl.open || !from || (from === to && !inner)) { await update(); return; }
  const a = ROUTE_ORDER.indexOf(from), b = ROUTE_ORDER.indexOf(to);
  const dir = inner ? (subOf(location.href) > subOf(oldUrl) ? 'fwd' : 'back') : a >= 0 && b >= 0 ? (b > a ? 'fwd' : 'back') : b < 0 ? 'fwd' : 'back'; // a deeper screen counts as forward
  // No View Transition (owner 2026-11-26: "sometimes the frost disappears when changing tabs"): during one the bars
  // need a view-transition-name, which makes them backdrop roots, and they are drawn from a snapshot without their
  // blur; taking the snapshot also costs time on a phone. Instead only the new screen moves: <main>'s enter animation
  // slides it in from the side it comes from (--vt-x from data-dir), and the bars are never touched.
  document.documentElement.dataset.dir = dir;
  await update();
  if (inner) { const app = $('#app'); app.classList.remove('enter'); void app.offsetWidth; app.classList.add('enter'); } // same route: render did not run it
}

// Preview: a change shows the moment it is made, and the server's answer (with the new plan) settles it a beat later.
// On failure that answer never comes, mutate's toast says so and the next refresh puts the truth back.
function optimistic(change) {
  if (!document.documentElement.classList.contains('v2') || !S) return;
  try { change(); render(); } catch { /* the server's answer still decides */ }
}

// Haptics (preview, iPhone): Safari has no vibration API, but toggling a native switch gives iOS 18's light tick. A
// hidden one is toggled on the moments that matter: a tab, marking done, the main actions in a sheet.
const HAPTIC_ACTIONS = new Set(['taskDoneSheet', 'closeSheet', 'pushOn', 'pushTest']);
function haptic() {
  if (!document.documentElement.classList.contains('v2') || !/iPhone|iPad/.test(navigator.userAgent)) return;
  let l = document.getElementById('hapt');
  if (!l) {
    l = document.createElement('label');
    l.id = 'hapt';
    l.setAttribute('aria-hidden', 'true');
    l.style.cssText = 'position:fixed;inset-inline-start:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none;overflow:hidden';
    l.innerHTML = '<input type="checkbox" switch tabindex="-1">';
    document.body.append(l);
  }
  l.click();
}

// Push notifications (Settings → התראות). iPhone: only in the app opened from the Home Screen (iOS 16.4+).
const b64u = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (t.length % 4)) % 4)), (c) => c.charCodeAt(0));
const PUSH_KIND_LABEL = { library: ['חדר בספרייה', 'הוזמן, הוארך, או שהשעה נתפסה; חבר ששיתף או ביקש'], deadlines: ['הגשות של מחר', 'סיכום ב־20:00 בערב שלפני'], news: ['הודעות חדשות בקורסים', 'מהפורום של כל קורס מוצג'], daily: ['חדשות הבוקר', 'הכותרת הראשית, כשהחדשות של היום מוכנות'] };
const BELL_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.75 16.25V11a5.25 5.25 0 0 1 10.5 0v5.25l1.5 1.75H5.25z"/><path d="M10 20.25a2.2 2.2 0 0 0 4 0"/></svg>';
function pushSection() {
  const p = S.push;
  const can = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const iosBrowser = /iPhone|iPad|iPod/.test(navigator.userAgent) && !(matchMedia('(display-mode: standalone)').matches || navigator.standalone);
  if (!p.configured) return `<section>${secH('מכשיר', 'חסרים מפתחות VAPID בהגדרות של Vercel.')}<ul class="group">${valRow('עוד לא הוגדרו בשרת', '')}</ul></section>`;
  if (iosBrowser || !can) return `<section>${secH('מכשיר', iosBrowser ? 'באייפון התראות עובדות רק מהאפליקציה במסך הבית: שיתוף ← הוספה למסך הבית, ואז לפתוח משם.' : 'הדפדפן הזה לא תומך בהתראות.')}<ul class="group">${valRow('לא זמין כאן', '')}</ul></section>`;
  const kinds = `<section>${secH('מה לשלוח', `חדר בספרייה: הוזמן, הוארך, או שהשעה נתפסה. הגשות של מחר: סיכום אחד ב־20:00. הודעות: מהפורום של כל קורס מוצג.${S.lab ? ' חדשות הבוקר: הכותרת הראשית, אחרי 07:00, ומספר קטן על סמל האפליקציה עד שקוראים.' : ''} בין 23:00 ל־07:00 לא נשלח כלום; ההתראות מחכות לבוקר.`)}
        <ul class="group">${Object.entries(PUSH_KIND_LABEL).filter(([k]) => k !== 'daily' || S.lab).map(([k, [b]]) => setRow(`pk-${k}`, b, switchOnly(`data-change="pushPref" data-k="${k}" id="pk-${k}"`, b, p.prefs?.[k] !== false))).join('')}</ul></section>`;
  const others = p.devices - (pushHere ? 1 : 0);
  const dev = `<section>${secH('מכשיר', 'ההתראות מגיעות לכל מכשיר שהופעלו בו, עד 5 מכשירים. כל מכשיר מכבים בנפרד.')}
        <ul class="group">${pushHere
    ? `${valRow('במכשיר הזה', 'פעילות')}${actRow('שליחת התראת בדיקה', 'data-action="pushTest"')}`
    : `${actRow('הפעלת התראות במכשיר הזה', 'data-action="pushOn"')}${others > 0 ? valRow('מכשירים אחרים', String(others)) : ''}`}</ul></section>`;
  return `${dev}${pushHere || p.devices ? kinds : ''}${pushHere ? `<ul class="group">${actRow('כיבוי במכשיר הזה', 'data-action="pushOff"', { danger: true, center: true })}</ul>` : ''}`;
}
async function pushEnable() {
  try {
    // First, straight from the tap: iOS asks only inside the gesture.
    const perm = await Notification.requestPermission();
    if (perm !== 'granted') { toast(perm === 'denied' ? 'ההתראות חסומות. אפשר להפעיל אותן בהגדרות המכשיר ← התראות ← Moodle+.' : 'ההתראות לא הופעלו.', true); return; }
    const reg = await navigator.serviceWorker.ready;
    const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(S.push.publicKey) });
    S = await api('POST', '/api/push/subscribe', { subscription: sub.toJSON() });
    pushHere = true;
    await render();
    toast('ההתראות הופעלו');
  } catch (e) { toast(e.message || 'לא הצלחנו להפעיל התראות.', true); }
}
async function pushDisable() {
  try {
    const sub = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
    if (sub) { S = await api('DELETE', '/api/push/subscribe', { endpoint: sub.endpoint }); await sub.unsubscribe(); }
    pushHere = false;
    await render();
    toast('ההתראות כובו במכשיר הזה');
  } catch (e) { toast(e.message, true); }
}

async function refresh({ allowAutoSync = false } = {}) {
  gmailReturn();
  // Preview: paint the last data this device saw right away, then the server's answer replaces it.
  if (!S && allowAutoSync) {
    const last = await lastState();
    if (last?.st) { S = last.st; offlineAt = last.at; document.body.classList.remove('locked'); hostedCloud = !!S.hosted?.cloud; render(); }
  }
  try {
    const fresh = await stateFetch();
    if (!fresh) return; // preview: nothing changed since the last answer, nothing to redraw
    S = fresh;
  } catch (e) {
    if (document.body.classList.contains('locked')) return; // sign-in screen is showing
    if (S && pvDevice()) { toast(offlineAt ? `אין חיבור. מוצג המידע מ־${fmtTime(offlineAt)}` : 'אין חיבור לרשת. מוצג המידע האחרון.'); return; }
    $('#app').innerHTML = errorState(e.message || 'לא הצלחנו להתחבר לשרת. אפשר לנסות שוב בעוד רגע.');
    return;
  }
  offlineAt = 0;
  applyPreview(!!S.preview);
  document.documentElement.classList.toggle('lab', !!S.lab); // owner-only trials (html.lab), after the polish went to everyone
  applyPalette();
  syncBadge();
  saveLastState(S);
  document.body.classList.remove('locked');
  hostedCloud = !!S.hosted?.cloud;
  // Plans are computed on the server; tell it which time zone "09:00" means.
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (tz && !S.user.settings.timeZone) {
    try { S = await api('PUT', '/api/settings', { timeZone: tz }); } catch { /* keep going */ }
  }
  render();
  if (allowAutoSync && !intro() && !welcome()) whatsNew();
  // The owner's app also fetches the feedback friends sent; it joins the alerts when it arrives.
  if (S.isOwner) fbLoad().then((changed) => { if (changed && $('#modal').hidden && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '') && ['today', 'news'].includes(currentRoute())) render(); else if (changed) renderChrome(); });
  // Opening the app (e.g. on your phone) syncs if the data is stale.
  const hours = Number(S.user.settings.autoSyncHours) || 0;
  if (allowAutoSync && S.connection && hours && !S.syncing && (!S.moodle.syncedAt || Date.now() - S.moodle.syncedAt > hours * 3600_000)) {
    S.syncing = true;
    renderChrome();
    try { S = await api('POST', '/api/sync'); render(); } catch (e) { S.syncing = false; renderChrome(); toast(`הסנכרון נכשל: ${e.message}`, true); }
  }
}

// A personal welcome on opening the app: only for someone whose state has user.welcome = { messages: [...] }
// (written by hand into that person's state, docs/welcome.md). Each opening shows the next message, cycling;
// the position is kept on this device. Coming back after WELCOME_AWAY_MS in the background counts as opening.
const WELCOME_KEY = 'mo-welcome';
const WELCOME_AWAY_MS = 10 * 60_000;
let hiddenAt = 0;
function welcome() {
  const msgs = (S?.user?.welcome?.messages || []).filter((m) => typeof m === 'string' && m.trim());
  if (!msgs.length || sheetEl.open || !$('#modal').hidden) return false;
  let i = 0;
  try { i = Number(localStorage.getItem(WELCOME_KEY)) || 0; localStorage.setItem(WELCOME_KEY, String(i + 1)); } catch { /* private mode */ }
  openSheet(sheetFrame({
    skin: 'indigo', glyph: '👋', kind: 'ברוך הבא',
    title: esc(msgs[i % msgs.length]),
    actions: '<button type="button" class="btn primary wide" data-action="closeSheet">יאללה</button>',
  }));
  return true;
}

// ---------- מה חדש (owner 2026-12-05: "a one time small popup that lists the new features … also a section in the
// settings"; docs/whats-new.md). Each round has an id (its date): the popup shows once per person when their
// settings.seenNew is older (kept on the server, so a second device does not show it again). Settings → מה חדש lists
// every round. Only the owner sees any of it until WHATS_NEW_FOR_ALL is true (then a deploy). ----------
const WHATS_NEW_FOR_ALL = true; // owner 2026-12-05: "you can show it to anyone now"
const SPARK_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z"/><path d="M18.5 15.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/></svg>';
// A function: the icons below are defined further down this file.
let wnList = null;
const wnRounds = () => (wnList ||= [{
  id: '2026-12-05', when: 'דצמבר 2026',
  big: [
    { ic: IC2.upload, c: 'blue', t: 'הגשה מכאן', s: 'מגישים עבודה ישר מהאפליקציה, בלי Moodle.', d: 'מגישים עבודה ישר מהאפליקציה: נכנסים למטלה בשיעורי בית, מצרפים קובץ ומגישים, בלי לפתוח את Moodle.', href: '#/planner' },
    { ic: SIC.check, c: 'green', t: 'תרגילים לא להגשה', s: 'תרגילי הבית מחומרי הקורס, בשיעורי בית.', d: 'תרגילי הבית מחומרי הקורס, אלה שלא מגישים, מחכים בשיעורי בית. מסמנים מה כבר פתרת.', href: '#/planner' },
  ],
  more: [
    { ic: IC3.person, c: 'orange', t: 'תמונה משלך', d: 'מעלים תמונת פרופיל במקום הדמות.', action: 'profile' },
    { ic: IC3.clock, c: 'teal', t: 'זמן לימוד בלחיצה', d: 'לחיצה על שעה פנויה במערכת השעות מוסיפה זמן לימוד.', href: '#/timetable' },
    { ic: MAC_IC, c: 'gray', t: 'Moodle+ ל־Mac', d: 'אפליקציה ל־Mac שמתעדכנת לבד.', href: '#/settings?p=mac', mac: true },
    { ic: NEWS_IC, c: 'red', t: 'חדשות: החדש למעלה', d: 'בחדשות היומיות, הסיפורים החדשים ראשונים.', href: '#/daily', lab: true },
  ],
}]);
const whatsNewOn = () => !!S && (WHATS_NEW_FOR_ALL || !!S.isOwner);
const wnShown = (x) => (!x.until || Date.now() < paletteEnds(x.until)) && (!x.mac || MAC_BROWSER) && (!x.lab || !!S?.lab);
const wnUnseen = () => whatsNewOn() && String(S.user.settings.seenNew || '') < wnRounds()[0].id;
const wnLink = (x) => (x.action ? `data-action="${x.action}"` : `href="${x.href}" data-action="go" data-href="${x.href}"`);
const wnIc = (x) => `<span class="whn-ic" style="--ai: ${AI[x.c]}">${x.ic}</span>`;
function wnSheet() {
  const r = wnRounds()[0], items = r.big.filter(wnShown);
  return sheetFrame({
    skin: 'indigo', tone: 'compact', glyph: SPARK_IC, kind: 'מה חדש',
    title: macLtr('מה חדש ב־Moodle+'), sub: `${items.length === 1 ? 'דבר אחד חדש' : `${items.length} דברים חדשים`} · ${r.when}`,
    body: `<ol class="whn">${items.map((x, i) => `<li style="--i: ${i}"><a class="whn-i" ${wnLink(x)}>${wnIc(x)}<span class="whn-t"><b>${macLtr(x.t)}</b><span>${macLtr(x.s || x.d)}</span></span><span class="whn-go">${IC3.chevL}</span></a></li>`).join('')}</ol>`,
    actions: `<button type="button" class="btn primary wide" data-action="closeSheet">יאללה</button>
      <a class="btn ghost wide" href="#/settings?p=new" data-action="go" data-href="#/settings?p=new">עוד חידושים</a>`,
  });
}
function wnMarkSeen() {
  const id = wnRounds()[0].id;
  if (String(S.user.settings.seenNew || '') >= id) return;
  S.user.settings.seenNew = id;
  api('PUT', '/api/settings', { seenNew: id }).catch(() => { /* shows again next time; harmless */ });
}
// On opening the app, after the personal welcome (one popup at a time). Someone who has never synced is new to the
// whole app: nothing is "new" to them, so it is marked seen without showing.
function whatsNew() {
  if (!wnUnseen() || sheetEl.open || !$('#modal').hidden) return;
  if (!S.moodle.syncedAt) { wnMarkSeen(); return; }
  if (!wnRounds()[0].big.some(wnShown)) return;
  wnMarkSeen();
  openSheet(wnSheet());
}
// ---------- Welcome and tour (owner 2026-12-13, docs/intro.md): "a small popup on the first signin – a welcome message
// and letting you choose a theme 'make it yours', with a small button to show you around and a small button to skip it…
// a short guide on the app's features with a guiding shadow on each feature… skip at any phase… only on the Mac version".
// The server marks a first sign-in as settings.intro = 'pending'; the first opening on the Mac layout shows it once and
// marks it 'done'. Settings → סיור באפליקציה shows it again. ----------
const INTRO_STEPS = [
  { nav: 'today', s: 'מה מחכה לך היום: השיעורים, ההגשות הקרובות ומה כדאי לעשות עכשיו.' },
  { nav: 'week', s: 'כל השבוע במבט אחד: שיעורים, הגשות ומבחנים. לחיצה על שעה פנויה מוסיפה זמן לימוד.' },
  { nav: 'timetable', s: 'מערכת השעות השבועית שלך. אפשר לבנות מערכת חדשה, לשמור כמה גרסאות ולבחור איזו פעילה.' },
  { nav: 'planner', s: 'כל ההגשות מ־Moodle לפי מועד. פותחים מטלה כדי לראות את הקובץ שלה, להגיש ישר מכאן או לסמן שסיימת.' },
  { nav: 'study', s: 'המבחנים שלך, עם ספירה לאחור וזמן הכנה.' },
  { nav: 'materials', s: 'כל חומרי הקורסים. קבצים נפתחים כאן בלי להיכנס ל־Moodle, ואפשר להוריד נושא שלם בבת אחת.' },
  { nav: 'news', s: 'הודעות המרצים ועדכונים מ־Moodle, במקום אחד.' },
  { nav: 'social', s: 'צ׳אט עם החברים מהקורסים, בקבוצה או בפרטי.' },
  // in the sidebar's folding bottom section: the tour opens it for these (and folds it back at the end)
  { nav: 'library', fold: true, s: 'חדרי לימוד בספרייה למדעים מדויקים והנדסה. בוחרים שעות וחדרים, והבוט מזמין לך חדר ברגע שההזמנה נפתחת.' },
  { nav: 'career', fold: true, s: 'משרות פתוחות בהנדסת חשמל, ומה כל תפקיד משלם.' },
  { nav: 'progress', fold: true, s: 'הנושאים של כל קורס לפי הסילבוס. מסמנים מה כבר למדת ורואים כמה נשאר עד המבחן.' },
  { nav: 'settings', s: 'כאן משנים צבע ומראה, מחברים את Claude ועוד. האפליקציה מסתנכרנת עם Moodle לבד, כמה פעמים ביום.' },
];
// The swatches as five colours, each over its glass twin (PALETTES order: colour, then '<colour>-glass').
const INTRO_COLS = [['purple', 'glass'], ['orange', 'orange-glass'], ['sea', 'sea-glass'], ['forest', 'forest-glass'], ['peach', 'peach-glass']];
let introEl = null;
let introBack = null; // where the tour started, to return to when it ends
let introFolded = false; // the tour opened the sidebar's bottom section, to fold it back when it ends
let introKeys = null;
const introNav = (k) => $(`#sb [data-nav="${k}"]`);
function intro() {
  if (!S || !isMac() || S.user.settings.intro !== 'pending' || S.connection?.demo || sheetEl.open || !$('#modal').hidden) return false;
  S.user.settings.intro = 'done';
  api('PUT', '/api/settings', { intro: 'done' }).catch(() => { /* shows again next time; harmless */ });
  wnMarkSeen(); // everything is new to them: no "what's new" next time
  introOpen();
  return true;
}
function introClose() {
  if (introKeys) document.removeEventListener('keydown', introKeys, true);
  window.removeEventListener('resize', introPlace);
  introKeys = null;
  const el = introEl;
  introEl = null;
  if (!el) return;
  el.classList.add('out');
  setTimeout(() => el.remove(), REDUCED() ? 0 : 180);
}
function introShell(cls, html, onKey) {
  introClose();
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  el.addEventListener('click', (e) => { const b = e.target.closest('[data-intro]'); if (b) introDo(b.dataset.intro, b); });
  document.body.append(el);
  introEl = el;
  introKeys = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); introDo('skip'); return; }
    if (onKey?.(e)) { e.preventDefault(); e.stopImmediatePropagation(); }
    else if (e.key === 'Tab') { // keep focus inside
      const f = [...el.querySelectorAll('button')].filter((b) => !b.disabled && b.offsetParent);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  };
  document.addEventListener('keydown', introKeys, true);
  return el;
}
function introOpen() {
  const first = String(S.profile?.name || '').trim().split(/\s+/)[0];
  const cur = S.user.settings.palette || 'purple';
  const name = (k) => PALETTES.find(([x]) => x === k)?.[1] || '';
  const sw = (k) => `<button type="button" class="intro-sw" role="radio" aria-checked="${cur === k}" data-intro="pal" data-k="${k}" title="${esc(name(k))}" aria-label="${esc(name(k))}"><span style="background:${PALETTES.find(([x]) => x === k)[2]}"></span></button>`;
  const pref = themePref();
  const el = introShell('intro', `<div class="intro-card" role="dialog" aria-modal="true" aria-labelledby="introH" aria-describedby="introSub">
    <div class="intro-hero gloss skin-indigo">
      <span class="intro-mark" aria-hidden="true"></span>
      <p class="intro-hi">${first ? `היי <bdi>${esc(first)}</bdi> 👋` : 'היי 👋'}</p>
      <h2 id="introH">ברוכים הבאים ל־<bdi dir="ltr">${APP_NAME}</bdi></h2>
      <p class="intro-sub" id="introSub">הקורסים, ההגשות והמבחנים שלך במקום אחד, מסונכרנים מ־Moodle.</p>
    </div>
    <div class="intro-body">
      <div class="intro-sec-h"><h3>שיהיה שלך</h3><span class="intro-pal-n" id="introPalN">${esc(name(cur))}</span></div>
      <div class="intro-pals" role="radiogroup" aria-label="צבע">${INTRO_COLS.map(([a, b]) => `<span class="intro-col">${sw(a)}${sw(b)}</span>`).join('')}</div>
      <p class="intro-rowl" aria-hidden="true"><span>רגיל</span><span>זכוכית</span></p>
      <div class="intro-seg" role="radiogroup" aria-label="מצב תצוגה">${['system', 'light', 'dark'].map((k) => `<button type="button" role="radio" aria-checked="${pref === k}" data-intro="mode" data-k="${k}">${THEME_LABEL[k]}</button>`).join('')}</div>
      <p class="intro-note">אפשר לשנות את זה תמיד בהגדרות.</p>
    </div>
    <div class="intro-foot">
      <button type="button" class="btn sm ghost" data-intro="skip">דילוג</button>
      <button type="button" class="btn sm primary" data-intro="tour">סיור קצר באפליקציה</button>
    </div>
  </div>`);
  requestAnimationFrame(() => el.querySelector('[data-intro="tour"]')?.focus());
}
function introDo(what, b) {
  if (what === 'skip' || what === 'done') {
    const back = introBack;
    introBack = null;
    introClose();
    if (introFolded) { introFolded = false; introFold(false); }
    if (back && location.hash !== back) location.hash = back;
    if (what === 'done') toast('זהו, אפשר להתחיל ✓');
    return;
  }
  if (what === 'pal') {
    const k = b.dataset.k;
    if (!PALETTES.some(([x]) => x === k)) return;
    S.user.settings.palette = k;
    applyPalette();
    introEl?.querySelectorAll('[data-intro="pal"]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.k === k)));
    const n = $('#introPalN'); if (n) n.textContent = PALETTES.find(([x]) => x === k)[1];
    render();
    api('PUT', '/api/settings', { palette: k }).catch((e) => toast(e.message, true));
    return;
  }
  if (what === 'mode') {
    setThemePref(b.dataset.k);
    introEl?.querySelectorAll('[data-intro="mode"]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.k === b.dataset.k)));
    return;
  }
  if (what === 'tour') { introBack = location.hash || '#/today'; tourStep(0); return; }
  if (what === 'next') tourStep(tourAt + 1);
  if (what === 'prev') tourStep(tourAt - 1);
}
let tourAt = 0;
let tourList = [];
function tourStep(i) {
  if (!introEl?.classList.contains('tour')) {
    tourList = INTRO_STEPS.filter((x) => introNav(x.nav));
    if (!tourList.length) { introDo('skip'); return; }
    introShell('tour', `<div class="tour-hole" aria-hidden="true"></div>
      <div class="tour-tip" role="dialog" aria-modal="true" aria-labelledby="tourT" aria-describedby="tourS">
        <div class="tour-top"><span class="tour-n" id="tourN"></span><button type="button" class="tour-skip" data-intro="skip">דילוג על הסיור</button></div>
        <h3 id="tourT"></h3><p id="tourS"></p>
        <div class="tour-foot"><span class="tour-dots" aria-hidden="true">${tourList.map(() => '<i></i>').join('')}</span>
          <button type="button" class="btn sm ghost" data-intro="prev">הקודם</button><button type="button" class="btn sm primary" data-intro="next">הבא</button></div>
      </div>`, (e) => {
      if (e.key === 'ArrowLeft' || (e.key === 'Enter' && !e.target.closest?.('button'))) { introDo('next'); return true; } // RTL: forward is left
      if (e.key === 'ArrowRight') { if (tourAt > 0) introDo('prev'); return true; }
      return false;
    });
    window.addEventListener('resize', introPlace);
  }
  if (i >= tourList.length) { introDo('done'); return; }
  tourAt = Math.max(0, i);
  const st = tourList[tourAt];
  if (st.fold && !ui.sbOpen) { introFolded = true; introFold(true); }
  const target = introNav(st.nav);
  const label = target?.querySelector('.lbl')?.textContent.trim() || '';
  const href = target?.getAttribute('href');
  if (href && location.hash !== href) location.hash = href; // the page shows behind the dim
  $('#tourN').textContent = `${tourAt + 1} מתוך ${tourList.length}`;
  $('#tourT').textContent = label;
  $('#tourS').textContent = st.s;
  introEl.querySelectorAll('.tour-dots i').forEach((d, j) => d.classList.toggle('on', j === tourAt));
  const prev = introEl.querySelector('[data-intro="prev"]');
  prev.hidden = tourAt === 0;
  const next = introEl.querySelector('[data-intro="next"]');
  next.textContent = tourAt === tourList.length - 1 ? 'סיום' : 'הבא';
  introPlace();
  setTimeout(introPlace, 360); // again once the sidebar's bottom section has finished opening
  next.focus({ preventScroll: true });
}
function introFold(open) {
  const b = $('#sb .sb-fold');
  if (b && !!ui.sbOpen !== open) actions.sbFold(b);
}
// The hole sits on the sidebar row; the tip beside it (the sidebar is on the right: the tip goes to its left).
function introPlace() {
  if (!introEl?.classList.contains('tour')) return;
  const t = introNav(tourList[tourAt]?.nav);
  if (!t) return;
  const r = t.getBoundingClientRect();
  const hole = introEl.querySelector('.tour-hole');
  const pad = 4;
  Object.assign(hole.style, { left: `${r.left - pad}px`, top: `${r.top - pad}px`, width: `${r.width + pad * 2}px`, height: `${r.height + pad * 2}px` });
  const tip = introEl.querySelector('.tour-tip');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  const cy = r.top + r.height / 2;
  const top = Math.min(Math.max(12, cy - h / 2), innerHeight - h - 12);
  tip.style.left = `${Math.max(12, r.left - pad - 16 - w)}px`;
  tip.style.top = `${top}px`;
  tip.style.setProperty('--ay', `${Math.min(Math.max(18, cy - top), h - 18)}px`);
}

function wnPage() {
  const row = (x, sub = true) => `<li class="set-row"><a class="set-btn whn-row" ${wnLink(x)}>${wnIc(x)}<span class="set-l"><b>${macLtr(x.t)}</b>${sub ? `<span>${macLtr(x.d)}</span>` : ''}</span>${CHEV}</a></li>`;
  return `${subHead(SPARK_IC, 'purple', 'מה חדש', macLtr('מה נוסף ל־Moodle+ לאחרונה'))}
    ${wnRounds().map((r) => `<section>${secH(r.when)}
      <ul class="group">${r.big.filter(wnShown).map((x) => row(x)).join('')}</ul>
      ${r.more.some(wnShown) ? `<div class="whn-more">${secH('ועוד')}</div><ul class="group">${r.more.filter(wnShown).map((x) => row(x)).join('')}</ul>` : ''}</section>`).join('')}
    <ul class="group">${actRow('הצגת החלון שוב', 'data-action="whatsNewShow"', { center: true })}</ul>`;
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (hiddenAt && Date.now() - hiddenAt >= WELCOME_AWAY_MS && S) welcome();
  hiddenAt = 0;
});

// Pick up background auto-syncs, but never while the user is typing or has a dialog open.
setInterval(() => {
  const typing = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!typing && $('#modal').hidden && !notesDirty && document.visibilityState === 'visible') refresh();
}, 5 * 60_000);

// =====================================================================================================================
// Mac (≥ 900px): round-4 variation C "תצפית" (Overview): a bento of dense panels on the Wallet wallpaper.
// Direction: docs/design/round4/directions/c.md · specs: docs/design/round4/research.md §4a–4f, §5 C.
// Isolation (architecture §0): everything below only runs when MAC matches; the phone path is untouched.
// Sidebar (#sb) · inspector (the same <dialog id="sheet">, opened non-modally) · Today bento · Week board · timetable board.
// Signature: the week curve (planned study hours vs what is logged, a dot on now); hovering a day lifts that day's card.
// =====================================================================================================================

// ===== צ׳אטים: the list of chats (private chats, owner's request 2026-12-01; docs/social.md "Private chats") =====
// #/social is the list: the group room everyone shares first, then the person's private chats, newest first, with a
// search over them and a "new chat" sheet that searches the app's users (like WhatsApp). A chat opens at #/social?r=<id>
// ("general" for the group room) in the same screen as before; everything below works on whichever chat is open.
const chatRoomInHash = () => (currentRoute() === 'social' ? /[?&]r=([0-9a-z]{1,20})/.exec(location.hash)?.[1] || null : null);
const chatInRoom = () => !!chatRoomInHash();
const chatUrl = () => (chat.room === 'general' ? '/api/chat' : `/api/convos/${chat.room}/chat`);
const inbox = { list: [], loaded: false, busy: false, err: '', timer: 0, q: '', people: null, pick: new Set(), group: false, pq: '' };
const convOthers = (c) => (c?.members || []).filter((m) => !m.me);
const convName = (c) => (c ? c.title || convOthers(c).map((m) => m.name).join(', ') || 'רק את/ה' : 'שיחה');
function chatRoomTitle() { return chat.room === 'general' || !chatRoomInHash() ? 'כולם' : convName(chat.convo); }
function convAvatar(c) {
  const o = convOthers(c);
  if (!c.title && o.length === 1) return chatAvatar({ uid: o[0].uid, name: o[0].name });
  return `<span class="me-av ch-av inb-grp" style="--h: ${chatHue(c.id)}" aria-hidden="true">${CHAT_IC.group}</span>`;
}
function chatHeadHtml() {
  const back = `<a class="ch-back" href="#/social" aria-label="לכל הצ׳אטים">${SIC.back}<span>צ׳אטים</span></a>`;
  if (chat.room === 'general') return `${back}<span class="ch-hm">כל מי שבאפליקציה</span>`;
  const c = chat.convo;
  const o = convOthers(c);
  const who = !c ? '' : o.length === 1 && !c.title ? 'שיחה פרטית' : `${o.map((m) => m.name).join(', ')} ואת/ה`;
  return `${back}<span class="ch-hm" dir="auto">${esc(who)}</span><button type="button" class="ch-ib sm" data-action="convMenu" aria-label="אפשרויות השיחה" ${c ? '' : 'disabled'}>${CHAT_IC.more}</button>`;
}
function chatHeadPaint() { const h = $('#chHead'); if (h) h.innerHTML = chatHeadHtml(); }
const inbTime = (ms) => (sod(ms) === sod(now()) ? fmtTime(ms) : now() - ms < 6 * DAY ? DAYS[new Date(ms).getDay()] : F_DM.format(new Date(ms)));
// A row like WhatsApp's: the picture, the name and the time, then the last message ("שם: …" in a group) and how many
// came since this device last showed the chat (a dot when the count is not known yet).
function inbPreview(last, group) {
  if (!last) return 'עוד אין הודעות';
  if (last.gone) return 'ההודעה נמחקה';
  const who = last.uid === inbox.me ? 'את/ה: ' : group ? `${String(last.name || '').split(' ')[0]}: ` : '';
  return `${who}${last.text || chatKind[last.kind] || ''}`;
}
function inbBadge(fresh, n) {
  if (!fresh) return '';
  return n ? `<span class="inb-n" aria-label="${n === 1 ? 'הודעה אחת שלא נקראה' : `${n > 99 ? 'יותר מ־99' : n} הודעות שלא נקראו`}">${n > 99 ? '99+' : n}</span>` : '<i class="inb-dot" aria-label="הודעות חדשות"></i>';
}
// A group's picture is whoever wrote last (the owner's request, 2026-12-01), with a small group mark.
const lastAvatar = (last) => `<span class="inb-av">${chatAvatar({ uid: last.uid, name: last.name })}<span class="inb-badge" aria-hidden="true">${CHAT_IC.group}</span></span>`;
function inboxRow(c) {
  const fresh = roomHasNew(c.id, c.last?.id) && c.last?.uid !== inbox.me;
  const group = convOthers(c).length > 1 || !!c.title;
  return `<li><a class="inb-row${fresh ? ' fresh' : ''}" href="#/social?r=${c.id}">${group && c.last && !c.last.gone ? lastAvatar(c.last) : convAvatar(c)}
    <span class="inb-m"><span class="inb-t"><b dir="auto">${esc(convName(c))}</b>${c.last ? `<time>${esc(inbTime(c.last.at))}</time>` : ''}</span>
    <span class="inb-l"><span class="inb-p" dir="auto">${esc(inbPreview(c.last, group))}</span>${inbBadge(fresh, c.unread || 0)}</span></span></a></li>`;
}
function viewInbox() {
  const q = inbox.q.trim().toLowerCase();
  const list = inbox.list.filter((c) => !q || `${convName(c)} ${c.members.map((m) => m.name).join(' ')}`.toLowerCase().includes(q));
  const gl = inbox.general?.last || null;
  if (gl && gl.id > chat.latest) chat.latest = gl.id;
  const gFresh = !!chat.latest && chat.latest > chatSeen() && gl?.uid !== inbox.me;
  const general = !q || 'כולם כללי הצ׳אט של כולם'.includes(q) ? `<li><a class="inb-row${gFresh ? ' fresh' : ''}" href="#/social?r=general">${gl && !gl.gone ? lastAvatar(gl) : `<span class="me-av ch-av inb-grp all" aria-hidden="true">${CHAT_IC.tab}</span>`}
    <span class="inb-m"><span class="inb-t"><b>כולם</b>${gl ? `<time>${esc(inbTime(gl.at))}</time>` : ''}</span>
    <span class="inb-l"><span class="inb-p" dir="auto">${esc(gl ? inbPreview(gl, true) : 'הצ׳אט של כל מי שבאפליקציה')}</span>${inbBadge(gFresh, inbox.general?.unread || 0)}</span></span></a></li>` : '';
  return `
  ${pageHead('צ׳אטים', inbox.list.length ? `${inbox.list.length === 1 ? 'שיחה פרטית אחת' : `${inbox.list.length} שיחות פרטיות`} ושיחה אחת לכולם` : 'שיחה אחת לכולם, ושיחות פרטיות עם מי שבוחרים', `<button type="button" class="tint-btn" data-action="convNew" aria-label="שיחה חדשה" title="שיחה חדשה">${CHAT_IC.compose}</button>`)}
  <div class="inb">
    <label class="search inb-search"><span class="sr">חיפוש בצ׳אטים</span>${IC2.search}<input type="search" id="inbSearch" placeholder="חיפוש" value="${esc(inbox.q)}" data-input="inbSearch" autocomplete="off"></label>
    <ul class="group inb-list" id="inbList">${general}${list.map(inboxRow).join('')}</ul>
    ${!inbox.loaded && !inbox.err ? '<p class="quiet inb-note" role="status">טוען שיחות…</p>' : ''}
    ${inbox.err ? `<p class="quiet inb-note">${esc(inbox.err)} <button type="button" class="res-link" data-action="inboxRetry">לנסות שוב</button></p>` : ''}
    ${inbox.loaded && !inbox.list.length && !q ? '<p class="quiet inb-note">אין עדיין שיחות פרטיות. הכפתור למעלה פותח שיחה עם מישהו מהאפליקציה, או קבוצה.</p>' : ''}
    ${q && !general && !list.length ? '<p class="quiet inb-note">לא נמצאה שיחה. אפשר לפתוח חדשה עם הכפתור למעלה.</p>' : ''}
  </div>`;
}
async function inboxLoad() {
  if (inbox.busy) return;
  inbox.busy = true;
  try {
    const seen = {};
    for (const id of ['general', ...inbox.list.map((c) => c.id), ...Object.keys(roomsLast)]) { const v = chatSeenOf(id); if (v) seen[id] = v; }
    const d = await api('GET', `/api/convos?seen=${encodeURIComponent(JSON.stringify(seen))}`);
    inbox.list = d.convos; inbox.me = d.me; inbox.general = d.general || null; inbox.loaded = true; inbox.err = '';
    for (const c of d.convos) if (c.last && (!roomsLast[c.id] || c.last.id > roomsLast[c.id])) roomsLast[c.id] = c.last.id;
  } catch (e) { inbox.err = e.message; }
  inbox.busy = false;
  if (currentRoute() === 'social' && !chatRoomInHash()) inboxPaint();
  renderChrome();
}
function inboxPaint() {
  const ul = $('#inbList');
  if (!ul) return;
  const focus = document.activeElement?.id;
  const pos = $('#inbSearch')?.selectionStart;
  $('#app').innerHTML = viewInbox();
  if (focus === 'inbSearch') { const i = $('#inbSearch'); i?.focus({ preventScroll: true }); try { i?.setSelectionRange(pos, pos); } catch { /* not a text field */ } }
}
function inboxEnter() {
  inboxLoad();
  clearInterval(inbox.timer);
  inbox.timer = setInterval(() => { if (!document.hidden && currentRoute() === 'social' && !chatRoomInHash()) inboxLoad(); }, 15_000);
}
function inboxLeave() { clearInterval(inbox.timer); inbox.timer = 0; }

// The new-chat sheet: the app's users, searched by name. A tap on someone opens your chat with them; "קבוצה חדשה"
// picks several and gives the chat a name. The same sheet adds people to an open chat (inbox.adding).
function peopleSheet() {
  const adding = inbox.adding;
  const q = inbox.pq.trim().toLowerCase();
  const inChat = new Set(adding ? (chat.convo?.members || []).map((m) => m.uid) : []);
  const all = (inbox.people || []).filter((u) => !inChat.has(u.uid));
  const shown = all.filter((u) => !q || u.name.toLowerCase().includes(q));
  const multi = adding || inbox.group;
  const row = (u) => {
    const on = inbox.pick.has(u.uid);
    return `<li><button type="button" class="g-row ppl-row${on ? ' on' : ''}" data-action="pplPick" data-uid="${esc(u.uid)}" ${multi ? `role="checkbox" aria-checked="${on}"` : ''}>${chatAvatar({ uid: u.uid, name: u.name })}<span class="g-main"><span class="g-title" dir="auto">${esc(u.name)}</span></span>${multi ? `<span class="pg-box ppl-box" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M6 12.5l4 4 8-9"/></svg></span>` : IC3.chevL}</button></li>`;
  };
  const picked = [...inbox.pick].map((uid) => inbox.people?.find((u) => u.uid === uid)).filter(Boolean);
  return sheetFrame({
    skin: 'indigo', glyph: CHAT_IC.compose, kind: 'צ׳אט',
    title: adding ? 'הוספת אנשים לשיחה' : inbox.group ? 'קבוצה חדשה' : 'שיחה חדשה',
    sub: adding ? esc(convName(chat.convo)) : inbox.group ? 'בוחרים אנשים ונותנים לקבוצה שם' : 'עם מי לדבר?',
    body: `<label class="search ppl-search"><span class="sr">חיפוש אנשים</span>${IC2.search}<input type="search" id="pplSearch" placeholder="חיפוש לפי שם" value="${esc(inbox.pq)}" data-input="pplSearch" autocomplete="off"></label>
      ${!adding && !inbox.group ? `<button type="button" class="g-row ppl-grp" data-action="pplGroup"><span class="me-av ch-av inb-grp" aria-hidden="true">${CHAT_IC.group}</span><span class="g-main"><span class="g-title">קבוצה חדשה</span></span>${IC3.chevL}</button>` : ''}
      ${inbox.group && !adding ? `<label class="field ppl-name">שם הקבוצה<input type="text" id="pplName" maxlength="60" dir="auto" placeholder="לימוד למבחן בהסתברות" value="${esc(inbox.gname || '')}" data-input="pplName"></label>` : ''}
      ${multi && picked.length ? `<p class="ppl-chips">${picked.map((u) => `<button type="button" class="pill on" data-action="pplPick" data-uid="${esc(u.uid)}" aria-label="הסרת ${esc(u.name)}"><span dir="auto">${esc(u.name)}</span> ×</button>`).join('')}</p>` : ''}
      ${inbox.people == null ? '<p class="quiet" role="status">טוען…</p>' : `<ul class="group ppl-list" id="pplList">${shown.map(row).join('')}</ul>${shown.length ? '' : `<p class="quiet">${all.length ? 'לא נמצא מישהו בשם הזה.' : 'אין עוד אנשים להוסיף.'}</p>`}`}`,
    actions: multi ? `<button type="button" class="btn primary wide" data-action="pplDone" ${picked.length ? '' : 'disabled'}>${adding ? (picked.length > 1 ? `הוספת ${picked.length} אנשים` : 'הוספה') : 'פתיחת הקבוצה'}</button>
      <button type="button" class="btn ghost wide" data-action="closeSheet">ביטול</button>` : '',
  });
}
function peopleRefresh() {
  const sh = $('#sheet');
  if (!sh?.open) return;
  const focus = document.activeElement?.id;
  const pos = document.activeElement?.selectionStart;
  refreshPeople();
  if (focus) { const i = document.getElementById(focus); i?.focus({ preventScroll: true }); try { i?.setSelectionRange(pos, pos); } catch { /* not text */ } }
}
let refreshPeople = () => {};
async function openPeople(adding = false) {
  Object.assign(inbox, { adding, group: false, pick: new Set(), pq: '', gname: '' });
  refreshPeople = () => openSheet(peopleSheet(), null);
  refreshPeople();
  if (!inbox.people) {
    try { inbox.people = (await api('GET', '/api/people')).people; } catch (e) { toast(e.message, true); inbox.people = []; }
    peopleRefresh();
  }
}
async function convOpenWith(members, title) {
  try {
    const d = await api('POST', '/api/convos', { members, ...(title ? { title } : {}) });
    const i = inbox.list.findIndex((c) => c.id === d.convo.id);
    if (i >= 0) inbox.list[i] = d.convo; else inbox.list.unshift(d.convo);
    closeSheet(() => { location.hash = `#/social?r=${d.convo.id}`; });
  } catch (e) { toast(e.message, true); }
}

// ===== חברתי: the group chat everyone in the app shares (server: lib/chat.js + lib/app.js; docs/social.md) =====
// One room. Messages live on the server; this screen keeps what it has loaded in `chat` (so a re-render repaints
// from memory), asks every few seconds for what is new, and paints the list and the composer itself.
const chat = {
  msgs: [], ids: new Set(), cursor: null, more: false, loaded: false, busy: false, err: '',
  me: null, mod: false,
  room: 'general', convo: null, // which chat is open: the group room, or a private chat's id (and its members and name)
  timer: 0, polling: false, active: 0, polled: 0, // the next look, one at a time; when something last happened; when we last looked
  latest: '',                 // the newest message id any app state has told us about (the dot on the tab)
  draft: '', reply: null,     // what is being typed, and the message being answered
  pending: 0,                 // uploads on their way
  open: null,                 // the message whose actions are showing
  rec: null, recStarting: false, // a voice recording in progress (or the microphone being asked for)
  audio: null, playing: null, // one shared player, so a recording keeps playing while the list repaints
  noPhoto: new Set(),         // people whose Moodle photo could not be shown (initials instead)
  top: 0, stick: true,        // where the list is scrolled to, and whether it is at the bottom (kept across redraws)
};
// How often to look for news: often while something is going on, less when it is quiet, and not at all after ten quiet
// minutes (a window left open all day must not keep the server and the database awake). Any touch or key wakes it.
const chatPace = () => { const quiet = Date.now() - chat.active; return quiet < 60_000 ? 4000 : quiet < 5 * 60_000 ? 12_000 : quiet < 10 * 60_000 ? 30_000 : 0; };
const CHAT_STALE = 5 * 60_000; // away longer than this: load the room afresh instead of asking what changed
const CHAT_IC = {
  group: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="9" r="3.25"/><path d="M3.75 19c.6-3 2.7-4.75 5.25-4.75S13.65 16 14.25 19"/><circle cx="16.25" cy="9.75" r="2.6"/><path d="M15.4 14.4c2.3-.3 4.25 1.1 4.85 4.1"/></svg>',
  compose: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.5 4.75H7.25a2.5 2.5 0 0 0-2.5 2.5v9.5a2.5 2.5 0 0 0 2.5 2.5h9.5a2.5 2.5 0 0 0 2.5-2.5V11.5"/><path d="M17.6 3.9l2.5 2.5-7.6 7.6-3.1.6.6-3.1z"/></svg>',
  tab: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.25 6.75A2.5 2.5 0 0 1 6.75 4.25h7.5a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1-2.5 2.5H9.5l-3.25 2.75v-2.75a2.5 2.5 0 0 1-2-2.5z" class="ic-fill-soft"/><path d="M16.75 9.25h.5a2.5 2.5 0 0 1 2.5 2.5v4a2.5 2.5 0 0 1-2 2.45v2.3l-2.9-2.25h-3.6a2.5 2.5 0 0 1-2.2-1.3"/></svg>',
  send: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5.5M6.25 11L12 5.25 17.75 11"/></svg>',
  mic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3.75" width="6" height="10.5" rx="3"/><path d="M5.75 11.5a6.25 6.25 0 0 0 12.5 0M12 17.75v2.5"/></svg>',
  img: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.75" y="4.75" width="16.5" height="14.5" rx="3.5"/><circle cx="9" cy="10" r="1.6"/><path d="M4.5 16.5l4.25-3.75 3.5 3 3-2.5 4.25 3.5"/></svg>',
  trash: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7.25h14M9.75 7V5.25h4.5V7M7 7.25l.75 11.5h8.5L17 7.25M10.25 10.5v5M13.75 10.5v5"/></svg>',
  play: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 5.75v12.5L18.5 12z" fill="currentColor"/></svg>',
  pause: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg>',
  more: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18" cy="12" r="1.3" fill="currentColor"/></svg>',
};
const chatMsg = (id) => chat.msgs.find((m) => m.id === id);
// What this device has shown of each chat: the group room under its old key, a private chat under its id.
const seenKey = (room) => (room === 'general' ? 'mo-chat-seen' : `mo-chat-seen:${room}`);
const chatSeenOf = (room) => { try { return localStorage.getItem(seenKey(room)) || ''; } catch { return ''; } };
const chatSeen = () => chatSeenOf('general');
const roomsLast = {}; // private chat id → the newest message id any app state or list has told us about
function roomHasNew(id, last) { return !!last && last > chatSeenOf(id) && !(chatInRoom() && chat.room === id); }
/** Is there something in the chats this device has not shown yet? (the dot on the tab) */
function chatHasNew() {
  // Not every server answer knows the newest message (null = unknown), so the newest one ever heard of is kept.
  if (S?.social?.last && S.social.last > chat.latest) chat.latest = S.social.last;
  for (const [id, last] of Object.entries(S?.social?.rooms || {})) if (!roomsLast[id] || last > roomsLast[id]) roomsLast[id] = last;
  if (currentRoute() === 'social') return false;
  return (!!chat.latest && chat.latest > chatSeen()) || Object.entries(roomsLast).some(([id, last]) => roomHasNew(id, last));
}
function chatMarkSeen() {
  const newest = chat.msgs.at(-1)?.id;
  if (!newest || document.hidden || newest <= chatSeenOf(chat.room)) return;
  try { localStorage.setItem(seenKey(chat.room), newest); } catch { /* private mode */ }
}
// Ids start with the time (lib/chat.js). Asking again from a few seconds before the last one seen costs nothing
// (known messages are skipped) and catches a message another server wrote a moment "earlier".
const chatBack = (id, ms) => Math.max(0, parseInt(id.slice(0, 9), 36) - ms).toString(36).padStart(9, '0') + '00000000';
const chatHue = (uid) => [...String(uid)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
const chatClock = (sec) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
// The messages scroll inside their own box (#chList); the page itself does not move on this screen.
const chatNearBottom = () => { const l = $('#chList'); return !l || l.scrollHeight - l.scrollTop - l.clientHeight < 180; };
const chatToBottom = () => requestAnimationFrame(() => { const l = $('#chList'); if (l) l.scrollTop = l.scrollHeight; });
/**
 * Keep the chat exactly as tall as what can be seen. A phone's on-screen keyboard covers the bottom of the page
 * without telling the layout, so the visible area is read from visualViewport and handed to the CSS (--vv-h, --vv-top):
 * the composer then sits right on top of the keyboard and the conversation stays in view, as in any chat app.
 *
 * The iPhone home-screen app has a bug on top of that (seen on the owner's phone, 2026-11-12; described for iOS 17/18 at
 * dev.to/cederhook/fixing-the-ios-standalone-pwa-keyboard-bug-that-shrinks-your-viewport-for-good-63d): after the first
 * keyboard, the whole drawing area stays about 60px short. innerHeight, visualViewport.height and 100dvh all report the
 * short value, nothing can be drawn in the strip at the bottom, and scrolling the page back does nothing. What does
 * bring it back is making the browser lay out a full-height element again: chatHeal hides and re-shows <main> (which
 * is exactly one screen tall on this route) once the keyboard has gone. chatFull remembers the tallest size seen, which
 * is how "still short" is recognised.
 */
const chatFull = { w: 0, h: 0, log: [] };
const chatStandalone = () => navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
const chatTextFocused = () => /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '') || !!document.activeElement?.isContentEditable;
function chatMeasure() {
  const vv = window.visualViewport;
  const seen = Math.round(vv ? vv.height : window.innerHeight);
  const h = Math.max(seen, window.innerHeight);
  if (chatFull.w !== window.innerWidth || h > chatFull.h) { chatFull.w = window.innerWidth; chatFull.h = h; } // afresh on a rotation or a resized window
  const kb = window.matchMedia('(pointer: coarse)').matches && chatTextFocused() && chatFull.h - seen > 120; // a keyboard really covers part of the screen
  return { kb, h: seen, top: kb && vv ? Math.round(vv.offsetTop) : 0, stuck: !chatTextFocused() && chatFull.h - h > 4 };
}
function chatApply(m) {
  document.documentElement.style.setProperty('--vv-h', `${m.h}px`);
  document.documentElement.style.setProperty('--vv-top', `${m.top}px`);
}
function chatFit() {
  const m = chatMeasure();
  const stick = chatNearBottom();
  chatApply(m);
  if (!chatInRoom()) return;
  const was = document.body.classList.contains('kb');
  document.body.classList.toggle('kb', m.kb);
  if (was && !m.kb) chatAfterKeyboard();
  chatSmooth(m);
  if (stick) chatToBottom();
}
/**
 * Preview (owner 2026-11-26: the fix works but "a little glitchy"): from the moment the keyboard goes until the screen
 * is full height again, the tab bar is hidden (body.vv-short) and the stretch runs at once instead of after 160ms, so
 * the bar appears straight in its place. Only inside a short window after the keyboard; after it the bar always shows.
 */
function chatSmooth(m) {
  if (!S?.preview) return;
  const short = !m.kb && m.stuck && performance.now() < (chatFull.healUntil || 0);
  document.body.classList.toggle('vv-short', short);
  if (short && !chatFull.stretching) { chatFull.stretching = true; chatStretch(); }
}
/**
 * Make the phone measure its screen again (see above): take an element out of the layout, let the browser lay the
 * page out without it, and put it back. Nothing is painted in between, so nothing flickers; only the list's scroll
 * position has to be put back by hand.
 */
function chatHeal(el) {
  const list = $('#chList');
  const top = list?.scrollTop ?? 0;
  const before = Math.max(window.innerHeight, Math.round(window.visualViewport?.height || 0));
  const was = el.style.display;
  el.style.display = 'none';
  void el.offsetHeight;
  el.style.display = was;
  void el.offsetHeight;
  const now = $('#chList');
  if (now) now.scrollTop = top;
  setTimeout(() => { chatFull.log.push(`${el.id || el.tagName.toLowerCase()} ${before}→${Math.max(window.innerHeight, Math.round(window.visualViewport?.height || 0))}`); chatFull.log.splice(0, chatFull.log.length - 6); }, 60);
}
/**
 * iOS 18 (owner's phone, 2026-11-26): the display toggle above no longer helps; the screen stayed 62px short (the
 * status bar's height) after every keyboard, while switching tabs brought it back. What a tab switch does: the page
 * becomes taller than the screen and may scroll (the chat route hides the page's overflow and is one screen tall).
 * Doing just that for two frames (overflow back on, one 200lvh element) restored 812 → 874 on the phone. Nothing is
 * painted in between and the page does not move (the chat is fixed; scroll is held at 0). Preview only for now.
 */
function chatStretch() {
  const before = window.innerHeight;
  const d = document.createElement('div');
  d.style.cssText = 'height:200lvh;width:1px;pointer-events:none';
  document.body.style.overflow = 'visible';
  document.body.append(d);
  void document.body.offsetHeight;
  return new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => {
    d.remove();
    document.body.style.overflow = '';
    void document.body.offsetHeight;
    window.scrollTo(0, 0);
    setTimeout(() => { chatFull.stretching = false; chatFull.log.push(`tall ${before}→${window.innerHeight}`); chatFull.log.splice(0, chatFull.log.length - 6); chatFit(); }, 300);
    done();
  })));
}
/** The keyboard has gone: if the screen stayed short, bring it back (first <main>, then the whole body), and read the sizes again. */
function chatAfterKeyboard() {
  const run = (chatFull.run = (chatFull.run || 0) + 1); // asked twice (the field lost focus, the keyboard went): only the last one runs
  const step = (ms, el) => setTimeout(async () => {
    if (run !== chatFull.run || !chatInRoom() || document.body.classList.contains('locked')) return;
    window.scrollTo(0, 0);
    if (chatMeasure().stuck) {
      if (S?.preview) await chatStretch(); else chatHeal(el());
    }
    const m = chatMeasure();
    chatApply(m);
    document.body.classList.toggle('kb', m.kb);
    if (ms >= 1600) document.body.classList.remove('vv-short'); // never left hidden
    if (chat.stick) chatToBottom();
  }, ms);
  step(160, () => $('#app'));
  step(480, () => $('#app'));
  step(900, () => document.body);
  step(1600, () => document.body);
}
window.addEventListener('scroll', () => { if (chatInRoom() && window.scrollY && !document.body.classList.contains('locked')) window.scrollTo(0, 0); }, { passive: true });
window.addEventListener('orientationchange', () => { chatFull.h = 0; setTimeout(chatFit, 300); });
document.addEventListener('focusout', (e) => { if (e.target.id === 'chText') { chatFull.healUntil = performance.now() + 1700; setTimeout(chatFit, 50); chatAfterKeyboard(); } });
/** What this device reports about its screen, for when the layout misbehaves on a phone (type /debug as a message). */
function chatDebug() {
  const vv = window.visualViewport;
  const m = chatMeasure();
  const tab = document.querySelector('.nav-items')?.getBoundingClientRect();
  const bar = $('#chBar')?.getBoundingClientRect();
  const rows = {
    'inner': `${window.innerWidth}×${window.innerHeight}`, 'visual': vv ? `${Math.round(vv.width)}×${Math.round(vv.height)} top ${Math.round(vv.offsetTop)} scale ${vv.scale}` : 'none',
    'client': `${document.documentElement.clientWidth}×${document.documentElement.clientHeight}`, 'screen': `${screen.width}×${screen.height}`,
    'scroll': `${window.scrollY} / ${document.documentElement.scrollTop} / ${document.body.scrollTop}`, 'full': `${chatFull.w}×${chatFull.h}`,
    'used': `h ${m.h} top ${m.top} kb ${m.kb} stuck ${m.stuck}`, 'heals': chatFull.log.join(', ') || 'none', 'standalone': String(chatStandalone()), 'tab bar': tab ? `${Math.round(tab.top)}–${Math.round(tab.bottom)}` : '-',
    'field': bar ? `${Math.round(bar.top)}–${Math.round(bar.bottom)}` : '-', 'agent': navigator.userAgent.replace(/^.*?\((.*?)\).*?(Version\/[\d.]+)?.*$/, '$1 $2'),
  };
  openModal({ title: 'מידות המסך', skin: 'graphite', body: `<pre dir="ltr" style="font: 12px/1.5 var(--mono); white-space: pre-wrap; text-align: left; user-select: all; -webkit-user-select: all">${esc(Object.entries(rows).map(([k, v]) => `${k}: ${v}`).join('\n'))}</pre>` });
}
document.addEventListener('scroll', (e) => { if (e.target.id === 'chList') { chat.top = e.target.scrollTop; chat.stick = chatNearBottom(); } }, true);
window.visualViewport?.addEventListener('resize', chatFit);
window.visualViewport?.addEventListener('scroll', chatFit);
window.addEventListener('resize', chatFit);
const chatKind = { image: 'תמונה', gif: 'GIF', audio: 'הודעה קולית' };
/** Message text: escaped, with web addresses made into links. */
const chatText = (t) => String(t).split(/(https?:\/\/[^\s<>"']+[^\s<>"'.,;:!?)\]])/).map((part, i) => (i % 2 ? `<a href="${esc(part)}" target="_blank" rel="noopener noreferrer" dir="ltr">${esc(part)}</a>` : esc(part))).join('');
function chatDayLabel(ms) {
  const d = Math.round((sod(now()) - sod(ms)) / DAY);
  return d === 0 ? 'היום' : d === 1 ? 'אתמול' : fmtLongDay(ms);
}

function chatAdd(list) {
  let added = 0;
  for (const m of list) if (!chat.ids.has(m.id)) { chat.ids.add(m.id); chat.msgs.push(m); added++; }
  if (added) chat.msgs.sort((a, b) => (a.id < b.id ? -1 : 1));
  return added;
}
function chatDrop(ids) {
  const gone = new Set(ids.filter((id) => chat.ids.has(id)));
  if (!gone.size) return 0;
  chat.msgs = chat.msgs.filter((m) => !gone.has(m.id));
  for (const id of gone) chat.ids.delete(id);
  if (gone.has(chat.playing)) { chat.audio?.pause(); chat.playing = null; }
  if (gone.has(chat.reply?.id)) { chat.reply = null; chatBar(); }
  return gone.size;
}
async function chatLoad() {
  if (chat.busy) return;
  chat.busy = true;
  try {
    const room = chat.room;
    const d = await api('GET', chatUrl());
    if (room !== chat.room) return; // moved to another chat meanwhile
    chat.msgs = []; chat.ids = new Set();
    chatAdd(d.messages);
    Object.assign(chat, { cursor: d.cursor, more: d.more, me: d.me, mod: d.canModerate, loaded: true, err: '', polled: Date.now() });
    if (d.convo) { chat.convo = d.convo; const tb = $('#tbTitle'); if (tb && chatInRoom()) tb.textContent = chatRoomTitle(); chatHeadPaint(); }
  } catch (e) { chat.err = e.message; if (e.status === 404 && chat.room !== 'general') chat.err = 'השיחה הזו לא קיימת, או שיצאת ממנה.'; }
  chat.busy = false;
  chatPaint(true);
}
/** What is new since the last look: more messages, and messages that were removed. */
async function chatPoll() {
  if (!chatInRoom() || document.hidden || document.body.classList.contains('locked') || !chat.loaded || chat.busy || chat.polling) return;
  if (Date.now() - chat.polled > CHAT_STALE) return chatLoad(); // back after a while: a fresh page is simpler and complete
  chat.polling = true;
  const room = chat.room;
  try {
    const d = await api('GET', chat.cursor ? `${chatUrl()}?after=${chatBack(chat.cursor, 5000)}` : chatUrl());
    chat.polled = Date.now();
    if (!chatInRoom() || chatRoomInHash() !== room) return; // left, or moved to another chat, while asking
    const sides = chat.me !== d.me || chat.mod !== d.canModerate;
    Object.assign(chat, { me: d.me, mod: d.canModerate });
    if (d.cursor && (!chat.cursor || d.cursor > chat.cursor)) chat.cursor = d.cursor;
    const stay = chatNearBottom();
    const before = chat.ids.size;
    const removed = chatDrop(d.deleted);
    const fresh = d.messages.filter((m) => !chat.ids.has(m.id));
    chatAdd(fresh);
    if (!removed && !fresh.length && !sides && chat.ids.size === before) return;
    if (fresh.length) { chat.active = Date.now(); chatSay(fresh.filter((m) => m.uid !== chat.me)); }
    chatPaint(stay);
    if (!stay && fresh.length) { const pill = $('#chNew'); if (pill) pill.hidden = false; }
  } catch { /* quiet: the next round tries again */ } finally { chat.polling = false; }
}
/** One look, then the next one is booked according to how lively things are. */
function chatTick() {
  clearTimeout(chat.timer);
  chat.timer = 0;
  if (!chatInRoom() || document.body.classList.contains('locked')) return;
  const pace = chatPace();
  if (!pace) return; // quiet for a long time: wait for the person to come back (chatWake)
  chat.timer = setTimeout(async () => { await chatPoll(); chatTick(); }, pace);
}
/** Something happened here (a key, a touch, coming back to the tab): look now if it has been a while, and keep looking. */
function chatWake() {
  if (!chatInRoom() || document.body.classList.contains('locked')) return;
  const asleep = !chat.timer;
  chat.active = Date.now();
  if (asleep) chatPoll().then(chatTick);
}
/** New messages are read out through a quiet status line, not by re-reading the whole list. */
function chatSay(list) {
  const el = $('#chSay');
  if (el && list.length) el.textContent = list.length === 1 ? `הודעה חדשה מאת ${list[0].name}: ${list[0].text || chatKind[list[0].media?.kind] || ''}` : `${list.length} הודעות חדשות`;
}
async function chatOlder(btn) {
  const first = chat.msgs[0];
  if (!first || chat.busy) return;
  chat.busy = true;
  if (btn) { btn.disabled = true; btn.textContent = 'טוען…'; }
  const list = $('#chList');
  const before = list?.scrollHeight || 0;
  try {
    const d = await api('GET', `${chatUrl()}?before=${first.id}`);
    chatAdd(d.messages);
    chat.more = d.more;
  } catch (e) { toast(e.message, true); }
  chat.busy = false;
  chatPaint(false);
  const now = $('#chList');
  if (now) now.scrollTop += now.scrollHeight - before; // stay on the message you were reading
}
function chatEnter(entering) {
  const room = chatRoomInHash();
  if (room !== chat.room) { // another chat: start it afresh (what was typed belongs to the chat it was typed in)
    chatLeave();
    if (chat.audio) { chat.audio.removeAttribute('src'); chat.playing = null; }
    Object.assign(chat, { room, convo: room === 'general' ? null : inbox.list.find((c) => c.id === room) || null, msgs: [], ids: new Set(), cursor: null, more: false, loaded: false, busy: false, err: '', draft: '', reply: null, open: null, polled: 0 });
    const list = $('#chList'); if (list) list.innerHTML = chatListHtml();
    chatBar();
    chatHeadPaint();
    const tb = $('#tbTitle'); if (tb) tb.textContent = chatRoomTitle();
  }
  chat.active = Date.now();
  chatFit();
  if (chatMeasure().stuck) chatAfterKeyboard(); // a keyboard used on another screen can leave the same short screen behind
  if (!chat.loaded) chatLoad(); else {
    // The screen was just drawn again (arriving here, or the app refreshing itself): put the list where it was.
    const list = $('#chList');
    if (entering || chat.stick) chatToBottom(); else if (list) list.scrollTop = chat.top;
    chatPoll();
    chatMarkSeen();
  }
  chatTick();
}
function chatLeave() {
  clearTimeout(chat.timer);
  chat.timer = 0;
  if (chat.rec) chatRecStop(false);
  chat.audio?.pause();
  document.body.classList.remove('kb', 'vv-short');
}
/** Signed out (or about to sign in as someone else): nothing of the last person's chat may stay on this screen. */
function chatReset() {
  chatLeave();
  if (chat.audio) { chat.audio.removeAttribute('src'); chat.playing = null; }
  Object.assign(chat, { msgs: [], ids: new Set(), cursor: null, more: false, loaded: false, busy: false, err: '', me: null, mod: false, draft: '', reply: null, pending: 0, open: null, latest: '', polled: 0, room: 'general', convo: null });
  inboxLeave();
  Object.assign(inbox, { list: [], loaded: false, err: '', people: null, general: null });
  for (const k of Object.keys(roomsLast)) delete roomsLast[k];
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) chatWake(); });
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, () => { if (!chat.timer) chatWake(); else chat.active = Date.now(); }, { passive: true });

// ---- painting ----
function chatAvatar(m) {
  if (S?.lab || avV[m.uid] || (m.uid === S?.profile?.uid && S?.user?.avatarV)) return `<span class="me-av ch-av toon" style="--h: ${chatHue(m.uid)}" aria-hidden="true"><span class="me-in">${esc(initials(m.name))}</span><img src="${esc(avSrc(m.uid))}" alt="" loading="lazy" decoding="async"></span>`;
  const photo = chat.noPhoto.has(m.uid) ? '' : `<img src="/api/chat/photo/${esc(m.uid)}" alt="" loading="lazy" decoding="async" data-uid="${esc(m.uid)}">`;
  return `<span class="me-av ch-av" style="--h: ${chatHue(m.uid)}" aria-hidden="true"><span class="me-in">${esc(initials(m.name))}</span>${photo}</span>`;
}
function chatAudioHtml(m) {
  const on = chat.playing === m.id && chat.audio;
  const playing = on && !chat.audio.paused;
  const total = (on && Number.isFinite(chat.audio.duration) && chat.audio.duration) || m.media.dur || 0;
  const at = on ? chat.audio.currentTime : 0;
  return `<div class="ch-au" data-au="${m.id}">
    <button type="button" class="ch-play" data-action="chatPlay" data-id="${m.id}" data-on="${!!playing}" aria-label="${playing ? 'עצירה' : 'השמעת ההודעה הקולית'}">${playing ? CHAT_IC.pause : CHAT_IC.play}</button>
    <span class="ch-prog" aria-hidden="true"><i style="width: ${total ? Math.min(100, (at / total) * 100) : 0}%"></i></span>
    <span class="ch-dur" dir="ltr">${chatClock(on && at ? at : total)}</span></div>`;
}
function chatMsgHtml(m, cont) {
  const mine = m.uid === chat.me;
  const open = chat.open === m.id;
  const md = m.media;
  const ratio = md?.w && md?.h ? `aspect-ratio: ${md.w} / ${md.h}; width: ${Math.min(260, Math.round((md.w / md.h) * 300))}px` : '';
  const body = `
      ${mine || cont ? '' : `<b class="ch-n" dir="auto" style="--h: ${chatHue(m.uid)}">${esc(m.name)}</b>`}
      ${m.replyTo ? (m.replyTo.gone ? '<span class="ch-q gone"><span>ההודעה נמחקה</span></span>' : `<button type="button" class="ch-q" data-action="chatJump" data-id="${esc(m.replyTo.id)}"><b dir="auto">${esc(m.replyTo.name)}</b><span dir="auto">${esc(m.replyTo.text || chatKind[m.replyTo.kind] || '')}</span></button>`) : ''}
      ${md && md.kind !== 'audio' ? `<button type="button" class="ch-img" data-action="chatZoom" data-id="${m.id}" style="${ratio}" aria-label="הגדלת ה${md.kind === 'gif' ? '־GIF' : 'תמונה'} מאת ${esc(m.name)}"><img src="${esc(md.url)}" alt="" loading="lazy" decoding="async"></button>` : ''}
      ${md?.kind === 'audio' ? chatAudioHtml(m) : ''}
      ${m.text ? `<p class="ch-t" dir="auto">${chatText(m.text)}</p>` : ''}
      ${m.card?.type === 'libshare' ? lshCardHtml(m) : ''}
      <time class="ch-time" datetime="${new Date(m.at).toISOString()}">${t1(fmtTime(m.at))}</time>`;
  return `<article class="ch-m${mine ? ' mine' : ''}${cont ? ' cont' : ''}${open ? ' open' : ''}" id="chm-${m.id}" aria-label="${esc(m.name)}, ${esc(fmtTime(m.at))}">
    ${mine ? '' : `<span class="ch-avc">${cont ? '' : chatAvatar(m)}</span>`}
    <div class="ch-col">
      <div class="ch-b" data-action="chatOpen" data-id="${m.id}">${body}</div>
      ${open ? `<div class="ch-acts"><button type="button" data-action="chatReply" data-id="${m.id}">תשובה</button>${m.text ? `<button type="button" data-action="chatCopy" data-id="${m.id}">העתקה</button>` : ''}${mine || chat.mod ? `<button type="button" class="danger" data-action="chatDelete" data-id="${m.id}">מחיקה</button>` : ''}</div>` : ''}
    </div>
    <button type="button" class="ch-more" data-action="chatOpen" data-id="${m.id}" data-btn="1" aria-expanded="${open}" aria-label="פעולות על ההודעה של ${esc(m.name)}">${CHAT_IC.more}</button>
  </article>`;
}
function chatListHtml() {
  if (!chat.loaded) return chat.err ? `<div class="tile">${emptyState(esc(chat.err), '<button type="button" class="btn sm" data-action="chatRetry">לנסות שוב</button>')}</div>` : '<div class="loading" role="status"><span class="sr">טוען…</span><i class="sk"></i><i class="sk short"></i><i class="sk"></i></div>';
  if (!chat.msgs.length && !chat.pending) return `<div class="tile">${emptyState('עוד אין כאן הודעות. אפשר לכתוב את הראשונה.')}</div>`;
  let out = chat.more ? '<button type="button" class="btn sm ch-older" data-action="chatOlder">הודעות קודמות</button>' : '';
  let prev = null;
  for (const m of chat.msgs) {
    const sameDay = prev && sod(prev.at) === sod(m.at);
    if (!sameDay) out += `<p class="ch-day"><span>${esc(chatDayLabel(m.at))}</span></p>`;
    out += chatMsgHtml(m, !!sameDay && prev.uid === m.uid && m.at - prev.at < 5 * 60_000);
    prev = m;
  }
  if (chat.pending) out += '<article class="ch-m mine pend"><div class="ch-col"><div class="ch-b"><p class="ch-t">שולח…</p></div></div></article>';
  return out;
}
function chatPaint(toBottom) {
  const list = $('#chList');
  if (!list) return;
  // The list is rebuilt, so whatever had the keyboard focus inside it is found again afterwards.
  const f = document.activeElement;
  const top = list.scrollTop;
  const held = f && list.contains(f) && f.dataset.action ? `[data-action="${f.dataset.action}"][data-id="${CSS.escape(f.dataset.id || '')}"]${f.dataset.btn ? '[data-btn]' : ''}` : null;
  list.innerHTML = chatListHtml();
  if (held) list.querySelector(held)?.focus({ preventScroll: true });
  if (!toBottom) list.scrollTop = top;
  if (toBottom) { chatToBottom(); const pill = $('#chNew'); if (pill) pill.hidden = true; }
  chatMarkSeen();
}
function chatBarHtml() {
  const r = chat.reply;
  const replyBar = r ? `<div class="ch-reply"><span class="ch-rq"><b dir="auto">תשובה ל${esc(r.name)}</b><span dir="auto">${esc(r.text || chatKind[r.media?.kind] || '')}</span></span><button type="button" class="ch-ib sm" data-action="chatReplyCancel" aria-label="ביטול התשובה">${IC3.close}</button></div>` : '';
  if (chat.rec) {
    return `${replyBar}<div class="ch-row rec">
      <button type="button" class="ch-ib" data-action="chatRecCancel" aria-label="ביטול ההקלטה">${CHAT_IC.trash}</button>
      <span class="ch-rec"><i class="ch-dot" aria-hidden="true"></i><span id="chRecT" dir="ltr" aria-hidden="true">0:00</span><span role="status">מקליט…</span></span>
      <button type="button" class="ch-send" data-action="chatRecSend" aria-label="שליחת ההקלטה">${CHAT_IC.send}</button></div>`;
  }
  return `${replyBar}<div class="ch-row">
      <label class="ch-ib" title="תמונה או GIF">${CHAT_IC.img}<span class="sr">שליחת תמונה או GIF</span><input type="file" id="chFile" class="sr" accept="image/*"></label>
      <textarea id="chText" rows="1" dir="auto" maxlength="2000" placeholder="הודעה" aria-label="${chat.room === 'general' ? 'הודעה לכולם' : `הודעה ל${esc(chatRoomTitle())}`}">${esc(chat.draft)}</textarea>
      <button type="button" class="ch-ib ch-mic" data-action="chatRec" aria-label="הקלטת הודעה קולית">${CHAT_IC.mic}</button>
      <button type="submit" class="ch-send ch-go" aria-label="שליחה">${CHAT_IC.send}</button></div>`;
}
function chatBar(focus = false) {
  const bar = $('#chBar');
  if (!bar) return;
  bar.innerHTML = chatBarHtml();
  bar.classList.toggle('has-text', !!chat.draft.trim());
  chatGrow();
  if (focus) $('#chText')?.focus({ preventScroll: true });
  chatFit(); // the field may have been replaced: is there still a keyboard?
}
/** Empty the field after sending, without rebuilding it (on a phone that would make the keyboard jump). */
function chatClearDraft() {
  const hadReply = !!chat.reply;
  chat.draft = ''; chat.reply = null;
  const t = $('#chText');
  if (hadReply || !t) return chatBar(document.activeElement?.id === 'chText');
  t.value = '';
  $('#chBar').classList.remove('has-text');
  chatGrow();
}
function chatGrow() {
  const t = $('#chText');
  if (!t) return;
  t.style.height = 'auto';
  t.style.height = `${Math.min(132, t.scrollHeight)}px`;
}
function viewSocial() {
  if (!S.connection) return onboarding();
  const room = chatRoomInHash();
  if (!room) return viewInbox();
  if (room !== chat.room) { // drawn before chatEnter switches: show the new chat empty, not the old one's messages
    chat.room = room; chat.convo = room === 'general' ? null : inbox.list.find((c) => c.id === room) || null;
    Object.assign(chat, { msgs: [], ids: new Set(), cursor: null, more: false, loaded: false, err: '', draft: '', reply: null, open: null, polled: 0 });
  }
  return `
  ${pageHead(chatRoomTitle(), room === 'general' ? 'לכל מי שבאפליקציה' : '')}
  <section class="chat" aria-label="${esc(room === 'general' ? 'הצ׳אט של כולם' : `שיחה: ${chatRoomTitle()}`)}">
    <div class="ch-head" id="chHead">${chatHeadHtml()}</div>
    <div class="ch-list" id="chList">${chatListHtml()}</div>
    <p class="sr" id="chSay" role="status" aria-live="polite"></p>
    <button type="button" class="ch-new" id="chNew" data-action="chatBottom" hidden>הודעות חדשות ↓</button>
    <form class="ch-bar glass${chat.draft.trim() ? ' has-text' : ''}" id="chBar" novalidate>${chatBarHtml()}</form>
  </section>`;
}

// ---- sending ----
async function chatSendText() {
  const text = chat.draft.trim();
  if (!text) return;
  if (text === '/debug') { chatClearDraft(); $('#chText')?.blur(); return setTimeout(chatDebug, 1200); } // after the keyboard has gone
  const reply = chat.reply;
  chatClearDraft();
  chat.active = Date.now();
  try {
    const d = await api('POST', chatUrl(), { text, replyTo: reply?.id });
    chatAdd([d.message]);
    chatPaint(true);
    chatTick();
  } catch (e) {
    if (!chat.draft) { chat.draft = text; chat.reply = reply; chatBar(true); }
    toast(e.message, true);
  }
}
/** Upload a picture, GIF or recording as a message. A short text being typed goes along as its caption. */
async function chatSendMedia(blob, meta = {}) {
  const typed = chat.draft.trim();
  const text = typed.length <= 500 ? typed : ''; // a long text stays in the field, to be sent on its own
  const reply = chat.reply;
  if (text || !typed) chatClearDraft(); else { chat.reply = null; chatBar(); }
  chat.pending++; chat.active = Date.now();
  chatPaint(true);
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries({ ...meta, reply: reply?.id })) if (v) q.set(k, String(v));
  try {
    const d = await api('POST', `${chatUrl()}/media?${q}`, blob, { 'content-type': blob.type || 'application/octet-stream', ...(text ? { 'x-caption': encodeURIComponent(text) } : {}) });
    chatAdd([d.message]);
  } catch (e) {
    if (!chat.draft && text) { chat.draft = text; chat.reply = reply; chatBar(); }
    toast(e.message, true);
  }
  chat.pending--;
  chatPaint(true);
  chatTick();
}
const CHAT_MAX_BYTES = 3_400_000;
function chatLoadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, done: () => URL.revokeObjectURL(url) });
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('אי אפשר לקרוא את התמונה הזו.')); };
    img.src = url;
  });
}
/**
 * A picked or pasted image. It is shown first and sent only after "send" (the room is everyone, and a wrong tap in
 * the photo picker should not be public). A GIF goes as it is (it would stop moving otherwise); a photo is made
 * smaller first, on a white background (JPEG has no transparency).
 */
async function chatSendFile(file) {
  if (!file || !file.type.startsWith('image/')) return toast('אפשר לבחור כאן תמונה או GIF.', true);
  try {
    const { img, done } = await chatLoadImage(file);
    const [w, h] = [img.naturalWidth, img.naturalHeight];
    let blob = file;
    let size = { w, h };
    if (file.type === 'image/gif') {
      if (file.size > CHAT_MAX_BYTES) { done(); return toast('ה־GIF הזה גדול מדי (עד 3.4MB).', true); }
    } else {
      const k = Math.min(1, 1600 / Math.max(w, h));
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(w * k), height: Math.round(h * k) });
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.82));
      if (!blob) { done(); throw new Error('אי אפשר להכין את התמונה לשליחה.'); }
      size = { w: c.width, h: c.height };
    }
    done();
    const preview = URL.createObjectURL(blob);
    const caption = chat.draft.trim();
    openModal({
      title: 'לשלוח לכולם?', skin: 'indigo', submit: 'שליחה',
      body: `<img class="ch-zoom" src="${preview}" alt="התמונה שתישלח">${caption && caption.length <= 500 ? `<p class="hint" dir="auto">${esc(caption)}</p>` : ''}`,
      onSubmit: () => { chatSendMedia(blob, size); },
    });
    setTimeout(() => URL.revokeObjectURL(preview), 60_000);
    return undefined;
  } catch (e) { return toast(e.message, true); }
}

// ---- voice messages ----
const CHAT_REC_MAX = 120; // seconds
async function chatRecStart() {
  if (chat.rec || chat.recStarting) return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('הדפדפן הזה לא יכול להקליט.', true);
  chat.recStarting = true;
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { chat.recStarting = false; return toast('אין גישה למיקרופון. אפשר לאשר אותה בהגדרות של הדפדפן או של הטלפון.', true); }
  chat.recStarting = false;
  const release = () => stream.getTracks().forEach((t) => t.stop());
  if (!chatInRoom()) return release();
  // AAC in MP4 plays everywhere, so it is asked for first (Safari records nothing else); then Opus in WebM (Chrome, Firefox).
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find((t) => MediaRecorder.isTypeSupported(t));
  let mr;
  try { mr = new MediaRecorder(stream, type ? { mimeType: type, audioBitsPerSecond: 48_000 } : undefined); } catch { release(); return toast('הדפדפן הזה לא יכול להקליט.', true); }
  const rec = { mr, stream, chunks: [], t0: Date.now(), tick: 0, send: false, dur: 0 };
  mr.ondataavailable = (e) => { if (e.data?.size) rec.chunks.push(e.data); };
  mr.onstop = () => {
    // Stopped by something else (a phone call, the microphone taken away): put the composer back and say so.
    if (chat.rec === rec) { chatRecStop(false); toast('ההקלטה הופסקה.', true); return; }
    chatRecDone(rec);
  };
  mr.onerror = () => { if (chat.rec === rec) { chatRecStop(false); toast('ההקלטה נכשלה.', true); } };
  stream.getTracks().forEach((t) => t.addEventListener('ended', () => { if (chat.rec === rec) { chatRecStop(false); toast('ההקלטה הופסקה.', true); } }));
  mr.start();
  rec.tick = setInterval(() => {
    const sec = (Date.now() - rec.t0) / 1000;
    const el = $('#chRecT');
    if (el) el.textContent = chatClock(sec);
    if (sec >= CHAT_REC_MAX) chatRecStop(true);
  }, 250);
  chat.rec = rec;
  chatBar();
  return undefined;
}
function chatRecStop(send) {
  const r = chat.rec;
  if (!r) return;
  chat.rec = null;
  r.send = send;
  r.dur = (Date.now() - r.t0) / 1000;
  clearInterval(r.tick);
  try { if (r.mr.state !== 'inactive') r.mr.stop(); } catch { /* already stopped */ }
  r.stream.getTracks().forEach((t) => t.stop());
  chatBar();
}
function chatRecDone(r) {
  if (!r.send) return;
  const blob = new Blob(r.chunks, { type: (r.mr.mimeType || 'audio/mp4').split(';')[0] });
  if (r.dur < 0.6 || !blob.size) return toast('ההקלטה קצרה מדי.');
  if (blob.size > CHAT_MAX_BYTES) return toast('ההקלטה ארוכה מדי לשליחה.', true);
  chatSendMedia(blob, { dur: r.dur.toFixed(1) });
}

// ---- listening to a recording ----
function chatPlayUi() {
  const id = chat.playing;
  const m = id && chatMsg(id);
  const box = id && document.querySelector(`[data-au="${id}"]`);
  if (!m || !box) return;
  const a = chat.audio;
  const total = (Number.isFinite(a.duration) && a.duration) || m.media.dur || 0;
  const btn = box.querySelector('.ch-play');
  const playing = !a.paused;
  if (btn.dataset.on !== String(playing)) { // only when it changes: the button keeps the focus, and a tap is never lost
    btn.dataset.on = String(playing);
    btn.innerHTML = playing ? CHAT_IC.pause : CHAT_IC.play;
    btn.setAttribute('aria-label', playing ? 'עצירה' : 'השמעת ההודעה הקולית');
  }
  box.querySelector('.ch-prog i').style.width = `${total ? Math.min(100, (a.currentTime / total) * 100) : 0}%`;
  box.querySelector('.ch-dur').textContent = chatClock(a.currentTime || total);
}
function chatPlay(id) {
  const m = chatMsg(id);
  if (!m?.media) return;
  if (!chat.audio) {
    chat.audio = new Audio();
    for (const ev of ['timeupdate', 'pause', 'play', 'loadedmetadata']) chat.audio.addEventListener(ev, chatPlayUi);
    chat.audio.addEventListener('ended', () => { chat.audio.currentTime = 0; chatPlayUi(); });
    chat.audio.addEventListener('error', () => { if (chat.playing) toast('אי אפשר להשמיע את ההקלטה הזו במכשיר הזה.', true); });
  }
  const a = chat.audio;
  if (chat.playing === id) { if (a.paused) a.play().catch(() => {}); else a.pause(); return; }
  const prev = chat.playing;
  a.pause();
  chat.playing = id;
  a.src = m.media.url;
  a.play().catch(() => {});
  const old = prev && chatMsg(prev);
  const box = old && document.querySelector(`[data-au="${prev}"]`);
  if (box) box.outerHTML = chatAudioHtml(old);
}

Object.assign(actions, {
  chatRetry: () => { chat.err = ''; chatPaint(false); chatLoad(); },
  chatOlder: (el) => chatOlder(el),
  chatBottom: () => { chatToBottom(); const p = $('#chNew'); if (p) p.hidden = true; chatMarkSeen(); },
  // A tap on a bubble (not on something inside it that does its own thing) or on its ⋯ button shows its actions.
  chatOpen: (el, e) => {
    if (!el.dataset.btn && (e.target.closest('a, button, .ch-au') || String(window.getSelection?.() || ''))) return;
    chat.open = chat.open === el.dataset.id ? null : el.dataset.id;
    chatPaint(false);
    document.querySelector('.ch-acts')?.scrollIntoView({ block: 'nearest' }); // the last message's actions would sit under the composer
    if (el.dataset.btn) document.querySelector(`#chm-${CSS.escape(el.dataset.id)} .ch-more`)?.focus({ preventScroll: true });
  },
  chatReply: (el) => { chat.reply = chatMsg(el.dataset.id) || null; chat.open = null; chatPaint(false); chatBar(true); },
  chatReplyCancel: () => { chat.reply = null; chatBar(true); },
  chatCopy: async (el) => {
    chat.open = null; chatPaint(false);
    try { await navigator.clipboard.writeText(chatMsg(el.dataset.id)?.text || ''); toast('הועתק'); } catch { toast('אי אפשר להעתיק כאן.', true); }
  },
  chatDelete: (el) => {
    const id = el.dataset.id;
    openModal({ title: 'למחוק את ההודעה?', skin: 'graphite', body: `<p>ההודעה תימחק ${chat.room === 'general' ? 'אצל כולם' : 'אצל כל מי שבשיחה'}. אי אפשר לבטל את זה.</p>`, submit: 'מחיקה', onSubmit: async () => {
      chat.open = null;
      try { await api('DELETE', `${chatUrl()}/${id}`); chatDrop([id]); } catch (e) { toast(e.message, true); }
      chatPaint(false);
    } });
  },
  chatJump: (el) => {
    const target = $(`#chm-${CSS.escape(el.dataset.id)}`);
    if (!target) return toast('ההודעה הזו ישנה יותר, או שנמחקה.');
    target.scrollIntoView({ block: 'center', behavior: REDUCED() ? 'auto' : 'smooth' });
    target.classList.remove('flash'); void target.offsetWidth; target.classList.add('flash');
  },
  chatZoom: (el) => {
    const m = chatMsg(el.dataset.id);
    if (m?.media) openModal({ title: `מאת ${m.name}`, skin: 'graphite', wide: true, body: `<img class="ch-zoom" src="${esc(m.media.url)}" alt="${esc(m.text || chatKind[m.media.kind])}">` });
  },
  chatPlay: (el) => chatPlay(el.dataset.id),
  chatRec: () => chatRecStart(),
  chatRecCancel: () => chatRecStop(false),
  chatRecSend: () => chatRecStop(true),
});
document.addEventListener('submit', (e) => { if (e.target.id === 'chBar') { e.preventDefault(); chatSendText(); } });
document.addEventListener('input', (e) => {
  if (e.target.id !== 'chText') return;
  chat.draft = e.target.value;
  $('#chBar').classList.toggle('has-text', !!chat.draft.trim());
  chatGrow();
});
document.addEventListener('keydown', (e) => {
  // With a real keyboard Enter sends and Shift+Enter starts a new line; on a phone Enter is a new line.
  if (e.target.id === 'chText' && e.key === 'Enter' && !e.shiftKey && !e.isComposing && !window.matchMedia('(pointer: coarse)').matches) { e.preventDefault(); chatSendText(); }
});
document.addEventListener('change', (e) => {
  if (e.target.id !== 'chFile') return;
  const f = e.target.files?.[0];
  e.target.value = '';
  if (f) chatSendFile(f);
});
document.addEventListener('paste', (e) => {
  if (e.target.id !== 'chText') return;
  if (e.clipboardData?.getData('text/plain')) return; // text wins (a copied table cell carries a picture of itself too)
  const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith('image/'));
  if (f) { e.preventDefault(); chatSendFile(f); }
});
// While typing on a phone the tab bar steps aside and the chat shrinks to the visible area (chatFit).
document.addEventListener('focusin', (e) => { if (e.target.id === 'chText') chatFit(); });


// ===== קריירה: what electrical-engineering jobs pay in Israel, and what the work is (docs/career.md) =====
// The data is the owner's own research from their other project, TAUy (its Career page): 71 roles in eight families,
// each with a monthly gross range per experience band, the employers that hire for it, the TAU courses that feed it,
// a paragraph on the day-to-day, and the salary source with its year. It is copied into public/careers.json by
// scripts/import-careers.py and loaded the first time this screen is opened. The wording and the rules are TAUy's:
// ranges, never single figures; the headline number is the 2–5 year band; a range borrowed from the nearest
// published title is marked as an estimate.
const career = { data: null, loading: false, err: '', q: '', fam: 'all', sort: 'default' };
const CR_FAM = { chip: 'שבבים', board: 'כרטיסים', rf: 'RF ואופטיקה', signal: 'אותות ואלגוריתמים', software: 'תוכנה', power: 'הספק', systems: 'מערכות', business: 'מעבר למעבדה' };
const CR_HUE = { chip: 232, board: 192, rf: 262, signal: 205, software: 150, power: 38, systems: 220, business: 26 };
// The numbers are wrapped so "2–5" and "6+" keep their order inside right-to-left text.
const CR_BANDS = [['entry', `${t1('0–2')} שנים`], ['mid', `${t1('2–5')} שנים`], ['senior', `${t1('6+')} שנים`]];
const CR_SORTS = [['default', 'לפי תחום'], ['high', 'שכר גבוה'], ['low', 'שכר נמוך'], ['az', 'א–ת']];
const CR_IC = {
  qa: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.75" y="7.25" width="16.5" height="12" rx="3"/><path d="M9 7V5.75A1.5 1.5 0 0 1 10.5 4.25h3A1.5 1.5 0 0 1 15 5.75V7M3.75 12.5h16.5M12 11.5v2"/></svg>',
  chip: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="6.75" y="6.75" width="10.5" height="10.5" rx="2"/><path d="M9.5 4v2.75M14.5 4v2.75M9.5 17.25V20M14.5 17.25V20M4 9.5h2.75M4 14.5h2.75M17.25 9.5H20M17.25 14.5H20"/></svg>',
  board: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="14" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.2"/><path d="M9.7 9.5H14v5h2.5M8.5 14.5h3"/></svg>',
  rf: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 12.5V20M9 20h6M8.2 9.3a5.4 5.4 0 0 1 7.6 0M5.6 6.6a9 9 0 0 1 12.8 0"/><circle cx="12" cy="12" r="1.2"/></svg>',
  signal: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12h2.2l1.8-5 3 10 2.6-7.5 1.7 2.5H20.5"/></svg>',
  software: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 7.5L4.5 12 9 16.5M15 7.5l4.5 4.5-4.5 4.5M13.2 5.5l-2.4 13"/></svg>',
  power: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M13 3.75L6 13.25h5l-1 7 7-9.5h-5z"/></svg>',
  systems: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="9.5" y="4" width="5" height="4" rx="1"/><rect x="4" y="16" width="5" height="4" rx="1"/><rect x="15" y="16" width="5" height="4" rx="1"/><path d="M12 8v4M6.5 16v-2.5h11V16"/></svg>',
  business: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.75" y="7.25" width="16.5" height="12" rx="3"/><path d="M9 7V5.75A1.5 1.5 0 0 1 10.5 4.25h3A1.5 1.5 0 0 1 15 5.75V7M3.75 12.5h16.5"/></svg>',
};
/** "₪27,000–₪37,000", always read left to right. */
const crRange = ([min, max]) => `<bdi dir="ltr">₪${min.toLocaleString('he-IL')}–₪${max.toLocaleString('he-IL')}</bdi>`;
const crMid = (r) => (r.mid[0] + r.mid[1]) / 2;
const crRole = (slug) => career.data?.roles.find((r) => r.slug === slug);
async function careerLoad() {
  if (career.loading || career.data) return;
  career.loading = true; career.err = '';
  try {
    const res = await fetch('/careers.json');
    if (!res.ok) throw new Error(`אי אפשר לטעון את נתוני הקריירה (${res.status}).`);
    career.data = await res.json();
  } catch (e) { career.err = e.message || 'אי אפשר לטעון את נתוני הקריירה.'; }
  career.loading = false;
  if (currentRoute() === 'career') render();
}
function careerRoles() {
  const q = career.q.trim().toLowerCase();
  let out = (career.data?.roles || []).filter((r) => (career.fam === 'all' || r.family === career.fam)
    && (!q || [r.title, r.titleEn, r.summary, ...r.employers].some((s) => s.toLowerCase().includes(q))));
  // The salary sorts use the middle of the 2–5 year band: the same number the row shows.
  if (career.sort === 'high') out = [...out].sort((a, b) => crMid(b) - crMid(a));
  else if (career.sort === 'low') out = [...out].sort((a, b) => crMid(a) - crMid(b));
  else if (career.sort === 'az') out = [...out].sort((a, b) => a.title.localeCompare(b.title, 'he'));
  return out;
}
function careerListHtml() {
  if (career.err) return `<div class="tile">${emptyState(esc(career.err), '<button type="button" class="btn sm" data-action="crRetry">לנסות שוב</button>')}</div>`;
  if (!career.data) return '<div class="loading" role="status"><span class="sr">טוען…</span><i class="sk sk-card"></i><i class="sk"></i><i class="sk"></i></div>';
  const roles = careerRoles();
  if (!roles.length) return `<div class="tile">${emptyState('אין תפקיד שמתאים לחיפוש.')}</div>`;
  return `<ul class="cr-list" aria-label="תפקידים">${roles.map((r) => `<li><button type="button" class="cr-row tile" data-action="crOpen" data-id="${esc(r.slug)}" style="--h: ${CR_HUE[r.family] ?? 232}">
      <span class="cr-ic" aria-hidden="true">${CR_IC[r.family] || CR_IC.qa}</span>
      <span class="cr-main">
        <span class="cr-t" dir="auto">${esc(r.title)}</span>
        <span class="cr-s" dir="auto">${esc(r.summary)}</span>
        <span class="cr-pay"><b>${crRange(r.mid)}</b><span>${t1('2–5')} שנים · ברוטו לחודש</span></span>
        <span class="cr-tags"><span class="chip">${esc(CR_FAM[r.family] || r.family)}</span>${r.basis === 'derived' ? '<span class="chip cr-est">הערכה לפי תפקיד קרוב</span>' : ''}</span>
      </span>${IC3.chevL}</button></li>`).join('')}</ul>
    <p class="group-foot">${roles.length === 1 ? 'תפקיד אחד' : `${roles.length} תפקידים`}. טווחי שכר מטבלאות שכר ישראליות שפורסמו; המקור והשנה מופיעים בכל תפקיד.</p>`;
}
// The screen has two tabs: משרות (open jobs, the block below) and שכר (the salary board, as it was).
const CAREER_TABS = [['jobs', 'משרות'], ['pay', 'שכר']];
const careerTab = () => (ui.careerTab === 'pay' ? 'pay' : 'jobs');
function careerPayHtml() {
  if (!career.data && !career.loading && !career.err) careerLoad();
  return `
  <div class="filters cr-filters">
    <label class="search"><span class="sr">חיפוש תפקידים</span>${IC2.search}<input type="search" id="crQ" placeholder="חיפוש תפקידים…" value="${esc(career.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
    <label class="select-wrap"><span class="sr">מיון</span><select id="crSort" data-change="crSort">${CR_SORTS.map(([k, l]) => `<option value="${k}" ${career.sort === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
  </div>
  <div class="pills" role="group" aria-label="תחום" data-scroll-x>
    ${[['all', 'הכול'], ...Object.entries(CR_FAM)].map(([k, l]) => `<button type="button" class="pill${career.fam === k ? ' on' : ''}" data-action="crFam" data-k="${k}" aria-pressed="${career.fam === k}">${esc(l)}</button>`).join('')}
  </div>
  <div id="crList">${careerListHtml()}</div>`;
}
function viewCareer() {
  const tab = careerTab();
  // The two tabs sit beside the title (in the toolbar on the Mac), so the screen starts with content, not controls.
  const tabs = `<div class="seg cr-tabs" role="tablist" aria-label="מה להציג">${CAREER_TABS.map(([k, l]) => `<button type="button" role="tab" data-action="crTab" data-k="${k}" class="${tab === k ? 'on' : ''}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>`;
  return `
  ${pageHead('קריירה', tab === 'jobs' ? '' : 'כמה באמת משלמים בהנדסת חשמל, ומה העבודה עצמה.', tabs)}
  ${tab === 'jobs' ? jobsHtml() : careerPayHtml()}`;
}
function careerOpen(slug) {
  const r = crRole(slug);
  if (!r) return;
  const courses = r.courses.map((c) => career.data.courses[c]).filter(Boolean);
  openModal({
    title: r.title, skin: 'indigo', wide: true,
    body: `<div class="cr-d" style="--h: ${CR_HUE[r.family] ?? 232}">
      <p class="cr-d-sum" dir="auto">${esc(r.summary)}</p>
      <div class="cr-tags"><span class="chip">${esc(CR_FAM[r.family] || r.family)}</span>${r.titleEn ? `<span class="chip" dir="ltr">${esc(r.titleEn)}</span>` : ''}</div>
      <section aria-labelledby="crPayH"><h3 class="group-h" id="crPayH">שכר ברוטו לחודש</h3>
        <ul class="cr-bands">${CR_BANDS.map(([k, l]) => `<li${k === 'mid' ? ' class="on"' : ''}><span>${l}</span><b>${crRange(r[k])}</b></li>`).join('')}</ul>
        ${r.basis === 'derived' ? `<p class="cr-note"><b>הערכה לפי תפקיד קרוב.</b> <span dir="auto">${esc(r.note || 'אין נתוני שכר ישראליים שמפורסמים לתפקיד הזה בשמו. הטווח נלקח מהתפקיד הקרוב ביותר שכן מפורסם.')}</span></p>` : (r.note ? `<p class="cr-note" dir="auto">${esc(r.note)}</p>` : '')}
      </section>
      <section aria-labelledby="crDayH"><h3 class="group-h" id="crDayH">מה העבודה באמת</h3><p class="cr-p" dir="auto">${esc(r.day)}</p></section>
      ${r.employers.length ? `<section aria-labelledby="crEmpH"><h3 class="group-h" id="crEmpH">מי מגייס לזה</h3><div class="cr-tags">${r.employers.map((e) => `<span class="chip" dir="auto">${esc(e)}</span>`).join('')}</div></section>` : ''}
      ${courses.length ? `<section aria-labelledby="crCrsH"><h3 class="group-h" id="crCrsH">קורסים באוניברסיטה להתמקד בהם</h3><ul class="cr-courses">${courses.map((c) => `<li dir="auto">${esc(c)}</li>`).join('')}</ul></section>` : ''}
      <p class="cr-src">מקור נתוני השכר: <a href="${esc(r.source.url)}" target="_blank" rel="noopener noreferrer"><bdi>${esc(r.source.name)}</bdi></a>, <bdi dir="ltr">${esc(r.source.year)}</bdi>.</p>
    </div>`,
  });
}
Object.assign(actions, {
  crOpen: (el) => careerOpen(el.dataset.id),
  crFam: (el) => { career.fam = el.dataset.k; render(); },
  crRetry: () => { career.err = ''; render(); },
  crTab: (el) => { ui.careerTab = el.dataset.k === 'pay' ? 'pay' : 'jobs'; saveUi(); render(); },
});
Object.assign(changes, { crSort: (el) => { career.sort = el.value; render(); } });
// Typing in the search field repaints only the list, so the field keeps the keyboard and the cursor.
document.addEventListener('input', (e) => {
  if (e.target.id !== 'crQ') return;
  career.q = e.target.value;
  const list = $('#crList');
  if (list) list.innerHTML = careerListHtml();
});
// ===== משרות: open jobs for electrical engineers in Israel (docs/jobs.md) =====
// The server reads employers' own career sites once a day (lib/jobs/*) and keeps one list for everyone. This block
// shows it: grouped by company, searchable, filtered by field, level and area. Every string from a job site is
// escaped, and a job's link is only ever shown when it is a plain http(s) address.
// scope: the quick filter in the summary band (all / new / student and junior). view: company cards or one flat list.
const jobsUi = { data: null, loading: false, err: '', scanning: false, asked: false, q: '', scope: 'all', field: 'all', level: 'all', area: 'all', view: 'co', filters: false, sel: null, open: new Set(), limit: 60 };
const JB_SCOPES = [['all', 'כל המשרות'], ['new', 'חדשות'], ['entry', "סטודנט וג'וניור"]];
const JB_VIEWS = [['co', 'חברות'], ['list', 'רשימה']];
// One hue per field: the dot on a job row and on the field's chip.
const JB_HUE = { chips: 228, verif: 270, analog: 300, rf: 330, optics: 355, device: 20, power: 40, arch: 62, fpga: 92, software: 125, embedded: 155, dsp: 178, board: 195, comm: 212, systems: 250, other: 230 };
const jbDot = (field) => `<i class="jb-dot" style="--h: ${JB_HUE[field] ?? 230}" aria-hidden="true"></i>`;
const jbInScope = (j, scope) => (scope === 'new' ? jbNew(j) : scope === 'entry' ? j.level === 'student' || j.level === 'junior' : true);
/** "לפני 3 ימים" for a posting date (days, then months; nothing finer is known). */
function jbAgo(ms) {
  const days = Math.floor((sod(now()) - sod(ms)) / DAY);
  if (days <= 0) return 'היום';
  if (days === 1) return 'אתמול';
  if (days === 2) return 'לפני יומיים';
  if (days < 30) return `לפני ${days} ימים`;
  if (days < 60) return 'לפני חודש';
  return days < 365 ? `לפני ${Math.floor(days / 30)} חודשים` : 'לפני יותר משנה';
}
const JB_NEW_MS = 3 * DAY;
const JB_SHOWN = 4;          // jobs shown on a closed company card
const JB_OPEN_ALL = 40;      // with this few results every card is open
const jbLabel = (list, k) => (list || []).find(([key]) => key === k)?.[1] || k;
const jbWhen = (j) => j.posted ?? j.firstSeen;
/** The חדש chip: posted in the last three days, or (no date) first seen then, unless it was there when we first read that employer. */
const jbNew = (j) => (j.posted ? now() - j.posted < JB_NEW_MS : !j.baseline && now() - j.firstSeen < JB_NEW_MS);
const jbHttp = (u) => (/^https?:\/\//i.test(String(u || '')) ? u : '');

function jobsTake(data) {
  const labels = new Map(data.fields);
  for (const j of data.jobs) j._hay = [j.title, j.company, j.city, j.loc, ...j.fields.map((f) => labels.get(f)), j.snippet].join(' ').toLowerCase();
  jobsUi.data = data;
}
async function jobsLoad() {
  if (jobsUi.loading) return;
  jobsUi.loading = true; jobsUi.err = '';
  try {
    jobsTake(await api('GET', '/api/jobs'));
    // Old or empty: ask the server to scan now (once per visit). Someone else's scan running: look again in a while.
    if (jobsUi.data.scanning) setTimeout(() => { if (currentRoute() === 'career' && !jobsUi.scanning) jobsLoad(); }, 20000);
    else if (jobsUi.data.stale && !jobsUi.asked) jobsScan(false);
  } catch (e) { jobsUi.err = e.message || 'אי אפשר לטעון את המשרות.'; }
  jobsUi.loading = false;
  if (currentRoute() === 'career') render();
}
async function jobsScan(byHand) {
  if (jobsUi.scanning) return;
  jobsUi.asked = true; jobsUi.scanning = true;
  if (currentRoute() === 'career') render();
  try { jobsTake(await api('POST', '/api/jobs/scan', {})); if (byHand) toast('המשרות עודכנו'); } catch (e) { if (byHand) toast(e.message, true); }
  jobsUi.scanning = false;
  if (currentRoute() === 'career') render();
}
/** The jobs that match the search and the selects; `anyField` ignores the field pill (for the pills' own counts). */
function jobsMatch(anyField = false) {
  // A short word ("rf", "dsp") must start a word, or it would match inside "interface"; longer ones match anywhere.
  const tests = jobsUi.q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    .map((w) => (w.length > 3 ? (hay) => hay.includes(w) : ((re) => (hay) => re.test(hay))(new RegExp(`(^|[^a-z0-9\u0590-\u05ff])${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))));
  return (jobsUi.data?.jobs || []).filter((j) => (anyField || jobsUi.field === 'all' || j.fields.includes(jobsUi.field)) && jbInScope(j, jobsUi.scope)
    && (jobsUi.level === 'all' || j.level === jobsUi.level) && (jobsUi.area === 'all' || j.area === jobsUi.area) && tests.every((t) => t(j._hay)));
}
function jbLogoSrc(company) {
  const logo = jobsUi.data?.companies[company]?.logo || '';
  return jbHttp(logo) || (/^\/logos\/[\w.-]+$/.test(logo) ? logo : '');
}
const jbLetter = (company) => ([...String(company || '?').trim()][0] || '?').toUpperCase();
/** A company's logo tile (`size`: '' 44px on a card, 'sm' 32px in the flat list), or its first letter. */
function jbLogo(company, size = '') {
  const src = jbLogoSrc(company);
  const px = size === 'sm' ? 32 : 44;
  return `<span class="jb-logo${size ? ` ${size}` : ''}">${src ? `<img src="${esc(src)}" data-logo="${esc(jbLetter(company))}" alt="" width="${px}" height="${px}" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : `<span class="jb-letter" aria-hidden="true">${esc(jbLetter(company))}</span>`}</span>`;
}
/** One job in a list. On a company card it starts with its field's dot; in the flat list, with the company's logo and name. */
function jbRow(j, flat = false) {
  const d = jobsUi.data;
  const meta = [flat ? `<b><bdi>${esc(j.company)}</bdi></b>` : '', j.city ? `<bdi>${esc(j.city)}</bdi>` : '', esc(jbLabel(d.fields, j.fields[0])),
    j.level !== 'mid' ? esc(jbLabel(d.levels, j.level)) : '', j.posted ? jbAgo(j.posted) : ''].filter(Boolean).join(' · ');
  return `<li><button type="button" class="jb-row${jobsUi.sel === j.id ? ' on' : ''}" data-action="jbOpen" data-id="${esc(j.id)}">
    ${flat ? jbLogo(j.company, 'sm') : jbDot(j.fields[0])}
    <span class="jb-row-main"><span class="jb-t"><bdi>${esc(j.title)}</bdi></span><span class="jb-m">${meta}</span></span>
    ${jbNew(j) ? '<span class="jb-newtag">חדש</span>' : ''}</button></li>`;
}
/** The summary: three numbers that are also the quick filters. */
function jbBandHtml() {
  const jobs = jobsUi.data.jobs;
  const n = { all: jobs.length, new: jobs.filter((j) => jbInScope(j, 'new')).length, entry: jobs.filter((j) => jbInScope(j, 'entry')).length };
  return `<div class="sum-band tile" role="group" aria-label="סינון מהיר">${JB_SCOPES.map(([k, l]) => `<button type="button" class="sum-stat" data-action="jbScope" data-k="${k}" aria-pressed="${jobsUi.scope === k}"><b>${n[k].toLocaleString('he-IL')}</b><span>${l}</span></button>`).join('')}</div>`;
}
/** Everything under the search row: field chips, the result line, the list and the foot. Typing repaints only this. */
function jobsBodyHtml() {
  const d = jobsUi.data;
  if (jobsUi.err && !d) return `<div class="tile">${emptyState(esc(jobsUi.err), '<button type="button" class="btn sm" data-action="jbRetry">לנסות שוב</button>')}</div>`;
  if (!d) return '<div class="loading" role="status"><span class="sr">טוען…</span><i class="sk sk-card"></i><i class="sk"></i><i class="sk"></i></div>';
  const scanning = jobsUi.scanning || d.scanning;
  const status = scanning ? `<p class="jb-status" role="status"><span class="spin" aria-hidden="true"></span>סורק משרות… זה לוקח דקה או שתיים.</p>` : '';
  if (!d.jobs.length) return `${status}<div class="tile">${emptyState(scanning ? 'סורק משרות בפעם הראשונה…' : 'עדיין אין משרות ברשימה.', scanning ? '' : '<button type="button" class="btn sm" data-action="jbScan">סריקה עכשיו</button>')}</div>`;

  const pool = jobsMatch(true);
  const jobs = jobsUi.field === 'all' ? pool : pool.filter((j) => j.fields.includes(jobsUi.field));
  const count = new Map();
  for (const j of pool) for (const f of j.fields) count.set(f, (count.get(f) || 0) + 1);
  const pills = [['all', 'הכול', pool.length], ...d.fields.filter(([k]) => count.get(k) || k === jobsUi.field).map(([k, l]) => [k, l, count.get(k) || 0])];
  const groups = new Map();
  for (const j of jobs) groups.set(j.company, [...(groups.get(j.company) || []), j]);

  let list;
  if (!jobs.length) list = `<div class="tile">${emptyState('אין משרה שמתאימה לחיפוש.', '<button type="button" class="btn sm" data-action="jbClear">ניקוי הסינון</button>')}</div>`;
  else if (jobsUi.view === 'list') {
    const sorted = [...jobs].sort((a, b) => jbWhen(b) - jbWhen(a));
    list = `<section class="jb-co jb-flat tile"><ul class="jb-rows" aria-label="משרות, החדשות קודם">${sorted.slice(0, jobsUi.limit).map((j) => jbRow(j, true)).join('')}</ul>
      ${sorted.length > jobsUi.limit ? `<button type="button" class="jb-more" data-action="jbMore">עוד ${Math.min(60, sorted.length - jobsUi.limit)} משרות</button>` : ''}</section>`;
  } else {
    const cards = [...groups].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
    list = `<div class="jb-list">${cards.map(([company, mine]) => {
      mine.sort((a, b) => jbWhen(b) - jbWhen(a));
      const open = jobs.length <= JB_OPEN_ALL || jobsUi.open.has(company);
      const site = jbHttp(d.companies[company]?.site);
      // what this company is hiring for: its three commonest fields among the jobs shown
      const tally = new Map();
      for (const j of mine) tally.set(j.fields[0], (tally.get(j.fields[0]) || 0) + 1);
      const top = [...tally].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([f]) => esc(jbLabel(d.fields, f))).join(' · ');
      return `<section class="jb-co tile" aria-label="${esc(company)}">
        <header class="jb-co-h">${jbLogo(company)}<div class="jb-co-n"><b><bdi>${esc(company)}</bdi></b><span>${top}</span></div>
          <span class="jb-co-count">${mine.length.toLocaleString('he-IL')}<span class="sr"> משרות</span></span>
          ${site ? `<a class="jb-site" href="${esc(site)}" target="_blank" rel="noopener noreferrer" aria-label="לאתר הקריירה של ${esc(company)}" title="לאתר הקריירה">${IC2.ext}</a>` : ''}</header>
        <ul class="jb-rows">${(open ? mine : mine.slice(0, JB_SHOWN)).map((j) => jbRow(j)).join('')}</ul>
        ${mine.length > JB_SHOWN && jobs.length > JB_OPEN_ALL ? `<button type="button" class="jb-more" data-action="jbToggle" data-co="${esc(company)}" aria-expanded="${open}">${open ? 'פחות' : `כל ${mine.length.toLocaleString('he-IL')} המשרות`}</button>` : ''}
      </section>`;
    }).join('')}</div>`;
  }

  const answered = d.sources.filter((s) => s.ok).length;
  // A big employer we read by hand is reported whenever it fails. One of techmap's generated addresses only if it
  // ever answered: a few dozen of those are simply dead.
  const failed = d.sources.filter((s) => !s.ok && (s.everOk || !s.generated));
  const q = jobsUi.q.trim();
  const out = [['AllJobs', `https://www.alljobs.co.il/SearchResultsGuest.aspx?page=1&position=&type=&freetxt=${encodeURIComponent(q || 'מהנדס חשמל')}`],
    ['Drushim', `https://www.drushim.co.il/jobs/search/${encodeURIComponent(q || 'מהנדס חשמל')}/`],
    ['LinkedIn', `https://www.linkedin.com/jobs/search/?keywords=${encodeURIComponent(q || 'Electrical Engineer')}&location=Israel`],
    ['GotFriends', 'https://www.gotfriends.co.il/jobslobby/hardware/']];
  return `${status}
  <div class="pills jb-pills" role="group" aria-label="תחום" data-scroll-x>${pills.map(([k, l, n]) => `<button type="button" class="pill${jobsUi.field === k ? ' on' : ''}" data-action="jbField" data-k="${esc(k)}" aria-pressed="${jobsUi.field === k}">${k === 'all' ? '' : jbDot(k)}${esc(l)} <span class="pill-n">${n.toLocaleString('he-IL')}</span></button>`).join('')}</div>
  <div class="res-bar"><p class="res-bar-t" role="status">${jobs.length === 1 ? 'משרה אחת' : `${jobs.length.toLocaleString('he-IL')} משרות`}${groups.size > 1 ? ` ב־${groups.size.toLocaleString('he-IL')} חברות` : ''}</p>
    <div class="seg jb-view" role="group" aria-label="תצוגה">${JB_VIEWS.map(([k, l]) => `<button type="button" data-action="jbView" data-k="${k}" class="${jobsUi.view === k ? 'on' : ''}" aria-pressed="${jobsUi.view === k}">${l}</button>`).join('')}</div></div>
  ${list}
  <div class="jb-foot">
    <p class="jb-out"><span>לחפש גם ב:</span>${out.map(([name, href]) => `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${name}${IC2.ext}</a>`).join('')}</p>
    <p class="group-foot">${d.scannedAt ? `עודכן ${esc(rel(d.scannedAt))}. ` : ''}${answered} מקורות ענו בסריקה האחרונה: אתרי הקריירה של החברות עצמן, ו־<a href="https://github.com/mluggy/techmap" target="_blank" rel="noopener noreferrer">techmap</a> (ODbL) לשאר.</p>
    ${failed.length ? `<details class="jb-failed"><summary>${failed.length} מקורות לא ענו בסריקה האחרונה</summary><p dir="auto">${failed.map((s) => esc(s.company)).join(' · ')}</p><p>המשרות שלהם נשארות עד שלושה ימים, ואז יורדות.</p></details>` : ''}
    ${d.canForce && !scanning ? '<button type="button" class="btn sm" data-action="jbScan">סריקה עכשיו</button>' : ''}
  </div>`;
}
function jobsHtml() {
  if (!jobsUi.data && !jobsUi.loading && !jobsUi.err) jobsLoad();
  const d = jobsUi.data;
  if (!d?.jobs.length) return `<div id="jbBody">${jobsBodyHtml()}</div>`;
  const select = (id, label, all, list, cur) => `<label class="select-wrap"><span class="sr">${label}</span><select data-change="${id}"><option value="all">${all}</option>${list.map(([k, l]) => `<option value="${esc(k)}" ${cur === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  const active = (jobsUi.level !== 'all') + (jobsUi.area !== 'all');
  const open = jobsUi.filters || active > 0;
  // One row: search, and (on the phone) a button that opens the two selects under it. On the Mac they sit in the row.
  return `
  <div class="jb-top">${jbBandHtml()}
  <div class="jb-tools">
    <label class="search"><span class="sr">חיפוש משרות</span>${IC2.search}<input type="search" id="jbQ" placeholder="חיפוש משרה, חברה או עיר…" value="${esc(jobsUi.q)}" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search"></label>
    <button type="button" class="btn jb-fbtn" data-action="jbFilters" aria-expanded="${open}" aria-controls="jbFilters">סינון${active ? `<span class="cnt-badge">${active}</span>` : ''}</button>
    <div class="jb-filters${open ? ' open' : ''}" id="jbFilters">${select('jbLevel', 'רמה', 'כל הרמות', d.levels, jobsUi.level)}${select('jbArea', 'אזור', 'כל הארץ', d.areas.filter(([k]) => k !== 'other'), jobsUi.area)}</div>
  </div></div>
  <div id="jbBody">${jobsBodyHtml()}</div>`;
}
/** A description as paragraphs, headings and bullet lists. Every character is escaped. */
function jbText(text) {
  const out = [];
  let items = [];
  const flush = () => { if (items.length) { out.push(`<ul>${items.map((t) => `<li dir="auto">${esc(t)}</li>`).join('')}</ul>`); items = []; } };
  for (const raw of String(text || '').split('\n')) {
    const line = raw.trim();
    if (!line) { flush(); continue; }
    const bullet = line.match(/^[•\-–*·]\s+(.*)$/);
    if (bullet) { items.push(bullet[1]); continue; }
    flush();
    out.push(line.length <= 70 && (/[:：]$/.test(line) || /^(job )?(description|requirements|qualifications|responsibilities|(basic|preferred|minimum|additional) (qualifications|information|requirements)|about (the|us).{0,30}|what you.{0,40}|who you are|nice to have|advantages?|overview|דרישות|תיאור התפקיד|תיאור|יתרון|יתרונות)$/i.test(line))
      ? `<h4 dir="auto">${esc(line)}</h4>` : `<p dir="auto">${esc(line)}</p>`);
  }
  flush();
  return out.join('');
}
/** A job's details in the app's own sheet: facts, the way to apply, then the description (loaded on opening). */
function jobSheet(j) {
  const d = jobsUi.data;
  const href = jbHttp(j.url);
  // techmap's links mostly lead to the posting on LinkedIn, so the button says where it goes.
  const onLinkedIn = /^https?:\/\/([a-z0-9-]+\.)*linkedin\.com\//i.test(href);
  const site = jbHttp(d.companies[j.company]?.site);
  const source = d.sources.find((s) => s.id === j.src);
  const date = (ms) => new Date(ms).toLocaleDateString('he-IL', { day: 'numeric', month: 'long', year: 'numeric' });
  const src = jbLogoSrc(j.company);
  const mark = src ? `<img class="jb-mini" src="${esc(src)}" data-logo="${esc(jbLetter(j.company))}" alt="" width="30" height="30" referrerpolicy="no-referrer">` : `<span class="jb-letter" aria-hidden="true">${esc(jbLetter(j.company))}</span>`;
  const actions = `${href ? `<a class="btn primary wide" href="${esc(href)}" target="_blank" rel="noopener noreferrer">${onLinkedIn ? 'למשרה ב־LinkedIn' : 'להגשה באתר החברה'}</a>` : ''}${site && site !== href ? `<a class="btn ghost wide" href="${esc(site)}" target="_blank" rel="noopener noreferrer">אתר הקריירה של <bdi>${esc(j.company)}</bdi></a>` : ''}`;
  const facts = `<ul class="sh-list jb-facts">${shRow(mark, 'חברה', `<bdi>${esc(j.company)}</bdi>`)}${shRow(IC3.pin, 'מיקום', `<span dir="auto">${esc(j.loc || j.city || 'ישראל')}</span>`)}${shRow(IC3.stack, 'תחום', j.fields.map((f) => esc(jbLabel(d.fields, f))).join(' · '))}${shRow(IC3.person, 'רמה', esc(jbLabel(d.levels, j.level)))}${shRow(IC3.clock, j.posted ? 'פורסם' : 'נראה לראשונה', `${esc(date(j.posted || j.firstSeen))}${j.posted ? ` <span class="muted">(${jbAgo(j.posted)})</span>` : ''}`)}${shRow(IC3.flag, 'מקור', `<bdi>${esc(j.src === 'techmap' ? 'techmap' : `אתר הקריירה של ${source?.company || j.company}`)}</bdi>`)}</ul>`;
  const desc = `<section aria-labelledby="jbDescH"><h3 class="group-h" id="jbDescH">תיאור המשרה</h3>
    <div class="jb-desc" id="jbDesc" data-id="${esc(j.id)}"><div class="loading" role="status"><span class="sr">טוען…</span><i class="sk"></i><i class="sk"></i><i class="sk"></i></div></div></section>`;
  const mac = isMac(); // the inspector puts the actions on top by itself; on the phone they go right under the facts
  return sheetFrame({
    skin: 'indigo', glyph: CR_IC.qa, kind: 'משרה', title: esc(j.title),
    sub: `<bdi>${esc(j.company)}</bdi>${j.city ? ` · <bdi>${esc(j.city)}</bdi>` : ''}${jbNew(j) ? ' · חדש' : ''}`,
    body: mac ? `${facts}${desc}` : `${facts}${actions ? `<div class="sh-actions">${actions}</div>` : ''}${desc}`, actions: mac ? actions : '',
  });
}
function jobOpen(id, row) {
  const j = jobsUi.data?.jobs.find((x) => x.id === id);
  if (!j) return;
  if (isMac()) { // the list stays beside the inspector, so mark which job is open
    jobsUi.sel = id;
    document.querySelectorAll('.jb-row.on').forEach((r) => r.classList.remove('on'));
    row?.classList.add('on');
  }
  openSheet(jobSheet(j), null);
  api('GET', `/api/jobs/${encodeURIComponent(j.id)}`).then((r) => r.description, () => null).then((text) => {
    const box = $('#jbDesc');
    if (box && box.dataset.id === j.id) box.innerHTML = text ? jbText(text) : '<p class="muted">המקור לא מפרסם תיאור למשרה הזאת. הפרטים המלאים בקישור.</p>';
  });
}
Object.assign(actions, {
  jbOpen: (el) => jobOpen(el.dataset.id, el),
  jbScope: (el) => { jobsUi.scope = el.dataset.k; jobsUi.limit = 60; render(); },
  jbField: (el) => { jobsUi.field = el.dataset.k; jobsUi.limit = 60; render(); },
  jbView: (el) => { jobsUi.view = el.dataset.k === 'list' ? 'list' : 'co'; jobsUi.limit = 60; render(); },
  jbFilters: () => { jobsUi.filters = !jobsUi.filters; render(); },
  jbToggle: (el) => { const c = el.dataset.co; if (jobsUi.open.has(c)) jobsUi.open.delete(c); else jobsUi.open.add(c); render(); },
  jbMore: () => { jobsUi.limit += 60; render(); },
  jbClear: () => { Object.assign(jobsUi, { q: '', scope: 'all', field: 'all', level: 'all', area: 'all', limit: 60 }); render(); },
  jbRetry: () => { jobsUi.err = ''; render(); },
  jbScan: () => jobsScan(true),
});
Object.assign(changes, {
  jbLevel: (el) => { jobsUi.level = el.value; render(); },
  jbArea: (el) => { jobsUi.area = el.value; render(); },
});
// Typing repaints only what is under the field, so the field keeps the keyboard and the cursor.
document.addEventListener('input', (e) => {
  if (e.target.id !== 'jbQ') return;
  jobsUi.q = e.target.value; jobsUi.limit = 60;
  const body = $('#jbBody');
  if (body) body.innerHTML = jobsBodyHtml();
});
// A company logo that does not load becomes the company's first letter. ("error" does not bubble, so: capture.)
document.addEventListener('error', (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement) || !img.hasAttribute('data-logo')) return;
  const tile = document.createElement('span');
  tile.className = 'jb-letter'; tile.setAttribute('aria-hidden', 'true');
  tile.textContent = img.dataset.logo || '?';
  img.replaceWith(tile);
}, true);

Object.assign(VIEWS, { career: viewCareer });

// ===== חדשות: the daily news digest (server: lib/news.js; docs/news.md). Owner only for now (S.lab). =====
// Today's important engineering, tech, business and world news, chosen and written in Hebrew by Claude from the
// morning's feeds, each with a picture, a summary and why it matters; the full article opens at its source.
const NEWS_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 5.25h10.75v12.5a2 2 0 0 0 2 2H7.5a2 2 0 0 1-2-2z" class="ic-fill-soft"/><path d="M5.5 5.25h10.75v12.5a2 2 0 0 0 2 2H7.5a2 2 0 0 1-2-2zM16.25 9h2.25v8.75a2 2 0 0 1-2 2M8.5 9h4.75M8.5 12.25h4.75M8.5 15.5h3"/></svg>';
const NEWS_CATS = [['all', 'הכול'], ['engineering', 'הנדסה'], ['research', 'מחקר'], ['tech', 'טכנולוגיה'], ['business', 'עסקים'], ['world', 'גיאופוליטיקה']];
const newsUi = { data: null, loading: false, err: '', building: false, asked: false, cat: 'all' };
// Today's news unread (owner only for now): from 06:00 Israel time until today's edition has been opened. Marked on the
// account (settings.newsSeen), so reading it on one device clears it on the others. The app's icon shows the same as a
// badge (iOS: a number) whenever the app runs; the morning notification sets it while the app is closed.
const ilNow = () => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date()).map((x) => [x.type, x.value])); return { date: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) }; };
const newsUnread = () => { if (!S?.lab) return false; const n = ilNow(); return n.hour >= 6 && S.user.settings.newsSeen !== n.date; };
// The icon's number: unread news (1) plus unread chat messages (1; the app knows only whether there are any). Set only
// when it changes.
let badgeShown = -1;
function syncBadge() {
  if (!S?.lab || !('setAppBadge' in navigator)) return;
  const n = (newsUnread() ? 1 : 0) + (chatHasNew() ? 1 : 0);
  if (n === badgeShown) return;
  badgeShown = n;
  (n ? navigator.setAppBadge(n) : navigator.clearAppBadge()).catch(() => { badgeShown = -1; });
}
function newsMarkSeen(date) {
  if (!S?.lab || S.user.settings.newsSeen === date) return;
  S.user.settings.newsSeen = date;
  api('PUT', '/api/settings', { newsSeen: date }).catch(() => {});
  syncBadge();
  renderSidebar();
}
async function newsLoad() {
  if (newsUi.loading) return;
  newsUi.loading = true; newsUi.err = '';
  try {
    newsUi.data = await api('GET', '/api/daily-news');
    const d = newsUi.data;
    const fresh = d.edition && d.edition.date === d.date;
    if (!fresh && d.building) setTimeout(() => { if (currentRoute() === 'daily') newsLoad(); }, 12000);
    else if (!fresh && d.configured && !d.failed && !newsUi.asked) newsBuild();
  } catch (e) { newsUi.err = e.message || 'אי אפשר לטעון את החדשות.'; }
  newsUi.loading = false;
  if (currentRoute() === 'daily') render();
}
async function newsBuild() {
  if (newsUi.building) return;
  newsUi.asked = true; newsUi.building = true;
  if (currentRoute() === 'daily') render();
  try {
    const r = await api('POST', '/api/daily-news/build');
    if (r.status === 'ok') newsUi.data = { ...(newsUi.data || {}), edition: r.edition, building: false };
    else if (r.status === 'building') setTimeout(() => { if (currentRoute() === 'daily') newsLoad(); }, 12000);
    else newsUi.err = r.error || 'לא הצלחנו להכין את החדשות.';
  } catch (e) { newsUi.err = e.message || 'לא הצלחנו להכין את החדשות.'; }
  newsUi.building = false;
  if (currentRoute() === 'daily') render();
}
function newsCard(s, lead) {
  const cat = NEWS_CATS.find(([k]) => k === s.category)?.[1] || '';
  const when = s.time ? rel(s.time) : '';
  return `<article class="dn${lead ? ' lead' : ''}" data-cat="${esc(s.category)}">
    ${s.image ? `<figure class="dn-fig"><img class="dn-img" src="${esc(s.image)}" alt="" loading="${lead ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer"></figure>` : ''}
    <div class="dn-b">
      <span class="dn-cat">${esc(cat)}</span>
      <h2 class="dn-t" dir="rtl">${esc(s.title)}</h2>
      <p class="dn-s" dir="rtl">${esc(s.summary)}</p>
      ${s.why ? `<div class="dn-why"><b>למה זה חשוב</b><p dir="rtl">${esc(s.why)}</p></div>` : ''}
      <div class="dn-f"><span><bdi dir="ltr">${esc(s.source)}</bdi>${when ? ` · ${esc(when)}` : ''}</span>
        <a class="dn-go" href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">לכתבה${IC2.ext}</a></div>
    </div></article>`;
}
function viewDaily() {
  if (!newsUi.data && !newsUi.loading && !newsUi.err) newsLoad();
  const d = newsUi.data;
  const ed = d?.edition;
  const fresh = ed && d && ed.date === d.date;
  const sub = ed ? `${fresh ? 'היום' : `מ־${esc(fmtLongDay(Date.parse(`${ed.date}T12:00:00`)))}`} · נכתב ${esc(fmtTime(ed.generatedAt))}` : '';
  const head = pageHead('חדשות', sub);
  if (!d && !newsUi.err) return `${head}<div class="dn-wait tile"><span class="spin" aria-hidden="true"></span><p>טוען…</p></div>`;
  const making = newsUi.building || d?.building;
  const status = making && !fresh ? `<div class="dn-wait tile"><span class="spin" aria-hidden="true"></span><p><b>מכין את החדשות של היום…</b><br>קורא את מקורות החדשות וכותב תקציר בעברית. זה לוקח כדקה או שתיים.</p></div>`
    : newsUi.err ? `<div class="banner" dir="auto">${esc(newsUi.err)}</div>`
    : d && !d.configured && !fresh ? '<div class="banner">החדשות עוד לא הוגדרו בשרת (חסר מפתח ה־API של Claude).</div>'
    : d?.failed && !fresh ? '<div class="banner">לא הצלחנו להכין את החדשות של היום. ננסה שוב מחר בבוקר.</div>' : '';
  if (!ed) return `${head}${status}`;
  if (fresh) newsMarkSeen(ed.date);
  const cat = newsUi.cat;
  // Newest on top (owner 2026-12-05): stories new in this edition before ones that already ran (ranOn), then by the time
  // the article came out, newest first.
  const newest = (a, b) => (!!a.ranOn - !!b.ranOn) || ((b.time || 0) - (a.time || 0));
  const list = ed.stories.filter((s) => cat === 'all' || s.category === cat).sort(newest);
  const counts = Object.fromEntries(NEWS_CATS.map(([k]) => [k, k === 'all' ? ed.stories.length : ed.stories.filter((s) => s.category === k).length]));
  return `
  ${head}
  ${status}
  <div class="pills dn-pills" role="group" aria-label="נושא" data-scroll-x>${NEWS_CATS.filter(([k]) => counts[k]).map(([k, l]) => `<button type="button" class="pill${cat === k ? ' on' : ''}" data-action="newsCat" data-k="${k}" aria-pressed="${cat === k}">${l} <span class="pill-n">${counts[k]}</span></button>`).join('')}</div>
  <div class="dn-list">${list.map((s, i) => newsCard(s, i === 0 && cat === 'all')).join('')}</div>
  <p class="dn-note muted">נבחר ונכתב בעזרת Claude מתוך כתבות של ${esc([...new Set(ed.stories.map((s) => s.source))].slice(0, 6).join(', '))}. כל פרט נמצא בכתבה המקורית.</p>`;
}
Object.assign(VIEWS, { drive: viewDrive, progress: viewProgress });
Object.assign(TITLES, { progress: 'התקדמות' });
Object.assign(ROUTE_SKIN, { progress: 'lagoon' });
// =====================================================================================================================
// ללמוד: study the topics of a course (owner's request 2026-12-01; docs/learn.md). The content is a friend's study sites
// ("סוגרים מעגל"), merged with her approval: per course, weeks → lesson blocks → stages (explanation, worked examples,
// traps, a deeper "why", how it shows up in the exam), questions (multiple choice / numbers / complex / polar) with
// hints and a solution, a checklist and a summary. Imported and cleaned once (scripts/learn-import.mjs) into
// public/learn/*.json; math is LaTeX, drawn by KaTeX (self-hosted, loaded on the first study screen).
// What the person solved or marked as understood is theirs: user.learn["<course>:<key>"] (PUT /api/learn).
// =====================================================================================================================
const learn = { idx: null, idxP: null, courses: new Map(), q: new Map() }; // q: per question, what is on screen (picks, hints, answer typed)
function learnIndex() {
  learn.idxP ||= fetch('/learn/index.json').then((r) => (r.ok ? r.json() : null)).then((d) => { learn.idx = d; return d; }).catch(() => { learn.idxP = null; return null; });
  return learn.idxP;
}
async function learnCourse(id) {
  if (!learn.courses.has(id)) learn.courses.set(id, fetch(`/learn/${id}.json`).then((r) => { if (!r.ok) throw new Error(`שגיאה ${r.status}`); return r.json(); }).catch((e) => { learn.courses.delete(id); throw e; }));
  return learn.courses.get(id);
}
/** Which study course a Moodle course is, or null: linked by hand (settings.learnMap), else its TAU course number
 *  (the start of Moodle's short name), else a word in its name. (2026-12-01: a quantum course was missed by name.) */
function learnOf(c) {
  if (!c || !learn.idx) return null;
  const all = learn.idx.courses;
  const byHand = S.user.settings.learnMap?.[c.id];
  if (byHand) return byHand === 'none' ? null : all.find((x) => x.id === byHand) || null;
  const num = String(c.shortname || '').replace(/\D/g, '');
  const name = `${c.fullname} ${c.shortname}`;
  return all.find((x) => (x.codes || []).some((code) => num.startsWith(code)))
    || all.find((x) => { try { return new RegExp(x.match, 'i').test(name); } catch { return name.includes(x.match); } }) || null;
}
const learnHas = (k) => !!S.user.learn?.[k];
function learnMark(keys, on = true) {
  S.user.learn ||= {};
  for (const k of keys) if (on) S.user.learn[k] = 1; else delete S.user.learn[k];
  api('PUT', '/api/learn', { keys, on }).catch((e) => toast(e.message, true));
}
// KaTeX, self-hosted (public/vendor/katex), loaded once when a study screen first shows math.
let katexP = null;
function katexLoad() {
  if (katexP) return katexP;
  const add = (tag, attrs) => new Promise((res, rej) => { const el = Object.assign(document.createElement(tag), attrs); el.onload = res; el.onerror = rej; document.head.appendChild(el); });
  katexP = Promise.all([add('link', { rel: 'stylesheet', href: '/vendor/katex/katex.min.css' }), add('script', { src: '/vendor/katex/katex.min.js' })])
    .then(() => add('script', { src: '/vendor/katex/auto-render.min.js' })).catch((e) => { katexP = null; throw e; });
  return katexP;
}
function typeset(el) {
  if (!el) return;
  katexLoad().then(() => window.renderMathInElement?.(el, { delimiters: [{ left: '\\[', right: '\\]', display: true }, { left: '\\(', right: '\\)', display: false }], throwOnError: false, strict: false, trust: false }))
    .catch(() => {});
}
const learnParams = () => ({ cid: /[?&]c=(\d+)/.exec(location.hash)?.[1] || '', w: Number(/[?&]w=(\d+)/.exec(location.hash)?.[1]) || 1 });
const LRN_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4.75 6.25c2.6-1.1 5-1 7.25.5 2.25-1.5 4.65-1.6 7.25-.5v11.5c-2.6-1.1-5-1-7.25.5-2.25-1.5-4.65-1.6-7.25-.5z"/><path d="M12 6.75v11.5"/></svg>';

// ---- a question ----
const LQ_WHY = { unread: 'לא הצלחתי לקרוא את התשובה. אפשר לכתוב מספר, שבר, sqrt(2), pi, e^(i·pi/4) או 3+4j.', unreadAngle: 'לא הצלחתי לקרוא את הזווית.', complex: 'יצא מספר מרוכב, אבל כאן התשובה ממשית.' };
function lqState(k) { if (!learn.q.has(k)) learn.q.set(k, { picks: [], hints: 0, sol: false, last: '', lastA: '', msg: '' }); return learn.q.get(k); }
function lqHTML(course, q, label = '') {
  const k = `${course}:${q.id}`;
  const s = lqState(k);
  const solved = learnHas(k);
  const tag = q.exam || q.label || q.h || '';
  let body = '';
  if (q.type === 'mc') {
    body = `<div class="lq-opts">${(q.opts || []).map((o, i) => { const picked = s.picks.includes(i); const cls = (solved || picked) && o.ok ? 'right' : picked ? 'wrong' : ''; return `<button type="button" class="lq-opt ${cls}" data-action="lqPick" data-k="${esc(k)}" data-i="${i}"><span class="lq-l" aria-hidden="true">${'אבגדהוזחטי'[i] || i + 1}</span><span class="lq-ot">${o.t}</span></button>`; }).join('')}</div>`;
    const last = s.picks.at(-1);
    if (last != null && q.opts[last]?.why) body += `<div class="lq-fb ${q.opts[last].ok ? 'ok' : 'no'}">${q.opts[last].why}</div>`;
  } else if (q.type === 'self') {
    body = `<button type="button" class="btn sm${solved ? '' : ' primary'}" data-action="lqSelf" data-k="${esc(k)}">${solved ? 'סומן כפתור ✓' : 'סיימתי, להשוות לפתרון'}</button>`;
  } else {
    body = `<div class="lq-ans"><input type="text" inputmode="text" dir="ltr" autocomplete="off" autocapitalize="off" spellcheck="false" class="lq-in" data-lq="${esc(k)}" value="${esc(s.last)}" placeholder="${q.polar ? 'גודל' : 'תשובה'}" aria-label="תשובה">${q.polar ? `<span class="lq-ang">∠</span><input type="text" inputmode="text" dir="ltr" autocomplete="off" class="lq-in lq-in-a" data-lqa="${esc(k)}" value="${esc(s.lastA)}" placeholder="זווית°" aria-label="זווית במעלות">` : ''}${q.unit ? `<span class="lq-unit">${q.unit}</span>` : ''}
      <button type="button" class="btn sm primary" data-action="lqCheck" data-k="${esc(k)}">בדיקה</button></div>`;
    if (s.msg) body += `<div class="lq-fb ${s.msg === 'ok' ? 'ok' : 'no'}">${s.msg === 'ok' ? 'נכון ✓' : esc(s.msg)}</div>`;
  }
  const hints = q.hints || [];
  return `<article class="lq${solved ? ' solved' : ''}" id="lq-${esc(k.replace(/[^\w-]/g, '_'))}" data-k="${esc(k)}">
    <header class="lq-h"><b>${label || 'שאלה'}</b>${tag && tag !== label ? `<span class="lq-tag">${tag}</span>` : ''}${solved ? '<span class="lq-ok">נפתר ✓</span>' : ''}</header>
    <div class="lq-p">${q.prompt}</div>${body}
    ${hints.slice(0, s.hints).map((h, i) => `<div class="lq-hint"><b>רמז ${i + 1}:</b> ${h}</div>`).join('')}
    ${s.sol && q.sol ? `<div class="lq-sol"><b>פתרון:</b> ${q.sol}</div>` : ''}${solved && q.insight ? `<div class="lq-ins">${q.insight}</div>` : ''}
    <div class="lq-tools">${s.hints < hints.length ? `<button type="button" class="res-link" data-action="lqHint" data-k="${esc(k)}">רמז${hints.length > 1 ? ` ${s.hints + 1} מתוך ${hints.length}` : ''}</button>` : ''}${q.sol && !s.sol ? `<button type="button" class="res-link" data-action="lqSol" data-k="${esc(k)}">${solved ? 'הפתרון המלא' : 'הצגת הפתרון'}</button>` : ''}</div>
  </article>`;
}
function lqRepaint(k) {
  const el = document.querySelector(`.lq[data-k="${CSS.escape(k)}"]`);
  const found = lqFind(k);
  if (!el || !found) return;
  const label = el.querySelector('.lq-h b')?.textContent || '';
  el.outerHTML = lqHTML(found.course, found.q, label);
  const nu = document.querySelector(`.lq[data-k="${CSS.escape(k)}"]`);
  typeset(nu);
  lrnBar();
  lrnNextBtn();
}
function lqFind(k) {
  const [course, id] = k.split(':');
  const data = learn.loaded?.id === course ? learn.loaded : null;
  if (!data) return null;
  for (const s of data.sets) for (const q of [...s.examQs, ...s.hwQs, ...s.blocks.flatMap((b) => b.qs)]) if (q.id === id) return { course, q };
  return null;
}
const lqLabel = (q, n) => (/^s\d+c/.test(q.id) ? 'בדיקת הבנה' : /^s\d+e/.test(q.id) ? 'שאלת מבחן' : q.h ? '' : `שאלה ${n}`);

// ---- the screen ----
function lrnStage(course, g, qsById, used, n) {
  const k = `${course}:L${g.id}`;
  n.st = (n.st || 0) + 1;
  const done = learnHas(k);
  const parts = [];
  if (g.intro) parts.push(`<div class="lrn-intro">${g.intro}</div>`);
  if (g.html) parts.push(`<div class="lrn-html">${g.html}</div>`);
  for (const x of g.ex) parts.push(`<details class="lrn-ex" open><summary><span class="lrn-tag ex">דוגמה פתורה</span><span>${x.title.replace(/^דוגמה פתורה(?: מהתרגול)?:\s*/, '')}</span></summary><div class="lrn-x"><div class="lrn-html">${x.prompt}</div><ol class="lrn-steps">${x.steps.map((st) => `<li>${st}</li>`).join('')}</ol></div></details>`);
  if (g.traps.length) parts.push(`<div class="lrn-traps"><b>מלכודות</b><ul>${g.traps.map((t) => `<li>${t}</li>`).join('')}</ul></div>`);
  if (g.deep) parts.push(`<details class="lrn-deep"><summary>למה זה עובד (העמקה)</summary><div class="lrn-html">${g.deep}</div></details>`);
  if (g.exam) parts.push(`<div class="lrn-examnote"><b>איך זה במבחן:</b> ${g.exam}</div>`);
  if (g.tut) parts.push(`<div class="lrn-examnote tut"><b>מהתרגול:</b> ${g.tut}</div>`);
  const qs = (ids) => ids.map((id) => qsById.get(id)).filter(Boolean).map((q) => { used.add(q.id); n.v++; return lqHTML(course, q, lqLabel(q, n.v)); }).join('');
  let qhtml = qs(g.qs);
  for (const gr of g.groups) qhtml += `<div class="lrn-grp"><h4>${gr.title}${gr.sub ? ` <span>· ${gr.sub}</span>` : ''}</h4>${qs(gr.qs)}</div>`;
  const hasLesson = g.html || g.ex.length || g.deep;
  return `<details class="lrn-stage${done ? ' done' : ''}" data-lk="${esc(k)}" ${done ? '' : 'open'}>
    <summary><span class="lrn-sn" aria-hidden="true">${done ? '✓' : n.st}</span><span class="lrn-st">${g.title}</span><span class="lrn-tag">${hasLesson ? 'למידה' : 'שאלות'}</span>${g.mins ? `<span class="lrn-min">${g.mins} דק׳</span>` : ''}</summary>
    <div class="lrn-body">${parts.join('')}${qhtml ? `<div class="lrn-qs">${qhtml}</div>` : ''}
      ${hasLesson ? `<div class="lrn-foot"><button type="button" class="btn sm${done ? '' : ' primary'}" data-action="lrnDone" data-k="${esc(k)}">${done ? 'סומן שהבנתי ✓' : 'הבנתי ✓'}</button></div>` : ''}</div></details>`;
}
function lrnBlock(course, b, n, bi = 0) {
  const qsById = new Map(b.qs.map((q) => [q.id, q]));
  const used = new Set();
  const stages = b.stages.map((g) => lrnStage(course, g, qsById, used, n)).join('');
  const rest = b.qs.filter((q) => !used.has(q.id));
  return `<section class="tile lrn-block${b.kind !== 'learn' ? ` k-${b.kind}` : ''}" id="lrnb-${bi}">
    <header class="lrn-bh"><span class="lrn-bn" aria-hidden="true">${b.kind === 'exam' ? '★' : bi + 1}</span><span class="lrn-bt">${b.eyebrow ? `<span class="lrn-eye">${b.eyebrow}</span>` : ''}<h2>${b.title}</h2></span>${b.intro ? `<div class="lrn-intro">${b.intro}</div>` : ''}</header>
    ${b.idea && !b.stages.some((g) => g.html) ? `<div class="lrn-html">${b.idea}</div>` : ''}
    ${stages}${rest.length ? `<div class="lrn-qs">${rest.map((q) => { n.v++; return lqHTML(course, q, lqLabel(q, n.v)); }).join('')}</div>` : ''}
    ${b.check ? `<div class="lrn-check"><b>${b.check.title}</b><ol>${b.check.items.map((x) => `<li>${x}</li>`).join('')}</ol></div>` : ''}
  </section>`;
}
const lrnAllQs = (set) => [...set.blocks.flatMap((b) => b.qs), ...set.examQs, ...set.hwQs];
function lrnBar() {
  const el = $('#lrnBar');
  const set = learn.loaded?.sets.find((s) => s.id === learn.week);
  if (!el || !set) return;
  const all = lrnAllQs(set);
  const done = all.filter((q) => learnHas(`${learn.loaded.id}:${q.id}`)).length;
  el.innerHTML = `<span class="k-bar" aria-hidden="true"><i style="--p:${all.length ? (done / all.length).toFixed(3) : 0}"></i></span><span>${done} מתוך ${all.length} שאלות נפתרו</span>`;
}
async function viewLearn() {
  const { cid, w } = learnParams();
  const c = course(cid);
  await learnIndex();
  const lc = learnOf(c);
  if (!c || !lc) return `${pageHead('ללמוד')}<div class="tile">${emptyState('לקורס הזה עוד אין חומר ללמידה.', '<a class="btn sm" href="#/progress">להתקדמות</a>')}</div>`;
  let data;
  try { data = await learnCourse(lc.id); } catch (e) { return errorState(`אי אפשר לטעון את החומר. ${e.message}`); }
  learn.loaded = data;
  const set = data.sets.find((s) => s.id === w) || data.sets[0];
  learn.week = set.id;
  const n = { v: 0 };
  const topics = pgList(c.id).filter((t) => t.w === set.id);
  const at = data.sets.indexOf(set);
  const prev = data.sets[at - 1];
  const next = data.sets[at + 1];
  const extraQs = (title, qs, id) => (qs.length ? `<section class="tile lrn-block k-exam" id="${id}"><header class="lrn-bh"><span class="lrn-bn" aria-hidden="true">★</span><span class="lrn-bt"><h2>${title}</h2></span></header><div class="lrn-qs">${qs.map((q) => { n.v++; return lqHTML(data.id, q, lqLabel(q, n.v)); }).join('')}</div></section>` : '');
  // The contents: each block with how many of its lessons are understood and its questions solved.
  const toc = set.blocks.map((b, i) => {
    const lessons = b.stages.filter((g) => g.html || g.ex.length);
    const ld = lessons.filter((g) => learnHas(`${data.id}:L${g.id}`)).length;
    const qd = b.qs.filter((q) => learnHas(`${data.id}:${q.id}`)).length;
    const full = (lessons.length ? ld === lessons.length : true) && qd === b.qs.length;
    return `<li><button type="button" class="lrn-toc-row${full ? ' full' : ''}" data-action="lrnJump" data-to="lrnb-${i}"><span class="lrn-bn sm" aria-hidden="true">${full ? '✓' : b.kind === 'exam' ? '★' : i + 1}</span>
      <span class="lrn-toc-t">${b.title.replace(/<[^>]*>/g, '')}</span><span class="lrn-toc-n">${b.qs.length ? `${qd}/${b.qs.length}` : ''}</span></button></li>`;
  }).join('') + [[set.examQs, 'שאלות ממבחנים', 'lrnb-exam'], [set.hwQs, 'תרגילי בית', 'lrnb-hw']].filter(([qs]) => qs.length).map(([qs, t, id]) => {
    const qd = qs.filter((q) => learnHas(`${data.id}:${q.id}`)).length;
    return `<li><button type="button" class="lrn-toc-row${qd === qs.length ? ' full' : ''}" data-action="lrnJump" data-to="${id}"><span class="lrn-bn sm" aria-hidden="true">${qd === qs.length ? '✓' : '★'}</span><span class="lrn-toc-t">${t}</span><span class="lrn-toc-n">${qd}/${qs.length}</span></button></li>`;
  }).join('');
  const stepper = data.sets.map((s) => {
    const wk = lc.weeks.find((y) => y.n === s.id);
    const p = wk?.nq ? pgSolved(lc, s.id) / wk.nq : 0;
    return `<a class="lrn-wk${s.id === set.id ? ' on' : ''}${p >= 1 ? ' full' : ''}" href="#/learn?c=${c.id}&w=${s.id}" ${s.id === set.id ? 'aria-current="page"' : ''} aria-label="שבוע ${s.id}, ${Math.round(p * 100)}% מהשאלות">${pgRing(p, 44, 4)}<b>${s.id}</b></a>`;
  }).join('');
  setTimeout(() => { typeset($('#app')); lrnBar(); lrnNextBtn(); $('.lrn-wk.on')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, 0); // after render() has put the page in
  return `
  <nav class="set-back"><a href="#/progress?c=${c.id}">${SIC.back}<span dir="auto">${esc(c.fullname)}</span></a></nav>
  <header class="lrn-cover pat-${crsPattern(c)}" style="${cstyle(c.id)}">
    <span class="crs-ban" aria-hidden="true"></span>
    <div class="lrn-cover-b">
      <span class="lrn-cover-k">${esc(lc.name)}</span>
      <span class="lrn-cover-w">שבוע <b>${set.id}</b><small> מתוך ${data.sets.length}</small></span>
      <h1 class="lrn-t">${set.title}</h1>
      ${set.tutorial ? `<span class="lrn-sub">${set.tutorial}</span>` : ''}
      <div class="lrn-bar" id="lrnBar"></div>
      <a class="lrn-by" href="${esc(learn.idx.source)}" target="_blank" rel="noopener"><span class="lrn-by-dot" aria-hidden="true"></span>נבנה על ידי חברה - סוגרים מעגל</a>
    </div>
  </header>
  <nav class="lrn-wks" aria-label="שבועות" data-scroll-x>${stepper}</nav>
  ${topics.length ? `<div class="lrn-chips" role="group" aria-label="הנושאים של השבוע">${topics.map((x) => `<button type="button" class="lrn-chip${x.done ? ' on' : ''}" data-action="pgToggle" data-cid="${c.id}" data-tid="${esc(x.id)}" role="checkbox" aria-checked="${x.done}"><span class="lrn-chip-c" aria-hidden="true">${x.done ? '✓' : ''}</span><span dir="${tdir(x.t)}">${esc(x.t)}</span></button>`).join('')}</div>` : ''}
  ${set.weight || set.lede ? `<div class="lrn-intro-card">${set.lede ? `<p>${set.lede}</p>` : ''}${set.weight ? `<p class="lrn-weight"><b>במבחן:</b> ${set.weight}</p>` : ''}</div>` : ''}
  ${toc ? `<section class="tile lrn-toc"><h2>מה יש בשבוע הזה</h2><ol class="plain">${toc}</ol></section>` : ''}
  ${set.big ? `<div class="lrn-html lrn-big tile">${set.big}</div>` : ''}
  <div class="lrn">${set.blocks.map((b, i) => lrnBlock(data.id, b, n, i)).join('')}
    ${extraQs('שאלות ממבחנים', set.examQs, 'lrnb-exam')}${extraQs('תרגילי בית', set.hwQs, 'lrnb-hw')}
    ${set.summary ? `<details class="tile lrn-sum"><summary><span class="lrn-bn" aria-hidden="true">Σ</span><h2>סיכום השבוע</h2></summary><div class="lrn-html">${set.summary}</div></details>` : ''}
    <nav class="lrn-pn">${prev ? `<a class="lrn-pn-a prev" href="#/learn?c=${c.id}&w=${prev.id}"><span>שבוע ${prev.id}</span><b>${prev.title}</b></a>` : '<span></span>'}${next ? `<a class="lrn-pn-a next" href="#/learn?c=${c.id}&w=${next.id}"><span>לשבוע הבא · ${next.id}</span><b>${next.title}</b></a>` : ''}</nav>
  </div>
  `;
}
// "לשאלה הבאה": the first unsolved question below what is on screen (else the first one), opened and in view.
// It lives on <body>, not in the page: the page's entrance animation moves it, and a fixed button inside it would move along.
function lrnNextBtn() {
  let b = $('#lrnNextQ');
  if (!b) { b = Object.assign(document.createElement('button'), { type: 'button', id: 'lrnNextQ', className: 'lrn-nextq', hidden: true }); b.dataset.action = 'lrnNextQ'; document.body.appendChild(b); }
  if (currentRoute() !== 'learn') { b.hidden = true; return; }
  const left = document.querySelectorAll('.lrn .lq:not(.solved)').length;
  b.hidden = !left;
  b.innerHTML = `<span>לשאלה הבאה</span><small>${left === 1 ? 'נשארה אחת' : `נשארו ${left}`}</small>`;
}
Object.assign(VIEWS, { learn: viewLearn });
window.addEventListener('hashchange', () => { if (currentRoute() !== 'learn') lrnNextBtn(); });
Object.assign(TITLES, { learn: 'ללמוד' });
Object.assign(ROUTE_SKIN, { learn: 'indigo' });
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' || e.isComposing) return;
  const k = e.target.closest?.('[data-lq], [data-lqa]')?.dataset;
  if (!k) return;
  e.preventDefault();
  actions.lqCheck({ dataset: { k: k.lq || k.lqa } });
});
document.addEventListener('input', (e) => {
  const d = e.target.dataset;
  if (d?.lq) lqState(d.lq).last = e.target.value;
  if (d?.lqa) lqState(d.lqa).lastA = e.target.value;
});

Object.assign(TITLES, { drive: 'הדרייב המלא' });
Object.assign(ROUTE_SKIN, { drive: 'indigo' });
Object.assign(VIEWS, { daily: viewDaily });
Object.assign(TITLES, { daily: 'חדשות' });
Object.assign(ROUTE_SKIN, { daily: 'indigo' });
Object.assign(actions, { newsCat: (el) => { newsUi.cat = el.dataset.k; render(); window.scrollTo({ top: 0, behavior: REDUCED() ? 'instant' : 'smooth' }); } });
document.addEventListener('error', (e) => { if (e.target instanceof HTMLImageElement && e.target.classList.contains('dn-img')) e.target.closest('.dn-fig')?.remove(); }, true);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') syncBadge(); });
Object.assign(TITLES, { career: 'קריירה' });

const NAV = [
  { r: 'today', l: 'היום', skin: 'indigo', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3.25v17.5"/><rect x="5.25" y="7" width="5.5" height="8.5" rx="2.75" class="ic-fill"/><path d="M14.25 9.25h5.5M14.25 13.25h3.5"/></svg>' },
  { r: 'week', l: 'שבוע', skin: 'indigo', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.75" y="5" width="16.5" height="15" rx="4"/><path d="M3.75 9.75h16.5M9.25 9.75V20M14.75 9.75V20"/><rect x="10.5" y="12" width="3" height="4.5" rx="1" class="ic-fill"/></svg>' },
  { r: 'timetable', l: 'מערכת שעות', skin: 'indigo', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.75" y="5" width="16.5" height="15" rx="4"/><path d="M3.75 10h16.5M8.25 3v4M15.75 3v4"/><rect x="7" y="13" width="3.5" height="3.5" rx="1" class="ic-fill"/></svg>' },
  { r: 'planner', l: 'שיעורי בית', skin: 'lagoon', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="5" class="ic-fill-soft"/><path d="M8.5 12.25l2.5 2.5 4.75-5.25"/></svg>' },
  { r: 'study', l: 'מבחנים', skin: 'ember', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.25 20.75V3.75"/><path d="M6.25 4.5h11l-2.25 4.25 2.25 4.25h-11" class="ic-fill-soft"/></svg>' },
  { r: 'materials', l: 'חומרי לימוד', skin: 'graphite', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.75h6.75l4.25 4.25v10a2.25 2.25 0 0 1-2.25 2.25H7A2.25 2.25 0 0 1 4.75 18V6A2.25 2.25 0 0 1 7 3.75z" class="ic-fill-soft"/><path d="M13.5 3.75v4.5H18M8.5 13h7M8.5 16.5h4.5"/></svg>' },
  { r: 'news', l: 'הודעות', skin: 'graphite', ic: '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M6.75 16.25V11a5.25 5.25 0 0 1 10.5 0v5.25l1.5 1.75H5.25z"/><path d="M10 20.25a2.2 2.2 0 0 0 4 0"/></svg>' },
  { r: 'social', l: 'חברתי', skin: 'indigo', ic: CHAT_IC.tab },
];
const MAC_SET_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20"/><circle cx="15" cy="7.5" r="2.5"/><circle cx="9" cy="16.5" r="2.5"/></svg>';
const THEME_IC = '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><g class="th-system"><circle cx="12" cy="12" r="7.75"/><path d="M12 4.25v15.5a7.75 7.75 0 0 0 0-15.5z" class="ic-fill"/></g><g class="th-light"><circle cx="12" cy="12" r="3.75"/><path d="M12 3v1.75M12 19.25V21M21 12h-1.75M4.75 12H3M18.36 5.64l-1.24 1.24M6.88 17.12l-1.24 1.24M18.36 18.36l-1.24-1.24M6.88 6.88L5.64 5.64"/></g><g class="th-dark"><path d="M19.25 14.5A7.5 7.5 0 0 1 9.5 4.75a7.5 7.5 0 1 0 9.75 9.75z"/></g></svg>';
const MAC_ROUTE_SKIN = { week: 'indigo' };
const hm = (min) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, '0')}`;
const hrsWord = (min) => (min % 60 ? hm(min) : String(Math.round(min / 60)));
const wkRange = (ws) => ltrRuns(esc((() => { try { return F_DM.formatRange(new Date(ws), new Date(addDays(ws, 6))); } catch { return `${F_DM.format(new Date(ws))} – ${F_DM.format(new Date(addDays(ws, 6)))}`; } })()));
// Hours as words-with-units, never a clock-like "16:40": 16 ש׳ 40 דק׳ (the minutes smaller).
const hmBig = (min, enter = false) => { const h = Math.floor(Math.round(min) / 60); const mm = Math.round(min) % 60; return `${roll(String(h), enter)}<small>ש׳</small>${mm ? `<span class="hm-m">${roll(String(mm), enter)}<small>דק׳</small></span>` : ''}`; };
const more = (href, label = 'הכול') => `<a class="pn-more" href="${href}">${label}<span aria-hidden="true"> ‹</span></a>`;

// ---------- sidebar ----------
// שרת הוידאו (TAU's Panopto, docs/recordings.md) sits in the main list between הודעות and חברתי (owner 2026-12-06) and
// opens Panopto in the browser straight away. It is a link out, not a screen: no ⌘ number, so ⌘8 stays חברתי.
const SB_VIDEO = () => `<a href="${esc(panoptoUrl())}" target="_blank" rel="noopener" class="sb-out" title="שרת הוידאו: הקלטות ההרצאות ב־Panopto (נפתח בדפדפן)"><span class="sb-ic skin-ember">${REC_IC}</span><span class="lbl">שרת הוידאו</span><span class="sb-tr" aria-hidden="true">${IC2.ext}</span></a>`;
let sbBuilt = false;
let sbRolled = false;
function buildSidebar() {
  const sb = $('#sb');
  if (!sb || sbBuilt) return;
  sbBuilt = true;
  // The logo goes home (היום), like a website's (owner 2026-12-03, web and Mac).
  sb.innerHTML = `<a class="sb-brand" href="#/today" title="מסך הבית" aria-label="${APP_NAME}: מסך הבית"><span class="sb-mark" aria-hidden="true"></span><b aria-hidden="true"><bdi>${APP_NAME}</bdi></b></a>
    <nav class="sb-nav" aria-label="ניווט ראשי"><span class="sb-ind" aria-hidden="true"></span>
      ${NAV.map((n, i) => `<a href="#/${n.r}" data-nav="${n.r}" title="${n.l} (⌘${i + 1})"><span class="sb-ic skin-${n.skin}">${n.ic}</span><span class="lbl">${n.l}</span><span class="sb-tr" id="sbTr-${n.r}"><kbd>⌘${i + 1}</kbd></span></a>${n.r === 'news' ? SB_VIDEO() : ''}`).join('')}
      ${S.lab ? `<a href="#/daily" data-nav="daily" id="sbDaily" title="חדשות (⌘9)"><span class="sb-ic skin-indigo">${NEWS_IC}</span><span class="lbl">חדשות</span><span class="sb-tr"><kbd>⌘9</kbd></span></a>` : ''}
    </nav>
    <div class="sb-next" id="sbNext"></div>
    <div class="sb-flex"></div>
    <div class="sb-foot${ui.sbOpen ? ' open' : ''}">
      <button type="button" class="sb-fold" data-action="sbFold" aria-controls="sbMore" aria-expanded="${!!ui.sbOpen}" aria-label="${SB_FOLD_L[!!ui.sbOpen]}" title="${SB_FOLD_L[!!ui.sbOpen]}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5"/></svg></button>
      <div class="sb-more" id="sbMore"${ui.sbOpen ? '' : ' inert'}><div class="sb-more-in">
      <div class="sb-sync" id="sbSync"></div>
      <a class="sb-row" href="#/library" data-nav="library" title="ספרייה: חדרי לימוד">${LIB_IC}<span class="lbl">ספרייה</span></a>
      <a class="sb-row" href="#/career" data-nav="career" title="קריירה: שכר ותפקידים בהנדסת חשמל">${CR_IC.qa}<span class="lbl">קריירה</span></a>
      <a class="sb-row" href="#/progress" data-nav="progress" title="תרשים התקדמות: הנושאים בכל קורס">${PG_IC}<span class="lbl">התקדמות</span></a>
      <button type="button" class="sb-row" data-action="theme" id="sbTheme">${THEME_IC}<span class="lbl" id="sbThemeL"></span></button>
      ${S.isOwner ? `<a class="sb-row" href="#/admin" data-nav="admin" title="אדמין: ניהול, אנליטיקה ויומן">${ADM_IC}<span class="lbl">אדמין</span></a>` : ''}
      </div></div>
      <div class="sb-keep">
      <button type="button" class="sb-row sb-me" data-action="profile" id="sbMe" aria-haspopup="dialog" hidden></button>
      <a class="sb-row" href="#/settings" data-nav="settings" title="הגדרות (⌘,)">${MAC_SET_IC}<span class="lbl">הגדרות</span><span class="sb-tr"><kbd>⌘,</kbd></span></a>
      </div>
    </div>`;
}
// The bottom section (sync, rooms, career, progress, theme, אדמין) folds behind a small chevron, like the circles' fold
// on the phone (owner 2026-12-02). Folded by default; ^ while folded (it opens upward), v while open. The profile and
// Settings stay below it, shown even when it is folded (owner 2026-12-03).
const SB_FOLD_L = { false: 'פתיחת החלק התחתון של התפריט', true: 'קיפול החלק התחתון של התפריט' };
function renderSidebar() {
  const sb = $('#sb');
  if (!sb) return;
  if (!isMac() || !S || document.body.classList.contains('locked')) { sb.hidden = true; return; }
  buildSidebar();
  sb.hidden = false;
  const route = currentRoute() === 'builder' ? 'timetable' : currentRoute();
  sb.querySelectorAll('[data-nav]').forEach((a) => {
    const on = a.dataset.nav === route;
    a.classList.toggle('active', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  // the morning news (the phone's חדשות circle; owner 2026-12-02): a dot until today's edition is opened
  const dl = $('#sbDaily');
  if (dl) { const n = newsUnread(); dl.classList.toggle('has-new', n); dl.title = n ? 'חדשות: יש חדשות של היום (⌘9)' : 'חדשות (⌘9)'; }
  const unread = allNews().filter(isUnread).length;
  const tr = $('#sbTr-news');
  if (tr) tr.innerHTML = unread ? `<span class="sb-count">${unread > 99 ? '99+' : unread}<span class="sr"> שלא נקראו</span></span>` : '<kbd>⌘7</kbd>';
  // the jewel: the next exam (or, without one, the next class), satin, with a digit roll
  const ex = nextExam();
  const nx = $('#sbNext');
  if (nx) {
    let html = '';
    if (ex) {
      const d = Math.max(0, Math.round((sod(ex.date) - sod(now())) / DAY));
      html = `<p class="sb-h" id="sbNextH">בקרוב</p><button type="button" class="sb-card gloss skin-ember" data-action="openExam" data-id="${esc(ex.id)}" aria-describedby="sbNextH">
        <span class="sbc-l">מבחן${cname(ex.courseId) ? ` · <span dir="auto">${esc(cname(ex.courseId))}</span>` : ''}</span>
        <span class="sbc-n"><span class="sr">בעוד ${d === 1 ? 'יום אחד' : `${d} ימים`}</span>${roll(String(d), !sbRolled && !REDUCED())}<small aria-hidden="true">${d === 1 ? 'יום' : 'ימים'}</small></span>
        <span class="sbc-t" dir="auto">${tx(ex.title || 'מבחן')}</span>
        <span class="sbc-m">${esc(fmtDay(ex.date))} · ${t1(fmtTime(ex.date))}</span>
        <span class="sbc-dot" aria-hidden="true"><span>${d}</span></span></button>`;
    }
    if (nx.dataset.v !== html) { nx.innerHTML = html; nx.dataset.v = html; if (!sbRolled) { rollIn(nx); sbRolled = true; } }
  }
  const sync = $('#sbSync');
  if (sync) {
    const stale = !S.moodle.syncedAt || now() - S.moodle.syncedAt > 6 * 3600_000;
    const st = S.connection?.error ? 'bad' : S.syncing ? 'busy' : stale ? 'warn' : 'ok';
    sync.innerHTML = S.connection ? `<span class="sb-dot ${st}" aria-hidden="true"></span><span class="sb-st">${S.syncing ? 'מסנכרנים…' : S.moodle.syncedAt ? `סונכרן ${rel(S.moodle.syncedAt)}` : 'עוד לא סונכרן'}${S.connection.demo ? ' · הדגמה' : ''}</span>
      <button type="button" class="sb-sbtn" data-action="sync" title="סנכרון עכשיו (⌥⌘R)" aria-label="סנכרון עכשיו">${IC.sync}</button>` : '';
  }
  const me = $('#sbMe');
  if (me) {
    const html = S.profile ? `${avatar()}<span class="lbl" dir="auto">${esc(S.profile.name || '')}</span>` : '';
    if (me.dataset.v !== html) { me.innerHTML = html; me.dataset.v = html; me.title = 'הפרופיל שלי'; }
    me.hidden = !S.profile;
  }
  const tl = $('#sbThemeL');
  if (tl) { tl.textContent = `ערכת צבעים: ${THEME_LABEL[themePref()]}`; $('#sbTheme').title = 'החלפת ערכת צבעים'; }
  placeSbInd();
}
function placeSbInd() {
  const ind = $('.sb-ind');
  const a = $('.sb-nav a.active');
  if (!ind) return;
  if (!a) { ind.classList.remove('on'); return; }
  ind.style.transform = `translateY(${a.offsetTop}px)`;
  ind.style.height = `${a.offsetHeight}px`;
  if (!ind.classList.contains('on')) { ind.classList.add('on'); requestAnimationFrame(() => requestAnimationFrame(() => ind.classList.add('ready'))); }
}

// ---------- shared pieces ----------
function macHead(title, sub, actions = '') {
  return `<header class="lt mtb"><div class="lt-text"><h1 class="lt-h">${title}</h1>${sub ? `<p class="lt-sub">${sub}</p>` : ''}</div>${actions ? `<div class="lt-actions">${actions}</div>` : ''}</header>`;
}
const tbBtn = (action, label, ic = IC3.plus, extra = '') => `<button type="button" class="tb-btn" data-action="${action}" ${extra}>${ic}<span>${label}</span></button>`;
// A number with the Revolut balance treatment: the leading part big, the tail (":20") smaller.
function bigNum(str, enter) {
  const [a, b] = String(str).split(':');
  return `${roll(a, enter)}${b != null ? `<span class="bn-tail">${roll(`:${b}`, enter)}</span>` : ''}`;
}
function ringSvg(p, r = 26) {
  const c = 2 * Math.PI * r;
  return `<svg class="ring" viewBox="0 0 ${2 * r + 8} ${2 * r + 8}" aria-hidden="true"><circle class="rg-t" cx="${r + 4}" cy="${r + 4}" r="${r}"/><circle class="rg-f" cx="${r + 4}" cy="${r + 4}" r="${r}" style="stroke-dasharray:${c.toFixed(2)};stroke-dashoffset:${(c * (1 - p)).toFixed(2)}"/></svg>`;
}
function heroSkin(x) {
  if (!x) return 'graphite';
  if (x._t === 'class') return 'indigo';
  if (x._t === 'mine') return 'indigo';
  if (x._t === 'focus' || x._t === 'study') return x.kind === 'exam' || x.kind === 'review' ? 'ember' : 'lagoon';
  return 'lagoon';
}

// The plan for one week: planned study per day, and what is already logged on the items it serves.
// The planner only keeps sessions from "now" on (past ones are not stored), so the past is shown as the logged level.
function weekPlan(ws) {
  const we = addDays(ws, 7);
  const ses = studyIn(ws, we);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const perDay = days.map((d) => ses.filter((s) => s.start >= d && s.start < addDays(d, 1)).reduce((a, s) => a + (s.end - s.start) / 60000, 0));
  const refs = new Map();
  for (const s of ses) if (s.kind !== 'review') refs.set(`${s.kind === 'exam' ? 'e' : 't'}:${s.refId}`, s);
  let logged = 0;
  for (const k of refs.keys()) {
    const [t, id] = [k[0], k.slice(2)];
    const o = t === 'e' ? S.user.exams.find((e) => e.id === id) : S.tasks.find((x) => String(x.id) === id);
    logged += o?.doneMin || 0;
  }
  const total = perDay.reduce((a, b) => a + b, 0);
  return { ws, we, ses, days, perDay, total, logged };
}
// The week curve (signature): x runs right → left (RTL, Sunday at the right), y = hours. Solid = logged until now,
// dashed = the plan from now to the end of the week. The dot sits on now. Hit zones per day drive the lift.
function weekCurve(wp, { h = 120, id = 'wc', label = true } = {}) {
  const W = 700;
  const span = 7 * DAY;
  const t = now();
  const X = (ms) => W * (1 - Math.max(0, Math.min(1, (ms - wp.ws) / span)));
  const max = Math.max(60, wp.logged + wp.total);
  const pad = 8;
  const Y = (min) => h - pad - (h - 2 * pad) * (min / max);
  const tNow = Math.max(wp.ws, Math.min(wp.we, t));
  const doneBy = (ms) => wp.ses.filter((s) => s.end <= ms).reduce((a, s) => a + (s.end - s.start) / 60000, 0);
  const base = wp.logged + doneBy(tNow);
  const pts = [[tNow, base]];
  wp.days.forEach((d) => { const de = addDays(d, 1); if (de > tNow) pts.push([de, wp.logged + doneBy(de)]); });
  let dPlan = `M${X(pts[0][0]).toFixed(1)} ${Y(pts[0][1]).toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = [X(pts[i - 1][0]), Y(pts[i - 1][1])];
    const [x1, y1] = [X(pts[i][0]), Y(pts[i][1])];
    const xm = (x0 + x1) / 2;
    dPlan += ` C${xm.toFixed(1)} ${y0.toFixed(1)} ${xm.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  const xs = X(wp.ws).toFixed(1);
  const xn = X(tNow).toFixed(1);
  const yb = Y(base).toFixed(1);
  const end = pts[pts.length - 1];
  const area = `M${xs} ${h} L${xs} ${yb} L${xn} ${yb} ${dPlan.replace(/^M[^C]*/, '')} L${X(end[0]).toFixed(1)} ${h} Z`;
  const today = sod(t);
  const cols = wp.days.map((d, i) => `<span class="wc-col${d === today ? ' today' : ''}${addDays(d, 1) <= t ? ' before' : ''}" data-i="${i}" style="--x:${(X(addDays(d, 1)) / W * 100).toFixed(3)}%;--w:${(100 / 7).toFixed(3)}%"></span>`).join('');
  const inWeek = t >= wp.ws && t < wp.we;
  return `<div class="wc" id="${id}" style="--h:${h}px">
    <div class="wc-cols" aria-hidden="true">${cols}</div>
    <svg class="wc-svg" viewBox="0 0 ${W} ${h}" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" class="wc-g0"/><stop offset="1" class="wc-g1"/></linearGradient></defs>
      ${wp.days.slice(1).map((d) => `<line class="wc-day" x1="${X(d).toFixed(1)}" x2="${X(d).toFixed(1)}" y1="0" y2="${h}"/>`).join('')}
      <path class="wc-area" d="${area}" fill="url(#${id}-g)"/>
      <path class="wc-done" d="M${xs} ${yb} L${xn} ${yb}"/>
      <path class="wc-plan" d="${dPlan}"/>
    </svg>
    ${inWeek ? `<span class="wc-dot" aria-hidden="true" style="left:${(X(tNow) / W * 100).toFixed(2)}%;top:${(Y(base) / h * 100).toFixed(2)}%"></span>` : ''}
    ${label ? `<span class="wc-end" aria-hidden="true" style="top:${(Y(end[1]) / h * 100).toFixed(2)}%">${dur(end[1])}<small> עד שבת</small></span>` : ''}
  </div>`;
}
function curveSummary(wp) {
  return `למידה מתוכננת ${wp.total ? dur(wp.total) : 'אין'} השבוע${wp.logged ? `, נרשמו עד עכשיו ${dur(wp.logged)}` : ''}`;
}

// ---------- היום (Today): the bento ----------
async function macToday() {
  if (!S.connection) return onboarding();
  const d0 = sod(now());
  const d1 = addDays(d0, 1);
  const ws = weekStartOf(now());
  const { classes } = await api('GET', `/api/schedule?from=${Math.min(ws, d0)}&to=${Math.max(addDays(ws, 7), addDays(d0, 8))}`);
  spineMap = new Map();
  offerGap = null;
  const items = dayItems(d0, classes);
  items.forEach((x) => spineMap.set(itemKey(x), x));
  const upcoming = classes.map((c) => ({ ...c, _t: 'class' })).sort((a, b) => a.start - b.start);
  const dueTonight = openTasks().filter((k) => k.due < d1).sort((a, b) => a.due - b.due);
  live = { d0, d1, items, upcoming, dueTonight, mac: true, classes };
  const st = nowState(live);
  live.key = st.key;
  if (st.item && st.item._t) spineMap.set(itemKey(st.item), st.item);
  const enter = lastRoute !== 'today' && !REDUCED();
  const hero = macHero(st, enter);
  live.skin = hero.skin;
  const wp = weekPlan(ws);
  const nCls = items.filter((x) => x._t === 'class').length;
  const studyMin = items.filter(isStudy).reduce((a, x) => a + (x.end - x.start) / 60000, 0);
  const daySum = [nCls ? (nCls === 1 ? 'שיעור אחד' : `${nCls} שיעורים`) : 'בלי שיעורים', studyMin ? `${dur(studyMin)} למידה` : ''].filter(Boolean).join(' · ');
  return `
  ${macHead('היום', esc(fmtLongDay(now())), `${tbBtn('goLibrary', 'חדר לימוד', LIB_IC)}${tbBtn('addTask', 'משימה')}${tbBtn('addExam', 'מבחן')}`)}
  <div class="bento today-bento">
    ${hero.html}
    ${dueBoard()}
    <section class="pn agenda-pn" aria-labelledby="agH" style="--i:2">
      <div class="pn-h"><h2 id="agH">הלו״ז של היום</h2><span class="pn-sub">${daySum}</span><button type="button" class="pn-add" data-action="addMine" title="הוספה ללו״ז של היום">${IC3.plus}<span>הוספה</span></button></div>
      ${agenda(items, d0)}
      ${tomorrow(classes, d1)}
    </section>
    <section class="pn week-pn" aria-labelledby="wkH" style="--i:3">
      <div class="pn-h"><h2 id="wkH">השבוע</h2><span class="pn-sub">${wkRange(ws)}</span>${more('#/week', 'לשבוע')}</div>
      ${miniWeek(wp, classes)}
    </section>
    <div class="bento-col">
      ${macPrio()}
      ${examPanel()}
      ${newsPanel()}
    </div>
  </div>`;
}
function macHero(st, enter) {
  const t = now();
  let x = st.item;
  let kind = st.kind;
  let d;
  if (kind === 'due') {
    const k = x;
    const n = dueParts(k.due);
    d = { skin: 'lagoon', action: `data-action="openTask" data-id="${esc(k.id)}"`, label: 'להגשה היום', title: tx(k.title), num: n.num, unit: n.unit, sr: `בעוד ${n.sr}`, cap: 'עד ההגשה',
      meta: [`<span dir="auto">${esc(cname(k.courseId) || 'ללא קורס')}</span>`, `${t1(fmtTime(k.due))}`, `נעשו ${k.doneMin ? dur(k.doneMin) : '0'} מתוך ${dur(k.estimateMin || 0)}`].join(' · '), p: pct(k.doneMin || 0, k.estimateMin || 0) };
  } else if (x && (kind === 'now' || kind === 'wait')) {
    const isNow = kind === 'now';
    const c = countParts(st.left);
    const where = x._t === 'class' && x.location ? `<span dir="auto">${esc(x.location)}</span>` : esc(cname(x.courseId) || '');
    d = { skin: heroSkin(x), action: `data-action="openItem" data-k="${esc(itemKey(x))}"`, label: `${isNow ? 'עכשיו' : 'הבא בתור'} · ${esc(typeWord(x))}`,
      title: tx(x._t === 'class' ? chgPre(x) + (course(x.courseId)?.fullname || itemTitle(x)) : itemTitle(x)), num: c.num, unit: c.unit, sr: `${isNow ? 'נשארו' : 'מתחיל בעוד'} ${c.sr}`, cap: isNow ? 'נשארו' : 'עד ההתחלה',
      meta: [where, trMs(x.start, x.end)].filter(Boolean).join(' · '), p: isNow ? st.p.toFixed(3) : null };
  } else if (x) {
    d = { skin: 'indigo', action: `data-action="openItem" data-k="${esc(itemKey(x))}"`, label: `${kind === 'off' ? 'יום פנוי' : 'אין עוד שיעורים היום'} · הבא`,
      title: tx(course(x.courseId)?.fullname || itemTitle(x)), num: fmtTime(x.start), unit: '', sr: `${dayWord(x.start)} ב־${fmtTime(x.start)}`, cap: dayWord(x.start),
      meta: [x.location ? `<span dir="auto">${esc(x.location)}</span>` : '', esc(typeWord(x))].filter(Boolean).join(' · ') };
    spineMap.set(itemKey(x), x);
  } else {
    d = { skin: 'graphite', action: 'data-action="go" data-href="#/planner"', label: 'יום פנוי', title: 'אין שיעורים היום', num: null, cap: 'זמן טוב להתקדם במשימות', meta: '' };
  }
  // "אחר כך": what follows the current/next item today
  const after = live.items.filter((y) => y.start > (x?._t ? x.start : t) && y !== x).find((y) => y.start >= (x?.end || t));
  const next = after ? `<span class="hc-next"><span class="hc-nl">אחר כך</span> <span dir="auto">${tx(itemTitle(after))}</span> · ${t1(fmtTime(after.start))}</span>` : '';
  const html = `<button type="button" class="hero-c gloss skin-${d.skin}${motionFlags.xfade ? ' xf' : ''}" ${d.action} style="--i:0">
    <span class="hc-top"><span class="hc-l">${d.label}</span><span class="k-ic" aria-hidden="true">${x ? glyphOf(x._t ? x : { _t: 'study', kind: 'assign' }) : GLYPH.lecture}</span></span>
    <span class="hc-t" dir="auto">${d.title}</span>
    <span class="hc-mid">${d.num != null ? `<span class="hc-num"><span class="sr">${d.sr}</span><span aria-hidden="true" class="hc-digits">${bigNum(d.num, enter)}</span>${d.unit ? `<span class="hc-u" aria-hidden="true">${d.unit}</span>` : ''}</span>` : ''}<span class="hc-cap">${d.cap}</span></span>
    <span class="hc-foot">${d.p != null ? `<span class="k-bar" aria-hidden="true"><i style="--p:${d.p}"></i></span>` : ''}<span class="hc-meta">${d.meta}</span>${next}</span>
  </button>`;
  return { html, skin: d.skin };
}
// Flighty departure board: countdown column, title, course · due, progress tail.
function dueBoard() {
  const t = now();
  const over = S.tasks.filter((k) => !k.done && k.due && k.due <= t && k.due > t - 3 * DAY && !course(k.courseId)?.hidden).sort((a, b) => a.due - b.due);
  const list = [...over, ...openTasks().sort((a, b) => a.due - b.due)];
  const week = openTasks().filter((k) => k.due < addDays(sod(t), 7)).length;
  const rows = list.slice(0, 4).map((k) => {
    const s = taskState(k);
    const tone = s.cls === 'bad' ? 'bad' : s.cls === 'warn' ? 'warn' : '';
    const l = leadParts(k);
    const p = pct(k.doneMin || 0, k.estimateMin || 0);
    return `<li><button type="button" class="db-row${tone ? ` ${tone}` : ''}" data-action="openTask" data-id="${esc(k.id)}" style="${cstyle(k.courseId)}">
      <span class="db-lead" aria-hidden="true"><b>${l.n}</b><span>${l.u}</span></span>
      <span class="db-main"><span class="db-t" dir="auto">${tx(k.title)}</span><span class="db-s"><span class="cdot" aria-hidden="true"></span><span dir="auto">${esc(cname(k.courseId) || 'ללא קורס')}</span> · ${esc(dayWord(k.due))} ${t1(fmtTime(k.due))}${s.label ? ` · <b class="db-flag">${s.label}</b>` : ''}</span></span>
      <span class="db-tail"><span class="db-bar" aria-hidden="true"><i style="--p:${p}"></i></span><span class="db-h">${hrsWord(k.doneMin || 0)}/${hrsWord(k.estimateMin || 0)} ש׳</span></span>
      <span class="sr">${k.due <= t ? 'עבר המועד' : `בעוד ${l.n} ${l.u}`}, נעשו ${k.doneMin ? dur(k.doneMin) : '0'} מתוך ${dur(k.estimateMin || 0)}</span></button></li>`;
  }).join('');
  return `<section class="pn due-pn" aria-labelledby="dbH" style="--i:1">
    <div class="pn-h"><h2 id="dbH">הגשות</h2><span class="pn-sub">${week ? `${week === 1 ? 'אחת' : week} השבוע` : 'אין השבוע'}</span>${more('#/planner')}</div>
    ${rows ? `<ul class="db">${rows}</ul>` : `<p class="pn-empty">אין הגשות פתוחות. אפשר לנשום.</p>`}
  </section>`;
}
// Today's agenda: dense rows (time · course bar · title · state), free gaps inside study hours, a now marker.
function agenda(items, d0) {
  const t = now();
  if (!items.length) return `<p class="pn-empty">${S.user.timetable.length ? 'אין שום דבר מתוכנן להיום.' : 'עוד אין שיעורים במערכת. <a href="#/timetable">להוספת שיעורים</a>'}</p>`;
  const av = availOf(d0);
  const out = [];
  let nowDone = false;
  const nowRow = () => `<li class="ag-now" aria-hidden="true"><bdi dir="ltr">${fmtTime(t)}</bdi></li>`;
  let lastEnd = av ? Math.max(av.start, d0) : null;
  items.forEach((x, i) => {
    if (!nowDone && x.start > t && (i === 0 || items[i - 1].end <= t)) { out.push(nowRow()); nowDone = true; }
    if (lastEnd != null) {
      const from = Math.max(lastEnd, t);
      const to = av ? Math.min(x.start, av.end) : x.start;
      if (to - from >= 30 * 60000 && i > 0) out.push(`<li class="ag-gap"><span>פנוי ${dur((to - from) / 60000)}</span></li>`);
    }
    lastEnd = Math.max(lastEnd || 0, x.end);
    const isNow = x.start <= t && x.end > t;
    if (isNow) nowDone = true;
    const past = x.end <= t;
    const p = isNow ? (t - x.start) / (x.end - x.start) : past ? 1 : 0;
    out.push(`<li><button type="button" class="ag ag-${x._t}${isNow ? ' now' : ''}${past ? ' past' : ''}${x._t === 'mine' && x.done ? ' done' : ''}" data-action="openItem" data-k="${esc(itemKey(x))}" style="${istyle(x)}" data-s="${x.start}" data-e="${x.end}">
      <span class="ag-time">${t1(fmtTime(x.start))}</span><span class="ag-bar" aria-hidden="true"><i style="--p:${p.toFixed(3)}"></i></span>
      <span class="ag-main"><span class="ag-t" dir="auto">${tx(itemTitle(x))}</span><span class="ag-s">${itemSub(x)}</span></span>
      <span class="ag-st">${isNow ? '<b class="live">עכשיו</b>' : past ? 'הסתיים' : esc(rel(x.start).replace(/^היום ב־/, ''))}</span></button></li>`);
  });
  if (!nowDone && items.every((x) => x.end <= t)) out.push(nowRow());
  return `<ol class="ag-list">${out.join('')}</ol>`;
}
// The rest of the agenda panel: tomorrow's first items, quieter.
function tomorrow(classes, d1) {
  const its = dayItems(d1, classes).slice(0, 4);
  if (!its.length) return '';
  its.forEach((x) => spineMap.set(itemKey(x), x));
  return `<div class="ag-tm"><p class="ag-day">מחר · ${esc(DAYS[new Date(d1).getDay()])}</p><ol class="ag-list">${its.map((x) => `<li><button type="button" class="ag ag-${x._t}" data-action="openItem" data-k="${esc(itemKey(x))}" style="${istyle(x)}">
    <span class="ag-time">${t1(fmtTime(x.start))}</span><span class="ag-bar" aria-hidden="true"><i></i></span><span class="ag-main"><span class="ag-t" dir="auto">${tx(itemTitle(x))}</span><span class="ag-s">${itemSub(x)}</span></span><span class="ag-st"></span></button></li>`).join('')}</ol></div>`;
}
// השבוע: the week curve + seven day columns (dot-stacks of classes, planned study, deadline flags).
function miniWeek(wp, classes) {
  const today = sod(now());
  const cols = wp.days.map((d, i) => {
    const cls = classes.filter((c) => c.start >= d && c.start < addDays(d, 1));
    const due = openTasks().filter((k) => k.due >= d && k.due < addDays(d, 1));
    const ex = S.user.exams.filter((e) => e.date >= d && e.date < addDays(d, 1));
    const lbl = `יום ${DAYS[new Date(d).getDay()]}, ${F_DM.format(new Date(d))}${d === today ? ', היום' : ''}: ${cls.length ? (cls.length === 1 ? 'שיעור אחד' : `${cls.length} שיעורים`) : 'בלי שיעורים'}${wp.perDay[i] ? `, ${dur(wp.perDay[i])} למידה` : ''}${due.length ? `, ${due.length === 1 ? 'הגשה אחת' : `${due.length} הגשות`}` : ''}${ex.length ? ', מבחן' : ''}`;
    return `<a class="mw-d${d === today ? ' today' : ''}${d < today ? ' before' : ''}" href="#/week" data-action="goWeekDay" data-d="${d}" data-i="${i}" aria-label="${esc(lbl)}">
      <span class="mw-n" aria-hidden="true">${DAYS_SHORT[new Date(d).getDay()]}</span><span class="mw-date" aria-hidden="true">${new Date(d).getDate()}</span>
      <span class="mw-dots" aria-hidden="true">${cls.slice(0, 4).map((c) => `<i style="${cstyle(c.courseId)}"></i>`).join('')}</span>
      <span class="mw-h" aria-hidden="true"><i style="--p:${(wp.perDay[i] / Math.max(60, ...wp.perDay)).toFixed(3)}"></i></span>
      <span class="mw-f" aria-hidden="true">${ex.length ? '<i class="mw-ex"></i>' : ''}${due.length ? `<span class="mw-due">${IC3.flag}${due.length}</span>` : ''}</span></a>`;
  }).join('');
  return `<div class="mw" data-ws="${wp.ws}">
    <div class="mw-top"><span class="mw-k"><b>${hmBig(wp.total, lastRoute !== 'today' && !REDUCED())}</b><small> למידה בתכנית</small></span>${wp.logged ? `<span class="mw-k done"><i aria-hidden="true"></i>נרשמו ${dur(wp.logged)}</span>` : ''}</div>
    <p class="sr">${curveSummary(wp)}</p>
    ${weekCurve(wp, { h: 118, id: 'wcT' })}
    <div class="mw-cols">${cols}</div>
  </div>`;
}
// עדיפות on the Mac: a panel above the next exam (the phone's list and its rows; reordering rows by drag works here too).
function macPrio() {
  const list = prioTasks();
  if (!list.length) return ''; // as on the phone: no empty panel
  return `<section class="pn prio-pn" aria-labelledby="prH" style="--i:4">
    <div class="pn-h"><h2 id="prH">עדיפות</h2><span class="pn-sub">${list.length || ''}</span><button type="button" class="pn-add" data-action="addPrio" title="משימה חדשה בעדיפות">${IC3.plus}<span>הוספה</span></button></div>
    ${list.length ? `<ol class="prio-list" data-sort="prio">${list.map(prioRow).join('')}</ol>` : '<p class="pn-empty">מה שהכי חשוב לך עכשיו, עם מועד או בלי. אפשר להוסיף משימה חדשה, או לבחור ״נעיצה בעדיפות״ בכל משימה קיימת.</p>'}
  </section>`;
}
function examPanel() {
  const e = nextExam();
  if (!e) return `<section class="pn exam-pn" aria-labelledby="exH" style="--i:4"><div class="pn-h"><h2 id="exH">מבחן הבא</h2></div><p class="pn-empty">עוד לא נוספו מבחנים.</p><button type="button" class="tb-btn" data-action="addExam">${IC3.plus}<span>הוספת מבחן</span></button></section>`;
  const prep = (e.prepHours ?? 10) * 60;
  const p = Number(pct(e.doneMin || 0, prep));
  const d = Math.max(0, Math.round((sod(e.date) - sod(now())) / DAY));
  const next = S.plan.sessions.filter((x) => x.kind === 'exam' && x.refId === e.id && x.start > now()).sort((a, b) => a.start - b.start)[0];
  const st = S.plan.status[e.id];
  const lbl = st ? ({ 'on-track': '', tight: 'צפוף' }[st.state] ?? 'אין מספיק זמן') : '';
  return `<section class="pn exam-pn" aria-labelledby="exH" style="--i:4">
    <div class="pn-h"><h2 id="exH">מבחן הבא</h2>${lbl ? `<span class="pn-flag">${lbl}</span>` : ''}${more('#/study')}</div>
    <button type="button" class="ex-body" data-action="openExam" data-id="${esc(e.id)}">
      <span class="ex-ring skin-ember">${ringSvg(p)}<span class="ex-pct"><b>${Math.round(p * 100)}</b><small>%</small></span></span>
      <span class="ex-main"><span class="ex-t" dir="auto">${tx(e.title || 'מבחן')}</span>
        <span class="ex-s">${esc(fmtDay(e.date))} · ${t1(fmtTime(e.date))}${e.location ? ` · <span dir="auto">${esc(e.location)}</span>` : ''}</span>
        <span class="ex-s">הכנה ${e.doneMin ? dur(e.doneMin) : '0'} מתוך ${dur(prep)}</span></span>
      <span class="ex-cd"><b>${roll(String(d), lastRoute !== 'today' && !REDUCED())}</b><span>${d === 1 ? 'יום' : 'ימים'}</span></span>
      <span class="sr">בעוד ${d === 1 ? 'יום אחד' : `${d} ימים`}, הכנה ${Math.round(p * 100)} אחוז</span>
    </button>
    ${next ? `<button type="button" class="ex-next" data-action="openItem" data-k="${esc(itemKey({ ...next, _t: 'study' }))}">${IC3.clock}<span>המפגש הבא: ${esc(fmtDay(next.start))}, ${trMs(next.start, next.end)}</span></button>` : ''}
  </section>`;
}
function newsPanel() {
  const all = allNews().filter((n) => !n.courseId || !course(n.courseId)?.hidden);
  const unread = all.filter(isUnread).length;
  const list = [...all].sort((a, b) => (isUnread(b) - isUnread(a)) || (b.time - a.time)).slice(0, 5);
  return `<section class="pn news-pn" aria-labelledby="nwH" style="--i:5">
    <div class="pn-h"><h2 id="nwH">הודעות</h2><span class="pn-sub">${unread ? `${unread} חדשות` : 'הכול נקרא'}</span>${more('#/news')}</div>
    ${list.length ? `<ul class="nw">${list.map((n) => `<li><button type="button" class="nw-row${isUnread(n) ? ' unread' : ''}" data-action="openNewsSheet" data-id="${esc(n.id)}" style="${n.courseId ? cstyle(n.courseId) : ''}">
      <span class="nw-dot" aria-hidden="true"></span><span class="nw-main"><span class="nw-t" dir="auto">${tx(n.subject)}</span><span class="nw-s">${srcMark(n)}<span dir="auto">${esc(srcLabel(n))}</span> · ${rel(n.time)}</span></span>${isUnread(n) ? '<span class="sr">לא נקראה</span>' : ''}</button></li>`).join('')}</ul>` : '<p class="pn-empty">אין כאן הודעות.</p>'}
  </section>`;
}

// ---------- שבוע (Week): KPI strip + seven day cards ----------
const WK_F = [['cls', 'שיעורים'], ['study', 'למידה'], ['due', 'הגשות'], ['exam', 'מבחנים']];
function wkFilters() { ui.wkF = { cls: true, study: true, due: true, exam: true, ...(ui.wkF || {}) }; return ui.wkF; }
let wkFocusDay = null; // a day to lift once after arriving from Today's mini week
async function viewWeek() {
  if (!S.connection && !S.user.timetable.length) return onboarding();
  const f = wkFilters();
  const off = ui.wkOff || 0;
  const ws = addDays(weekStartOf(now()), off * 7);
  const we = addDays(ws, 7);
  const { classes } = await api('GET', `/api/schedule?from=${ws}&to=${we}`);
  spineMap = new Map();
  offerGap = null;
  const t = now();
  const today = sod(t);
  const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const wp = weekPlan(ws);
  const tasks = S.tasks.filter((k) => k.due && !course(k.courseId)?.hidden && k.due >= ws && k.due < we);
  const exams = S.user.exams.filter((e) => e.date >= ws && e.date < we && !course(e.courseId)?.hidden);
  const allCls = classes.map((c) => ({ ...c, _t: 'class' }));
  // hour range: settings, stretched to fit what is shown
  let h0 = Number(S.user.settings.dayStartHour) || 8;
  let h1 = Number(S.user.settings.dayEndHour) || 21;
  const timed = [...allCls, ...wp.ses];
  for (const e of timed) { h0 = Math.min(h0, new Date(e.start).getHours()); h1 = Math.max(h1, Math.ceil((new Date(e.end) - sod(e.end)) / 3600_000)); }
  for (const e of exams) { const hh = new Date(e.date).getHours(); if (hh >= h0 - 2) { h0 = Math.min(h0, hh); h1 = Math.max(h1, hh + 1); } }
  h1 = Math.min(24, Math.max(h1, h0 + 6));
  const nh = h1 - h0;
  const m = (ms, d) => Math.round((ms - d) / 60000 - h0 * 60);
  const dayData = days.map((d) => {
    const items = dayItems(d, classes, { study: f.study }).filter((x) => f.cls || x._t !== 'class');
    items.forEach((x) => spineMap.set(itemKey(x), x));
    const due = f.due ? tasks.filter((k) => k.due >= d && k.due < addDays(d, 1)).sort((a, b) => a.due - b.due) : [];
    const ex = f.exam ? exams.filter((e) => e.date >= d && e.date < addDays(d, 1)) : [];
    return { d, items, due, ex };
  });
  const any = dayData.some((x) => x.items.length || x.due.length || x.ex.length);
  const chipRows = Math.min(3, Math.max(1, ...dayData.map((x) => x.due.length + x.ex.length)));
  const isSat = (d) => new Date(d).getDay() === 6;
  const slim = dayData.map((x) => isSat(x.d) && !x.items.length && !x.due.length && !x.ex.length);
  const cards = dayData.map((x, i) => {
    const { d, items, due, ex } = x;
    const cls = items.filter((y) => y._t === 'class');
    const sesMin = items.filter((y) => isStudy(y) || (y._t === 'mine' && y.kind)).reduce((a, y) => a + (y.end - y.start) / 60000, 0);
    const isToday = d === today;
    // free time (≥ 30 min): inside the study hours when the planner is on, else the day's shown hours. A click places
    // something there (owner, 2026-12-02), past days too ("so a weekly session won't wait for next week"); the part
    // already behind now is split off and drawn fainter.
    const auto = !!S.user.settings.autoPlan;
    const av = auto ? availOf(d) : { start: d + (Number(S.user.settings.dayStartHour) || 8) * 3600_000, end: d + (Number(S.user.settings.dayEndHour) || 21) * 3600_000 };
    const free = [];
    // classes count even when the class filter hides them; a booked library room does not (you study there)
    const busyItems = [...dayItems(d, classes).filter((y) => !y.lib && !y.cancelled), ...examBusy(d)];
    ttDayItems.set(d, busyItems);
    if (av && (f.study || !auto)) {
      const busy = busyItems.filter((y) => !(y._t === 'mine' && y.done)).map((y) => [y.start, y.end]).sort((a, b) => a[0] - b[0]);
      let cur = av.start;
      const win = [];
      for (const [s, e] of busy) { if (s - cur >= 30 * 60000 && s <= av.end) win.push([cur, Math.min(s, av.end)]); cur = Math.max(cur, e); }
      if (av.end - cur >= 30 * 60000) win.push([cur, av.end]);
      const cut = Math.ceil(t / (15 * 60000)) * 15 * 60000;
      for (const [s, e] of win) {
        if (e <= cut) free.push([s, e, true]);
        else if (s >= cut) free.push([s, e, false]);
        else { if (cut - s >= 15 * 60000) free.push([s, cut, true]); if (e - cut >= 15 * 60000) free.push([cut, e, false]); }
      }
    }
    const freeHtml = free.filter(([s, e]) => e > s).map(([s, e, gone]) => `<button type="button" class="wf${gone ? ' past' : ''}" data-action="wkSlot" data-d="${d}" data-s="${s}" data-e="${e}" style="--s:${m(s, d)};--e:${m(e, d)}" aria-label="${esc(`זמן פנוי, ${fmtTime(s)}–${fmtTime(e)}, לחיצה להוספה`)}"><span>${IC3.plus}פנוי ${hm((e - s) / 60000)}</span></button>`).join('');
    const blocks = layoutDay(items).map((y) => {
      const isNow = y.start <= t && y.end > t;
      const past = y.end <= t;
      const k = itemKey(y);
      const kindCls = y._t === 'class' ? `wb-class${y.cancelled ? ' cx-off' : y.change ? ' cx-chg' : ''}` : y._t === 'mine' ? `wb-mine${y.done ? ' done' : ''}` : y.kind === 'exam' || y.kind === 'review' ? 'wb-study wb-prep' : 'wb-study';
      const sub = y._t === 'class' ? (y.location ? `<span dir="auto">${esc(y.location)}</span>` : esc(typeWord(y))) : y._t === 'mine' ? esc(typeWord(y)) : esc(KIND_LABEL[y.kind] || typeWord(y));
      const aria = `${itemTitle(y)}, ${typeWord(y)}, ${fmtTime(y.start)} עד ${fmtTime(y.end)}${y.location ? `, ${y.location}` : ''}${isNow ? ', עכשיו' : past ? ', הסתיים' : ''}`;
      return `<button type="button" class="wb ${kindCls}${isNow ? ' now' : ''}${past ? ' past' : ''}" data-action="openItem" data-k="${esc(k)}" data-pop="item" style="--s:${m(y.start, d)};--e:${m(y.end, d)};--lane:${y._lane || 0};--lanes:${y._lanes || 1};${istyle(y)}" aria-label="${esc(aria)}">
        <span class="wb-t" dir="auto">${isStudy(y) ? '<i class="wb-ring" aria-hidden="true"></i>' : ''}${tx(itemTitle(y))}</span><span class="wb-m">${trMs(y.start, y.end)} · ${sub}</span></button>`;
    }).join('');
    const exBlocks = ex.filter((e) => { const mm = m(e.date, d); return mm >= 0 && mm < nh * 60; }).map((e) => `<button type="button" class="wb wb-exam gloss skin-ember" data-action="openExam" data-id="${esc(e.id)}" data-pop="exam" style="--s:${m(e.date, d)};--e:${m(e.date, d) + 45};--lane:0;--lanes:1" aria-label="${esc(`מבחן: ${e.title || ''}, ${fmtTime(e.date)}`)}"><span class="wb-t" dir="auto">${tx(e.title || 'מבחן')}</span><span class="wb-m">${t1(fmtTime(e.date))}${e.location ? ` · <span dir="auto">${esc(e.location)}</span>` : ''}</span></button>`).join('');
    const ticks = due.filter((k) => { const mm = m(k.due, d); return mm > 0 && mm < nh * 60; }).map((k) => `<i class="wt" style="--s:${m(k.due, d)};${cstyle(k.courseId)}" aria-hidden="true"></i>`).join('');
    const chipsAll = [
      ...ex.map((e) => `<button type="button" class="wc-chip ex" data-action="openExam" data-id="${esc(e.id)}" data-pop="exam" aria-label="${esc(`מבחן: ${e.title || ''}, ${fmtTime(e.date)}`)}"><span class="wcc-g" aria-hidden="true">${GLYPH.exam}</span><span class="wcc-t" dir="auto">${tx(e.title || 'מבחן')}</span></button>`),
      ...due.map((k) => { const over = !k.done && k.due < t; return `<button type="button" class="wc-chip${over ? ' over' : ''}${k.done ? ' done' : ''}" data-action="openTask" data-id="${esc(k.id)}" data-pop="task" style="${cstyle(k.courseId)}" aria-label="${esc(`הגשה: ${k.title}, ${fmtTime(k.due)}${k.done ? ', הושלם' : over ? ', עבר המועד' : ''}`)}"><span class="wcc-g" aria-hidden="true">${IC3.flag}</span><span class="wcc-t" dir="auto">${tx(k.title)}</span><span class="wcc-h">${t1(fmtTime(k.due))}</span></button>`; }),
    ];
    const chips = chipsAll.length > chipRows ? [...chipsAll.slice(0, chipRows - 1), `<a class="wc-more" href="#/planner">+${chipsAll.length - chipRows + 1} עוד</a>`] : chipsAll;
    const nowLine = isToday && t > d + h0 * 3600_000 && t < d + h1 * 3600_000 ? `<div class="wn" id="wkNow" style="--s:${m(t, d)}" aria-hidden="true"></div>` : '';
    const veil = isToday ? `<div class="wv" style="--s:${Math.max(0, Math.min(nh * 60, m(t, d)))}" aria-hidden="true"></div>` : '';
    const label = `יום ${DAYS[new Date(d).getDay()]}, ${F_DM.format(new Date(d))}${isToday ? ', היום' : ''}`;
    return `<section class="wd${isToday ? ' today' : ''}${addDays(d, 1) <= t ? ' before' : ''}${slim[i] ? ' slim' : ''}${wkFocusDay === d ? ' lift' : ''}" data-d="${d}" data-i="${i}" style="--i:${Math.min(i, 6)}" aria-label="${esc(label)}">
      <header class="wd-h${isToday ? ' skin-indigo' : ''}"><span class="wd-n">${slim[i] ? DAYS_SHORT[new Date(d).getDay()] : DAYS[new Date(d).getDay()]}</span><span class="wd-d">${new Date(d).getDate()}</span>
        <span class="wd-dots" aria-hidden="true">${cls.slice(0, 4).map((c) => `<i style="${cstyle(c.courseId)}"></i>`).join('')}</span>
        ${!slim[i] && sesMin ? `<span class="wd-sum" title="למידה מתוכננת">${dur(sesMin).replace(' דק׳', '′')}</span>` : ''}</header>
      <div class="wd-ad">${chips.join('')}</div>
      <div class="wd-tr">${veil}${freeHtml}${ticks}${blocks}${exBlocks}${nowLine}</div>
    </section>`;
  }).join('');
  const gut = Array.from({ length: nh + 1 }, (_, i) => `<span style="--s:${i * 60}"><bdi dir="ltr">${String(h0 + i).padStart(2, '0')}:00</bdi></span>`).join('');
  const nowInRange = t >= ws && t < we && t > today + h0 * 3600_000 && t < today + h1 * 3600_000;
  // KPIs: only numbers that come from the data
  const clsAll = allCls;
  const clsMin = clsAll.reduce((a, c) => a + (c.end - c.start) / 60000, 0);
  const openDue = tasks.filter((k) => !k.done);
  const nDue = openDue.find((k) => k.due > t);
  const ne = nextExam();
  const neD = ne ? Math.max(0, Math.round((sod(ne.date) - today) / DAY)) : 0;
  const enter = lastRoute !== 'week' && !REDUCED();
  const freeWeek = days.reduce((a, d) => {
    const av = availOf(d); if (!av) return a;
    const busy = [...clsAll, ...wp.ses].filter((y) => y.start >= d && y.start < addDays(d, 1)).map((y) => [Math.max(y.start, av.start), Math.min(y.end, av.end)]).filter(([s, e]) => e > s).sort((x, y) => x[0] - y[0]);
    let cur = Math.max(av.start, t); let sum = 0;
    for (const [s, e] of busy) { if (s > cur) sum += s - cur; cur = Math.max(cur, e); }
    if (av.end > cur) sum += av.end - cur;
    return a + sum / 60000;
  }, 0);
  const beyond = S.plan.to && we > S.plan.to;
  const kpis = `<div class="kpis">
    <section class="pn kpi" style="--i:0" aria-label="שיעורים השבוע"><span class="kpi-l">שיעורים</span><span class="kpi-n">${hmBig(clsMin, enter)}</span><span class="kpi-s">${clsAll.length === 1 ? 'שיעור אחד' : `${clsAll.length} שיעורים`}</span></section>
    <section class="pn kpi kpi-curve" style="--i:1" aria-label="למידה השבוע">
      <span class="kpi-a"><span class="kpi-l">למידה מתוכננת${wp.logged ? ` · נרשמו ${dur(wp.logged)}` : ''}</span><span class="kpi-n">${hmBig(wp.total, enter)}</span><span class="kpi-s">פנויות עוד ${dur(Math.round(freeWeek / 30) * 30)}</span></span>
      <p class="sr">${curveSummary(wp)}</p>
      ${weekCurve(wp, { h: 44, id: 'wcK', label: false })}
    </section>
    <section class="pn kpi" style="--i:2" aria-label="הגשות השבוע"><span class="kpi-l">הגשות</span><span class="kpi-n">${roll(String(openDue.length), enter)}</span><span class="kpi-s">${nDue ? `הבאה ${esc(dayWord(nDue.due))} ${t1(fmtTime(nDue.due))}` : openDue.length ? 'עבר המועד' : 'אין השבוע'}</span></section>
    ${ne ? `<button type="button" class="pn kpi kpi-exam" style="--i:3" data-action="openExam" data-id="${esc(ne.id)}"><span class="kpi-l">מבחן${cname(ne.courseId) ? ` · <span dir="auto">${esc(cname(ne.courseId))}</span>` : ''}</span><span class="kpi-n"><span class="sr">בעוד ${neD} ימים</span><span aria-hidden="true">${roll(String(neD), enter)}</span><small>${neD === 1 ? 'יום' : 'ימים'}</small></span><span class="kpi-s">${esc(fmtDay(ne.date))} · ${t1(fmtTime(ne.date))}</span></button>`
      : '<section class="pn kpi" style="--i:3"><span class="kpi-l">מבחן</span><span class="kpi-n kpi-none">אין</span><span class="kpi-s">עוד לא נוספו מבחנים</span></section>'}
  </div>`;
  const filt = `<div class="tb-seg" role="group" aria-label="מה להציג">${WK_F.map(([k, l]) => `<button type="button" class="f-${k}" data-action="wkFilter" data-k="${k}" aria-pressed="${!!f[k]}"><i aria-hidden="true"></i>${l}</button>`).join('')}</div>`;
  const nav = `<div class="tb-seg" role="group" aria-label="ניווט בין שבועות"><button type="button" data-action="wkNav" data-d="-1" aria-label="השבוע הקודם" title="השבוע הקודם (→)">${IC.prev}</button><button type="button" data-action="wkNav" data-d="0" aria-pressed="${off === 0}" title="השבוע (T)">היום</button><button type="button" data-action="wkNav" data-d="1" aria-label="השבוע הבא" title="השבוע הבא (←)">${IC.next}</button></div>`;
  return `
  ${macHead('שבוע', `${wkRange(ws)}${off ? ` · ${off > 0 ? (off === 1 ? 'השבוע הבא' : `בעוד ${off} שבועות`) : off === -1 ? 'השבוע שעבר' : `לפני ${-off} שבועות`}` : ''}`, `${filt}${nav}`)}
  ${kpis}
  ${beyond ? `<p class="wk-note">התכנית מחושבת עד ${esc(fmtLongDay(S.plan.to))}. אחרי זה מוצגים שיעורים, הגשות ומבחנים.</p>` : ''}
  <div class="wk-board${any ? '' : ' empty'}" style="--nh:${nh};--rows:${chipRows};--cols:${slim.map((s) => (s ? '.42fr' : '1fr')).join(' ')}" data-h0="${h0}" data-ws="${ws}">
    <div class="wk-gut" aria-hidden="true">${gut}${nowInRange ? `<span class="wk-gnow" id="wkGNow" style="--s:${m(t, today)}"><bdi dir="ltr">${fmtTime(t)}</bdi></span>` : ''}</div>
    ${cards}
    ${any ? '' : '<p class="wk-empty">אין שום דבר מתוכנן לשבוע הזה.</p>'}
  </div>`;
}
// Hover: a day zone on the curve lifts that day's card (and the card lights its zone back). Popover on blocks/chips.
let wkAbort = null;
function initWeek() {
  wkAbort?.abort();
  wkAbort = new AbortController();
  const sig = { signal: wkAbort.signal };
  const board = $('.wk-board');
  const curve = $('#wcK');
  if (!board) return;
  const cards = [...board.querySelectorAll('.wd')];
  const zones = curve ? [...curve.querySelectorAll('.wc-col')] : [];
  const lift = (i) => {
    cards.forEach((c, j) => c.classList.toggle('lift', j === i));
    zones.forEach((z, j) => z.classList.toggle('on', j === i));
  };
  if (curve) {
    curve.addEventListener('pointermove', (e) => {
      const r = curve.getBoundingClientRect();
      const f = (r.right - e.clientX) / r.width; // RTL: Sunday at the right
      lift(Math.max(0, Math.min(6, Math.floor(f * 7))));
    }, sig);
    curve.addEventListener('pointerleave', () => lift(-1), sig);
  }
  cards.forEach((c, i) => {
    c.addEventListener('pointerenter', () => zones.forEach((z, j) => z.classList.toggle('on', j === i)), sig);
    c.addEventListener('pointerleave', () => zones.forEach((z) => z.classList.remove('on')), sig);
  });
  if (wkFocusDay != null) {
    const i = cards.findIndex((c) => Number(c.dataset.d) === wkFocusDay);
    if (i >= 0) { zones[i]?.classList.add('on'); setTimeout(() => { cards[i]?.classList.remove('lift'); zones[i]?.classList.remove('on'); }, 1400); }
    wkFocusDay = null;
  }
}
// The hover popover: 350ms in, 120ms out; built from the same data the inspector uses; never interactive.
let popT = 0;
let popEl = null;
function popHtml(el) {
  if (el.dataset.pop === 'item') {
    const x = spineMap.get(el.dataset.k);
    if (!x) return '';
    const lect = x._t === 'class' ? x.lecturer || course(x.courseId)?.contacts?.join(', ') : '';
    return `<b dir="auto">${tx(itemTitle(x))}</b><span>${trMs(x.start, x.end)} · ${esc(typeWord(x))}</span>
      ${x.location || lect ? `<span>${[x.location ? `<span dir="auto">${esc(x.location)}</span>` : '', lect ? `<span dir="auto">${esc(lect)}</span>` : ''].filter(Boolean).join(' · ')}</span>` : ''}
      <span class="pp-c" style="${cstyle(x.courseId, x.color)}"><i></i><span dir="auto">${esc(course(x.courseId)?.fullname || 'ללא קורס')}</span></span><span class="pp-k"><kbd>↩</kbd> פתיחה</span>`;
  }
  if (el.dataset.pop === 'task') {
    const k = S.tasks.find((y) => y.id === el.dataset.id);
    if (!k) return '';
    return `<b dir="auto">${tx(k.title)}</b><span>הגשה · ${esc(fmtDay(k.due))} ${t1(fmtTime(k.due))}</span><span>נעשו ${k.doneMin ? dur(k.doneMin) : '0'} מתוך ${dur(k.estimateMin || 0)}</span>
      <span class="pp-c" style="${cstyle(k.courseId)}"><i></i><span dir="auto">${esc(course(k.courseId)?.fullname || 'ללא קורס')}</span></span>`;
  }
  const e = S.user.exams.find((y) => y.id === el.dataset.id);
  if (!e) return '';
  return `<b dir="auto">${tx(e.title || 'מבחן')}</b><span>${esc(fmtLongDay(e.date))} · ${t1(fmtTime(e.date))}</span>${e.location ? `<span dir="auto">${esc(e.location)}</span>` : ''}`;
}
function showPop(el) {
  const html = popHtml(el);
  if (!html) return;
  if (!popEl) { popEl = document.createElement('div'); popEl.className = 'pop'; popEl.setAttribute('aria-hidden', 'true'); document.body.append(popEl); }
  popEl.innerHTML = html;
  const r = el.getBoundingClientRect();
  const w = 260;
  const spaceL = r.left;
  const left = spaceL > w + 16 ? r.left - w - 8 : Math.min(window.innerWidth - w - 8, r.right + 8);
  popEl.style.left = `${Math.max(8, left)}px`;
  popEl.style.top = `${Math.max(8, Math.min(window.innerHeight - 140, r.top))}px`;
  popEl.classList.add('on');
}
function hidePop() { clearTimeout(popT); popEl?.classList.remove('on'); }
document.addEventListener('pointerover', (e) => {
  if (!isMac() || e.pointerType === 'touch') return;
  const el = e.target.closest('[data-pop]');
  if (!el) return;
  clearTimeout(popT);
  const open = popEl?.classList.contains('on');
  popT = setTimeout(() => showPop(el), open ? 0 : 350);
});
document.addEventListener('pointerout', (e) => {
  const el = e.target.closest('[data-pop]');
  if (!el || el.contains(e.relatedTarget)) return;
  clearTimeout(popT);
  popT = setTimeout(hidePop, 120);
});
document.addEventListener('pointerdown', hidePop, true);
window.addEventListener('scroll', hidePop, { passive: true });

// ---------- מערכת שעות (the recurring template) on Mac: the same board, classes only, plus the list ----------
async function macTimetable() {
  const ws = weekStartOf(now());
  const set = S.user.settings;
  const sv = viewedSched();
  const isAct = !sv || sv.active;
  const src = isAct ? S.user.timetable : sv.entries;
  const entries = [...src].sort((a, b) => ((Number(a.day) - Number(set.weekStart) + 7) % 7) - ((Number(b.day) - Number(set.weekStart) + 7) % 7) || a.start.localeCompare(b.start));
  const hmToMin = (s) => { const [h, mm] = String(s).split(':').map(Number); return h * 60 + (mm || 0); };
  let h0 = Number(set.dayStartHour) || 8;
  let h1 = Number(set.dayEndHour) || 21;
  for (const e of entries) { h0 = Math.min(h0, Math.floor(hmToMin(e.start) / 60)); h1 = Math.max(h1, Math.ceil(hmToMin(e.end) / 60)); }
  const nh = Math.max(6, h1 - h0);
  const order = Array.from({ length: 7 }, (_, i) => (Number(set.weekStart) + i) % 7);
  const showDays = order.filter((d) => d !== 6 || entries.some((e) => Number(e.day) === 6));
  const todayDow = new Date().getDay();
  const cols = showDays.map((dow, i) => {
    const evs = entries.filter((e) => Number(e.day) === dow).map((e) => ({ ...e, start: hmToMin(e.start), end: hmToMin(e.end) }));
    const blocks = layoutDay(evs).map((e) => `<button type="button" class="wb wb-class" ${isAct ? `data-action="editClass" data-id="${esc(e.id)}"` : `data-action="editSched" data-id="${esc(sv.id)}"`} style="--s:${e.start - h0 * 60};--e:${e.end - h0 * 60};--lane:${e._lane || 0};--lanes:${e._lanes || 1};${cstyle(e.courseId, e.color)}" aria-label="${esc(`${course(e.courseId)?.fullname || e.title}, ${TYPE_LABEL[e.type] || ''}, יום ${DAYS[dow]} ${src.find((x) => x.id === e.id)?.start}. ${isAct ? 'לחיצה לעריכה' : 'לחיצה לעריכה בבונה'}`)}">
      <span class="wb-t" dir="auto">${esc(course(e.courseId)?.shortname || e.title)} · ${esc(TYPE_LABEL[e.type] || '')}</span><span class="wb-m">${tr(esc(src.find((x) => x.id === e.id)?.start || ''), esc(src.find((x) => x.id === e.id)?.end || ''))}${e.location ? ` · <span dir="auto">${esc(e.location)}</span>` : ''}</span></button>`).join('');
    const mins = evs.reduce((a, e) => a + e.end - e.start, 0);
    return `<section class="wd${dow === todayDow ? ' today' : ''}" style="--i:${Math.min(i, 6)}" aria-label="יום ${DAYS[dow]}">
      <header class="wd-h${dow === todayDow ? ' skin-indigo' : ''}"><span class="wd-n">${DAYS[dow]}</span><span class="wd-d wd-d-sm">${evs.length ? `${evs.length}` : '–'}</span>
      <span class="wd-dots" aria-hidden="true">${evs.slice(0, 4).map((e) => `<i style="${cstyle(e.courseId, e.color)}"></i>`).join('')}</span>${mins ? `<span class="wd-sum">${dur(mins)}</span>` : ''}</header>
      <div class="wd-tr">${blocks}</div></section>`;
  }).join('');
  const gut = Array.from({ length: nh + 1 }, (_, i) => `<span style="--s:${i * 60}"><bdi dir="ltr">${String(h0 + i).padStart(2, '0')}:00</bdi></span>`).join('');
  const sug = S.timetableSuggestions;
  const extra = [...new Map(entries.filter((e) => !course(e.courseId)).map((e) => [e.courseCode || e.title, e])).values()];
  const legend = visibleCourses().map((c) => {
    const n = entries.filter((e) => String(e.courseId) === String(c.id));
    const mins = n.reduce((a, e) => a + hmToMin(e.end) - hmToMin(e.start), 0);
    return `<li style="${cstyle(c.id)}"><span class="lg-sw" aria-hidden="true"></span><span class="lg-t" dir="auto">${esc(c.fullname)}</span><span class="lg-v">${n.length ? `${n.length} · ${dur(mins)}` : 'אין'}</span></li>`;
  }).join('') + extra.map((x) => {
    const n = entries.filter((e) => !course(e.courseId) && (e.courseCode || e.title) === (x.courseCode || x.title));
    const mins = n.reduce((a, e) => a + hmToMin(e.end) - hmToMin(e.start), 0);
    return `<li style="--c:${esc(x.color || 'var(--ink-2)')}"><span class="lg-sw" aria-hidden="true"></span><span class="lg-t" dir="auto">${esc(x.title)}</span><span class="lg-v">${n.length} · ${dur(mins)}</span></li>`;
  }).join('');
  return `
  ${macHead('מערכת שעות', `<span dir="auto">${esc(sv?.name || '')}</span> · ${entries.length === 1 ? 'שיעור אחד' : `${entries.length} שיעורים`} בשבוע`, isAct ? tbBtn('addClass', 'שיעור') : '')}
  ${sv ? schedBar(sv) : ''}
  ${isAct ? '' : previewBanner(sv)}
  ${isAct && sug.length ? `<div class="banner info pn"><span>נמצאו ${sug.length} שיעורים קבועים ביומן של Moodle.</span><button class="tb-btn" data-action="importClasses">בדיקה והוספה</button></div>` : ''}
  <div class="tt-mac">
    <div class="wk-board tt-board" style="--nh:${nh};--rows:0;--cols:${showDays.map(() => '1fr').join(' ')}">
      <div class="wk-gut" aria-hidden="true">${gut}</div>${cols}
    </div>
    <aside class="tt-side">
      <section class="pn" aria-labelledby="lgH"><div class="pn-h"><h2 id="lgH">קורסים</h2></div><ul class="lg">${legend}</ul></section>
      <section class="pn tt-list" aria-labelledby="clsH"><div class="pn-h"><h2 id="clsH">שיעורים קבועים</h2></div>
      ${entries.length ? `<ul class="tl-rows">${entries.map((e) => `<li><button type="button" class="tl-r" ${isAct ? `data-action="editClass" data-id="${e.id}"` : `data-action="editSched" data-id="${esc(sv.id)}"`} style="${cstyle(e.courseId, e.color)}"><span class="lg-sw" aria-hidden="true"></span><span class="tl-rt" dir="auto">${esc(course(e.courseId)?.fullname || e.title)}</span><span class="tl-rs">${DAYS_SHORT[e.day]} · ${tr(esc(e.start), esc(e.end))}</span></button></li>`).join('')}</ul>`
        : '<p class="pn-empty">עוד אין שיעורים קבועים.</p>'}</section>
    </aside>
  </div>`;
}

const MAC_VIEWS = { today: macToday, week: viewWeek, timetable: macTimetable };

// ---------- after each render on Mac ----------
function macAfterRender(route, entering) {
  renderSidebar();
  const app = $('#app');
  if (entering && !REDUCED()) {
    app.classList.remove('stag'); void app.offsetWidth; app.classList.add('stag');
    clearTimeout(macAfterRender.t);
    macAfterRender.t = setTimeout(() => app.classList.remove('stag'), 700);
  }
  if (route === 'today' && live?.mac) { setWall({ [live.skin || 'indigo']: 1 }); setSkin(live.skin === 'graphite' ? 'indigo' : live.skin || 'indigo'); }
  if (route === 'week') { setWall({ indigo: 1 }); setSkin('indigo'); initWeek(); }
  markSel();
  motionFlags = {};
}
let macSel = null; // what the inspector shows: highlighted in the board/lists
function markSel() {
  document.querySelectorAll('#app .sel').forEach((e) => e.classList.remove('sel'));
  if (!macSel || !sheetEl.open) return;
  document.querySelectorAll(`#app [data-k="${CSS.escape(macSel)}"], #app [data-id="${CSS.escape(macSel)}"]`).forEach((e) => e.classList.add('sel'));
}

// ---------- the inspector: the sheet <dialog>, opened non-modally at the inline-end edge ----------
function openInspector(html, spec) {
  const was = sheetEl.open;
  if (!was) sheetOpener = document.activeElement;
  sheetSpec = spec;
  sheetEl.classList.remove('closing', 'vt');
  sheetEl.innerHTML = html;
  sheetEl.dataset.skin = /skin-(\w+)/.exec(html)?.[1] || 'indigo';
  sheetEl.style.transform = '';
  sheetEl.classList.add('insp');
  if (!was) {
    sheetEl.show();
    if (!REDUCED()) { sheetEl.classList.remove('insp-in'); void sheetEl.offsetWidth; sheetEl.classList.add('insp-in'); }
  } else if (!REDUCED()) {
    const b = sheetEl.querySelector('.sh-card');
    b?.classList.add('insp-swap');
  }
  document.body.classList.add('insp-open');
  const o = sheetOpener?.closest?.('[data-k], [data-id]');
  macSel = o?.dataset.k || o?.dataset.id || null;
  const cur = document.activeElement?.closest?.('[data-k], [data-id]');
  if (cur && was) macSel = cur.dataset.k || cur.dataset.id || macSel;
  markSel();
  sheetEl.querySelector('.sh-title')?.focus({ preventScroll: true });
  rollIn(sheetEl);
}
sheetEl.addEventListener('close', () => { document.body.classList.remove('insp-open'); sheetEl.classList.remove('insp', 'insp-in'); macSel = null; markSel(); });

// ---------- keyboard (architecture §1, research §4f) ----------
const KEY_ROUTES = ['today', 'week', 'timetable', 'planner', 'study', 'materials', 'news', 'social'];
document.addEventListener('keydown', (e) => {
  if (!isMac() || !S || document.body.classList.contains('locked')) return;
  if (!$('#modal').hidden || document.body.classList.contains('viewer-open')) return;
  const tag = document.activeElement?.tagName;
  const typing = /INPUT|TEXTAREA|SELECT/.test(tag || '') || document.activeElement?.isContentEditable;
  if (e.key === 'Escape' && sheetEl.open) { e.preventDefault(); closeSheet(); return; }
  if (e.metaKey && !e.ctrlKey && !e.altKey && e.code === 'Digit9' && S?.lab && isMac()) { e.preventDefault(); if (currentRoute() !== 'daily') location.hash = '#/daily'; return; }
  if (e.metaKey && !e.ctrlKey && !e.altKey && /^Digit[1-8]$/.test(e.code)) {
    e.preventDefault();
    const r = KEY_ROUTES[Number(e.code.slice(5)) - 1];
    if (currentRoute() !== r) location.hash = `#/${r}`;
    return;
  }
  if (e.metaKey && !e.altKey && e.key === ',') { e.preventDefault(); location.hash = '#/settings'; return; }
  if (e.metaKey && e.altKey && e.code === 'KeyR') { e.preventDefault(); actions.sync($('.sb-sbtn')); return; }
  if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
  if (currentRoute() === 'week') {
    // RTL: the arrow points where time goes. ← = later, → = earlier.
    if (e.key === 'ArrowLeft') { e.preventDefault(); actions.wkNav({ dataset: { d: '1' } }); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); actions.wkNav({ dataset: { d: '-1' } }); }
    else if (e.code === 'KeyT') { e.preventDefault(); actions.wkNav({ dataset: { d: '0' } }); }
  }
});

Object.assign(actions, {
  wkNav: (el) => {
    const d = Number(el.dataset.d);
    const before = ui.wkOff || 0;
    ui.wkOff = d === 0 ? 0 : before + d;
    if (ui.wkOff === before) return;
    const app = $('#app');
    app.dataset.slide = ui.wkOff > before ? 'next' : 'prev';
    render().then(() => { setTimeout(() => { delete app.dataset.slide; }, 260); });
  },
  wkFilter: (el) => { const f = wkFilters(); f[el.dataset.k] = !f[el.dataset.k]; saveUi(); render(); },
  goWeekDay: (el) => { wkFocusDay = Number(el.dataset.d); ui.wkOff = 0; if (location.hash !== '#/week') location.hash = '#/week'; else render(); },
});

// Re-render when the window crosses 900px (the phone design takes over below).
MAC.addEventListener?.('change', () => {
  if (sheetEl.open) { sheetEl.close(); }
  hidePop();
  if (S) render();
  renderSidebar();
});
// Once a minute on Mac: the hero countdown rolls, the agenda fills, the now-line glides; a full re-render when "now" changes.
function macTick() {
  if (!isMac() || !S) return;
  renderSidebar();
  const r = currentRoute();
  if (r === 'today' && live?.mac && $('.hero-c')) {
    const st = nowState(live);
    if (st.key !== live.key) { motionFlags = REDUCED() ? {} : { xfade: true }; render(); return; }
    const card = $('.hero-c');
    if (st.kind === 'now' || st.kind === 'wait' || st.kind === 'due') {
      const c = st.kind === 'due' ? dueParts(st.left + now()) : countParts(st.left);
      const [a, b] = c.num.split(':');
      const rolls = card.querySelectorAll('.hc-digits .roll');
      if (rolls[0] && (b != null) === (rolls.length === 2)) { rollTo(rolls[0], a); if (b != null) rollTo(rolls[1], `:${b}`); }
      else { const dg = card.querySelector('.hc-digits'); if (dg) { dg.innerHTML = bigNum(c.num, false); } }
      const u = card.querySelector('.hc-u'); if (u) u.textContent = c.unit;
      const bar = card.querySelector('.k-bar i'); if (bar && st.p != null) bar.style.setProperty('--p', st.p.toFixed(3));
    }
    const t = now();
    document.querySelectorAll('.ag[data-s]').forEach((r2) => { const s = Number(r2.dataset.s); const e = Number(r2.dataset.e); r2.querySelector('.ag-bar i')?.style.setProperty('--p', Math.max(0, Math.min(1, (t - s) / (e - s))).toFixed(3)); });
  }
  if (r === 'week') {
    const b = $('.wk-board');
    const ln = $('#wkNow');
    if (b && ln) {
      const mm = Math.round((now() - sod(now())) / 60000 - Number(b.dataset.h0) * 60);
      ln.style.setProperty('--s', mm);
      const g = $('#wkGNow'); if (g) { g.style.setProperty('--s', mm); g.querySelector('bdi').textContent = fmtTime(now()); }
      $('.wd.today .wv')?.style.setProperty('--s', mm);
    }
  }
}

refresh({ allowAutoSync: true });

// ---------- ניהול: the owner's admin panel and analytics (docs/admin.md, owner 2026-12-03) ----------
// Owner only (S.isOwner; the server checks too). One page, two halves: on top the admin (health, background jobs,
// actions, the people), below the numbers and the log. The data is one GET /api/admin, kept until "רענון".
const ADM_LOG_STEP = 40; // log rows shown at first, and added by "עוד"
const admUi = { data: null, loading: false, err: '', filter: 'all', q: '', uq: '', busy: {}, older: false, logN: ADM_LOG_STEP };
const ADM_WHY = { manual: 'ידני', signin: 'בכניסה', auto: 'אוטומטי', push: 'לפני התראות', claude: 'מ־Claude', admin: 'מהניהול', new: 'לראשונה', again: '' };
const ADM_ACT = { 'sync-due': 'סנכרון למי שהגיע זמנו', 'sync-user': 'סנכרון משתמש', news: 'בניית חדשות', jobs: 'סריקת משרות' };
const ADM_FILTERS = [['all', 'הכול'], ['signin', 'כניסות'], ['visit', 'ביקורים'], ['sync', 'סנכרונים'], ['error', 'שגיאות'], ['submit', 'הגשות'], ['cron', 'רקע'], ['admin', 'ניהול']];
const admNum = (n) => (n == null ? '–' : Number(n).toLocaleString('he-IL'));
const admSec = (ms) => (ms < 1000 ? 'פחות משנייה' : `${(ms / 1000).toFixed(1)} שנ׳`);
const admName = (uid) => admUi.data?.users.find((u) => u.uid === uid)?.name || (uid ? `מזהה ${uid.slice(0, 6)}` : 'מישהו');
const admWhen = (ms) => (ms ? `<time title="${esc(new Date(ms).toLocaleString('he-IL'))}">${esc(rel(ms))}</time>` : '<span class="adm-dim">אף פעם</span>');
const admDot = (state, label) => `<span class="adm-dot ${state}" title="${esc(label)}"><span class="sr">${esc(label)}</span></span>`;

async function admLoad() {
  if (admUi.loading) return;
  admUi.loading = true; admUi.err = ''; admUi.older = false;
  try { admUi.data = await api('GET', '/api/admin'); } catch (e) { admUi.err = e.message; }
  admUi.loading = false;
  if (currentRoute() === 'admin') render();
}
function viewAdmin() {
  if (!S.isOwner) return emptyState('המסך הזה פתוח רק למי שמנהל את האפליקציה.');
  if (!admUi.data && !admUi.loading && !admUi.err) admLoad();
  const d = admUi.data;
  const refresh = `<button type="button" class="btn" data-action="admRefresh" ${admUi.loading ? 'disabled' : ''}>${QA.sync}${admUi.loading ? 'טוען…' : 'רענון'}</button>`;
  const head = (isMac() ? '' : `<nav class="set-back"><a href="#/settings">${SIC.back}הגדרות</a></nav>`) + pageHead('אדמין', d ? `עודכן ${esc(rel(d.at))} · ${admNum(d.users.length)} משתמשים` : '', refresh);
  if (!d) return `${head}${admUi.err ? `<div class="banner" dir="auto">${esc(admUi.err)}</div>` : '<div class="dn-wait tile"><span class="spin" aria-hidden="true"></span><p>טוען…</p></div>'}`;
  return `${head}${admUi.err ? `<div class="banner" dir="auto">${esc(admUi.err)}</div>` : ''}
  <div class="adm">
    <section class="adm-half" aria-labelledby="admTop"><h2 class="adm-h" id="admTop">ניהול</h2>
      ${admHealth(d)}${admActions()}${admCrons(d)}${admUsers(d)}
    </section>
    <section class="adm-half" aria-labelledby="admBottom"><h2 class="adm-h" id="admBottom">אנליטיקה ויומן</h2>
      ${admKpis(d)}${admCharts(d)}${admBreakdowns(d)}${admLog(d)}
    </section>
  </div>`;
}

// ---- top: admin ----
function admHealth(d) {
  const h = d.health;
  const envOk = h.env.filter((x) => x.ok).length;
  const cronsRun = h.crons.filter((c) => c.at);
  const cronBad = cronsRun.filter((c) => c.ok === false).length;
  const err1 = d.stats.kpi.errors1;
  const store = { neon: 'Neon Postgres', redis: 'Upstash Redis', file: 'קבצים מקומיים' }[h.store] || h.store;
  const tile = (state, k, v, sub) => `<div class="adm-st ${state}"><span class="adm-st-k">${admDot(state, k)}${k}</span><b class="adm-st-v">${v}</b><span class="adm-st-s">${sub}</span></div>`;
  return `<div class="adm-grid adm-health">
    ${tile('ok', 'שרת', esc(h.deploy.env === 'production' ? 'פרודקשן' : h.deploy.env), `${esc(store)}${h.deploy.region ? ` · ${esc(h.deploy.region)}` : ''} · עלה ${esc(rel(h.bootAt))}`)}
    ${tile(err1 ? 'bad' : 'ok', 'שגיאות ב־24 שעות', admNum(err1), `${admNum(d.stats.kpi.errors7)} ב־7 ימים`)}
    ${tile(cronBad ? 'bad' : cronsRun.length ? 'ok' : 'idle', 'משימות רקע', cronBad ? `${cronBad} נכשלו` : cronsRun.length ? 'תקין' : 'עוד לא רצו', `${cronsRun.length} מתוך ${h.crons.length} רצו מאז שהיומן התחיל`)}
    ${tile(envOk === h.env.length ? 'ok' : 'warn', 'הגדרות', `${envOk}/${h.env.length}`, h.env.filter((x) => !x.ok).map((x) => esc(x.l)).join(', ') || 'הכול מוגדר')}
    ${tile(h.news && !h.news.stale ? 'ok' : 'warn', 'חדשות היום', h.news ? `${admNum(h.news.stories)} כתבות` : 'אין', h.news?.generatedAt ? `נכתב ${esc(rel(h.news.generatedAt))}` : 'עוד לא נכתבו')}
    ${tile(h.jobs ? 'ok' : 'warn', 'משרות', h.jobs ? admNum(h.jobs.count) : '–', h.jobs?.scannedAt ? `נסרק ${esc(rel(h.jobs.scannedAt))}` : 'עוד לא נסרק')}
  </div>
  <details class="adm-env"><summary>משתני סביבה ומתגים</summary><div class="adm-chips">${h.env.map((x) => `<span class="adm-chip ${x.ok ? 'ok' : 'bad'}" title="${esc(x.key)}">${x.ok ? '✓' : '✗'} ${esc(x.l)}</span>`).join('')}${h.flags.map((f) => `<span class="adm-chip ${f.on ? 'ok' : ''}" dir="ltr">${esc(f.key)}=${f.on ? 'on' : 'off'}</span>`).join('')}<span class="adm-chip" dir="ltr">Node ${esc(h.node)}</span></div></details>`;
}
function admActions() {
  const b = (k, label, sub) => `<button type="button" class="adm-act${admUi.busy[k] ? ' busy' : ''}" data-action="admAct" data-k="${k}" ${admUi.busy[k] ? 'disabled' : ''}><b>${admUi.busy[k] ? 'רץ…' : label}</b><span>${sub}</span></button>`;
  return `<h3 class="adm-sh">פעולות</h3><div class="adm-grid adm-acts">
    ${b('sync-due', 'סנכרון לכולם', 'מי שהסנכרון האוטומטי שלו הגיע (עד דקה וחצי)')}
    ${b('news', 'חדשות היום', 'בונה את המהדורה אם עוד אין')}
    ${b('jobs', 'סריקת משרות', 'עכשיו, במקום לחכות לבוקר')}
    ${b('push', 'התראת בדיקה', 'למכשירים שלך')}
  </div>`;
}
function admOut(out) {
  if (!out) return '';
  const words = { synced: 'סונכרנו', failed: 'נכשלו', skipped: 'דולגו', did: 'פעולות', users: 'משתמשים', people: 'אנשים', told: 'קיבלו התראה', pushed: 'התראות', stories: 'כתבות', jobs: 'משרות', already: 'כבר היה', busy: 'תפוס', seconds: 'שניות', status: 'מצב', error: 'שגיאה', sourcesFailed: 'מקורות שנכשלו' };
  return Object.entries(out).filter(([k, v]) => k !== 'ok' && v !== null && v !== '' && v !== 0 && typeof v !== 'object' && words[k]).slice(0, 5)
    .map(([k, v]) => `${words[k]}: ${esc(v === true ? 'כן' : String(v))}`).join(' · ');
}
function admCrons(d) {
  return `<h3 class="adm-sh">משימות רקע</h3><ul class="group adm-list adm-crons">${d.health.crons.map((c) => `<li class="adm-row">
    ${admDot(c.ok == null ? 'idle' : c.ok ? 'ok' : 'bad', c.ok == null ? 'עוד לא רצה' : c.ok ? 'הצליחה' : 'נכשלה')}
    <span class="adm-main"><b>${esc(c.l)}</b><span class="adm-sub" title="${esc(c.out ? admOut(c.out).replace(/<[^>]+>/g, '') : '')}">${esc(c.when)}${c.out ? ` · ${admOut(c.out)}` : ''}</span></span>
    <span class="adm-end">${admWhen(c.at)}</span></li>`).join('')}</ul>`;
}
function admUserDots(u) {
  const m = u.moodle;
  return `<span class="adm-dots">
    ${admDot(!m?.connected ? 'idle' : m.error ? 'bad' : 'ok', !m?.connected ? 'Moodle לא מחובר' : m.error ? `Moodle: ${m.error}` : 'Moodle תקין')}
    ${admDot(!u.gmail?.connected ? 'idle' : u.gmail.error ? 'bad' : 'ok', u.gmail?.connected ? (u.gmail.error ? `Gmail: ${u.gmail.error}` : 'Gmail מחובר') : 'בלי Gmail')}
    ${admDot(!u.library ? 'idle' : u.library.broken || u.library.lastError ? 'warn' : 'ok', u.library ? 'ספרייה מוגדרת' : 'בלי ספרייה')}
    ${admDot(u.claude ? 'ok' : 'idle', u.claude ? 'Claude מחובר' : 'בלי Claude')}
    ${admDot(u.push ? 'ok' : 'idle', u.push ? `${u.push} מכשירים עם התראות` : 'בלי התראות')}
  </span>`;
}
function admUserRows(d) {
  const q = admUi.uq.trim();
  const list = d.users.filter((u) => !q || (u.name || '').includes(q) || u.uid.startsWith(q));
  if (!list.length) return '<li class="adm-row adm-empty">אין התאמה</li>';
  return list.map((u) => `<li><button type="button" class="adm-row adm-user" data-action="admUser" data-uid="${esc(u.uid)}">
    ${chatAvatar({ uid: u.uid, name: u.name || '?' })}
    <span class="adm-main"><b dir="auto">${esc(u.name || 'בלי שם')}${u.owner ? ' <span class="adm-tag">מנהל</span>' : ''}</b>
      <span class="adm-sub">${esc([u.dev, u.app === 'pwa' ? 'ממסך הבית' : u.app === 'web' ? 'בדפדפן' : '', u.browser].filter(Boolean).join(' · ') || 'מכשיר לא ידוע')} · ${u.seenAt ? `נראה ${esc(rel(u.seenAt))}` : 'לא נראה מאז שהיומן התחיל'}</span></span>
    ${admUserDots(u)}<span class="adm-chev" aria-hidden="true">${IC3.chevL}</span></button></li>`).join('');
}
function admUsers(d) {
  return `<h3 class="adm-sh">משתמשים <span class="adm-dim">${admNum(d.users.length)}</span></h3>
    <label class="search adm-search"><span class="sr">חיפוש משתמש</span><input type="search" placeholder="חיפוש לפי שם" value="${esc(admUi.uq)}" data-input="admUq" autocomplete="off"></label>
    <p class="adm-legend">הנקודות, מימין: Moodle · Gmail · ספרייה · Claude · התראות<br>${admDot('ok', '')}תקין ${admDot('warn', '')}לבדוק ${admDot('bad', '')}תקלה ${admDot('idle', '')}לא בשימוש</p>
    <ul class="group adm-list" id="admUsers">${admUserRows(d)}</ul>`;
}
function admUserSheet(uid) {
  const d = admUi.data;
  const u = d?.users.find((x) => x.uid === uid);
  if (!u) return '';
  const row = (k, v) => (v == null || v === '' ? '' : `<li class="adm-kv"><span>${k}</span><b dir="auto">${v}</b></li>`);
  const at = (ms) => (ms ? `${esc(rel(ms))} <span class="adm-dim">(${esc(new Date(ms).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' }))})</span>` : 'אף פעם');
  const m = u.moodle;
  const mine = d.log.filter((e) => e.uid === uid).slice(0, 15);
  const body = `<div class="adm-sheet">
    <h3 class="adm-sh">כניסה ושימוש</h3><ul class="group adm-list">
      ${row('הצטרף/ה', at(u.createdAt))}${row('כניסה אחרונה', at(u.lastSignInAt))}${row('מספר כניסות', admNum(u.signIns))}${row('נראה/תה לאחרונה', at(u.seenAt))}
      ${row('מכשיר אחרון', esc([u.dev, u.browser, u.app === 'pwa' ? 'ממסך הבית' : u.app === 'mac' ? '' : u.app === 'web' ? 'בדפדפן' : ''].filter(Boolean).join(' · ')))}
      ${row('כל המכשירים', esc(u.devices.join(', ')))}${row('ביקורים ב־7 ימים', admNum(u.visits7))}
      ${row('סנכרונים ב־7 ימים', `${admNum(u.syncs7)}${u.syncFails7 ? ` <span class="adm-bad">(${u.syncFails7} נכשלו)</span>` : ''}`)}
      ${u.lastSyncFail ? row('כשל אחרון', `${esc(rel(u.lastSyncFail.at))}: ${esc(u.lastSyncFail.msg)}`) : ''}
      ${row('שגיאות שרת ב־7 ימים', u.errors7 ? `<span class="adm-bad">${u.errors7}</span>` : '0')}
    </ul>
    <h3 class="adm-sh">חיבורים</h3><ul class="group adm-list">
      ${row('Moodle', !m?.connected ? 'לא מחובר' : m.error ? `<span class="adm-bad">${esc(m.error)}</span>` : `תקין · סונכרן ${m.syncedAt ? esc(rel(m.syncedAt)) : 'אף פעם'}`)}
      ${m ? row('קורסים · מטלות', `${admNum(m.courses)} · ${admNum(m.tasks)}`) : ''}
      ${m ? row('סנכרון אוטומטי', m.autoSyncHours ? `כל ${m.autoSyncHours} שעות` : 'כבוי') : ''}
      ${row('Gmail', u.gmail?.connected ? (u.gmail.error ? `<span class="adm-bad">${esc(u.gmail.error)}</span>` : `מחובר · ${u.gmail.syncedAt ? esc(rel(u.gmail.syncedAt)) : ''}`) : 'לא מחובר')}
      ${row('ספרייה', u.library ? (u.library.broken ? '<span class="adm-bad">צריך להזין שוב</span>' : u.library.lastError ? `<span class="adm-bad">${esc(u.library.lastError)}</span>` : 'מוגדרת') : 'לא מוגדרת')}
      ${row('Claude', u.claude ? `מחובר · שימוש אחרון ${u.claude.lastUsedAt ? esc(rel(u.claude.lastUsedAt)) : 'אף פעם'}` : 'לא מחובר')}
      ${row('התראות', u.push ? `${u.push} מכשירים` : 'כבויות')}
      ${u.schedulePage ? row('מערכת מעמוד Claude', u.schedulePage.error ? `<span class="adm-bad">${esc(u.schedulePage.error)}</span>` : `${u.schedulePage.count} שיעורים · נבדק ${u.schedulePage.checkedAt ? esc(rel(u.schedulePage.checkedAt)) : '–'}`) : ''}
    </ul>
    <h3 class="adm-sh">באפליקציה</h3><ul class="group adm-list">
      ${row('מערכת שעות', `${admNum(u.timetable)} שיעורים`)}${row('משימות שהוסיף/ה', admNum(u.ownTasks))}
      ${row('תכנון אוטומטי', u.planner ? 'פועל' : 'כבוי')}${row('תמונה משלו/ה', u.avatar ? 'כן' : 'לא')}${row('ערכת צבעים', esc(u.palette || 'ברירת מחדל'))}
      ${row('מזהה', `<code class="k" dir="ltr" style="user-select: all; -webkit-user-select: all">${esc(u.uid)}</code>`)}
    </ul>
    ${mine.length ? `<h3 class="adm-sh">פעילות אחרונה</h3><ul class="group adm-list">${mine.map(admLogRow).join('')}</ul>` : ''}</div>`;
  const actions = `<button type="button" class="btn primary" data-action="admUserSync" data-uid="${esc(uid)}" ${admUi.busy[`u${uid}`] ? 'disabled' : ''}>${admUi.busy[`u${uid}`] ? 'מסנכרן…' : 'סנכרון עכשיו'}</button>`;
  return sheetFrame({ title: esc(u.name || 'בלי שם'), sub: esc(u.seenAt ? `נראה ${rel(u.seenAt)}` : ''), body, actions, skin: 'graphite', glyph: ADM_IC, kind: 'משתמש' });
}

// ---- bottom: analytics and the log ----
function admKpis(d) {
  const k = d.stats.kpi;
  const t = (label, v, sub = '', bad = false) => `<div class="adm-kpi${bad ? ' bad' : ''}"><span>${label}</span><b>${v}</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
  const failPct = k.syncs7 ? Math.round((k.syncFails7 / k.syncs7) * 100) : 0;
  return `<div class="adm-grid adm-kpis">
    ${t('משתמשים', admNum(k.users), `${admNum(k.new7)} חדשים השבוע`)}
    ${t('פעילים היום', admNum(k.active1), `${admNum(k.active7)} ב־7 ימים · ${admNum(k.active30)} ב־30`)}
    ${t('ביקורים ב־7 ימים', admNum(k.visits7), k.active7 && k.visits7 ? `${(k.visits7 / k.active7).toFixed(1)} לאדם פעיל` : '')}
    ${t('כניסות ב־7 ימים', admNum(k.signins7), k.signinFails7 ? `${k.signinFails7} נכשלו` : 'בלי כשלים', k.signinFails7 > 0)}
    ${t('סנכרונים ב־7 ימים', admNum(k.syncs7), k.syncs7 ? `${failPct}% נכשלו${k.syncMs ? ` · ${admSec(k.syncMs)} בממוצע` : ''}` : '', failPct >= 20)}
    ${t('שגיאות ב־7 ימים', admNum(k.errors7), `${admNum(k.errors1)} היום`, k.errors1 > 0)}
    ${t('הודעות צ׳אט ב־7 ימים', admNum(k.chat7), `${admNum(d.stats.chat.convos)} שיחות פרטיות`)}
  </div>`;
}
/** A 30-day bar chart: one bar per day (two stacked when `b` is given), the day's numbers on hover. */
function admBars(days, a, b = null, { cls = '', label = '' } = {}) {
  const tot = a.map((v, i) => v + (b ? b[i] : 0));
  const max = Math.max(1, ...tot);
  const n = days.length;
  const w = 100 / n;
  const bars = days.map((day, i) => {
    const ha = (a[i] / max) * 100;
    const hb = b ? (b[i] / max) * 100 : 0;
    const dd = `${Number(day.slice(8))}.${Number(day.slice(5, 7))}`;
    return `<g><title>${dd}: ${a[i]}${b ? ` · ${b[i]}` : ''}</title><rect class="hit" x="${i * w}" y="0" width="${w}" height="100"/>
      ${ha ? `<rect class="a" x="${i * w + w * 0.15}" y="${100 - ha}" width="${w * 0.7}" height="${ha}" rx="0.6"/>` : ''}
      ${hb ? `<rect class="b" x="${i * w + w * 0.15}" y="${100 - ha - hb}" width="${w * 0.7}" height="${hb}" rx="0.6"/>` : ''}</g>`;
  }).join('');
  const lab = (day) => `${Number(day.slice(8))}.${Number(day.slice(5, 7))}`;
  return `<svg class="adm-bars ${cls}" viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="${esc(label)}">${bars}</svg>
    <div class="adm-axis"><span>${lab(days[0])}</span><span>היום</span></div>`;
}
function admCharts(d) {
  const st = d.stats;
  const s = st.series;
  const sum = (xs) => xs.reduce((n, x) => n + x, 0);
  const card = (title, big, chart, legend = '') => `<div class="adm-chart tile"><div class="adm-ch-h"><span>${title}</span><b>${big}</b></div>${chart}${legend}</div>`;
  const since = st.since ? `היומן נאסף מ־${esc(new Date(st.since).toLocaleDateString('he-IL'))}; לפני כן אין נתונים לביקורים, כניסות וסנכרונים.` : 'היומן עוד ריק: הנתונים יתמלאו מעכשיו.';
  return `<h3 class="adm-sh">30 ימים</h3><p class="adm-note">${since}</p><div class="adm-grid adm-charts">
    ${card('פעילים ביום', `${s.active.at(-1)} היום`, admBars(st.days, s.active, null, { label: 'פעילים ביום' }))}
    ${card('ביקורים', `${sum(s.visits)}`, admBars(st.days, s.visits, null, { cls: 'c2', label: 'ביקורים ביום' }))}
    ${card('סנכרונים', `${sum(s.syncOk)} · ${sum(s.syncFail)} נכשלו`, admBars(st.days, s.syncOk, s.syncFail, { cls: 'stack', label: 'סנכרונים ביום' }), '<p class="adm-leg"><i class="a"></i>הצליחו <i class="b"></i>נכשלו</p>')}
    ${card('שגיאות', `${sum(s.errors)}`, admBars(st.days, s.errors, null, { cls: 'bad', label: 'שגיאות ביום' }))}
    ${card('כניסות והצטרפויות', `${sum(s.signins)} · ${sum(s.signups)} חדשים`, admBars(st.days, s.signins, s.signups, { cls: 'stack2', label: 'כניסות ביום' }), '<p class="adm-leg"><i class="a"></i>כניסות <i class="b"></i>הצטרפו</p>')}
    ${card('הודעות בצ׳אט', `${sum(s.chat)}`, admBars(st.days, s.chat, null, { cls: 'c3', label: 'הודעות ביום' }))}
  </div>`;
}
function admHBars(rows, total, fmt = (v) => admNum(v)) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return `<ul class="adm-hbars">${rows.map(([k, v]) => `<li><span class="adm-hb-k" dir="auto">${esc(k)}</span><span class="adm-hb-t"><i style="width: ${(v / (total || max)) * 100}%"></i></span><b>${fmt(v)}</b></li>`).join('') || '<li class="adm-dim">אין עדיין</li>'}</ul>`;
}
function admBreakdowns(d) {
  const us = d.users;
  const n = us.length || 1;
  const pct = (v) => `${Math.round((v / n) * 100)}% <span class="adm-dim">(${v})</span>`;
  const adoption = [
    ['Moodle מחובר', us.filter((u) => u.moodle?.connected).length], ['סנכרון אוטומטי', us.filter((u) => u.moodle?.autoSyncHours).length],
    ['מערכת שעות', us.filter((u) => u.timetable).length], ['ספרייה', us.filter((u) => u.library).length], ['התראות', us.filter((u) => u.push).length],
    ['Gmail', us.filter((u) => u.gmail?.connected).length], ['Claude', us.filter((u) => u.claude).length], ['תכנון אוטומטי', us.filter((u) => u.planner).length],
    ['תמונה משלו', us.filter((u) => u.avatar).length],
  ].sort((a, b) => b[1] - a[1]);
  const appName = { pwa: 'ממסך הבית', web: 'בדפדפן', mac: 'אפליקציית Mac' };
  const hours = d.stats.hours;
  const hmax = Math.max(1, ...hours);
  const hourChart = `<div class="adm-hours" role="img" aria-label="שימוש לפי שעה ביום">${hours.map((v, h) => `<span title="${h}:00 · ${v}"><i style="height: ${(v / hmax) * 100}%"></i></span>`).join('')}</div><div class="adm-axis"><span>0:00</span><span>12:00</span><span>23:00</span></div>`;
  return `<div class="adm-grid adm-two">
    <div class="tile adm-box"><h3 class="adm-sh">שימוש בתכונות</h3>${admHBars(adoption, n, pct)}</div>
    <div class="tile adm-box"><h3 class="adm-sh">מכשירים</h3>${admHBars(d.stats.devices, 0)}<h3 class="adm-sh">איך נכנסים</h3>${admHBars(d.stats.apps.map(([k, v]) => [appName[k] || k, v]), 0)}</div>
    <div class="tile adm-box"><h3 class="adm-sh">מתי משתמשים <span class="adm-dim">(ביקורים לפי שעה)</span></h3>${hourChart}</div>
    <div class="tile adm-box"><h3 class="adm-sh">מקורות שגיאה ב־7 ימים</h3>${d.stats.errorPaths.length ? admHBars(d.stats.errorPaths, 0) : '<p class="adm-dim">אין שגיאות 🎉</p>'}</div>
  </div>`;
}
function admLogText(e) {
  const who = `<b dir="auto">${esc(admName(e.uid))}</b>`;
  const dev = [e.dev, e.app === 'pwa' ? 'מסך הבית' : '', e.browser].filter(Boolean).join(' · ');
  switch (e.t) {
    case 'signin': return [`${who} נכנס/ה${e.why === 'new' ? ' <span class="adm-tag">לראשונה</span>' : ''}`, dev];
    case 'signin_fail': return ['כניסה נכשלה', [e.why === 'badtoken' ? 'קישור לא תקין' : 'Moodle לא קיבל את המפתח', dev].filter(Boolean).join(' · ')];
    case 'visit': return [`${who} פתח/ה את האפליקציה`, dev];
    case 'sync': return [`סנכרון ${esc(ADM_WHY[e.why] || e.why || '')} של ${who}`, [e.ms != null ? admSec(e.ms) : '', e.ok ? '' : esc(e.msg || 'נכשל')].filter(Boolean).join(' · ')];
    case 'error': return [`שגיאת שרת <code dir="ltr">${esc(e.path || '')}</code>`, [e.uid ? admName(e.uid) : '', e.msg].filter(Boolean).map(esc).join(' · ')];
    case 'cron': return [`משימת רקע: ${esc(d0(e.job))}`, admOut(e.out)];
    case 'submit': return [`${who} הגיש/ה מטלה מהאפליקציה`, e.ok === false ? esc(e.msg || 'נכשל') : e.why === 'draft' ? 'נשמרה כטיוטה' : 'הוגשה'];
    case 'admin': return [`ניהול: ${esc(ADM_ACT[e.why] || e.why || '')}`, e.ok === false ? esc(e.msg || 'נכשל') : e.ms != null ? admSec(e.ms) : ''];
    default: return [esc(e.t), ''];
  }
  function d0(job) { return admUi.data?.health.crons.find((c) => c.job === job)?.l || job; }
}
function admLogRow(e) {
  const [line, sub] = admLogText(e);
  const state = e.t === 'error' || e.t === 'signin_fail' || e.ok === false ? 'bad' : e.t === 'visit' ? 'idle' : 'ok';
  return `<li class="adm-row adm-ev t-${e.t}">${admDot(state, '')}<span class="adm-main"><span class="adm-ev-l">${line}</span>${sub ? `<span class="adm-sub" dir="auto" title="${esc(String(sub).replace(/<[^>]+>/g, ''))}">${sub}</span>` : ''}</span>
    <span class="adm-end"><time title="${esc(new Date(e.at).toLocaleString('he-IL'))}">${esc(fmtTime(e.at))}</time></span></li>`;
}
function admLogRows(d) {
  const q = admUi.q.trim();
  const xs = d.log.filter((e) => (admUi.filter === 'all' || e.t === admUi.filter || (admUi.filter === 'signin' && e.t === 'signin_fail'))
    && (!q || admName(e.uid).includes(q) || (e.msg || '').includes(q) || (e.path || '').includes(q)));
  if (!xs.length) return '<li class="adm-row adm-empty">אין רשומות</li>';
  let day = '';
  const shown = xs.slice(0, admUi.logN);
  const rest = xs.length - shown.length;
  return shown.map((e) => {
    const k = new Date(e.at).toDateString();
    const head = k !== day ? `<li class="adm-day">${esc(sod(e.at) === sod(now()) ? 'היום' : fmtLongDay(e.at))}</li>` : '';
    day = k;
    return head + admLogRow(e);
  }).join('') + (rest > 0 ? `<li class="adm-more-row"><button type="button" class="btn ghost" data-action="admLogMore">עוד ${admNum(Math.min(rest, ADM_LOG_STEP))} רשומות</button></li>` : '');
}
function admLog(d) {
  const more = d.log.length < d.logTotal && !admUi.older && admUi.logN >= d.log.length;
  return `<h3 class="adm-sh">יומן <span class="adm-dim">${admNum(d.logTotal)} רשומות · נשמר ${d.keepDays} ימים</span></h3>
    <div class="adm-logbar"><div class="seg adm-filter" role="group" aria-label="סוג">${ADM_FILTERS.map(([k, l]) => `<button type="button" data-action="admFilter" data-k="${k}" class="${admUi.filter === k ? 'on' : ''}" aria-pressed="${admUi.filter === k}">${l}</button>`).join('')}</div>
    <label class="search adm-search"><span class="sr">חיפוש ביומן</span><input type="search" placeholder="שם, שגיאה, כתובת" value="${esc(admUi.q)}" data-input="admQ" autocomplete="off"></label></div>
    <ul class="group adm-list adm-log" id="admLog">${admLogRows(d)}</ul>
    ${more ? '<div class="adm-more"><button type="button" class="btn" data-action="admOlder">רשומות ישנות יותר</button></div>' : ''}`;
}

Object.assign(actions, {
  admRefresh: () => { admLoad(); render(); },
  admFilter: (el) => { admUi.filter = el.dataset.k; admUi.logN = ADM_LOG_STEP; render(); },
  admLogMore: () => { admUi.logN += ADM_LOG_STEP; render(); },
  admUser: (el) => openSheet(admUserSheet(el.dataset.uid), el, () => admUserSheet(el.dataset.uid)),
  admOlder: async () => {
    const d = admUi.data;
    try {
      const { log } = await api('GET', `/api/admin/log?before=${encodeURIComponent(d.log.at(-1).id)}`);
      d.log.push(...log); admUi.older = !log.length; admUi.logN = d.log.length; render();
    } catch (e) { toast(e.message, true); }
  },
  admAct: async (el) => {
    const k = el.dataset.k;
    if (admUi.busy[k]) return;
    admUi.busy[k] = true; render();
    try {
      const r = k === 'push' ? await api('POST', '/api/push/test') : await api('POST', `/api/admin/${k}`);
      const msg = k === 'sync-due' ? `סונכרנו ${r.synced}, נכשלו ${r.failed}, דולגו ${r.skipped}`
        : k === 'news' ? (r.status === 'already' ? `כבר יש מהדורה (${r.stories} כתבות)` : r.status === 'ok' ? `נכתבו ${r.stories} כתבות` : `לא הצליח: ${r.error || r.status}`)
        : k === 'jobs' ? (r.busy ? 'סריקה אחרת כבר רצה' : `${r.jobs} משרות`) : 'נשלחה התראת בדיקה';
      toast(msg);
    } catch (e) { toast(e.message, true); }
    admUi.busy[k] = false;
    await admLoad();
  },
  admUserSync: async (el) => {
    const uid = el.dataset.uid;
    admUi.busy[`u${uid}`] = true;
    if (sheetSpec) openSheet(sheetSpec());
    try { await api('POST', `/api/admin/users/${encodeURIComponent(uid)}/sync`); toast(`${admName(uid)} סונכרן/ה`); } catch (e) { toast(e.message, true); }
    admUi.busy[`u${uid}`] = false;
    await admLoad();
    if (sheetEl.open || isMac()) openSheet(admUserSheet(uid), null, () => admUserSheet(uid));
  },
});
Object.assign(inputs, {
  admUq: (el) => { admUi.uq = el.value; const ul = $('#admUsers'); if (ul && admUi.data) ul.innerHTML = admUserRows(admUi.data); },
  admQ: (el) => { admUi.q = el.value; const ul = $('#admLog'); if (ul && admUi.data) ul.innerHTML = admLogRows(admUi.data); },
});
Object.assign(VIEWS, { admin: viewAdmin });
Object.assign(TITLES, { admin: 'אדמין' });
Object.assign(ROUTE_SKIN, { admin: 'graphite' });
