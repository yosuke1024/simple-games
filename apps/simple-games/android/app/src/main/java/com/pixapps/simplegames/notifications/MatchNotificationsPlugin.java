package com.pixapps.simplegames.notifications;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.firebase.FirebaseApp;
import com.google.firebase.messaging.FirebaseMessaging;
import org.json.JSONObject;

@CapacitorPlugin(name = "MatchNotifications", permissions = {
    @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
})
public final class MatchNotificationsPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private MatchNotificationCenter center;
    private MatchNotificationCenter.Delivery delivery;
    private PluginCall registration;
    private Runnable tokenTimeout;
    @Override public void load() {
        center = MatchNotificationCenter.get(getContext());
        delivery = (event, value) -> {
            if (!hasListeners(event)) return false;
            notifyListeners(event, value); return true;
        };
        center.attach(delivery);
        center.acceptIntent(getActivity().getIntent());
    }
    private boolean configured() { return !FirebaseApp.getApps(getContext()).isEmpty(); }
    private JSObject status() {
        JSObject result = new JSObject();
        String permission = MatchNotificationCenter.allowed(getContext()) ? "granted"
            : Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") == PermissionState.PROMPT ? "prompt" : "denied";
        result.put("permission", permission); result.put("pushAvailable", configured());
        JSObject token = center.token();
        if ("granted".equals(permission) && token != null) result.put("token", token);
        return result;
    }
    @PluginMethod public void getStatus(PluginCall call) { call.resolve(status()); }
    @PluginMethod public void requestPermission(PluginCall call) { main.post(() -> {
        if (registration != null) { call.reject("Notification registration in progress"); return; }
        registration = call;
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) {
            try { requestPermissionForAlias("notifications", call, "permissionResult"); }
            catch (Exception error) { finish(); }
        } else afterPermission();
    }); }
    @PermissionCallback private void permissionResult(PluginCall call) { main.post(() -> {
        if (registration == call) afterPermission();
    }); }
    private void afterPermission() {
        if (registration == null) return;
        if (!MatchNotificationCenter.allowed(getContext()) || !Boolean.TRUE.equals(registration.getBoolean("online", false)) || !configured()) {
            finish(); return;
        }
        // auto-init stays false. Only this explicit request retrieves a token.
        tokenTimeout = this::finish;
        main.postDelayed(tokenTimeout, 10000);
        PluginCall request = registration;
        try {
            FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> main.post(() -> {
                if (task.isSuccessful()) center.refreshed(task.getResult());
                if (registration == request) finish();
            }));
        } catch (RuntimeException error) { finish(); }
    }
    private void finish() {
        if (tokenTimeout != null) main.removeCallbacks(tokenTimeout);
        tokenTimeout = null;
        PluginCall call = registration; registration = null;
        if (call != null) call.resolve(status());
    }
    private void configure(PluginCall call, String source) {
        try {
            Object rawExpires = call.getData().opt("expires");
            if (!(rawExpires instanceof Number)) throw new IllegalArgumentException("Invalid notification expiry");
            Object rawNow = call.getData().opt("serverNow");
            if (rawNow != null && !(rawNow instanceof Number)) throw new IllegalArgumentException("Invalid notification clock");
            long now = "online".equals(source) && rawNow instanceof Number ? ((Number) rawNow).longValue() : System.currentTimeMillis();
            center.configure(new MatchNotificationBinding(source, call.getString("online".equals(source) ? "lobbyId" : "sessionId"),
                call.getString("game"), ((Number) rawExpires).longValue(), call.getString("title"), call.getString("body"), now, SystemClock.elapsedRealtime()));
            call.resolve();
        } catch (IllegalArgumentException error) { call.reject("Invalid notification binding"); }
    }
    @PluginMethod public void configureOnline(PluginCall call) { configure(call, "online"); }
    @PluginMethod public void clearOnline(PluginCall call) { center.clear("online", call.getString("lobbyId")); call.resolve(); }
    @PluginMethod public void configureNearby(PluginCall call) {
        if (Boolean.TRUE.equals(call.getBoolean("enabled", false))) configure(call, "nearby");
        else { center.clear("nearby"); call.resolve(); }
    }
    @PluginMethod public void consumeLaunch(PluginCall call) {
        JSObject result = new JSObject(); JSObject action = center.consume();
        result.put("action", action == null ? JSONObject.NULL : action); call.resolve(result);
    }
    @Override protected void handleOnNewIntent(Intent intent) { center.acceptIntent(intent); }
    @Override protected void handleOnResume() { center.setForeground(delivery, true); }
    @Override protected void handleOnPause() { center.setForeground(delivery, false); }
    @Override protected void handleOnDestroy() {
        center.setForeground(delivery, false); center.detach(delivery);
        if (tokenTimeout != null) main.removeCallbacks(tokenTimeout);
        tokenTimeout = null;
        if (registration != null) registration.reject("Notification registration cancelled");
        registration = null;
    }
}
