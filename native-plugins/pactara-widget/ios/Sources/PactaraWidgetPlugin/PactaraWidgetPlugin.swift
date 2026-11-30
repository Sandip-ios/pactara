import Capacitor
import Foundation
import Security
import WidgetKit

/// Bridge between the Pactara web app and the iPhone widget extension.
/// Everything is shared through the App Group "group.app.pactara":
/// - the widget token lives in the Keychain, access group = the App Group
///   (readable after first unlock so lock screen widgets work);
/// - the API base URL and the running-workout snapshot live in the App Group
///   UserDefaults suite.
/// Keys must match native-assets/ios/PactaraWidget/WidgetStore.swift.
@objc(PactaraWidgetPlugin)
public class PactaraWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PactaraWidgetPlugin"
    public let jsName = "PactaraWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearToken", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRunningWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearRunningWorkout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "reloadAll", returnType: CAPPluginReturnPromise)
    ]

    static let appGroup = "group.app.pactara"
    static let tokenAccount = "widget-token"
    static let service = "app.pactara.widget"
    private var defaults: UserDefaults? { UserDefaults(suiteName: PactaraWidgetPlugin.appGroup) }

    @objc func isSupported(_ call: CAPPluginCall) {
        if #available(iOS 17.0, *) { call.resolve(["supported": true]) } else { call.resolve(["supported": false]) }
    }

    @objc func getToken(_ call: CAPPluginCall) {
        call.resolve(["token": readToken() as Any? ?? NSNull()])
    }

    @objc func setToken(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), !token.isEmpty else { call.reject("token required"); return }
        if let base = call.getString("apiBase") { defaults?.set(base, forKey: "apiBase") }
        guard writeToken(token) else { call.reject("Could not save the widget token"); return }
        defaults?.removeObject(forKey: "cachedPayload")
        reload()
        call.resolve()
    }

    @objc func clearToken(_ call: CAPPluginCall) {
        deleteToken()
        defaults?.removeObject(forKey: "cachedPayload")
        defaults?.removeObject(forKey: "runningWorkout")
        reload()
        call.resolve()
    }

    @objc func setRunningWorkout(_ call: CAPPluginCall) {
        let snapshot: [String: Any] = [
            "startedAt": call.getDouble("startedAt") ?? Date().timeIntervalSince1970 * 1000,
            "title": call.getString("title") ?? "",
            "exerciseIndex": call.getInt("exerciseIndex") ?? 0,
            "exerciseCount": call.getInt("exerciseCount") ?? 0,
            "exerciseName": call.getString("exerciseName") ?? ""
        ]
        if let data = try? JSONSerialization.data(withJSONObject: snapshot) {
            defaults?.set(data, forKey: "runningWorkout")
        }
        reload()
        call.resolve()
    }

    @objc func clearRunningWorkout(_ call: CAPPluginCall) {
        defaults?.removeObject(forKey: "runningWorkout")
        reload()
        call.resolve()
    }

    @objc func reloadAll(_ call: CAPPluginCall) {
        reload()
        call.resolve()
    }

    private func reload() {
        if #available(iOS 14.0, *) { WidgetCenter.shared.reloadAllTimelines() }
    }

    // MARK: Keychain

    private func baseQuery() -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: PactaraWidgetPlugin.service,
            kSecAttrAccount as String: PactaraWidgetPlugin.tokenAccount,
            kSecAttrAccessGroup as String: PactaraWidgetPlugin.appGroup
        ]
    }

    private func readToken() -> String? {
        var query = baseQuery()
        query[kSecReturnData as String] = true
        query[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &item) == errSecSuccess, let data = item as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func writeToken(_ token: String) -> Bool {
        deleteToken()
        var query = baseQuery()
        query[kSecValueData as String] = Data(token.utf8)
        query[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
        return SecItemAdd(query as CFDictionary, nil) == errSecSuccess
    }

    private func deleteToken() {
        SecItemDelete(baseQuery() as CFDictionary)
    }
}
