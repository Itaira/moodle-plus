// חדשות through the morning schedule (lib/app.js /api/cron/news, docs/news.md "Batch"): the real route, a file store,
// feeds and article pages from a stand-in web, and a stand-in Claude with the Message Batches API. No network.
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
process.env.SESSION_SECRET = 'news-cron-test-secret';
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mo-news-cron-'));
process.env.CRON_SECRET = 'news-cron';
process.env.ANTHROPIC_API_KEY = 'test-key-never-sent';

const { handleApi } = await import('../lib/app.js');
const { _setNewsClient, FEEDS } = await import('../lib/news.js');

// The web: every feed has three fresh items with their own links; every article page has a picture and a paragraph.
const realFetch = globalThis.fetch;
const pageCalls = [];
globalThis.fetch = async (url) => {
  const u = String(url);
  const feed = FEEDS.find((f) => f.url === u);
  if (feed) {
    const when = new Date(Date.now() - 3600_000).toUTCString();
    const items = [1, 2, 3].map((i) => `<item><title>${feed.id} story ${i}</title><link>https://news.example.com/${feed.id}/${i}</link><description>Summary ${i}</description><pubDate>${when}</pubDate></item>`);
    return { ok: true, status: 200, text: async () => `<rss><channel>${items.join('')}</channel></rss>` };
  }
  if (u.startsWith('https://news.example.com/')) {
    pageCalls.push(u);
    return { ok: true, status: 200, text: async () => `<html><head><meta property="og:image" content="https://img.example.com/a.jpg"></head><body><p>The article at ${u} says something long enough to count as text.</p></body></html>` };
  }
  return realFetch(url);
};

// Claude: batches end after one look; the choice is the first five headlines.
const handed = [];
const instant = [];
const batches = new Map();
const json = (x) => ({ type: 'succeeded', message: { stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 50 }, content: [{ type: 'text', text: JSON.stringify(x) }] } });
const ids = ['n1', 'n2', 'n3', 'n4', 'n5'];
const answers = {
  pick: () => ({ picks: ids.map((itemId) => ({ itemId, category: 'tech' })) }),
  head: () => ({ stories: ids.map((itemId) => ({ itemId, title: `כותרת ${itemId}`, summary: `מה קרה ב־${itemId}.` })) }),
  why: () => ({ stories: ids.map((itemId) => ({ itemId, why: `למה ${itemId}.` })) }),
};
_setNewsClient({
  beta: { messages: { create: async (req) => { instant.push(req); throw new Error('nothing should be asked at full price'); } } },
  messages: { batches: {
    create: async ({ requests }) => { const id = `b${batches.size + 1}`; handed.push(...requests.map((r) => r.custom_id)); batches.set(id, { requests, looks: 0 }); return { id }; },
    retrieve: async (id) => { const b = batches.get(id); b.looks++; return { id, processing_status: b.looks > 1 ? 'ended' : 'in_progress' }; },
    results: async (id) => (async function* () { for (const r of batches.get(id).requests) yield { custom_id: r.custom_id, result: json(answers[r.custom_id]()) }; })(),
    cancel: async () => ({}),
  } },
});

let app, base;
before(async () => {
  app = http.createServer((req, res) => handleApi(req, res));
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(() => { globalThis.fetch = realFetch; _setNewsClient(null); app.close(); });
const cron = async (secret = 'news-cron') => {
  const res = await realFetch(`${base}/api/cron/news`, { headers: { authorization: `Bearer ${secret}` } });
  return { status: res.status, data: await res.json().catch(() => null) };
};

test('the morning edition through the batch: one run at a time, half price, then done', async () => {
  assert.equal((await cron('wrong')).status, 401);

  // Two runs seconds apart (Hobby jitter): only one hands the batch in.
  const [a, b] = await Promise.all([cron(), cron()]);
  assert.deepEqual([a.data.status, b.data.status].sort(), ['busy', 'started']);
  assert.deepEqual(handed, ['pick'], 'one choosing request, not two');

  assert.equal((await cron()).data.status, 'waiting', 'the batch is still working');
  assert.equal((await cron()).data.status, 'writing', 'the choice is back: the writing is handed in');
  assert.deepEqual(handed, ['pick', 'head', 'why']);
  assert.equal(pageCalls.length, 5, 'the five chosen articles were read');
  assert.equal((await cron()).data.status, 'waiting');
  const done = await cron();
  assert.equal(done.data.status, 'ok');
  assert.equal(done.data.stories, 5);
  assert.equal((await cron()).data.already, true, 'the next runs of the morning do nothing');
  assert.equal(instant.length, 0, 'nothing at full price');

  const dir = path.join(process.env.DATA_DIR);
  const files = fs.readdirSync(dir, { recursive: true }).map(String);
  const edFile = files.find((f) => /(^|\/)d\d{8}$/.test(f));
  assert.ok(edFile, 'the edition is saved');
  const ed = JSON.parse(fs.readFileSync(path.join(dir, edFile), 'utf8'));
  assert.equal(ed.batch, true);
  assert.deepEqual(ed.stories.map((s) => s.title), ids.map((x) => `כותרת ${x}`));
  assert.equal(ed.stories[0].why, 'למה n1.');
  assert.equal(ed.stories[0].image, 'https://img.example.com/a.jpg');
  assert.deepEqual(ed.usageBy.pick, { input: 100, output: 50, batch: true });
  assert.ok(!files.some((f) => /(^|\/)[jk]\d{8}$/.test(f)), 'the job and the run claim are cleared');
});

test('when the batch can\'t be handed in, the edition is made at once (full price, with the refusal fallback)', async () => {
  const dir = process.env.DATA_DIR;
  for (const f of fs.readdirSync(dir, { recursive: true }).map(String)) if (/(^|\/)[dmjk]\d{8}$/.test(f)) fs.rmSync(path.join(dir, f));
  const asked = [];
  _setNewsClient({
    beta: { messages: { create: async (req) => {
      asked.push(req);
      const kind = req.system.includes('editor') ? 'pick' : req.system.includes('give why') ? 'why' : 'head';
      return json(answers[kind]()).message;
    } } },
    messages: { batches: { create: async () => { throw new Error('batches are not enabled for this organization'); } } },
  });
  const r = await cron();
  assert.equal(r.data.status, 'ok');
  assert.equal(r.data.stories, 5);
  assert.equal(asked.length, 3, 'choose, then headline and why');
  assert.ok(asked.every((q) => q.fallbacks === 'default'));
  const ed = JSON.parse(fs.readFileSync(path.join(dir, fs.readdirSync(dir, { recursive: true }).map(String).find((f) => /(^|\/)d\d{8}$/.test(f))), 'utf8'));
  assert.equal(ed.batch, undefined);
});
