/**
 * `sg.clubOutbox` and its flush (club.md §4-2, §10). A finished result is
 * written here first and removed once its Club answers (write-ahead), so the
 * queue is the record of what has still to go. Flushed right after the
 * player's own action and never on a timer.
 *
 * Rankings are not merged (club.md §4-2, 2026-10-10): a table is one row per
 * finished game, so every ranking item is its own result, keyed by the random
 * `clientId` made when it was queued, and a worse result queued after a better
 * one is still sent. The same `clientId` is what lets the server drop a resend
 * whose answer was lost. Only an item an older build queued, which has no
 * `clientId`, still merges with its own kind and keeps the better one. A daily
 * and an old-form result keep the first for their board / challenge. Past the
 * cap, a Club that answered `subscription_inactive` this launch loses its
 * oldest items first, so a stopped Club does not push out the others' results.
 */
import { loadRecordWithStatus, saveRecord } from '@/storage/repo';
import {
  CLUB_OUTBOX_MAX,
  CLUB_OUTBOX_MAX_ATTEMPTS,
  clubOutboxSchema,
  type ClubOutboxItem,
} from '@/storage/schemas';
import type { KVStore } from '@/storage/kv';
import { ClubApiError, isFinalError } from '../api/errors';
import type { ClubClient } from '../api/client';
import { contractFor } from '../contract/challenge';
import { loadClubConnections } from './connections';

/**
 * Every outbox mutation — a load, a change, a save — goes through this chain,
 * one at a time. `repo.ts` orders single reads and writes per key, but a
 * mutation is two of them: with several Clubs failing at once, two loads would
 * see the same list and the second save would erase the first's item. The chain
 * is never held across network I/O; only the storage round trip is inside it.
 */
let mutations: Promise<unknown> = Promise.resolve();

function mutate<T>(change: () => Promise<T>): Promise<T> {
  const run = mutations.then(change, change);
  mutations = run.catch(() => undefined);
  return run;
}

async function loadAll(kv?: KVStore): Promise<{ items: ClubOutboxItem[]; readable: boolean }> {
  const { value, readable } = await loadRecordWithStatus(clubOutboxSchema, kv);
  return { items: value.items, readable };
}

/**
 * Endpoints that answered `subscription_inactive` in this launch, until a send to
 * them goes through again. Their results stay queued under the usual bound, but
 * they are the first to go when the cap overflows (managed-clubs.md chapter 9,
 * 「配布済みのアプリとの互換」). Memory only, so a new launch starts empty: the
 * accepted limit of this rule. For the same reason the set outlives Reset Local
 * Data and leaving a Club within a launch: an endpoint joined again stays first to
 * go until a send to it goes through, which only reorders what the cap drops.
 */
const stoppedClubs = new Set<string>();

/** Forgets every stopped endpoint, as a new launch does. */
export function resetOutboxStopsForTesting(): void {
  stoppedClubs.clear();
}

/**
 * Brings the list down to {@link CLUB_OUTBOX_MAX}: while over it, the oldest
 * item of a stopped endpoint goes, except `keep` (the item the current enqueue
 * just added); when none is left, the oldest overall. Kept items keep their order.
 */
function trim(items: ClubOutboxItem[], keep?: ClubOutboxItem): ClubOutboxItem[] {
  const kept = items.slice();
  while (kept.length > CLUB_OUTBOX_MAX) {
    const at = kept.findIndex((i) => i !== keep && stoppedClubs.has(i.endpoint));
    kept.splice(at < 0 ? 0 : at, 1);
  }
  return kept;
}

async function save(items: ClubOutboxItem[], kv?: KVStore, keep?: ClubOutboxItem): Promise<void> {
  await saveRecord(clubOutboxSchema, { schemaVersion: 1, items: trim(items, keep) }, kv);
}

/** What two queued items share when they are the same thing to the server. */
export function itemKey(item: ClubOutboxItem): string {
  switch (item.kind) {
    case 'daily':
      return `daily|${item.endpoint}|${item.body.gameId}|${item.body.seed}|${item.body.boardDigest}`;
    case 'ranking':
      // One result, one item. An item from before `clientId` existed has none and
      // stands for its whole table: the older build kept only the best of it.
      return item.clientId !== undefined
        ? `ranking|${item.endpoint}|${item.clientId}`
        : `ranking|${item.endpoint}|${item.body.gameId}|${item.body.paramsKey}`;
    default:
      return `result|${item.endpoint}|${item.challengeId}`;
  }
}

/** The item's request body, as sent; two attempts with different bodies are different items. */
const bodyOf = (item: ClubOutboxItem): string =>
  JSON.stringify(item.kind === undefined ? item.result : item.body);

/**
 * True when `candidate` beats `held` on the game's own axis (club.md §6-1). Only
 * two items from before `clientId` can meet here (same table key): the older
 * build kept a table's best. An item with a `clientId` is a result of its own
 * and is never replaced by, nor replaces, another.
 */
function isBetter(candidate: ClubOutboxItem, held: ClubOutboxItem): boolean {
  if (candidate.kind !== 'ranking' || held.kind !== 'ranking') return false;
  if (candidate.clientId !== undefined || held.clientId !== undefined) return false;
  const contract = contractFor(candidate.body.gameId);
  if (contract === null) return false;
  const a = candidate.body.facts[contract.order];
  const b = held.body.facts[contract.order];
  if (typeof a !== 'number' || typeof b !== 'number') return false;
  return contract.direction === 'asc' ? a < b : a > b;
}

/**
 * Queues one item, merging it into an equal one: a daily and an old-form result
 * keep the first (the server's own rules), an item queued again with the same
 * `clientId` is the same result and is kept once, and only a ranking item
 * without a `clientId` (an older build's) keeps the better value. Two ranking
 * items with different `clientId`s never merge, however they compare. Resolves
 * false when storage could not be read, in which case nothing was written — the
 * caller must not claim the result is safe.
 */
export function enqueueResult(item: ClubOutboxItem, kv?: KVStore): Promise<boolean> {
  return mutate(async () => {
    const { items, readable } = await loadAll(kv);
    if (!readable) return false;
    const key = itemKey(item);
    const at = items.findIndex((i) => itemKey(i) === key);
    if (at < 0) {
      items.push(item);
    } else if (isBetter(item, items[at]!)) {
      // A new value is a new item: a flush already holding the old one must
      // not remove this one when it finishes (see `remove`).
      items[at] = item;
    } else {
      return true;
    }
    await save(items, kv, item);
    return true;
  });
}

export async function pendingFor(endpoint: string, kv?: KVStore): Promise<ClubOutboxItem[]> {
  return (await loadAll(kv)).items.filter((i) => i.endpoint === endpoint);
}

/**
 * Forgets every result queued for an endpoint — when the connection goes
 * (club.md §4-2: an item whose connection is gone is dropped), since nothing
 * could ever send it and it would only crowd out the others at the cap.
 */
export function dropOutboxFor(endpoint: string, kv?: KVStore): Promise<void> {
  return mutate(async () => {
    const { items, readable } = await loadAll(kv);
    if (!readable) return;
    const kept = items.filter((i) => i.endpoint !== endpoint);
    if (kept.length !== items.length) await save(kept, kv);
  });
}

/**
 * Forgets the queued daily (and old-form) items of one challenge in one Club
 * that would recreate a record the player just deleted (club.md §9): without it a
 * queued result would write the record straight back. Items of other
 * challenges and Clubs stay. Ranking items are never dropped this way: deleting
 * a ranking row (club.md §9, 2026-10-10) leaves the queue alone, since a queued
 * ranking item is another game's result and would become a row of its own.
 */
export function dropOutboxMatching(
  endpoint: string,
  target: {
    kind: 'daily';
    challengeId: string;
    gameId: string;
    seed: string;
    boardDigest: string;
  },
  kv?: KVStore,
): Promise<void> {
  const matches = (item: ClubOutboxItem): boolean => {
    if (item.endpoint !== endpoint) return false;
    // An old-form item (no `kind`) is a result addressed to the challenge by id.
    if (item.kind === undefined) return item.challengeId === target.challengeId;
    return (
      item.kind === 'daily' &&
      item.body.gameId === target.gameId &&
      item.body.seed === target.seed &&
      item.body.boardDigest === target.boardDigest
    );
  };
  return mutate(async () => {
    const { items, readable } = await loadAll(kv);
    if (!readable) return;
    const kept = items.filter((i) => !matches(i));
    if (kept.length !== items.length) await save(kept, kv);
  });
}

/** Takes out the exact item that was sent; one that was replaced meanwhile stays. */
function remove(item: ClubOutboxItem, kv?: KVStore): Promise<void> {
  return mutate(async () => {
    const { items, readable } = await loadAll(kv);
    if (!readable) return;
    const key = itemKey(item);
    const body = bodyOf(item);
    const at = items.findIndex((i) => itemKey(i) === key && bodyOf(i) === body);
    if (at < 0) return;
    items.splice(at, 1);
    await save(items, kv);
  });
}

/** Counts a failed delivery against the item; resolves true when it has used them all up and was dropped. */
function countAttempt(item: ClubOutboxItem, kv?: KVStore): Promise<boolean> {
  return mutate(async () => {
    const { items, readable } = await loadAll(kv);
    if (!readable) return false;
    const key = itemKey(item);
    const body = bodyOf(item);
    const at = items.findIndex((i) => itemKey(i) === key && bodyOf(i) === body);
    if (at < 0) return false;
    const attempts = (items[at]!.attempts ?? 0) + 1;
    if (attempts >= CLUB_OUTBOX_MAX_ATTEMPTS) {
      items.splice(at, 1);
      await save(items, kv);
      return true;
    }
    items[at] = { ...items[at]!, attempts };
    await save(items, kv);
    return false;
  });
}

/** What became of one queued item during a flush (the same words as ClubSendOutcome). */
export type ItemFate = 'sent' | 'queued' | 'rejected' | 'already';

export interface FlushReport {
  /** Items the server accepted. */
  sent: number;
  /** The flush stopped at a failure that a later try may get past; the items behind it were not attempted. */
  blocked: boolean;
  /**
   * It stopped because the Club could not be reached at all (no answer within the
   * timeout, or a platform page without `X-Club-Api`) — a screen that flushed first
   * need not ask the Club anything else just now.
   */
  unreachable: boolean;
  /** Every item this flush attempted, in order. */
  outcomes: { item: ClubOutboxItem; fate: ItemFate }[];
}

/**
 * What recent flushes settled, so a result whose item was sent by another
 * Club-flush that started between its enqueue and its own flush still learns
 * its fate. Bounded; `queued` is never recorded (the queue itself says so).
 */
const settled = new Map<string, ItemFate>();
const SETTLED_MAX = 200;

function settle(item: ClubOutboxItem, fate: ItemFate): void {
  if (fate === 'queued') return;
  settled.set(`${itemKey(item)}|${bodyOf(item)}`, fate);
  if (settled.size > SETTLED_MAX) settled.delete(settled.keys().next().value as string);
}

/** The fate of `item` according to `report`, or to an earlier flush, or `queued`. */
export function fateOf(item: ClubOutboxItem, report: FlushReport): ItemFate {
  const key = itemKey(item);
  const own = report.outcomes.find((o) => itemKey(o.item) === key);
  if (own !== undefined) return own.fate;
  return settled.get(`${key}|${bodyOf(item)}`) ?? 'queued';
}

function deliver(client: ClubClient, item: ClubOutboxItem): Promise<unknown> {
  switch (item.kind) {
    case 'daily':
      return client.createChallenge(item.body);
    case 'ranking':
      return client.submitRanking(item.body);
    default:
      return client.submitResult(item.challengeId, item.result);
  }
}

/**
 * Failures that say nothing about the item: no answer, a request to slow
 * down, or an expired owner subscription that may be renewed. They never
 * count against the item; the queue still applies its usual size bound.
 */
const isTemporaryBlock = (error: unknown): boolean =>
  error instanceof ClubApiError &&
  (error.code === 'unreachable' ||
    error.code === 'rate_limited' ||
    error.code === 'subscription_inactive');

/**
 * One flush at a time per Club: a second caller waits and then sees what the
 * first left. Without it a result's own flush and a Club screen's would send
 * the same item twice, and each would wait out its own timeout.
 */
const flushing = new Map<string, Promise<unknown>>();

/**
 * Oldest first. An item answered with a code that can never succeed
 * (api/errors.ts) is dropped and the flush goes on; any other failure stops it,
 * keeping the rest. Failures that are not the network's are counted, and an
 * item that has failed {@link CLUB_OUTBOX_MAX_ATTEMPTS} times is dropped, so one
 * item a server cannot digest cannot block its Club for good.
 */
export function flushOutbox(
  endpoint: string,
  client: ClubClient,
  kv?: KVStore,
): Promise<FlushReport> {
  const run = (flushing.get(endpoint) ?? Promise.resolve()).then(
    () => flushNow(endpoint, client, kv),
    () => flushNow(endpoint, client, kv),
  );
  const tail = run.catch(() => undefined);
  flushing.set(endpoint, tail);
  void tail.then(() => {
    if (flushing.get(endpoint) === tail) flushing.delete(endpoint);
  });
  return run;
}

async function flushNow(endpoint: string, client: ClubClient, kv?: KVStore): Promise<FlushReport> {
  const report: FlushReport = { sent: 0, blocked: false, unreachable: false, outcomes: [] };
  const allowed = (await loadClubConnections(kv)).find(
    (c) => c.endpoint === endpoint,
  )?.allowedGameIds;
  for (const item of await pendingFor(endpoint, kv)) {
    // A known exclusion is settled locally. An older item without a game ID
    // is still checked by the server, which returns terminal `game_disabled`.
    if (allowed != null && item.kind !== undefined && !allowed.includes(item.body.gameId)) {
      report.outcomes.push({ item, fate: 'rejected' });
      settle(item, 'rejected');
      await remove(item, kv);
      continue;
    }
    let fate: ItemFate = 'sent';
    try {
      await deliver(client, item);
      report.sent += 1;
      stoppedClubs.delete(endpoint);
    } catch (error) {
      if (isFinalError(error)) {
        fate =
          error instanceof ClubApiError && error.code === 'already_submitted'
            ? 'already'
            : 'rejected';
        // The server took this one before: the Club is accepting results.
        if (fate === 'already') stoppedClubs.delete(endpoint);
      } else {
        if (error instanceof ClubApiError && error.code === 'subscription_inactive') {
          stoppedClubs.add(endpoint);
        }
        const gaveUp = !isTemporaryBlock(error) && (await countAttempt(item, kv));
        report.outcomes.push({ item, fate: gaveUp ? 'rejected' : 'queued' });
        if (gaveUp) {
          settle(item, 'rejected');
          continue;
        }
        report.blocked = true;
        report.unreachable = error instanceof ClubApiError && error.code === 'unreachable';
        break;
      }
    }
    report.outcomes.push({ item, fate });
    settle(item, fate);
    await remove(item, kv);
  }
  return report;
}
