// Where files are. The core names them by path:
//
//   songs.json, known/…      in the app's folder in Application Support
//   app:themes/…             in the app itself, only to be read
//   /Users/…                 the listener's songs and folders of themes, only to be read; written to only where they said so
//
// The stage gets no path: it gets an address that stands for one file (`address`).
import CryptoKit
import Foundation

let appName = Bundle.main.object(forInfoDictionaryKey: "CFBundleName") as? String ?? "Player"
let appVersion = Bundle.main.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
func hex(_ data: Data) -> String { SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined() }

final class Files: @unchecked Sendable {
    static let shared = Files()
    static let resources = Bundle.main.resourceURL!
    let support: URL
    private let fm = FileManager.default, lock = NSLock()
    /// Folders the listener chose to write into.
    private var granted: [String] = []
    private var addresses: [String: String] = [:], tokens: [String: String] = [:]

    private init() {
        support = (Hooks.data ?? fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent(appName, isDirectory: true)).standardizedFileURL
        try? fm.createDirectory(at: support, withIntermediateDirectories: true)
    }

    func grant(_ folder: URL) { lock.withLock { granted.append(folder.standardizedFileURL.path) } }

    func place(_ path: String, writing: Bool = false) throws -> URL {
        let parts = path.split(separator: "/", omittingEmptySubsequences: true)
        guard !path.isEmpty, !path.contains("\0"), !parts.contains(".."), !parts.contains(".") else { throw Failure("Not a path: \(path.prefix(200))") }
        if path.hasPrefix("app:") {
            guard !writing else { throw Failure("The app does not change itself") }
            return Files.resources.appendingPathComponent(String(path.dropFirst(4)))
        }
        if path.hasPrefix("/") {
            if writing, !lock.withLock({ granted.contains { path == $0 || path.hasPrefix($0 + "/") } }) { throw Failure("\(path) was not chosen for writing") }
            return URL(fileURLWithPath: path)
        }
        return support.appendingPathComponent(path)
    }
    func data(_ path: String) throws -> Data { try Data(contentsOf: place(path), options: .mappedIfSafe) }
    func read(_ path: String) throws -> String? {
        let url = try place(path)
        guard fm.fileExists(atPath: url.path) else { return nil }
        let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
        guard size <= 64 << 20 else { throw Failure("\(url.lastPathComponent) is too large") }
        return String(decoding: try Data(contentsOf: url), as: UTF8.self)
    }
    func write(_ path: String, _ data: Data) throws { try write(place(path, writing: true), data) }
    func write(_ url: URL, _ data: Data) throws {
        try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        try data.write(to: url, options: .atomic)
    }
    func copy(_ from: String, _ to: String) throws { try write(to, try Data(contentsOf: place(from))) }
    func remove(_ path: String, trash: Bool) throws {
        let url = try place(path, writing: true)
        guard fm.fileExists(atPath: url.path) else { return }
        if trash { try fm.trashItem(at: url, resultingItemURL: nil) } else { try fm.removeItem(at: url) }
    }
    func move(_ from: String, _ to: String) throws {
        let to = try place(to, writing: true)
        try fm.createDirectory(at: to.deletingLastPathComponent(), withIntermediateDirectories: true)
        try fm.moveItem(at: place(from, writing: true), to: to)
    }
    func list(_ path: String) throws -> [[String: Any]] {
        let keys: Set<URLResourceKey> = [.isDirectoryKey, .fileSizeKey, .contentModificationDateKey]
        return try fm.contentsOfDirectory(at: place(path), includingPropertiesForKeys: Array(keys), options: .skipsHiddenFiles).map { f in
            let v = try? f.resourceValues(forKeys: keys)
            return ["name": f.lastPathComponent, "folder": v?.isDirectory ?? false, "bytes": v?.fileSize ?? 0, "changed": (v?.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000]
        }
    }

    // ---- For the stage

    /// An address that nobody can guess: the page may open what it was told of, and nothing else.
    func address(_ path: String) -> String {
        lock.withLock {
            let token = tokens[path] ?? UUID().uuidString
            tokens[path] = token; addresses[token] = path
            return "\(PageContent.origin)-/\(token)/file.\((path as NSString).pathExtension)"
        }
    }
    /// What PageContent.more answers. Called on any thread.
    func addressed(_ path: String) -> (Data, String)? {
        let parts = path.split(separator: "/")
        guard parts.count >= 2, parts[0] == "-", let file = lock.withLock({ addresses[String(parts[1])] }), let url = try? place(file), let data = try? Data(contentsOf: url, options: .mappedIfSafe) else { return nil }
        return (data, PageContent.mime(url.pathExtension))
    }
}
