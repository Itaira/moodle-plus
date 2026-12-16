# חדשות: the daily news digest (added 2026-11-26, for everyone the same day)

Back to [main](main.md) · related: [app polish](app-polish.md), [deploy](deploy.md).

The owner asked for "today's interesting and important engineering, geopolitical, business and tech news from around
the world, summed up and explained, organised, in Hebrew, with pictures", in Today's circle menu where מבחנים was
(מבחנים moved next to סנכרון and משוב). Built on the design of Engineeration's "Signal" section
(`~/claude-projects/engineeration/src/lib/news/`): the code reads public feeds, Claude only chooses and writes, and the
code attaches every link, so the model never writes a URL. Extended with business and world sources, Hebrew, the
article's own text for grounding, and a picture per story.

## How an edition is made (`lib/news.js`)

1. **Feeds** (`FEEDS`, 21, checked by hand 2026-11-26; serious sources only, owner: "not clickbait cheap sites", so
   Interesting Engineering and Electrek were dropped): engineering (IEEE Spectrum, EE Times, Electronics Weekly, Tom's
   Hardware), research (Nature Electronics, MIT News Engineering, ScienceDaily Electronics), tech (MIT Technology
   Review, Ars Technica, The Verge, TechCrunch, BBC Technology), business (BBC Business, NYT Business, CNBC, The
   Economist Finance & economics), world (BBC World, NYT World, DW, The Times of Israel, The Economist International).
   Not usable: The Guardian and The Engineer (403), Al Jazeera (no answer), TechXplore and EurekAlert feeds (404).
   All fetched at once (8 s each, one retry), the last 30 hours (48 if thin; slow feeds reach back their `days`), 8 per
   feed, round robin, up to 130 headlines. Not news is dropped before Claude sees it (`LOW`: deals, discounts, buying
   guides, reviews, rumours and leaks, newsletters, quizzes). RSS and Atom are parsed by hand; only public http(s)
   links kept.
2. **Choose** (Claude call 1): the 21 most important stories of the day, one per event, in order of importance: eight
   engineering, three research (new results in electrical engineering from a journal, university or lab), five tech,
   three business, two world (owner 2026-12-02; was 15: 6 · 1 · 4 · 2 · 2 from 2026-11-26; a thin area gives its places
   to engineering; a typical day's feeds hold ~8 research headlines); serious news only, no
   deals, promotions, reviews, rumours, opinion or clickbait; returns `{ picks: [{ itemId, category }] }`.
3. **Read** each chosen article's page (7 s): its share picture (`og:image`, else the feed's picture; BBC's 240 px
   feed pictures are asked for at 800 px) and its opening paragraphs (up to 2,400 characters). NYT pages answer 403;
   their feed picture and summary are used.
4. **Write** (Claude call 2), in Hebrew, from that text: `title` (≤ 12 words), `summary` (2–3 sentences), `why` (why it
   matters and the background, 1–2 sentences). Only facts from the article; names of people and companies in their
   usual form. Feed and article text is marked as data, never instructions.
5. The code keeps the stories whose ids it gave out, in Claude's order, with the feed's link, source, time and the
   picture.

Claude: `claude-opus-5-5` chooses the stories and (owner 2026-12-05) writes each story's Hebrew headline and summary;
`claude-sonnet-5-5` (`WRITE_MODEL`) writes the longer "למה זה חשוב" part. The two writing calls get the same articles
and run side by side; if the Sonnet call fails, the stories run without "why" (owner 2026-12-02 had moved all the
writing to Sonnet to save money; on 2026-12-05 they wanted Opus quality for what the card shows first). Official SDK `@anthropic-ai/sdk` with
structured outputs (`zodOutputFormat`), effort `medium`, server-side refusal fallback (`fallbacks: "default"`) on both, the
same request shape as Engineeration's `src/lib/ai/claude.ts`. Needs `ANTHROPIC_API_KEY` on the server (set by the owner in
Vercel; never in chat). Each edition keeps `models` and per-call token counts (`usageBy`). Rough cost (measured prompt
sizes 2026-12-02: ~40k characters to choose from 126 headlines, ~30k to write 15 stories): with Opus for both, ~$0.20–0.35
a day; with Sonnet writing, ~$0.15–0.20 a day; at 21 stories ~$0.18–0.26 a day (~$5.5–8 a month). Token caps: 6k to
choose, 20k to write (the SDK refuses a non-streamed request above ~21.3k).

**Repeats are not written again** (owner 2026-12-05: they saw only 1–3 new stories a day yet paid for 21 to be
written). `newsPrevious` in `lib/app.js` hands `buildNews` the stories of the 3 editions before today, each with the
date it first ran (`ranOn`). Their Hebrew headlines go to the choosing step under "Already published", with the rule to
prefer events that are not there. A chosen article whose URL already ran keeps its old title, summary, why and picture:
it is not fetched or sent to Sonnet again, and when every chosen story is a repeat the Sonnet call is skipped. The
edition records how many stories were reused (`reused`, also in the `[news]` log line). Per-call tokens are in `usageBy` (`pick`, `head`,
`why`). Rough cost with the split, for 21 new stories: ~$0.30 a day; with most stories reused, much less.

**Batch (owner 2026-12-05: half the price).** The morning edition is made with the Message Batches API, which bills
every token at 50% and answers later (usually minutes, at most 24 hours). `newsBatchStart` reads the feeds at 05:00 and
hands in the choosing request; each later run of the schedule (every 15 minutes) calls `newsBatchStep` once: still waiting, or the choice is
back (read the new articles, hand in the headline/summary and "why" requests together), or the writing is back (the
edition, marked `batch: true`; `usageBy.*.batch` says which calls were half price). The job waits as JSON in the shared
file `j<YYYYMMDD>`. While it is younger than 2 hours (`NEWS_BATCH_WAIT`), nobody starts a full-price build: the screen
shows "building" over the latest edition (before 06:00 it shows yesterday's anyway). After 2 hours, or when a step
throws, the batch is cancelled and the edition is made at once (`newsBuild`, full price). Batch requests can't carry the
refusal fallback (`fallbacks`), so a request the batch declined, failed or answered badly is asked again at once with
it. Runs that only waited are logged to the console, not the admin log. **One run at a time** (`newsTurn`): on Hobby
each run may come up to 15 minutes late, so two can land seconds apart and would both hand in the same batch; a run
writes a token to `k<YYYYMMDD>`, waits 0.8 s and reads it back, and only the run whose token is still there goes on (a
claim older than 5 minutes is ignored). `test/news-cron.test.js` drives the real route with a stand-in Claude
(`_setNewsClient`): two runs at once, then waiting, writing, done; and a batch that can't be handed in, made at once.
Not yet run against the real API.

**Prompt economy (2026-12-05).** Measured on the stored editions of 2026-12-03..05, Sonnet's writing call took ~16.5k
input and ~6.8k output tokens a day, most of the output being the Hebrew itself. Two cuts: the feed
summary is sent only when the article text does not already start with it (`articleBlock`), which trims both writing
calls; and the "why" call, one or two sentences explaining text it is given, runs at effort `low` (cap 8k). The first is free; the second is a small
trade (less thinking), so compare the first batch editions' "why" lines with earlier ones and go back to `medium` if they
read worse. The headline/summary call stays at `medium` on Opus.

**Order on the screen** (owner 2026-12-05, "newest news on top"): stories new in today's edition come first, then the
ones that already ran (`ranOn`); within each, the article's publication time, newest first. The first card is the large
one. Old editions (without `ranOn`) are simply sorted by time.

## Storage, schedule, API (`lib/app.js`)

* **The news day starts at 06:00 Israel time** (`newsDay`; owner 2026-11-27 at 01:06: opening חדשות after midnight
  made a thin 1 a.m. edition that the 06:15 run then kept). Before 06:00 the screen shows the previous day's edition and
  makes none; an edition made between midnight and 05:00 on its own date counts as missing (`newsStale`), so the
  morning run replaces it.
* One edition per Israeli date, shared by everyone, in the shared scope `news`: file `dYYYYMMDD` (the edition) and
  `mdYYYYMMDD` (tries, lock, last error). At most 4 builds a date; a 4-minute lock so two openings never pay twice; a
  build running in the same instance is shared.
* Vercel Schedule `news-daily`, every 15 minutes from 05:00 to 08:45 Israel time (the Hobby plan allows no less, and its 15-minute jitter may delay each run) (`timezone: Asia/Jerusalem`):
  `GET /api/cron/news` (`CRON_SECRET`) makes the coming day's edition **through the Message Batches API** (below).
* `GET /api/daily-news` (everyone signed in, `labOn`; `LAB_FOR_EVERYONE=0` takes it back to the owner and `PREVIEW_UIDS`): `{ date, configured, edition (today's, else the latest of the last
  4 days), building, failed }`. `POST /api/daily-news/build`: makes today's if missing (waits for it, ~1–2 min).

## The screen (`viewDaily`, `#/daily`, `public/app.js`)

Topic chips (הכול / הנדסה / מחקר / טכנולוגיה / עסקים / גיאופוליטיקה, with counts), the first story as a big lead card, then
cards: picture (16:9, loaded from the source with no referrer; a picture that fails is removed), topic tag, headline,
summary, a tinted "למה זה חשוב" box, source · time and "לכתבה" (opens the source). The Hebrew text is always
right-to-left (`dir="rtl"`), also when it starts with an English name (with `dir="auto"` such a paragraph flipped). Not ready yet: "מכין את החדשות של
היום…" and the screen asks the server to make it; an older edition shows meanwhile. Swipe back from the right edge.

**Mac (2026-12-02, owner: "add the news to the mac version, make it look nice"):** a sidebar link **חדשות** under צ'אט
(`#sbDaily`, ⌘9, for the same people who have the phone's circle, `S.lab`) with a red dot while today's edition is unread
(`newsUnread`, cleared by `newsMarkSeen` → `renderSidebar`). The page (`public/mac.css`, last block) has a reading width
(1120px, centred), the topics as one row of chips (the generic Mac `.pills` rule would stack them), the lead story with its
picture beside the text, and the rest in columns of cards (3 at a normal window) whose source line sits at the card's foot;
cards lift a little on hover.

## Unread: the dot and the icon badge (owner 2026-11-26: "so people come read")

* A red dot on Today's חדשות circle from 06:00 Israel time until today's edition is opened (`newsUnread`). Opening a
  fresh edition marks it read on the account (`settings.newsSeen`), so it clears on every device.
* The app's icon counts unread news (1) plus unread chat (1, from the same signal as the chat tab's dot, `chatHasNew`),
  updated whenever the app redraws its bars. iOS shows a number, not a dot, and lets a Home Screen app set it only while the app runs or as a
  notification arrives. So: the app sets badge 1 / clears it whenever it runs (`syncBadge`, also on going to the
  background), and **חדשות הבוקר**, a new notification kind (`daily`, Settings → התראות, on by default), comes once at
  the first push run after the 07:00 quiet hours end (about 07:30) when today's edition is ready and unread: the lead
  headline, `badge: 1`, which the service worker sets on the icon. Needs notifications turned on. For everyone.

## Tests

`test/news.test.js`: feed parsing (RSS and Atom, entities, the biggest picture, BBC's bigger picture, unsafe links
dropped), the article reader (share picture, opening text without scripts or menus), round robin and old items, a
failing feed, and a whole edition with a stand-in Claude (unknown or repeated ids dropped, Claude's order kept, links
from the feed only, the article's picture first, the request shape), the not-news filter; `test/push.test.js`: the
morning notification (once, after the quiet hours, badge 1, not when read, switched off or yesterday's).

## Not done yet

* No real edition has been made yet (needs the key on the server). Read the first one for quality.
* Pictures are loaded straight from the news sites; if some block that, they could go through the server.
