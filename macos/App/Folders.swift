// Where things are: the page and its files in the app, the listener's in Application Support.
import CryptoKit
import Foundation

enum Folders {
    /// APP_DATA=<folder>: a test run's own (Hooks.swift).
    static let support: URL = {
        let base = Hooks.data ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent(appName, isDirectory: true)
        try? FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        return base
    }()
    /// What the page may read and write (`files`): the list, what is known of each song, and a folder for each theme made.
    static let library = support.appendingPathComponent("Library", isDirectory: true)
}

/// The page's files, in the app (tools/macos.ts puts them there). To the page they are at https://app.local/.
enum Package {
    static let origin = URL(string: "https://app.local/index.html")!
    private static let folder = Bundle.main.resourceURL!.appendingPathComponent("app", isDirectory: true)

    static func script(_ name: String) throws -> String {
        let url = Bundle.main.resourceURL!.appendingPathComponent("page/\(name)")
        guard let text = try? String(contentsOf: url, encoding: .utf8) else { throw Failure("\(name) is missing from the app") }
        return text
    }
    /// What the player is told of the page: ThreeRT's files.json, which `threert package` wrote.
    static func game() throws -> [String: Any] {
        guard let data = try? Data(contentsOf: folder.appendingPathComponent("files.json")), let plan = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
              let modules = plan["modules"], let entry = plan["entry"] else { throw Failure("The page is missing from the app") }
        return ["slug": "app", "id": "app", "title": appName, "entry": entry, "renderer": plan["renderer"] ?? "webgpu", "input": plan["input"] ?? [:], "revision": ["modules": modules]]
    }
    /// A file the page fetches, and its type; nil when there is none.
    static func file(_ text: String) -> (Data, String)? {
        guard let url = URL(string: text)?.standardized, url.scheme == "https", url.host == origin.host else { return nil }
        let parts = url.path.split(separator: "/").map(String.init)
        guard !parts.isEmpty, parts.allSatisfy({ !$0.hasPrefix(".") && !$0.contains("\\") }) else { return nil }
        let at = parts.reduce(folder) { $0.appendingPathComponent($1) }
        return (try? Data(contentsOf: at)).map { ($0, types[at.pathExtension.lowercased()] ?? "application/octet-stream") }
    }
    private static let types = ["js": "text/javascript", "html": "text/html", "json": "application/json", "txt": "text/plain", "png": "image/png", "jpg": "image/jpeg", "webp": "image/webp", "m4a": "audio/mp4"]
}

/// The page's localStorage: one small file, written a moment after it changed.
@MainActor
final class Storage {
    private let file = Folders.support.appendingPathComponent("page.json")
    private(set) lazy var text = (try? String(contentsOf: file, encoding: .utf8)) ?? "{}"
    private var waiting = false
    func set(_ value: String) {
        guard value != text, value.utf8.count < 1 << 20 else { return }
        text = value
        if waiting { return }
        waiting = true
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) { MainActor.assumeIsolated { self.save() } }
    }
    func save() {
        guard waiting else { return }
        waiting = false
        try? text.write(to: file, atomically: true, encoding: .utf8)
    }
}

func json(_ object: Any) -> String { (try? JSONSerialization.data(withJSONObject: object, options: .fragmentsAllowed)).map { String(decoding: $0, as: UTF8.self) } ?? "{}" }
func sha256(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }
