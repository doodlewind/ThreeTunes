// Runs the core (core/main.ts: what is in the list, which theme a song wears, what is being made) in a JavaScriptCore
// context without a page, and does for it what a script cannot: files, sound, the web, the agents. On the main thread;
// everything slow is done elsewhere and answered.
import AppKit
import JavaScriptCore

@MainActor
final class Core {
    private let context: JSContext, files = Files.shared, web = Web(), music = Music(), sound = Sound()
    private var talks: [Int: AgentSession] = [:], nextTalk = 1

    /// A part of how things are, as JSON (core/app.ts, `state`).
    var onTell: (_ part: String, _ value: String) -> Void = { _, _ in }
    /// To the stage, as it is.
    var onStage: (_ message: [String: Any]) -> Void = { _ in }

    init() throws {
        guard let context = JSContext(), let script = try? String(contentsOf: Files.resources.appendingPathComponent("core/main.js"), encoding: .utf8) else { throw Failure("core/main.js is missing from the app") }
        self.context = context
        context.name = "Core"
        context.exceptionHandler = { _, e in NSLog("core: %@", "\(e?.toString() ?? "") \(e?.objectForKeyedSubscript("stack")?.toString() ?? "")") }
        let call: @convention(block) (String, String, JSValue) -> Void = { [weak self] name, args, done in
            MainActor.assumeIsolated {
                Task { @MainActor in
                    do { let v = try await self?.run(name, jsonObject(args) ?? [:]); done.call(withArguments: [NSNull(), v.map { jsonText($0) } ?? NSNull()]) }
                    catch { done.call(withArguments: [error.localizedDescription, NSNull()]) }
                }
            }
        }
        let send: @convention(block) (String, String) -> Void = { [weak self] name, args in MainActor.assumeIsolated { self?.take(name, args) } }
        let url: @convention(block) (String) -> String = { path in Files.shared.address(path) }
        context.setObject(["home": NSHomeDirectory()], forKeyedSubscript: "native" as NSString)
        let native = context.objectForKeyedSubscript("native")!
        native.setObject(call, forKeyedSubscript: "call" as NSString)
        native.setObject(send, forKeyedSubscript: "send" as NSString)
        native.setObject(url, forKeyedSubscript: "url" as NSString)
        context.evaluateScript(script, withSourceURL: URL(string: "core/main.js"))
        guard context.objectForKeyedSubscript("core")?.isObject == true else { throw Failure("The app's own script does not run") }
        sound.onBeat = { [weak self] t, playing, ended in self?.tell("sound", [t, playing, ended]) }
    }
    private func tell(_ function: String, _ args: [Any]) { context.objectForKeyedSubscript("core").invokeMethod(function, withArguments: args) }

    func open() { tell("open", []) }
    func act(_ name: String, _ args: [String: Any] = [:]) { tell("act", [name, jsonText(args)]) }
    /// What the stage says.
    func heard(_ message: Any) { tell("heard", [jsonText(message)]) }
    func close() { talks.values.forEach { $0.close() }; talks = [:]; sound.close() }
    /// For checks.
    var loudness: Float { sound.loudness }
    func state(_ part: String) -> Any { jsonObject("{\"v\":\(context.objectForKeyedSubscript("core").invokeMethod("state", withArguments: [part]).toString() ?? "null")}")?["v"] ?? NSNull() }

    // ---- What it asks

    private func take(_ name: String, _ args: String) {
        // (the largest and the most frequent of them: as they are)
        if name == "tell" {
            guard let m = jsonObject(args), let part = m["part"] as? String else { return }
            return onTell(part, jsonText(m["value"] ?? NSNull()))
        }
        guard let m = jsonObject(args) else { return }
        func number(_ k: String) -> Double { (m[k] as? NSNumber)?.doubleValue ?? 0 }
        switch name {
        case "stage": onStage(m)
        case "after":
            let id = Int(number("id"))
            DispatchQueue.main.asyncAfter(deadline: .now() + max(0, number("seconds"))) { [weak self] in MainActor.assumeIsolated { self?.tell("fire", [id]) } }
        case "sound.play": sound.play()
        case "sound.pause": sound.pause()
        case "sound.seek": sound.seek(number("t"))
        case "sound.volume": sound.volume(number("value"))
        case "sound.equalise": sound.equalise((m["bands"] as? [NSNumber] ?? []).map(\.floatValue), on: m["on"] as? Bool ?? true)
        case "sound.close": sound.close()
        case "agents.close": talks.removeValue(forKey: Int(number("id")))?.close()
        case "log": NSLog("%@: %@", m["level"] as? String ?? "log", m["text"] as? String ?? "")
        default: NSLog("core: there is no %@", name)
        }
    }

    private func run(_ name: String, _ m: [String: Any]) async throws -> Any? {
        func text(_ k: String) throws -> String { guard let s = m[k] as? String else { throw Failure("\(name) needs \(k)") }; return s }
        func number(_ k: String) -> Double { (m[k] as? NSNumber)?.doubleValue ?? 0 }
        switch name {
        case "files.read": return try files.read(try text("path"))
        case "files.write":
            guard let data = (m["text"] as? String).map({ Data($0.utf8) }) ?? (m["base64"] as? String).flatMap({ Data(base64Encoded: $0) }) else { throw Failure("Nothing to write") }
            try files.write(try text("path"), data)
        case "files.copy": try files.copy(try text("from"), try text("to"))
        case "files.remove": try files.remove(try text("path"), trash: m["trash"] as? Bool ?? false)
        case "files.move": try files.move(try text("from"), try text("to"))
        case "files.list": return try files.list(try text("path"))

        case "music.find": return await music.find(m["paths"] as? [String] ?? [])
        case "music.facts": return try await music.facts(try text("path"))
        case "music.hash": return try await music.hash(try text("path"), Music.parts(m["ranges"]))
        case "music.extract":
            let to = try files.place(try text("to"), writing: true), data = try await music.part(try text("path"), Music.parts([m["part"] ?? [:]]))
            try files.write(to, data)
        case "music.study":
            let out = try text("out"), r = try await music.study(try files.place(try text("path")), jsonText(m["lines"] ?? []))
            try files.write(out + ".table", r.table)
            try files.write(out + ".print", r.print)
            return r.study
        case "music.compare":
            let mine = try files.data(try text("mine")), theirs = m["theirs"] as? [String: [String]] ?? [:]
            var list: [(String, Data)] = []
            for (id, paths) in theirs { for p in paths { if let d = try? files.data(p), d.count < 1 << 20 { list.append((id, d)) } } }
            return try await music.compare(mine, list)
        case "music.picture": return try await music.picture(try files.data(try text("path")), Int(number("most")))

        case "sound.open": return try await sound.open(try files.place(try text("path")), at: number("at"), play: m["play"] as? Bool ?? false, loop: (m["loop"] as? NSNumber)?.doubleValue)

        case "web.text":
            let (status, _, data) = try await web.get(try text("url"), most: 4 << 20)
            return ["status": status, "text": String(decoding: data, as: UTF8.self)]
        case "web.file":
            let to = try text("to"), (status, type, data) = try await web.get(try text("url"), most: Int(number("most")))
            if status == 200 { try files.write(to, data) }
            return ["status": status, "type": type, "bytes": data.count, "sha256": hex(data)]

        case "agents.status": return await Agents.status()
        case "agents.open":
            guard let kind = AgentKind(rawValue: try text("with")) else { throw Failure("No such agent") }
            let talk = try await Agents.open(kind, system: m["system"] as? String ?? "", model: m["model"] as? String, effort: m["effort"] as? String), id = nextTalk
            nextTalk += 1
            talks[id] = talk
            return id
        case "agents.say":
            let id = Int(number("id"))
            guard let talk = talks[id], let parts = m["parts"] as? [[String: Any]] else { throw Failure("No such conversation") }
            var whole = ""
            let r = try await talk.say(parts, look: { [weak self] l in self?.tell("said", [id, "look", jsonText(["kind": l.kind, "what": l.what])]) }) { [weak self] more in whole += more; self?.tell("said", [id, "text", whole]) }
            return ["text": r["text"] ?? whole, "limits": r["limits"] ?? NSNull()]
        default: throw Failure("There is no \(name)")
        }
        return nil
    }
}
