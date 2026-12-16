# משרות: live electrical-engineering job openings in Israel (design, 2026-11-15)

Back to [main](../../main.md). Approved by the owner in conversation on 2026-11-15 (the approach and the screen), then widened the
same day: "maximize search and company each as much as possible".

## Intent

The owner is an electrical-engineering student at TAU looking for work. The קריירה screen today only says what roles pay.
They want it to also **find the openings**: every electrical-engineering job in Israel that can be collected, grouped by
company (name and logo), searchable, filterable by field ("chips, high voltage, RF, computers…"), each with its details, a
description and the link to apply. Refreshed about once a day; closed jobs disappear. The salary board stays, as a tab.

## Goals

* As many real, current EE openings in Israel as can be read automatically, from the best sources.
* Big employers are read **from their own career sites** (full description, real posting date, every opening).
* Each job: company, title, location, level, field(s), date, description, link to the original posting.
* Group by company with logo and count. Search. Filter by field, level and area.
* One scan a day on the server; a job that is gone from its source is gone from the app.
* The salary board is unchanged, inside a שכר tab.

## Non-goals

* Applying from inside the app, saved jobs, alerts, CV matching. (Possible later.)
* Jobs outside Israel. Jobs that are plainly not for an engineer (sales, HR, finance, legal, marketing).
* Per-person job data: the list is the same for everyone who uses the app.

## Anti-goals

* **Stale or dead listings.** A closed job that stays on the list is worse than a missing one.
* **Invented content.** No description is ever written by us; if the source gives none, the job says so and links out.
* **Reading sites that forbid or block it** (LinkedIn, AllJobs, Drushim, JobMaster; Rafael and IAI answer automated
  requests with a challenge page). Their searches are offered as links instead.
* A scan that wipes the list because one source had a bad day.

## Constraints

* Node ≥ 18, no new npm dependency (the project has one). Vanilla JS front end, Hebrew RTL, light and dark, phone first.
* Hosted on Vercel Hobby: cron is daily and imprecise; one function (`api/index.js`). Storage is the existing store
  (`FileStore` locally, Neon hosted).
* Production deploys are run by the owner (`! vercel deploy --prod`).
* techmap's data is under the Open Database License: attribution and a link are required wherever it is shown.
* Requests to job sources carry nothing about the user: a generic browser User-Agent, no cookies, no account.

## Approaches considered

1. **techmap only.** One small file a day, 400+ hardware jobs at about 100 companies, logos included. But no description
   text, and most links point at LinkedIn. Fails "details and description on each".
2. **Job boards (AllJobs, Drushim, LinkedIn).** The widest coverage on paper. They forbid automated collection and block
   it; a reader would break weekly and breaks their terms. Rejected.
3. **Company sites directly, techmap as the net (chosen).** Most big employers run their careers page on one of a few
   hiring systems that publish openings as plain data (Workday, Greenhouse, Lever, Comeet, Eightfold, SmartRecruiters) or
   have their own readable endpoint (Amazon, Apple). One small reader per system covers dozens of companies with full
   descriptions. techmap fills in everyone else (title and link), and also tells us which system 180 Israeli companies
   use. The cost: more readers to keep alive, so every source reports its own health and a failure never deletes data.

The owner picked 3, then asked for it to be pushed as wide as possible.

## What was verified on 2026-11-15 (live requests)

| Reader | Companies confirmed answering with Israel jobs |
|---|---|
| Workday | NVIDIA (399), Applied Materials (85), KLA (82), Cisco (40+), Medtronic (32), HP (13), Motorola Solutions (13), Marvell (12), Intel (11+ per site), Philips (9), Abbott (8), Cadence (3), GM (3), Samsung (3), Micron (3), HPE (2), Lumentum (2), Stryker (1) |
| Amazon (`amazon.jobs/en/search.json`) | Amazon / Annapurna Labs (171) |
| Eightfold | Microsoft |
| Lever | Mobileye (EU instance), D-Fend, 5 more from techmap |
| SmartRecruiters | Renesas (4) |
| Comeet (job page embeds its data) | 147 companies listed by techmap: SolarEdge, Wiliot, Retym, NextSilicon, DriveNets, CEVA, Sony/Altair, Lumenis, Pliops… |
| Greenhouse | 27 companies listed by techmap |
| Apple (search page embeds its data) | Apple |
| techmap CSVs | 411 hardware jobs, 97 companies; more EE titles sit in its software, QA and design lists |

**Still to try during the build** (add if they answer, otherwise they arrive through techmap): Google, Qualcomm
(Eightfold, refused the first endpoint), Broadcom and Analog Devices and NXP (Workday, no Israel filter found yet), Texas
Instruments / Dell / onsemi (Oracle), Elbit (own site), Israel Electric, Tower, Nova, Camtek, Valens, Western Digital /
SanDisk, ARM / AMD / MaxLinear (iCIMS), Synopsys (Avature). **Known blocked:** Rafael, IAI, Hailo, SolarEdge's own page
(SolarEdge is read through Comeet).

## The design

### Collecting (server, `lib/jobs/`)

* **`sources.js`**: the list of sources. Each is `{ id, kind, company, site, logo, …reader params }`. Hand-written for the
  big employers; the Comeet / Greenhouse / Lever companies come from `techmap-companies.json`, a small map generated from
  techmap's company files by `scripts/refresh-techmap.mjs` (company name → logo file, website, hiring-system ids).
* **One reader per kind** (`readers/workday.js`, `greenhouse.js`, `lever.js`, `comeet.js`, `eightfold.js`,
  `smartrecruiters.js`, `amazon.js`, `apple.js`, `techmap.js`): `list(source, fetch)` returns raw jobs
  `{ key, title, location, url, posted, description?, employment? }`; readers whose list has no description also expose
  `detail(source, job, fetch)`. Readers take `fetch` as an argument so tests feed them recorded answers.
* **`classify.js`** (pure, the part that decides quality):
  * `inIsrael(location)`: the word Israel / IL, or an Israeli city in English or Hebrew. Also gives the **area**
    (צפון, חיפה, שרון, מרכז, ירושלים, דרום).
  * `isEE(job)`: the title names hardware / electrical work (chip, RTL, analog, RF, FPGA, embedded, firmware, board,
    power, DSP, verification, validation, signal, optics, system engineer, חשמל, אלקטרוניקה, חומרה…), **or** the
    description asks for an electrical / electronics engineering degree. Never if the title is plainly another
    profession. The second rule deliberately lets in software roles that accept an EE degree: they are jobs the owner
    can apply to, and the field filter separates them.
  * `fields(job)`: one or more of שבבים (VLSI), אימות, אנלוגי, RF ואנטנות, הספק ומתח גבוה, Embedded, לוחות וחומרה, FPGA,
    DSP ואלגוריתמים, תקשורת, אופטיקה, ארכיטקטורה ומחשבים, התקנים ותהליך, מערכת ובקרה, תוכנה, אחר. Keyword rules on the
    title first, the description second. The first match in a fixed priority order is the job's main field.
  * `level(job)`: סטודנט / התמחות, ג'וניור, מנוסה, בכיר, ניהול; from title words and, for techmap rows, its level column.
* **`scan.js`**: runs every source (a few at a time, each with its own timeout), then merges with the last snapshot:
  * a job seen again keeps its `firstSeen` and its stored description;
  * a job not seen, from a source that answered, is **removed**;
  * a source that failed keeps its previous jobs for up to 3 days, marked stale in the health report, then they go;
  * techmap rows are dropped for any company that has a working direct source in this scan (no duplicates);
  * descriptions that need a second request are fetched for new jobs only, within a time budget; what does not fit is
    picked up by the next scan, or fetched at the moment someone opens that job.
* **Stored** in the shared scope `store.shared('jobs')` (the same mechanism as the group chat): one gzipped snapshot
  `{ scannedAt, jobs, companies, sources: [{ id, ok, count, error, at }] }` and the descriptions beside it.

### When it runs

* Vercel Cron, daily: `/api/cron/jobs` (same `CRON_SECRET` check as the Moodle sync). `maxDuration` goes up to 300 s.
* If someone opens the screen and the snapshot is older than 26 hours (cron missed, or a local run), the app asks the
  server to scan; a lock and a minimum gap of 6 hours stop it from running twice. The owner gets a "סריקה עכשיו" button.

### API

* `GET /api/jobs` → the list without descriptions: jobs (id, company, title, location, area, level, fields, posted,
  firstSeen, url, source, a 200-character snippet), companies (name, logo, site, count), scan time, source health.
* `GET /api/jobs/:id` → one job with its description (fetched live once if it was not stored yet).
* `POST /api/jobs/scan` → signed-in people only; see above.

### The screen (`#/career`)

```
קריירה
[ משרות ]  [ שכר ]

🔍 חיפוש משרה, חברה או עיר…                     [מיון ▾]
(הכול 1,240) (שבבים 310) (אימות 190) (אנלוגי 85) (RF 60) (הספק 48) (Embedded 150) …
[רמה ▾] [אזור ▾]                    עודכן היום 06:10 · 214 מקורות

┌ [logo] NVIDIA ─────────────────── 212 משרות ▾ ┐
│  Senior ASIC Design Engineer        יקנעם · שבבים · חדש │
│  Analog Layout Engineer             תל אביב · אנלוגי    │
│  … עוד 209                                              │
└─────────────────────────────────────────────────────────┘
┌ [logo] Intel ──────────────────────── 48 משרות ▾ ┐
…
חיפוש גם ב: AllJobs · Drushim · LinkedIn · GotFriends
נתוני חלק מהמשרות: techmap (ODbL)
```

* Two tabs under the title: **משרות** (default) and **שכר** (today's board, moved as is).
* Company cards sorted by number of matching jobs; collapsed to the first few, tap to open. Logo from `public/logos/` for
  the hand-listed employers, from techmap's repository for the rest, a letter tile when there is none.
* A job row: title, city, main field, "חדש" for the first 3 days. It opens the normal dialog: company and logo, all
  locations, level, fields, posted date, the description as plain text (HTML from sources is converted on the server,
  the UI escapes everything), where it came from, and **להגשה באתר החברה** (opens the original posting). No description
  from the source → one line saying so, and the link.
* Search matches title, company, city, field and snippet; typing repaints only the list (as the salary board does).
* Under the list: when it was scanned, how many sources answered and which failed; the outside-search links, filled
  with the current search words; the techmap credit.
* Mac layout: the same screen in the main panel; no sidebar change.

### Errors

* No snapshot yet: an empty state with "סורק משרות בפעם הראשונה…" and the scan started.
* A reader throws or times out: recorded per source, shown in the health line, nothing deleted (see the 3-day rule).
* Every source fails: the old snapshot stays, with its age shown.

### Tests (`node:test`, no network)

`classify` (Israel, EE or not, fields, level; a table of real titles), each reader against a small recorded answer, the
merge rules in `scan` (removed, kept on failure, 3-day expiry, techmap de-duplication, description budget), and the routes
(session required, cron secret, scan lock).

## Calls made by the builder, not by the owner

* Software roles that accept an EE degree are included (as תוכנה). Reason: "maximize".
* Field names and the keyword rules behind them.
* Levels and areas as extra filters.
* Logos partly loaded from techmap's GitHub repository rather than copied (8,000 files).
* Scan time 03:00 UTC; 26-hour staleness; 3-day grace for a failing source.

## Left to the builder

The exact keyword lists, which of the "still to try" employers make it in, concurrency and time-budget numbers, and the
visual details within `docs/ui.md`'s existing language.
