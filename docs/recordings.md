# שרת הוידאו: the lecture recordings (Panopto)

Added 2026-12-06 at the owner's request: "add שרת הוידאו of TAU, it's called Panopto, with all of the lecture recordings… integrate it with the sign-in token, or if not just open the link. Put it on the menu on Mac and the circle menu on mobile (not in the first 5 circles)". For everyone. Code: the `הקלטות` block before `QA_ITEMS` in `public/app.js`; styles `.rec-*` in `public/style.css`.

## Where it is

* **Phone:** a **שרת הוידאו** circle under the cards on היום (first named הקלטות; renamed by the owner 2026-12-06), placed after קריירה in `QA_ITEMS`, so the first five defaults (משימה, חדשות, מערכת, ספרייה, התקדמות) stay as they were. People who saved their own circle order get it after קריירה too (that is how `qaAll` places a new circle). It can be hidden or moved in Settings → עיגולים like the others.
* **Mac:** a **שרת הוידאו** row in the sidebar's main list, between הודעות and חברתי (owner 2026-12-06; first it sat in the folding bottom section). No ⌘ number, so ⌘8 stays חברתי; an external-link arrow shows on hover. The sidebar hides every icon's filled part (`.ic-fill`) until its screen is open; this row never is, so `.sb-out .ic-fill` keeps its play triangle showing (`public/mac.css`). It opens Panopto's home in the browser straight away, with no sheet (owner 2026-12-06: "call it שרת הוידאו and make it open the link straight away on mac"). The Mac app sends `target=_blank` links to the default browser.
* The phone's circle opens a sheet (`recSheet`): a primary "כל ההקלטות ב־Panopto" button, then **לפי קורס**, one row per visible course (the course's colour on a play badge, an external-link arrow), then a one-line note on how sign-in works.

## Sign-in: what works, and why not the token

TAU's Panopto (`https://tau.cloud.panopto.eu`) uses Moodle as its sign-in provider, one provider per academic year (`Moodle2026` = 2026/27, served by `moodle2026.tau.ac.il`, which redirects to the same `moodle.tau.ac.il` the app syncs from).

* The app's links are `Login.aspx?instance=Moodle<year>&ReturnUrl=<path>&AllowBounce=true`. With `AllowBounce=true` Panopto answers with a 302 straight to Moodle's Panopto SSO page (`/blocks/panopto/SSO.php`), so there is no provider picker and no Panopto login screen. A browser already signed in to Moodle comes straight back into Panopto, signed in; otherwise Moodle's own login comes first. Checked with curl 2026-12-06: both links reach `SSO.php`, and the callback keeps the `ReturnUrl` (course search included).
* `<year>` is `panoptoYear()`: the calendar year from September on, the year before until then (Panopto's own picker had 2026/27 selected on 2026-12-06). If TAU switches the year later than September, the link signs in to last year's provider for a few weeks; move the cut-off in `panoptoYear`.
* **Not possible with the Moodle token:** the only way to turn the mobile token into a browser session is Moodle's `tool_mobile_get_autologin_key`, which refuses anything but the Moodle app's user agent and ties the key to the IP that asked for it (our server, not the person's browser). It also needs the private token. So the app does not try it.
* Panopto has a REST API, but it needs an API client registered by TAU's Panopto admins; no listing of recordings inside the app.

## Per course

Each course row opens `Sessions/List.aspx?query=<course full name>` through the same sign-in; Panopto turns that into its own search (`#query=…`). Panopto folders for TAU courses are made from the Moodle course, so the name finds the folder and its sessions. Not yet seen with a real signed-in account: if a course name finds nothing, the person still has the main button.
