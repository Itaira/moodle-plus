// The hero's way into the next section, at three scroll positions, light + dark.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./built/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome' });
for (const theme of ['light', 'dark']) {
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  if (theme === 'dark') await p.addInitScript(() => localStorage.setItem('mo-theme', 'dark'));
  await p.goto('http://localhost:4178/welcome/'); await p.waitForTimeout(2500);
  for (const f of [0, 0.5, 1]) { await p.evaluate((f) => scrollTo(0, innerHeight * f), f); await p.waitForTimeout(500); await p.screenshot({ path: `${out}fade-${theme}-${f}.png` }); }
  await ctx.close();
}
await b.close();
