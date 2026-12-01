import type { OnlineCredentials, OnlineLaunchContext, OnlineListing } from './online';
import { lazy } from 'react';
import type { NearbyPlugin } from './native';
import type { NearbyGameId } from './gameTypes';

import type { PublicListing } from '../ui/clubOnlineBridge';
export type { PublicListing } from '../ui/clubOnlineBridge';

export interface PublicOptions {
  seats: readonly number[];
  humans: number;
  chatEnabled: boolean;
  language?: string;
}
export type PublicStatus = 'idle' | 'publishing' | 'waiting' | 'searching' | 'joining' | 'failed';

export interface RemoteConnection extends NearbyPlugin {
  readonly online?: OnlineLaunchContext;
  selectListing(listing: OnlineListing): void;
  onlineRoomId(peerId?: string): string | undefined;
  readonly publicStatus: PublicStatus;
  readonly publicListings: readonly PublicListing[];
  readonly publicSearchAvailableAt: number;
  publishPublic(options: PublicOptions): Promise<void>;
  searchPublic(options?: { chatEnabled?: boolean; language?: string }): Promise<void>;
  joinPublic(id: string): Promise<{ peerId: string }>;
  updatePublicSeats(seats: readonly number[], humans: number): void;
  closePublic(): Promise<void>;
  markPublicJoined(peerId?: string): void;
  publicPeer(peerId: string): boolean;
  readonly connectionStatus: 'idle' | 'connecting' | 'connected' | 'failed';
  readonly outgoingLinks: readonly { peerId: string; seat: number; link: string }[];
  retryConnections(peerId?: string, manual?: boolean, restartConnected?: boolean): Promise<void>;
  createInvite(seat?: number): Promise<string>;
  receiveLink(raw: string): Promise<{ peerId?: string }>;
  authenticated(peerId?: string): boolean;
  invitationSeat(peerId: string): number | undefined;
  subscribe(changed: () => void): () => void;
}
export interface RemotePanelProps {
  plugin: RemoteConnection;
  host: boolean;
  /** Controller startup must finish before selecting a room or publishing. */
  launching?: boolean;
  onJoin: (peerId: string) => unknown;
  onReconnect?: () => unknown;
  reconnecting?: boolean;
  seats?: readonly number[];
  incomingLink?: string | null;
  onLinkConsumed?: () => void;
  humans?: number;
  chatEnabled?: boolean;
  language?: string;
  publicSeats?: readonly number[];
  onPublish?: () => Promise<void>;
  onHostRequested?: () => Promise<void> | void;
}
// This is the only production import into the remote implementation. Opening
// ordinary nearby play cannot load or initialize its connection code.
const load = () => import('./remote/index');
export const RemotePanel = lazy(async () => ({ default: (await load()).RemotePanel }));
export async function createRemotePlugin(online?: OnlineLaunchContext): Promise<RemoteConnection> {
  return (await load()).createRemotePlugin(online);
}

export async function searchOnlineListings(
  credentials: OnlineCredentials,
  game: NearbyGameId | null,
): Promise<OnlineListing[]> {
  return (await load()).searchOnlineListings(credentials, game);
}
