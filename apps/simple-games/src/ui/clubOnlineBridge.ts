import type { NearbyGameId } from '../app/nearbyGate';
import type { Locale } from '../i18n';

/** Listing metadata exposed through the shell's explicit online search gate. */
export interface PublicListing {
  id: string;
  game: NearbyGameId;
  protocol: number;
  capacity: number;
  humans: number;
  chatEnabled: boolean;
}

/** Club owns authentication and HTTP. Nearby only receives this in-memory capability. */
export interface OnlineRoundStatus {
  matchId: string;
  sessionId: string;
  round: number;
  game: NearbyGameId;
  roster: { seat: number; memberId: string }[];
  cpuSeats: number[];
  status: 'pending' | 'committed' | 'cancelled' | 'finished' | 'disputed';
  ready: string[];
  expires: number;
  receipt?: string;
  rated: boolean;
  /** The server's immutable result for this caller, never a peer's claimed rating. */
  ratingChange?: { before: number; after: number };
}
export interface OnlineRoundProposal {
  sessionId: string;
  round: number;
  game: NearbyGameId;
  participants: { seat: number; roomId?: string }[];
  cpuSeats: number[];
}
export interface OnlineRoundResult {
  outcomeDigest: string;
  placements: { memberId: string; rank: number }[];
  ratedEligible: boolean;
}
/** A rejection may carry code: the server's error string, unchanged (see OnlineRefusal). */
export interface OnlineRoundApi {
  propose(value: OnlineRoundProposal): Promise<OnlineRoundStatus>;
  ready(matchId: string): Promise<OnlineRoundStatus>;
  commit(matchId: string): Promise<OnlineRoundStatus>;
  cancel(matchId: string): Promise<OnlineRoundStatus>;
  get(matchId: string, signal?: AbortSignal): Promise<OnlineRoundStatus>;
  result(matchId: string, value: OnlineRoundResult): Promise<OnlineRoundStatus>;
}
/** A server refusal Nearby tells apart from every other failure. Club's api rejects with an Error
 *  whose code is the server's error string; the lobby service sends it as HTTP 403 with
 *  {"error": <code>}. Only this value is read. */
export type OnlineRefusal = 'club-stopped';
export interface OnlineCredentials {
  clubId: string;
  memberId: string;
  accessToken: string;
  expires: number;
  /** Server clock estimated with a monotonic timer, independent of device clock changes. */
  now?: () => number;
  refresh?: () => Promise<OnlineCredentials>;
}
/** Public keys are not credentials; keep the selected, bounded candidate in memory. */
export interface OnlineListing extends PublicListing {
  hostKey: string;
  expires: number;
}
/** Present only after the host submits the Club's recruitment settings. */
export interface OnlineHostSetup {
  chatEnabled: boolean;
  notifications?: OnlineNotificationSetup;
  boardSize?: 3 | 4 | 5;
}

export interface OnlineNotificationSetup {
  deviceId: string;
  title: string;
  body: string;
  locale: string;
}
export interface OnlineNotificationToken {
  provider: 'apns' | 'fcm';
  value: string;
  environment?: 'sandbox' | 'production';
}
export interface OnlineLaunchContext extends OnlineCredentials {
  id: string;
  /** Club verified the current one-time connection and conduct disclosure. */
  onlineDisclosureAccepted: true;
  clubName: string;
  clubEndpoint?: string;
  displayName: string;
  gameId: NearbyGameId;
  initialListing?: OnlineListing;
  hostSetup?: OnlineHostSetup;
  api: OnlineRoundApi;
  /** Club's own sentence for the server's club-stopped refusal, in the given language. Nearby shows
   *  it only in the alert of the screen where that refusal arrived, never as a standing line. */
  clubStoppedText: (locale: Locale) => string;
}
export interface OnlineStatusSnapshot {
  clubId: string;
  gameId: NearbyGameId;
  phase: 'setup' | 'recruiting' | 'waiting' | 'playing' | 'paused' | 'ended';
  arrived: number;
  needsAttention: boolean;
}
