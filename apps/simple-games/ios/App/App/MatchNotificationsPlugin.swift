import Foundation
import Darwin
import UIKit
import UserNotifications
import Capacitor

final class MatchNotificationCenter: NSObject, UNUserNotificationCenterDelegate {
    static let shared = MatchNotificationCenter()
    private let onlineKey = "sg.match-notification.online.v1"
    private var online: MatchNotificationBinding?
    private var nearby: MatchNotificationBinding?
    private var pending: [AnyHashable: Any]?
    private var notifiedPeers = Set<String>()
    private(set) var token: [String: Any]?
    var deliver: ((String, [String: Any]) -> Bool)?
    private var waiting: (() -> Void)?
    private var timeout: DispatchWorkItem?
    private var now: Double { Date().timeIntervalSince1970 * 1000 }
    private var monotonic: Double {
        var timebase = mach_timebase_info_data_t()
        mach_timebase_info(&timebase)
        return Double(mach_continuous_time()) * Double(timebase.numer) / Double(timebase.denom) / 1_000_000
    }

    func install() {
        UNUserNotificationCenter.current().delegate = self
        // Host keys and this monotonic lease belong to the live process. A new
        // process cannot resurrect an old room using a changed device clock.
        UserDefaults.standard.removeObject(forKey: onlineKey)
    }
    func status(_ completion: @escaping ([String: Any]) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            DispatchQueue.main.async {
                let permission: String
                switch settings.authorizationStatus {
                case .authorized, .provisional, .ephemeral: permission = "granted"
                case .notDetermined: permission = "prompt"
                default: permission = "denied"
                }
                var result: [String: Any] = ["permission": permission, "pushAvailable": true]
                if permission == "granted", let token = self.token { result["token"] = token }
                completion(result)
            }
        }
    }
    func request(online: Bool, call: CAPPluginCall) {
        guard waiting == nil else { call.reject("Notification registration in progress"); return }
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
            DispatchQueue.main.async {
                guard granted, online else { self.status { call.resolve($0) }; return }
                // Registration starts only after explicit opt-in. The dialog itself has no timer.
                guard self.waiting == nil else { call.reject("Notification registration in progress"); return }
                self.waiting = { self.status { call.resolve($0) } }
                let timeout = DispatchWorkItem { self.finishRegistration() }
                self.timeout = timeout
                DispatchQueue.main.asyncAfter(deadline: .now() + 10, execute: timeout)
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }
    func registered(_ data: Data) {
        let value = data.map { String(format: "%02x", $0) }.joined()
        guard !value.isEmpty else { finishRegistration(); return }
        token = ["provider": "apns", "value": value,
            "environment": Bundle.main.object(forInfoDictionaryKey: "MatchPushEnvironment") as? String ?? "production"]
        if let token { _ = deliver?("token", token) }
        finishRegistration()
    }
    func finishRegistration() {
        timeout?.cancel(); timeout = nil
        let complete = waiting; waiting = nil; complete?()
    }
    func configure(_ call: CAPPluginCall, source: String) {
        let id = call.getString(source == "online" ? "lobbyId" : "sessionId") ?? ""
        guard let binding = MatchNotificationBinding(source: source, id: id,
            game: call.getString("game") ?? "", expires: call.getDouble("expires") ?? 0,
            title: call.getString("title") ?? "", body: call.getString("body") ?? "",
            now: source == "online" ? (call.getDouble("serverNow") ?? now) : now, monotonic: monotonic) else {
            call.reject("Invalid notification binding"); return
        }
        if source == "online" {
            if let old = online, old.id != binding.id { clear("online") }
            online = binding
        } else { nearby = binding; notifiedPeers.removeAll() }
        call.resolve()
    }
    func clear(_ source: String, expectedID: String? = nil) {
        if let expectedID, (source == "online" ? online : nearby)?.id != expectedID { return }
        let previous = source == "online" ? online : nearby
        if source == "online" { online = nil }
        else { nearby = nil; notifiedPeers.removeAll() }
        let id = "sg-match-\(source)"
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: [id])
        UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: [id])
        // Remote request identifiers are assigned by APNs, unlike our local fixed ID.
        if let previous {
            UNUserNotificationCenter.current().getDeliveredNotifications { notifications in
                let identifiers = notifications.filter {
                    let payload = $0.request.content.userInfo
                    return payload["kind"] as? String == "sg-match" &&
                        payload[source == "online" ? "lobbyId" : "sessionId"] as? String == previous.id
                }.map { $0.request.identifier }
                UNUserNotificationCenter.current().removeDeliveredNotifications(withIdentifiers: identifiers)
            }
        }
        if pending?["source"] as? String == source || (source == "online" && pending?["lobbyId"] != nil) { pending = nil }
    }
    func nearbyRequest(peer: String) {
        guard UIApplication.shared.applicationState != .active, let binding = nearby,
              binding.expires > binding.serverTime(monotonic: monotonic), notifiedPeers.count < 16, notifiedPeers.insert(peer).inserted else { return }
        let content = UNMutableNotificationContent()
        content.title = binding.title; content.body = binding.body; content.sound = .default
        content.userInfo = binding.payload
        // This is a detected physical connection request, not an authenticated member/join.
        UNUserNotificationCenter.current().add(UNNotificationRequest(
            identifier: "sg-match-nearby", content: content, trigger: nil))
    }
    private func binding(for value: [AnyHashable: Any]) -> MatchNotificationBinding? {
        let binding = value["source"] as? String == "nearby" ? nearby : online
        guard let binding, binding.accepts(value, now: binding.serverTime(monotonic: monotonic)) else { return nil }
        return binding
    }
    func consume() -> [String: Any]? {
        defer { pending = nil }
        guard let pending, let binding = binding(for: pending) else { return nil }
        return binding.action
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
        withCompletionHandler completion: @escaping (UNNotificationPresentationOptions) -> Void) {
        // The current lobby already displays arrivals. Never duplicate it with an OS banner.
        completion([])
    }
    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
        withCompletionHandler completion: @escaping () -> Void) {
        DispatchQueue.main.async {
            defer { completion() }
            guard response.actionIdentifier == UNNotificationDefaultActionIdentifier,
                  let binding = self.binding(for: response.notification.request.content.userInfo) else { return }
            let delivered = self.deliver?("action", binding.action) ?? false
            self.pending = delivered ? nil : response.notification.request.content.userInfo
        }
    }
}

@objc(MatchNotificationsPlugin)
public final class MatchNotificationsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "MatchNotificationsPlugin"
    public let jsName = "MatchNotifications"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "requestPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configureOnline", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearOnline", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "configureNearby", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "consumeLaunch", returnType: CAPPluginReturnPromise)
    ]
    public override func load() {
        MatchNotificationCenter.shared.deliver = { [weak self] event, value in
            guard let self, self.hasListeners(event) else { return false }
            self.notifyListeners(event, data: value); return true
        }
    }
    @objc func requestPermission(_ call: CAPPluginCall) {
        DispatchQueue.main.async { MatchNotificationCenter.shared.request(online: call.getBool("online") == true, call: call) }
    }
    @objc func getStatus(_ call: CAPPluginCall) { MatchNotificationCenter.shared.status { call.resolve($0) } }
    @objc func configureOnline(_ call: CAPPluginCall) {
        DispatchQueue.main.async { MatchNotificationCenter.shared.configure(call, source: "online") }
    }
    @objc func clearOnline(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            MatchNotificationCenter.shared.clear("online", expectedID: call.getString("lobbyId"))
            call.resolve()
        }
    }
    @objc func configureNearby(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if call.getBool("enabled") == true { MatchNotificationCenter.shared.configure(call, source: "nearby") }
            else { MatchNotificationCenter.shared.clear("nearby"); call.resolve() }
        }
    }
    @objc func consumeLaunch(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["action": MatchNotificationCenter.shared.consume() as Any? ?? NSNull()]) }
    }
}
