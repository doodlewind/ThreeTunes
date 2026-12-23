// The app: one thing on the desktop (Panel.swift) with one page in it (Page.swift). It has no other window. Its name, id
// and version come from threert.json (tools/macos.ts).
import AppKit

let appName = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Player"
let appVersion = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"

struct Failure: LocalizedError {
    let text: String
    init(_ text: String) { self.text = text }
    var errorDescription: String? { text }
}

@main
@MainActor
enum Main {
    static func main() {
        let app = NSApplication.shared, delegate = AppDelegate()
        app.delegate = delegate
        app.setActivationPolicy(.regular)
        withExtendedLifetime(delegate) { app.run() }
    }
}

@MainActor
final class AppDelegate: NSObject, NSApplicationDelegate, NSMenuDelegate {
    private var panel: Panel!
    private let sizes = NSMenu(title: "Size"), view = NSMenu(title: "View")

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.mainMenu = menus()
        panel = Panel()
        Page.shared.onFailure = { [weak self] in self?.failed($0) }
        Page.shared.open(in: panel)
        Hooks.start(panel)
    }
    /// The Dock icon.
    func applicationShouldHandleReopen(_ app: NSApplication, hasVisibleWindows: Bool) -> Bool { panel.summon(); return false }
    func applicationDidBecomeActive(_ notification: Notification) { if panel?.shown == true { panel.summon() } }
    /// Songs dropped on the Dock icon, or opened with this app in the Finder.
    func application(_ app: NSApplication, open urls: [URL]) { Page.shared.services.give(urls.filter(\.isFileURL)) }
    func applicationWillTerminate(_ notification: Notification) { Page.shared.close() }
    func applicationSupportsSecureRestorableState(_ app: NSApplication) -> Bool { true }

    private func failed(_ why: String) {
        if Hooks.testing { return }
        let alert = NSAlert()
        alert.messageText = "\(appName) stopped"
        alert.informativeText = String(why.prefix(400))
        alert.addButton(withTitle: "Open Again")
        alert.addButton(withTitle: "Quit")
        NSApp.activate()
        if alert.runModal() == .alertFirstButtonReturn { Page.shared.open(in: panel) } else { NSApp.terminate(nil) }
    }

    // ---- The menu bar

    private func menus() -> NSMenu {
        let bar = NSMenu()
        func add(_ menu: NSMenu, _ items: [NSMenuItem]) {
            items.forEach(menu.addItem)
            let top = NSMenuItem()
            top.submenu = menu
            bar.addItem(top)
        }
        func item(_ title: String, _ action: Selector?, _ key: String = "", _ flags: NSEvent.ModifierFlags = .command, to target: AnyObject? = nil) -> NSMenuItem {
            let i = NSMenuItem(title: title, action: action, keyEquivalent: key)
            i.keyEquivalentModifierMask = flags
            i.target = target
            return i
        }
        add(NSMenu(title: appName), [
            item("About \(appName)", #selector(NSApplication.orderFrontStandardAboutPanel(_:))), .separator(),
            item("Hide \(appName)", #selector(NSApplication.hide(_:)), "h"), item("Hide Others", #selector(NSApplication.hideOtherApplications(_:)), "h", [.command, .option]),
            item("Show All", #selector(NSApplication.unhideAllApplications(_:))), .separator(),
            item("Quit \(appName)", #selector(NSApplication.terminate(_:)), "q"),
        ])
        add(NSMenu(title: "File"), [
            item("Add Songs…", #selector(addSongs), "o", to: self), item("Show My Themes in the Finder", #selector(showFiles), to: self), .separator(),
            item("Close", #selector(NSApplication.terminate(_:)), "w"),
        ])
        // The text fields' own keys go through this menu.
        add(NSMenu(title: "Edit"), [
            item("Undo", Selector(("undo:")), "z"), item("Redo", Selector(("redo:")), "z", [.command, .shift]), .separator(),
            item("Cut", #selector(NSText.cut(_:)), "x"), item("Copy", #selector(NSText.copy(_:)), "c"), item("Paste", #selector(NSText.paste(_:)), "v"), item("Select All", #selector(NSText.selectAll(_:)), "a"),
        ])
        for (i, s) in Panel.sizes.enumerated() {
            let one = item(s.name, #selector(resize(_:)), "\(i + 1)", to: self)
            one.tag = i
            sizes.addItem(one)
        }
        let size = NSMenuItem(title: "Size", action: nil, keyEquivalent: "")
        size.submenu = sizes
        view.delegate = self
        add(view, [size, item("Keep Above Other Windows", #selector(pin), "t", to: self)])
        return bar
    }
    func menuNeedsUpdate(_ menu: NSMenu) {
        for (i, s) in Panel.sizes.enumerated() { sizes.items[i].state = abs(s.size - panel.size) < 0.01 ? .on : .off }
        view.items.last?.state = panel.pinned ? .on : .off
    }
    @objc private func addSongs() { Task { let urls = await Services.choose(); if !urls.isEmpty { Page.shared.services.give(urls) } } }
    @objc private func showFiles() { Page.shared.services.reveal() }
    @objc private func resize(_ item: NSMenuItem) { panel.resize(Panel.sizes[item.tag].size) }
    @objc private func pin() { panel.pin(!panel.pinned) }
}
