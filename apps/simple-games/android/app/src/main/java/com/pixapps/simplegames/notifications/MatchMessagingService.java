package com.pixapps.simplegames.notifications;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

/** Data-only requests are validated before any system notification is posted. */
public final class MatchMessagingService extends FirebaseMessagingService {
    @Override public void onNewToken(String token) { MatchNotificationCenter.get(this).refreshed(token); }
    @Override public void onMessageReceived(RemoteMessage message) {
        MatchNotificationCenter.get(this).remote(message.getData());
    }
}
