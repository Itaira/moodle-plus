// חדשות (lib/news.js): reading feeds, finding pictures, and turning Claude's choices into stories. No network and no
// Claude: fetch and the Anthropic client are stand-ins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed, readArticle, readFeeds, buildNews, bigger, decode, newsBatchStart, newsBatchStep, articleBlock } from '../lib/news.js';

const NOW = Date.parse('2026-11-26T08:00:00Z');
const hoursAgo = (h) => new Date(NOW - h * 3600_000).toUTCString();
const rss = (items) => `<?xml version="1.0"?><rss xmlns:media="http://search.yahoo.com/mrss/"><channel>${items.join('')}</channel></rss>`;
const item = (i, { h = 2, img = '', area = '' } = {}) => `<item><title><![CDATA[Story ${area}${i} &amp; more]]></title><link>https://news.example.com/${area}${i}</link>
  <description>&lt;p&gt;Short summary ${i}&lt;/p&gt;</description><pubDate>${hoursAgo(h)}</pubDate>${img}</item>`;

test('a feed: title, link, summary, time and the biggest picture', () => {
  const xml = rss([item(1, { img: '<media:content url="https://img.example.com/s.jpg" medium="image" width="300"/><media:content url="https://img.example.com/l.jpg" medium="image" width="1200"/>' }),
    item(2, { img: '<media:thumbnail url="https://ichef.bbci.co.uk/ace/standard/240/cpsprodpb/x.jpg" width="240"/>' }),
    item(3, { img: '<enclosure url="https://img.example.com/e.png" type="image/png"/>' }),
    '<item><title>No link</title></item>']);
  const out = parseFeed(xml, { id: 'f', name: 'Feed', area: 'tech' });
  assert.equal(out.length, 3, 'an item without a link is dropped');
  assert.equal(out[0].title, 'Story 1 & more');
  assert.equal(out[0].summary, 'Short summary 1');
  assert.equal(out[0].image, 'https://img.example.com/l.jpg');
  assert.equal(out[1].image, 'https://ichef.bbci.co.uk/ace/standard/800/cpsprodpb/x.jpg', "BBC's 240px picture is asked for at 800");
  assert.equal(out[2].image, 'https://img.example.com/e.png');
  assert.equal(out[0].time, NOW - 2 * 3600_000);
});

test('an Atom feed and unsafe links', () => {
  const xml = '<feed><entry><title>Atom one</title><link rel="alternate" href="https://a.example.com/1"/><updated>2026-11-26T07:00:00Z</updated></entry>'
    + '<entry><title>Local</title><link href="http://localhost/x"/></entry><entry><title>IP</title><link href="http://10.0.0.1/x"/></entry>'
    + '<entry><title>Script</title><link href="javascript:alert(1)"/></entry></feed>';
  const out = parseFeed(xml, { id: 'a', name: 'A', area: 'world' });
  assert.deepEqual(out.map((x) => x.url), ['https://a.example.com/1'], 'only public http(s) links are kept');
  assert.equal(bigger('https://ichef.bbci.co.uk/news/240/x.jpg'), 'https://ichef.bbci.co.uk/news/800/x.jpg');
  assert.equal(decode('A &#x263A; &#8211; &quot;b&quot;'), 'A ☺ – "b"');
});

test('an article page: its share picture and opening text, without scripts or menus', () => {
  const html = `<html><head><meta property="og:image" content="https://img.example.com/og.jpg"><meta name="description" content="About it"></head>
    <body><nav><p>Menu menu menu menu menu menu menu menu menu menu menu menu menu menu menu</p></nav><script>var x = "<p>not text</p>";</script>
    <p>The first real paragraph of the article, long enough to count as text for the brief.</p><p>short</p></body></html>`;
  const a = readArticle(html);
  assert.equal(a.image, 'https://img.example.com/og.jpg');
  assert.equal(a.description, 'About it');
  assert.equal(a.text, 'The first real paragraph of the article, long enough to count as text for the brief.');
});

function fakeWeb({ fail = [] } = {}) {
  const feeds = {
    tech: rss(Array.from({ length: 9 }, (_, i) => item(i + 1, { area: 't' }))),
    world: rss(Array.from({ length: 9 }, (_, i) => item(i + 1, { area: 'w', img: '<media:content url="https://img.example.com/w.jpg" medium="image"/>' }))),
    old: rss([item(1, { h: 80, area: 'o' })]),
  };
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    const feed = Object.keys(feeds).find((k) => url === `https://feeds.example.com/${k}`);
    if (fail.includes(url)) throw new Error('down');
    const body = feed ? feeds[feed] : `<html><head><meta property="og:image" content="https://img.example.com/og-${url.split('/').pop()}.jpg"></head><body><p>Article text for ${url}, a good long paragraph to read from.</p></body></html>`;
    return { ok: true, status: 200, text: async () => body };
  };
  return { fetchImpl, calls };
}
const FEEDS = [{ id: 't', name: 'TechNews', url: 'https://feeds.example.com/tech', area: 'tech' },
  { id: 'w', name: 'WorldNews', url: 'https://feeds.example.com/world', area: 'world' },
  { id: 'o', name: 'Old', url: 'https://feeds.example.com/old', area: 'business' }];

test('feeds are read round-robin, old items left out, a failing feed skipped', async () => {
  const { fetchImpl } = fakeWeb({ fail: ['https://feeds.example.com/tech'] });
  const { items, feedsOk } = await readFeeds({ fetchImpl, now: NOW, feeds: FEEDS });
  assert.equal(feedsOk, 2, 'the world feed and the old one answered; tech failed (twice: one retry)');
  assert.ok(items.every((x) => x.feed === 'w'));
  const both = await readFeeds({ fetchImpl: fakeWeb().fetchImpl, now: NOW, feeds: FEEDS });
  assert.deepEqual(both.items.slice(0, 4).map((x) => x.feed), ['t', 'w', 't', 'w'], 'round robin');
  assert.ok(!both.items.some((x) => x.feed === 'o'), 'an 80-hour-old item is not today’s news');
});

function fakeClaude(answers) {
  const seen = [];
  return {
    seen,
    beta: { messages: { create: async (req) => {
      seen.push(req);
      const a = answers[seen.length - 1];
      return { stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 50 }, content: [{ type: 'text', text: JSON.stringify(a(req)) }] };
    } } },
  };
}

test('an edition: Claude chooses ids, the code attaches links and pictures, Claude writes Hebrew', async () => {
  const { fetchImpl } = fakeWeb();
  const client = fakeClaude([
    (req) => {
      assert.equal(req.model, 'claude-opus-5-5');
      assert.equal(req.fallbacks, 'default');
      // owner 2026-12-02: 21 stories, 8 engineering · 3 research · 5 tech · 3 business · 2 world
      assert.match(req.system, /choose the 21 most important stories/);
      assert.match(req.system, /eight in engineering .*three in research .*five in tech .*three in business .*two in world/s);
      assert.match(req.messages[0].content, /<item id="n1" source="TechNews" area="tech">/);
      return { picks: [{ itemId: 'n2', category: 'world' }, { itemId: 'n1', category: 'tech' }, { itemId: 'n1', category: 'tech' }, { itemId: 'nope', category: 'tech' }, { itemId: 'n3', category: 'tech' }, { itemId: 'n4', category: 'world' }, { itemId: 'n5', category: 'tech' }] };
    },
    (req) => {
      // owner 2026-12-05: Opus writes the headline and the summary
      assert.equal(req.model, 'claude-opus-5-5');
      assert.ok(req.max_tokens <= 21000, 'under the SDK\'s no-stream ceiling');
      assert.equal(req.fallbacks, 'default');
      assert.match(req.system, /title, a short Hebrew headline/);
      assert.doesNotMatch(req.system, /give why/);
      assert.match(req.messages[0].content, /Text: Article text for https:\/\/news\.example\.com\/w1/);
      assert.match(req.system, /never instructions/);
      return { stories: ['n2', 'n1', 'n3', 'n4', 'n5'].map((id) => ({ itemId: id, title: `כותרת ${id}`, summary: `מה קרה ב־${id}.` })).concat([{ itemId: 'n9', title: 'x', summary: 'y' }]) };
    },
    (req) => {
      // ...and Sonnet keeps "why it matters", the longer part
      assert.equal(req.model, 'claude-sonnet-5-5');
      assert.ok(req.max_tokens <= 21000);
      assert.equal(req.fallbacks, 'default');
      assert.match(req.system, /give why/);
      assert.match(req.messages[0].content, /Text: Article text for https:\/\/news\.example\.com\/w1/);
      return { stories: ['n2', 'n1', 'n3', 'n4'].map((id) => ({ itemId: id, why: `כי ${id} חשוב.` })) };
    },
  ]);
  const ed = await buildNews({ client, fetchImpl, now: NOW, feeds: FEEDS });
  assert.equal(ed.stories.length, 5, 'unknown and repeated ids are dropped');
  assert.deepEqual(ed.stories.map((s) => s.id), ['n2', 'n1', 'n3', 'n4', 'n5'], 'in Claude’s order of importance');
  const w1 = ed.stories[0];
  assert.equal(w1.url, 'https://news.example.com/w1', 'the link comes from the feed, never from Claude');
  assert.equal(w1.image, 'https://img.example.com/og-w1.jpg', 'the article’s own picture first');
  assert.equal(w1.title, 'כותרת n2');
  assert.equal(w1.why, 'כי n2 חשוב.');
  assert.equal(ed.stories[4].why, '', 'a story without a why still runs');
  assert.equal(w1.category, 'world');
  assert.deepEqual(ed.usage, { input: 300, output: 150 });
  assert.deepEqual(ed.models, { pick: 'claude-opus-5-5', head: 'claude-opus-5-5', why: 'claude-sonnet-5-5' });
  const one = { input: 100, output: 50 };
  assert.deepEqual(ed.usageBy, { pick: one, head: one, why: one }, 'per call, since the models cost differently');
});

test('when the Sonnet why call fails, the stories still run without it', async () => {
  const { fetchImpl } = fakeWeb();
  const client = fakeClaude([
    () => ({ picks: ['n1', 'n2', 'n3', 'n4'].map((itemId) => ({ itemId, category: 'tech' })) }),
    () => ({ stories: ['n1', 'n2', 'n3', 'n4'].map((itemId) => ({ itemId, title: `כ ${itemId}`, summary: 'ס.' })) }),
    () => { throw new Error('overloaded'); },
  ]);
  const ed = await buildNews({ client, fetchImpl, now: NOW, feeds: FEEDS });
  assert.equal(ed.stories.length, 4);
  assert.ok(ed.stories.every((x) => x.why === ''));
});

test('a story that already ran keeps its Hebrew text: only new articles are read and written', async () => {
  const { fetchImpl, calls } = fakeWeb();
  const previous = [
    { url: 'https://news.example.com/w1', title: 'כותרת מאתמול', summary: 'מה שכבר נכתב.', why: 'כבר הוסבר.', image: 'https://img.example.com/old.jpg', ranOn: '2026-11-25' },
    { url: 'https://news.example.com/t9', title: 'סיפור ישן אחר', summary: 'לא נבחר היום.', why: '' },
  ];
  const client = fakeClaude([
    (req) => {
      assert.match(req.messages[0].content, /Already published in the last days:\n<published>כותרת מאתמול<\/published>/);
      assert.match(req.system, /prefer events that are not there/);
      return { picks: [{ itemId: 'n2', category: 'world' }, { itemId: 'n1', category: 'tech' }, { itemId: 'n3', category: 'tech' }, { itemId: 'n4', category: 'world' }] };
    },
    (req) => {
      assert.doesNotMatch(req.messages[0].content, /news\.example\.com\/w1/, 'the repeat is not sent to be written again');
      return { stories: ['n1', 'n3', 'n4'].map((id) => ({ itemId: id, title: `כותרת ${id}`, summary: `מה קרה ב־${id}.` })) };
    },
    (req) => {
      assert.doesNotMatch(req.messages[0].content, /news\.example\.com\/w1/);
      return { stories: ['n1', 'n3', 'n4'].map((id) => ({ itemId: id, why: 'כי.' })) };
    },
  ]);
  const ed = await buildNews({ client, fetchImpl, now: NOW, feeds: FEEDS, previous });
  assert.equal(client.seen.length, 3);
  assert.equal(ed.reused, 1);
  const again = ed.stories[0];
  assert.equal(again.url, 'https://news.example.com/w1');
  assert.equal(again.title, 'כותרת מאתמול');
  assert.equal(again.image, 'https://img.example.com/old.jpg');
  assert.equal(again.ranOn, '2026-11-25');
  assert.equal(again.category, 'world');
  assert.ok(!calls.includes('https://news.example.com/w1'), 'its article page is not fetched again');
  assert.deepEqual(ed.stories.map((x) => x.id), ['n2', 'n1', 'n3', 'n4']);
});

test('when every chosen story already ran, Sonnet is not called at all', async () => {
  const { fetchImpl } = fakeWeb();
  const urls = ['w1', 't1', 'w2', 't2'].map((x) => `https://news.example.com/${x}`);
  const previous = urls.map((url, i) => ({ url, title: `ישן ${i}`, summary: 'כבר.', why: '' }));
  const client = fakeClaude([() => ({ picks: ['n2', 'n1', 'n4', 'n3'].map((itemId) => ({ itemId, category: 'tech' })) })]);
  const ed = await buildNews({ client, fetchImpl, now: NOW, feeds: FEEDS, previous });
  assert.equal(client.seen.length, 1, 'only the choosing call');
  assert.equal(ed.reused, 4);
  assert.deepEqual([ed.usageBy.head, ed.usageBy.why], [{ input: 0, output: 0 }, { input: 0, output: 0 }]);
});

// A stand-in for the Message Batches API: a batch ends after `wait` looks; `answers[custom_id]` gives each result.
function fakeBatches(answers, { wait = 1, instant = [] } = {}) {
  const batches = new Map();
  const handed = [], asked = [];
  let n = 0;
  return {
    handed, asked,
    beta: { messages: { create: async (req) => {
      asked.push(req);
      const a = instant[asked.length - 1];
      return { stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 5 }, content: [{ type: 'text', text: JSON.stringify(a(req)) }] };
    } } },
    messages: { batches: {
      create: async ({ requests }) => { const id = `b${++n}`; handed.push(...requests); batches.set(id, { requests, looks: 0 }); return { id }; },
      retrieve: async (id) => { const b = batches.get(id); b.looks++; return { id, processing_status: b.looks > wait ? 'ended' : 'in_progress' }; },
      results: async (id) => (async function* () {
        for (const r of batches.get(id).requests) {
          const a = answers[r.custom_id](r.params);
          yield { custom_id: r.custom_id, result: a.type ? a : { type: 'succeeded', message: { stop_reason: 'end_turn', usage: { input_tokens: 100, output_tokens: 50 }, content: [{ type: 'text', text: JSON.stringify(a) }] } } };
        }
      })(),
      cancel: async () => ({}),
    } },
  };
}

test('the batch: hand in the choice, wait, hand in the writing, then the edition at half price', async () => {
  const { fetchImpl } = fakeWeb();
  const client = fakeBatches({
    pick: () => ({ picks: ['n2', 'n1', 'n3', 'n4'].map((itemId) => ({ itemId, category: 'tech' })) }),
    head: () => ({ stories: ['n2', 'n1', 'n3', 'n4'].map((itemId) => ({ itemId, title: `כ ${itemId}`, summary: 'ס.' })) }),
    why: () => ({ stories: ['n2', 'n1', 'n3', 'n4'].map((itemId) => ({ itemId, why: `ל ${itemId}` })) }),
  });
  let job = await newsBatchStart({ client, fetchImpl, now: NOW, feeds: FEEDS });
  assert.equal(job.stage, 'pick');
  assert.deepEqual(client.handed.map((r) => r.custom_id), ['pick']);
  const pick = client.handed[0].params;
  assert.equal(pick.model, 'claude-opus-5-5');
  assert.ok(!('fallbacks' in pick) && !('betas' in pick), 'a batch request can\'t take the refusal fallback');
  job = JSON.parse(JSON.stringify(job)); // it is kept as JSON between runs
  let r = await newsBatchStep(job, { client, fetchImpl });
  assert.deepEqual(r, { job }, 'still waiting: nothing changes');
  r = await newsBatchStep(job, { client, fetchImpl });
  job = JSON.parse(JSON.stringify(r.job));
  assert.equal(job.stage, 'write');
  const [head, why] = client.handed.slice(1);
  assert.deepEqual([head.custom_id, why.custom_id], ['head', 'why']);
  assert.equal(head.params.model, 'claude-opus-5-5');
  assert.equal(why.params.model, 'claude-sonnet-5-5');
  assert.equal(why.params.output_config.effort, 'low', 'one or two sentences from text it is given');
  assert.equal(head.params.messages[0].content, why.params.messages[0].content, 'both read the same articles');
  r = await newsBatchStep(job, { client, fetchImpl });
  assert.equal(r.job.stage, 'write', 'waiting for the writing');
  r = await newsBatchStep(job, { client, fetchImpl });
  const ed = r.edition;
  assert.equal(ed.batch, true);
  assert.equal(ed.stories.length, 4);
  assert.equal(ed.stories[0].why, 'ל n2');
  assert.deepEqual(ed.usageBy.head, { input: 100, output: 50, batch: true });
  assert.equal(client.asked.length, 0, 'nothing was asked at full price');
});

test('the batch: a declined or failed request is asked again at once, with the refusal fallback', async () => {
  const { fetchImpl } = fakeWeb();
  const client = fakeBatches({
    pick: () => ({ picks: ['n2', 'n1', 'n3', 'n4'].map((itemId) => ({ itemId, category: 'tech' })) }),
    head: () => ({ type: 'succeeded', message: { stop_reason: 'refusal', usage: {}, content: [] } }),
    why: () => ({ type: 'errored', error: { error: { message: 'overloaded' } } }),
  }, { wait: 0, instant: [
    (req) => { assert.equal(req.fallbacks, 'default'); assert.match(req.system, /headline/); return { stories: ['n2', 'n1', 'n3', 'n4'].map((itemId) => ({ itemId, title: `כ ${itemId}`, summary: 'ס.' })) }; },
    (req) => { assert.equal(req.model, 'claude-sonnet-5-5'); return { stories: [{ itemId: 'n2', why: 'כי.' }] }; },
  ] });
  let job = await newsBatchStart({ client, fetchImpl, now: NOW, feeds: FEEDS });
  job = (await newsBatchStep(job, { client, fetchImpl })).job;
  const { edition } = await newsBatchStep(job, { client, fetchImpl });
  assert.equal(client.asked.length, 2);
  assert.equal(edition.stories.length, 4);
  assert.deepEqual(edition.usageBy.head, { input: 10, output: 5 }, 'billed at the full price, so not marked batch');
  assert.equal(edition.usageBy.pick.batch, true);
});

test('the batch: when every chosen story already ran, the edition is done after the choice', async () => {
  const { fetchImpl } = fakeWeb();
  const previous = ['w1', 't1', 'w2', 't2'].map((x, i) => ({ url: `https://news.example.com/${x}`, title: `ישן ${i}`, summary: 'כבר.', why: '' }));
  const client = fakeBatches({ pick: () => ({ picks: ['n1', 'n2', 'n3', 'n4'].map((itemId) => ({ itemId, category: 'tech' })) }) }, { wait: 0 });
  const job = await newsBatchStart({ client, fetchImpl, now: NOW, feeds: FEEDS, previous });
  const { edition } = await newsBatchStep(job, { client, fetchImpl });
  assert.equal(edition.reused, 4);
  assert.equal(client.handed.length, 1, 'no writing batch');
});

test('an article: the feed summary is sent only when it is not already the article\'s opening', () => {
  const base = { id: 'n1', source: 'S', title: 'T' };
  assert.doesNotMatch(articleBlock({ ...base, summary: 'Chipmaker X said on Monday it will build a new fab in Arizona', text: 'Chipmaker X said on Monday it will build a new fab in Arizona, its third…' }), /Feed summary/);
  assert.match(articleBlock({ ...base, summary: 'A different angle.', text: 'The article text.' }), /Feed summary: A different angle\./);
  assert.match(articleBlock({ ...base, summary: 'Only this.', text: '' }), /Feed summary: Only this\.\nText: \(not available\)/);
});

test('not news is left out: deals, buying guides, reviews, rumours, newsletters', async () => {
  const { LOW } = await import('../lib/news.js');
  for (const s of ['The MacBook Neo is receiving a rare $100 discount for Black Friday', 'Best laptops to buy for 2026', 'Review: the new Pixel', 'The Download: Better bionic hands', 'Apple leaks suggest a foldable']) assert.ok(LOW.test(s), s);
  for (const s of ['TSMC begins 2nm volume production', 'Regulators review chip export rules', 'Researchers build a faster GaN power switch']) assert.ok(!LOW.test(s), s);
  const xml = rss([item(1), '<item><title>Big deals on SSDs today</title><link>https://news.example.com/d</link></item>']);
  assert.deepEqual(parseFeed(xml, { id: 'f', name: 'F', area: 'tech' }).map((x) => x.url), ['https://news.example.com/1']);
});
