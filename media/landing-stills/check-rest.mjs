// Sections 06–09 and the footer: Mac light + dark, phone light.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./built/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome' });
for (const r of [{ n: 'mac-light', vp: { width: 1440, height: 900 } }, { n: 'mac-dark', vp: { width: 1440, height: 900 }, dark: 1 }, { n: 'phone-light', vp: { width: 390, height: 844 }, m: 1 }]) {
  const ctx = await b.newContext({ viewport: r.vp, deviceScaleFactor: r.m ? 2 : 1, isMobile: !!r.m, hasTouch: !!r.m });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (r.dark) await p.addInitScript(() => localStorage.setItem('mo-theme', 'dark'));
  await p.goto('http://localhost:4178/welcome/'); await p.waitForTimeout(1200);
  for (const sel of ['#more', '#trust', '#faq', '.closing']) {
    await p.evaluate((s) => document.querySelector(s).scrollIntoView({ block: 'start' }), sel);
    await p.waitForTimeout(1900);
    if (sel === '#faq') await p.click('.qa details:first-child summary');
    if (sel === '#faq') await p.waitForTimeout(400);
    await p.screenshot({ path: `${out}rest-${r.n}-${sel.replace(/[#.]/g, '')}.png` });
  }
  console.log(r.n, JSON.stringify(errors));
  await ctx.close();
}
await b.close();
