// Re-shoots the sign-in guide's own pictures (public/guide/start.webp, paste.webp) on the redesigned sign-in, phone-sized
// like the originals (296×613 @2x = 592×1226), and returns where to draw the red mark.
import { createRequire } from 'node:module';
import fs from 'node:fs';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const out = new URL('./guide/', import.meta.url).pathname; fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome' });
const ctx = await b.newContext({ viewport: { width: 390, height: 808 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light' });
const p = await ctx.newPage();
await p.goto('http://localhost:4178/'); await p.waitForTimeout(2200);
await p.evaluate(() => { document.getElementById('signinGuide').dataset.play = '0'; document.querySelector('.si-demo')?.remove(); }); // the demo button exists only on local runs
const box = async (sel) => { const r = await p.locator(sel).first().boundingBox(); return [r.x, r.y, r.width, r.height].map((v) => Math.round(v * 2)); };
await p.screenshot({ path: `${out}start.png` });
const start = await box('.si-pill');
await p.fill('#signinToken', 'moodlemobile://token=…');
await p.evaluate(() => { const i = document.getElementById('signinToken'); i.blur(); i.scrollLeft = 0; });
await p.screenshot({ path: `${out}paste.png` });
const paste = await box('.si-go');
fs.writeFileSync(`${out}marks.json`, JSON.stringify({ start, paste }));
console.log(JSON.stringify({ start, paste }));
await b.close();
