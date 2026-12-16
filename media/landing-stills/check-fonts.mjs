import { createRequire } from 'node:module';
const { chromium } = createRequire('~/claude-projects/sravivlaw/')('playwright'); // borrowed, not a dependency here
const b = await chromium.launch({ channel: 'chrome' });
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const hosts = new Set(); p.on('request', (r) => hosts.add(new URL(r.url()).host));
await p.goto('http://localhost:4178/welcome/'); await p.waitForTimeout(1500);
await p.evaluate(() => scrollTo(0, document.body.scrollHeight * 0.6)); await p.waitForTimeout(800);
const r = await p.evaluate(async () => {
  await document.fonts.ready;
  const out = {};
  for (const w of [400, 500, 600]) out[`hebrew ${w}`] = document.fonts.check(`${w} 20px "IBM Plex Sans Hebrew"`, 'שלום');
  for (const w of [400, 500]) out[`mono ${w}`] = document.fonts.check(`${w} 20px "IBM Plex Mono"`, '12:00');
  out.loaded = [...document.fonts].filter((f) => f.status === 'loaded').map((f) => `${f.family} ${f.weight}`);
  // widths differ per weight = the files really are different weights
  const c = document.createElement('canvas').getContext('2d');
  out.widths = [400, 500, 600].map((w) => { c.font = `${w} 40px "IBM Plex Sans Hebrew"`; return Math.round(c.measureText('הסמסטר שלך, מסודר. Moodle').width); });
  return out;
});
console.log(JSON.stringify({ hosts: [...hosts], ...r }, null, 1));
await b.close();
