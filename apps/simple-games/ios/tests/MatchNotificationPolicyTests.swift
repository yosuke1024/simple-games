import Foundation

@main struct MatchNotificationPolicyTests {
    static func main() {
        for source in ["online", "nearby"] {
            let binding = MatchNotificationBinding(source: source, id: "room-1", game: "reversi",
                expires: 2000, title: "Simple Games", body: "Request", now: 1000)!
            assert(binding.accepts(binding.payload, now: 1500))
            assert(!binding.accepts(binding.payload, now: 2000))
            var value = binding.payload; value["expires"] = 3000
            assert(!binding.accepts(value, now: 1500))
            value = binding.payload; value["game"] = "gomoku"
            assert(!binding.accepts(value, now: 1500))
            value = binding.payload; value[source == "online" ? "lobbyId" : "sessionId"] = "old-room"
            assert(!binding.accepts(value, now: 1500))
            assert(MatchNotificationBinding(source: source, id: "../id", game: "reversi",
                expires: 2000, title: "Title", body: "Body", now: 1000) == nil)
        }
        assert(MatchNotificationBinding(source: "online", id: "id", game: "reversi",
            expires: 601001, title: "Title", body: "Body", now: 1000) == nil)
        assert(MatchNotificationBinding(source: "nearby", id: "id", game: "reversi",
            expires: 7201001, title: "Title", body: "Body", now: 1000) == nil)
        let clock = MatchNotificationBinding(source: "online", id: "room", game: "reversi",
            expires: 2000, title: "Title", body: "Body", now: 1000, monotonic: 200)!
        assert(clock.serverTime(monotonic: 250) == 1050)
        assert(clock.serverTime(monotonic: 199).isInfinite)
        assert(!clock.accepts(clock.payload, now: clock.serverTime(monotonic: 1200)))
        print("Match notification policy tests passed")
    }
}
