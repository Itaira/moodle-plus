// Real app screens (demo data, local run on :4177) for the landing stills' device frames.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency of this repo
const B = 'http://localhost:4177';
const out = new URL('./app/', import.meta.url).pathname;
const browser = await chromium.launch({ channel: 'chrome' });
for (const theme of ['light', 'dark']) {
  for (const dev of [{ n: 'mac', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
                     { n: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }]) {
    const ctx = await browser.newContext({ ...dev, locale: 'he-IL', timezoneId: 'Asia/Jerusalem', colorScheme: theme });
    const page = await ctx.newPage();
    await page.goto(B + '/');
    await page.evaluate(async (t) => {
      localStorage.setItem('mo-theme', t);
      await fetch('/api/connect', { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ demo: true }) });
    }, theme);
    await page.goto(B + '/');
    await page.waitForTimeout(2500);
    // close any first-run popups (welcome / what's new) so the screen itself shows
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
    await page.screenshot({ path: `${out}today-${dev.n}-${theme}.png` });
    await ctx.close();
  }
}
// The sign-in screen as it is today, for the before/after.
for (const theme of ['light']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'he-IL', colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto(B + '/'); await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}signin-before-mac-${theme}.png` });
  await ctx.close();
}
await browser.close();
console.log('ok');
