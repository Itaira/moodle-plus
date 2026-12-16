# משרות: open jobs for electrical engineers in Israel (added 2026-11-15)

Back to [main](main.md) · the screen it lives on: [career.md](career.md). Code: `lib/jobs/` (server), the block "משרות" in
`public/app.js`, styles next to `.cr-*` in `public/style.css` and `public/mac.css`. Design and plan:
[spec](superpowers/specs/2026-11-15-ee-jobs-design.md) · [plan](superpowers/plans/2026-11-15-ee-jobs.md).

**Status (2026-11-15):** merged to `main` and deployed to production the same day (233 tests passing, checked in a browser
against real scans, reviewed independently and fixed: see "The review" at the end). Right after the deploy the hosted
app served the new tab and its routes. **Not yet confirmed: a scan on the hosted app.** Every scan so far ran from the
owner's Mac; whether each site answers Vercel's addresses, and whether a first scan fits in 300 s there, is still to be
seen (the line under the list says how many sources answered).

## What the owner asked for

"Scrape most job openings for electrical engineers from the internet (several best sources), post them in the Career tab,
group them by company (name and logo), let me search them and categorise them by type (chips, high voltage, RF,
computers…). Keep the current salary board in a tab. Delete old irrelevant offers and scan once a day. Jobs in Israel only,
with data, details and a description on each, with the link." Then: "maximize search and company each as much as possible."

## What it does

Once a day the server reads job openings from employers' own career sites and from techmap, keeps the ones in Israel that
an electrical engineer would apply to, sorts each into fields and a level, and stores one list that everyone using the app
sees. A job that disappears from its source disappears from the list at the next scan.

**The last real scan (2026-11-15):** 1,286 jobs at 148 companies, 79% with their full description. A first scan takes
about 2.5 minutes; later ones about 45 seconds, because descriptions are already stored.

## Sources

Three kinds, in `lib/jobs/sources.js`:

1. **`HAND`: 26 big employers, read from their own career site.** Each line is a reader kind and its address.
2. **techmap** ([github.com/mluggy/techmap](https://github.com/mluggy/techmap), Open Database License): titles and links
   for everyone else. Its rows are dropped for any company we read ourselves.
3. **Generated:** one source for every company techmap knows to be on Comeet, Greenhouse or Lever (about 180). They
   come last, so they are the ones that wait when a scan runs out of time.

| Reader (`lib/jobs/readers/`) | Employers | Kept / listed on 2026-11-15 |
|---|---|---|
| `workday` | NVIDIA, Intel, Marvell, Applied Materials, KLA, Cisco, Medtronic, HP, Motorola Solutions, Philips, Cadence, General Motors, Samsung, Micron, HPE, Lumentum, Abbott, Stryker, Broadcom | NVIDIA 245/399 · Cisco 33/50 · KLA 33/82 · Applied 25/85 · Intel 11/21 · Marvell 10/12 · Medtronic 7/32 · the rest 0–3 each |
| `elbit` | Elbit Systems (the site's own job file) | 151/536 |
| `apple` | Apple (data inside the search page) | 108/151 |
| `amazon` | Amazon, with Annapurna Labs under its own name | 93/172 |
| `lever` | Mobileye (EU instance) + 7 from techmap | Mobileye 86/148 |
| `google` | Google (data inside the results page) | 46/67 |
| `eightfold` | Microsoft | 2/20 |
| `smartrecruiters` | Renesas | 4/4 |
| `comeet` | about 150 companies: SolarEdge, Retym, DriveNets, CEVA, Sony/Altair, Wiliot, NextSilicon, Ceragon… | about 200 jobs |
| `greenhouse` | 27 companies | a handful |
| `techmap` | everyone else: Israel Aerospace Industries (62), Qualcomm (29), Rafael (13), Quantum Machines, Xsight Labs, Nova, Camtek, Tower… | 276 kept of 939 |

"Kept / listed" = jobs that passed the Israel and profession filters, out of what the site listed for Israel.

### What is not read, and why

* **LinkedIn, AllJobs, Drushim, JobMaster:** they forbid automated collection and block it. The screen links to the same
  search on each instead.
* **Rafael, Israel Aerospace Industries:** their sites answer automated requests with a challenge page. Their jobs arrive
  through techmap (title and link, no description).
* **Qualcomm** (its Eightfold site answers "Not authorized"), **Tower, Nova, Hailo, Camtek, Valens** (no readable source
  found in two tries each). Through techmap.
* **Texas Instruments, Dell, onsemi (Oracle), ARM, AMD, MaxLinear (iCIMS), Synopsys (Avature), Israel Electric:** not
  tried yet. Each would need its own reader.
* About 30 of techmap's Comeet / Greenhouse / Lever ids are dead addresses. They fail every scan, quietly: of the
  generated sources the screen only reports one that used to answer. A hand-listed employer is reported whenever it fails.

### Two honest limits

* **techmap jobs have no description** (techmap publishes none) and most of their links go to the posting on LinkedIn.
  The dialog says so and the button reads "למשרה ב־LinkedIn".
* **Elbit's site has no address for a single opening.** The link opens Elbit's jobs page, and the description starts with
  the job number to look for there.

## Deciding what a job is (`lib/jobs/classify.js`, pure)

* **In Israel?** `inIsrael(location)`: the word Israel / ISR, one of about 90 towns and industrial zones in English or
  Hebrew, or any place name written in Hebrew. It also gives the town in Hebrew and the area (צפון, חיפה והסביבה, השרון,
  מרכז, ירושלים, דרום).
* **For an electrical engineer?** `isEE(job)`: the **title** names hardware or electrical work (the field rules below),
  **or** the title is engineering work and the **description asks for an electrical / electronics engineering degree**.
  The second rule lets in software roles that accept an EE degree (they show under תוכנה); it only applies where the
  source's list already carries the description (Amazon, Google, Elbit, Lever, Comeet, Greenhouse). Titles that name
  another profession are always out: sales, marketing, HR, finance, legal, procurement, mechanical, product / program /
  project manager, analyst, site reliability, technical writer, electrician (unless also "engineer").
* **Fields** `fieldsOf(job)`: keyword rules on the title; when the title names none, on the start of the description.
  A job can be in several; the first by a fixed priority (narrow trades first: analog, RF, power, FPGA, verification,
  optics, DSP, embedded, board, chips, architecture, communication, device, systems, software) is its main one.
  The screen shows them in the order of `FIELDS`.
* **Level** `levelOf(job)`: student / intern, junior, senior, manager from title words; otherwise "מנוסה".

Every title that was once judged wrong is a row in `test/jobs-classify.test.js`. **Change a rule there first.**

## The merge rules (`lib/jobs/scan.js`)

* A job seen again keeps its `firstSeen`, its stored description, its posting date and its fuller location.
* A job missing from a source **that answered** is removed.
* A source that fails (error, timeout after 60 s, **lists nothing after listing five or more**, or stops short of the
  total it announced) keeps its previous jobs for up to **3 days**, then they go. One bad day never empties the list.
* **No source is started after 170 s.** The ones left count as failed ("out of time") and keep their jobs. The function
  is stopped at 300 s and a stopped scan saves nothing, so a slow day must still end in a saved list.
* When **no source answers at all**, the list keeps the time of its last real scan.
* techmap rows are dropped for every company whose own source answered now or in the last 3 days, under any of its
  names (`aliases`).
* The same posting from two sources (same company, title and town) is shown once, the one with a description.
* Descriptions that need a request of their own (Workday, Apple, Microsoft, Renesas) are fetched for jobs that passed
  the title filter, newest first, until the time budget (240 s) is spent. What is left is fetched by the next scan, or at
  the moment someone opens that job.
* What a source lists the first time it is read is its **baseline**: those jobs are not marked "חדש".

## Storage, routes, schedule

* **Stored** in the shared scope `store.shared('jobs')` (like the group chat, [social.md](social.md)), as gzipped JSON
  files: `snapshot` (the list: jobs, companies, per-source health), `desc` (descriptions by job id), `lock` (a scan is
  running; expires after 6 minutes). On Neon: rows `mo:shared:jobs:file:<name>`. A read that fails is an error, never
  "nothing stored": a scan that cannot read the last list stops instead of writing a fresh one over it.
* **Routes** (`lib/app.js`, "job openings"):
  `GET /api/jobs` (the list, no descriptions) · `GET /api/jobs/:id` (one job with its description) ·
  `POST /api/jobs/scan` (anyone signed in when the list is older than 6 hours or missing; the owner any time; 409 while a
  scan runs) · `GET /api/cron/jobs` (the daily trigger, `CRON_SECRET`).
* **Schedule:** `vercel.json` → `schedules.jobs-daily`, `0 3 * * *` UTC (shortly after 05:00 in Israel; a Vercel Schedule
  starts within 15 minutes of its time). Until 2026-11-17 it was a Vercel Cron Job at the same hour; why it moved is
  under "Checking that it ran". The function may run 300 s. If the run misses, the first person to open the screen
  after 26 hours triggers a scan.
* **Checking that it ran (2026-11-17).** The owner asked to make sure the daily scan really runs, after the library bot
  turned out to have had no trigger at all. What was checked on the hosted app:
  * the cron is registered (`npx vercel@latest crons list` shows `/api/cron/jobs` `0 3 * * *` next to the Moodle sync);
  * triggered by hand through Vercel's own cron mechanism (`npx vercel@latest crons run /api/cron/jobs`, 00:52), the run
    answered 200 after about a minute and a half, so a whole scan fits in the 300 s the function has;
  * the request log shows only the status (and on the Hobby plan is kept for one hour), so the result line below was
    added, deployed by the owner at 00:58, and the run triggered again: **1,310 jobs, 177 sources answered, 31 failed,
    66 seconds**. That matches the scans from the owner's Mac (1,286 jobs on 2026-11-15; about 30 of techmap's generated
    ids are dead addresses and fail every scan), so the employers' sites do answer Vercel's servers. Which 31 failed is
    not in the log (counts only); a hand-listed employer that fails is named on the screen under the list;
  * **the automatic run could not be confirmed with a Cron Job.** A watch left on this Mac for the night of 2026-11-17
    saw nothing because the Mac slept, and by morning the log of that hour was gone. A cron job on the Hobby plan leaves
    no other trace. So the trigger was moved to a **Vercel Schedule** (`jobs-daily`), like the library bot's: a schedule
    keeps its run history, which can be read on any later day with
    `npx vercel@latest schedules executions list jobs-daily` (time, `scheduled` or manual, succeeded or failed). The
    library schedule had by then fired 17 hours out of 17. `test/jobs-api.test.js` checks that the scan has exactly one
    trigger (a schedule, and no cron job beside it).
  * Deployed by the owner on 2026-11-17 at 14:20: `jobs-daily` is registered and active, and the cron list now holds only
    the Moodle sync. **Still to confirm:** its first `scheduled` run in that history (due 2026-11-18, 05:00–05:15).
  Since that day every background run (`/api/cron/jobs`, `/api/cron/sync`, `/api/cron/library`) writes **one line with its
  result** to the function log, counts only: `[cron/jobs] {"ok":true,"jobs":…,"sourcesOk":…,"sourcesFailed":…,"seconds":…}`.
  To read it: `vercel logs --environment production --no-branch --since 1h --query cron --json` within an hour of the run.
* Requests to job sites carry a plain browser User-Agent and nothing about the person using the app.

## The screen

`#/career` has two tabs, **משרות** (default) and **שכר** ([career.md](career.md)); the choice is remembered on the device.
The tabs sit **beside the title** (in the toolbar on the Mac), so the screen starts with content.

**Layout since the redesign of 2026-11-15** (the owner: "redesign and rework a little the career tab, make it seem
professional"). Three layouts were weighed: a flat job board (loses the grouping by company the owner asked for), a
directory of company tiles (two taps to reach any job), and the one built: an overview on top, then the grouped list.

```
קריירה                         [משרות | שכר]
┌ 1,286 כל המשרות │ 37 חדשות │ 68 סטודנט וג'וניור ┐   the summary: three numbers that are also the quick filters
[🔍 חיפוש משרה, חברה או עיר…]            [סינון]      "סינון" opens רמה and אזור under the row (always open on the Mac)
(הכול 1,286) (● שבבים 391) (● אימות 243) …            field chips, a dot in each field's own colour
1,286 משרות ב־148 חברות               [חברות|רשימה]   the result line and the view switch
┌ [logo] NVIDIA                         245  ↗ ┐
│        אימות · שבבים · לוחות וחומרה           │   what the company is hiring for (its three commonest fields)
│ ● Senior Formal Verification Engineer    חדש │
│   יקנעם · אימות · בכיר · לפני 3 ימים          │
│              כל 245 המשרות                    │
```

* **Summary band** (`jbBandHtml`): all jobs / new (the "חדש" rule) / student and junior. One is always selected
  (`jobsUi.scope`). It is the first thing on the screen because the owner is a student looking for a first job.
* **Search row:** search (job, company, town, field; short words like "rf" must start a word). On the phone the two
  selects (level, area) open under it from "סינון", which shows how many are set; on the Mac they sit in the row, next
  to the band.
* **Field chips** with counts for the current search and filters; each field has one hue (`JB_HUE`), used for the chip's
  dot and for the dot that starts a job row.
* **Result line** and the **view switch**: חברות (company cards, biggest first, four jobs each until opened; with 40
  results or fewer every card is open) or רשימה (one flat list, newest first, each row with the company's logo and name).
* **A job row** is two lines of text, no chips: the title, then town · field · level (when it is not "מנוסה") · how long
  ago it was posted; "חדש" at the end. Titles are wrapped in `<bdi>`, so English titles keep their order but align with
  the Hebrew around them.
* **A job opens in the app's own sheet** (`jobSheet`, `sheetFrame`), like every other detail in the app: a bottom sheet
  on the phone, the **inspector** on the Mac, where the list stays beside it and the open row is marked (at 1400px and
  wider the inspector pushes the list instead of covering it). Facts as rows (company with its logo, location, fields,
  level, posted, source), the apply button, a link to the company's careers page, then the description.
* **Under the list:** the same search on AllJobs, Drushim, LinkedIn and GotFriends; when it was scanned and how many
  sources answered, with the techmap credit (required by its licence); which sources stopped answering; "סריקה עכשיו"
  for the owner.
* Logos: our own copies in `public/logos/<id>.webp` for the hand-listed employers; techmap's GitHub copies for the rest;
  the company's first letter when there is none or it fails to load.
* Descriptions are turned into plain text before they are stored; every string from a job site (titles and company
  names too) is escaped on screen; a link is shown only when it is an http(s) address.
* Checked in a browser on real scan data (2026-11-15): 390px light and dark, 300px (no sideways scroll), the Mac layout
  at 920, 1080 and 1490px, the sheet and the inspector, both views, the filters, an empty result. Not checked: a real
  iPhone, a screen reader.

## Adding an employer

1. Find how its careers page gets its jobs (browser dev tools → network). If it is one of the systems in
   `lib/jobs/readers/`, add one line to `HAND` in `lib/jobs/sources.js`: `id`, `kind`, `company`, `techmap` (techmap's
   spelling, for the logo and for dropping its techmap rows), `site` (the careers page) and the reader's own fields.
   Workday needs the three parts of its address: `host` (`nvidia.wd5`), `tenant`, `wdSite`.
2. A new system needs a reader: `list(source, { fetch, now })` returns
   `{ key, title, location, url, posted, description, level, ref? }` per job; add `detail(source, job, { fetch })` when the
   list has no descriptions. Test it with a recorded answer in `test/jobs-readers.test.js` and register it in
   `readers/index.js`.
3. Run `scripts/refresh-techmap.mjs` to copy its logo.

## Refreshing the techmap map

`lib/jobs/techmap-companies.js` (7,940 companies: logo file, site, hiring-system ids) is generated. To refresh it,
download techmap's `main` archive into an empty folder and run
`node scripts/refresh-techmap.mjs /path/to/techmap-main`, then commit. Only JSON and image files are read from that folder.

## Deploying

1. `npm test && vercel deploy --prod` (run by the owner).
2. Open קריירה once signed in: the first scan starts by itself and takes two to four minutes. Or press "סריקה עכשיו".
3. `CRON_SECRET` is already set (the Moodle sync uses it); the new cron line is picked up by the deploy.

## The review (2026-11-15)

An independent reviewer read the whole branch. No critical findings; eight important ones, all fixed with a test each:
Workday jobs whose link names another country were dropped; a techmap list that failed to load made its jobs look closed;
the scan had no overall deadline; the Hebrew rule for "חשב" also matched "מחשב"; acronyms let other professions in
("SOC Analyst", "Truck Driver"); techmap rows flickered when a company's own source had one bad day; a failed database
read was taken for "nothing stored"; a hand-listed employer that never answered was not reported. Also fixed: the list's
time when nothing answered, and slow or fatal handling of broken markup.

**Known and left as they are:**

* The scan lock is read-then-write, so two requests in the same instant can both scan (cost: one wasted scan).
* A description fetched when a job is opened can be overwritten by a scan that finishes at the same moment (it is
  fetched again next time).
* A source that honestly drops from five or more openings to none is shown as failing until it lists something again.
* When a description cannot be loaded the dialog says the source has none, whatever the reason; and a list left open
  for days is not refreshed until the screen is reopened.
* "Arad", "Nazareth", "Acre" and "Elad" also exist abroad and would count as Israel for a source that does not filter by
  country (the Workday, Amazon, Apple, Google and Microsoft readers do filter).
* "Experienced" in a title counts as senior. Comeet's "updated" time is shown as "פורסם".

## Not done

Saved jobs, alerts for new jobs, a salary hint on a job from the שכר tab, and the employers listed under "not tried yet".
