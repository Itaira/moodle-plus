// Checks the Mac floating sidebar setting on the local demo (:4191): default off, switch in Settings → מראה, on/off shots.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright');
const B = 'http://localhost:4191', out = new URL('./sbfloat/', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chrome' });
for (const [theme, w] of [['light', 1280], ['dark', 1280], ['light', 1000]]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, locale: 'he-IL', colorScheme: theme });
  await ctx.addInitScript((t) => { localStorage.setItem('mo-theme', t); localStorage.setItem('mo-whatsnew-seen', '999'); }, theme);
  const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
  await page.goto(B + '/');
  await page.evaluate(() => fetch('/api/connect', { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ demo: true }) }));
  await page.goto(B + '/?a=1#/today'); await page.waitForTimeout(1500); await page.keyboard.press('Escape');
  const before = await page.evaluate(() => document.documentElement.hasAttribute('data-sbfloat'));
  await page.screenshot({ path: `${out}off-${theme}-${w}.png` });
  await page.goto(B + '/?b=1#/settings?p=look'); await page.waitForTimeout(1200); await page.keyboard.press('Escape');
  const sw = page.locator('#sbFloat'); const hasSwitch = await sw.count();
  if (hasSwitch) await sw.check({ force: true });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}settings-${theme}-${w}.png` });
  await page.goto(B + '/?c=1#/today'); await page.waitForTimeout(1500); await page.keyboard.press('Escape');
  const after = await page.evaluate(() => [document.documentElement.hasAttribute('data-sbfloat'), JSON.parse(localStorage.getItem('mo-ui')).sbFloat]);
  await page.screenshot({ path: `${out}on-${theme}-${w}.png` });
  console.log(theme, w, { before, hasSwitch, after, errs });
  await ctx.close();
}
// the phone never shows the switch
const pctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'he-IL' });
const pp = await pctx.newPage();
await pp.goto(B + '/'); await pp.evaluate(() => fetch('/api/connect', { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ demo: true }) }));
await pp.goto(B + '/?d=1#/settings?p=look'); await pp.waitForTimeout(1200);
console.log('phone switch count', await pp.locator('#sbFloat').count());
await browser.close();
