// Records the Moodle+ Mac showcase: stage (4160) with the app (4150, demo data) in a window, scripted cursor + captions.
// Usage: node record.mjs <out.webm> [dpr=1] [only=all|intro|today|plan|week|hw|exams|files|dark]
import puppeteer from '/private/tmp/claude-501/-Users-itai-claude-projects/7ea88bad-7288-40d2-bbb1-7fc65f220a51/scratchpad/tools/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const [out = 'showcase.webm', dpr = '1', only = 'all'] = process.argv.slice(2);
const FAKE = Date.parse('2026-11-08T10:40:00+02:00');
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new',
  args: ['--no-sandbox', '--lang=he-IL', '--force-color-profile=srgb', '--hide-scrollbars'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const logs = [];
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: Number(dpr) });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }]);
  await page.emulateTimezone('Asia/Jerusalem');
  await page.evaluateOnNewDocument((t) => {
    if (location.port !== '4150') return;
    const D = Date; const off = t - D.now();
    class F extends D { constructor(...a) { super(...(a.length ? a : [D.now() + off])); } static now() { return D.now() + off; } }
    window.Date = F;
    try { localStorage.setItem('mo-theme', 'light'); } catch {}
    document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html:root{--safe-t:28px} ::-webkit-scrollbar{display:none}'; document.head.append(s); });
  }, FAKE);
  page.on('pageerror', (e) => logs.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`console: ${m.text()}`); });
  await page.goto('http://127.0.0.1:4160/', { waitUntil: 'networkidle0' });
  await page.evaluate(() => stage.load('http://127.0.0.1:4150/#/today'));
  await sleep(1500);
  const app = () => page.frames().find((f) => f.url().includes(':4150'));
  const S = (fn, ...a) => page.evaluate(fn, ...a);

  // cursor helpers: target an element inside the app, move the drawn cursor there, then the real mouse
  async function at(sel, dx = 0.5, dy = 0.5, i = 0) {
    const r = await app().evaluate((s, i) => { const el = document.querySelectorAll(s)[i]; if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; }, sel, i);
    if (!r) throw new Error('no element ' + sel);
    return [r.x + r.w * dx, r.y + r.h * dy];
  }
  async function moveTo(sel, ms = 750, dx, dy, i) { const [lx, ly] = await at(sel, dx, dy, i); const [x, y] = await S((lx, ly, ms) => stage.move(lx, ly, ms), lx, ly, ms); await page.mouse.move(x, y, { steps: 3 }); return [x, y]; }
  async function click(sel, ms = 750, dx, dy, i) {
    await moveTo(sel, ms, dx, dy, i);
    const [x, y] = await S(() => stage.pt(...stage._pin()));
    await page.mouse.move(x, y);
    await sleep(120); await S(() => stage.press(true)); await page.mouse.down(); await sleep(90); await page.mouse.up(); await S(() => stage.press(false));
    return [x, y];
  }
  const cap = (t, s) => S((t, s) => stage.caption(t, s), t, s);
  const local = async (sel, dx = 0.5, dy = 0.5) => app().evaluate((s, dx, dy) => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left + b.width * dx, b.top + b.height * dy]; }, sel, dx, dy);
  const zoom = async (s, sel, ms = 1300, to = null) => { if (!sel) return S((ms) => stage.zoom(1.08, null, null, ms), ms); const [fx, fy] = await local(sel); return S((s, fx, fy, ms, to) => stage.zoom(s, fx, fy, ms, to), s, fx, fy, ms, to); };
  const key = async (k, hint) => { if (hint) await S((h) => stage.keyHint(h), hint); await sleep(350); await page.keyboard.press(k); await sleep(700); if (hint) await S(() => stage.keyHint(''), null); };
  const want = (n) => only === 'all' || only === n;

  // raw screencast frames with timestamps → encoded later at a constant 60 fps
  const fs = await import('node:fs');
  const dir = out.replace(/\.[a-z0-9]+$/, '') + '-frames';
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir);
  const cdp = await page.createCDPSession();
  const frames = [];
  cdp.on('Page.screencastFrame', (e) => {
    const n = frames.length; const f = `${dir}/${String(n).padStart(6, '0')}.jpg`;
    fs.writeFileSync(f, Buffer.from(e.data, 'base64')); frames.push([f, e.metadata.timestamp]);
    cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, everyNthFrame: 1 });
  const rec = { async stop() {
    await sleep(200); await cdp.send('Page.stopScreencast');
    const end = Date.now() / 1000;
    const lines = ['ffconcat version 1.0'];
    frames.forEach(([f, t], i) => { const nx = i + 1 < frames.length ? frames[i + 1][1] : end; lines.push(`file '${f.split('/').pop()}'`, `duration ${Math.max(0.001, nx - t).toFixed(4)}`); });
    lines.push(`file '${frames.at(-1)[0].split('/').pop()}'`);
    fs.writeFileSync(`${dir}/list.ffconcat`, lines.join('\n'));
    console.log(`frames: ${frames.length} → ${dir}/list.ffconcat`);
  } };
  const t0 = Date.now();
  const mark = (n) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${n}`);

  if (want('intro')) { mark('intro'); await S(() => stage.intro()); }
  else await S(() => { document.querySelector('#title').style.display = 'none'; const w = document.querySelector('#win'); w.style.opacity = 1; });

  if (want('today')) {
    mark('today');
    await cap('היום, במבט אחד', 'מה קורה עכשיו, מה הבא בתור ומה צריך להגיש.');
    await sleep(900);
    await moveTo('.hero-c', 1000, 0.42, 0.55);
    await zoom(1.4, '.hero-c', 1400, [960, 450]);
    await sleep(2200);
    await zoom(null, null, 1100);
    await moveTo('.db-row', 800, 0.5, 0.5, 1);
    await sleep(1100);
  }

  if (want('plan')) {
    mark('plan');
    await cap('מתכננים את היום', 'מוסיפים משהו משלך, והלימוד מתארגן סביבו.');
    await zoom(1.3, '.agenda-pn', 1300, [1000, 500]);
    await sleep(500);
    await click('.pn-add', 900);
    await sleep(700);
    await page.keyboard.type('ריצה בפארק', { delay: 85 });
    await sleep(350);
    await click('#modal input[name=from]', 650, 0.3);
    await app().evaluate(() => { const f = document.querySelector('#modal input[name=from]'); f.value = '17:00'; f.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(380);
    await click('#modal input[name=to]', 550, 0.3);
    await app().evaluate(() => { const f = document.querySelector('#modal input[name=to]'); f.value = '18:00'; f.dispatchEvent(new Event('input', { bubbles: true })); });
    await sleep(450);
    await click('#modal .btn.primary', 750);
    await sleep(900);
    await moveTo('.ag-mine', 900, 0.6, 0.5, 1);
    await sleep(1700);
    await zoom(null, null, 1100);
    await sleep(400);
  }

  if (want('week')) {
    mark('week');
    await cap('כל השבוע על מסך אחד', 'שיעורים, זמני למידה, הגשות ומבחנים.');
    await click('#sb a[href="#/week"]', 1000);
    await sleep(1200);
    await moveTo('.wb.wb-study', 900, 0.5, 0.5, 4);
    await sleep(1600);
    await moveTo('.wb.wb-mine', 800, 0.5, 0.5, 0);
    await sleep(1300);
    await key('ArrowLeft', '<kbd>←</kbd><em>השבוע הבא</em>');
    await sleep(900);
    await key('t', '<kbd>T</kbd><em>חזרה להיום</em>');
    await sleep(500);
  }

  if (want('hw')) {
    mark('hw');
    await cap('שיעורי בית בלי לחץ', 'תכנית עבודה אוטומטית לכל הגשה.');
    await click('#sb a[href="#/planner"]', 950);
    await sleep(1300);
    await click('.fr-open', 900, 0.5, 0.5, 0);
    await sleep(2300);
    await key('Escape');
  }

  if (want('exams')) {
    mark('exams');
    await cap('מבחנים', 'ההכנה מתפזרת לבד על השבועות שלפני.');
    await click('#sb a[href="#/study"]', 950);
    await sleep(1200);
    await moveTo('.exam-card', 900, 0.4, 0.45, 0);
    await zoom(1.28, '.exam-card', 1300, [960, 480]);
    await sleep(2000);
    await zoom(null, null, 1000);
    await sleep(300);
  }

  if (want('files')) {
    mark('files');
    await cap('חומרי הלימוד', 'כל הקבצים מ־Moodle, לפי קורס, עם הסיכומים שלך.');
    await click('#sb a[href="#/materials"]', 950);
    await sleep(1200);
    await click('.pill[data-action="pickCourse"]', 850, 0.5, 0.5, 1);
    await sleep(1700);
  }

  if (want('dark')) {
    mark('dark');
    await cap('בהיר או כהה', 'נראה טוב בכל שעה.');
    await click('#sb a[href="#/today"]', 950);
    await sleep(900);
    await click('#sb .sb-row[data-action="theme"]', 900);
    await S(() => stage.dark(true));
    await sleep(2600);
  }

  mark('outro');
  await S(() => stage.outro());
  await sleep(300);
  mark('end');
  await rec.stop();
} finally {
  await browser.close();
  if (logs.length) console.log(logs.join('\n'));
}
