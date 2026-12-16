# Mac app (Moodle+.app)

Back to [main](main.md).

A small native macOS window (Swift + WKWebView, no Xcode project) around the live site
`https://moodle-organizer.vercel.app`. It uses the same account and data as the phone. Open it from Launchpad, Spotlight or the
Dock, and close the window or press ⌘Q to quit.

## Files (`mac/`)
| File | What |
|---|---|
| `App.swift` | The whole app: window, menu, web view, downloads, uploads, dialogs |
| `Info.plist` | Bundle id `app.vercel.moodle-organizer.mac`, name Moodle+ (was מעגל until 2026-11-12; the bundle id and the `Maagal` executable name are unchanged), macOS 13+ |
| `make-icon.swift` | Turns `public/icon-512.png` into a macOS-shaped icon (rounded square, margin, shadow) |
| `make-logo.swift` | Renders `public/logo.svg` (the app mark) to `icon-512/192.png` and `apple-touch-icon.png`; run from the project root before `build.sh` |
| `build.sh` | Compiles a universal binary (arm64 + x86_64), builds the `.icns`, ad-hoc signs, installs to `/Applications/Moodle+.app` and removes an old `מעגל.app` (was `~/Applications` until 2026-11-10) |

Rebuild after changing these files: `mac/build.sh` (add `--no-install` to only build into `mac/build/`). Web changes need **no**
rebuild: the app loads the live site, so a Vercel deploy updates it.

## Download and updates (2026-12-02)
Owner: "add in settings a download link to the Moodle+ app for mac … my friends are still using it from the browser … make
sure it updates as I update the app".
- **Download:** Settings → **Moodle+ ל־Mac** (shown in a Mac browser, not on iPhone/iPad) opens `#/settings?p=mac`: the
  download button (`/download/Moodle-plus-mac.zip`, version, size, minimum macOS from `mac.json`) and six numbered steps,
  each with a drawing of the macOS window it meets (English, as macOS 15/26 shows them; the button to press glows):
  download → drag to **Applications** before the first open (an app opened from Downloads runs translocated and cannot
  update itself) → "Not Opened" → **Done** → System Settings → Privacy & Security → **Open Anyway** → confirm with Touch ID →
  sign in once (the app's login is separate from the browser's). macOS 14 and older: right-click → Open. Owner chose
  2026-12-02 not to pay for notarisation ($99/yr); adding it later changes only `build.sh`.
- **Inside the app** the same row shows the app's version (user agent `MaagalMac/<version> MaagalBuild/<build>`; 1.0 sent
  no build) and its state: מעודכנת / מתעדכנת / עדכון מוכן (+ "הפעלה מחדש עכשיו", via the `moMac` message handler) / for
  1.0, which cannot update itself, "צריך להוריד פעם אחת" with the download button.
- **Updates:** the page updates with every deploy as before. The app itself (`runUpdate` in `App.swift`) reads
  `/download/mac.json` 8 s after launch and every 24 h; for a higher `build` it downloads the zip, checks the SHA-256, unzips
  it next to itself (same volume), checks the bundle id and build, and swaps the bundle (`FileManager.replaceItemAt`). The new
  build runs from the next launch. Files the app downloads itself carry no quarantine flag, so updates never meet
  Gatekeeper. Skipped when translocated or when the folder is not writable. Test without a window:
  `MAAGAL_UPDATE_URL=<manifest> Moodle+.app/Contents/MacOS/Maagal --update-check <path/to/Moodle+.app>` (checked 2026-12-02:
  same build → upToDate; tampered zip → checksum mismatch; another app → refused; newer → installed, signature valid).
- **Releasing a new app version:** bump `CFBundleShortVersionString` and `CFBundleVersion` in `mac/Info.plist` →
  `mac/build.sh --release` (builds, writes `public/download/Moodle-plus-mac.zip` + `mac.json`; does not install) →
  `npm test` (`test/macapp.test.js` checks the manifest against the zip and Info.plist) → deploy. Only needed when `mac/`
  changes. 1.1 (build 2, 2026-12-02) is the first build that updates itself. 1.2 (build 3, 2026-12-09): the window can be dragged by its top (above).

## Behaviour
- **Login** is kept between launches (the app's own persistent cookie store, separate from Safari). You sign in once with the app password.
- **Links** to the app stay in the window. Moodle and other sites (`target=_blank`, `window.open`, the SSO launch page) open in the default browser.
- **Downloads** (the viewer's הורדה, the file links) go to `~/Downloads` with a unique name, and are then shown in Finder.
- **Uploads** (`<input type=file>`) open the standard file picker. JS `alert` and `confirm` become native sheets.
- **"עבור אל" menu:** the tabs with ⌘1–⌘7 (היום, שבוע, מערכת שעות, שיעורי בית, מבחנים, חומרי לימוד, הודעות) and סנכרון עכשיו ⌥⌘R;
  הגדרות… ⌘, in the app menu. They run `location.hash = …` / click the sync button in the page (the page handles the same keys itself).
- **Design:** windows ≥ 900px get the Mac layout "תצפית" (sidebar, panels, Week tab); narrower windows show the phone design. See [ui.md](ui.md).
- **Menus:** an Edit menu so ⌘C/⌘V/⌘A work (e.g. pasting the Moodle token), ⌘R reload, ⌘+ / ⌘− / ⌘0 zoom, ⌃⌘F full screen,
  ⌘W close (closing the last window quits), ⌘M minimise. Window size and position are remembered.
- **Title bar:** transparent, with the page drawn under it. A user script sets the app's `--safe-t` CSS variable (the same one
  the iPhone notch uses) to `28px`, so the top controls sit below the window buttons.
  **Moving the window (1.2, 2026-12-09):** owner: "you can't slide it and move it around with pressing on the top of the
  window". The web view sat under the transparent title bar and took every click, so the window couldn't be dragged.
  `TitleDragStrip` (App.swift) is a transparent native view over the top 28 px (the same band `--safe-t` keeps empty):
  dragging it moves the window (`performDrag`), a double-click follows the system setting (`AppleActionOnDoubleClick`:
  zoom / minimise / nothing). Checked by posting a mouse drag on the built app: the strip moves the window, the page
  below it doesn't.
- **Offline:** a native "אין חיבור לשרת" view with a retry button (↩).
- **Share** in the viewer only appears if WebKit reports `navigator.canShare` for files. Otherwise use download.

## Dev notes
- `MAAGAL_URL=<url>` overrides the start URL. `MAAGAL_DEBUG=1` logs navigation to stderr. Run the binary directly:
  `mac/build/Moodle+.app/Contents/MacOS/Maagal`.
- Plain-`http://` local servers render blank in this wrapper: WebKit commits `about:blank` without a request, even with ATS local
  networking allowed. Test local UI changes in a browser instead. The wrapper is only meant for the HTTPS site.
- `mac/` is excluded from Vercel uploads (`.vercelignore`), and `mac/build/` is ignored.
- Not notarised: built and ad-hoc signed locally, so Gatekeeper doesn't prompt on this Mac. Other Macs install it from Settings
  with the illustrated first-open steps (above).
