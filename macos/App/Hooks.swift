// For scripts that check a build without anybody at the Mac (tools/try.ts). They only work together with APP_DATA, which
// keeps the run away from the listener's own songs and themes:
//
//   APP_DATA=<folder>          keeps everything there; Spotify and Music are left alone
//   APP_DRIVE=<file>           what to do, a line of JSON each, as they are added: an event to the page (key, wheel …), or
//                              {"type":"cursor","x":…,"y":…} where the panel believes the cursor to be, in px of the stage,
//                              {"type":"click","x":…,"y":…,"drag":[dx,dy],"button":"right"} a click there through AppKit's
//                              event queue, {"type":"give","files":[…]} files as if dropped, {"type":"hide"} / {"type":"unhide"},
//                              {"type":"type","text":…} keys pressed one after the other, {"type":"quit"}
//   APP_STATE=<file>           writes how things are as JSON, four times a second
//   APP_SONG=<file>            what the file panel answers, without the panel
import AppKit

@MainActor
enum Hooks {
    nonisolated private static let env = ProcessInfo.processInfo.environment
    nonisolated static let data = env["APP_DATA"].flatMap { $0.isEmpty ? nil : URL(fileURLWithPath: $0, isDirectory: true) }
    nonisolated static let testing = data != nil
    static let song = testing ? env["APP_SONG"] : nil
    private static let begun = Date()
    private static var first: Date?

    static func start(_ panel: Panel) {
        guard testing else { return }
        _ = begun
        var done = 0, turn = 0
        Timer.scheduledTimer(withTimeInterval: 0.05, repeats: true) { _ in MainActor.assumeIsolated {
            if first == nil, panel.shown || Page.shared.failure != nil { first = Date() }
            if let path = env["APP_DRIVE"], let text = try? String(contentsOfFile: path, encoding: .utf8) {
                let lines = text.split(separator: "\n", omittingEmptySubsequences: false).dropLast()
                for line in lines.dropFirst(done) { if let e = (try? JSONSerialization.jsonObject(with: Data(line.utf8))) as? [String: Any] { act(e, panel) } }
                done = lines.count
            }
            turn += 1
            if turn % 5 == 0, let path = env["APP_STATE"] { write(path, panel) }
        } }
    }

    private static func act(_ e: [String: Any], _ panel: Panel) {
        let x = (e["x"] as? NSNumber)?.doubleValue ?? 0, y = (e["y"] as? NSNumber)?.doubleValue ?? 0
        switch e["type"] as? String {
        case "cursor": panel.pretended = NSPoint(x: x, y: y)
        case "resize": panel.resize((e["size"] as? NSNumber)?.doubleValue ?? 1)
        case "give": Page.shared.services.give((e["files"] as? [String] ?? []).map { URL(fileURLWithPath: $0) })
        case "type":
            for c in e["text"] as? String ?? "" { for type in [NSEvent.EventType.keyDown, .keyUp] {
                // (the key code of a letter does not matter to a text field)
                if let event = NSEvent.keyEvent(with: type, location: .zero, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: panel.window.windowNumber, context: nil, characters: String(c), charactersIgnoringModifiers: String(c), isARepeat: false, keyCode: 0) { NSApp.postEvent(event, atStart: false) }
            } }
        case "quit": NSApp.terminate(nil)
        case "hide": panel.window.orderOut(nil)
        case "unhide": panel.window.orderFrontRegardless()
        case "click":
            panel.pretended = NSPoint(x: x, y: y)
            panel.track()
            let k = panel.size, at = NSPoint(x: x * k, y: panel.window.frame.height - y * k), right = e["button"] as? String == "right", drag = (e["drag"] as? [NSNumber])?.map(\.doubleValue) ?? []
            let along = drag.count == 2 ? (1...10).map { NSPoint(x: at.x + drag[0] * k * Double($0) / 10, y: at.y - drag[1] * k * Double($0) / 10) } : []
            let steps: [(NSEvent.EventType, NSPoint)] = [(right ? .rightMouseDown : .leftMouseDown, at)] + along.map { (.leftMouseDragged, $0) } + [(right ? .rightMouseUp : .leftMouseUp, along.last ?? at)]
            for (type, p) in steps {
                guard let event = NSEvent.mouseEvent(with: type, location: p, modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: panel.window.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: type == .leftMouseUp ? 0 : 1) else { continue }
                NSApp.postEvent(event, atStart: false)
            }
        default: Page.shared.send(e)
        }
    }

    private static func write(_ path: String, _ panel: Panel) {
        let p = Page.shared.pace()
        var now: [String: Any] = ["pid": ProcessInfo.processInfo.processIdentifier, "t": first.map { Date().timeIntervalSince($0) } ?? -1, "toFirstPicture": first.map { $0.timeIntervalSince(begun) } ?? -1, "drawn": Page.shared.drawn, "failure": Page.shared.failure ?? NSNull(), "typing": Page.shared.typing,
                                  "frames": p.frames, "msInFrame": p.frames > 0 ? p.busy / Double(p.frames) * 1000 : 0, "slowestMs": p.slowest * 1000, "panel": panel.facts]
        if let said = Page.shared.said { now["page"] = said }
        if let d = try? JSONSerialization.data(withJSONObject: now, options: [.prettyPrinted, .sortedKeys]) { try? d.write(to: URL(fileURLWithPath: path), options: .atomic) }
    }
}
