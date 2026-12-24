// What the page may use of this Mac (macos/page/host.ts is its side, app/services.ts the types):
//
//   agent   the listener's own coding agent, as they installed and signed in to it: it looks things up on the web and answers in words (Agents.swift)
//   music   songs they pick, drop on the thing, or have in the Music app's folder (Songs.swift)
//   now     what Spotify or Music plays, and play, pause, seek, next and previous there (NowPlaying.swift)
//   files   one folder, in the Finder like any other
//   fetch   https GETs to the hosts below, without cookies
//
// Page → here: {type:"mac", op, id, key, …}. Here → page: {type:"mac", id, value | error} with optional bytes, and
// {type:"mac", event, value} for what happens by itself. The key goes to the first who asks, which is the app's own code:
// a theme that runs in the page later cannot ask for anything.
import AppKit
import UniformTypeIdentifiers

@MainActor
final class Services {
    /// Lyrics and covers of songs that bring none.
    private static let hosts = ["lrclib.net", "itunes.apple.com", "*.mzstatic.com"]

    var reply: (_ event: [String: Any], _ data: Data?) -> Void = { _, _ in }
    private var key = "", closed = false, dropping = false
    /// Given before the page was ready for them.
    private var early: [URL] = []
    private var talks: [Int: AgentSession] = [:], nextTalk = 1
    private lazy var songs = Songs(store: Folders.support.appendingPathComponent("songs.json"))
    private lazy var playing = NowPlaying { [weak self] song in self?.event("now", song ?? NSNull()) }
    private lazy var web = Fetch(hosts: Services.hosts)
    private let folder = Folders.library

    func close() {
        closed = true
        talks.values.forEach { $0.close() }
        talks = [:]
        playing.stop()
    }

    private func event(_ name: String, _ value: Any) { if !closed, !key.isEmpty { reply(["type": "mac", "event": name, "value": value], nil) } }
    private func part(_ id: Int, _ name: String, _ value: Any) { if !closed { reply(["type": "mac", "id": id, "event": name, "value": value], nil) } }
    private func done(_ id: Int, _ value: Any? = nil, data: Data? = nil) { if !closed { reply(["type": "mac", "id": id, "value": value ?? NSNull()], data) } }
    private func failed(_ id: Int, _ why: String) { if !closed { reply(["type": "mac", "id": id, "error": why], nil) } }

    // ---- Songs from the Finder

    func dragging(_ over: Bool) { if dropping { event("drag", over) } }
    func give(_ urls: [URL]) {
        guard dropping else { early += urls; return }
        Task { let list = await songs.add(urls); event("drop", list) }
    }
    static func choose() async -> [URL] {
        if let path = Hooks.song { return [URL(fileURLWithPath: path)] }
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true
        panel.canChooseDirectories = true
        panel.canChooseFiles = true
        panel.allowedContentTypes = [.audio, UTType(filenameExtension: "lrc") ?? .plainText]
        panel.directoryURL = FileManager.default.urls(for: .musicDirectory, in: .userDomainMask).first
        panel.level = .modalPanel
        NSApp.activate()
        return await panel.begin() == .OK ? panel.urls : []
    }

    // ---- What the page asks

    func message(_ m: [String: Any]) {
        guard !closed, let id = m["id"] as? Int, let op = m["op"] as? String else { return }
        if op == "open" {
            guard key.isEmpty else { return failed(id, "Already open") }
            key = UUID().uuidString
            return done(id, key)
        }
        guard !key.isEmpty, m["key"] as? String == key else { return failed(id, "Not open") }
        Task { do { try await run(op, id, m) } catch { failed(id, error.localizedDescription) } }
    }

    private func run(_ op: String, _ id: Int, _ m: [String: Any]) async throws {
        func text(_ name: String) throws -> String { guard let s = m[name] as? String else { throw Failure("\(op) needs \(name)") }; return s }
        switch op {
        // ---- agent
        case "agent.status": done(id, await Agents.status())
        case "agent.open":
            guard let kind = AgentKind(rawValue: try text("with")) else { throw Failure("No such agent: claude, codex or agy") }
            guard talks.count < 4 else { throw Failure("Four conversations are open already") }
            let talk = try await Agents.open(kind, system: m["system"] as? String ?? "", model: m["model"] as? String, effort: m["effort"] as? String)
            guard !closed else { return talk.close() }
            let n = nextTalk
            nextTalk += 1
            talks[n] = talk
            done(id, n)
        case "agent.say":
            guard let n = m["session"] as? Int, let talk = talks[n] else { throw Failure("No such conversation") }
            guard let parts = m["parts"] as? [[String: Any]] else { throw Failure("Nothing to say") }
            done(id, try await talk.say(parts, look: { [weak self] l in self?.part(id, "look", ["kind": l.kind, "what": l.what]) }) { [weak self] more in self?.part(id, "text", more) })
        case "agent.close":
            if let n = m["session"] as? Int { talks.removeValue(forKey: n)?.close() }
            done(id)
        // ---- music
        case "music.pick": let urls = await Services.choose(); done(id, urls.isEmpty ? [] : await songs.add(urls))
        case "music.library": done(id, await songs.library())
        case "music.info": done(id, try await songs.info(try text("file")))
        case "music.read":
            let url = try songs.url(try text("file"))
            done(id, data: try await Task.detached { try contents(url, limit: 400 << 20) }.value)
        case "music.artwork": done(id, data: try await songs.artwork(try text("file")))
        case "music.drop":
            dropping = true
            done(id)
            if !early.isEmpty { give(early); early = [] }
        case "music.undrop": dropping = false; done(id)
        // ---- now
        case "now.watch": playing.start(); done(id)
        case "now.unwatch": playing.stop(); done(id)
        case "now.get": done(id, try await playing.ask() ?? NSNull())
        case "now.toggle": try await playing.toggle(); done(id)
        case "now.next": try await playing.step("next track"); done(id)
        case "now.previous": try await playing.step("previous track"); done(id)
        case "now.seek":
            guard let s = (m["seconds"] as? NSNumber)?.doubleValue, s.isFinite else { throw Failure("now.seek needs seconds") }
            try await playing.seek(max(0, s))
            done(id)
        // ---- files
        case "files.read":
            let url = try inside(try text("path"))
            done(id, FileManager.default.fileExists(atPath: url.path) ? String(decoding: try contents(url, limit: 32 << 20), as: UTF8.self) : nil)
        case "files.bytes":
            let url = try inside(try text("path"))
            done(id, data: FileManager.default.fileExists(atPath: url.path) ? try contents(url, limit: 400 << 20) : nil)
        case "files.write":
            let url = try inside(try text("path"))
            guard url != folder else { throw Failure("A name is needed") }
            guard let data = (m["text"] as? String).map({ Data($0.utf8) }) ?? (m["base64"] as? String).flatMap({ Data(base64Encoded: $0) }) else { throw Failure("Nothing to write") }
            try FileManager.default.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
            try data.write(to: url, options: .atomic)
            done(id)
        case "files.list":
            let url = try inside(m["path"] as? String ?? ""), keys: Set<URLResourceKey> = [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey]
            let list = (try? FileManager.default.contentsOfDirectory(at: url, includingPropertiesForKeys: Array(keys), options: .skipsHiddenFiles)) ?? []
            done(id, list.sorted { $0.lastPathComponent < $1.lastPathComponent }.map { f -> [String: Any] in
                let v = try? f.resourceValues(forKeys: keys)
                return ["name": f.lastPathComponent, "folder": v?.isDirectory ?? false, "bytes": v?.fileSize ?? 0, "changed": (v?.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000]
            })
        case "files.remove":
            let url = try inside(try text("path"))
            guard url != folder else { throw Failure("A name is needed") }
            // To the Trash: a theme is worth more than the disk it takes.
            if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.trashItem(at: url, resultingItemURL: nil) }
            done(id)
        case "files.reveal": reveal(try inside(m["path"] as? String ?? "")); done(id)
        case "fetch":
            let (info, data) = try await web.get(try text("url"))
            part(id, "head", info)
            done(id, data: data)
        default: throw Failure("There is no \(op)")
        }
    }

    func reveal(_ url: URL? = nil) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        NSWorkspace.shared.activateFileViewerSelecting([url.flatMap { FileManager.default.fileExists(atPath: $0.path) ? $0 : nil } ?? folder])
    }

    /// A path in the folder, never outside it, also not through a link.
    private func inside(_ path: String) throws -> URL {
        let parts = path.split(separator: "/").map(String.init), no = Failure("Not a path in the folder: \(path)")
        guard !path.hasPrefix("/"), parts.count <= 8, parts.allSatisfy({ !$0.hasPrefix(".") && $0.utf8.count <= 200 && !$0.contains("\0") && !$0.contains(":") }) else { throw no }
        let url = parts.reduce(folder) { $0.appendingPathComponent($1) }
        let root = folder.resolvingSymlinksInPath().path, real = url.deletingLastPathComponent().resolvingSymlinksInPath().path
        guard parts.isEmpty || real == root || real.hasPrefix(root + "/"), (try? url.resourceValues(forKeys: [.isSymbolicLinkKey]))?.isSymbolicLink != true else { throw no }
        return url
    }
}

func contents(_ url: URL, limit: Int) throws -> Data {
    let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
    guard size <= limit else { throw Failure("\(url.lastPathComponent) is too large (\(size >> 20) MB)") }
    return try Data(contentsOf: url)
}

/// GETs to the hosts named, redirects included.
final class Fetch: NSObject, URLSessionTaskDelegate {
    private let hosts: [String]
    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage = nil
        c.timeoutIntervalForRequest = 25
        c.httpAdditionalHeaders = ["User-Agent": "MusicPlayer/\(appVersion)"]
        return URLSession(configuration: c)
    }()
    init(hosts: [String]) { self.hosts = hosts }

    private func allows(_ url: URL?) -> Bool {
        guard let url, url.scheme == "https", url.user == nil, url.port == nil || url.port == 443, let host = url.host?.lowercased() else { return false }
        return hosts.contains { $0.hasPrefix("*.") ? host.hasSuffix($0.dropFirst()) : host == $0 }
    }
    func get(_ text: String) async throws -> ([String: Any], Data) {
        guard let url = URL(string: text), allows(url) else { throw Failure("Not one of the hosts this app asks: \(text.prefix(120))") }
        let (data, r) = try await session.data(for: URLRequest(url: url), delegate: self)
        guard data.count <= 32 << 20 else { throw Failure("The answer is too large") }
        let h = r as? HTTPURLResponse
        guard allows(h?.url) else { throw Failure("The answer came from another host") }
        return (["status": h?.statusCode ?? 0, "type": h?.mimeType ?? ""], data)
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async -> URLRequest? { allows(request.url) ? request : nil }
}
