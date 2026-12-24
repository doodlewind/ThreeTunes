// Shelves of themes: the ones made here, repositories of other people, the examples, and the players for every other song.
import SwiftUI

/// The thing itself, cut out, on a soft ground of its own colours.
struct Poster: View {
    private let model = Model.shared
    let path: String?, colors: [String]
    init(t: ThemeRow) { path = t.poster; colors = t.colors }
    init(p: PlayerRow) { path = p.poster; colors = [] }
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 12).fill(LinearGradient(colors: scheme == .dark ? [Color(white: 0.24), Color(white: 0.15)] : [Color(white: 0.985), Color(white: 0.9)], startPoint: .top, endPoint: .bottom))
            if let c = colors.first { RoundedRectangle(cornerRadius: 12).fill(LinearGradient(colors: [Color(hex: c).opacity(0.02), Color(hex: c).opacity(0.22)], startPoint: .top, endPoint: .bottom)) }
            if let i = model.picture(path) { Image(nsImage: i).resizable().interpolation(.high).scaledToFit().padding(14).shadow(color: .black.opacity(0.25), radius: 7, y: 5) }
            else { Image(systemName: "cube.transparent").font(.largeTitle).foregroundStyle(.tertiary) }
        }
        .overlay(RoundedRectangle(cornerRadius: 12).strokeBorder(.primary.opacity(0.07)))
    }
}

struct CollectionView: View {
    private let model = Model.shared
    let id: String
    @Binding var inspects: Bool
    @State private var selected: String?
    var body: some View {
        if let c = model.shelf.collections.first(where: { $0.id == id }) {
            let themes = model.shelf.themes.filter { $0.collection == id }
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    head(c)
                    if c.kind == "mine", themes.isEmpty { empty }
                    if c.album { tracks(c) } else {
                        LazyVGrid(columns: [GridItem(.adaptive(minimum: 210, maximum: 300), spacing: 18)], alignment: .leading, spacing: 20) {
                            ForEach(themes) { t in ThemeCard(t: t, on: selected == t.id) { selected = t.id } play: { model.act("try", ["theme": t.id, "song": t.song ?? NSNull()]) } }
                        }
                        // (a playlist may name songs that nobody has made a theme for yet)
                        if c.tracks.contains(where: { $0.theme == nil }) { Text("Its songs").font(.headline); tracks(c) }
                    }
                }.padding(20)
            }
            .navigationTitle(c.name).navigationSubtitle(c.author.isEmpty ? "" : "by \(c.author)")
            .toolbar {
                ToolbarItemGroup {
                    if c.kind == "mine" { Button { model.asks = .share(themes.map(\.id)) } label: { Label("Share", systemImage: "square.and.arrow.up") }.disabled(themes.isEmpty).help("Write themes into a folder to publish") }
                    if c.removable { Menu { CollectionMenu(c: c) } label: { Label("Collection", systemImage: "ellipsis.circle") } }
                    Toggle(isOn: $inspects) { Label("Details", systemImage: "sidebar.trailing") }.help("Details")
                }
            }
            .inspector(isPresented: $inspects) {
                Group { if let t = model.theme(selected) ?? themes.first { ThemeInspector(t: t).id(t.id) } else { Text("No theme is chosen").foregroundStyle(.secondary).frame(maxWidth: .infinity, maxHeight: .infinity) } }.inspectorColumnWidth(min: 230, ideal: 260, max: 340)
            }
        } else { ContentUnavailableView("This Collection Is Gone", systemImage: "square.stack") }
    }
    private var empty: some View {
        ContentUnavailableView {
            Label("A Theme for One Song You Love", systemImage: "hammer")
        } description: { Text("Claude Code, Codex or Antigravity on this Mac, signed in to your own plan, reads up on the song and builds it. It takes ten minutes to half an hour.") } actions: {
            Button("Choose a Song…") { model.page = .songs }
        }
    }
    @ViewBuilder private func head(_ c: CollectionRow) -> some View {
        if !c.note.isEmpty || !c.license.isEmpty || c.page != nil || !c.problems.isEmpty || c.off || c.newer {
            VStack(alignment: .leading, spacing: 6) {
                if !c.note.isEmpty { Text(c.note).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                HStack(spacing: 12) {
                    if let p = c.page, let u = URL(string: p) { Link(p.replacingOccurrences(of: "https://", with: ""), destination: u) }
                    if !c.license.isEmpty { Text(c.license) }
                    if let v = c.commit { Text(v.prefix(7)).monospaced().help("The version that is here") }
                }.font(.caption).foregroundStyle(.secondary)
                if c.off { HStack { Text("Its themes are not used.").foregroundStyle(.secondary); Button("Use Them") { model.act("collection", ["id": c.id, "off": false]) } } }
                if c.newer { HStack { Text("There is a newer version."); Button("Update") { model.act("renew", ["id": c.id]) } } }
                ForEach(c.problems, id: \.self) { Label($0, systemImage: "exclamationmark.triangle").font(.caption).foregroundStyle(.orange).textSelection(.enabled) }
            }
        }
    }
    private func tracks(_ c: CollectionRow) -> some View {
        VStack(spacing: 0) {
            ForEach(Array(c.tracks.enumerated()), id: \.offset) { i, t in
                let theme = model.theme(t.theme)
                HStack(spacing: 12) {
                    Text("\(i + 1)").monospacedDigit().foregroundStyle(.tertiary).frame(width: 24, alignment: .trailing)
                    Group { if let theme { Poster(t: theme) } else { RoundedRectangle(cornerRadius: 12).strokeBorder(.quaternary, style: .init(lineWidth: 1, dash: [4])) } }.frame(width: 84, height: 50)
                    VStack(alignment: .leading, spacing: 1) { Text(t.title).lineLimit(1); Text(theme.map { "\(t.artist) · “\($0.name)”" } ?? "\(t.artist) · no theme yet").font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                    Spacer()
                    if t.song == nil { Text("Not in your library").font(.caption).foregroundStyle(.tertiary) }
                    else if theme == nil { Button("Make One…") { model.act("window", ["name": "make", "about": t.song ?? NSNull()]) }.controlSize(.small) }
                    if t.duration > 0 { Text(clock(t.duration)).font(.caption).monospacedDigit().foregroundStyle(.secondary).frame(width: 40, alignment: .trailing) }
                    Button { if let theme { model.act("try", ["theme": theme.id, "song": t.song ?? NSNull()]) } else if let s = t.song { model.act("play", ["songs": [s]]) } } label: { Image(systemName: "play.fill") }.buttonStyle(.borderless).disabled(theme == nil && t.song == nil).accessibilityLabel("Play")
                }
                .padding(.vertical, 7).padding(.horizontal, 8).contentShape(.rect)
                .background(selected != nil && selected == t.theme ? AnyShapeStyle(.selection.opacity(0.5)) : AnyShapeStyle(.clear), in: .rect(cornerRadius: 8))
                .onTapGesture { selected = t.theme }
                Divider().padding(.leading, 44)
            }
        }
    }
}

struct CollectionMenu: View {
    private let model = Model.shared
    let c: CollectionRow
    var body: some View {
        Button(c.off ? "Use Its Themes" : "Do Not Use Its Themes") { model.act("collection", ["id": c.id, "off": !c.off]) }
        if c.kind == "github" { Button(c.newer ? "Update" : "Look for a Newer Version") { model.act(c.newer ? "renew" : "news", ["id": c.id]) } }
        if let p = c.page, let u = URL(string: p) { Button("Open on GitHub") { NSWorkspace.shared.open(u) } }
        Button("Show in Finder") { model.reveal(c.at) }
        Divider()
        Button("Remove") { model.act("uncollect", ["id": c.id]); if model.page == .collection(c.id) { model.page = .songs } }
    }
}

struct ThemeCard: View {
    private let model = Model.shared
    let t: ThemeRow, on: Bool, choose: () -> Void, play: () -> Void
    @State private var over = false
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Poster(t: t).aspectRatio(16 / 10, contentMode: .fit)
                .overlay(alignment: .bottomTrailing) { if over { Button(action: play) { Image(systemName: "play.circle.fill").font(.system(size: 30)).symbolRenderingMode(.palette).foregroundStyle(.white, .black.opacity(0.55)) }.buttonStyle(.plain).padding(10).accessibilityLabel("Play").transition(.opacity) } }
                .overlay { if on { RoundedRectangle(cornerRadius: 12).strokeBorder(.tint, lineWidth: 2) } }
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 5) { Text(t.name).font(.headline).lineLimit(1); if t.broken != nil { Image(systemName: "exclamationmark.triangle.fill").foregroundStyle(.orange).font(.caption).help(t.broken ?? "") } }
                HStack(spacing: 4) { Text("\(t.title) · \(t.artist)").lineLimit(1); if t.song != nil { Image(systemName: "checkmark.circle.fill").font(.caption2).foregroundStyle(.tint).help("This song is in your library") } }.font(.caption).foregroundStyle(.secondary)
            }.padding(.horizontal, 2)
        }
        .contentShape(.rect)
        .onHover { h in withAnimation(.easeOut(duration: 0.12)) { over = h } }
        .onTapGesture(count: 2, perform: play).onTapGesture(perform: choose)
        .contextMenu { ThemeMenu(t: t) }
        .accessibilityElement(children: .combine).accessibilityAction(named: "Play", play)
    }
}

struct ThemeMenu: View {
    private let model = Model.shared
    let t: ThemeRow
    var body: some View {
        Button(t.song == nil ? "Show It with the App's Own Tune" : "Play Its Song") { model.act("try", ["theme": t.id, "song": t.song ?? NSNull()]) }
        if t.collection == "mine" {
            Button("Change It…") { model.act("window", ["name": "make", "about": t.song ?? NSNull()]) }.disabled(t.song == nil)
            Button("Take Back the Last Change") { model.act("undo", ["theme": t.id]) }.disabled(!t.before)
            Button("Share…") { model.asks = .share([t.id]) }
        }
        Button("Show in Finder") { model.reveal(t.at) }
        if t.collection == "mine" { Divider(); Button("Move to the Trash") { model.act("remove", ["theme": t.id]) } }
    }
}

struct ThemeInspector: View {
    private let model = Model.shared
    let t: ThemeRow
    var body: some View {
        Form {
            Section {
                Poster(t: t).frame(height: 140)
                Text(t.name).font(.headline)
                if !t.note.isEmpty { Text(t.note).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true) }
                HStack { Button(t.song == nil ? "Show It" : "Play") { model.act("try", ["theme": t.id, "song": t.song ?? NSNull()]) }.buttonStyle(.borderedProminent); if t.collection == "mine" { Button("Change…") { model.act("window", ["name": "make", "about": t.song ?? NSNull()]) }.disabled(t.song == nil); if t.before { Button("Undo") { model.act("undo", ["theme": t.id]) }.help("Take back the last change") } } }
                if let b = t.broken { Text(b).font(.caption).foregroundStyle(.red).lineLimit(8).textSelection(.enabled) }
            }
            Section("For") {
                LabeledContent("Song", value: t.title); LabeledContent("Artist", value: t.artist); LabeledContent("Length", value: clock(t.duration))
                if !t.author.isEmpty { LabeledContent("Made by", value: t.author) }
                if !t.license.isEmpty { LabeledContent("License", value: t.license) }
                if t.song == nil { Text("This song is not in your library. The theme comes on by itself when you add it.").font(.caption).foregroundStyle(.secondary) }
            }
            if let f = t.findings { FindingsView(f: f) }
        }.formStyle(.grouped)
    }
}

/// What the agent found out about the song.
struct FindingsView: View {
    let f: Findings
    var body: some View {
        Section("What it is built on") {
            ForEach([f.song, f.background, f.heart].filter { !$0.isEmpty }, id: \.self) { Text($0).font(.callout).fixedSize(horizontal: false, vertical: true).textSelection(.enabled) }
            ForEach(f.sources, id: \.url) { s in if let u = URL(string: s.url) { Link(s.title.isEmpty ? u.host ?? s.url : s.title, destination: u).font(.caption).lineLimit(1) } }
        }
    }
}

struct PlayersView: View {
    private let model = Model.shared
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Songs without a theme play in the one you choose.").foregroundStyle(.secondary)
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 230, maximum: 340), spacing: 18)], alignment: .leading, spacing: 20) {
                    ForEach(model.shelf.players) { p in
                        let on = model.settings.player == p.id
                        Button { model.act("settings", ["player": p.id]) } label: {
                            VStack(alignment: .leading, spacing: 8) {
                                Poster(p: p).aspectRatio(16 / 10, contentMode: .fit).overlay { if on { RoundedRectangle(cornerRadius: 12).strokeBorder(.tint, lineWidth: 2) } }
                                HStack { Text(p.name).font(.headline); if on { Image(systemName: "checkmark.circle.fill").foregroundStyle(.tint) } }.padding(.horizontal, 2)
                                Text(p.note).font(.caption).foregroundStyle(.secondary).lineLimit(3).multilineTextAlignment(.leading).padding(.horizontal, 2)
                            }.contentShape(.rect)
                        }.buttonStyle(.plain).accessibilityAddTraits(on ? .isSelected : [])
                    }
                }
            }.padding(20)
        }.navigationTitle("Players")
    }
}

// ---- Adding and sharing

struct AddCollection: View {
    private let model = Model.shared
    @Environment(\.dismiss) private var dismiss
    @State private var from = ""
    @State private var sent = false
    private var work: WorkRow? { model.work("collect") }
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("Add Themes from GitHub").font(.headline)
            Text("A repository with themes for songs: one, an album, a playlist. The themes come here; you bring the songs.").foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            TextField("github.com/owner/name", text: $from).textFieldStyle(.roundedBorder).onSubmit(add).disabled(work != nil && work?.error == nil)
            if let w = work { WorkView(w: w) }
            Text("Themes are programs. They run without access to your files, your songs or the web.").font(.caption).foregroundStyle(.secondary)
            HStack { Spacer(); Button("Cancel") { model.act("dismiss", ["id": "collect"]); dismiss() }.keyboardShortcut(.cancelAction); Button("Add", action: add).keyboardShortcut(.defaultAction).disabled(from.trimmingCharacters(in: .whitespaces).isEmpty || work != nil && work?.error == nil) }
        }
        .padding(20).frame(width: 420)
        .onChange(of: model.shelf.collections.count) { old, new in if sent, new > old { if let c = model.shelf.collections.last(where: \.removable) { model.page = .collection(c.id) }; dismiss() } }
    }
    private func add() { sent = true; model.act("collect", ["from": from]) }
}

struct ShareView: View {
    private let model = Model.shared
    @Environment(\.dismiss) private var dismiss
    @State var chosen: Set<String>
    @State private var name = "My Themes"
    @State private var by = ""
    @State private var license = "CC-BY-4.0"
    var body: some View {
        let mine = model.shelf.themes.filter { $0.collection == "mine" }, w = model.work("share")
        VStack(alignment: .leading, spacing: 14) {
            Text("Share Themes").font(.headline)
            Text("Writes a folder you can push to GitHub as it is. Others add it here by its address. No music, words or covers go into it, and a theme that quotes the lyrics is held back.").foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            List(mine) { t in Toggle(isOn: Binding(get: { chosen.contains(t.id) }, set: { if $0 { chosen.insert(t.id) } else { chosen.remove(t.id) } })) { Text(t.name) + Text("  \(t.title) · \(t.artist)").foregroundStyle(.secondary) } }.frame(height: 150)
            Form {
                TextField("Name", text: $name); TextField("Made by", text: $by, prompt: Text("The name others see"))
                Picker("License", selection: $license) { Text("CC BY 4.0: anyone may use it, naming you").tag("CC-BY-4.0"); Text("CC0: anyone may do anything").tag("CC0-1.0"); Text("CC BY-NC 4.0: not for money").tag("CC-BY-NC-4.0"); Text("MIT").tag("MIT") }
            }
            if let w { WorkView(w: w) }
            HStack { Spacer(); Button("Cancel") { model.act("dismiss", ["id": "share"]); dismiss() }.keyboardShortcut(.cancelAction); Button("Write Folder…", action: write).keyboardShortcut(.defaultAction).disabled(chosen.isEmpty || name.trimmingCharacters(in: .whitespaces).isEmpty) }
        }
        .padding(20).frame(width: 480)
        .onChange(of: model.shared) { if let p = model.shared { model.shared = nil; model.reveal(p); dismiss() } }
    }
    private func write() {
        model.shareTo { folder in
            let plain = name.components(separatedBy: CharacterSet(charactersIn: "/:\\")).joined(separator: " ")
            var to = folder.appendingPathComponent(plain), i = 2
            while FileManager.default.fileExists(atPath: to.path) { to = folder.appendingPathComponent("\(plain) \(i)"); i += 1 }
            Files.shared.grant(to)
            model.act("share", ["themes": Array(chosen), "to": to.path, "name": name, "by": by, "license": license])
        }
    }
}
