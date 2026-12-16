# Manual study sessions, planner paused (design, 2026-12-02)

## Intent
The owner: "I don't want an automated planner, put it on pause unless someone chooses to use it", and "let me plan my
sessions manually". Each person places their own study sessions, mainly from **שבוע** on the Mac, by clicking a free
window. The automatic planner stays in the app, but only for someone who turns it on.

## Goals
1. **Planner off by default, per person.** New setting `settings.autoPlan` (default `false`, so it is off for everyone,
   including friends who use it today). Off: `computePlan` returns an empty plan (no sessions, statuses or warnings), so
   היום, שבוע, מערכת, the Claude connector and the "not enough time" banner show no automatic study. On: exactly as today.
   The switch, "תכנון לימוד אוטומטי", sits in הגדרות above the planner's own settings, which show only while it is on.
2. **Click a free window on the Mac שבוע** (the "פנוי" areas, today only from now on). It opens the existing free-time
   panel (`slotSheet`) at the clicked half hour, with a dashed "+ כאן" ghost on the day card, as on the phone.
   The panel gains:
   * **Length:** buttons `30′ 45′ 1:00 1:30 2:00 עד HH:MM`, showing only lengths that fit the window, plus "עד" = the
     end of the window. Default: the session length setting, capped to the window. The ghost follows the choice.
   * **כל שבוע:** a switch, off by default.
   * What to do: a homework, an exam, or "משהו אחר…", as today.
   The same panel serves the phone's tap on מערכת, so the phone gets length and weekly too.
3. **A session placed for a homework or an exam belongs to it.** The own item stores `refId` + `kind`. Its sheet shows
   the homework, and **עשיתי** logs its minutes to that homework or exam (the same API as today's study sessions).
4. **Weekly items.** An own item (`user.dayPlans`) with `weekly: { day, start: "HH:MM", end: "HH:MM", from: "YYYY-MM-DD" }`
   and `skip: ["YYYY-MM-DD"]` repeats on that weekday in Israel wall-clock time (correct over DST changes), with no end
   date. "סיימתי" marks a single week (`doneOn: [dates]`). Deleting asks **רק השבוע** (adds to `skip`) or **כל השבועות**.
   Editing changes every week. Occurrences count as busy wherever own items do (planner when on, free windows, the
   connector).

## Non-goals
* No drag to draw or to move blocks (option B was not chosen).
* No editing a single week of a weekly item ("רק השבוע" exists for delete only).
* The planner's algorithm does not change.

## Anti-goals
* Automatic sessions appearing for someone who never turned the planner on.
* The phone layout changing beyond the extra length / weekly controls in the panel it already has.

## Approaches considered
* Length: **A, click then pick** (chosen, owner) vs B, drag to draw (calendar-like, fiddly for short items, Mac-only).
* Weekly: **a flag on the own item** (chosen, Claude's call: one model, existing edit / delete) vs copying it into every
  week (editing becomes a mess) vs a timetable entry (would show as a class, and belongs to one saved schedule).

## Left to the builder
* Expansion helper on both sides: client in `public/app.js` (local = Israel), server in `lib/app.js` (via `zoned()`),
  with tests on the server one (DST weeks, skip, from).
* Where the switch's off-state explanation goes in הגדרות; the empty-state text on היום when the planner is off.
* Docs: `docs/planner.md` (paused by default), `docs/timetable.md` (panel), `docs/ui.md` (Mac week click).
