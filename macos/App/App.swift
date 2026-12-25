// The app: a thing on the desktop that shows what plays (ThreeRT's Widget with the page of page/main.ts in it), and the
// windows around it. What happens is decided in the core (Core.swift, core/app.ts).
import AppKit
import MediaPlayer
import SwiftUI

@main
@MainActor
enum Main {
    static func main() {
        let app = NSApplication.shared, delegate = Program()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}

@MainActor
final class Program: NSObject, NSApplicationDelegate, NSMenuDelegate, NSWindowDelegate {
    private let model = Model.shared, order = MakeOrder()
    private var core: Core!, widget: Widget!, launch: Page.Launch!, strip: Strip!
    private var windows: [String: NSWindow] = [:]
    private var early: [URL] = [], leaving = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = menus()
        do {
            let resources = Files.resources, contract = try Contract(at: resources.appendingPathComponent("stage.host.json"))
            launch = Page.Launch(title: appName, content: PageContent(resources.appendingPathComponent("app", isDirectory: true)) { Files.shared.addressed($0) }, scripts: resources.appendingPathComponent("page", isDirectory: true), contract: contract, host: ["messages": true], diagnostic: Hooks.testing)
            widget = Widget(name: appName, contract: contract, keep: Files.shared.support.appendingPathComponent("place.json"), size: CGSize(width: 960, height: 540), scale: 0.8)
            core = try Core()
        } catch { return stopped(error.localizedDescription) }
        model.core = core
        model.summon = { [weak self] in self?.summon() }
        strip = Strip(widget, model)
        widget.scales = [("Small", 0.6), ("Medium", 0.8), ("Large", 1), ("Extra Large", 1.3)]
        widget.items = { [weak self] in self?.items() ?? [] }
        widget.onMessage = { [weak self] type, m in if type == "host", let v = m["value"] { self?.core.heard(v) } }
        widget.onDrop = { [weak self] urls in self?.model.act("add", ["paths": urls.map(\.path), "play": true]) }
        widget.onFailure = { [weak self] in self?.stopped($0) }
        widget.onHover = { [weak self] in self?.strip.hover($0) }
        widget.onChange = { [weak self] in self?.strip.follow() }
        core.onStage = { [weak self] m in self?.widget.page.post(m) }
        core.onTell = { [weak self] part, value in self?.told(part, value) }
        widget.open(launch)
        core.open()
        remote()
        if !early.isEmpty { model.act("add", ["paths": early.map(\.path), "play": true]); early = [] }
        Checks.start(widget, core, model, strip) { [weak self] name in self?.window(name) }
    }
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { summon(); return false }
    func applicationDidBecomeActive(_ notification: Notification) { if core != nil { model.act("front") } }
    /// Songs dropped on the Dock icon, or opened with this app in the Finder.
    func application(_ app: NSApplication, open urls: [URL]) { let l = urls.filter(\.isFileURL); if core == nil { early += l } else { model.act("add", ["paths": l.map(\.path), "play": true]) } }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }
    /// What waits to be written is written first.
    func applicationShouldTerminate(_ sender: NSApplication) -> NSApplication.TerminateReply {
        guard core != nil, !leaving else { return .terminateNow }
        leaving = true
        model.act("quit")
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { NSApp.reply(toApplicationShouldTerminate: true) }
        return .terminateLater
    }
    func applicationWillTerminate(_ notification: Notification) { widget?.close(); core?.close() }

    private func stopped(_ why: String) {
        NSLog("stopped: %@", why)
        if Hooks.testing { return }
        let alert = NSAlert()
        alert.messageText = "\(appName) stopped"
        alert.informativeText = String(why.prefix(400))
        if core != nil { alert.addButton(withTitle: "Open Again") }
        alert.addButton(withTitle: "Quit")
        NSApp.activate()
        if alert.runModal() == .alertFirstButtonReturn, core != nil { widget.open(launch) } else { leaving = true; NSApp.terminate(nil) }
    }
    private func summon() { if widget?.window.isVisible == false { widget.window.orderFrontRegardless(); widget.looked() } else { widget?.summon() } }

    // ---- What the core tells

    private func told(_ part: String, _ value: String) {
        switch part {
        case "window": if let w = jsonObject(value), let name = w["name"] as? String { window(name, w["about"] as? String) }
        case "widget":
            switch value {
            case "\"pin\"": widget.pin(!widget.pinned)
            case "\"size\"": let l = widget.scales.map(\.value); widget.rescale(l.first { $0 > widget.scale + 0.01 } ?? l[0])
            case "\"close\"": widget.window.orderOut(nil); widget.looked(); strip.settle()
            default: break
            }
        case "shared": model.shared = (jsonObject("{\"v\":\(value)}")?["v"] as? String)
        case "bye": NSApp.reply(toApplicationShouldTerminate: true)
        default:
            let was = model.now
            model.told(part, value)
            if part == "now" {
                playing()
                // (the strip is as wide as what it says)
                if model.now.notice != was.notice || model.now.offer != was.offer || model.now.classic != was.classic || model.now.kind != was.kind || model.now.box != was.box { DispatchQueue.main.async { self.strip.settle() } }
            }
        }
    }

    // ---- Windows

    func window(_ name: String, _ about: String? = nil) {
        switch name {
        case "songs": model.page = .songs; show("library")
        case "themes":
            model.page = model.shelf.collections.first { $0.kind == "mine" && !$0.themes.isEmpty }.map { .collection($0.id) } ?? .collection("examples")
            show("library")
        case "make":
            if let about { order.song = about } else if model.making == nil { order.song = model.now.song }
            show("make")
        default: show(name)
        }
    }
    private func show(_ name: String) {
        let w = windows[name] ?? create(name)
        windows[name] = w
        if Hooks.testing { return w.orderBack(nil) }
        w.makeKeyAndOrderFront(nil)
        NSApp.activate()
    }
    private var heading: String {
        switch model.page {
        case .songs: "Songs"
        case .next: "Up Next"
        case .players: "Players"
        case .collection(let id): model.shelf.collections.first { $0.id == id }?.name ?? "Themes"
        }
    }
    private func create(_ name: String) -> NSWindow {
        let w: NSWindow
        if name == "settings" {
            let tabs = NSTabViewController()
            tabs.tabStyle = .toolbar
            func add(_ title: String, _ icon: String, _ view: some View) {
                let c = NSHostingController(rootView: view.frame(width: 560, height: 520))
                c.title = title
                let i = NSTabViewItem(viewController: c)
                i.label = title; i.image = NSImage(systemSymbolName: icon, accessibilityDescription: title)
                tabs.addTabViewItem(i)
            }
            add("General", "gearshape", GeneralSettings()); add("Matching", "arrow.triangle.branch", MatchingSettings()); add("Making Themes", "hammer", MakingSettings())
            w = NSWindow(contentViewController: tabs)
            w.styleMask = [.titled, .closable]
            w.toolbarStyle = .preference
            w.setContentSize(NSSize(width: 560, height: 520))
        } else {
            let view = name == "library" ? AnyView(LibraryView()) : AnyView(MakeView(order: order)), c = NSHostingController(rootView: view)
            c.sceneBridgingOptions = .all
            w = NSWindow(contentViewController: c)
            w.styleMask = [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView]
            // (from then on the page that shows says what it is called)
            w.title = name == "library" ? heading : "Make a Theme"
            w.toolbarStyle = .unified
            w.setContentSize(name == "library" ? NSSize(width: 1160, height: 680) : NSSize(width: 500, height: 520))
            if name == "library" { w.contentMinSize = NSSize(width: 860, height: 460) }
        }
        w.isReleasedWhenClosed = false
        w.center()
        w.identifier = NSUserInterfaceItemIdentifier(name)
        if !Hooks.testing { w.setFrameAutosaveName(name) }
        w.tabbingMode = .disallowed
        return w
    }

    // ---- The keys on the keyboard and the headphones, and the system's own "now playing"

    private func remote() {
        if Hooks.testing { return }
        let c = MPRemoteCommandCenter.shared()
        func on(_ command: MPRemoteCommand, _ act: @escaping @MainActor (MPRemoteCommandEvent) -> Void) { command.addTarget { e in MainActor.assumeIsolated { act(e) }; return .success } }
        on(c.playCommand) { [model] _ in model.act("resume") }; on(c.pauseCommand) { [model] _ in model.act("pause") }; on(c.togglePlayPauseCommand) { [model] _ in model.act("toggle") }
        on(c.nextTrackCommand) { [model] _ in model.act("next") }; on(c.previousTrackCommand) { [model] _ in model.act("prev") }
        on(c.changePlaybackPositionCommand) { [model] e in if let e = e as? MPChangePlaybackPositionCommandEvent { model.act("seek", ["t": e.positionTime]) } }
    }
    private var artwork: (path: String, art: MPMediaItemArtwork)?
    private func playing() {
        if Hooks.testing { return }
        let n = model.now, center = MPNowPlayingInfoCenter.default()
        var info: [String: Any] = [MPMediaItemPropertyTitle: n.title, MPMediaItemPropertyArtist: n.artist, MPMediaItemPropertyAlbumTitle: n.album, MPMediaItemPropertyPlaybackDuration: n.duration, MPNowPlayingInfoPropertyElapsedPlaybackTime: n.seconds(), MPNowPlayingInfoPropertyPlaybackRate: n.playing ? 1.0 : 0.0]
        if let path = n.cover, artwork?.path != path, let i = model.picture(path) { artwork = (path, MPMediaItemArtwork(boundsSize: i.size) { _ in i }) }
        if let a = artwork, a.path == n.cover { info[MPMediaItemPropertyArtwork] = a.art }
        center.nowPlayingInfo = info
        center.playbackState = n.playing ? .playing : .paused
    }

    // ---- Menus

    private func items() -> [NSMenuItem] {
        let n = model.now
        var l: [NSMenuItem] = [Widget.Item(n.playing ? "Pause" : "Play") { [model] in model.act("toggle") }, Widget.Item("Next") { [model] in model.act("next") }, .separator()]
        if n.kind == "song" {
            if n.suited != nil { l.append(n.classic ? Widget.Item("Put On Its Theme") { [model] in model.act("themed") } : Widget.Item("Play in the Player This Time") { [model] in model.act("classic") }) }
            l.append(Widget.Item(n.made ? "Change This Theme…" : "Make a Theme for This Song…") { [weak self] in self?.window("make", n.song) })
        }
        l += [Widget.Item("Library…") { [weak self] in self?.window("songs") }, Widget.Item("Themes…") { [weak self] in self?.window("themes") }, Widget.Item("Settings…") { [weak self] in self?.window("settings") }]
        return l
    }
    private let sizes = NSMenu(title: "Size"), view = NSMenu(title: "View"), controls = NSMenu(title: "Controls")
    private func menus() -> NSMenu {
        let bar = NSMenu()
        func add(_ menu: NSMenu, _ items: [NSMenuItem]) { items.forEach(menu.addItem); let top = NSMenuItem(); top.submenu = menu; bar.addItem(top) }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ flags: NSEvent.ModifierFlags = .command) -> NSMenuItem { let i = NSMenuItem(title: title, action: action, keyEquivalent: key); i.keyEquivalentModifierMask = flags; return i }
        func own(_ title: String, _ key: String = "", _ flags: NSEvent.ModifierFlags = .command, _ run: @escaping () -> Void) -> NSMenuItem { let i = Widget.Item(title, run); i.keyEquivalent = key; i.keyEquivalentModifierMask = flags; return i }
        let arrow = { (k: Int) in String(UnicodeScalar(UInt16(k))!) }
        add(NSMenu(title: appName), [
            item("About \(appName)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(), own("Settings…", ",") { [weak self] in self?.window("settings") }, .separator(),
            item("Hide \(appName)", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]), item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
            item("Quit \(appName)", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add(NSMenu(title: "File"), [
            own("Add Songs…", "o") { [model] in model.addSongs() }, own("Add a Folder…", "o", [.command, .shift]) { [model] in model.addFolder() }, .separator(),
            own("Add Themes from GitHub…", "g", [.command, .shift]) { [weak self] in self?.window("themes"); self?.model.asks = .collection }, own("Make a Theme for This Song…", "m", [.command, .shift]) { [weak self] in self?.window("make", self?.model.now.song) }, .separator(),
            item("Close Window", #selector(NSWindow.performClose(_:)), "w"),
        ])
        // The text fields' own keys go through this menu.
        add(NSMenu(title: "Edit"), [
            item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        controls.delegate = self
        add(controls, [
            own("Play", "p", .command) { [model] in model.act("toggle") }, own("Next", arrow(NSRightArrowFunctionKey)) { [model] in model.act("next") }, own("Previous", arrow(NSLeftArrowFunctionKey)) { [model] in model.act("prev") }, .separator(),
            own("Louder", arrow(NSUpArrowFunctionKey)) { [model] in model.act("volume", ["value": min(1, model.now.volume + 0.08), "done": true]) }, own("Quieter", arrow(NSDownArrowFunctionKey)) { [model] in model.act("volume", ["value": max(0, model.now.volume - 0.08), "done": true]) }, .separator(),
            own("Shuffle", "s", [.command, .option]) { [model] in model.act("order", ["order": "shuffle"]) }, own("Repeat", "r", [.command, .option]) { [model] in model.act("order", ["order": "repeat"]) },
        ])
        for (i, s) in [("Small", 0.6), ("Medium", 0.8), ("Large", 1), ("Extra Large", 1.3)].enumerated() { sizes.addItem(own(s.0, "\(i + 1)") { [weak self] in self?.widget.rescale(s.1) }) }
        sizes.autoenablesItems = false
        let size = NSMenuItem(title: "Size", action: nil, keyEquivalent: "")
        size.submenu = sizes
        view.delegate = self
        add(view, [size, own("Keep Above Other Windows", "t") { [weak self] in guard let self else { return }; self.widget.pin(!self.widget.pinned) }])
        let window = NSMenu(title: "Window")
        add(window, [own("Player", "0") { [weak self] in self?.summon() }, own("Library", "l") { [weak self] in self?.show("library") }, .separator(), item("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), .separator()])
        NSApp.windowsMenu = window
        return bar
    }
    func menuNeedsUpdate(_ menu: NSMenu) {
        guard widget != nil else { return }
        for (i, k) in [0.6, 0.8, 1, 1.3].enumerated() { sizes.items[i].state = abs(k - widget.scale) < 0.01 ? .on : .off }
        view.items.last?.state = widget.pinned ? .on : .off
        controls.items.first?.title = model.now.playing ? "Pause" : "Play"
        controls.items.first { $0.title == "Shuffle" }?.state = model.now.shuffle ? .on : .off
        if let r = controls.items.last { r.state = model.now.repeat == "off" ? .off : model.now.repeat == "one" ? .mixed : .on; r.title = model.now.repeat == "one" ? "Repeat One" : "Repeat" }
    }
}
