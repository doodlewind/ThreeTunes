// The listener's songs. The page knows them by an id; only this file knows where they are.
import AVFoundation

@MainActor
final class Songs {
    private let store: URL
    private var paths: [String: String]
    private static let audio: Set<String> = ["mp3", "m4a", "aac", "alac", "flac", "wav", "aif", "aiff", "caf", "ogg", "opus", "m4p"]

    init(store: URL) {
        self.store = store
        paths = (try? JSONDecoder().decode([String: String].self, from: Data(contentsOf: store))) ?? [:]
    }

    func url(_ id: String) throws -> URL {
        guard let p = paths[id] else { throw Failure("This song is not known here") }
        guard FileManager.default.fileExists(atPath: p) else { throw Failure("\(URL(fileURLWithPath: p).lastPathComponent) is not where it was") }
        return URL(fileURLWithPath: p)
    }

    /// The person chose these: files, or folders with songs in them.
    func add(_ urls: [URL]) async -> [[String: Any]] {
        let found = await Task.detached { Songs.expand(urls) }.value
        for u in found { paths[Songs.id(u)] = u.path }
        try? FileManager.default.createDirectory(at: store.deletingLastPathComponent(), withIntermediateDirectories: true)
        try? JSONEncoder().encode(paths).write(to: store, options: .atomic)
        return await describe(found)
    }

    /// The Music app's own folder. Nothing else is searched.
    func library() async -> [[String: Any]] {
        let music = FileManager.default.urls(for: .musicDirectory, in: .userDomainMask)[0]
        let folders = ["Music/Media.localized/Music", "Music/Media/Music", "iTunes/iTunes Media/Music", "iTunes/iTunes Music"].map { music.appendingPathComponent($0, isDirectory: true) }
        return await add(folders.filter { FileManager.default.fileExists(atPath: $0.path) })
    }

    private func describe(_ urls: [URL]) async -> [[String: Any]] {
        await withTaskGroup(of: (Int, [String: Any]).self) { group in
            var out = [[String: Any]?](repeating: nil, count: urls.count), next = 0
            func start() { if next < urls.count { let i = next; next += 1; group.addTask { (i, await Songs.summary(urls[i])) } } }
            for _ in 0..<8 { start() }
            for await (i, d) in group { out[i] = d; start() }
            return out.compactMap { $0 }
        }
    }

    nonisolated static func id(_ u: URL) -> String { String(sha256(Data(u.standardizedFileURL.path.utf8)).prefix(20)) }

    nonisolated private static func expand(_ urls: [URL]) -> [URL] {
        var out: [URL] = []
        for u in urls {
            var folder: ObjCBool = false
            guard FileManager.default.fileExists(atPath: u.path, isDirectory: &folder) else { continue }
            if !folder.boolValue { out.append(u); continue }
            let e = FileManager.default.enumerator(at: u, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles, .skipsPackageDescendants])
            while let f = e?.nextObject() as? URL, out.count < 5000 { if audio.contains(f.pathExtension.lowercased()) { out.append(f) } }
        }
        return out
    }

    nonisolated private static func kind(_ u: URL) -> String {
        let e = u.pathExtension.lowercased()
        return audio.contains(e) ? "audio" : ["lrc", "txt"].contains(e) ? "text" : ["jpg", "jpeg", "png", "webp"].contains(e) ? "image" : "other"
    }

    nonisolated private static func summary(_ u: URL) async -> [String: Any] {
        var d: [String: Any] = ["id": id(u), "name": u.lastPathComponent, "bytes": (try? u.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0, "kind": kind(u)]
        guard kind(u) == "audio" else { return d }
        let asset = AVURLAsset(url: u)
        if let (all, length, locked) = try? await asset.load(.commonMetadata, .duration, .hasProtectedContent) {
            for item in all {
                guard let k = item.commonKey, let name = [AVMetadataKey.commonKeyTitle: "title", .commonKeyArtist: "artist", .commonKeyAlbumName: "album"][k], d[name] == nil,
                      let s = try? await item.load(.stringValue), !s.isEmpty else { continue }
                d[name] = s
            }
            if length.seconds.isFinite, length.seconds > 0 { d["duration"] = length.seconds }
            if locked || u.pathExtension.lowercased() == "m4p" { d["protected"] = true }
        }
        return d
    }

    func info(_ id: String) async throws -> [String: Any] {
        let u = try url(id)
        return await Task.detached {
            var d = await Songs.summary(u)
            let asset = AVURLAsset(url: u)
            // Words: a .lrc beside the song first (it has times), then the file's own.
            let beside = u.deletingPathExtension().appendingPathExtension("lrc")
            if let data = try? contents(beside, limit: 1 << 20) { d["lyrics"] = Songs.words(data) }
            else if let s = try? await asset.load(.lyrics), !s.isEmpty { d["lyrics"] = s }
            var art = false
            if let all = try? await asset.load(.metadata) {
                for item in all {
                    if item.commonKey == .commonKeyArtwork { art = true }
                    if item.identifier == .iTunesMetadataBeatsPerMin || item.identifier == .id3MetadataBeatsPerMinute, let n = try? await item.load(.numberValue), n.doubleValue > 30 { d["bpm"] = n }
                }
            }
            d["artwork"] = art
            return d
        }.value
    }

    func artwork(_ id: String) async throws -> Data? {
        let u = try url(id)
        return await Task.detached {
            guard let all = try? await AVURLAsset(url: u).load(.commonMetadata) else { return nil }
            for item in all where item.commonKey == .commonKeyArtwork { if let d = try? await item.load(.dataValue) { return d } }
            return nil
        }.value
    }

    /// Lyrics files come in what the computers of their time used.
    nonisolated static func words(_ data: Data) -> String {
        if let s = String(data: data, encoding: .utf8) { return s.hasPrefix("\u{feff}") ? String(s.dropFirst()) : s }
        if data.starts(with: [0xff, 0xfe]) || data.starts(with: [0xfe, 0xff]), let s = String(data: data, encoding: .utf16) { return s }
        let gb = String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(CFStringEncoding(CFStringEncodings.GB_18030_2000.rawValue)))
        return String(data: data, encoding: .shiftJIS) ?? String(data: data, encoding: gb) ?? String(decoding: data, as: UTF8.self)
    }
}

