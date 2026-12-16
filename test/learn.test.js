// ללמוד (docs/learn.md): the importer's cleaning, the answer checker, the shipped content and the learn route.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

delete process.env.DATABASE_URL;
delete process.env.POSTGRES_URL;
delete process.env.KV_REST_API_URL;
delete process.env.KV_REST_API_TOKEN;
delete process.env.VERCEL;
process.env.SESSION_SECRET = 'learn-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-learn-'));

const { fakeFetch, DEMO_TOKEN } = await import('../lib/fakeMoodle.js');
const { TAU_BASE, moodleUid } = await import('../lib/identity.js');
const { handleApi } = await import('../lib/app.js');
process.env.OWNER_MOODLE_UID = moodleUid(TAU_BASE, 7);

const realFetch = globalThis.fetch;
globalThis.fetch = (url, opts) => (String(url).startsWith(TAU_BASE) ? fakeFetch(TAU_BASE)(url, opts) : realFetch(url, opts));

let app;
let base;
let cookie;
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
  const res = await realFetch(`${base}/api/signin`, { method: 'POST', headers: { 'x-mo': '1', 'content-type': 'application/json' }, body: JSON.stringify({ token: DEMO_TOKEN }) });
  cookie = res.headers.get('set-cookie').split(';')[0];
});
after(() => { globalThis.fetch = realFetch; app.close(); });

async function call(method, p, body) {
  const res = await realFetch(`${base}${p}`, { method, headers: { 'x-mo': '1', cookie, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const { cleanHtml, cleanStyle, scopeCss } = await import('../scripts/learn-import.mjs');
const { extractSets, literalAt } = await import('../scripts/learn-extract.mjs');
const { checkAnswer, evalAnswer } = await import('../public/learn-check.js');

test('cleanHtml: scripts, handlers, links, widgets and outside images go; math, tables and diagrams stay', () => {
  const dirty = '<p onclick="x()">שלום \\(a<b\\) <b>חזק</b><script>alert(1)</script></p><a href="https://evil">קישור</a><button data-fpage="3">כפתור</button>'
    + '<div class="widget" data-w="rc"><p>בפנים</p></div><img src="https://evil/x.png"><img alt="ok" src="data:image/png;base64,iVBORw0KGgo=">'
    + '<table class="tbl"><tr><td style="text-align:center;background:url(https://evil)">1</td></tr></table><iframe src="x"></iframe><p style="color:red;position:fixed">ok</p>';
  const out = cleanHtml(dirty, 't');
  for (const bad of ['onclick', '<script', 'alert', '<a ', 'evil', '<button', 'בפנים', '<iframe', 'position', 'background']) assert.ok(!out.includes(bad), bad);
  assert.match(out, /<b>חזק<\/b>/);
  assert.match(out, /<img alt="ok" src="data:image\/png;base64,iVBORw0KGgo=">/);
  assert.match(out, /<td style="text-align:center">1<\/td>/);
  assert.match(out, /<p style="color:red">ok<\/p>/);
  assert.match(out, /קישור/, 'the text of a dropped link stays');
});

test('cleanHtml: a diagram keeps its shapes, closed the SVG way, and its own style only inside it', () => {
  const svg = '<svg viewBox="0 0 10 10" id="x" onload="x()"><style>text{fill:currentColor}.a{fill:url(https://evil)}@import "x";.b{stroke:var(--accent)}</style><rect x="1" y="1" width="2" height="2" class="b"/><text x="1" y="5">5</text><line x1="0" x2="1" marker-end="url(#m)"/><marker id="m" refX="1"></marker></svg>';
  const out = cleanHtml(svg, 'c1');
  assert.match(out, /^<svg id="c1-svg\d+" viewBox="0 0 10 10">/);
  assert.ok(!out.includes('onload') && !out.includes('evil') && !out.includes('@import'));
  assert.match(out, /<style>#c1-svg\d+ text\{fill:currentColor\}#c1-svg\d+ \.b\{stroke:var\(--accent\)\}<\/style>/);
  assert.match(out, /<rect x="1" y="1" width="2" height="2" class="b"\/><text x="1" y="5">5<\/text>/, 'shapes are closed with />');
  assert.match(out, /marker-end="url\(#c1-m\)"/);
  assert.match(out, /<marker id="c1-m" refX="1">/);
  assert.equal(cleanStyle('fill:red;behavior:url(x.htc);width:10px'), 'fill:red;width:10px');
  assert.equal(scopeCss('body{color:red} .x{fill:blue}', 's'), '#s body{color:red}#s .x{fill:blue}', 'everything is put under the diagram');
});

test('extractSets: plain data only, evaluated with nothing but String.raw and Math', () => {
  const page = 'let x=1;const SETS=[{id:1,title:"א",ans:[1/Math.sqrt(4)],t:R`\\(a\\) ]{`}];more()';
  assert.deepEqual(JSON.parse(JSON.stringify(extractSets(page))), [{ id: 1, title: 'א', ans: [0.5], t: '\\(a\\) ]{' }]);
  assert.throws(() => extractSets('const SETS=[{a:process.exit(1)}]'), /not plain data/);
  assert.throws(() => extractSets('const SETS=[{a:(()=>1)()}]'), /not plain data/);
  assert.throws(() => extractSets('const SETS=[{a:fetch("x")}]'), /not plain data/);
  assert.equal(literalAt('x=[1,"]",`]`,[2]];', 2), '[1,"]",`]`,[2]]');
});

test('checkAnswer: numbers, expressions, complex, degrees and polar, by the friend\'s rules', () => {
  assert.deepEqual(evalAnswer('1/sqrt(11)').map((x) => +x.toFixed(4)), [0.3015, 0]);
  assert.deepEqual(evalAnswer('e^(iπ/2)').map((x) => +x.toFixed(6)), [0, 1]);
  for (const bad of ['alert(1)', 'constructor', '1+', '']) assert.equal(evalAnswer(bad), null, bad);
  assert.equal(checkAnswer({ type: 'num', ans: [0.302], tol: 0.003 }, '1/sqrt(11)').ok, true);
  assert.equal(checkAnswer({ type: 'num', ans: [0.302], tol: 0.003 }, '0.31').ok, false);
  assert.equal(checkAnswer({ type: 'num', ans: [5], tol: 0.01 }, '5+2i').why, 'complex');
  assert.equal(checkAnswer({ type: 'num', ans: [-60], tol: 1, deg: true }, '300').ok, true, 'an angle may be a full turn away');
  assert.equal(checkAnswer({ type: 'num', cx: true, ans: [[0.1, 0.7]], tol: 0.002 }, '(1+7i)/10').ok, true);
  assert.equal(checkAnswer({ type: 'num', ans: [[2, 90]], tol: 0.01 }, '2j').ok, true, 'a phasor typed as a complex number');
  assert.equal(checkAnswer({ type: 'num', polar: true, ans: [[4, -60]], tol: 0.05, atol: 1 }, '4', '300').ok, true);
  assert.equal(checkAnswer({ type: 'num', polar: true, ans: [[4, -60]], tol: 0.05, atol: 1 }, '4', '60').ok, false);
  assert.equal(checkAnswer({ type: 'num', ans: [100], tol: 2 }, '100.9', '', 'prob').ok, false, 'probability: 2% means half a percent');
});

test('the shipped content: every course loads, every question a stage names exists, every answer passes its own check', () => {
  const dir = new URL('../public/learn/', import.meta.url);
  const index = JSON.parse(fs.readFileSync(new URL('index.json', dir)));
  assert.ok(Array.isArray(index.courses)); // the public copy ships none (docs/learn.md)
  for (const c of index.courses) {
    const data = JSON.parse(fs.readFileSync(new URL(`${c.id}.json`, dir)));
    assert.equal(data.sets.length, c.weeks.length);
    const raw = JSON.stringify(data);
    for (const bad of ['<script', 'onclick=', 'onerror=', 'onload=', 'javascript:', '<iframe', '<a ']) assert.ok(!raw.includes(bad), `${c.id}: ${bad}`);
    for (const s of data.sets) {
      for (const b of s.blocks) {
        const ids = new Set(b.qs.map((q) => q.id));
        for (const g of b.stages) for (const id of [...g.qs, ...g.groups.flatMap((x) => x.qs)]) assert.ok(ids.has(id), `${c.id} ${id}`);
      }
      for (const q of [...s.examQs, ...s.hwQs, ...s.blocks.flatMap((b) => b.qs)]) {
        if (q.type === 'mc') { assert.ok(q.opts.some((o) => o.ok), `${c.id} ${q.id} has a right option`); continue; }
        if (q.type !== 'num') continue;
        const a = q.ans[0];
        const raw2 = q.polar ? String(a[0]) : q.cx ? (Array.isArray(a) ? `${a[0]}+(${a[1]})i` : String(a)) : Array.isArray(a) ? `${a[0] * Math.cos(a[1] * Math.PI / 180)}+(${a[0] * Math.sin(a[1] * Math.PI / 180)})j` : String(a);
        assert.ok(checkAnswer(q, raw2, q.polar ? String(a[1]) : '', c.id).ok, `${c.id} ${q.id}`);
      }
    }
  }
});

test('the learn route keeps what the person solved, in their own data', async () => {
  const r = await call('PUT', '/api/learn', { keys: ['prob:s1q1_a', 'prob:Ls1-1'] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.user.learn, { 'prob:s1q1_a': 1, 'prob:Ls1-1': 1 });
  assert.deepEqual((await call('PUT', '/api/learn', { keys: ['prob:Ls1-1'], on: false })).data.user.learn, { 'prob:s1q1_a': 1 });
  for (const bad of [{ keys: ['<x>:1'] }, { keys: [] }, { keys: Array.from({ length: 51 }, (_, i) => `p:q${i}`) }, { k: 'no-colon' }]) assert.equal((await call('PUT', '/api/learn', bad)).status, 400, JSON.stringify(bad).slice(0, 40));
  // A topic remembers its week.
  const cid = (await call('GET', '/api/state')).data.courses[0].id;
  const put = await call('PUT', `/api/progress/${cid}`, { topics: [{ id: 's1t0', t: 'מרחב מדגם', w: 1 }, { id: 'own1', t: 'שלי', w: 'x' }] });
  assert.deepEqual(put.data.user.progress[cid].map((x) => x.w ?? null), [1, null]);
});
