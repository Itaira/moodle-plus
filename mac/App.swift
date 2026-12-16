// Moodle+ for Mac (was "מעגל" until 2026-11-12; internal names such as Maagal / MAAGAL_URL are kept): a small native window around the live app (https://moodle-organizer.vercel.app).
// Same account and data as the phone. Build: mac/build.sh  (see docs/mac-app.md)
import AppKit
import WebKit
import CryptoKit

let appURL = URL(string: ProcessInfo.processInfo.environment["MAAGAL_URL"] ?? "https://moodle-organizer.vercel.app/#/today")!
let appHost = appURL.host ?? ""
let debug = ProcessInfo.processInfo.environment["MAAGAL_DEBUG"] != nil
func log(_ s: String) { if debug { FileHandle.standardError.write((s + "\n").data(using: .utf8)!) } }

// MARK: self-update (owner 2026-12-02: friends download the app from Settings, and it "updates as I update the app").
// The page inside updates with every deploy by itself; this replaces the app around it when a newer build is published.
// `mac/build.sh --release` writes public/download/mac.json + the zip; a deploy publishes them. The app reads the manifest
// at launch and once a day, downloads the zip, checks its SHA-256, unzips it next to itself and swaps the bundle in; the
// new build runs from the next launch (or "הפעלה מחדש" in the page). Files this app downloads carry no quarantine flag,
// so an update never meets Gatekeeper; only the first download from the browser does (the steps in Settings).
let updateManifestURL = URL(string: ProcessInfo.processInfo.environment["MAAGAL_UPDATE_URL"] ?? "https://moodle-organizer.vercel.app/download/mac.json")!
struct UpdateManifest: Decodable { let version: String; let build: Int; let url: String; let sha256: String }
enum UpdateResult { case upToDate, installed(String), skipped(String), failed(String) }
func bundleInfo(_ url: URL, _ key: String) -> String? {
    (NSDictionary(contentsOf: url.appendingPathComponent("Contents/Info.plist")) as? [String: Any])?[key] as? String
}
let ownBuild = Int(Bundle.main.infoDictionary?["CFBundleVersion"] as? String ?? "") ?? 0
let ownVersion = Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "0"

func runUpdate(bundle: URL) async -> UpdateResult {
    let fm = FileManager.default
    // Opened straight from Downloads without moving it: macOS runs a read-only copy ("App Translocation").
    if bundle.path.contains("/AppTranslocation/") { return .skipped("translocated") }
    guard fm.isWritableFile(atPath: bundle.deletingLastPathComponent().path) else { return .skipped("folder not writable") }
    let current = Int(bundleInfo(bundle, "CFBundleVersion") ?? "") ?? 0
    do {
        let (data, resp) = try await URLSession.shared.data(for: URLRequest(url: updateManifestURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20))
        guard (resp as? HTTPURLResponse)?.statusCode == 200 else { return .failed("manifest HTTP \((resp as? HTTPURLResponse)?.statusCode ?? 0)") }
        let m = try JSONDecoder().decode(UpdateManifest.self, from: data)
        if m.build <= current { return .upToDate }
        guard let zipURL = URL(string: m.url, relativeTo: updateManifestURL)?.absoluteURL else { return .failed("bad url") }
        let (tmp, r2) = try await URLSession.shared.download(for: URLRequest(url: zipURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 120))
        defer { try? fm.removeItem(at: tmp) }
        guard (r2 as? HTTPURLResponse)?.statusCode == 200 else { return .failed("zip HTTP \((r2 as? HTTPURLResponse)?.statusCode ?? 0)") }
        let hash = SHA256.hash(data: try Data(contentsOf: tmp)).map { String(format: "%02x", $0) }.joined()
        guard hash == m.sha256.lowercased() else { return .failed("checksum mismatch") }
        // unzip on the same volume as the app, so the swap is a rename
        let work = try fm.url(for: .itemReplacementDirectory, in: .userDomainMask, appropriateFor: bundle, create: true)
        defer { try? fm.removeItem(at: work) }
        let unzip = Process()
        unzip.executableURL = URL(fileURLWithPath: "/usr/bin/ditto")
        unzip.arguments = ["-x", "-k", tmp.path, work.path]
        try unzip.run(); unzip.waitUntilExit()
        guard unzip.terminationStatus == 0 else { return .failed("unzip failed") }
        guard let fresh = try fm.contentsOfDirectory(at: work, includingPropertiesForKeys: nil).first(where: { $0.pathExtension == "app" }) else { return .failed("no app in zip") }
        guard bundleInfo(fresh, "CFBundleIdentifier") == bundleInfo(bundle, "CFBundleIdentifier"),
              Int(bundleInfo(fresh, "CFBundleVersion") ?? "") == m.build else { return .failed("zip is not this app at build \(m.build)") }
        _ = try fm.replaceItemAt(bundle, withItemAt: fresh)
        return .installed(m.version)
    } catch {
        return .failed(error.localizedDescription)
    }
}

// `Maagal --update-check [path/to/Moodle+.app]`: run one update without opening a window (used to test the updater).
if let i = CommandLine.arguments.firstIndex(of: "--update-check") {
    let path = CommandLine.arguments.count > i + 1 ? URL(fileURLWithPath: CommandLine.arguments[i + 1]) : Bundle.main.bundleURL
    let done = DispatchSemaphore(value: 0)
    Task { print("\(await runUpdate(bundle: path))"); done.signal() }
    done.wait()
    exit(0)
}

/// The top 28 px of the window, over the web view (owner 2026-12-09: "you can't slide it and move it around with pressing on
/// the top of the window"). With a transparent title bar the web view sits under it and takes every click, so AppKit never
/// sees a title-bar drag. This strip does: dragging it moves the window, and a double-click acts like a title bar's
/// (System Settings → Desktop & Dock → "Double-click a window's title bar to": zoom, minimise or nothing). The page keeps
/// its controls below this line already (--safe-t: 28px), and the window buttons sit above it, so nothing is covered.
final class TitleDragStrip: NSView {
    static let height: CGFloat = 28
    override var mouseDownCanMoveWindow: Bool { true }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }   // drag a window that isn't in front yet
    override func mouseDown(with e: NSEvent) {
        guard let w = window else { return }
        if e.clickCount == 2 {
            let action = UserDefaults.standard.string(forKey: "AppleActionOnDoubleClick") ?? "Maximize"
            switch action {
            case "Minimize": w.performMiniaturize(nil)
            case "None": break
            default: w.performZoom(nil)
            }
            return
        }
        w.performDrag(with: e)
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var errorView: NSView?
    var updateTimer: Timer?
    var updateReady: String?          // the version swapped in, waiting for the next launch

    func checkForUpdate() {
        Task {
            let r = await runUpdate(bundle: Bundle.main.bundleURL)
            log("update: \(r)")
            if case .installed(let v) = r { await MainActor.run { self.updateReady = v; self.tellPage() } }
        }
    }
    // The page shows the app's version and, after an update, "גרסה חדשה מוכנה · הפעלה מחדש" (Settings → Moodle+ ל־Mac).
    func tellPage() {
        guard let v = updateReady else { return }
        web?.evaluateJavaScript("window.MO_MAC_READY='\(v)';window.dispatchEvent(new Event('mo-mac-update'))", completionHandler: nil)
    }
    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) {
        if m.name == "moMac", (m.body as? String) == "relaunch" { relaunch() }
    }
    func relaunch() {
        let p = Process()
        p.executableURL = URL(fileURLWithPath: "/bin/sh")
        p.arguments = ["-c", "sleep 1; /usr/bin/open \"$0\"", Bundle.main.bundlePath]
        try? p.run()
        NSApp.terminate(nil)
    }

    func applicationDidFinishLaunching(_ note: Notification) {
        buildMenu()

        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = .default()                 // keeps the login cookie between launches
        cfg.preferences.isElementFullscreenEnabled = true
        // the page reads the version from here (Settings → Moodle+ ל־Mac); MaagalBuild since build 2
        cfg.applicationNameForUserAgent = "Version/26.0 Safari/605.1.15 MaagalMac/\(ownVersion) MaagalBuild/\(ownBuild)"
        cfg.userContentController.add(self, name: "moMac")

        // The page draws under the transparent title bar; the app's own safe-area variable keeps its
        // top controls clear of the window buttons (same mechanism as the iPhone notch).
        let css = "html:root{--safe-t:28px}"
        cfg.userContentController.addUserScript(WKUserScript(
            source: "document.documentElement.appendChild(Object.assign(document.createElement('style'),{textContent:'\(css)'}))",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))

        web = WKWebView(frame: .zero, configuration: cfg)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
        web.allowsMagnification = true                      // pinch / ⌘+ ⌘− on a Mac is fine
        web.setValue(false, forKey: "drawsBackground")      // no white flash before the page paints
        web.underPageBackgroundColor = .windowBackgroundColor

        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1180, height: 820),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
                          backing: .buffered, defer: false)
        window.title = "Moodle+"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 380, height: 560)
        window.backgroundColor = .windowBackgroundColor
        // the web view fills the window; the drag strip lies on top of its first 28 px (TitleDragStrip)
        let root = NSView(frame: window.contentRect(forFrameRect: window.frame))
        web.frame = root.bounds; web.autoresizingMask = [.width, .height]
        root.addSubview(web)
        let strip = TitleDragStrip(frame: NSRect(x: 0, y: root.bounds.height - TitleDragStrip.height,
                                                 width: root.bounds.width, height: TitleDragStrip.height))
        strip.autoresizingMask = [.width, .minYMargin]       // stays pinned to the top as the window resizes
        root.addSubview(strip)
        window.contentView = root
        window.center()
        window.setFrameAutosaveName("MaagalMain")           // reopens where you left it
        window.makeKeyAndOrderFront(nil)

        web.load(URLRequest(url: appURL))
        NSApp.activate(ignoringOtherApps: true)

        // updates: shortly after launch, then once a day while it stays open
        DispatchQueue.main.asyncAfter(deadline: .now() + 8) { self.checkForUpdate() }
        updateTimer = Timer.scheduledTimer(withTimeInterval: 24 * 3600, repeats: true) { [weak self] _ in self?.checkForUpdate() }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ app: NSApplication) -> Bool { true }

    // MARK: menu (Edit menu is what makes ⌘C / ⌘V work inside the page)
    func buildMenu() {
        let main = NSMenu()
        func add(_ title: String, _ items: [NSMenuItem]) {
            let top = NSMenuItem(); let m = NSMenu(title: title)
            items.forEach(m.addItem); top.submenu = m; main.addItem(top)
        }
        func item(_ t: String, _ a: Selector?, _ k: String, _ mods: NSEvent.ModifierFlags = .command, target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: t, action: a, keyEquivalent: k); i.keyEquivalentModifierMask = mods; i.target = target; return i
        }
        add("Moodle+", [
            item("הגדרות…", #selector(goTab(_:)), ",", target: self).tagged("settings"),
            .separator(),
            item("הסתרת Moodle+\u{200E}", #selector(NSApplication.hide(_:)), "h"),
            item("הסתרת האחרים", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            .separator(),
            item("יציאה מ־Moodle+\u{200E}", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add("עריכה", [
            item("ביטול", Selector(("undo:")), "z"),
            item("ביצוע מחדש", Selector(("redo:")), "z", [.command, .shift]),
            .separator(),
            item("גזירה", #selector(NSText.cut(_:)), "x"),
            item("העתקה", #selector(NSText.copy(_:)), "c"),
            item("הדבקה", #selector(NSText.paste(_:)), "v"),
            item("בחירת הכול", #selector(NSText.selectAll(_:)), "a"),
        ])
        add("תצוגה", [
            item("טעינה מחדש", #selector(reload), "r", target: self),
            .separator(),
            item("הגדלה", #selector(zoomIn), "+", target: self),
            item("הקטנה", #selector(zoomOut), "-", target: self),
            item("גודל רגיל", #selector(zoomReset), "0", target: self),
            .separator(),
            item("מסך מלא", #selector(NSWindow.toggleFullScreen(_:)), "f", [.command, .control]),
        ])
        // Tabs (same shortcuts the page handles itself; the menu makes them discoverable and reliable).
        add("עבור אל", [
            ("היום", "today"), ("שבוע", "week"), ("מערכת שעות", "timetable"), ("שיעורי בית", "planner"),
            ("מבחנים", "study"), ("חומרי לימוד", "materials"), ("הודעות", "news"),
        ].enumerated().map { i, t in item(t.0, #selector(goTab(_:)), "\(i + 1)", target: self).tagged(t.1) }
          + [.separator(), item("סנכרון עכשיו", #selector(syncNow), "r", [.command, .option], target: self)])
        add("חלון", [
            item("מזעור", #selector(NSWindow.performMiniaturize(_:)), "m"),
            item("סגירה", #selector(NSWindow.performClose(_:)), "w"),
        ])
        NSApp.mainMenu = main
    }
    @objc func reload() { hideError(); if web.url == nil { web.load(URLRequest(url: appURL)) } else { web.reload() } }
    @objc func goTab(_ sender: NSMenuItem) {
        guard let route = sender.representedObject as? String else { return }
        web.evaluateJavaScript("location.hash = '#/\(route)'", completionHandler: nil)
    }
    @objc func syncNow() {
        web.evaluateJavaScript("(document.querySelector('.sb-sbtn') || document.querySelector('[data-action=\"sync\"]'))?.click()", completionHandler: nil)
    }
    @objc func zoomIn() { web.pageZoom = min(web.pageZoom + 0.1, 2) }
    @objc func zoomOut() { web.pageZoom = max(web.pageZoom - 0.1, 0.6) }
    @objc func zoomReset() { web.pageZoom = 1 }

    // MARK: navigation: the app stays in the window; Moodle and other sites open in the browser
    func webView(_ w: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if action.shouldPerformDownload { decisionHandler(.download); return }
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        log("nav \(url.absoluteString) main=\(action.targetFrame?.isMainFrame ?? false)")
        let inApp = ["blob", "data", "about"].contains(url.scheme ?? "") || url.host == appHost
        if inApp || !(action.targetFrame?.isMainFrame ?? true) { decisionHandler(.allow); return }
        NSWorkspace.shared.open(url); decisionHandler(.cancel)
    }
    func webView(_ w: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        log("resp \(response.response.url?.absoluteString ?? "") \(response.response.mimeType ?? "") show=\(response.canShowMIMEType)")
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition") ?? ""
        decisionHandler(!response.canShowMIMEType || disposition.lowercased().hasPrefix("attachment") ? .download : .allow)
    }
    func webView(_ w: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ w: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }

    // target=_blank / window.open
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url {
            if url.host == appHost { w.load(action.request) } else { NSWorkspace.shared.open(url) }
        }
        return nil
    }

    // offline / server unreachable
    func webView(_ w: WKWebView, didFail n: WKNavigation!, withError e: Error) { showError(e) }
    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { showError(e) }
    func webView(_ w: WKWebView, didCommit n: WKNavigation!) { log("commit \(w.url?.absoluteString ?? "")") }
    func webViewWebContentProcessDidTerminate(_ w: WKWebView) { log("content process died") }
    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {
        hideError()
        tellPage()
        if debug { w.evaluateJavaScript("location.href + ' | ' + document.body.innerHTML.length + ' | safe-t=' + getComputedStyle(document.documentElement).getPropertyValue('--safe-t')") { r, e in log("finish \(r ?? "") \(e.map { "\($0)" } ?? "")") } }
    }
    func showError(_ e: Error) {
        let ns = e as NSError
        log("fail \(ns.domain) \(ns.code) \(ns.localizedDescription)")
        if ns.code == NSURLErrorCancelled || (ns.domain == "WebKitErrorDomain" && ns.code == 102) { return } // download hand-off
        hideError()
        let v = NSStackView(); v.orientation = .vertical; v.spacing = 12; v.alignment = .centerX
        let title = NSTextField(labelWithString: "אין חיבור לשרת"); title.font = .systemFont(ofSize: 20, weight: .semibold)
        let body = NSTextField(wrappingLabelWithString: "בדקו את החיבור לאינטרנט ונסו שוב.\n\(ns.localizedDescription)")
        body.alignment = .center; body.textColor = .secondaryLabelColor; body.preferredMaxLayoutWidth = 320
        let btn = NSButton(title: "ניסיון חוזר", target: self, action: #selector(reload)); btn.keyEquivalent = "\r"
        [title, body, btn].forEach(v.addArrangedSubview)
        let holder = NSView(frame: web.bounds); holder.autoresizingMask = [.width, .height]
        holder.wantsLayer = true; holder.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        v.translatesAutoresizingMaskIntoConstraints = false; holder.addSubview(v)
        NSLayoutConstraint.activate([v.centerXAnchor.constraint(equalTo: holder.centerXAnchor), v.centerYAnchor.constraint(equalTo: holder.centerYAnchor)])
        web.addSubview(holder); errorView = holder
    }
    func hideError() { errorView?.removeFromSuperview(); errorView = nil }

    // MARK: file upload (<input type=file>)
    func webView(_ w: WKWebView, runOpenPanelWith p: WKOpenPanelParameters, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = p.allowsMultipleSelection
        panel.canChooseDirectories = false
        panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
    }

    // MARK: JS dialogs
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "אישור")
        a.beginSheetModal(for: window) { _ in completionHandler() }
    }
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "אישור"); a.addButton(withTitle: "ביטול")
        a.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    // MARK: downloads → ~/Downloads, then shown in Finder
    var pending: [ObjectIdentifier: URL] = [:]
    func download(_ d: WKDownload, decideDestinationUsing r: URLResponse, suggestedFilename name: String, completionHandler: @escaping (URL?) -> Void) {
        let dir = FileManager.default.urls(for: .downloadsDirectory, in: .userDomainMask)[0]
        let base = (name as NSString).deletingPathExtension, ext = (name as NSString).pathExtension
        var dest = dir.appendingPathComponent(name), n = 2
        while FileManager.default.fileExists(atPath: dest.path) {
            dest = dir.appendingPathComponent(ext.isEmpty ? "\(base) \(n)" : "\(base) \(n).\(ext)"); n += 1
        }
        pending[ObjectIdentifier(d)] = dest
        completionHandler(dest)
    }
    func downloadDidFinish(_ d: WKDownload) {
        if let url = pending.removeValue(forKey: ObjectIdentifier(d)) { NSWorkspace.shared.activateFileViewerSelecting([url]) }
    }
    func download(_ d: WKDownload, didFailWithError e: Error, resumeData: Data?) {
        pending.removeValue(forKey: ObjectIdentifier(d))
        let a = NSAlert(); a.messageText = "ההורדה נכשלה"; a.informativeText = e.localizedDescription
        a.beginSheetModal(for: window, completionHandler: nil)
    }
}

extension NSMenuItem {
    func tagged(_ value: String) -> NSMenuItem { representedObject = value; return self }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
