import { object } from './policy';
import type { OnlineRoundResult } from './onlineTypes';
export { actorValid, type OnlineActor } from './onlineIdentity';

export const ONLINE = {
  accessMs: 300_000,
  roundMs: 7_200_000,
  prepareMs: 600_000,
  rewardMs: 86_400_000,
} as const;
export function canonicalTimeZone(value: unknown): string {
  if (typeof value !== 'string' || value.length > 100) return 'UTC';
  try {
    return new Intl.DateTimeFormat('en-US', { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return 'UTC';
  }
}
export function calendarDay(timeZone: string, now: number): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(now));
  const get = (type: string) => parts.find((part) => part.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}
export function resultValid(value: unknown, memberIds: string[]): value is OnlineRoundResult {
  if (
    !object(value) ||
    typeof value.outcomeDigest !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.outcomeDigest) ||
    typeof value.ratedEligible !== 'boolean' ||
    !Array.isArray(value.placements) ||
    value.placements.length !== memberIds.length
  )
    return false;
  const seen = new Set<string>();
  for (const item of value.placements) {
    if (
      !object(item) ||
      typeof item.memberId !== 'string' ||
      !memberIds.includes(item.memberId) ||
      seen.has(item.memberId) ||
      !Number.isInteger(item.rank) ||
      Number(item.rank) < 1 ||
      Number(item.rank) > memberIds.length
    )
      return false;
    seen.add(item.memberId);
  }
  return Math.min(...value.placements.map((item) => item.rank)) === 1;
}
/** Simultaneous updates; normalization keeps four-player rounds at the same K as two-player. */
export function eloChanges(
  players: Array<{ id: string; rating: number; rank: number }>,
): Map<string, number> {
  const updates = new Map<string, number>();
  for (const player of players) {
    let delta = 0;
    for (const other of players) {
      if (other.id === player.id) continue;
      const actual = player.rank === other.rank ? 0.5 : player.rank < other.rank ? 1 : 0;
      const expected = 1 / (1 + 10 ** ((other.rating - player.rating) / 400));
      delta += (32 / (players.length - 1)) * (actual - expected);
    }
    updates.set(player.id, player.rating + delta);
  }
  return updates;
}
