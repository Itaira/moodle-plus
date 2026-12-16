// The hero → dive hand-off as a strip of frames (every 0.2 screen), light + dark.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./built/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome' });
for (const theme of ['light', 'dark']) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 0.5 });
  const p = await ctx.newPage();
  if (theme === 'dark') await p.addInitScript(() => localStorage.setItem('mo-theme', 'dark'));
  await p.goto('http://localhost:4178/welcome/'); await p.waitForTimeout(2500);
  for (let i = 0; i <= 14; i++) {
    await p.evaluate((f) => scrollTo(0, innerHeight * f), i * 0.2); await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}handoff-${theme}-${String(i).padStart(2, '0')}.png` });
  }
  await ctx.close();
}
await b.close();
