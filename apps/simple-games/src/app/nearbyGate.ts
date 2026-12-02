import type {
  OnlineCredentials,
  OnlineListing,
  OnlineLaunchContext,
  OnlineStatusSnapshot,
  OnlineNotificationSetup,
  OnlineNotificationToken,
} from '../ui/clubOnlineBridge';
import { Capacitor } from '@capacitor/core';
import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import { isWithheldHere } from './iosWithheldGames';
import { isNearbyGameId } from './nearbyGameIds';
import type { NearbyGameId } from '../nearby/gameTypes';

export type { NearbyGameId } from '../nearby/gameTypes';
type Root = ComponentType<{
  gameId: NearbyGameId | null;
  onlineLaunch?: OnlineLaunchContext;
  onOnlineStatusChange?: (status: OnlineStatusSnapshot) => void;
  remoteLink?: string | null;
  onRemoteLinkConsumed?: () => void;
  onGameSelected?: (gameId: NearbyGameId | null) => void;
  onOpenGame?: (gameId: NearbyGameId) => void;
  visible?: boolean;
  onExit: () => void;
  onActiveChange?: (active: boolean) => void;
  onRegisterStop?: (stop: (() => Promise<void>) | null) => void;
}>;
let root: LazyExoticComponent<Root> | null = null;
export function nearbyAvailable(gameId: string): gameId is NearbyGameId {
  return isNearbyGameId(gameId) && !isWithheldHere(gameId) && nearbyDiscoveryAvailable();
}
export function nearbyDiscoveryAvailable(): boolean {
  return import.meta.env.MODE !== 'web' && Capacitor.isNativePlatform();
}
export function getNearbyRoot(): LazyExoticComponent<Root> | null {
  if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform()) return null;
  root ??= lazy(() =>
    import('../nearby/NearbyRoot').then((module) => ({ default: module.NearbyRoot })),
  );
  return root;
}
export function resetNearbyRoot() {
  root = null;
}

type OnlineNotificationChoiceProps = {
  value?: OnlineNotificationSetup;
  disabled: boolean;
  prepare(): Promise<boolean>;
  register(token: OnlineNotificationToken, locale: string): Promise<string>;
  onChange(value?: OnlineNotificationSetup): void;
  onBusy(value: boolean): void;
};
export const OnlineNotificationChoice = lazy<ComponentType<OnlineNotificationChoiceProps>>(
  async () => {
    if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform())
      return { default: () => null };
    return {
      default: (await import('../nearby/OnlineNotificationChoice')).OnlineNotificationChoice,
    };
  },
);

/** Explicit Club search; loading Core never initializes remote signaling. */
export async function searchOnlineListings(
  credentials: OnlineCredentials,
  game: NearbyGameId | null,
  retainIds?: readonly string[],
  signal?: AbortSignal,
): Promise<OnlineListing[]> {
  // Keep the mode constant beside import(): a helper call can leave the native chunk emitted.
  if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform()) return [];
  const remote = await import('../nearby/remoteGate');
  return remote.searchOnlineListings(credentials, game, retainIds, signal);
}
export async function clearNearbyLocalData(): Promise<void> {
  if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform()) return;
  const { clearHistory } = await import('../nearby/history');
  await clearHistory();
}

/** Observe taps only while a user-started peer session is retained in this process. */
export async function listenForMatchReturn(onReturn: () => void): Promise<() => void> {
  if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform()) return () => {};
  const notifications = await import('../nearby/notifications');
  let live = true;
  const receive = async (raw: unknown) => {
    const action = notifications.parseMatchNotificationAction(raw);
    if (!live || !action) return;
    if (action.source === 'nearby') {
      const target = notifications.currentNearbyNotificationTarget();
      if (target?.sessionId === action.sessionId && target.game === action.game) onReturn();
    } else {
      const remote = await import('../nearby/remoteGate');
      await remote.withCurrentOnlineNotificationTarget((target) => {
        if (live && target?.lobbyId === action.lobbyId && target.game === action.game) onReturn();
      });
    }
  };
  const handle = await notifications.matchNotifications.addListener('action', (action) => {
    void receive(action).catch(() => undefined);
  });
  void notifications.matchNotifications
    .consumeLaunch()
    .then(({ action }) => receive(action))
    .catch(() => undefined);
  return () => {
    live = false;
    void handle.remove();
  };
}
