import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { isNearbyGameId } from '@/app/nearbyGameIds';
import { isWithheldHere } from '@/app/iosWithheldGames';
import type { NearbyGameId } from './gameTypes';

export type MatchPushToken = {
  provider: 'apns' | 'fcm';
  value: string;
  environment?: 'sandbox' | 'production';
};
export type MatchNotificationStatus = {
  permission: 'prompt' | 'granted' | 'denied';
  pushAvailable: boolean;
  token?: MatchPushToken;
};
export type MatchNotificationAction =
  | { source: 'online'; lobbyId: string; game: NearbyGameId }
  | { source: 'nearby'; sessionId: string; game: NearbyGameId };
export type MatchNotificationText = { title: string; body: string };
export interface MatchNotificationsPlugin {
  /** Explicit user opt-in only. The token wait begins after the OS dialog closes. */
  requestPermission(options: { online: boolean }): Promise<MatchNotificationStatus>;
  getStatus(): Promise<MatchNotificationStatus>;
  configureOnline(
    options: MatchNotificationText & {
      lobbyId: string;
      game: NearbyGameId;
      expires: number;
      serverNow?: number;
    },
  ): Promise<void>;
  clearOnline(options?: { lobbyId: string }): Promise<void>;
  configureNearby(
    options:
      | ({
          enabled: true;
          sessionId: string;
          game: NearbyGameId;
          expires: number;
        } & MatchNotificationText)
      | { enabled: false },
  ): Promise<void>;
  consumeLaunch(): Promise<{ action: MatchNotificationAction | null }>;
  addListener(
    event: 'token',
    listener: (token: MatchPushToken) => void,
  ): Promise<PluginListenerHandle>;
  addListener(
    event: 'action',
    listener: (action: MatchNotificationAction) => void,
  ): Promise<PluginListenerHandle>;
}

// Registration is inert. No permission prompt, APNs registration or FCM token
// retrieval occurs until the player's explicit requestPermission({ online }).
export const matchNotifications = registerPlugin<MatchNotificationsPlugin>('MatchNotifications');
export const matchNotificationsAvailable = () => Capacitor.isNativePlatform();

/** Native payloads select a retained room only; they never authorize a join/start. */
export function parseMatchNotificationAction(raw: unknown): MatchNotificationAction | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  // Use the same import-light door as Nearby discovery; the full registry also
  // imports ordinary-game persistence and must never enter this runtime graph.
  if (!isNearbyGameId(value.game) || isWithheldHere(value.game)) return null;
  const validId = (id: unknown): id is string =>
    typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id);
  if (value.source === 'online' && validId(value.lobbyId))
    return { source: 'online', lobbyId: value.lobbyId, game: value.game };
  if (value.source === 'nearby' && validId(value.sessionId))
    return { source: 'nearby', sessionId: value.sessionId, game: value.game };
  return null;
}

let nearbyTarget: Extract<MatchNotificationAction, { source: 'nearby' }> | null = null;
let nearbyQueue = Promise.resolve();
export function currentNearbyNotificationTarget() {
  return nearbyTarget ? { ...nearbyTarget } : null;
}
function queueNearby(operation: () => Promise<void>) {
  const task = nearbyQueue.then(operation);
  nearbyQueue = task.catch(() => undefined);
  return task;
}
export async function armNearbyNotification(game: NearbyGameId, text: MatchNotificationText) {
  const sessionId = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const target = { source: 'nearby' as const, sessionId, game };
  nearbyTarget = target;
  try {
    await queueNearby(() =>
      matchNotifications.configureNearby({
        enabled: true,
        sessionId,
        game,
        ...text,
        expires: Date.now() + 2 * 60 * 60_000,
      }),
    );
    return nearbyTarget === target ? target : null;
  } catch (error) {
    if (nearbyTarget === target) nearbyTarget = null;
    throw error;
  }
}
export async function clearNearbyNotification(sessionId?: string) {
  if (!nearbyTarget || (sessionId !== undefined && nearbyTarget.sessionId !== sessionId)) return;
  nearbyTarget = null;
  await queueNearby(() => matchNotifications.configureNearby({ enabled: false }));
}
