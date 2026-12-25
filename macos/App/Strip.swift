// What a theme does not have itself: next song, volume, the way to the library. A small strip under the thing while the
// pointer is on it, or while there is something to say. Players have all of that on them and need no strip.
import AppKit
import SwiftUI

@MainActor
final class Strip {
    private let panel: NSPanel, model: Model
    private weak var widget: Widget?
    private var overThing = false, overStrip = false, shown = false, going: DispatchWorkItem?

    init(_ widget: Widget, _ model: Model) {
        self.widget = widget; self.model = model
        panel = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 10, height: 10), styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: true)
        panel.isOpaque = false; panel.backgroundColor = .clear; panel.hasShadow = false; panel.hidesOnDeactivate = false; panel.isReleasedWhenClosed = false; panel.becomesKeyOnlyIfNeeded = true; panel.animationBehavior = .none
        let view = NSHostingView(rootView: StripView { [weak self] on in self?.overStrip = on; self?.settle() })
        view.sizingOptions = [.intrinsicContentSize]
        panel.contentView = view
    }
    func hover(_ on: Bool) { overThing = on; settle() }
    /// What plays or what is said has changed.
    func settle() {
        let n = model.now, says = n.notice != nil || (n.offer?.progress == nil && n.offer != nil), want = widget?.window.isVisible == true && !n.classic && (overThing || overStrip || says)
        going?.cancel()
        if want { show() } else if shown {
            let w = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { self?.hide() } }
            going = w
            DispatchQueue.main.asyncAfter(deadline: .now() + (n.classic ? 0 : 0.9), execute: w)
        }
    }
    private func place() {
        guard let widget, let view = panel.contentView else { return }
        let size = view.fittingSize, f = widget.window.frame, k = f.width / 960, box = model.now.box ?? [0, 0, 960, 540], middle = f.minX + (box[0] + box[2]) / 2 * k
        var y = f.maxY - box[3] * k - 12 - size.height
        if let s = (widget.window.screen ?? NSScreen.main)?.visibleFrame { y = max(y, s.minY + 6) }
        panel.setFrame(NSRect(x: (middle - size.width / 2).rounded(), y: y.rounded(), width: size.width, height: size.height), display: true)
    }
    private func show() {
        guard let widget else { return }
        place()
        if shown { return }
        shown = true
        panel.level = widget.window.level
        panel.alphaValue = 0
        widget.window.addChildWindow(panel, ordered: .above)
        NSAnimationContext.runAnimationGroup { $0.duration = 0.18; panel.animator().alphaValue = 1 }
    }
    private func hide() {
        shown = false; overStrip = false
        NSAnimationContext.runAnimationGroup { $0.duration = 0.25; panel.animator().alphaValue = 0 } completionHandler: { [weak self] in MainActor.assumeIsolated {
            guard let self, !self.shown else { return }
            self.widget?.window.removeChildWindow(self.panel)
            self.panel.orderOut(nil)
        } }
    }
    /// The thing was moved or has another size.
    func follow() { if shown { place() } }
    var view: NSView { panel.contentView! }
}

struct StripView: View {
    private let model = Model.shared
    let hover: (Bool) -> Void
    var body: some View {
        let n = model.now
        VStack(spacing: 6) {
            if let text = n.notice ?? n.offer?.text {
                HStack(spacing: 8) {
                    Text(text).lineLimit(1)
                    if n.notice == nil, let a = n.offer?.action { Button(a) { model.act("offer") }.buttonStyle(.plain).foregroundStyle(.tint) }
                }.font(.callout).padding(.horizontal, 14).padding(.vertical, 7).modifier(Ground())
            }
            HStack(spacing: 14) {
                button("backward.fill", "Previous") { model.act("prev") }
                button(n.playing ? "pause.fill" : "play.fill", n.playing ? "Pause" : "Play") { model.act("toggle") }
                button("forward.fill", n.kind == "try" && !model.queue.items.isEmpty ? "Back to the list" : "Next") { model.act("next") }
                Divider().frame(height: 14)
                button(n.muted || n.volume == 0 ? "speaker.slash.fill" : "speaker.wave.2.fill", n.muted ? "Sound On" : "Mute") { model.act("order", ["order": "mute"]) }
                Slider(value: Binding(get: { n.muted ? 0 : n.volume }, set: { model.act("volume", ["value": $0]) }), in: 0...1) { if !$0 { model.act("volume", ["value": model.now.volume, "done": true]) } }.controlSize(.mini).frame(width: 72).accessibilityLabel("Volume")
                Divider().frame(height: 14)
                button("music.note.list", "Library") { model.act("window", ["name": "songs"]) }
                Menu {
                    if n.made { Button("Change This Theme…") { model.act("window", ["name": "make", "about": n.song ?? NSNull()]) } }
                    if n.kind == "song" { Button("Play in the Player This Time") { model.act("classic") } }
                    Button("All Themes") { model.act("window", ["name": "themes"]) }
                } label: { Image(systemName: "ellipsis") }.menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize().accessibilityLabel("More")
            }.padding(.horizontal, 16).padding(.vertical, 9).modifier(Ground())
        }.padding(4).fixedSize().onHover(perform: hover)
    }
    private func button(_ icon: String, _ name: String, _ act: @escaping () -> Void) -> some View { Button(action: act) { Image(systemName: icon).frame(width: 16) }.buttonStyle(.plain).help(name).accessibilityLabel(name) }
    private struct Ground: ViewModifier { func body(content: Content) -> some View { content.background(.regularMaterial, in: .capsule).overlay(Capsule().strokeBorder(.white.opacity(0.12))) } }
}
