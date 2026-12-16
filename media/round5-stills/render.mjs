// Renders stills.html for each direction × device to out/ (Playwright borrowed from sravivlaw, not a dependency here).
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright');
const here = new URL('./', import.meta.url).pathname;
const only = process.argv[2]; // optional: a, b or c
const browser = await chromium.launch({ channel: 'chrome' });
for (const d of only ? [only] : ['a', 'b', 'c']) {
  for (const dev of [{ n: 'mac', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 },
                     { n: 'phone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }]) {
    const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, isMobile: dev.isMobile, hasTouch: dev.hasTouch, locale: 'he-IL' });
    const page = await ctx.newPage();
    const errs = []; page.on('pageerror', e => errs.push(e.message));
    await page.goto(`file://${here}stills.html?d=${d}&dev=${dev.n}`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: `${here}out/${d}-${dev.n}.png` });
    if (errs.length) console.log(d, dev.n, errs);
    await ctx.close();
  }
}
await browser.close();
console.log('ok');
