// The dive (/welcome/): frames at several scroll points, Mac + phone, light + dark; errors; what was downloaded.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const B = process.env.BASE || 'http://localhost:4178';
const out = new URL('./built/', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const runs = [
  { n: 'mac-light', vp: { width: 1440, height: 900 }, dsf: 1.5 },
  { n: 'mac-dark', vp: { width: 1440, height: 900 }, dsf: 1.5, theme: 'dark' },
  { n: 'phone-light', vp: { width: 390, height: 844 }, dsf: 2, mobile: true },
];
const points = (process.env.POINTS || '0.08,0.3,0.5,0.75,0.97').split(',').map(Number);
for (const r of runs) {
  const ctx = await browser.newContext({ viewport: r.vp, deviceScaleFactor: r.dsf, isMobile: !!r.mobile, hasTouch: !!r.mobile, locale: 'he-IL' });
  const page = await ctx.newPage();
  const errors = []; const got = new Set();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (res) => { const u = new URL(res.url()); if (u.pathname.startsWith('/welcome/media/')) got.add(u.pathname.split('/').pop()); });
  if (r.theme) await page.addInitScript((t) => localStorage.setItem('mo-theme', t), r.theme);
  await page.goto(B + '/welcome/'); await page.waitForTimeout(1500);
  for (const p of points) {
    await page.evaluate((p) => { const d = document.querySelector('.dive'); const top = d.getBoundingClientRect().top + scrollY; scrollTo(0, top + p * (d.offsetHeight - innerHeight)); }, p);
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${out}dive-${r.n}-${String(p).replace('.', '')}.png` });
  }
  console.log(r.n, JSON.stringify({ media: [...got], errors }));
  await ctx.close();
}
await browser.close();
