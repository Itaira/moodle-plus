// The redesigned sign-in (signed out, /): Mac + phone, light + dark; errors; the paste → error path.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./built/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome' });
for (const r of [{ n: 'mac-light', vp: { width: 1440, height: 900 } }, { n: 'mac-dark', vp: { width: 1440, height: 900 }, dark: 1 },
                 { n: 'phone-light', vp: { width: 390, height: 844 }, m: 1 }, { n: 'phone-dark', vp: { width: 390, height: 844 }, m: 1, dark: 1 }, { n: 'phone-small', vp: { width: 320, height: 568 }, m: 1 }]) {
  const ctx = await b.newContext({ viewport: r.vp, deviceScaleFactor: r.m ? 2 : 1.5, isMobile: !!r.m, hasTouch: !!r.m, colorScheme: r.dark ? 'dark' : 'light' });
  const p = await ctx.newPage(); const errors = [];
  p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/401/.test(m.text())) errors.push(m.text()); });
  if (r.dark) await p.addInitScript(() => localStorage.setItem('mo-theme', 'dark'));
  await p.goto('http://localhost:4178/'); await p.waitForTimeout(2200);
  await p.screenshot({ path: `${out}signin-${r.n}.png`, fullPage: !!r.m });
  // a wrong link shows the app's own error message, and the button comes back
  await p.fill('#signinToken', 'not-a-link'); await p.click('.si-go'); await p.waitForTimeout(1200);
  const err = await p.evaluate(() => ({ shown: !document.getElementById('signinErr').hidden, text: document.getElementById('signinErr').textContent.trim(), btn: document.querySelector('.si-go').textContent, guideOn: document.querySelector('#signinGuide .gd-step.on') ? 1 : 0 }));
  console.log(r.n, JSON.stringify({ err, errors }));
  await ctx.close();
}
await b.close();
