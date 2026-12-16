# Architecture & content (shared by all variations)

Back to [brief](brief.md). Tokens, type and components are per direction; **structure and copy are shared**.
UX lens (ux-psychology, "Dashboard / Data Display"): **chunking**, **spatial memory** (nothing moves between visits),
**satisficing** (one obvious "what now" answer per screen), **recognition over recall** (course name + colour + time always together).

## App name (proposal, user confirms at the variation pick)

"Moodle" can't be the product name (see [compliance](compliance.md)). Working name: **מעגל** ("circuit", and also
"cycle", as in the weekly cycle of the semester): a quiet EE wink that reads as a normal Hebrew word.
Tagline: **הסמסטר שלך, מסודר.** Variations show the name in the header; no logo needed beyond a small mark.

## Screens (sitemap) and navigation

| Screen | Hebrew label | Purpose (one job) |
|---|---|---|
| Today | **היום** | Answer *now / next / due* in 3 seconds |
| Timetable | **מערכת שעות** | The week at a glance: classes with time, lecturer, location (+ optional study sessions) |
| Homework plan | **שיעורי בית** | When to work on what; log progress |
| Study plan | **מבחנים** | Exams, prep progress, spaced study sessions |
| Materials | **חומרי לימוד** | Moodle files + my summaries + my files |
| News | **הודעות** | Lecturer announcements + Moodle notifications |
| Settings | **הגדרות** | Moodle connection, study hours, preferences, theme |

* **Laptop (≥ 900px):** navigation rail on the **right** (RTL start side) with the 5 main screens; header area has
  the app name, sync status, **news bell with unread count**, **theme toggle**, settings.
* **Phone:** **bottom tab bar** with 5 items: היום · מערכת · שיעורי בית · מבחנים · חומרים (44px+ targets, safe-area
  padding). Top bar: app name, news bell (badge), theme toggle, settings.
* Theme toggle cycles **לפי המכשיר → בהיר → כהה** (stored per device in localStorage, applied before first paint to avoid flashing).

## Section order per screen

**היום (Today)**
1. Greeting + Hebrew date ("ערב טוב, איתי" / "יום רביעי, 4 בנובמבר")
2. **Now / Next card** (the satisficing answer): what's happening now or next, its time range, location, lecturer, and "בעוד 25 דק׳"
3. Today's timeline (classes + planned study sessions, in time order, with a "now" marker)
4. Due soon (next 7 days) with plan status
5. Unread news (top 3–5)
6. Small stat row (classes today · study planned today · due this week · next exam in N days); order on phone: 1, 2, 3, 4, 6, 5

**מערכת שעות (Timetable)**: week header with ‹ השבוע › navigation (in RTL "next week" points left), toggle "הצגת זמני לימוד",
"+ הוספת שיעור"; the grid (Sunday column on the right, as in TAU's own timetable); legend; the editable list of weekly classes below.
Phone: grid scrolls sideways inside its card, opening on today; alternative day-list view is welcome if a direction proposes it.

**שיעורי בית**, **מבחנים**, **חומרי לימוד**, **הודעות**, **הגדרות**: same sections as today's app (see `docs/ui.md`), restyled.

## Copy (Hebrew, gender-neutral; no slash forms)

### Global
| Key | Hebrew |
|---|---|
| greeting morning/noon/evening/night | בוקר טוב · צהריים טובים · ערב טוב · לילה טוב |
| sync | סונכרן לפני 5 דק׳ · מסנכרן… · סנכרון עכשיו · נתוני הדגמה |
| theme | לפי המכשיר · בהיר · כהה (button label: "ערכת צבעים") |
| relative time | עכשיו · בעוד 3 דק׳ · בעוד שעה · היום ב־23:59 · מחר ב־18:00 · ביום חמישי ב־12:00 · בעוד 9 ימים · לפני 5 דק׳ · לפני שעתיים · אתמול · לפני 3 ימים |
| weekdays | ראשון · שני · שלישי · רביעי · חמישי · שישי · שבת (short: א׳ ב׳ ג׳ ד׳ ה׳ ו׳ ש׳) |
| buttons | שמירה · ביטול · מחיקה · הוספה · סגירה |
| connection error | לא הצלחנו להתחבר לשרת. אפשר לנסות שוב בעוד רגע. |

### Today
| Key | Hebrew |
|---|---|
| now card labels | עכשיו · הבא בתור · מסתיים בעוד 40 דק׳ · מתחיל בעוד 25 דק׳ · אין עוד שיעורים היום. זמן טוב להתקדם במשימות. |
| section titles | הלו״ז של היום · להגשה בקרוב · הודעות שלא נקראו |
| links | לכל המערכת ← · לכל המשימות ← · לכל ההודעות ← |
| stats | שיעורים היום · לימוד מתוכנן היום · להגשה השבוע · המבחן הבא (בעוד 18 ימים) |
| empty | אין שום דבר מתוכנן להיום. · אין הגשות השבוע. אפשר לנשום. · קראת הכול. |
| warning banner | חלק מהעבודה לא נכנסת לפני המועד. לתכנית ← |

### Timetable
| Key | Hebrew |
|---|---|
| title / nav | מערכת שעות · השבוע · שבוע קודם · שבוע הבא · הצגת זמני לימוד · + הוספת שיעור |
| class types | הרצאה · תרגול · מעבדה · סמינר · אחר |
| legend | השיעורים שלי · מהיומן של Moodle · זמן לימוד מתוכנן |
| list | שיעורים קבועים · יום · שעה · קורס · סוג · מיקום · מרצה · לחיצה על שורה לעריכה |
| form | הוספת שיעור קבוע · עריכת שיעור · קורס · שם · סוג · יום · התחלה · סיום · מיקום (בניין, חדר) · מרצה |
| import | נמצאו 6 שיעורים קבועים ביומן של Moodle. · בדיקה והוספה |

### Homework plan
| Key | Hebrew |
|---|---|
| title / sub | שיעורי בית · מתי לעבוד על מה, בלי לחץ של הרגע האחרון |
| sections | יום אחר יום · מועדי הגשה · להציג גם מה שהושלם · + הוספת משימה |
| kinds | מטלה · בוחן · פעילות · משימה · הכנה למבחן · חזרה שבועית |
| status | בזמן · צפוף · צריך עוד זמן · הוגש · הושלם · עבר המועד |
| controls | צריך [3] שעות · עשיתי [1] שעות · לסיים עד יום ב׳ · סיימתי את זה ✓ · הסתרה |
| warning | אין מספיק זמן פנוי לכל המשימות: “[task]”: בערך 3.5 שעות לא נכנסות לפני המועד. כדאי לפנות זמן או להוריד את ההערכה. |

### Study plan (מבחנים)
| Key | Hebrew |
|---|---|
| title / sub | מבחנים · הכנה שמתפזרת על פני השבועות שלפני כל מבחן |
| exam card | נשארו 18 ימים · התכוננתי 2 מתוך 12 שעות · 14 מפגשי לימוד מתוכננים · התכנית מסתדרת / צפוף / אין מספיק זמן |
| suggestion | ביומן של Moodle מופיע “[name]” ב־[date]. לתכנן לו לימוד? · הוספת מבחן · לא עכשיו |
| sections | מבחנים קרובים · הקורסים השבוע · מפגשי הלימוד הבאים · חזרה שבועית: לכל קורס, בכל שבוע, [0] דקות |

### Materials, News, Settings, Sign-in
| Key | Hebrew |
|---|---|
| materials | חומרי לימוד · חיפוש בכל הקורסים… · מסומנים ★ · מ־Moodle · פתיחת הקורס ↗ · הסיכומים שלי · כתיבה · תצוגה · שומר… · נשמר · הקבצים שלי · העלאה · אפשר לגרור לכאן סיכומים, סריקות או מצגות |
| news | הודעות · הודעות מהמרצים והתראות מ־Moodle · סימון הכול כנקרא · כל הקורסים · הכול · הודעות קורס · התראות · רק שלא נקראו · פתיחה ב־Moodle ↗ · אין כאן הודעות. |
| settings | חיבור ל־Moodle · מחובר · יש בעיה · סנכרון אחרון · ניתוק · סנכרון אוטומטי כל [6] שעות (0 = כבוי) · שם משתמש וסיסמה · כניסה אוניברסיטאית (SSO) / מפתח · כתובת ה־Moodle · מתי אפשר ללמוד? · יום חופש · העדפות תכנון · יומן · השבוע מתחיל ביום · תחילת הסמסטר · סוף הסמסטר · ערכת צבעים · אזור זמן · התנתקות · קורסים · הצגה |
| sign-in | ברוכים השבים · הסיסמה של האפליקציה · כניסה · מתחברים… · הסיסמה לא נכונה |

## Content model

Unchanged (see `docs/ui.md` and `lib/app.js` `publicState()`): courses (with colour), tasks + plan status, plan
sessions, timetable entries (day, start, end, type, location, lecturer), exams, news, notes, uploads, settings.
New client-only setting: theme preference in localStorage (`mo-theme`).

## Compliance features in every variation
RTL with logical properties; both themes pass 4.5:1; visible focus; 44px tap targets on phone; course colour never the
only signal; `prefers-reduced-motion` respected; no Moodle/TAU logos.
