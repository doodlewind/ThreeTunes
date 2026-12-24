// The library window: songs on the one side, themes on the other. A list and a few shelves; the things to look at are on
// the desktop.
import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    private let model = Model.shared
    @State private var inspects = true
    var body: some View {
        @Bindable var model = model
        NavigationSplitView {
            Sidebar().navigationSplitViewColumnWidth(min: 190, ideal: 215, max: 300)
        } detail: {
            Group {
                switch model.page {
                case .songs: SongsView(inspects: $inspects)
                case .next: NextView()
                case .players: PlayersView()
                case .collection(let id): CollectionView(id: id, inspects: $inspects).id(id)
                }
            }
            .safeAreaInset(edge: .bottom, spacing: 0) { Transport() }
            // (on every page, which also keeps the bar as high on those that have nothing else in it)
            .toolbar { ToolbarItem(placement: .navigation) { Button { model.summon() } label: { Label("Show the Player", systemImage: "macwindow.on.rectangle") }.help("Bring the player to the front") } }
        }
        .dropDestination(for: URL.self) { urls, _ in
            model.act("add", ["paths": urls.filter(\.isFileURL).map(\.path)])
            return !urls.isEmpty
        }
        .sheet(item: $model.asks) { a in
            switch a { case .collection: AddCollection(); case .share(let ids): ShareView(chosen: Set(ids)) }
        }
    }
}

struct Sidebar: View {
    enum Page: Hashable { case songs, next, players, collection(String) }
    private let model = Model.shared
    var body: some View {
        @Bindable var model = model
        List(selection: Binding(get: { model.page }, set: { if let p = $0 { model.page = p } })) {
            Section("Library") {
                Label("Songs", systemImage: "music.note").badge(model.songs.count).tag(Page.songs)
                Label("Up Next", systemImage: "list.bullet").tag(Page.next)
            }
            Section("Themes") {
                ForEach(model.shelf.collections.filter { !$0.removable && $0.kind == "mine" }) { row($0, "hammer") }
                ForEach(model.shelf.collections.filter(\.removable)) { c in
                    row(c, c.kind == "folder" ? "folder" : c.album ? "opticaldisc" : "square.stack").contextMenu { CollectionMenu(c: c) }
                }
                .onMove { from, to in
                    let l = model.shelf.collections.filter(\.removable)
                    if let i = from.first { model.act("reorder", ["id": l[i].id, "to": to > i ? to - 1 : to]) }
                }
                ForEach(model.shelf.collections.filter { $0.kind == "examples" }) { row($0, "sparkles") }
                Label("Players", systemImage: "hifispeaker").tag(Page.players)
            }
        }
        .safeAreaInset(edge: .bottom) {
            VStack(alignment: .leading, spacing: 8) {
                ForEach(model.work) { w in WorkView(w: w) }
                Menu {
                    Button("From GitHub…") { model.asks = .collection }
                    Button("From a Folder on This Mac…") { model.addThemesFolder() }
                } label: { Label("Add Themes", systemImage: "plus") }.menuStyle(.borderlessButton).fixedSize()
            }
            .padding(12).frame(maxWidth: .infinity, alignment: .leading)
        }
    }
    private func row(_ c: CollectionRow, _ icon: String) -> some View {
        Label { HStack(spacing: 4) { Text(c.name).lineLimit(1); if c.newer { Circle().fill(.tint).frame(width: 6, height: 6).help("There is a newer version") } } } icon: { Image(systemName: c.problems.isEmpty || !c.themes.isEmpty ? icon : "exclamationmark.triangle") }
            .badge(c.themes.count).opacity(c.off ? 0.45 : 1).tag(Page.collection(c.id))
    }
}

/// Something that takes a while, or what went wrong with it.
struct WorkView: View {
    private let model = Model.shared
    let w: WorkRow
    var body: some View {
        if let e = w.error {
            HStack(alignment: .top, spacing: 6) {
                Text(e).font(.caption).foregroundStyle(.red).lineLimit(5).textSelection(.enabled)
                Button { model.act("dismiss", ["id": w.id]) } label: { Image(systemName: "xmark") }.buttonStyle(.plain).foregroundStyle(.secondary).accessibilityLabel("Dismiss")
            }
        } else {
            VStack(alignment: .leading, spacing: 3) {
                Text(w.text + (w.of > 0 ? " · \(w.done) of \(w.of)" : "")).font(.caption).foregroundStyle(.secondary).lineLimit(1)
                if w.of > 0 { ProgressView(value: Double(min(w.done, w.of)), total: Double(w.of)).controlSize(.small) } else { ProgressView().progressViewStyle(.linear).controlSize(.small) }
            }
        }
    }
}

// ---- Songs

struct SongsView: View {
    private let model = Model.shared
    @Binding var inspects: Bool
    @State private var selected: Set<String> = []
    @State private var search = ""
    @State private var order = [KeyPathComparator(\SongRow.added, order: .reverse)]
    @State private var bare = false
    private var rows: [SongRow] {
        let q = search.trimmingCharacters(in: .whitespaces)
        var l = model.songs
        if bare { l = l.filter { $0.theme == nil } }
        if !q.isEmpty { l = l.filter { "\($0.title) \($0.artist) \($0.album) \($0.themeName)".localizedStandardContains(q) } }
        return l.sorted(using: order)
    }
    var body: some View {
        let rows = rows
        Table(rows, selection: $selected, sortOrder: $order) {
            TableColumn("Title", value: \.title) { s in
                HStack(spacing: 6) {
                    if model.now.song == s.id { Image(systemName: model.now.playing ? "speaker.wave.2.fill" : "speaker.fill").foregroundStyle(.tint).font(.caption) }
                    Text(s.title).lineLimit(1)
                    if s.lost { Image(systemName: "questionmark.folder").foregroundStyle(.secondary).help("The file is not where it was") }
                    if s.locked { Image(systemName: "lock").foregroundStyle(.secondary).help("Sold with a lock on it; it cannot be played here") }
                }.opacity(s.playable ? 1 : 0.5)
            }.width(min: 120, ideal: 180)
            TableColumn("Artist", value: \.artist).width(min: 80, ideal: 120)
            TableColumn("Theme", value: \.themeName) { s in ThemeCell(s: s) }.width(min: 100, ideal: 150)
            TableColumn("Album", value: \.album).width(min: 60, ideal: 110)
            TableColumn("Time", value: \.duration) { Text(clock($0.duration)).monospacedDigit().foregroundStyle(.secondary) }.width(48)
        }
        .contextMenu(forSelectionType: String.self) { ids in SongMenu(ids: rows.map(\.id).filter(ids.contains)) } primaryAction: { ids in
            if let first = rows.first(where: { ids.contains($0.id) }) { model.act("play", ["songs": rows.map(\.id), "at": rows.firstIndex(of: first) ?? 0]) }
        }
        .onDeleteCommand { if !selected.isEmpty { model.act("forget", ["songs": Array(selected)]); selected = [] } }
        .overlay {
            if model.songs.isEmpty {
                ContentUnavailableView {
                    Label("Bring Your Songs", systemImage: "music.note.list")
                } description: {
                    Text("MP3, FLAC, M4A and other files you have. Drop them here, or name a folder that is looked through at every start. They stay where they are.")
                } actions: {
                    HStack { Button("Add Songs…") { model.addSongs() }.buttonStyle(.borderedProminent); Button("Add a Folder…") { model.addFolder() } }
                }
            } else if rows.isEmpty { ContentUnavailableView.search(text: search) }
        }
        .searchable(text: $search, prompt: "Title, artist, album or theme")
        .navigationTitle("Songs")
        .navigationSubtitle("\(rows.count) \(rows.count == 1 ? "song" : "songs"), \(rows.lazy.filter { $0.theme != nil }.count) with a theme")
        .toolbar {
            ToolbarItemGroup {
                Toggle(isOn: $bare) { Label("Only Songs Without a Theme", systemImage: "line.3.horizontal.decrease.circle") }.help("Only songs without a theme")
                Menu { Button("Add Songs…") { model.addSongs() }; Button("Add a Folder…") { model.addFolder() }; Divider(); Button("Look Through the Folders Now") { model.act("look") }.disabled(model.settings.library.folders.isEmpty) } label: { Label("Add", systemImage: "plus") }
                Toggle(isOn: $inspects) { Label("Details", systemImage: "sidebar.trailing") }.help("Details")
            }
        }
        .inspector(isPresented: Binding(get: { inspects && !model.songs.isEmpty }, set: { inspects = $0 })) {
            Group {
                if let s = selected.count == 1 ? model.song(selected.first) : selected.isEmpty ? model.song(model.now.song) : nil { SongInspector(s: s).id(s.id) }
                else { Text(selected.isEmpty ? "No song is chosen" : "\(selected.count) songs").foregroundStyle(.secondary).frame(maxWidth: .infinity, maxHeight: .infinity) }
            }.inspectorColumnWidth(min: 230, ideal: 260, max: 340)
        }
    }
}

struct ThemeCell: View {
    private let model = Model.shared
    let s: SongRow
    var body: some View {
        if s.theme != nil {
            HStack(spacing: 6) {
                Dots(colors: model.theme(s.theme)?.colors ?? [])
                Text(s.themeName).lineLimit(1)
            }.help(s.why)
        } else { Text(s.themeName.isEmpty ? "–" : s.themeName).foregroundStyle(.tertiary).help(s.why) }
    }
}
/// The colours of a theme.
struct Dots: View {
    let colors: [String]
    var body: some View { HStack(spacing: -3) { ForEach(Array(colors.prefix(3).enumerated()), id: \.offset) { _, c in Circle().fill(Color(hex: c)).frame(width: 9, height: 9).overlay(Circle().strokeBorder(.background, lineWidth: 1)) } } }
}

struct SongMenu: View {
    private let model = Model.shared
    let ids: [String]
    var body: some View {
        let one = ids.count == 1 ? model.song(ids[0]) : nil
        if ids.isEmpty { Button("Add Songs…") { model.addSongs() } } else {
            Button("Play") { model.act("play", ["songs": ids, "at": 0]) }
            Button("Play Next") { model.act("queue", ["songs": ids, "next": true]) }
            Button("Add to Up Next") { model.act("queue", ["songs": ids]) }
            Divider()
            if let one {
                Menu("Theme") { UseMenu(use: one.chosen, automatic: "Automatic") { model.act("wear", ["song": one.id, "use": $0 ?? NSNull()]) } }
                Button(one.theme.map { $0.hasPrefix("mine/") } == true ? "Change Its Theme…" : "Make a Theme…") { model.act("window", ["name": "make", "about": one.id]) }
                Divider()
                Button("Look for Words and Cover Again") { model.act("relearn", ["song": one.id]) }
                Button("Show in Finder") { model.reveal(one.path) }
            }
            Button("Remove from the Library") { model.act("forget", ["songs": ids]) }
        }
    }
}

/// What a song may wear: by itself, a player, or a certain theme.
struct UseMenu: View {
    private let model = Model.shared
    let use: String?, automatic: String?, choose: (String?) -> Void
    var body: some View {
        if let automatic { item(automatic, nil); Divider() }
        item("Your Player", "player")
        Menu("A Certain Player") { ForEach(model.shelf.players) { p in item(p.name, "player:" + p.id) } }
        Divider()
        ForEach(model.shelf.collections.filter { !$0.themes.isEmpty }) { c in
            Menu(c.name) { ForEach(model.shelf.themes.filter { $0.collection == c.id }) { t in item("\(t.name) — \(t.title)", t.id) } }
        }
    }
    private func item(_ title: String, _ value: String?) -> some View {
        Toggle(title, isOn: Binding(get: { use == value }, set: { _ in choose(value) }))
    }
}
extension Model {
    /// A theme or a player a rule or a song names, in words.
    func named(_ use: String?) -> String {
        guard let use else { return "Automatic" }
        if use == "player" { return "Your Player" }
        if use.hasPrefix("player:") { let id = String(use.dropFirst(7)); return shelf.players.first { $0.id == id }?.name ?? "A player that is gone" }
        return theme(use)?.name ?? "A theme that is gone"
    }
}

struct SongInspector: View {
    private let model = Model.shared
    let s: SongRow
    @State private var title = ""
    @State private var artist = ""
    @State private var album = ""
    @FocusState private var editing: Bool
    var body: some View {
        Form {
            Section {
                HStack(spacing: 10) {
                    Cover(path: "known/\(s.key).cover", size: 56)
                    VStack(alignment: .leading) { Text(s.title).font(.headline).lineLimit(2); Text(s.artist).foregroundStyle(.secondary).lineLimit(1); Text(clock(s.duration)).font(.caption).monospacedDigit().foregroundStyle(.tertiary) }
                }
            }
            Section("Theme") {
                if let t = model.theme(s.theme) {
                    Poster(t: t).frame(height: 130)
                    LabeledContent("Name", value: t.name)
                    if !s.why.isEmpty { LabeledContent("Why this one", value: s.why) }
                    if let b = t.broken { Text(b.split(separator: "\n").first.map(String.init) ?? b).font(.caption).foregroundStyle(.red).lineLimit(4).help(b) }
                } else { Text("It plays in \(s.themeName.isEmpty ? "your player" : s.themeName).").foregroundStyle(.secondary) }
                Menu(model.named(s.chosen)) { UseMenu(use: s.chosen, automatic: "Automatic") { model.act("wear", ["song": s.id, "use": $0 ?? NSNull()]) } }
                Button(s.theme?.hasPrefix("mine/") == true ? "Change It…" : "Make a Theme…") { model.act("window", ["name": "make", "about": s.id]) }
            }
            Section("Names") {
                TextField("Title", text: $title); TextField("Artist", text: $artist); TextField("Album", text: $album)
                if (title, artist, album) != (s.title, s.artist, s.album) {
                    HStack { Button("Save") { model.act("rename", ["song": s.id, "title": title, "artist": artist, "album": album]) }.keyboardShortcut(.defaultAction).disabled(title.trimmingCharacters(in: .whitespaces).isEmpty); Button("Undo") { read() } }
                }
            }
            Section { Text((s.path as NSString).abbreviatingWithTildeInPath).font(.caption).foregroundStyle(.secondary).textSelection(.enabled) } footer: { if model.now.song == s.id, !model.now.words.isEmpty { Text(model.now.words).font(.caption) } }
        }
        .formStyle(.grouped)
        .onAppear(perform: read)
        .onChange(of: s) { read() }
    }
    private func read() { (title, artist, album) = (s.title, s.artist, s.album) }
}

struct Cover: View {
    private let model = Model.shared
    let path: String?, size: CGFloat
    var body: some View {
        Group {
            if let p = model.picture(path) { Image(nsImage: p).resizable().scaledToFill() }
            else { ZStack { Rectangle().fill(.quaternary); Image(systemName: "music.note").foregroundStyle(.tertiary).font(.system(size: size * 0.36)) } }
        }.frame(width: size, height: size).clipShape(.rect(cornerRadius: max(4, size * 0.09)))
    }
}

// ---- Up next

struct NextView: View {
    private let model = Model.shared
    @State private var selected: Set<Int> = []
    var body: some View {
        let l = model.queue.items
        List(selection: $selected) {
            ForEach(Array(l.enumerated()), id: \.element) { i, id in
                if let s = model.song(id) {
                    HStack(spacing: 10) {
                        Group { if i == model.queue.at { Image(systemName: model.now.playing ? "speaker.wave.2.fill" : "speaker.fill").foregroundStyle(.tint) } else { Text("\(i + 1)").foregroundStyle(.tertiary).monospacedDigit() } }.font(.caption).frame(width: 26, alignment: .trailing)
                        VStack(alignment: .leading, spacing: 1) { Text(s.title).lineLimit(1); Text(s.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                        Spacer()
                        if s.theme != nil { Text(s.themeName).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                        Text(clock(s.duration)).font(.caption).monospacedDigit().foregroundStyle(.secondary).frame(width: 44, alignment: .trailing)
                    }.tag(i)
                }
            }
            .onMove { from, to in if let i = from.first { model.act("move", ["from": i, "to": to > i ? to - 1 : to]) } }
            .onDelete { for i in $0.sorted(by: >) { model.act("unqueue", ["at": i]) } }
        }
        .contextMenu(forSelectionType: Int.self) { at in
            Button("Play") { if let i = at.first { model.act("jump", ["at": i]) } }.disabled(at.count != 1)
            Button("Remove") { for i in at.sorted(by: >) { model.act("unqueue", ["at": i]) } }.disabled(at.isEmpty)
        } primaryAction: { at in if let i = at.first { model.act("jump", ["at": i]) } }
        .onDeleteCommand { for i in selected.sorted(by: >) { model.act("unqueue", ["at": i]) }; selected = [] }
        .overlay { if l.isEmpty { ContentUnavailableView("Nothing Is Waiting", systemImage: "list.bullet", description: Text("Play a song, or add some from the library.")) } }
        .navigationTitle("Up Next").navigationSubtitle(l.isEmpty ? "" : "\(l.count) \(l.count == 1 ? "song" : "songs")")
        .toolbar { Button("Clear") { model.act("clear") }.disabled(l.isEmpty) }
    }
}

// ---- What plays, at the lower edge

struct Transport: View {
    private let model = Model.shared
    @State private var held: Double?
    var body: some View {
        let n = model.now
        HStack(spacing: 14) {
            HStack(spacing: 10) {
                Cover(path: n.cover, size: 38)
                VStack(alignment: .leading, spacing: 1) { Text(n.title).lineLimit(1); Text(n.kind == "song" ? n.artist : n.kind == "try" ? "Shown with the app's own tune" : n.artist).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
            }.frame(minWidth: 120, idealWidth: 200, maxWidth: 230, alignment: .leading)
            HStack(spacing: 14) {
                button("backward.fill", "Previous") { model.act("prev") }
                Button { model.act("toggle") } label: { Image(systemName: n.playing ? "pause.fill" : "play.fill").font(.title2).frame(width: 24) }.buttonStyle(.plain).accessibilityLabel(n.playing ? "Pause" : "Play")
                button("forward.fill", "Next") { model.act("next") }
            }
            TimelineView(.periodic(from: .now, by: n.playing ? 0.5 : 60)) { c in
                let t = held ?? n.seconds(c.date), d = max(n.duration, 1)
                HStack(spacing: 8) {
                    Text(clock(t)).font(.caption).monospacedDigit().foregroundStyle(.secondary).frame(width: 40, alignment: .trailing)
                    Slider(value: Binding(get: { min(t, d) }, set: { held = $0 }), in: 0...d) { on in if !on, let h = held { model.act("seek", ["t": h]); DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { held = nil } } }.controlSize(.mini).accessibilityLabel("Time")
                    Text(clock(n.duration)).font(.caption).monospacedDigit().foregroundStyle(.secondary).frame(width: 40, alignment: .leading)
                }
            }
            button("shuffle", "Shuffle", on: n.shuffle) { model.act("order", ["order": "shuffle"]) }
            button(n.repeat == "one" ? "repeat.1" : "repeat", "Repeat", on: n.repeat != "off") { model.act("order", ["order": "repeat"]) }
            HStack(spacing: 6) {
                button(n.muted || n.volume == 0 ? "speaker.slash.fill" : "speaker.wave.2.fill", n.muted ? "Sound On" : "Mute") { model.act("order", ["order": "mute"]) }
                Slider(value: Binding(get: { n.muted ? 0 : n.volume }, set: { model.act("volume", ["value": $0]) }), in: 0...1) { if !$0 { model.act("volume", ["value": model.now.volume, "done": true]) } }.controlSize(.mini).frame(width: 74).accessibilityLabel("Volume")
            }
        }
        .padding(.horizontal, 16).padding(.vertical, 9)
        .background(.bar).overlay(alignment: .top) { Divider() }
    }
    private func button(_ icon: String, _ name: String, on: Bool = false, _ act: @escaping () -> Void) -> some View {
        Button(action: act) { Image(systemName: icon).foregroundStyle(on ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary)) }.buttonStyle(.plain).help(name).accessibilityLabel(name)
    }
}
