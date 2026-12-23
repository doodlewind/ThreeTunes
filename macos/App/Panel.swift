// The thing on the desktop: a panel without a frame, a background or a shadow, clear where the page is clear.
//
//   shape   the page says where the thing is (macos/page/host.ts): a grid over the stage of 0 the desktop's (clicks go to
//           what lies behind), 1 the thing (hold it to move it), 2 the page's own controls, 3 the same with a text field
//           (a click there gives the panel the keyboard). Until then it can be held everywhere.
//   focus   a click on it leaves what the person was doing as it is; only a text field takes the keyboard.
//   menu    a right click on the thing. Place, size and pin are kept.
import AppKit

private final class ClearPanel: NSPanel {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { false }
    /// Part of the clear stage may lie outside the screen.
    override func constrainFrameRect(_ frame: NSRect, to screen: NSScreen?) -> NSRect { frame }
}

@MainActor
final class Panel: NSObject, NSWindowDelegate {
    static let sizes: [(name: String, size: CGFloat)] = [("Small", 0.6), ("Medium", 0.8), ("Large", 1), ("Extra Large", 1.3)]

    let window: NSWindow
    /// Points on the screen for each CSS pixel of the stage.
    private(set) var size: CGFloat = 0.8
    private(set) var pinned = true
    private(set) var shown = false
    private var cells: [UInt8] = [], columns = 0, rows = 0
    private var over = false, cursor = NSPoint(x: -1, y: -1), stale = true

    override init() {
        let panel = ClearPanel(contentRect: .zero, styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
        window = panel
        super.init()
        panel.title = appName
        panel.isReleasedWhenClosed = false
        panel.isOpaque = false
        panel.backgroundColor = .clear
        panel.hasShadow = false
        panel.hidesOnDeactivate = false
        panel.becomesKeyOnlyIfNeeded = true
        panel.isMovableByWindowBackground = false
        panel.animationBehavior = .none
        panel.delegate = self
        let kept = Panel.kept
        size = Panel.within(CGFloat(kept["size"] ?? 0.8))
        pinned = (kept["pinned"] ?? 1) != 0
        var foot: NSPoint?
        if let x = kept["x"], let y = kept["y"] { foot = NSPoint(x: x, y: y) }
        if let f = foot, !NSScreen.screens.contains(where: { $0.visibleFrame.insetBy(dx: -80, dy: -80).contains(NSPoint(x: f.x, y: f.y + stageSize.height / 2 * size)) }) { foot = nil }
        window.setFrame(frame(foot ?? middle, size), display: false)
        level()
    }

    // ---- What is in it

    /// A page's canvas, clear until its first picture.
    func take(_ canvas: CanvasView, _ laidOut: @escaping () -> Void) {
        shown = false
        cells = []; over = false; stale = true
        window.alphaValue = 0
        window.ignoresMouseEvents = true
        let view = StageView(frame: NSRect(origin: .zero, size: window.frame.size))
        view.panel = self
        view.canvas = canvas
        view.laidOut = laidOut
        view.addSubview(canvas)
        window.contentView = view
        window.initialFirstResponder = canvas
        window.orderFrontRegardless()
    }
    func show() {
        shown = true
        stale = true
        window.orderFrontRegardless()
        NSAnimationContext.runAnimationGroup { $0.duration = 0.35; window.animator().alphaValue = 1 }
        if NSApp.isActive { window.makeKey() }
    }
    func failed() { shown = false; window.orderOut(nil) }

    /// The Dock icon: it comes to the front, and back onto a screen if it was left outside.
    func summon() {
        guard shown else { return }
        let f = window.frame
        if !NSScreen.screens.contains(where: { $0.visibleFrame.intersects(f.insetBy(dx: f.width / 4, dy: f.height / 4)) }) { window.setFrame(frame(middle, size), display: true); keep() }
        window.orderFrontRegardless()
        window.makeKey()
    }

    // ---- Size, place, pin

    private static func within(_ k: CGFloat) -> CGFloat { min(max(k, 0.4), 2) }
    private var middle: NSPoint { let s = NSScreen.main?.visibleFrame ?? .zero; return NSPoint(x: s.midX, y: s.midY - stageSize.height * size / 2) }
    /// `foot`: the middle of its lower edge.
    private func frame(_ foot: NSPoint, _ k: CGFloat) -> NSRect {
        let w = (stageSize.width * k).rounded(), h = (stageSize.height * k).rounded()
        return NSRect(x: (foot.x - w / 2).rounded(), y: foot.y.rounded(), width: w, height: h)
    }
    func resize(_ k: CGFloat) {
        let k = Panel.within(k)
        guard k != size else { return }
        size = k
        window.setFrame(frame(NSPoint(x: window.frame.midX, y: window.frame.minY), k), display: true)
        changed()
    }
    func pin(_ on: Bool) {
        guard on != pinned else { return }
        pinned = on
        level()
        changed()
    }
    private func level() {
        window.level = pinned ? .floating : .normal
        window.collectionBehavior = pinned ? [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle] : [.managed, .ignoresCycle]
    }
    var state: [String: Any] { ["size": Double(size), "pinned": pinned] }
    private func changed() {
        stale = true
        keep()
        Page.shared.send(["type": "panel", "event": "state", "value": state])
    }
    private static let file = Folders.support.appendingPathComponent("window.json")
    private static var kept: [String: Double] { (try? JSONDecoder().decode([String: Double].self, from: Data(contentsOf: file))) ?? [:] }
    private func keep() { try? JSONEncoder().encode(["x": window.frame.midX, "y": window.frame.minY, "size": size, "pinned": pinned ? 1 : 0]).write(to: Panel.file, options: .atomic) }

    // ---- What the page says

    func message(_ m: [String: Any]) {
        switch m["op"] as? String {
        case "shape":
            guard let w = m["width"] as? Int, let h = m["height"] as? Int, let text = m["cells"] as? String, w > 0, h > 0, text.utf8.count == w * h else { return }
            cells = text.utf8.map { $0 &- 48 }
            (columns, rows) = (w, h)
            stale = true
        case "resize": if let k = m["size"] as? Double { resize(CGFloat(k)) }
        case "pin": pin(m["pinned"] as? Bool ?? true)
        case "close": NSApp.terminate(nil)
        default: break
        }
    }

    // ---- The cursor

    /// Test hooks (Hooks.swift): the cursor at a point of the stage.
    var pretended: NSPoint?
    private var mouse: NSPoint { pretended.map { NSPoint(x: window.frame.minX + $0.x * size, y: window.frame.maxY - $0.y * size) } ?? NSEvent.mouseLocation }
    var facts: [String: Any] {
        let f = window.frame
        return ["shown": shown, "size": size, "pinned": pinned, "over": over, "clicksPass": window.ignoresMouseEvents, "key": window.isKeyWindow, "cell": Int(cell(mouse)), "frame": [f.minX, f.minY, f.width, f.height], "number": window.windowNumber,
                "shape": columns > 0 ? (0..<rows).map { y in String(decoding: cells[(y * columns)..<((y + 1) * columns)].map { $0 + 48 }, as: UTF8.self) } : []]
    }

    /// 0–3 at a point of the screen.
    private func cell(_ at: NSPoint) -> UInt8 {
        let f = window.frame
        guard shown, f.contains(at) else { return 0 }
        guard columns > 0 else { return 1 }
        let x = min(columns - 1, Int((at.x - f.minX) / f.width * CGFloat(columns))), y = min(rows - 1, Int((f.maxY - at.y) / f.height * CGFloat(rows)))
        return cells[max(0, y) * columns + max(0, x)]
    }

    /// Every frame: a window takes the mouse as a whole or not at all, so it does while the cursor is on the thing.
    func track() {
        let at = mouse
        guard at != cursor || stale else { return }
        cursor = at
        stale = false
        // A press that began on the thing stays with it (a slider's knob).
        let held = NSEvent.pressedMouseButtons != 0 && !window.ignoresMouseEvents
        var on = cell(at) != 0
        if !held, window.ignoresMouseEvents == on { window.ignoresMouseEvents = !on }
        // Not pinned, another window may lie over it.
        if on, !pinned, NSWindow.windowNumber(at: at, belowWindowWithWindowNumber: 0) != window.windowNumber { on = false; stale = true }
        guard on || over || held else { return }
        Page.shared.send(["type": "hover", "x": (at.x - window.frame.minX) / size, "y": (window.frame.maxY - at.y) / size, "mx": 0, "my": 0])
        if on != over {
            over = on
            Page.shared.send(["type": "panel", "event": "hover", "value": on])
        }
    }

    /// Who takes a click: true the view itself, which moves the thing and has the menu; false the page; nil nobody here.
    func hit(_ event: NSEvent?) -> Bool? {
        let c = cell(event.map { $0.window == nil ? $0.locationInWindow : window.convertPoint(toScreen: $0.locationInWindow) } ?? mouse)
        if c == 0 { return nil }
        if event?.type == .rightMouseDown || event?.type == .leftMouseDown && event?.modifierFlags.contains(.control) == true { return true }
        if c == 3, event?.type == .leftMouseDown, !window.isKeyWindow { window.makeKey() }
        return c == 1
    }

    /// Held and moved: it follows the cursor from where it was taken.
    private var taken = NSPoint.zero
    private func hand(_ event: NSEvent) -> NSPoint { pretended == nil ? NSEvent.mouseLocation : window.convertPoint(toScreen: event.locationInWindow) }
    func take(at event: NSEvent) { let p = hand(event); taken = NSPoint(x: p.x - window.frame.minX, y: p.y - window.frame.minY) }
    func move(_ event: NSEvent) { let p = hand(event); window.setFrameOrigin(NSPoint(x: (p.x - taken.x).rounded(), y: (p.y - taken.y).rounded())) }
    func windowDidMove(_ notification: Notification) { stale = true }
    func moved() { keep() }

    func menu() -> NSMenu {
        let menu = NSMenu(title: appName), scale = NSMenuItem(title: "Size", action: nil, keyEquivalent: "")
        menu.autoenablesItems = false
        scale.submenu = NSMenu()
        for s in Panel.sizes { scale.submenu?.addItem(Item(s.name, on: abs(s.size - size) < 0.01) { [weak self] in self?.resize(s.size) }) }
        menu.addItem(scale)
        menu.addItem(Item("Keep Above Other Windows", on: pinned) { [weak self] in guard let self else { return }; self.pin(!self.pinned) })
        menu.addItem(.separator())
        menu.addItem(Item("Quit \(appName)") { NSApp.terminate(nil) })
        return menu
    }
    private final class Item: NSMenuItem {
        private var run: () -> Void = {}
        convenience init(_ title: String, on: Bool = false, _ run: @escaping () -> Void) {
            self.init(title: title, action: #selector(act), keyEquivalent: "")
            self.run = run
            target = self
            state = on ? .on : .off
        }
        @objc private func act() { DispatchQueue.main.async { [run] in run() } }
    }
}

/// The panel's view: the canvas, the HTML over it, and what is dropped on them.
final class StageView: NSView {
    weak var panel: Panel?
    weak var canvas: CanvasView?
    var laidOut: (() -> Void)?
    private var press: NSEvent?, moving = false

    override init(frame: NSRect) { super.init(frame: frame); wantsLayer = true; registerForDraggedTypes([.fileURL]) }
    required init?(coder: NSCoder) { fatalError() }
    override var isFlipped: Bool { true }
    override func layout() { super.layout(); canvas?.frame = bounds; laidOut?() }
    override func acceptsFirstMouse(for event: NSEvent?) -> Bool { true }

    override func hitTest(_ point: NSPoint) -> NSView? {
        guard let mine = panel?.hit(NSApp.currentEvent) else { return nil }
        return mine ? self : super.hitTest(point)
    }
    override func mouseDown(with event: NSEvent) {
        if event.modifierFlags.contains(.control) { return rightMouseDown(with: event) }
        press = event
        moving = false
        panel?.take(at: event)
    }
    override func mouseDragged(with event: NSEvent) {
        guard let from = press else { return }
        if !moving, hypot(event.locationInWindow.x - from.locationInWindow.x, event.locationInWindow.y - from.locationInWindow.y) < 3 { return }
        moving = true
        panel?.move(event)
    }
    override func mouseUp(with event: NSEvent) {
        // A click, not a move: the page's.
        if let from = press { if moving { panel?.moved() } else { Page.shared.press("down", from); Page.shared.press("up", event) } }
        press = nil
    }
    override func rightMouseDown(with event: NSEvent) {
        guard let menu = panel?.menu() else { return }
        // Scripted (Hooks.swift): nobody is there to close it.
        if Hooks.testing { DispatchQueue.main.asyncAfter(deadline: .now() + 2) { menu.cancelTracking() } }
        NSMenu.popUpContextMenu(menu, with: event, for: self)
    }

    override func draggingEntered(_ info: NSDraggingInfo) -> NSDragOperation { Page.shared.services.dragging(true); return .copy }
    override func draggingUpdated(_ info: NSDraggingInfo) -> NSDragOperation { .copy }
    override func draggingExited(_ info: NSDraggingInfo?) { Page.shared.services.dragging(false) }
    override func performDragOperation(_ info: NSDraggingInfo) -> Bool {
        Page.shared.services.dragging(false)
        let urls = info.draggingPasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]) as? [URL] ?? []
        if urls.isEmpty { return false }
        Page.shared.services.give(urls)
        return true
    }
}
