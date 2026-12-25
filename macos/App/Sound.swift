// What is heard: one file at a time through ten bands of equaliser. Says where it is whenever that changes by other means
// than time passing, and every few seconds, so that nobody drifts.
import AVFoundation

@MainActor
final class Sound {
    var onBeat: (_ t: Double, _ playing: Bool, _ ended: Bool) -> Void = { _, _, _ in }

    private static let hertz: [Float] = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
    private let engine = AVAudioEngine(), player = AVAudioPlayerNode(), bands = AVAudioUnitEQ(numberOfBands: 10)
    private var file: AVAudioFile?, loop: Double?, turn = 0
    /// Seconds into the song at which what is in the player now began.
    private var from = 0.0, playing = false, joined: AVAudioFormat?, timer: Timer?, resting: DispatchWorkItem?
    private(set) var loudness: Float = 0

    init() {
        engine.attach(player); engine.attach(bands)
        for (i, b) in bands.bands.enumerated() { b.filterType = i == 0 ? .lowShelf : i == 9 ? .highShelf : .parametric; b.frequency = Sound.hertz[i]; b.bandwidth = 1; b.gain = 0; b.bypass = false }
        // Other headphones, another rate: the engine has stopped and goes on where it was.
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in MainActor.assumeIsolated {
            guard let self, self.file != nil else { return }
            let t = self.time, was = self.playing
            self.joined = nil
            self.put(t, play: was)
        } }
    }

    private var length: Double { file.map { Double($0.length) / $0.processingFormat.sampleRate } ?? 0 }
    var time: Double {
        guard playing, let at = player.lastRenderTime, let p = player.playerTime(forNodeTime: at) else { return from }
        // (what is rendered now is heard a little later, with wireless headphones much later)
        let t = from + max(0, Double(p.sampleTime) / p.sampleRate - engine.outputNode.presentationLatency)
        return min(t, loop ?? length)
    }

    func open(_ url: URL, at: Double, play: Bool, loop: Double?) async throws -> Double {
        close()
        let mine = turn, f = try await Task.detached(priority: .userInitiated) { let f = try AVAudioFile(forReading: url); _ = f.length; return f }.value
        guard mine == turn else { return 0 }
        file = f
        self.loop = loop
        put(at, play: play)
        return length
    }
    func close() {
        turn += 1
        player.stop()
        file = nil; loop = nil; from = 0; playing = false
        timer?.invalidate(); timer = nil
        rest()
    }

    /// From this time on.
    private func put(_ t: Double, play: Bool) {
        guard let file else { return }
        turn += 1
        let mine = turn, format = file.processingFormat, whole = loop ?? length
        player.stop()
        if joined != format { join(format) }
        from = min(max(0, t), max(0, whole - 0.05))
        // The tune that goes round under a longer song: as many turns as the song needs. (In frames: seconds that do not
        // quite add up to a turn leave a rest too small to add, and that never ends.)
        let end = loop.map { AVAudioFramePosition($0 * format.sampleRate) } ?? file.length
        var at = AVAudioFramePosition(from * format.sampleRate), pieces: [(AVAudioFramePosition, AVAudioFrameCount)] = []
        while at < end, file.length > 0 {
            let start = at % file.length, n = min(file.length - start, end - at)
            pieces.append((start, AVAudioFrameCount(n)))
            at += n
        }
        for (i, p) in pieces.enumerated() {
            player.scheduleSegment(file, startingFrame: p.0, frameCount: p.1, at: nil, completionCallbackType: .dataPlayedBack) { [weak self] _ in
                guard i == pieces.count - 1 else { return }
                DispatchQueue.main.async { MainActor.assumeIsolated { self?.ended(mine) } }
            }
        }
        playing = false
        if play { self.play() } else { beat() }
    }
    /// (A running engine takes no other format: it raises an exception that Swift cannot catch, and what is left of the
    /// main thread's bookkeeping crashes a moment later.)
    private func join(_ format: AVAudioFormat) {
        engine.stop()
        if listening { bands.removeTap(onBus: 0); listening = false }
        engine.connect(player, to: bands, format: format)
        engine.connect(bands, to: engine.mainMixerNode, format: format)
        joined = format
    }
    private func ended(_ mine: Int) {
        guard mine == turn, playing else { return }
        let whole = loop ?? length
        put(0, play: false)
        from = whole
        onBeat(whole, false, true)
    }
    private func beat() { onBeat(time, playing, false) }

    func play() {
        guard file != nil, !playing else { return }
        if from >= (loop ?? length) - 0.05 { return put(0, play: true) }
        resting?.cancel()
        listen()
        if !engine.isRunning { do { try engine.start() } catch { NSLog("sound: %@", error.localizedDescription); return beat() } }
        player.play()
        playing = true
        beat()
        timer?.invalidate()
        timer = Timer.scheduledTimer(withTimeInterval: 4, repeats: true) { [weak self] _ in MainActor.assumeIsolated { self?.beat() } }
    }
    func pause() {
        guard playing else { return }
        let t = time
        timer?.invalidate(); timer = nil
        // (what was queued starts anew from here: a paused node keeps counting from its own beginning)
        put(t, play: false)
        rest()
    }
    /// Nothing to play: after a moment the sound hardware is let go.
    private func rest() {
        resting?.cancel()
        let w = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { if let self, !self.playing { self.engine.stop() } } }
        resting = w
        DispatchQueue.main.asyncAfter(deadline: .now() + 3, execute: w)
    }
    func seek(_ t: Double) { put(t, play: playing) }

    func volume(_ v: Double) { engine.mainMixerNode.outputVolume = Hooks.testing ? 0 : Float(min(max(v, 0), 1)) }
    /// -1…1 for each band: 12 dB either way.
    func equalise(_ values: [Float], on: Bool) { for (i, b) in bands.bands.enumerated() { b.gain = on && i < values.count ? values[i] * 12 : 0 } }

    /// In a test run nobody hears it: it is measured before the volume.
    private var listening = false
    private func listen() {
        guard Hooks.testing, !listening else { return }
        listening = true
        bands.installTap(onBus: 0, bufferSize: 2048, format: nil) { [weak self] b, _ in
            guard let p = b.floatChannelData?[0], b.frameLength > 0 else { return }
            var s: Float = 0
            for i in 0..<Int(b.frameLength) { s += p[i] * p[i] }
            let v = (s / Float(b.frameLength)).squareRoot()
            DispatchQueue.main.async { MainActor.assumeIsolated { self?.loudness = v } }
        }
    }
}
