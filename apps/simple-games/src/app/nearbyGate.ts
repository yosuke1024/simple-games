import type {
  OnlineCredentials,
  OnlineListing,
  OnlineLaunchContext,
  OnlineStatusSnapshot,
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

/** Explicit Club search; loading Core never initializes remote signaling. */
export async function searchOnlineListings(
  credentials: OnlineCredentials,
  game: NearbyGameId | null,
): Promise<OnlineListing[]> {
  // Keep the mode constant beside import(): a helper call can leave the native chunk emitted.
  if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform()) return [];
  const remote = await import('../nearby/remoteGate');
  return remote.searchOnlineListings(credentials, game);
}
export async function clearNearbyLocalData(): Promise<void> {
  if (import.meta.env.MODE === 'web' || !Capacitor.isNativePlatform()) return;
  const { clearHistory } = await import('../nearby/history');
  await clearHistory();
}
