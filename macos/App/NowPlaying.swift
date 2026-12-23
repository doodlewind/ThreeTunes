// Spotify and Music say on the system's notification centre when their song changes: no permission, no polling. Asking
// them something, and play, pause and seek, go through AppleScript, which macOS asks the person about once.
import AppKit

@MainActor
final class NowPlaying {
    private let changed: ([String: Any]?) -> Void
    private var observers: [NSObjectProtocol] = []
    private var last: String?
    private static let apps = [("spotify", "com.spotify.client", "com.spotify.client.PlaybackStateChanged"), ("music", "com.apple.Music", "com.apple.Music.playerInfo")]

    init(_ changed: @escaping ([String: Any]?) -> Void) { self.changed = changed }

    func start() {
        guard observers.isEmpty, !Hooks.testing else { return }
        for (app, _, name) in NowPlaying.apps {
            observers.append(DistributedNotificationCenter.default().addObserver(forName: Notification.Name(name), object: nil, queue: .main) { [weak self] note in
                let u = note.userInfo ?? [:]
                MainActor.assumeIsolated { self?.heard(app, u) }
            })
        }
    }
    func stop() { observers.forEach { DistributedNotificationCenter.default().removeObserver($0) }; observers = [] }

    private func heard(_ app: String, _ u: [AnyHashable: Any]) {
        let state = (u["Player State"] as? String ?? "").lowercased()
        guard state != "stopped", let title = u["Name"] as? String else { if last == app || last == nil { changed(nil) }; return }
        // Two players: the one that plays is the one that counts.
        if state != "playing", let last, last != app { return }
        last = app
        let ms = (u["Duration"] as? NSNumber)?.doubleValue ?? (u["Total Time"] as? NSNumber)?.doubleValue ?? 0
        var d: [String: Any] = ["app": app, "playing": state == "playing", "title": title, "artist": u["Artist"] as? String ?? "", "album": u["Album"] as? String ?? "", "duration": ms / 1000, "at": Date().timeIntervalSince1970 * 1000]
        if let p = (u["Playback Position"] as? NSNumber)?.doubleValue { d["position"] = p }
        if let id = u["Track ID"] as? String { d["id"] = id }
        changed(d)
    }

    /// The bundle id of the player to talk to: the one last heard from, or the one that runs. Never one that doesn't.
    private var running: (String, String)? {
        let on = NowPlaying.apps.filter { !NSRunningApplication.runningApplications(withBundleIdentifier: $0.1).isEmpty }
        return (on.first { $0.0 == last } ?? on.first).map { ($0.0, $0.1) }
    }

    private func script(_ app: String, _ lines: String) async throws -> String {
        // A test run never touches what the person listens to, nor has macOS ask them.
        if Hooks.testing { throw Failure("Not in a test run") }
        // `is running` again inside the script: telling an app that has just quit would start it.
        let source = "if application id \"\(app)\" is running then\nwith timeout of 8 seconds\ntell application id \"\(app)\"\n\(lines)\nend tell\nend timeout\nend if"
        let r = try await Command.run("/usr/bin/osascript", ["-e", source], seconds: 120)
        guard r.status == 0 else {
            let said = String(decoding: r.err, as: UTF8.self)
            if said.contains("-1743") { throw Failure("macOS does not let \(appName) ask this player: System Settings → Privacy & Security → Automation → \(appName)") }
            throw Failure(said.trimmingCharacters(in: .whitespacesAndNewlines))
        }
        return String(decoding: r.out, as: UTF8.self).trimmingCharacters(in: .newlines)
    }

    func ask() async throws -> [String: Any]? {
        guard let (app, bundle) = running else { return nil }
        let said = try await script(bundle, "set s to player state as text\nif s is \"stopped\" then return \"\"\nset c to character id 31\nset t to current track\nreturn s & c & (player position as text) & c & (name of t) & c & (artist of t) & c & (album of t) & c & (duration of t as text)")
        let f = said.components(separatedBy: "\u{1f}")
        guard f.count == 6 else { return nil }
        func number(_ s: String) -> Double { Double(s.replacingOccurrences(of: ",", with: ".")) ?? 0 }
        last = app
        // Spotify counts in milliseconds, Music in seconds
        return ["app": app, "playing": f[0] == "playing", "position": number(f[1]), "title": f[2], "artist": f[3], "album": f[4], "duration": app == "spotify" ? number(f[5]) / 1000 : number(f[5]), "at": Date().timeIntervalSince1970 * 1000]
    }
    func toggle() async throws { if let r = running { _ = try await script(r.1, "playpause") } }
    func seek(_ s: Double) async throws { if let r = running { _ = try await script(r.1, "set player position to \(Int(s))") } }
    func step(_ way: String) async throws { if let r = running { _ = try await script(r.1, way) } }
}

