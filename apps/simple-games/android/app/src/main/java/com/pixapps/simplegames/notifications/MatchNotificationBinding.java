package com.pixapps.simplegames.notifications;

import java.util.Map;

/** Bounded metadata, never participant names, messages, or connection credentials. */
final class MatchNotificationBinding {
    final String source, id, game, title, body;
    final long expires;
    private final long observedTime, observedMonotonic;
    static boolean identifier(String value) {
        return value != null && value.matches("[A-Za-z0-9_-]{1,128}");
    }
    MatchNotificationBinding(String source, String id, String game, long expires, String title, String body, long now) {
        this(source, id, game, expires, title, body, now, 0);
    }
    MatchNotificationBinding(String source, String id, String game, long expires, String title, String body, long now, long monotonic) {
        if (now <= 0 || monotonic < 0 || (!"online".equals(source) && !"nearby".equals(source)) || !identifier(id) || !identifier(game)
            || expires <= now || expires - now > ("online".equals(source) ? 600000L : 7200000L)
            || title == null || title.isEmpty() || title.length() > 120
            || body == null || body.isEmpty() || body.length() > 240)
            throw new IllegalArgumentException("Invalid notification binding");
        this.source = source; this.id = id; this.game = game; this.expires = expires;
        this.title = title; this.body = body;
        this.observedTime = now; this.observedMonotonic = monotonic;
    }
    long serverTime(long monotonic) {
        if (monotonic < observedMonotonic) return Long.MAX_VALUE;
        try { return Math.addExact(observedTime, monotonic - observedMonotonic); }
        catch (ArithmeticException error) { return Long.MAX_VALUE; }
    }
    boolean accepts(Map<String, String> payload, long now) {
        try {
            long until = Long.parseLong(payload.getOrDefault("expires", "0"));
            return expires > now && until > now && until <= expires
                && "sg-match".equals(payload.get("kind")) && game.equals(payload.get("game"))
                && id.equals(payload.get("online".equals(source) ? "lobbyId" : "sessionId"))
                && ("online".equals(source) || "nearby".equals(payload.get("source")));
        } catch (NumberFormatException error) { return false; }
    }
}
