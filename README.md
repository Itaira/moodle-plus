# Moodle+

<p align="center">
  <img src=".github/readme/landing.jpg" alt="The Moodle+ landing page: 'Your semester, made easier' over a satellite view of Tel Aviv" width="100%">
</p>

A study organiser for Tel Aviv University students. It signs in to your Moodle account, pulls in your courses, assignments, announcements and files, and turns them into one plan: what's on today, what to work on this week, and how to split the hours before each exam.

I built it for myself during my Electrical Engineering degree, and opened it up to friends from my degree, each with their own account.

**Live:** [moodle-organizer.vercel.app](https://moodle-organizer.vercel.app) (needs a TAU account; the [landing page](https://moodle-organizer.vercel.app/welcome/) is open to everyone)

<p align="center">
  <img src=".github/readme/landing-story.jpg" alt="Scrolling the landing page: the week drawn as a ring over the campus, then the app rises" width="100%">
</p>

<p align="center">
  <img src=".github/readme/desktop-today.jpg" alt="Moodle+ on a Mac: today's schedule, next class, homework due and exams" width="100%">
</p>

<p align="center">
  <img src=".github/readme/phone-1.jpg" alt="Today, homework plan, weekly timetable and courses on a phone" width="100%">
</p>

<sub>App screenshots use the built-in demo semester; the landing page uses Copernicus Sentinel-2 imagery. The interface is in Hebrew, the language of the university.</sub>

## Why

Moodle has everything a student needs, but it's spread across a dozen courses, each laid out differently. Deadlines live inside assignment pages and announcements are buried in forums. Figuring out how much to study for an exam three weeks away is left to you. Moodle+ reads all of it on a schedule and answers the practical questions: what do I do next, and when.

## What it does

- **Today and Week views.** Classes with room and lecturer, homework due, and a countdown to the next class.
- **Homework planner.** A scheduling engine that spreads each assignment over the free hours before its deadline, around your classes and your own commitments.
- **Exam study plan.** Spreads the preparation hours for each exam over the weeks before it and recalculates when something changes.
- **Timetable and schedule builder.** Build next semester's timetable from the university course catalogue and compare saved versions.
- **Courses.** Every file from every course, the shared degree Google Drive, Zoom links and lecture recordings, plus topic-by-topic progress tracking.
- **News.** Course announcements, Moodle notifications and university Gmail in one feed, with push notifications.
- **Library room booking.** Books study rooms at the engineering library automatically when booking opens on the hour, and can share bookings with friends.
- **Group chat** for everyone using the app, with pictures and voice messages.
- **Claude connector.** Each user gets a private MCP link that lets Claude read their courses, deadlines and files, and edit their weekly timetable.
- **Mac app.** A native window around the hosted site, with a dedicated desktop layout.

<p align="center">
  <img src=".github/readme/phone-2.jpg" alt="News feed, course progress and library room booking" width="100%">
</p>

<p align="center">
  <img src=".github/readme/desktop-week-dark.jpg" alt="Week view in dark mode on a Mac" width="100%">
</p>

## How it works

```
browser (public/)  ──fetch /api/*──▶  server.js (local) │ api/index.js (Vercel)
  app.js: single-page app, hash router       └──▶ lib/app.js   routes, auth, file proxy
                                                    lib/moodle.js    sign-in + sync ──▶ TAU Moodle (mobile web-service API)
                                                    lib/planner.js   scheduling engine (pure functions, heavily tested)
                                                    lib/library.js   study-room booking ──▶ library booking system
                                                    lib/mcp.js       Claude connector (Model Context Protocol)
                                                    lib/store.js     FileStore | NeonStore | RedisStore, scoped per user
```

- **No framework, few dependencies.** The front end is plain JavaScript and CSS. The back end is one request handler that runs unchanged as a local Node server or as a Vercel function.
- **Every API call returns the full computed state**, including a freshly computed plan, so the UI just re-renders. No client-side cache to drift out of sync.
- **Multi-user by construction.** A request handler only receives the signed-in person's own store, so no route can reach anyone else's data.
- **Security.** The Moodle password is never stored. It's exchanged once for a mobile-app token that never reaches the browser. Library passwords are sealed with AES-256-GCM. Sessions are signed HttpOnly cookies, and state-changing requests carry a CSRF header. [docs/security.md](docs/security.md) has the full write-up.
- **Tested against a fake Moodle.** `lib/fakeMoodle.js` mimics the real API in-process, so sync, planning and booking run in CI with no network. 424 tests.

## Tech

Node.js · vanilla JS SPA · Vercel Functions + Queues · Neon Postgres · Web Push · Model Context Protocol (MCP) · Claude API (news digest) · Gmail API (OAuth, read-only)

## Run it locally

```bash
npm install
npm start      # http://localhost:4545 (click "browse demo data" to try it without a Moodle account)
npm test
```

Node 20+. Local data lives in `./data/`. Feature-by-feature documentation starts at [docs/main.md](docs/main.md).

<sub>This repository is a public copy of my private working repository, published as one commit. Friends' names, a friend's study content (the ללמוד courses), real course Zoom links and the class Drive folder were taken out or replaced with placeholders. To use the shared-Drive browser, set `DRIVE_ROOT_ID`.</sub>
