/** Wire contract for optional Club House online play. No runtime dependencies. */
export interface OnlineAccount {
  id: string;
  balance: number;
  timeZone: string;
  day: string;
  /** Server-derived time; clients must never grant the daily floor themselves. */
  serverTime: number;
  /** Verified store purchase benefit; absent on older servers means 3. */
  dailyFloor?: 3 | 5;
}
export interface AccountResponse {
  v: 1;
  accountToken: string;
  account: OnlineAccount;
}
export interface OnlineMembership {
  clubId: string;
  memberId: string;
  nickname: string;
  allowedGameIds: string[] | null;
}
export interface OnlineRating {
  value: number;
  games: number;
}
export interface OnlineSessionResponse extends AccountResponse {
  accessToken: string;
  expires: number;
  /** Public signed identity. Unlike accessToken, it can be sent to another participant. */
  participantToken: string;
  membership: OnlineMembership;
  rating: OnlineRating;
}
export interface RewardPreparation {
  v: 1;
  rewardId: string;
  userId: string;
  customData: string;
  expires: number;
  rewardAmount: 5;
  rewardItem: 'matches';
}
export interface OnlineRoundProposal {
  sessionId: string;
  round: number;
  game: string;
  participants: Array<{ seat: number; roomId?: string }>;
  cpuSeats: number[];
}
export interface OnlineRoundStatus {
  matchId: string;
  sessionId: string;
  round: number;
  game: string;
  roster: Array<{ seat: number; memberId: string }>;
  cpuSeats: number[];
  status: 'pending' | 'committed' | 'cancelled' | 'finished' | 'disputed';
  ready: string[];
  expires: number;
  receipt?: string;
  rated: boolean;
  /** Settled, rounded values for the authenticated caller only; absent before settlement. */
  ratingChange?: { before: number; after: number };
}
export interface OnlineRoundResult {
  outcomeDigest: string;
  placements: Array<{ memberId: string; rank: number }>;
  /** False after any CPU substitution. It can disable rating, never enable a CPU round. */
  ratedEligible: boolean;
}
export interface OnlineLeaderboard {
  v: 1;
  clubId: string;
  entries: Array<{
    memberId: string;
    nickname: string;
    rating: number;
    games: number;
    rank: number;
  }>;
  me: { memberId: string; rating: number; games: number; rank: number | null };
}
export interface OnlineDeletionRequest {
  v: 1;
  requestCode: string;
  expires: number;
}
