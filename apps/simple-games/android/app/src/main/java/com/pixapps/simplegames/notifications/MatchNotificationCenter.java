package com.pixapps.simplegames.notifications;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.pixapps.simplegames.MainActivity;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Map;
import java.util.Set;
import org.json.JSONObject;

public final class MatchNotificationCenter {
    private static final String CHANNEL = "match-requests";
    private static final String EXTRA = "sg-match-notification";
    private static final int ONLINE_ID = 269, NEARBY_ID = 270;
    private static MatchNotificationCenter instance;
    public interface Delivery { boolean emit(String event, JSObject value); }
    private final Context context;
    private MatchNotificationBinding online, nearby;
    private final Set<String> notifiedPeers = new HashSet<>();
    private Map<String, String> pending;
    private String token;
    private Delivery delivery;
    private boolean foreground;
    private MatchNotificationCenter(Context context) {
        this.context = context.getApplicationContext();
        // A restarted process has lost its host keys; it must not revive a
        // previous room using a changed wall clock.
        this.context.getSharedPreferences("sg_match_notifications", Context.MODE_PRIVATE).edit().remove("online").apply();
    }
    public static synchronized MatchNotificationCenter get(Context context) {
        if (instance == null) instance = new MatchNotificationCenter(context);
        return instance;
    }
    synchronized void attach(Delivery value) { delivery = value; }
    synchronized void detach(Delivery value) { if (delivery == value) delivery = null; }
    synchronized void setForeground(Delivery owner, boolean active) { if (delivery == owner) foreground = active; }
    static boolean allowed(Context context) {
        return (Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED) && NotificationManagerCompat.from(context).areNotificationsEnabled();
    }
    synchronized JSObject token() {
        if (token == null) return null;
        JSObject result = new JSObject(); result.put("provider", "fcm"); result.put("value", token); return result;
    }
    public synchronized void refreshed(String value) {
        if (value == null || value.isEmpty() || value.length() > 4096 || value.equals(token)) return;
        token = value;
        if (delivery != null) delivery.emit("token", token());
    }
    private static JSObject action(MatchNotificationBinding binding) {
        JSObject result = new JSObject(); result.put("source", binding.source); result.put("game", binding.game);
        result.put("online".equals(binding.source) ? "lobbyId" : "sessionId", binding.id); return result;
    }
    private static JSObject payload(MatchNotificationBinding binding) {
        JSObject result = action(binding); result.put("kind", "sg-match"); result.put("expires", binding.expires); return result;
    }
    synchronized void configure(MatchNotificationBinding binding) {
        if ("online".equals(binding.source)) {
            if (online != null && !online.id.equals(binding.id)) clear("online");
            online = binding;
        } else { nearby = binding; notifiedPeers.clear(); }
    }
    public synchronized void clear(String source) { clear(source, null); }
    synchronized void clear(String source, String expectedId) {
        MatchNotificationBinding current = "online".equals(source) ? online : nearby;
        if (expectedId != null && (current == null || !expectedId.equals(current.id))) return;
        if ("online".equals(source)) { online = null; }
        else { nearby = null; notifiedPeers.clear(); }
        NotificationManagerCompat.from(context).cancel("online".equals(source) ? ONLINE_ID : NEARBY_ID);
        if (pending != null && (source.equals(pending.get("source")) || ("online".equals(source) && pending.containsKey("lobbyId")))) pending = null;
    }
    public synchronized void nearbyRequest(String peer) {
        if (foreground || nearby == null || nearby.expires <= nearby.serverTime(SystemClock.elapsedRealtime()) || notifiedPeers.size() >= 16
            || !notifiedPeers.add(peer)) return;
        show(nearby);
    }
    public synchronized void remote(Map<String, String> values) {
        if (!foreground && online != null && online.accepts(values, online.serverTime(SystemClock.elapsedRealtime()))) show(online);
    }
    private void show(MatchNotificationBinding binding) {
        if (!allowed(context)) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null) return;
        if (Build.VERSION.SDK_INT >= 26) manager.createNotificationChannel(
            new NotificationChannel(CHANNEL, "Simple Games", NotificationManager.IMPORTANCE_DEFAULT));
        int id = "online".equals(binding.source) ? ONLINE_ID : NEARBY_ID;
        Intent intent = new Intent(context, MainActivity.class).setAction("com.pixapps.simplegames.MATCH_NOTIFICATION")
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .putExtra(EXTRA, payload(binding).toString());
        PendingIntent open = PendingIntent.getActivity(context, id, intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder builder = Build.VERSION.SDK_INT >= 26
            ? new Notification.Builder(context, CHANNEL) : new Notification.Builder(context);
        builder.setSmallIcon(com.pixapps.simplegames.R.drawable.ic_match_notification)
            .setContentTitle(binding.title).setContentText(binding.body).setContentIntent(open)
            .setAutoCancel(true).setOnlyAlertOnce(true).setCategory(Notification.CATEGORY_SOCIAL)
            .setVisibility(Notification.VISIBILITY_PRIVATE);
        if (Build.VERSION.SDK_INT >= 26) builder.setTimeoutAfter(Math.max(1, binding.expires - binding.serverTime(SystemClock.elapsedRealtime())));
        try { manager.notify(id, builder.build()); } catch (SecurityException ignored) { /* OS permission changed. */ }
    }
    private MatchNotificationBinding matching(Map<String, String> values) {
        MatchNotificationBinding binding = "nearby".equals(values.get("source")) ? nearby : online;
        return binding != null && binding.accepts(values, binding.serverTime(SystemClock.elapsedRealtime())) ? binding : null;
    }
    synchronized void acceptIntent(Intent intent) {
        if (intent == null) return;
        String raw = intent.getStringExtra(EXTRA);
        intent.removeExtra(EXTRA); // Activity recreation must not replay a consumed tap.
        if (raw == null || raw.length() > 2048) return;
        try {
            JSONObject json = new JSONObject(raw); Map<String, String> values = new HashMap<>();
            Iterator<String> keys = json.keys();
            while (keys.hasNext()) { String key = keys.next(); values.put(key, json.optString(key, "")); }
            MatchNotificationBinding binding = matching(values);
            if (binding == null) return;
            pending = delivery != null && delivery.emit("action", action(binding)) ? null : values;
        } catch (Exception ignored) { /* No navigation for malformed or expired notifications. */ }
    }
    synchronized JSObject consume() {
        MatchNotificationBinding binding = pending == null ? null : matching(pending);
        pending = null;
        return binding == null ? null : action(binding);
    }
}
