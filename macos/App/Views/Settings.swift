// Settings. All of it is also in settings.json, which can be changed by hand (docs/SETTINGS.md).
import SwiftUI

struct GeneralSettings: View {
    private let model = Model.shared
    var body: some View {
        let s = model.settings
        Form {
            Section {
                Picker("Player for songs without a theme", selection: Binding(get: { s.player }, set: { model.act("settings", ["player": $0]) })) { ForEach(model.shelf.players) { Text($0.name).tag($0.id) } }
            }
            Section {
                Toggle("Look for words and covers on the web", isOn: Binding(get: { s.lyrics.online }, set: { model.act("settings", ["lyrics": ["online": $0]]) }))
            } footer: { Text("Asks LRCLIB and the iTunes catalogue with a song's title and artist when its file has none. An .lrc file beside a song always comes first.").font(.caption).foregroundStyle(.secondary) }
            Section {
                ForEach(s.library.folders, id: \.self) { f in
                    HStack { Image(systemName: "folder"); Text((f as NSString).abbreviatingWithTildeInPath).lineLimit(1).truncationMode(.middle); Spacer(); Button { model.act("unfolder", ["path": f, "forget": true]) } label: { Image(systemName: "minus.circle") }.buttonStyle(.borderless).help("Do not look here any more").accessibilityLabel("Remove") }
                }
                Button("Add a Folder…") { model.addFolder() }
            } header: { Text("Folders with songs") } footer: { Text("Looked through at every start and whenever the app comes to the front.").font(.caption).foregroundStyle(.secondary) }
            Section {
                HStack { Text("Everything here is in one file."); Spacer(); Button("Show settings.json") { model.act("settings"); model.reveal("settings.json") } }
                ForEach(s.problems, id: \.self) { Label($0, systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange).textSelection(.enabled) }
            }
        }.formStyle(.grouped)
    }
}

struct MatchingSettings: View {
    private let model = Model.shared
    var body: some View {
        let m = model.settings.matching
        Form {
            Section {
                Picker("Find themes by themselves", selection: Binding(get: { m.automatic }, set: { v in change { $0.automatic = v } })) {
                    Text("For the song, whichever recording").tag("any")
                    Text("Only for the very same recording").tag("same")
                    Text("Never").tag("off")
                }
            } footer: { Text("The same recording is known by its sound: a hash of the file, its ISRC, or a fingerprint. The same song by title and artist. When several themes fit, one made here comes first, then the collections in the order of the sidebar.").font(.caption).foregroundStyle(.secondary) }
            Section {
                ForEach(Array(m.rules.enumerated()), id: \.offset) { i, r in
                    RuleRow(rule: r, first: i == 0, last: i == m.rules.count - 1) { n in change { $0.rules[i] = n } } move: { by in change { $0.rules.swapAt(i, i + by) } } remove: { change { $0.rules.remove(at: i) } }
                }
                Button("Add a Rule") { change { $0.rules.append(Rule(when: ["artist": Condition(contains: model.now.artist.isEmpty ? "…" : model.now.artist)], use: "player")) } }
            } header: { Text("Rules") } footer: { Text("Asked before anything else, from the top; the first that fits counts.").font(.caption).foregroundStyle(.secondary) }
            Section("Chosen for a song") {
                let own = model.songs.filter { $0.chosen != nil }, rest = m.songs.count - own.count
                if own.isEmpty, rest <= 0 { Text("What you choose for one song in the library is listed here.").foregroundStyle(.secondary) }
                ForEach(own) { s in
                    HStack { VStack(alignment: .leading, spacing: 1) { Text(s.title).lineLimit(1); Text(s.artist).font(.caption).foregroundStyle(.secondary) }; Spacer(); Text(model.named(s.chosen)).foregroundStyle(.secondary); Button { model.act("wear", ["song": s.id, "use": NSNull()]) } label: { Image(systemName: "minus.circle") }.buttonStyle(.borderless).help("Back to automatic").accessibilityLabel("Back to automatic") }
                }
                if rest > 0 { Text("And \(rest) for songs that are not in the library now.").font(.caption).foregroundStyle(.secondary) }
            }
        }.formStyle(.grouped)
    }
    private func change(_ f: (inout Matching) -> Void) {
        var m = model.settings.matching
        f(&m)
        if let d = try? JSONEncoder().encode(m), let o = jsonObject(String(decoding: d, as: UTF8.self)) { model.act("settings", ["matching": o]) }
    }
}

/// When … use ….
private struct RuleRow: View {
    private let model = Model.shared
    let rule: Rule, first: Bool, last: Bool, set: (Rule) -> Void, move: (Int) -> Void, remove: () -> Void
    private static let fields = ["title", "artist", "album", "file", "folder"]
    var body: some View {
        let used = Self.fields.filter { rule.when[$0] != nil }
        VStack(alignment: .leading, spacing: 6) {
            ForEach(used, id: \.self) { f in
                let c = rule.when[f]!
                HStack(spacing: 6) {
                    Text(f == used.first ? "When" : "and").foregroundStyle(.secondary).frame(width: 36, alignment: .trailing)
                    Picker("", selection: Binding(get: { f }, set: { n in var r = rule; r.when[n] = r.when.removeValue(forKey: f); set(r) })) { ForEach(Self.fields.filter { $0 == f || !used.contains($0) }, id: \.self) { Text(Self.name($0)).tag($0) } }.labelsHidden().frame(width: 88)
                    Picker("", selection: Binding(get: { c.is != nil }, set: { is_ in let v = c.is ?? c.contains ?? ""; var r = rule; r.when[f] = is_ ? Condition(is: v) : Condition(contains: v); set(r) })) { Text("contains").tag(false); Text("is").tag(true) }.labelsHidden().frame(width: 92)
                    Committed(text: c.is ?? c.contains ?? "") { v in var r = rule; r.when[f] = c.is != nil ? Condition(is: v) : Condition(contains: v); set(r) }
                    if used.count > 1 { Button { var r = rule; r.when[f] = nil; set(r) } label: { Image(systemName: "minus.circle") }.buttonStyle(.borderless).accessibilityLabel("Remove this condition") }
                }
            }
            HStack(spacing: 6) {
                Text("use").foregroundStyle(.secondary).frame(width: 36, alignment: .trailing)
                Menu(model.named(rule.use)) { UseMenu(use: rule.use, automatic: nil) { u in var r = rule; r.use = u ?? "player"; set(r) } }.fixedSize()
                Spacer()
                Menu {
                    if used.count < Self.fields.count { Button("Add a Condition") { var r = rule; if let f = Self.fields.first(where: { r.when[$0] == nil }) { r.when[f] = Condition(contains: "…") }; set(r) } }
                    Button(rule.off == true ? "Use This Rule" : "Leave It Out for Now") { var r = rule; r.off = rule.off == true ? nil : true; set(r) }
                    Button("Move Up") { move(-1) }.disabled(first); Button("Move Down") { move(1) }.disabled(last)
                    Divider(); Button("Remove", action: remove)
                } label: { Image(systemName: "ellipsis.circle") }.menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize().accessibilityLabel("More")
            }
        }.opacity(rule.off == true ? 0.45 : 1).padding(.vertical, 2)
    }
    private static func name(_ f: String) -> String { ["title": "Title", "artist": "Artist", "album": "Album", "file": "File", "folder": "Folder"][f] ?? f }
}
/// A field that says what is in it when it is left, not at every letter.
private struct Committed: View {
    let text: String, done: (String) -> Void
    @State private var now = ""
    @FocusState private var on: Bool
    var body: some View {
        TextField("", text: $now).labelsHidden().textFieldStyle(.roundedBorder).focused($on).onAppear { now = text }.onChange(of: text) { now = text }.onSubmit(say).onChange(of: on) { if !on { say() } }
    }
    private func say() { let t = now.trimmingCharacters(in: .whitespaces); if t.isEmpty { now = text } else if t != text { done(t) } }
}

struct MakingSettings: View {
    private let model = Model.shared
    var body: some View {
        let s = model.settings.making, ready = model.agents.list.filter(\.ready)
        Form {
            Section { AgentsView() } header: { Text("On this Mac") } footer: { Text("Themes are made by the coding agent you have, in its own program and on your own plan. This app never sees who you are there. For a theme the agent may search the web and read pages, and nothing else on this Mac.").font(.caption).foregroundStyle(.secondary) }
            Section {
                Picker("Made by", selection: Binding(get: { ready.contains { $0.id == s.agent } ? s.agent : ready.first?.id ?? "" }, set: { model.act("settings", ["making": ["agent": $0]]) })) { ForEach(ready) { Text($0.name).tag($0.id) } }.disabled(ready.isEmpty)
                Picker("Care", selection: Binding(get: { s.careful }, set: { model.act("settings", ["making": ["careful": $0]]) })) { Text("Quick, looks at it twice").tag(false); Text("Careful, looks at it four times").tag(true) }
            }
        }.formStyle(.grouped).onAppear { model.act("agents") }
    }
}
