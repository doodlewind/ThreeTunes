// More for scripted runs (ThreeRT's Hooks.swift; tools/try.ts): acts, windows, and pictures of windows, which are drawn
// also behind a locked screen.
//
//   {"type":"act","name":"play","args":{…}}      {"type":"window","name":"library"}      {"type":"page","message":{…}}
//   {"type":"snap","window":"library","to":"/…/a.png"}      {"type":"look","page":"next"}      {"type":"strip","on":true}      {"type":"tab","window":"settings","at":1}
//   THREERT_AGENTS=<folder>   agents that stand in for the real ones (tools/fixtures/agents)
import AppKit
import SwiftUI

@MainActor
enum Checks {
    static func start(_ widget: Widget, _ core: Core, _ model: Model, _ strip: Strip, _ window: @escaping (String) -> Void) {
        guard Hooks.testing else { return }
        var said: [String: Any] = [:]
        let hear = widget.onMessage
        widget.onMessage = { type, m in if type == "host", let v = m["value"] as? [String: Any], v["op"] as? String == "where" { said = v } else { hear?(type, m) } }
        Hooks.act = { e in
            switch e["type"] as? String {
            case "act": core.act(e["name"] as? String ?? "", e["args"] as? [String: Any] ?? [:])
            case "page": widget.page.post(e["message"] ?? [:])
            case "window": window(e["name"] as? String ?? "library")
            case "strip": strip.hover(e["on"] as? Bool ?? true)
            case "asks": model.asks = .collection
            case "tab": (NSApp.windows.first { $0.identifier?.rawValue == e["window"] as? String }?.contentViewController as? NSTabViewController)?.selectedTabViewItemIndex = e["at"] as? Int ?? 0
            case "look":
                switch e["page"] as? String ?? "" { case "songs": model.page = .songs; case "next": model.page = .next; case "players": model.page = .players; case let id: model.page = .collection(id) }
            case "snap":
                let name = e["window"] as? String ?? "", window = NSApp.windows.first { $0.identifier?.rawValue == name }, view = name == "strip" ? strip.view : window.flatMap { ($0.attachedSheet ?? $0).contentView }.map { $0.superview ?? $0 }
                guard let view, let to = e["to"] as? String, let r = view.bitmapImageRepForCachingDisplay(in: view.bounds) else { NSLog("snap: no window %@ among %@", name, NSApp.windows.compactMap { $0.identifier?.rawValue }.joined(separator: ", ")); return true }
                view.layoutSubtreeIfNeeded()
                view.cacheDisplay(in: view.bounds, to: r)
                try? r.representation(using: .png, properties: [:])?.write(to: URL(fileURLWithPath: to))
            default: return false
            }
            return true
        }
        // (after the orders it knows)
        Hooks.facts = {
            widget.page.post(["op": "where"])
            return ["now": core.state("now"), "queue": core.state("queue"), "work": core.state("work"), "songs": core.state("songs"), "shelf": core.state("shelf"), "settings": core.state("settings"), "making": core.state("making"), "where": said, "loud": core.loudness, "windows": Dictionary(NSApp.windows.compactMap { w in w.isVisible ? w.identifier.map { ($0.rawValue, w.windowNumber) } : nil }, uniquingKeysWith: { a, _ in a })]
        }
        Hooks.start(widget)
    }
}
