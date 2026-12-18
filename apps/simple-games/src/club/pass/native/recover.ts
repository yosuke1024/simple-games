/**
 * "Check earlier purchases": a new owner key from an earlier purchase of the
 * pass (docs/architecture/managed-clubs.md §9 「鍵をなくしたとき」). Native build
 * only, reached through ../loadNative.ts alone. No React and no timer: the only
 * limit is the store call's own (storeCalls.ts).
 *
 * Rules this file keeps:
 * - It starts only from the owner's press, under the shared flight mark: never
 *   beside a purchase or another recover, and every ending takes the mark down.
 * - At most 3 proofs per press, one at a time, each after the previous request
 *   ended; on iOS one store restore per press, then at most 3 more.
 * - A proof is never in two requests at once (flow.ts sendRecoverExclusively).
 * - The key a 200 returns is saved before anything verifies it (it is returned
 *   this once), and only over the stored owner and Reset generation read at the
 *   press: a later choice of the owner wins. The save does not depend on any
 *   screen.
 * - Purchase ids, proofs and keys are kept in memory only: never logged, thrown
 *   or stored here.
 */
import type { ClubErrorCode } from '../../api/errors';
import {
  replaceManagedOwnerIfUnchanged,
  snapshotManagedOwner,
  type ManagedOwnerSnapshot,
} from '../../storage/connections';
import { recover, type RecoverOutcome } from './activateApi';
import {
  beginRecoverFlight,
  endRecoverFlight,
  noteVersionRefused,
  sendRecoverExclusively,
  versionRefused,
  type RecoverStop,
} from './flow';
import {
  passPlatform,
  readPassPurchases,
  restoreStore,
  type PassPlatform,
  type PassPurchase,
} from './storeCalls';

export type RecoverInput = {
  origin: string;
  /**
   * The binding of the space the screen shows with a key that was not refused;
   * proofs bound to it are skipped (case ignored). null: nothing is skipped.
   */
  excludeBinding: string | null;
  /** The confirmation the owner pressed said that a stored key will be replaced. */
  replaceConfirmed: boolean;
  /** Try again: continue from the proof that stopped the last press, when nothing changed in between. */
  resume: boolean;
};

/**
 * Each request asks the server to query the store, which the contract may do
 * only a few times a day: one press sends no more than this before a restore,
 * and no more than this after it.
 */
const MAX_PROOFS = 3;

/**
 * Where a press stopped, so its Try again does not send again the proofs that
 * were already answered: set by a temporary answer, by a 200 whose key the
 * device did not keep, and by a restore after a stale answer that did not
 * finish (rejected or past its limit). Kept in memory only.
 */
type ResumePoint = {
  origin: string;
  /** ownerPrint of the stored owner at that press. */
  owner: string;
  platform: PassPlatform;
  /** The at most 3 proofs of the stopped press, in send order. */
  candidates: PassPurchase[];
  /** The proof that stopped. */
  index: number;
  revokedSeen: boolean;
  restored: boolean;
  /**
   * The proof at index was answered stale and the restore after it did not
   * finish: Try again restores first instead of sending that proof again,
   * which would only be answered stale again and use up one of the few
   * requests the contract allows a day.
   */
  restoreOwed: boolean;
};

/** The only thing remembered from one press to the next, in this launch only. */
let resumePoint: ResumePoint | null = null;

type Walk = Pick<ResumePoint, 'candidates' | 'index' | 'revokedSeen' | 'restored'>;
type Press = {
  input: RecoverInput;
  platform: PassPlatform;
  snapshot: ManagedOwnerSnapshot;
};

const failure = (code: ClubErrorCode = 'internal_error'): RecoverStop => ({
  kind: 'temporary',
  code,
});

/** The stored owner as one string; '' for none. adRemoval is not part of it. */
function ownerPrint(owner: ManagedOwnerSnapshot['owner']): string {
  return owner === null
    ? ''
    : owner.origin + '\n' + owner.ownerToken + '\n' + (owner.pendingTrial === true ? 'p' : '');
}

/**
 * The proofs a press may send: none bound to the space shown with a working
 * key (sending them would only replace that key), and none that failed the
 * form check (never sent, never counted).
 */
function sendable(items: PassPurchase[], excludeBinding: string | null): PassPurchase[] {
  const skip = excludeBinding === null ? null : excludeBinding.toUpperCase();
  return items.filter(
    (p) => p.proof !== null && (skip === null || p.binding?.toUpperCase() !== skip),
  );
}

/** Newest purchase first; no readable date goes last, in list order. */
function newestFirst(items: PassPurchase[]): PassPurchase[] {
  const time = (p: PassPurchase): number => {
    const t = p.purchaseDate === null ? NaN : Date.parse(p.purchaseDate);
    return Number.isFinite(t) ? t : -Infinity;
  };
  return (
    items
      .map((item, index) => ({ item, index, time: time(item) }))
      // -Infinity minus a finite time is -Infinity, so an undated one sorts after;
      // two undated ones are equal and keep their order by index.
      .sort((a, b) => (a.time === b.time ? a.index - b.index : b.time - a.time))
      .map((entry) => entry.item)
  );
}

/**
 * iOS: the list, and the one restore of the press when the list holds no pass.
 * A list that cannot be read is a failure, never "nothing found", and no
 * restore follows it.
 */
async function readIos(
  press: Press,
  restored: boolean,
): Promise<{ stop: RecoverStop } | { walk: Walk }> {
  const list = await readPassPurchases();
  if (list.kind !== 'ok') return { stop: failure() };
  if (list.value.length === 0) {
    if (restored) return { stop: { kind: 'notFound' } };
    // An origin refused while the list was read gets nothing more: the restore
    // would only lead to a send that must not happen.
    if (versionRefused(press.input.origin)) return { stop: { kind: 'unsupported' } };
    if ((await restoreStore()).kind !== 'ok') return { stop: failure() };
    return readIos(press, true);
  }
  const candidates = sendable(newestFirst(list.value), press.input.excludeBinding);
  if (candidates.length === 0) return { stop: { kind: 'notFound' } };
  return {
    walk: { candidates: candidates.slice(0, MAX_PROOFS), index: 0, revokedSeen: false, restored },
  };
}

/** Android: purchased passes in the plugin's order; a pending one is never sent. */
async function readAndroid(press: Press): Promise<{ stop: RecoverStop } | { walk: Walk }> {
  const list = await readPassPurchases();
  if (list.kind !== 'ok') return { stop: failure() };
  const kept = sendable(list.value, press.input.excludeBinding);
  const purchased = kept.filter((p) => p.state === 'purchased');
  if (purchased.length > 0) {
    return {
      walk: {
        candidates: purchased.slice(0, MAX_PROOFS),
        index: 0,
        revokedSeen: false,
        restored: false,
      },
    };
  }
  return { stop: { kind: kept.some((p) => p.state === 'pending') ? 'pendingStore' : 'notFound' } };
}

function remember(press: Press, walk: Walk, index: number, restoreOwed = false): void {
  resumePoint = {
    origin: press.input.origin,
    owner: ownerPrint(press.snapshot.owner),
    platform: press.platform,
    candidates: walk.candidates,
    index,
    revokedSeen: walk.revokedSeen,
    restored: walk.restored,
    restoreOwed,
  };
}

/**
 * iOS: the press's one restore after a stale answer at walk.candidates[index],
 * then a fresh read sent from its start (at most 3 more). A restore that does
 * not finish (rejected or past its limit) is remembered as owed, so Try again
 * restores before it sends anything.
 */
async function restoreAndStartOver(press: Press, walk: Walk, index: number): Promise<RecoverStop> {
  // An origin refused since the press started gets nothing more: the restore
  // would only lead to a send that must not happen.
  if (versionRefused(press.input.origin)) return { kind: 'unsupported' };
  if ((await restoreStore()).kind !== 'ok') {
    remember(press, walk, index, true);
    return failure();
  }
  const read = await readIos(press, true);
  // Nothing left to send after the restore ends the walk as running out of
  // proofs does: a revoked answer before it still counts. A read that failed
  // stays a failure, and is not remembered: a fresh read then picks up the
  // restored list.
  if ('stop' in read) {
    if (read.stop.kind === 'notFound' && walk.revokedSeen) return { kind: 'revoked' };
    return read.stop;
  }
  return sendFrom(press, {
    candidates: read.walk.candidates,
    index: 0,
    revokedSeen: walk.revokedSeen,
    restored: true,
  });
}

/** After a 200: the new key is saved at once, over nothing the owner chose since the press. */
async function save(
  press: Press,
  walk: Walk,
  index: number,
  ownerToken: string,
): Promise<RecoverStop> {
  const { snapshot, input } = press;
  const written = await replaceManagedOwnerIfUnchanged(snapshot.owner, snapshot.removalVersion, {
    origin: input.origin,
    ownerToken,
  });
  if (written === 'written') return { kind: 'recovered', ownerToken };
  // Not kept on the device: Try again sends the same proof for another key.
  if (written === 'failed') remember(press, walk, index);
  return { kind: 'notSaved', reason: written };
}

/** Sends the proofs one at a time from walk.index; the first 200 ends the walk. */
async function sendFrom(press: Press, start: Walk): Promise<RecoverStop> {
  const walk: Walk = {
    candidates: start.candidates,
    index: start.index,
    revokedSeen: start.revokedSeen,
    restored: start.restored,
  };
  const origin = press.input.origin;
  let i = walk.index;
  while (i < walk.candidates.length) {
    const item = walk.candidates[i];
    const proof = item?.proof ?? null;
    if (item === undefined || proof === null) {
      i += 1;
      continue;
    }
    let outcome: RecoverOutcome;
    try {
      outcome = await sendRecoverExclusively(item.id, async (): Promise<RecoverOutcome> => {
        // Checked again after every wait, the one for an activate of this
        // proof included: an origin refused meanwhile is sent nothing.
        if (versionRefused(origin)) return { kind: 'unsupported' };
        const answer = await recover(origin, proof);
        // Noted before the proof is released, so an activate waiting for it
        // finds the origin refused and sends nothing.
        if (answer.kind === 'unsupported') noteVersionRefused(origin);
        return answer;
      });
    } catch {
      outcome = { kind: 'temporary', code: 'internal_error' };
    }
    switch (outcome.kind) {
      case 'recovered':
        return save(press, walk, i, outcome.ownerToken);
      case 'next':
        if (outcome.revoked) walk.revokedSeen = true;
        break;
      case 'unavailable':
        return { kind: 'unavailable' };
      case 'limited':
        return { kind: 'limited' };
      case 'unsupported':
        // Nothing more goes to this origin in this launch, a send on open included.
        noteVersionRefused(origin);
        return { kind: 'unsupported' };
      case 'temporary':
        remember(press, walk, i);
        return failure(outcome.code);
      case 'stale':
        // iOS: the store's copy of the purchase is older than the server's;
        // the press's one restore brings a fresh one, sent from the start. If
        // the restore does not finish, Try again owes it and does not send
        // this proof again.
        if (press.platform !== 'ios' || walk.restored) return { kind: 'proofStale' };
        return restoreAndStartOver(press, walk, i);
    }
    i += 1;
  }
  return { kind: walk.revokedSeen ? 'revoked' : 'notFound' };
}

async function run(
  input: RecoverInput,
  snapshotRead: Promise<ManagedOwnerSnapshot | null>,
): Promise<RecoverStop> {
  // Every press starts by dropping the resume point; only this press can set
  // it again (see ResumePoint).
  const previous = input.resume ? resumePoint : null;
  resumePoint = null;
  const platform = passPlatform();
  if (platform === null) return failure();
  if (versionRefused(input.origin)) return { kind: 'unsupported' };
  const snapshot = await snapshotRead;
  // An unreadable record is never taken for "no key": nothing is sent.
  if (snapshot === null) return failure();
  // A key on the device is replaced only when the owner was told so.
  if (snapshot.owner !== null && !input.replaceConfirmed) return { kind: 'replaceUnconfirmed' };
  const press: Press = { input, platform, snapshot };
  if (
    previous !== null &&
    previous.origin === input.origin &&
    previous.owner === ownerPrint(snapshot.owner) &&
    previous.platform === platform
  ) {
    // A restore owed after a stale answer goes first; this is still the
    // press's one restore.
    if (previous.restoreOwed) return restoreAndStartOver(press, previous, previous.index);
    return sendFrom(press, previous);
  }
  const read = platform === 'ios' ? await readIos(press, false) : await readAndroid(press);
  if ('stop' in read) return read.stop;
  return sendFrom(press, read.walk);
}

/**
 * "Check earlier purchases" (managed-clubs.md §9 「鍵をなくしたとき」). Raises
 * the shared flight mark synchronously; null when a purchase or a recover is
 * in progress (nothing starts). Every ending takes the mark down and records
 * the outcome for lastRecoverOutcome(); the save after a 200 does not depend
 * on any screen.
 */
export function recoverFromStore(input: RecoverInput): Promise<RecoverStop> | null {
  const id = beginRecoverFlight();
  if (id === null) return null;
  // Taken in the press itself: a Reset or a key saved after this moment wins
  // over the answer. A read that throws counts as unreadable.
  const snapshot = snapshotManagedOwner().catch(() => null);
  return run(input, snapshot)
    .catch((): RecoverStop => failure())
    .then((stop) => {
      endRecoverFlight(id, stop);
      return stop;
    });
}

/** Tests only. */
export function resetRecoverForTesting(): void {
  resumePoint = null;
}
