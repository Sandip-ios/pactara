import Foundation
import Security
import WidgetKit

/// Shared with the app through the App Group "group.app.pactara".
/// Keys must match native-plugins/pactara-widget/.../PactaraWidgetPlugin.swift.
enum WidgetStore {
    static let appGroup = "group.app.pactara"
    static let service = "app.pactara.widget"
    static let tokenAccount = "widget-token"
    static let defaults = UserDefaults(suiteName: appGroup)

    static var apiBase: String { defaults?.string(forKey: "apiBase") ?? "https://pactara.lovable.app" }

    static func token() -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: tokenAccount,
            kSecAttrAccessGroup as String: appGroup,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    struct Cached: Codable {
        let payload: WidgetPayload
        let fetchedAt: Date
        /// Avatar URL -> image bytes, downloaded with the payload.
        let avatars: [String: Data]
    }

    static func cached() -> Cached? {
        guard let data = defaults?.data(forKey: "cachedPayload") else { return nil }
        return try? JSONDecoder().decode(Cached.self, from: data)
    }

    static func save(_ cached: Cached) {
        if let data = try? JSONEncoder().encode(cached) { defaults?.set(data, forKey: "cachedPayload") }
    }

    static func running() -> RunningSnapshot? {
        guard let data = defaults?.data(forKey: "runningWorkout"),
              let snap = try? JSONDecoder().decode(RunningSnapshot.self, from: data) else { return nil }
        // Same rule as the app: a workout open for more than 12 hours was abandoned.
        return Date().timeIntervalSince(snap.startDate) < 12 * 3600 ? snap : nil
    }
}

enum WidgetAPIError: Error { case signedOut, failed }

enum WidgetAPI {
    static func request(_ path: String, method: String = "GET", body: [String: Any]? = nil) async throws -> Data {
        guard let token = WidgetStore.token() else { throw WidgetAPIError.signedOut }
        guard let url = URL(string: WidgetStore.apiBase + path) else { throw WidgetAPIError.failed }
        var req = URLRequest(url: url, timeoutInterval: 12)
        req.httpMethod = method
        req.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        if let body {
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONSerialization.data(withJSONObject: body)
        }
        let (data, response) = try await URLSession.shared.data(for: req)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw WidgetAPIError.signedOut }
        guard (200..<300).contains(status) else { throw WidgetAPIError.failed }
        return data
    }

    static func today(groupId: String?) async throws -> WidgetPayload {
        var path = "/api/public/widget/today"
        if let groupId, !groupId.isEmpty { path += "?group=\(groupId)" }
        return try JSONDecoder().decode(WidgetPayload.self, from: try await request(path))
    }

    /// Downloads every avatar the payload shows (small thumbnails), skipping failures.
    static func avatars(for payload: WidgetPayload) async -> [String: Data] {
        var urls = Set<String>()
        for view in [payload.view, payload.atRiskView, payload.runningView].compactMap({ $0 }) {
            for face in view.allFaces { if let u = face.avatarUrl { urls.insert(u) } }
        }
        var out: [String: Data] = [:]
        await withTaskGroup(of: (String, Data?).self) { group in
            for u in urls {
                group.addTask {
                    guard let url = URL(string: u), let (data, _) = try? await URLSession.shared.data(from: url) else { return (u, nil) }
                    return (u, data)
                }
            }
            for await (u, data) in group { if let data { out[u] = data } }
        }
        return out
    }
}

extension WidgetView {
    var allFaces: [WidgetFace] {
        var faces = small.bottom.faces ?? []
        faces += medium.head.right.faces ?? []
        faces += medium.blocks.flatMap { $0.faces ?? [] }
        faces += medium.footer.faces ?? []
        faces += medium.footer.left?.faces ?? []
        return faces
    }
}
