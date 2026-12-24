// The listener's sound files: which there are, what they say about themselves, and what they sound like.
import AVFoundation
import CryptoKit
import ImageIO
import UniformTypeIdentifiers

final class Music: Sendable {
    static let kinds: Set<String> = ["mp3", "flac", "m4a", "aac", "alac", "wav", "aif", "aiff", "caf", "ogg", "opus", "m4p"]
    private let tags = Worker("tags"), ear = Worker("ear")

    /// The sound files under these folders and files, folders in the Finder's order.
    func find(_ paths: [String]) async -> [[String: Any]] {
        let found: [(String, Int, Double)] = await Task.detached(priority: .userInitiated) {
            let fm = FileManager.default, keys: [URLResourceKey] = [.fileSizeKey, .contentModificationDateKey, .isRegularFileKey]
            var out: [URL] = []
            for p in paths {
                let u = URL(fileURLWithPath: p)
                var folder: ObjCBool = false
                guard fm.fileExists(atPath: p, isDirectory: &folder) else { continue }
                if !folder.boolValue { if Music.kinds.contains(u.pathExtension.lowercased()) { out.append(u) }; continue }
                guard let all = fm.enumerator(at: u, includingPropertiesForKeys: keys, options: [.skipsHiddenFiles, .skipsPackageDescendants]) else { continue }
                var here: [URL] = []
                for case let f as URL in all where here.count < 50_000 { if Music.kinds.contains(f.pathExtension.lowercased()) { here.append(f) } }
                out += here.sorted { $0.path.localizedStandardCompare($1.path) == .orderedAscending }
            }
            return out.compactMap { u in
                guard let v = try? u.resourceValues(forKeys: Set(keys)), v.isRegularFile == true else { return nil }
                return (u.path, v.fileSize ?? 0, ((v.contentModificationDate?.timeIntervalSince1970 ?? 0) * 1000).rounded())
            }
        }.value
        return found.map { ["path": $0.0, "bytes": $0.1, "changed": $0.2] }
    }

    func facts(_ path: String) async throws -> [String: Any] {
        let url = URL(fileURLWithPath: path)
        var d = jsonObject(try await tags.facts(url)) ?? [:]
        let kind = d.removeValue(forKey: "kind") as? String
        d["path"] = path
        // Words beside the song come first: they have times.
        if let data = try? Data(contentsOf: url.deletingPathExtension().appendingPathExtension("lrc")), data.count < 1 << 20 { d["lyrics"] = Music.words(data) }
        let asset = AVURLAsset(url: url)
        if let (length, locked) = try? await asset.load(.duration, .hasProtectedContent) {
            if length.seconds.isFinite, length.seconds > 0 { d["duration"] = (length.seconds * 1000).rounded() / 1000 }
            if locked { d["locked"] = true }
        }
        if url.pathExtension.lowercased() == "m4p" { d["locked"] = true }
        // Kinds the tag reader does not know.
        if kind == "other", let all = try? await asset.load(.commonMetadata) {
            for item in all {
                guard let k = item.commonKey, let name = [AVMetadataKey.commonKeyTitle: "title", .commonKeyArtist: "artist", .commonKeyAlbumName: "album"][k], d[name] == nil, let s = try? await item.load(.stringValue), !s.isEmpty else { continue }
                d[name] = s
            }
        }
        if d["duration"] == nil { d["duration"] = 0 }
        return d
    }

    /// Lyrics files come in what the computers of their time used.
    private static func words(_ data: Data) -> String {
        if let s = String(data: data, encoding: .utf8) { return s.hasPrefix("\u{feff}") ? String(s.dropFirst()) : s }
        if data.starts(with: [0xff, 0xfe]) || data.starts(with: [0xfe, 0xff]), let s = String(data: data, encoding: .utf16) { return s }
        let gb = String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(CFStringEncoding(CFStringEncodings.GB_18030_2000.rawValue)))
        return String(data: data, encoding: .shiftJIS) ?? String(data: data, encoding: gb) ?? String(decoding: data, as: UTF8.self)
    }

    static func parts(_ raw: Any?) -> [Range<Int>] {
        (raw as? [[String: Any]] ?? []).compactMap { p in
            guard let at = (p["at"] as? NSNumber)?.intValue, let n = (p["length"] as? NSNumber)?.intValue, at >= 0, n >= 0 else { return nil }
            return at..<(at + n)
        }
    }
    func hash(_ path: String, _ ranges: [Range<Int>]) async throws -> String {
        try await Task.detached(priority: .utility) {
            let data = try Data(contentsOf: URL(fileURLWithPath: path), options: .alwaysMapped)
            var sum = SHA256()
            for r in ranges { var at = min(r.lowerBound, data.count); let end = min(r.upperBound, data.count); while at < end { let to = min(end, at + 1 << 20); sum.update(data: data[at..<to]); at = to } }
            return sum.finalize().map { String(format: "%02x", $0) }.joined()
        }.value
    }
    func part(_ path: String, _ ranges: [Range<Int>]) async throws -> Data {
        guard let r = ranges.first, r.count <= 32 << 20 else { throw Failure("Not a part of a file") }
        return try await Task.detached { let data = try Data(contentsOf: URL(fileURLWithPath: path), options: .alwaysMapped); return data.subdata(in: min(r.lowerBound, data.count)..<min(r.upperBound, data.count)) }.value
    }

    /// Listens to all of it.
    func study(_ file: URL, _ lines: String) async throws -> (study: Any, table: Data, print: Data) {
        let (channels, rate) = try await Task.detached(priority: .utility) { try Music.decode(file) }.value, r = try await ear.study(channels, rate: rate, lines: lines)
        return (jsonObject(r.study) ?? [:], r.table, r.print)
    }
    /// 44.1 kHz, two channels at most; what goes on for more than a quarter of an hour in one channel at half of that.
    private static func decode(_ file: URL) throws -> ([Data], Double) {
        let f = try AVAudioFile(forReading: file), from = f.processingFormat, seconds = Double(f.length) / from.sampleRate, long = seconds > 900
        guard seconds < 7200 else { throw Failure("Too long to listen to") }
        let rate = long ? 22050.0 : 44100, n = long ? 1 : min(2, from.channelCount)
        guard let to = AVAudioFormat(standardFormatWithSampleRate: rate, channels: n), let converter = AVAudioConverter(from: from, to: to),
              let piece = AVAudioPCMBuffer(pcmFormat: from, frameCapacity: 1 << 16), let out = AVAudioPCMBuffer(pcmFormat: to, frameCapacity: 1 << 16) else { throw Failure("This sound cannot be read") }
        converter.downmix = true
        var channels = [Data](repeating: Data(capacity: Int(seconds * rate + rate) * 4), count: Int(n)), failed: Error?
        while true {
            var error: NSError?
            let status = converter.convert(to: out, error: &error) { _, state in
                do {
                    if f.framePosition >= f.length { state.pointee = .endOfStream; return nil }
                    try f.read(into: piece)
                    state.pointee = piece.frameLength > 0 ? .haveData : .endOfStream
                    return piece.frameLength > 0 ? piece : nil
                } catch { failed = error; state.pointee = .endOfStream; return nil }
            }
            if let error { throw error }
            if out.frameLength > 0, let p = out.floatChannelData { for c in 0..<Int(n) { channels[c].append(UnsafeBufferPointer(start: p[c], count: Int(out.frameLength))) } }
            if status != .haveData { break }
        }
        // (a file cut short is still heard up to there)
        if let failed, channels[0].isEmpty { throw failed }
        return (channels, rate)
    }
    func compare(_ mine: Data, _ theirs: [(String, Data)]) async throws -> Any { jsonObject(try await ear.same(mine, theirs)) ?? [:] }

    /// As a JPEG no larger than `most`, base64.
    func picture(_ data: Data, _ most: Int) async throws -> String? {
        await Task.detached {
            guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                  let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [kCGImageSourceCreateThumbnailFromImageAlways: true, kCGImageSourceCreateThumbnailWithTransform: true, kCGImageSourceThumbnailMaxPixelSize: most] as CFDictionary) else { return nil }
            let out = NSMutableData()
            guard let to = CGImageDestinationCreateWithData(out, UTType.jpeg.identifier as CFString, 1, nil) else { return nil }
            CGImageDestinationAddImage(to, image, [kCGImageDestinationLossyCompressionQuality: 0.85] as CFDictionary)
            return CGImageDestinationFinalize(to) ? (out as Data).base64EncodedString() : nil
        }.value
    }
}
