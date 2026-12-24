// The slow scripts (core/worker.ts) on a thread of their own: tags, listening to a recording, comparing fingerprints.
import Foundation
import JavaScriptCore

final class Worker: @unchecked Sendable {
    private let queue: DispatchQueue
    private var context: JSContext?
    private var wrong = ""
    init(_ name: String) { queue = DispatchQueue(label: "worker." + name, qos: .utility) }

    /// On `queue`. The script is loaded when it is first needed.
    private func ready() throws -> JSContext {
        if let context { return context }
        guard let c = JSContext(), let script = try? String(contentsOf: Files.resources.appendingPathComponent("core/worker.js"), encoding: .utf8) else { throw Failure("core/worker.js is missing from the app") }
        c.exceptionHandler = { [weak self] _, e in self?.wrong = e?.toString() ?? "It failed" }
        c.evaluateScript(script)
        context = c
        return c
    }
    private func work<T: Sendable>(_ run: @escaping (JSContext) throws -> T) async throws -> T {
        try await withCheckedThrowingContinuation { done in
            queue.async {
                do {
                    let c = try self.ready()
                    self.wrong = ""
                    let v = try run(c)
                    if self.wrong.isEmpty { done.resume(returning: v) } else { done.resume(throwing: Failure(self.wrong)) }
                } catch { done.resume(throwing: error) }
            }
        }
    }
    private static func buffer(_ data: Data, _ c: JSContext) -> JSValue {
        // (JavaScript owns the copy and frees it)
        let n = max(data.count, 1), p = UnsafeMutableRawPointer.allocate(byteCount: n, alignment: 16)
        data.copyBytes(to: p.assumingMemoryBound(to: UInt8.self), count: data.count)
        let o = JSObjectMakeArrayBufferWithBytesNoCopy(c.jsGlobalContextRef, p, data.count, { p, _ in p?.deallocate() }, nil, nil)
        return JSValue(jsValueRef: o, in: c)
    }
    private static func bytes(_ v: JSValue?) -> Data? {
        guard let v, let c = v.context, let o = JSValueToObject(c.jsGlobalContextRef, v.jsValueRef, nil), let p = JSObjectGetTypedArrayBytesPtr(c.jsGlobalContextRef, o, nil) else { return nil }
        return Data(bytes: p + JSObjectGetTypedArrayByteOffset(c.jsGlobalContextRef, o, nil), count: JSObjectGetTypedArrayByteLength(c.jsGlobalContextRef, o, nil))
    }
    private static let encodings: [String: String.Encoding] = [
        "utf-8": .utf8, "utf-16le": .utf16LittleEndian, "utf-16be": .utf16BigEndian, "shift_jis": .shiftJIS, "latin1": .isoLatin1,
        "gb18030": String.Encoding(rawValue: CFStringConvertEncodingToNSStringEncoding(CFStringEncoding(CFStringEncodings.GB_18030_2000.rawValue))),
    ]

    /// What the file says about itself, as JSON.
    func facts(_ file: URL) async throws -> String {
        let data = try Data(contentsOf: file, options: .alwaysMapped)
        return try await work { c in
            let read: @convention(block) (Double, Double) -> JSValue = { at, n in
                let from = min(max(0, Int(at)), data.count), to = min(data.count, from + max(0, Int(n)))
                return Worker.buffer(data.subdata(in: from..<to), JSContext.current())
            }
            let text: @convention(block) (JSValue, String) -> Any? = { b, name in
                guard let d = Worker.bytes(b), let e = Worker.encodings[name] else { return NSNull() }
                return String(data: d, encoding: e) ?? NSNull()
            }
            return c.objectForKeyedSubscript("worker").invokeMethod("facts", withArguments: [data.count, unsafeBitCast(read, to: AnyObject.self), unsafeBitCast(text, to: AnyObject.self)])?.toString() ?? "{}"
        }
    }
    struct Heard: Sendable { let study: String, table: Data, print: Data }
    func study(_ channels: [Data], rate: Double, lines: String) async throws -> Heard {
        try await work { c in
            var out: Heard?, error = "Nothing was heard"
            let done: @convention(block) (JSValue, JSValue, JSValue, JSValue) -> Void = { e, s, t, p in
                if e.isNull, let t = Worker.bytes(t), let p = Worker.bytes(p) { out = Heard(study: s.toString(), table: t, print: p) } else { error = e.toString() }
            }
            c.objectForKeyedSubscript("worker").invokeMethod("study", withArguments: [channels.map { Worker.buffer($0, c) }, rate, lines, unsafeBitCast(done, to: AnyObject.self)])
            guard let out else { throw Failure(error) }
            return out
        }
    }
    func same(_ mine: Data, _ theirs: [(String, Data)]) async throws -> String {
        try await work { c in c.objectForKeyedSubscript("worker").invokeMethod("same", withArguments: [Worker.buffer(mine, c), theirs.map(\.0), theirs.map { Worker.buffer($0.1, c) }])?.toString() ?? "{}" }
    }
}
