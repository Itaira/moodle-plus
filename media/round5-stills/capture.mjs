// Real app screens (local demo, :4191) for round 5. Usage: node capture.mjs <label> [palette] [css-to-inject] [only-route]
// Not app code. Playwright borrowed from ~/claude-projects/sravivlaw.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright');
const [label = 'now', palette = '', cssPath = '', only = ''] = process.argv.slice(2);
const css = cssPath ? readFileSync(cssPath, 'utf8') : '';
const B = 'http://localhost:4191';
const out = new URL('./glass/', import.meta.url).pathname;
const phoneRoutes = ['today', 'timetable', 'planner', 'materials', 'social', 'study'];
const macRoutes = ['today', 'week', 'planner', 'study', 'materials'];
const theme = process.env.THEME || 'light';
const browser = await chromium.launch({ channel: 'chrome' });
for (const dev of [{ n: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, routes: phoneRoutes },
                   { n: 'mac', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, routes: macRoutes }]) {
  const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, isMobile: dev.isMobile, hasTouch: dev.hasTouch,
    locale: 'he-IL', timezoneId: 'Asia/Jerusalem', colorScheme: theme });
  await ctx.addInitScript(([t, p, c]) => {
    localStorage.setItem('mo-theme', t);
    if (p) localStorage.setItem('mo-palette', p); else localStorage.removeItem('mo-palette');
    localStorage.setItem('mo-whatsnew-seen', '999');
    if (c) document.addEventListener('DOMContentLoaded', () => { document.documentElement.setAttribute('data-r5', ''); const s = document.createElement('style'); s.textContent = c; document.head.append(s); });
  }, [theme, palette, css]);
  const page = await ctx.newPage();
  const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + '/');
  await page.evaluate(() => fetch('/api/connect', { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ demo: true }) }));
  for (const r of dev.routes) {
    if (only && r !== only) continue;
    await page.goto(`${B}/?s=${r}#/${r}`); await page.waitForTimeout(1800);
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(200); }
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${out}${label}-${dev.n}-${r}-${theme}.png` });
  }
  if (errs.length) console.log(dev.n, errs.slice(0, 3));
  await ctx.close();
}
await browser.close();
console.log('ok');
