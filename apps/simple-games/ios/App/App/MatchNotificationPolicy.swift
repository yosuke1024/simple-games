import Foundation

/// No credentials or player text: a notification can only revisit the room
/// explicitly armed by this installation, while its short lifetime is valid.
struct MatchNotificationBinding {
    let source: String
    let id: String
    let game: String
    let expires: Double
    let title: String
    let body: String
    private let observedTime: Double
    private let observedMonotonic: Double
    static func identifier(_ value: String) -> Bool {
        !value.isEmpty && value.count <= 128 && value.range(of: "^[A-Za-z0-9_-]+$", options: .regularExpression) != nil
    }
    init?(source: String, id: String, game: String, expires: Double, title: String, body: String, now: Double, monotonic: Double = 0) {
        guard source == "online" || source == "nearby", Self.identifier(id), Self.identifier(game),
              now.isFinite, now > 0, monotonic.isFinite, monotonic >= 0, expires.isFinite, expires > now, expires <= now + (source == "online" ? 600_000 : 7_200_000),
              !title.isEmpty, title.count <= 120, !body.isEmpty, body.count <= 240 else { return nil }
        self.source = source; self.id = id; self.game = game; self.expires = expires
        self.title = title; self.body = body
        self.observedTime = now; self.observedMonotonic = monotonic
    }
    var action: [String: Any] {
        ["source": source, source == "online" ? "lobbyId" : "sessionId": id, "game": game]
    }
    var payload: [String: Any] {
        var value = action; value["kind"] = "sg-match"; value["expires"] = expires; return value
    }
    func serverTime(monotonic: Double) -> Double {
        guard monotonic.isFinite, monotonic >= observedMonotonic else { return .infinity }
        return observedTime + (monotonic - observedMonotonic)
    }
    func accepts(_ value: [AnyHashable: Any], now: Double) -> Bool {
        guard now < expires, value["kind"] as? String == "sg-match", value["game"] as? String == game,
              let until = value["expires"] as? NSNumber, until.doubleValue > now,
              until.doubleValue <= expires else { return false }
        if source == "online" { return value["lobbyId"] as? String == id }
        return value["source"] as? String == "nearby" && value["sessionId"] as? String == id
    }
}
