package com.pixapps.simplegames.notifications;

import org.junit.Test;
import static org.junit.Assert.*;
import java.util.HashMap;
import java.util.Map;

public class MatchNotificationBindingTest {
    private MatchNotificationBinding binding(String source) {
        return new MatchNotificationBinding(source, "room-1", "reversi", 2000, "Simple Games", "Request", 1000);
    }
    private Map<String, String> payload(String source) {
        Map<String, String> value = new HashMap<>();
        value.put("kind", "sg-match"); value.put("game", "reversi"); value.put("expires", "2000");
        value.put(source.equals("online") ? "lobbyId" : "sessionId", "room-1");
        if (source.equals("nearby")) value.put("source", source);
        return value;
    }
    @Test public void acceptsOnlyCurrentUnexpiredRoom() {
        for (String source : new String[]{"online", "nearby"}) {
            MatchNotificationBinding binding = binding(source);
            Map<String, String> value = payload(source);
            assertTrue(binding.accepts(value, 1500));
            assertFalse(binding.accepts(value, 2000));
            value.put("expires", "3000"); assertFalse(binding.accepts(value, 1500));
            value.put("expires", "not-a-time"); assertFalse(binding.accepts(value, 1500));
            value = payload(source); value.put("game", "gomoku"); assertFalse(binding.accepts(value, 1500));
            value = payload(source); value.put(source.equals("online") ? "lobbyId" : "sessionId", "old-room");
            assertFalse(binding.accepts(value, 1500));
            assertFalse(binding.accepts(payload(source.equals("online") ? "nearby" : "online"), 1500));
        }
    }
    @Test public void usesServerEpochAndMonotonicElapsedTimeWithoutWallClockExtension() {
        MatchNotificationBinding binding = new MatchNotificationBinding("online", "room-1", "reversi", 2000, "Title", "Body", 1000, 200);
        assertEquals(1050, binding.serverTime(250));
        assertEquals(Long.MAX_VALUE, binding.serverTime(199));
        assertFalse(binding.accepts(payload("online"), binding.serverTime(1200)));
    }
    @Test public void rejectsUnboundedBindings() {
        assertThrows(IllegalArgumentException.class, () -> new MatchNotificationBinding("online", "id", "reversi", 601001, "Title", "Body", 1000));
        assertThrows(IllegalArgumentException.class, () -> new MatchNotificationBinding("nearby", "id", "reversi", 7201001, "Title", "Body", 1000));
        assertThrows(IllegalArgumentException.class, () -> new MatchNotificationBinding("online", "../id", "reversi", 2000, "Title", "Body", 1000));
        assertThrows(IllegalArgumentException.class, () -> new MatchNotificationBinding("online", "id", "reversi", 2000, "Title", "", 1000));
    }
}
