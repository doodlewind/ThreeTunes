// The coding agents that make themes (the core asks for them, Core.swift): Claude
// Code, Codex and Antigravity, as the person installed them and signed in to them. Each conversation is a process of
// theirs in an empty folder of its own, that may search the web and read pages there, and answers in words: a theme begins
// with finding out about its song. Commands, files and everything else are off or refused. This app never
// sees a password, a token or who they are; what an agent says about the account is read for one thing, signed in or not.
import Foundation

enum AgentKind: String, CaseIterable {
    case claude, codex, agy

    var name: String { switch self { case .claude: "Claude Code"; case .codex: "Codex"; case .agy: "Antigravity" } }
    /// Where the person gets it, and what they type to sign in.
    var home: String { switch self { case .claude: "https://claude.com/claude-code"; case .codex: "https://github.com/openai/codex"; case .agy: "https://antigravity.google" } }
    var signIn: String { switch self { case .claude: "claude auth login"; case .codex: "codex login"; case .agy: "agy login" } }
    /// Keys in the environment would be billed in place of the plan they are signed in with: tried without them first.
    var keys: [String] { switch self { case .claude: ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"]; case .codex: ["OPENAI_API_KEY", "CODEX_API_KEY"]; case .agy: ["GEMINI_API_KEY", "GOOGLE_API_KEY"] } }
    /// Set by an agent for its own children: the app may have been started from one.
    var marks: [String] { ["CLAUDECODE", "CLAUDE_CODE_ENTRYPOINT", "CLAUDE_CODE_SSE_PORT", "CODEX_SANDBOX", "CODEX_THREAD_ID", "NODE_OPTIONS"] }
    var check: [String] { switch self { case .claude: ["auth", "status"]; case .codex: ["login", "status"]; case .agy: ["login", "--status"] } }

    /// Whether `check` says that somebody is signed in. nil: it said something else.
    func signedIn(_ out: Data, _ status: Int32) -> Bool? {
        // Of Claude Code's answer (account, organisation, plan) only this one word is read; the others say it with their exit status.
        if self == .claude { return ((try? JSONSerialization.jsonObject(with: out)) as? [String: Any])?["loggedIn"] as? Bool }
        return status == 0
    }
}

enum Agents {
    struct Found { let kind: AgentKind; let path: String; let env: [String: String]; let version: String }
    enum State { case missing, signedOut(Found, String), ready(Found) }
    private actor Cache { var ready: [AgentKind: Found] = [:]; func set(_ f: Found) { ready[f.kind] = f } }
    private static let cache = Cache()

    /// What their terminal has: PATH, and proxy settings without which it may not reach the network. An app started from
    /// the Finder gets none of it, so a login shell is asked once.
    private static let shell = Task.detached { () -> [String: String] in
        let own = ProcessInfo.processInfo.environment, path = own["SHELL"].flatMap { FileManager.default.isExecutableFile(atPath: $0) ? $0 : nil } ?? "/bin/zsh"
        let mark = "THREERT-\(UUID().uuidString)"
        for flags in ["-ilc", "-lc"] {
            guard let out = try? await Command.run(path, [flags, "printf '%s\\0' \(mark); /usr/bin/env -0"], env: own, seconds: 8).out,
                  let at = out.range(of: Data((mark + "\0").utf8)) else { continue }
            var env: [String: String] = [:]
            for pair in out[at.upperBound...].split(separator: 0) {
                let s = String(decoding: pair, as: UTF8.self)
                if let i = s.firstIndex(of: "=") { env[String(s[..<i])] = String(s[s.index(after: i)...]) }
            }
            if env["PATH"] != nil { return env }
        }
        return own
    }

    static func state(_ kind: AgentKind) async -> State {
        if let f = await cache.ready[kind], FileManager.default.isExecutableFile(atPath: f.path) { return .ready(f) }
        var env = await shell.value
        for k in kind.marks { env[k] = nil }
        let home = NSHomeDirectory(), extra = ["\(home)/.local/bin", "\(home)/.claude/local", "\(home)/.bun/bin", "/opt/homebrew/bin", "/usr/local/bin"]
        let paths = (Hooks.testing ? Hooks.env["THREERT_AGENTS"].map { [$0] } ?? [] : []) + (env["PATH"] ?? "").split(separator: ":").map(String.init) + extra
        guard let path = paths.map({ $0 + "/" + kind.rawValue }).first(where: { FileManager.default.isExecutableFile(atPath: $0) }) else { return .missing }
        // some of them are scripts that look for `node` themselves
        env["PATH"] = paths.reduce(into: [String]()) { if !$0.contains($1) { $0.append($1) } }.joined(separator: ":")
        let whole = env
        async let versioned = Command.run(path, ["--version"], env: whole, seconds: 15)
        var plain = env
        for k in kind.keys { plain[k] = nil }
        var said = "", found: [String: String]?
        for e in plain == env ? [env] : [plain, env] {
            guard let r = try? await Command.run(path, kind.check, env: e, seconds: 20) else { continue }
            if kind.signedIn(r.out, r.status) == true { found = e; break }
            if kind == .claude, kind.signedIn(r.out, r.status) == nil { said = String(decoding: r.err.isEmpty ? r.out : r.err, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines) }
        }
        let number = (try? await versioned).flatMap { String(decoding: $0.out, as: UTF8.self).firstMatch(of: /\d+(\.\d+)+/).map { String($0.0) } } ?? ""
        let f = Found(kind: kind, path: path, env: found ?? plain, version: number)
        guard found != nil else { return .signedOut(f, String(said.prefix(300))) }
        await cache.set(f)
        return .ready(f)
    }

    static func status() async -> [[String: Any]] {
        await withTaskGroup(of: (AgentKind, State).self) { group in
            for k in AgentKind.allCases { group.addTask { (k, await state(k)) } }
            var all: [AgentKind: State] = [:]
            for await (k, s) in group { all[k] = s }
            return AgentKind.allCases.map { k in
                var d: [String: Any] = ["id": k.rawValue, "name": k.name, "get": k.home, "signIn": k.signIn, "installed": true, "signedIn": false]
                switch all[k] ?? .missing {
                case .missing: d["installed"] = false
                case .signedOut(let f, let said): d["version"] = f.version; if !said.isEmpty { d["problem"] = said }
                case .ready(let f): d["version"] = f.version; d["signedIn"] = true
                }
                return d
            }
        }
    }

    static let efforts: Set<String> = ["low", "medium", "high", "xhigh", "max"]

    static func open(_ kind: AgentKind, system: String, model: String?, effort: String?) async throws -> AgentSession {
        let found: Found
        switch await state(kind) {
        case .missing: throw Failure("\(kind.name) is not installed")
        case .signedOut: throw Failure("\(kind.name) is not signed in")
        case .ready(let f): found = f
        }
        let model = model.flatMap { $0.range(of: "^[A-Za-z0-9._-]{1,60}$", options: .regularExpression) != nil ? $0 : nil }, effort = effort.flatMap { efforts.contains($0) ? $0 : nil }
        switch kind {
        case .claude: return try ClaudeSession(found, system: system, model: model, effort: effort)
        case .codex: return try CodexSession(found, system: system, model: model, effort: effort)
        case .agy: return try AntigravitySession(found, system: system, model: model, effort: effort)
        }
    }
}

/// What it looks up while it answers: the words of a search, or the address of a page.
struct Look: Sendable { let kind: String, what: String }

/// One conversation: a process that reads and writes a JSON object per line. What the lines mean is up to the kinds below.
class AgentSession: @unchecked Sendable {
    let agent: Agents.Found
    let folder: URL
    let queue: DispatchQueue
    private let process = Process()
    private let input = Pipe(), output = Pipe(), errors = Pipe()
    // on `queue`
    private var buffer = Data(), complaint = Data()
    private var unsent = "", flushing = false
    private var turn: (more: @MainActor (String) -> Void, look: @MainActor (Look) -> Void, end: (Result<[String: Any], Error>) -> Void)?
    fileprivate var text = "", tokens = 0, limits: [String: Any]?

    init(_ agent: Agents.Found, _ args: [String]) throws {
        self.agent = agent
        queue = DispatchQueue(label: "threert.agent." + agent.kind.rawValue)
        folder = FileManager.default.temporaryDirectory.appendingPathComponent("threert-agent-\(UUID().uuidString)", isDirectory: true)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        process.executableURL = URL(fileURLWithPath: agent.path)
        process.arguments = args
        process.environment = agent.env
        process.currentDirectoryURL = folder
        process.standardInput = input
        process.standardOutput = output
        process.standardError = errors
        output.fileHandleForReading.readabilityHandler = { [weak self] h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil } else { self?.queue.async { self?.read(d) } }
        }
        errors.fileHandleForReading.readabilityHandler = { [weak self] h in
            let d = h.availableData
            if d.isEmpty { h.readabilityHandler = nil } else { self?.queue.async { if let s = self, s.complaint.count < 8192 { s.complaint += d } } }
        }
        process.terminationHandler = { [weak self] p in
            // after the last of its output
            self?.queue.asyncAfter(deadline: .now() + 0.2) {
                guard let self else { return }
                let said = String(decoding: self.complaint, as: UTF8.self).trimmingCharacters(in: .whitespacesAndNewlines)
                self.ended(said.isEmpty ? "\(agent.kind.name) ended (\(p.terminationStatus))" : String(said.suffix(600)))
            }
        }
        // it may have ended before it reads what is written to it
        signal(SIGPIPE, SIG_IGN)
        try process.run()
    }

    func close() {
        queue.async {
            self.finish(.failure(Failure("Closed")))
            try? self.input.fileHandleForWriting.close()
            if self.process.isRunning { self.process.terminate() }
            try? FileManager.default.removeItem(at: self.folder)
        }
    }

    func say(_ parts: [[String: Any]], look: @escaping @MainActor (Look) -> Void = { _ in }, more: @escaping @MainActor (String) -> Void) async throws -> [String: Any] {
        for p in parts {
            if p["type"] as? String == "text", p["text"] is String { continue }
            if p["type"] as? String == "image", p["data"] is String, let mime = p["mime"] as? String, ["image/jpeg", "image/png", "image/webp"].contains(mime) { continue }
            throw Failure("A message is made of text and pictures")
        }
        return try await withCheckedThrowingContinuation { (c: CheckedContinuation<[String: Any], Error>) in
            queue.async {
                guard self.turn == nil else { return c.resume(throwing: Failure("One message at a time")) }
                guard self.process.isRunning else { return c.resume(throwing: Failure("The conversation has ended")) }
                self.text = ""; self.unsent = ""; self.tokens = 0
                self.turn = (more, look, { c.resume(with: $0) })
                do { try self.begin(parts) } catch { self.finish(.failure(error)) }
            }
        }
    }

    // ---- For the kinds, on `queue`

    /// Sends one message of the person's side.
    func begin(_ parts: [[String: Any]]) throws { fatalError("begin") }
    /// One line it wrote.
    func take(_ e: [String: Any]) { fatalError("take") }
    func ended(_ why: String) { finish(.failure(Failure(why))) }

    func write(_ m: [String: Any]) throws {
        var line = try JSONSerialization.data(withJSONObject: m)
        line.append(10)
        try input.fileHandleForWriting.write(contentsOf: line)
    }

    /// More of the answer. The page hears of it about twelve times a second.
    func add(_ t: String) {
        guard turn != nil else { return }
        text += t; unsent += t
        guard !flushing else { return }
        flushing = true
        queue.asyncAfter(deadline: .now() + 0.08) {
            self.flushing = false
            guard let t = self.turn, !self.unsent.isEmpty else { return }
            let s = self.unsent
            self.unsent = ""
            DispatchQueue.main.async { MainActor.assumeIsolated { t.more(s) } }
        }
    }

    /// It says something new, after it has looked something up.
    func paragraph() { if !text.isEmpty { add("\n\n") } }

    func looks(_ kind: String, _ what: String?) {
        guard let t = turn, let what = what?.trimmingCharacters(in: .whitespacesAndNewlines), !what.isEmpty else { return }
        let l = Look(kind: kind, what: String(what.prefix(300)))
        DispatchQueue.main.async { MainActor.assumeIsolated { t.look(l) } }
    }

    /// The answer is complete. The page gets the words, how many tokens they took, and how much of the plan is used.
    func answered(_ whole: String? = nil) { finish(.success(["text": text.isEmpty ? whole ?? "" : text, "tokens": tokens, "limits": limits ?? NSNull()])) }

    func finish(_ r: Result<[String: Any], Error>) {
        guard let t = turn else { return }
        turn = nil
        let rest = unsent
        unsent = ""
        DispatchQueue.main.async { MainActor.assumeIsolated { if !rest.isEmpty { t.more(rest) } }; t.end(r) }
    }

    private func read(_ data: Data) {
        buffer += data
        while let i = buffer.firstIndex(of: 10) {
            let line = buffer[buffer.startIndex..<i]
            buffer = Data(buffer[(i + 1)...])
            if let e = (try? JSONSerialization.jsonObject(with: line)) as? [String: Any] { take(e) }
        }
    }
}

/// `claude -p` with stream-json both ways: it can search the web and read pages, and nothing else; none of the person's
/// settings, nothing kept.
final class ClaudeSession: AgentSession, @unchecked Sendable {
    init(_ agent: Agents.Found, system: String, model: String?, effort: String?) throws {
        let web = "WebSearch,WebFetch"
        var args = ["-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose", "--include-partial-messages",
                    "--tools", web, "--allowedTools", web, "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence", "--permission-prompts", "none"]
        if !system.isEmpty { args += ["--system-prompt", system] }
        if let model { args += ["--model", model] }
        if let effort { args += ["--effort", effort] }
        try super.init(agent, args)
    }

    override func begin(_ parts: [[String: Any]]) throws {
        let content = parts.map { p -> [String: Any] in
            p["type"] as? String == "text" ? ["type": "text", "text": p["text"]!] : ["type": "image", "source": ["type": "base64", "media_type": p["mime"]!, "data": p["data"]!]]
        }
        try write(["type": "user", "message": ["role": "user", "content": content] as [String: Any]])
    }

    override func take(_ e: [String: Any]) {
        switch e["type"] as? String {
        case "stream_event":
            guard let x = e["event"] as? [String: Any] else { return }
            if x["type"] as? String == "content_block_start", (x["content_block"] as? [String: Any])?["type"] as? String == "text" { return paragraph() }
            guard x["type"] as? String == "content_block_delta", let d = x["delta"] as? [String: Any], d["type"] as? String == "text_delta", let t = d["text"] as? String else { return }
            add(t)
        case "assistant":
            for c in (e["message"] as? [String: Any])?["content"] as? [[String: Any]] ?? [] where c["type"] as? String == "tool_use" {
                guard let i = c["input"] as? [String: Any] else { continue }
                if let q = i["query"] as? String { looks("search", q) } else { looks("page", i["url"] as? String) }
            }
        case "rate_limit_event":
            guard let info = e["rate_limit_info"] as? [String: Any], let windows = info["unifiedWindows"] as? [String: Any] else { return }
            var out: [String: Any] = [:]
            for (name, w) in windows { if let w = w as? [String: Any], let used = w["utilization"] as? NSNumber { out[name] = ["used": used, "resetsAt": w["resetsAt"] ?? NSNull()] } }
            limits = out
        case "result":
            if e["is_error"] as? Bool == true { return finish(.failure(Failure((e["result"] as? String).flatMap { $0.isEmpty ? nil : String($0.prefix(600)) } ?? "Claude Code reported \(e["subtype"] as? String ?? "an error")"))) }
            tokens = (e["usage"] as? [String: Any])?["output_tokens"] as? Int ?? 0
            answered(e["result"] as? String)
        default: break
        }
    }
}

/// Told to those whose other tools can only be refused, not taken away.
private let webOnly = "The only tools you may use are web search and reading web pages. Run no commands, touch no files, start no other agents, make no artifacts. Your answer is the text of your reply itself."

/// An agent that speaks JSON-RPC, one message per line. It is greeted first; what is said meanwhile waits.
class RPCSession: AgentSession, @unchecked Sendable {
    typealias Answer = (Result<[String: Any], Error>) -> Void
    private var next = 0, waiting: [Int: Answer] = [:]
    private var greeted = false, broken: Error?, held: [[String: Any]]?

    func request(_ method: String, _ params: [String: Any], _ answer: @escaping Answer) {
        next += 1
        waiting[next] = answer
        do { try write(["jsonrpc": "2.0", "id": next, "method": method, "params": params]) } catch { waiting.removeValue(forKey: next)?(.failure(error)) }
    }
    func reply(_ id: Any, _ result: [String: Any]?) { try? write(result.map { ["jsonrpc": "2.0", "id": id, "result": $0] } ?? ["jsonrpc": "2.0", "id": id, "error": ["code": -32601, "message": "Not offered here"] as [String: Any]]) }

    /// The conversation is open, or cannot be.
    func ready(_ e: Error? = nil) {
        greeted = e == nil
        broken = e
        guard let parts = held else { return }
        held = nil
        if let e { return finish(.failure(e)) }
        do { try send(parts) } catch { finish(.failure(error)) }
    }
    final override func begin(_ parts: [[String: Any]]) throws {
        if let broken { throw broken }
        if greeted { try send(parts) } else { held = parts }
    }
    func send(_ parts: [[String: Any]]) throws { fatalError("send") }
    func notified(_ method: String, _ p: [String: Any]) { fatalError("notified") }
    /// It asks for something: to run a command, to change a file. nil: this app does not do such things.
    func asked(_ method: String, _ p: [String: Any]) -> [String: Any]? { nil }

    final override func take(_ e: [String: Any]) {
        if let method = e["method"] as? String {
            let p = e["params"] as? [String: Any] ?? [:]
            if let id = e["id"], !(id is NSNull) { reply(id, asked(method, p)) } else { notified(method, p) }
        } else if let id = e["id"] as? Int, let answer = waiting.removeValue(forKey: id) {
            if let x = e["error"] as? [String: Any] { answer(.failure(Failure(String((x["message"] as? String ?? "The request failed").prefix(600))))) }
            else { answer(.success(e["result"] as? [String: Any] ?? [:])) }
        }
    }
    final override func ended(_ why: String) {
        let all = waiting.values
        waiting = [:]
        broken = Failure(why)
        all.forEach { $0(.failure(Failure(why))) }
        super.ended(why)
    }
}

/// `codex app-server`: a thread that is not kept, in a read-only sandbox, that may ask for nothing. It can search the web;
/// its other extras and the person's own MCP servers are off.
final class CodexSession: RPCSession, @unchecked Sendable {
    private static let off = ["hooks", "plugins", "apps", "memories", "multi_agent", "browser_use", "computer_use", "image_generation", "shell_tool", "unified_exec", "skill_search", "tool_suggest", "goals"]
    private var thread = "", item = ""
    private let effort: String?

    init(_ agent: Agents.Found, system: String, model: String?, effort: String?) throws {
        self.effort = effort
        try super.init(agent, ["app-server"])
        queue.async { self.greet(system, model) }
    }

    private func greet(_ system: String, _ model: String?) {
        request("initialize", ["clientInfo": ["name": appName.lowercased(), "title": appName, "version": appVersion], "capabilities": ["experimentalApi": true, "requestAttestation": false]]) { r in
            if case .failure(let e) = r { return self.ready(e) }
            try? self.write(["jsonrpc": "2.0", "method": "initialized"])
            self.request("account/rateLimits/read", [:]) { if case .success(let a) = $0 { self.count(a["rateLimits"]) } }
            self.request("config/read", ["includeLayers": false]) { r in
                var config: [String: Any] = ["web_search": "live", "features": Dictionary(uniqueKeysWithValues: CodexSession.off.map { ($0, false) })]
                if case .success(let a) = r, let own = (a["config"] as? [String: Any])?["mcp_servers"] as? [String: Any] { for name in own.keys { config["mcp_servers.\(name).enabled"] = false } }
                var p: [String: Any] = ["ephemeral": true, "cwd": self.folder.path, "sandbox": "read-only", "approvalPolicy": "never", "config": config, "developerInstructions": webOnly]
                if !system.isEmpty { p["baseInstructions"] = system }
                if let model { p["model"] = model }
                self.request("thread/start", p) { r in
                    switch r {
                    case .failure(let e): self.ready(e)
                    case .success(let a): self.thread = (a["thread"] as? [String: Any])?["id"] as? String ?? ""; self.ready(self.thread.isEmpty ? Failure("Codex did not open a conversation") : nil)
                    }
                }
            }
        }
    }

    override func send(_ parts: [[String: Any]]) throws {
        item = ""
        let input = parts.map { p -> [String: Any] in
            p["type"] as? String == "text" ? ["type": "text", "text": p["text"]!, "text_elements": [Any]()] : ["type": "image", "url": "data:\(p["mime"]!);base64,\(p["data"]!)"]
        }
        var p: [String: Any] = ["threadId": thread, "input": input]
        if let effort { p["effort"] = effort }
        request("turn/start", p) { if case .failure(let e) = $0 { self.finish(.failure(e)) } }
    }

    override func asked(_ method: String, _ p: [String: Any]) -> [String: Any]? { method.lowercased().hasSuffix("approval") ? ["decision": "decline"] : nil }

    override func notified(_ method: String, _ p: [String: Any]) {
        switch method {
        case "account/rateLimits/updated": count(p["rateLimits"])
        case "item/agentMessage/delta":
            guard let t = p["delta"] as? String else { return }
            // it may speak more than once in a turn
            let now = p["itemId"] as? String ?? ""
            if !item.isEmpty, item != now { add("\n\n") }
            item = now
            add(t)
        case "item/completed":
            guard let i = p["item"] as? [String: Any], i["type"] as? String == "webSearch" else { return }
            let a = i["action"] as? [String: Any]
            if let q = i["query"] as? String, !q.isEmpty { looks("search", q) }
            else { looks("page", a?["url"] as? String ?? (i["results"] as? [[String: Any]])?.first?["url"] as? String) }
        case "thread/tokenUsage/updated": tokens = ((p["tokenUsage"] as? [String: Any])?["last"] as? [String: Any])?["outputTokens"] as? Int ?? tokens
        case "turn/completed":
            let t = p["turn"] as? [String: Any] ?? [:]
            guard t["status"] as? String == "failed" else { return answered() }
            finish(.failure(Failure(String(((t["error"] as? [String: Any])?["message"] as? String ?? "Codex could not answer").prefix(600)))))
        default: break
        }
    }

    /// Its windows by the names the page knows, with shares and seconds as Claude Code gives them.
    private func count(_ r: Any?) {
        guard let r = r as? [String: Any] else { return }
        var out = limits ?? [:]
        for w in [r["primary"], r["secondary"]].compactMap({ $0 as? [String: Any] }) {
            guard let used = (w["usedPercent"] as? NSNumber)?.doubleValue else { continue }
            let minutes = (w["windowDurationMins"] as? NSNumber)?.intValue ?? 0
            out[minutes >= 10080 ? "seven_day" : minutes == 300 ? "five_hour" : "minutes_\(minutes)"] = ["used": used / 100, "resetsAt": w["resetsAt"] ?? NSNull()] as [String: Any]
        }
        limits = out.isEmpty ? nil : out
    }
}

/// `agy acp`: Antigravity over the Agent Client Protocol (agentclientprotocol.com), sandboxed. It searches the web without
/// asking; it asks before everything else, and is always told no. The conversation stays in Antigravity's own history.
final class AntigravitySession: RPCSession, @unchecked Sendable {
    private var session = "", step = ""

    init(_ agent: Agents.Found, system: String, model: String?, effort: String?) throws {
        try super.init(agent, ["acp", "--sandbox"])
        queue.async { self.greet(system, model, effort) }
    }

    private func greet(_ system: String, _ model: String?, _ effort: String?) {
        request("initialize", ["protocolVersion": 1, "clientCapabilities": ["fs": ["readTextFile": false, "writeTextFile": false], "terminal": false] as [String: Any], "clientInfo": ["name": appName.lowercased(), "title": appName, "version": appVersion]]) { r in
            if case .failure(let e) = r { return self.ready(e) }
            let words = (system.isEmpty ? "" : system + "\n\n") + webOnly
            self.request("session/new", ["cwd": self.folder.path, "mcpServers": [Any](), "_meta": ["antigravity": ["systemPrompt": ["append": words]]]]) { r in
                guard case .success(let a) = r, let id = a["sessionId"] as? String else { if case .failure(let e) = r { self.ready(e) } else { self.ready(Failure("Antigravity did not open a conversation")) }; return }
                self.session = id
                // in this order: a model brings its own thinking level
                if let model { self.request("session/set_model", ["sessionId": id, "modelId": model]) { _ in } }
                if let effort { self.request("session/set_config_option", ["sessionId": id, "configId": "thought_level", "value": effort == "max" ? "xhigh" : effort]) { _ in } }
                self.request("session/set_mode", ["sessionId": id, "modeId": "default"]) { r in if case .failure(let e) = r { self.ready(e) } else { self.ready() } }
            }
        }
    }

    override func send(_ parts: [[String: Any]]) throws {
        step = ""
        let prompt = parts.map { p -> [String: Any] in p["type"] as? String == "text" ? ["type": "text", "text": p["text"]!] : ["type": "image", "mimeType": p["mime"]!, "data": p["data"]!] }
        request("session/prompt", ["sessionId": session, "prompt": prompt]) { r in
            switch r {
            case .failure(let e): self.finish(.failure(e))
            case .success(let a):
                self.tokens = (a["usage"] as? [String: Any])?["outputTokens"] as? Int ?? 0
                let why = a["stopReason"] as? String ?? ""
                if why == "refusal" || (why != "end_turn" && self.text.isEmpty) { self.finish(.failure(Failure("Antigravity stopped (\(why))"))) } else { self.answered() }
            }
        }
    }

    override func asked(_ method: String, _ p: [String: Any]) -> [String: Any]? {
        guard method == "session/request_permission" else { return nil }
        let no = (p["options"] as? [[String: Any]])?.first { ($0["kind"] as? String ?? "").hasPrefix("reject") }?["optionId"]
        return ["outcome": no.map { ["outcome": "selected", "optionId": $0] } ?? ["outcome": "cancelled"]]
    }

    override func notified(_ method: String, _ p: [String: Any]) {
        guard method == "session/update", let u = p["update"] as? [String: Any] else { return }
        if u["sessionUpdate"] as? String == "tool_call", u["name"] as? String == "search_web" { return looks("search", (u["rawInput"] as? [String: Any])?["query"] as? String) }
        guard u["sessionUpdate"] as? String == "agent_message_chunk", let t = (u["content"] as? [String: Any])?["text"] as? String else { return }
        let now = u["messageId"] as? String ?? ""
        if !step.isEmpty, step != now { add("\n\n") }
        step = now
        add(t)
    }
}

/// A short command, with a time it must end in.
enum Command {
    static func run(_ path: String, _ args: [String], env: [String: String]? = nil, seconds: Double) async throws -> (out: Data, err: Data, status: Int32) {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<(out: Data, err: Data, status: Int32), Error>) in
            DispatchQueue.global(qos: .userInitiated).async {
                let p = Process(), out = Pipe(), err = Pipe()
                p.executableURL = URL(fileURLWithPath: path)
                p.arguments = args
                if let env { p.environment = env }
                p.standardInput = FileHandle.nullDevice
                p.standardOutput = out
                p.standardError = err
                do { try p.run() } catch { return c.resume(throwing: error) }
                let timer = DispatchWorkItem { if p.isRunning { p.terminate(); usleep(300_000); if p.isRunning { kill(p.processIdentifier, SIGKILL) } } }
                DispatchQueue.global().asyncAfter(deadline: .now() + seconds, execute: timer)
                var bad = Data()
                let group = DispatchGroup()
                group.enter()
                DispatchQueue.global().async { bad = err.fileHandleForReading.readDataToEndOfFile(); group.leave() }
                let good = out.fileHandleForReading.readDataToEndOfFile()
                group.wait()
                p.waitUntilExit()
                timer.cancel()
                c.resume(returning: (good, bad, p.terminationStatus))
            }
        }
    }
}
