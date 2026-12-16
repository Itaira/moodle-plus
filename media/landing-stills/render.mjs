// Renders the landing stills (stills.html) to out/*.png with the installed Chrome.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const dir = new URL('./', import.meta.url).pathname;
fs.mkdirSync(dir + 'out', { recursive: true });
const shots = (process.argv[2] ? process.argv[2].split(',') : null);
const all = [
  ['hero', 'mac', 'light'], ['hero', 'mac', 'dark'], ['dive', 'mac', 'light'], ['dive', 'mac', 'dark'],
  ['signin', 'mac', 'light'], ['signin', 'mac', 'dark'], ['hero', 'phone', 'light'], ['signin', 'phone', 'light'], ['signin', 'phone', 'dark'],
];
const browser = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files'] });
for (const [scene, device, theme] of all) {
  const name = `${scene}-${device}-${theme}`;
  if (shots && !shots.includes(name)) continue;
  const ctx = await browser.newContext(device === 'phone'
    ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
    : { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(name, e.message));
  await page.goto(`file://${dir}stills.html?scene=${scene}&theme=${theme}&device=${device}`);
  await page.waitForSelector('body[data-ready="1"]', { timeout: 20000 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${dir}out/${name}.png` });
  await ctx.close();
  console.log(name);
}
await browser.close();
