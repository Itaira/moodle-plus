// Real app screens (demo data, local run on :4178) for the landing page's chapter demos.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const B = process.env.BASE || 'http://localhost:4178';
const out = new URL('./screens/', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true });
const ROUTES = (process.env.ROUTES || 'today,week,planner,study,library,materials').split(',');
const browser = await chromium.launch({ channel: 'chrome' });
const day = (n, h) => { const d = new Date(); d.setDate(d.getDate() + n); d.setHours(h, 0, 0, 0); return d.getTime(); };
let seeded = false;
for (const theme of (process.env.THEMES || 'light,dark').split(',')) {
  for (const dev of [{ n: 'mac', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
                     { n: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }]) {
    const ctx = await browser.newContext({ ...dev, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', colorScheme: theme });
    const page = await ctx.newPage();
    await page.goto(B + '/');
    await page.evaluate(async ({ t, seed, exams }) => {
      localStorage.setItem('mo-theme', t);
      localStorage.setItem('mo-whatsnew-seen', '9999');
      const h = { 'x-mo': '1', 'content-type': 'application/json' };
      await fetch('/api/connect', { method: 'POST', headers: h, body: JSON.stringify({ demo: true }) });
      if (seed) { // start from no exams (an earlier run may have added them already)
        const st = await (await fetch('/api/state', { headers: h })).json();
        for (const x of st.user?.exams || []) await fetch(`/api/exams/${x.id}`, { method: 'DELETE', headers: h });
      }
      if (seed) for (const e of exams) await fetch('/api/exams', { method: 'POST', headers: h, body: JSON.stringify(e) });
    }, { t: theme, seed: !seeded, exams: [
      { title: 'מבחן אמצע · מעגלים', courseId: 101, date: day(9, 9), durationMin: 180, prepHours: 10, location: 'בניין וולפסון 206' },
      { title: 'בוחן · הסתברות', courseId: 103, date: day(16, 14), durationMin: 120, prepHours: 6, location: 'כיתות הנדסה 011' },
    ] });
    seeded = true;
    await page.reload(); // signed in now: load the app itself
    await page.waitForTimeout(2200);
    for (const r of ROUTES) {
      await page.evaluate((r) => { location.hash = `#/${r === 'course' ? 'materials' : r}`; }, r);
      await page.waitForTimeout(1600);
      if (r === 'course') { await page.getByText('מעגלים ומערכות ליניאריות').first().click(); await page.waitForTimeout(1600); }
      for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
      await page.screenshot({ path: `${out}${r}-${dev.n}-${theme}.png` });
    }
    await ctx.close();
    console.log(theme, dev.n);
  }
}
await browser.close();
