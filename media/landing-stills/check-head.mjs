// The hero headline: is every line's text fully inside its (masked) line? Mac 1440/1280/1024, phone 390/320.
import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./built/', import.meta.url).pathname;
const b = await chromium.launch({ channel: 'chrome' });
for (const [w, h, m] of [[1440, 900, 0], [1280, 800, 0], [1024, 700, 0], [390, 844, 1], [320, 640, 1]]) {
  const p = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: !!m })).newPage();
  await p.goto('http://localhost:4178/welcome/'); await p.waitForTimeout(2400);
  const r = await p.evaluate(() => [...document.querySelectorAll('#heroTitle .ln')].map((ln) => {
    const range = document.createRange(); range.selectNodeContents(ln.firstElementChild); const t = range.getBoundingClientRect(); const box = ln.getBoundingClientRect();
    return { textL: Math.round(t.left), textR: Math.round(t.right), boxL: Math.round(box.left), boxR: Math.round(box.right), fits: t.left >= box.left - 1 && t.right <= box.right + 1 && t.left >= 0 };
  }));
  await p.screenshot({ path: `${out}head-${w}.png` });
  console.log(w, JSON.stringify(r.map((x) => x.fits)), JSON.stringify(r));
  await p.close();
}
await b.close();
