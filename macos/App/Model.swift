// How things are, for the windows: the parts the core tells (core/app.ts, `state`), and the acts it takes.
import AppKit
import Observation
import SwiftUI

struct Offer: Codable, Equatable { var text: String, action: String?, progress: Double? }
struct Now: Codable, Equatable {
    var kind = "tune", song: String?, title = "", artist = "", album = "", duration = 0.0, playing = false, time = 0.0, at = 0.0
    var theme: String?, themeName = "", made = false, why = "", suited: String?, offer: Offer?, notice: String?
    var volume = 0.9, muted = false, shuffle = false, `repeat` = "all", eq: [Double] = [], eqOn = true, words = "", cover: String?, box: [Double]?, classic = true
    /// Seconds into the song at this moment.
    func seconds(_ date: Date = .now) -> Double { min(max(0, time + (playing ? date.timeIntervalSince1970 - at / 1000 : 0)), duration > 0 ? duration : .infinity) }
}
struct SongRow: Codable, Equatable, Identifiable {
    var id: String, key: String, path: String, title: String, artist: String, album: String, duration: Double, added: Double
    var theme: String?, themeName: String, why: String, chosen: String?, lost: Bool, locked: Bool
    var playable: Bool { !lost && !locked }
}
struct QueueState: Codable, Equatable { var items: [String] = [], at = -1 }
struct TrackRow: Codable, Equatable { var title: String, artist: String, album: String, duration: Double, theme: String?, song: String? }
struct CollectionRow: Codable, Equatable, Identifiable {
    var id: String, kind: String, from: String, page: String?, at: String, name: String, note: String, author: String, license: String, album: Bool, off: Bool, problems: [String], commit: String?, newer: Bool, themes: [String], tracks: [TrackRow]
    var removable: Bool { kind == "github" || kind == "folder" }
}
struct Source: Codable, Equatable { var title: String, url: String }
struct Findings: Codable, Equatable { var song: String, background: String, heart: String, sources: [Source] }
struct ThemeRow: Codable, Equatable, Identifiable {
    var id: String, collection: String, name: String, note: String, author: String, license: String, title: String, artist: String, duration: Double, poster: String?, at: String, colors: [String], song: String?, broken: String?, before: Bool, findings: Findings?
}
struct PlayerRow: Codable, Equatable, Identifiable { var id: String, name: String, note: String, poster: String? }
struct ShelfState: Codable, Equatable { var collections: [CollectionRow] = [], themes: [ThemeRow] = [], players: [PlayerRow] = [] }
struct Condition: Codable, Equatable { var `is`: String?, contains: String? }
struct Rule: Codable, Equatable { var when: [String: Condition], use: String, off: Bool? = nil }
struct Matching: Codable, Equatable { var automatic = "any", rules: [Rule] = [], songs: [String: String] = [:] }
struct SettingsState: Codable, Equatable {
    struct Library: Codable, Equatable { var folders: [String] = [] }
    struct Lyrics: Codable, Equatable { var online = true }
    struct Making: Codable, Equatable { var agent = "", careful = false }
    var player = "quiet", library = Library(), lyrics = Lyrics(), matching = Matching(), making = Making(), problems: [String] = []
}
struct Agent: Codable, Equatable, Identifiable { var id: String, name: String, installed: Bool, signedIn: Bool, version: String?, problem: String?, get: String, signIn: String; var ready: Bool { installed && signedIn } }
struct AgentsState: Codable, Equatable { var list: [Agent] = [], looking = false, asked = false }
struct WorkRow: Codable, Equatable, Identifiable { var id: String, text: String, done: Int, of: Int, error: String? }
struct MakingState: Codable, Equatable {
    struct Idea: Codable, Equatable { var name: String, idea: String, palette: [String] }
    struct Looked: Codable, Equatable { var kind: String, what: String }
    var title: String, artist: String, song: String, changing: String?, agent: String, step: String, text: String, share: Double, since: Double, error: String, shot: String, idea: Idea?, findings: Findings?, looked: [Looked], says: String, code: String, lines: Int
}

@MainActor
@Observable
final class Model {
    static let shared = Model()
    private init() {}
    /// Brings the thing on the desktop to the front.
    @ObservationIgnored var summon: () -> Void = {}
    // (@Observable wants a line for each)
    private(set) var now = Now()
    private(set) var songs: [SongRow] = []
    private(set) var queue = QueueState()
    private(set) var shelf = ShelfState()
    private(set) var settings = SettingsState()
    private(set) var agents = AgentsState()
    private(set) var making: MakingState?
    private(set) var work: [WorkRow] = []
    @ObservationIgnored private(set) var byId: [String: SongRow] = [:]
    @ObservationIgnored var core: Core?
    /// What the windows ask of each other.
    var page: Sidebar.Page = .songs
    var asks: Asks?
    /// The folder themes were just written into.
    var shared: String?
    enum Asks: Equatable, Identifiable { case collection, share([String]); var id: String { "\(self)" } }

    func act(_ name: String, _ args: [String: Any] = [:]) { core?.act(name, args) }
    func theme(_ id: String?) -> ThemeRow? { id.flatMap { id in shelf.themes.first { $0.id == id } } }
    func song(_ id: String?) -> SongRow? { id.flatMap { byId[$0] } }
    func work(_ id: String) -> WorkRow? { work.first { $0.id == id } }

    func told(_ part: String, _ json: String) {
        let data = Data(json.utf8), read = JSONDecoder()
        do {
            switch part {
            case "now": now = try read.decode(Now.self, from: data)
            case "songs": let l = try read.decode([SongRow].self, from: data); byId = Dictionary(l.map { ($0.id, $0) }) { $1 }; songs = l
            case "queue": queue = try read.decode(QueueState.self, from: data)
            case "shelf": shelf = try read.decode(ShelfState.self, from: data)
            case "settings": settings = try read.decode(SettingsState.self, from: data)
            case "agents": agents = try read.decode(AgentsState.self, from: data)
            case "making": making = try read.decode(MakingState?.self, from: data)
            case "work": work = try read.decode([WorkRow].self, from: data)
            default: break
            }
        } catch { NSLog("model: %@: %@", part, "\(error)") }
    }

    // ---- Pictures

    @ObservationIgnored private let pictures = NSCache<NSString, NSImage>()
    /// A poster or a cover, by the core's path.
    func picture(_ path: String?) -> NSImage? {
        guard let path else { return nil }
        guard let url = try? Files.shared.place(path), let changed = try? url.resourceValues(forKeys: [.contentModificationDateKey]).contentModificationDate else { return nil }
        let key = "\(path)|\(changed.timeIntervalSince1970)" as NSString
        if let p = pictures.object(forKey: key) { return p }
        guard let p = NSImage(contentsOf: url) else { return nil }
        pictures.setObject(p, forKey: key)
        return p
    }

    // ---- Panels of the system's

    func addSongs(play: Bool = false) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = true; panel.canChooseDirectories = true; panel.canChooseFiles = true
        panel.allowedContentTypes = [.audio]
        panel.prompt = "Add"; panel.message = "Choose songs, or folders with songs in them. They stay where they are."
        panel.directoryURL = FileManager.default.urls(for: .musicDirectory, in: .userDomainMask).first
        ask(panel) { self.act("add", ["paths": panel.urls.map(\.path), "play": play]) }
    }
    func addFolder() {
        choose("Add Folder", "This folder is looked through at every start: new songs in it come by themselves.") { self.act("folder", ["path": $0.path]) }
    }
    func addThemesFolder() {
        choose("Add", "A folder with a threert.json: themes you write yourself, or a repository you have here.") { self.act("collect", ["from": $0.path]) }
    }
    func shareTo(_ then: @escaping (URL) -> Void) { choose("Choose", "The themes are written into a new folder in here.") { then($0) } }
    private func choose(_ prompt: String, _ message: String, _ then: @escaping (URL) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true; panel.canChooseFiles = false; panel.canCreateDirectories = true
        panel.prompt = prompt; panel.message = message
        ask(panel) { if let u = panel.url { then(u) } }
    }
    private func ask(_ panel: NSOpenPanel, _ then: @escaping () -> Void) {
        if Hooks.testing { return }
        NSApp.activate()
        if let window = NSApp.keyWindow, window.styleMask.contains(.titled) { panel.beginSheetModal(for: window) { if $0 == .OK { then() } } } else { panel.level = .modalPanel; panel.begin { if $0 == .OK { then() } } }
    }
    func reveal(_ path: String) { if let u = try? Files.shared.place(path) { NSWorkspace.shared.activateFileViewerSelecting([u]) } }
}

func clock(_ seconds: Double) -> String {
    guard seconds.isFinite, seconds > 0 else { return "0:00" }
    let s = Int(seconds.rounded(.down))
    return s >= 3600 ? String(format: "%d:%02d:%02d", s / 3600, s / 60 % 60, s % 60) : String(format: "%d:%02d", s / 60, s % 60)
}
extension Color {
    init(hex: String) { let v = UInt32(hex.dropFirst(), radix: 16) ?? 0x808080; self.init(.sRGB, red: Double(v >> 16 & 255) / 255, green: Double(v >> 8 & 255) / 255, blue: Double(v & 255) / 255) }
}
