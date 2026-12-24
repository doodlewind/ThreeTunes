// GETs to the few hosts this app asks, redirects included, without cookies:
// words (LRCLIB), covers (the iTunes catalogue), and collections of themes (GitHub).
import Foundation

final class Web: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    private static let hosts = ["lrclib.net", "itunes.apple.com", "*.mzstatic.com", "api.github.com", "raw.githubusercontent.com"]
    private let session: URLSession = {
        let c = URLSessionConfiguration.ephemeral
        c.httpCookieStorage = nil
        c.timeoutIntervalForRequest = 25
        c.httpAdditionalHeaders = ["User-Agent": "MusicPlayer/\(appVersion)"]
        return URLSession(configuration: c)
    }()

    private func allows(_ url: URL?) -> Bool {
        guard let url, url.scheme == "https", url.user == nil, url.port == nil || url.port == 443, let host = url.host?.lowercased() else { return false }
        return Web.hosts.contains { $0.hasPrefix("*.") ? host.hasSuffix($0.dropFirst()) : host == $0 }
    }
    func get(_ text: String, most: Int) async throws -> (status: Int, type: String, data: Data) {
        guard let url = URL(string: text), allows(url) else { throw Failure("Not one of the hosts this app asks: \(text.prefix(120))") }
        let (bytes, r) = try await session.bytes(for: URLRequest(url: url), delegate: self)
        let h = r as? HTTPURLResponse
        guard allows(h?.url) else { throw Failure("The answer came from another host") }
        let limit = most > 0 ? most : 32 << 20
        guard r.expectedContentLength <= Int64(limit) else { throw Failure("\(url.lastPathComponent) is too large") }
        var data = Data(capacity: max(0, Int(r.expectedContentLength)))
        for try await b in bytes { data.append(b); if data.count > limit { throw Failure("\(url.lastPathComponent) is too large") } }
        return (h?.statusCode ?? 0, h?.mimeType ?? "", data)
    }
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse, newRequest request: URLRequest) async -> URLRequest? { allows(request.url) ? request : nil }
}
