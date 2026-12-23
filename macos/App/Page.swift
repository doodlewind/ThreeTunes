// The running page. The app's page is a three.js page like any other (app/, stage/); ThreeRT's runtime (engine/) runs it
// without a browser and draws it on a CAMetalLayer. Its few HTML elements are drawn by a WKWebView above that, which
// loads nothing. Everything here is on the main thread.
//
//   page → app   {type:"fetch" …}      a file of the app (Folders.swift)
//                {type:"overlay" …}    the HTML that changed
//                {type:"storage" …}    localStorage
//                {type:"mac" …}        this Mac's songs, folder, agents (Services.swift)
//                {type:"panel" …}      where the thing is, size, pin, close (Panel.swift)
import AppKit
import QuartzCore
import WebKit

/// Every page lays out on 960×540 CSS pixels; the panel's size only scales them.
let stageSize = CGSize(width: 960, height: 540)

private let sink: threert_sink = { message, context in
    guard let message, let context else { return }
    let page = Unmanaged<Page>.fromOpaque(context).takeUnretainedValue(), text = String(cString: message)
    MainActor.assumeIsolated { page.message(text) }
}

/// The page's alpha is the desktop's: the runtime sets a layer up for a window full of picture, this one stays clear.
final class ClearMetalLayer: CAMetalLayer {
    override var isOpaque: Bool { get { false } set { super.isOpaque = false } }
}

final class CanvasView: NSView {
    var metal: CAMetalLayer { layer as! CAMetalLayer }
    override init(frame: NSRect) {
        super.init(frame: frame)
        wantsLayer = true
        layerContentsRedrawPolicy = .never
    }
    required init?(coder: NSCoder) { fatalError() }
    override func makeBackingLayer() -> CALayer {
        let layer = ClearMetalLayer()
        layer.isOpaque = false
        layer.backgroundColor = .clear
        layer.contentsGravity = .resize
        return layer
    }
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }
    override var needsPanelToBecomeKey: Bool { false }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
}

/// The HTML above the canvas.
final class HTMLView: WKWebView {
    override func willOpenMenu(_ menu: NSMenu, with event: NSEvent) { menu.removeAllItems() }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }
    /// Files are dropped on the panel's view.
    override func registerForDraggedTypes(_ newTypes: [NSPasteboard.PasteboardType]) {}
    /// A click leaves the keyboard where it is; a text field asks for it (Panel.hit).
    override var needsPanelToBecomeKey: Bool { false }
}

@MainActor
final class Page: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let shared = Page()

    var onFailure: ((String) -> Void)?
    private(set) var failure: String?
    /// The first picture is on the screen.
    private(set) var drawn = false
    private(set) var services = Services()
    /// A text field has the keyboard: keys are WebKit's, input methods included.
    private(set) var typing = false
    private let storage = Storage()
    private weak var panel: Panel?
    private var canvas: CanvasView?, html: HTMLView?, htmlReady = false
    private var link: CADisplayLink?, heart: Timer?, monitor: Any?, observers: [NSObjectProtocol] = []
    private var size = CGSize.zero, running = false, seen = true, ticked: CFTimeInterval = 0
    private var held: Set<String> = []
    private var activity: NSObjectProtocol?
    /// What the page says of itself in a test run (host.ts `tell`).
    private(set) var said: Any?
    private(set) var frames = 0, slowest = 0.0, busy = 0.0

    // ---- Opening and closing

    func open(in panel: Panel) {
        // Again, after it stopped. (The first time songs may be waiting in `services` already: opened with the app.)
        if activity != nil { close() }
        self.panel = panel
        failure = nil; drawn = false; typing = false; seen = true; size = .zero
        let canvas = CanvasView(frame: .zero)
        self.canvas = canvas
        services.reply = { [weak self] event, data in DispatchQueue.main.async { MainActor.assumeIsolated { self?.send(event, data) } } }
        // A thing on the desktop may be there all day: the Mac may sleep, but App Nap must not stop the music.
        activity = ProcessInfo.processInfo.beginActivity(options: [.userInitiatedAllowingIdleSystemSleep, .latencyCritical], reason: "Playing music")
        listen()
        panel.take(canvas) { [weak self] in self?.layout() }
    }

    func close() {
        stop()
        storage.save()
        services.close()
        services = Services()
        observers.forEach(NotificationCenter.default.removeObserver)
        observers = []
        if let monitor { NSEvent.removeMonitor(monitor) }
        monitor = nil
        if let activity { ProcessInfo.processInfo.endActivity(activity) }
        activity = nil
    }
    private func stop() {
        link?.invalidate(); link = nil
        heart?.invalidate(); heart = nil
        if running { threert_stop() }
        running = false
        html?.configuration.userContentController.removeScriptMessageHandler(forName: "trt")
        html?.navigationDelegate = nil
        html?.removeFromSuperview()
        html = nil; htmlReady = false; held = []
    }
    private func fail(_ why: String) {
        guard failure == nil else { return }
        failure = why
        NSLog("%@: %@", appName, why)
        stop()
        panel?.failed()
        // Never from inside a call into the page.
        DispatchQueue.main.async { self.onFailure?(why) }
    }
    @discardableResult
    private func check(_ error: UnsafeMutablePointer<CChar>?) -> Bool {
        guard let error else { return true }
        let why = String(cString: error)
        threert_free(error)
        fail(why)
        return false
    }

    /// The panel has a size, or another one.
    private func layout() {
        guard let canvas, failure == nil else { return }
        html?.frame = canvas.frame
        html?.pageZoom = max(canvas.frame.width, 1) / stageSize.width
        let scale = canvas.window?.backingScaleFactor ?? 2, h = (canvas.bounds.height * scale).rounded(), now = CGSize(width: (h * 16 / 9).rounded(), height: h)
        guard now.height >= 16, now != size else { return }
        size = now
        canvas.metal.contentsScale = scale
        canvas.metal.drawableSize = now
        if running { check(threert_resize(Int32(now.width), Int32(now.height), Float(now.height / stageSize.height))) } else { start(canvas) }
    }

    private func start(_ canvas: CanvasView) {
        do {
            var boot: [String: Any] = [
                "game": try Package.game(), "url": Package.origin.absoluteString, "title": appName, "renderer": "native", "resolution": Int(size.height), "initialHeight": Int(size.height),
                "minNormalHeight": 324, "targetFps": 0, "quality": "", "preset": "original", "tune": "handheld", "benchmark": false, "adaptive": false, "fixed": true, "frameLatency": 2,
                "companion": false, "desktop": "macos", "storage": storage.text, "lang": Locale.preferredLanguages.first ?? "en-US",
                "input": ["capabilities": ["input.pointer", "input.text"], "mode": "keyboard", "scheme": "keyboard"],
            ]
            boot["host"] = ["panel": panel?.state ?? [:], "testing": Hooks.testing] as [String: Any]
            if Hooks.testing { boot["diagnostic"] = true }
            threert_set_sink(sink, Unmanaged.passUnretained(self).toOpaque())
            running = true
            guard check(threert_start(Unmanaged.passUnretained(canvas.metal).toOpaque(), Int32(size.width), Int32(size.height), Float(size.height / stageSize.height), json(boot), try Package.script("runtime.js"))) else { return }
            // host.js is ours (macos/page/host.ts): what this app adds to a page.
            for name in ["host.js", "three.js", "player.js"] { guard check(threert_eval(try Package.script(name), name)) else { return } }
        } catch { return fail(error.localizedDescription) }
        let link = canvas.displayLink(target: self, selector: #selector(tick))
        link.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 120, preferred: 60)
        link.add(to: .main, forMode: .common)
        self.link = link
        // Covered, on another Space or with the display asleep nothing is drawn, but the next song still has to come.
        let heart = Timer(timeInterval: 0.25, repeats: true) { [weak self] _ in MainActor.assumeIsolated { if let self, CACurrentMediaTime() - self.ticked > 0.2 { self.step() } } }
        RunLoop.main.add(heart, forMode: .common)
        self.heart = heart
    }

    @objc private func tick() { if seen { step() } }
    private func step() {
        guard running, failure == nil else { return }
        let begin = CACurrentMediaTime()
        ticked = begin
        panel?.track()
        var presented = false
        guard check(threert_frame(&presented)) else { return }
        frames += 1
        let took = CACurrentMediaTime() - begin
        busy += took
        if drawn { slowest = max(slowest, took) }
        if presented, !drawn { drawn = true; panel?.show() }
    }
    /// Since the last time it was asked (Hooks.swift).
    func pace() -> (frames: Int, busy: Double, slowest: Double) { defer { frames = 0; busy = 0; slowest = 0 }; return (frames, busy, slowest) }

    // ---- To and from the page

    func send(_ event: [String: Any], _ data: Data? = nil) {
        guard running, failure == nil else { return }
        guard let data else { check(threert_event(json(event), nil, 0)); return }
        // An empty body still needs a pointer: NULL means "no body".
        if data.isEmpty { var zero: UInt8 = 0; check(threert_event(json(event), &zero, 0)); return }
        _ = data.withUnsafeBytes { raw in check(threert_event(json(event), raw.bindMemory(to: UInt8.self).baseAddress, data.count)) }
    }

    fileprivate func message(_ text: String) {
        guard let m = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any], let type = m["type"] as? String else { return }
        switch type {
        case "fetch":
            guard let id = m["id"] as? Int, let url = m["url"] as? String else { return }
            let head = m["method"] as? String == "HEAD"
            DispatchQueue.global(qos: .userInitiated).async {
                let found = Package.file(url)
                DispatchQueue.main.async { MainActor.assumeIsolated { self.send(["type": "net", "id": id, "url": url, "status": found == nil ? 404 : 200, "mime": found?.1 ?? "text/plain"], head ? Data() : found?.0 ?? Data()) } }
            }
        case "storage": if let value = m["value"] as? String { storage.set(value) }
        case "error": let why = m["message"] as? String ?? "The page stopped"; DispatchQueue.main.async { MainActor.assumeIsolated { self.fail(why) } }
        case "overlay": DispatchQueue.main.async { MainActor.assumeIsolated { self.overlay(text) } }
        case "mac": DispatchQueue.main.async { MainActor.assumeIsolated { self.services.message(m) } }
        case "panel": DispatchQueue.main.async { MainActor.assumeIsolated { self.panel?.message(m) } }
        case "state": said = m["value"]
        case "diagnostic": if Hooks.testing { NSLog("%@ page: %@", appName, text) }
        default: break
        }
    }

    // ---- The HTML

    private func overlay(_ change: String) {
        guard let canvas, failure == nil else { return }
        if let html {
            // The page tells everything again once the view has asked for it (hud-ready).
            if htmlReady { html.evaluateJavaScript("window.applyHUD(\(change))", completionHandler: nil) }
            return
        }
        guard let hud = try? Package.script("hud.js") else { return fail("hud.js is missing from the app") }
        let config = WKWebViewConfiguration(), content = WKUserContentController()
        config.websiteDataStore = .nonPersistent()
        config.userContentController = content
        content.add(self, name: "trt")
        // hud.js talks to its host on the console.
        content.addUserScript(WKUserScript(source: """
            (()=>{const log=console.log.bind(console);console.log=(m,...r)=>{if(typeof m==='string'&&m.startsWith('TRT:'))webkit.messageHandlers.trt.postMessage(m.slice(4));else log(m,...r)};
            const field=e=>{const t=e.composedPath()[0];return t instanceof Element&&t.matches('textarea,input:not([type=button],[type=checkbox],[type=radio],[type=range],[type=color],[type=submit])')};
            const tell=on=>webkit.messageHandlers.trt.postMessage(JSON.stringify({type:'typing',on}));
            addEventListener('focusin',e=>{if(field(e))tell(true)},true);addEventListener('focusout',e=>{if(field(e))tell(false)},true)})();
            """, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        let html = HTMLView(frame: canvas.frame, configuration: config)
        html.setValue(false, forKey: "drawsBackground")
        html.navigationDelegate = self
        html.allowsMagnification = false
        html.pageZoom = max(canvas.frame.width, 1) / stageSize.width
        canvas.superview?.addSubview(html, positioned: .above, relativeTo: canvas)
        self.html = html
        // Pictures come as data: nothing in this view goes to the network.
        let nonce = UUID().uuidString.replacingOccurrences(of: "-", with: "")
        html.loadHTMLString("""
            <html><head><meta name="viewport" content="width=960,user-scalable=no">
            <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data:; script-src 'nonce-\(nonce)'; base-uri 'none'">
            <style>html,body{margin:0;background:transparent}</style></head><body><script nonce="\(nonce)">\(hud)</script></body></html>
            """, baseURL: nil)
    }
    nonisolated func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        MainActor.assumeIsolated {
            guard webView === html, running else { return }
            htmlReady = true
            send(["type": "hud-ready"])
        }
    }
    /// Its first document is its only one.
    nonisolated func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        MainActor.assumeIsolated { decisionHandler(action.navigationType == .other && !htmlReady ? .allow : .cancel) }
    }
    /// The web view's own process ended (memory pressure): a new one is told everything again.
    nonisolated func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        MainActor.assumeIsolated {
            guard webView === html else { return }
            html?.configuration.userContentController.removeScriptMessageHandler(forName: "trt")
            html?.removeFromSuperview()
            html = nil; htmlReady = false; typing = false
            overlay("{}")
        }
    }
    nonisolated func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        MainActor.assumeIsolated {
            guard let text = message.body as? String, let m = (try? JSONSerialization.jsonObject(with: Data(text.utf8))) as? [String: Any], let type = m["type"] as? String else { return }
            if type == "typing" {
                typing = m["on"] as? Bool ?? false
                guard let html, let window = html.window else { return }
                if typing { if (window.firstResponder as? NSView)?.isDescendant(of: html) != true { window.makeFirstResponder(html) } }
                else if window.isKeyWindow { window.makeFirstResponder(canvas) }
            } else if ["layout", "touch", "form", "hud-ready", "fonts"].contains(type) { send(m) }
        }
    }

    // ---- Keys, the wheel, and whether anybody sees it

    private func listen() {
        monitor = NSEvent.addLocalMonitorForEvents(matching: [.keyDown, .keyUp, .flagsChanged, .scrollWheel]) { [weak self] event in
            MainActor.assumeIsolated { self.map { $0.handle(event) } ?? event }
        }
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: NSWindow.didResignKeyNotification, object: nil, queue: .main) { [weak self] _ in MainActor.assumeIsolated { self?.letGo() } })
        observers.append(center.addObserver(forName: NSWindow.didChangeOcclusionStateNotification, object: nil, queue: .main) { [weak self] note in
            let window = note.object as? NSWindow
            MainActor.assumeIsolated {
                guard let self, let panel = self.panel, window === panel.window else { return }
                // Until it is shown the panel is clear, and still has to draw its first picture.
                self.seen = !panel.shown || panel.window.occlusionState.contains(.visible)
            }
        })
        observers.append(center.addObserver(forName: NSWindow.didChangeBackingPropertiesNotification, object: nil, queue: .main) { [weak self] _ in MainActor.assumeIsolated { self?.layout() } })
    }
    private func letGo() {
        for code in held.sorted() { send(["type": "key", "code": code, "key": Keys.names[code] ?? "", "down": false, "repeat": false, "mods": 0]) }
        held = []
    }
    /// The event, or nil when the page took it.
    private func handle(_ event: NSEvent) -> NSEvent? {
        guard let panel, event.window === panel.window, running, failure == nil, !typing else { return event }
        let mods = Keys.mods(event.modifierFlags)
        switch event.type {
        case .keyDown, .keyUp:
            // ⌘ shortcuts are the menu's.
            if event.modifierFlags.contains(.command) { return event }
            guard let code = Keys.code[event.keyCode] else { return nil }
            let down = event.type == .keyDown
            if down { held.insert(code) } else { held.remove(code) }
            send(["type": "key", "code": code, "key": Keys.key(event), "down": down, "repeat": event.isARepeat, "mods": mods])
            return nil
        case .flagsChanged:
            guard let code = Keys.code[event.keyCode], let flag = Keys.modifier[event.keyCode] else { return event }
            let down = event.modifierFlags.contains(flag)
            guard held.contains(code) != down else { return event }
            if down { held.insert(code) } else { held.remove(code) }
            send(["type": "key", "code": code, "key": Keys.names[code] ?? code, "down": down, "repeat": false, "mods": mods])
            return event
        case .scrollWheel:
            guard let p = canvas?.convert(event.locationInWindow, from: nil), canvas?.bounds.contains(p) == true else { return event }
            let k: CGFloat = event.hasPreciseScrollingDeltas ? 1 : 40
            send(["type": "wheel", "x": p.x / panel.size, "y": p.y / panel.size, "dx": -event.scrollingDeltaX * k, "dy": -event.scrollingDeltaY * k])
            return nil
        default: return event
        }
    }
    /// A press on what is drawn, not on HTML.
    func press(_ phase: String, _ event: NSEvent) {
        guard let canvas, let panel else { return }
        let p = canvas.convert(event.locationInWindow, from: nil)
        send(["type": "touch", "phase": phase, "id": 0, "x": p.x / panel.size, "y": p.y / panel.size, "pointerType": "mouse", "pressure": phase == "up" ? 0 : 0.5])
    }
}
