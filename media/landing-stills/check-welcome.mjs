// Checks the built landing page (/welcome/) in Chrome: screenshots, the video, what was downloaded, console errors.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const B = process.env.BASE || 'http://localhost:4178';
const out = new URL('./built/', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--autoplay-policy=no-user-gesture-required'] });
const runs = [
  { n: 'mac-light', vp: { width: 1440, height: 900 }, dsf: 2, theme: null },
  { n: 'mac-dark', vp: { width: 1440, height: 900 }, dsf: 2, theme: 'dark' },
  { n: 'phone-light', vp: { width: 390, height: 844 }, dsf: 3, mobile: true, theme: null },
  { n: 'phone-dark', vp: { width: 390, height: 844 }, dsf: 3, mobile: true, theme: 'dark' },
];
for (const r of runs) {
  const ctx = await browser.newContext({ viewport: r.vp, deviceScaleFactor: r.dsf, isMobile: !!r.mobile, hasTouch: !!r.mobile, locale: 'he-IL' });
  const page = await ctx.newPage();
  const errors = []; const got = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (res) => { const u = new URL(res.url()); if (u.pathname.startsWith('/welcome/media/')) got.push(u.pathname.split('/').pop() + ' ' + res.status()); });
  if (r.theme) await page.addInitScript((t) => localStorage.setItem('mo-theme', t), r.theme);
  await page.goto(B + '/welcome/');
  await page.waitForTimeout(3200);
  const v = await page.evaluate(() => { const v = document.querySelector('.day-video'); return { src: !!v.currentSrc, playing: v.classList.contains('playing'), t: Math.round(v.currentTime * 10) / 10 }; });
  await page.screenshot({ path: `${out}${r.n}.png` });
  await page.mouse.wheel(0, r.vp.height * 0.45); await page.waitForTimeout(700);
  await page.screenshot({ path: `${out}${r.n}-scrolled.png` });
  console.log(r.n, JSON.stringify({ video: v, media: [...new Set(got)], errors }));
  await ctx.close();
}
// the toggle: light → dark loads the night picture only then
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage(); const got = [];
  page.on('response', (res) => { const u = new URL(res.url()); if (u.pathname.startsWith('/welcome/media/')) got.push(u.pathname.split('/').pop()); });
  await page.goto(B + '/welcome/'); await page.waitForTimeout(2000);
  const before = got.length;
  await page.click('#themeBtn'); await page.waitForTimeout(1500);
  const st = await page.evaluate(() => ({ theme: document.documentElement.dataset.theme, saved: localStorage.getItem('mo-theme'), pressed: document.getElementById('themeBtn').getAttribute('aria-pressed') }));
  await page.screenshot({ path: `${out}toggle-dark.png` });
  console.log('toggle', JSON.stringify({ ...st, loadedAfterToggle: got.slice(before) }));
  await ctx.close();
}
await browser.close();
