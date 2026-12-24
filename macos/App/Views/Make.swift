// The window in which a theme is made: a wish, who makes it, and then what goes on. It may be closed meanwhile.
import SwiftUI

struct MakeView: View {
    private let model = Model.shared
    /// The song the window was opened for.
    @Bindable var order: MakeOrder
    var body: some View {
        Group {
            if let m = model.making { MakingView(m: m) } else if let s = model.song(order.song) { AskView(s: s, order: order) }
            else { ContentUnavailableView { Label("Choose a Song First", systemImage: "music.note") } description: { Text("A theme is made for one song of your library.") } actions: { Button("Open the Library") { model.act("window", ["name": "songs"]) } } }
        }.frame(minWidth: 460, idealWidth: 500, minHeight: 470, idealHeight: 560)
    }
}
@MainActor @Observable final class MakeOrder {
    var song: String?
    var wish = ""
    var agent = ""
    var careful = false
}

private struct AskView: View {
    private let model = Model.shared
    let s: SongRow
    @Bindable var order: MakeOrder
    var body: some View {
        let mine = model.theme(s.theme).flatMap { $0.collection == "mine" ? $0 : nil }, ready = model.agents.list.filter(\.ready)
        VStack(alignment: .leading, spacing: 0) {
            Form {
                Section {
                    HStack(spacing: 12) { Cover(path: "known/\(s.key).cover", size: 52); VStack(alignment: .leading) { Text(s.title).font(.headline).lineLimit(1); Text(s.artist).foregroundStyle(.secondary).lineLimit(1) } }
                    if let mine { HStack(spacing: 12) { Poster(t: mine).frame(width: 110, height: 66); VStack(alignment: .leading, spacing: 2) { Text("It wears “\(mine.name)”."); Text("Say what should be different. The version it has now can be brought back.").font(.caption).foregroundStyle(.secondary) } } }
                }
                Section(mine == nil ? "Your wish" : "What to change") {
                    TextField(mine == nil ? "Optional" : "Make the …", text: $order.wish, prompt: Text(mine == nil ? "Leave it empty and the song decides" : "For example: make the water darker"), axis: .vertical).lineLimit(3...6).labelsHidden()
                }
                Section {
                    if ready.isEmpty { AgentsView() } else {
                        Picker("Made by", selection: $order.agent) { ForEach(ready) { Text($0.name).tag($0.id) } }
                        Picker("Care", selection: $order.careful) { Text("Quick, looks at it twice").tag(false); Text("Careful, looks at it four times").tag(true) }
                    }
                } footer: { if !ready.isEmpty { Text("It searches the web for the song's background, writes the theme, and looks at pictures of it. This runs on your own plan and takes ten minutes to half an hour. The words of the song and its cover are shown to the agent.").font(.caption).foregroundStyle(.secondary) } }
            }.formStyle(.grouped)
            HStack {
                if mine != nil { Button("Make a New One Instead") { start(nil) }.disabled(ready.isEmpty) }
                Spacer()
                Button(mine == nil ? "Make It" : "Change It") { start(mine) }.keyboardShortcut(.defaultAction).disabled(ready.isEmpty || (mine != nil && order.wish.trimmingCharacters(in: .whitespaces).isEmpty))
            }.padding(16)
        }
        .onAppear { model.act("agents"); settle() }
        .onChange(of: model.agents) { settle() }
    }
    private func settle() {
        let ready = model.agents.list.filter(\.ready).map(\.id)
        if !ready.contains(order.agent) { order.agent = ready.contains(model.settings.making.agent) ? model.settings.making.agent : ready.first ?? ""; order.careful = model.settings.making.careful }
    }
    private func start(_ changing: ThemeRow?) { model.act("make", ["song": s.id, "wish": order.wish, "agent": order.agent, "careful": order.careful, "changing": changing?.id ?? NSNull()]); order.wish = "" }
}

/// The three agents, and what to do so that one of them can work.
struct AgentsView: View {
    private let model = Model.shared
    var body: some View {
        ForEach(model.agents.list) { a in
            HStack(alignment: .firstTextBaseline) {
                Image(systemName: a.ready ? "checkmark.circle.fill" : "circle.dashed").foregroundStyle(a.ready ? AnyShapeStyle(.green) : AnyShapeStyle(.secondary))
                VStack(alignment: .leading, spacing: 2) {
                    Text(a.name) + Text(a.version.map { "  \($0)" } ?? "").foregroundStyle(.secondary)
                    if !a.installed { Text("Not on this Mac").font(.caption).foregroundStyle(.secondary) }
                    else if !a.signedIn { HStack(spacing: 4) { Text("Sign in with it in a terminal:").foregroundStyle(.secondary); Text(a.signIn).monospaced().textSelection(.enabled) }.font(.caption); if let p = a.problem { Text(p).font(.caption).foregroundStyle(.secondary).lineLimit(2) } }
                }
                Spacer()
                if !a.installed, let u = URL(string: a.get) { Link("Get It", destination: u) }
            }
        }
        HStack {
            if model.agents.looking { ProgressView().controlSize(.small); Text("Looking…").foregroundStyle(.secondary) } else { Button("Look Again") { model.act("agents", ["force": true]) } }
        }
    }
}

private struct MakingView: View {
    private let model = Model.shared
    let m: MakingState
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(m.idea?.name ?? m.title).font(.title2.bold())
                        Text(m.idea?.idea ?? "\(m.artist) · \(m.agent)").foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
                    }
                    if !m.error.isEmpty { VStack(alignment: .leading, spacing: 6) { Label(m.text, systemImage: "exclamationmark.triangle").foregroundStyle(.orange); Text(m.error).font(.callout).textSelection(.enabled) } }
                    else {
                        VStack(alignment: .leading, spacing: 6) {
                            ProgressView(value: m.share)
                            HStack { Text(m.text).lineLimit(1); Spacer(); TimelineView(.periodic(from: .now, by: 1)) { c in Text(clock(c.date.timeIntervalSince1970 - m.since / 1000)).monospacedDigit() } }.font(.callout).foregroundStyle(.secondary)
                        }
                    }
                    if let d = Data(base64Encoded: m.shot), let i = NSImage(data: d) { Image(nsImage: i).resizable().scaledToFit().clipShape(.rect(cornerRadius: 10)).frame(maxHeight: 280) }
                    if m.step == "researching", !m.looked.isEmpty {
                        VStack(alignment: .leading, spacing: 4) { ForEach(Array(m.looked.suffix(6).enumerated()), id: \.offset) { _, l in Label(l.what, systemImage: l.kind == "search" ? "magnifyingglass" : "doc.text").font(.caption).foregroundStyle(.secondary).lineLimit(1) } }
                    }
                    if let f = m.findings {
                        VStack(alignment: .leading, spacing: 8) {
                            ForEach([f.song, f.background, f.heart].filter { !$0.isEmpty }, id: \.self) { Text($0).font(.callout).fixedSize(horizontal: false, vertical: true) }
                            ForEach(f.sources, id: \.url) { s in if let u = URL(string: s.url) { Link(s.title.isEmpty ? u.host ?? s.url : s.title, destination: u).font(.caption).lineLimit(1) } }
                        }
                    }
                    if !m.code.isEmpty { Text(m.code).font(.system(size: 10, design: .monospaced)).foregroundStyle(.secondary).lineLimit(9, reservesSpace: true).frame(maxWidth: .infinity, alignment: .leading).truncationMode(.head) }
                }.padding(20)
            }
            Divider()
            HStack {
                Text("You can close this window; it goes on.").font(.caption).foregroundStyle(.secondary).opacity(m.error.isEmpty ? 1 : 0)
                Spacer()
                Button(m.error.isEmpty ? "Stop" : "Close") { model.act("stop") }
                if !m.error.isEmpty { Button("Try Again") { model.act("again") }.keyboardShortcut(.defaultAction) }
            }.padding(16)
        }
    }
}
