# Design brief: Moodle Organizer redesign

Back to [main](../main.md) · process: building-client-websites skill, adapted for an app redesign
(no marketing hero, no cookie banner; the "homepage + key inner page" become **Today + Timetable**).

## The client in their own words (verbatim)

> "design it in a smart, organized, understandable and comfortable way. I want it to be friendly and easy to use.
> I want light and dark mode toggles. with alittle bit of electric engineering and TAU designs. Also i want it in hebrew."

From the original request:

> "a personal tool the connects to my Moodle account in university and organise everything, show me my courses
> timetable (with time, lecturer and location) make a daily plan of when to do each homework and when are they due,
> and create a study plan based on that, organize summaries and study materials and news alerts in a comfortable way."

**Feeling words:** smart · organized · understandable · comfortable · friendly (+ "easy to use").

## Who it's for

One user: an **electrical-engineering student at Tel Aviv University** (courses this semester: circuits & linear
systems, quantum & solid-state physics, harmonic analysis, complex functions, intro to probability & statistics,
physics lab A1, plus a humanities elective). Uses it **equally on phone and laptop** (installed to the home screen).
Opens it many times a day: "what's now / what's next / what's due".

## Decisions (Discovery, Round B and C)

| Question | Answer |
|---|---|
| Motion & depth | **Calm & refined**: level 2 (soft transitions, micro-feedback, gentle reveals) |
| EE / TAU flavour | **Subtle accents**: TAU blue as the anchor colour, circuit-trace details, resistor-band-inspired course colours, still an everyday app |
| Language | **Hebrew only, RTL** |
| Devices | **Phone and laptop equally** |
| Theme | **Light / dark toggle** (explicit toggle + "follow the system" default) |
| Stack | Keep the existing **vanilla JS + plain CSS, no build step** (my call: it already works locally and on Vercel; Node 22.6 rules out Tailwind 4 anyway). Hebrew web fonts loaded from Google Fonts. |
| Hosting | Existing Vercel project, `moodle-organizer.vercel.app` |

## Scope

* Redesign every screen: Today, Timetable, Homework plan, Study plan, Materials, News, Settings, sign-in.
* Full Hebrew UI copy, RTL layout, Hebrew dates/times (`he-IL`, Sunday-first week, 24h).
* Theme toggle that persists per device.
* Keep all existing behaviour and API; this is a front-end redesign (`public/`).

## Must-haves

* Instantly answers *now / next / due* on open.
* Class blocks show **time, lecturer and location** (original request).
* Comfortable on a phone: big tap targets, readable type, no sideways page scroll.
* Accessible: WCAG 2.2 AA contrast in both themes, keyboard focus, reduced-motion respected.

## Avoid

* Anything that makes it feel busy, technical-for-its-own-sake or "themed" (the EE flavour is a seasoning).
* Using TAU's official logo/wordmark (see [compliance](compliance.md)).
* Generic AI-app tells (see `anti-generic.md`): indigo→pink gradients, emoji-as-icons, Inter/Heebo-everywhere defaults.

## Assumptions (marked)

* *Assumption:* "a little bit of TAU design" = TAU's colour world and its clean academic feel, not its website layout.
* *Assumption:* default theme follows the device until the user flips the toggle.
