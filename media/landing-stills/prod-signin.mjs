// Production: the signed-out sign-in renders (no sign-in is submitted).
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./built/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome' });
for (const [n, vp, m] of [['mac', { width: 1440, height: 900 }, 0], ['phone', { width: 390, height: 844 }, 1]]) {
  const ctx = await b.newContext({ viewport: vp, deviceScaleFactor: 1, isMobile: !!m });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (msg) => { if (msg.type() === 'error' && !/401/.test(msg.text())) errors.push(msg.text()); });
  await p.goto('https://moodle-organizer.vercel.app/'); await p.waitForTimeout(3000);
  const st = await p.evaluate(() => ({ si2: !!document.querySelector('.si2'), sbVisible: (() => { const s = document.getElementById('sb'); return s ? getComputedStyle(s).display !== 'none' : false; })(), guide: !!document.querySelector('#signinGuide .gd-step.on') }));
  await p.screenshot({ path: `${out}prod-signin-${n}.png` });
  console.log(n, JSON.stringify({ ...st, errors }));
  await ctx.close();
}
await b.close();
