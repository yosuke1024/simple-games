/**
 * The pass purchase procedure and the send on open (docs/architecture/managed-clubs.md
 * §9). No React: module state lives in memory only and never crosses a launch.
 *
 * Money rules this file keeps:
 * - Android acknowledges a purchase only after this run's own request got a 200
 *   for it, and before that answer is handed back; never on a 202 or a 409.
 * - Android consumes only before a new purchase, and only purchases the server
 *   answered as applied already, applied elsewhere (by the owner's choice) or
 *   revoked (§9 「パスの API」 preconsume).
 * - One purchase at a time: while a flight exists, nothing new starts. A
 *   "Check earlier purchases" (recover.ts) holds the same mark: neither starts
 *   beside the other.
 * - Every request and its answer carry the credential they were made with; an
 *   answer earned with one credential is never adopted by another.
 * - Purchase ids and proofs are never logged, thrown or handed out.
 */
import { STORE_BACKSTOP_MS } from '../../../monetization/storeQueue';
import type { ClubErrorCode } from '../../api/errors';
import type { OwnerSpace } from '../../api/managed';
import { loadManagedOwner } from '../../storage/connections';
import type { PassesView } from '../passesApi';
import { activate, type ActivateOutcome, type ActivateRequest } from './activateApi';
import {
  acknowledgePass,
  buyPass,
  CLUB_PASS_PRODUCT_ID,
  SHORT_PASS_PRODUCT_ID,
  WEEK_PASS_PRODUCT_ID,
  type PassTerm,
  consumePass,
  passPlatform,
  readPassPurchases,
  type BuyResult,
  type PassPurchase,
  type PurchaseList,
} from './storeCalls';

/** Whether a refunded purchase is consumed before a new purchase (tests switch it). */
export const CONSUME_REVOKED_BEFORE_BUY = true;

export type PassCredential = { origin: string; ownerToken: string };
export type EnabledView = Extract<PassesView, { kind: 'enabled' }>;
export type FlightPhase =
  | 'reading'
  | 'checking'
  | 'consuming'
  | 'purchasing'
  | 'applying'
  /** A recover: the whole procedure (the list, the iOS restore, the sends, the save). */
  | 'recovering';
export type Flight = {
  id: number;
  kind: 'purchase' | 'recover';
  phase: FlightPhase;
  /** A purchase's only; a recover's is always false (its outcome is never unknown). */
  outcomeUnknown: boolean;
  /**
   * When outcomeUnknown turns true (epoch ms); null until the sheet's call has
   * left the store queue, and always null for a recover. The screen redraws by
   * it; this file keeps no timer.
   */
  unknownAt: number | null;
};
/** How one press of "Check earlier purchases" ended. */
export type RecoverStop =
  | { kind: 'recovered'; ownerToken: string }
  | { kind: 'notSaved'; reason: 'changed' | 'failed' }
  | { kind: 'replaceUnconfirmed' }
  | { kind: 'notFound' }
  | { kind: 'revoked' }
  | { kind: 'limited' }
  | { kind: 'proofStale' }
  | { kind: 'unavailable' }
  | { kind: 'unsupported' }
  | { kind: 'pendingStore' }
  | { kind: 'temporary'; code: ClubErrorCode };
/** A recorded recover outcome; `seq` comes from the same count as a purchase's. */
export type RecoverOutcomeRecord = { flightId: number; seq: number; stop: RecoverStop };
export type FlowStop =
  | { kind: 'done' }
  | { kind: 'pendingStore' }
  | { kind: 'applyFailed'; code: ClubErrorCode; unapplied: boolean }
  | { kind: 'notApplied' }
  | { kind: 'storeUnavailable' }
  | { kind: 'unsupported'; saved: boolean }
  /** 404: passes disabled, or not found. */
  | { kind: 'unavailable' }
  | { kind: 'unauthorized'; saved: boolean }
  | { kind: 'credentialChanged' }
  | { kind: 'choice'; canBuyHere: boolean };
/** Every result carries the 200 it may have had. */
export type FlowResult = FlowStop & {
  /**
   * A re-read is owed. Set on open by a 200 whose expiry moved or whose body
   * could not be used; in a purchase by every 200 and by every answer
   * `revoked` or applied elsewhere (before the sheet, after it, and before the
   * iOS sheet alike); and when a read ends a flight. A settle after that read
   * drops what the procedure owed from before it.
   */
  refresh: boolean;
  /**
   * The body of this run's last 200, or null when there was none or that body
   * could not be used (refresh is true then, so the owner is read again rather
   * than an older body saved). A purchase drops its body from before the sheet
   * when the sheet's call returns: that body is as old as the screen's own
   * view, so a result after the sheet carries a 200 earned after it, or none.
   */
  space: OwnerSpace | null;
};
/** Every value that carries a result carries the credential it was earned with. */
export type FlowAnswer = {
  /** The credential every send of this run used. */
  credential: PassCredential;
  result: FlowResult;
  /**
   * flightId and outcomeSeq are set together, only when this answer was also
   * recorded as that flight's outcome.
   */
  flightId?: number;
  outcomeSeq?: number;
};
/** skipRemembered: true on open, false on Retry. */
export type OpenInput = { credential: PassCredential; view: EnabledView; skipRemembered: boolean };
export type BuyInput = { term?: PassTerm; credential: PassCredential; view: EnabledView };

/**
 * A recorded flight outcome. `seq` grows with every outcome recorded; `late`
 * marks the second outcome of a flight a read had ended, written when its
 * purchase call settled afterwards.
 */
type FinishedFlight = {
  flightId: number;
  seq: number;
  late: boolean;
  credential: PassCredential;
  result: FlowResult;
};

/** The mark of the one purchase in progress, with what only this file reads. */
type FlightRecord = {
  id: number;
  phase: FlightPhase;
  credential: PassCredential;
  /** Ids the store listed before the purchase; 'unknown' until that read succeeds. */
  snapshot: Set<string> | 'unknown';
  /** When the purchase sheet's call left the store queue. */
  startedAt: number | null;
  /** The native purchase call has not settled: the mark must stay. */
  buyPending: boolean;
  /** A read ended this flight before its purchase call settled. */
  endedByRead: boolean;
};

type InFlight = {
  credKey: string;
  preconsume: boolean;
  id: string;
  promise: Promise<ActivateOutcome>;
};

type ChoiceState = {
  term: PassTerm;
  credential: PassCredential;
  binding: string;
  /** Preconsume candidates and the ids applied elsewhere, in the order checked. */
  candidates: string[];
  snapshot: Set<string>;
  /**
   * Whether the run before the choice owed a re-read; the continued procedure
   * owes it too. The body that run earned was handed to the screen with the
   * choice and is not kept here.
   */
  refresh: boolean;
};

/** What one run has gathered from its 200s (every result carries them). */
type Run = {
  credential: PassCredential;
  view: EnabledView;
  /** In a purchase every 200 owes a re-read; on open only a changed expiry does. */
  inPurchase: boolean;
  refresh: boolean;
  space: OwnerSpace | null;
};

let flight: FlightRecord | null = null;
/** Ids of purchase and recover marks alike, so a listener never sees one id twice. */
let flightCount = 0;
/** The id of the last purchase flight raised. */
let lastPurchaseId = 0;
/** The recover in progress: one at a time, never beside a purchase. */
let recoverMark: { id: number } | null = null;
let recoverFinished: RecoverOutcomeRecord | null = null;
let finished: FinishedFlight | null = null;
/** Counts every recorded outcome, so a listener can tell a new one from one it applied. */
let outcomeCount = 0;
/** A finish of a flight at or below this id is not recorded (test reset). */
let finishedFloor = 0;
let memoryOwner: string | null = null;
/** Ids whose answer says sending again on open is useless until something changes. */
const resend = new Set<string>();
/** Ids that are finally answered (and, on Android, acknowledged when they had a 200). */
const answered = new Set<string>();
/** Ids that got any 200 under the memory owner. */
const got200 = new Set<string>();
const inFlight = new Map<string, InFlight>();
/** Purchase ids a recover request is sending now, each with that request's end. */
const recoverSends = new Map<string, Promise<void>>();
/** Ids just bought, or stopped by a temporary failure: the owner is told they are kept. */
const unconfirmed = new Set<string>();
/** Origins that answered in a Club API version this app does not know (this launch). */
const refusedVersion = new Set<string>();
let choiceState: ChoiceState | null = null;
let consumeRevoked = CONSUME_REVOKED_BEFORE_BUY;
let listeners: Array<() => void> = [];

const credKey = (c: PassCredential): string => c.origin + '\n' + c.ownerToken;

/**
 * Every listener hears every change: one that throws neither silences the
 * others nor breaks the purchase that changed the state.
 */
function notify(): void {
  for (const listener of listeners.slice()) {
    try {
      listener();
    } catch {
      // A listener's failure is its own; the purchase goes on.
    }
  }
}

/**
 * The memories belong to one credential. Another credential's run empties
 * them first, so a key switch never skips or reports by an earlier key's answers.
 */
function checkMemoryOwner(c: PassCredential): void {
  const key = credKey(c);
  if (memoryOwner === key) return;
  resend.clear();
  answered.clear();
  got200.clear();
  choiceState = null;
  memoryOwner = key;
}

/** Adds only while `c` still owns the memories; a run of an earlier key adds nothing. */
function remember(set: Set<string>, c: PassCredential, id: string): void {
  if (memoryOwner === credKey(c)) set.add(id);
}

/** Drops only while `c` still owns the memories; a run of an earlier key drops nothing. */
function forget(set: Set<string>, c: PassCredential, id: string): void {
  if (memoryOwner === credKey(c)) set.delete(id);
}

/** A run whose credential no longer owns the memories reads them as empty. */
function remembered(set: Set<string>, c: PassCredential, id: string): boolean {
  return memoryOwner === credKey(c) && set.has(id);
}

/** Whether the key on the device is still the one this run sends with. */
async function storedMatches(c: PassCredential): Promise<boolean> {
  try {
    const owner = await loadManagedOwner();
    return owner?.origin === c.origin && owner.ownerToken === c.ownerToken;
  } catch {
    return false;
  }
}

function requestOf(
  proof: NonNullable<PassPurchase['proof']>,
  preconsume: boolean,
): ActivateRequest {
  if (proof.platform === 'ios')
    return { platform: 'ios', signedTransaction: proof.signedTransaction };
  return preconsume
    ? { platform: 'android', purchaseToken: proof.purchaseToken, preconsume: true }
    : { platform: 'android', purchaseToken: proof.purchaseToken };
}

/** An activate of this id in flight, as a wait that never rejects. */
function activateOf(id: string): Promise<void> | undefined {
  let other: InFlight | undefined;
  inFlight.forEach((entry) => {
    if (entry.id === id) other = entry;
  });
  return other
    ? other.promise.then(
        () => undefined,
        () => undefined,
      )
    : undefined;
}

/**
 * Sends one purchase. The same credential and request kind share one request
 * in progress; anything else with the same id, a recover of it included,
 * waits for it first, so one proof is never in two requests at once
 * (managed-clubs.md §9). `own` is false for a shared answer (its sender
 * acknowledges and remembers) and for no request at all.
 */
async function send(
  c: PassCredential,
  purchase: PassPurchase,
  preconsume: boolean,
): Promise<{ outcome: ActivateOutcome; own: boolean }> {
  const proof = purchase.proof;
  if (proof === null) return { outcome: { kind: 'invalid' }, own: false };
  const key = credKey(c) + '\n' + (preconsume ? 'p' : 'a') + '\n' + purchase.id;
  for (;;) {
    const same = inFlight.get(key);
    if (same) return { outcome: await same.promise, own: false };
    // Another credential's answer, the other request kind's, or a recover's is
    // never adopted. From the last check to inFlight.set below nothing awaits.
    const wait = activateOf(purchase.id) ?? recoverSends.get(purchase.id);
    if (!wait) break;
    await wait;
  }
  // An origin refused while this waited (or before) is sent nothing more in
  // this launch (club.md §10). No request was made: nothing to acknowledge.
  if (refusedVersion.has(c.origin)) return { outcome: { kind: 'unsupported' }, own: false };
  const promise = (async (): Promise<ActivateOutcome> => {
    try {
      const outcome = await activate(c.origin, c.ownerToken, requestOf(proof, preconsume));
      // Noted before the entry is dropped and the answer released: a recover or
      // another activate waiting for this purchase finds the origin refused
      // however its caller's own note is ordered after it.
      if (outcome.kind === 'unsupported') refusedVersion.add(c.origin);
      return outcome;
    } catch {
      return { kind: 'temporary', code: 'internal_error' };
    } finally {
      inFlight.delete(key);
    }
  })();
  inFlight.set(key, { credKey: credKey(c), preconsume, id: purchase.id, promise });
  return { outcome: await promise, own: true };
}

/** The 200 rule: what a 200 owes the screen. */
function took200(run: Run, outcome: { space: OwnerSpace | null }): void {
  run.refresh =
    run.refresh ||
    run.inPurchase ||
    outcome.space === null ||
    outcome.space.owner.validUntil !== run.view.owner.validUntil;
  // The last 200 speaks for the server now: an older body is never kept in
  // place of one that could not be used.
  run.space = outcome.space;
}

/**
 * After this run's own 200: Android acknowledges an unacknowledged purchase
 * here, before the answer can reach the screen. A failed acknowledge leaves
 * the id unanswered, so the next open sends it again (and acknowledges then).
 * The 200 also drops an earlier refusal of the id, which would otherwise make
 * the next open skip it as not applied and never acknowledge it.
 */
async function after200(c: PassCredential, purchase: PassPurchase, own: boolean): Promise<void> {
  if (!own) return;
  remember(got200, c, purchase.id);
  forget(resend, c, purchase.id);
  unconfirmed.delete(purchase.id);
  if (purchase.acknowledged === false) {
    if ((await acknowledgePass(purchase.id)) === 'ok') remember(answered, c, purchase.id);
    return;
  }
  remember(answered, c, purchase.id);
}

/** Whether the owner may have paid for this purchase without it being applied. */
function isUnconfirmed(c: PassCredential, p: PassPurchase): boolean {
  return (
    unconfirmed.has(p.id) ||
    (passPlatform() === 'android' && p.acknowledged === false && !remembered(got200, c, p.id))
  );
}

const resultOf = (run: Run, stop: FlowStop): FlowResult => ({
  ...stop,
  refresh: run.refresh,
  space: run.space,
});

/** iOS: this contract's purchases only, newest first (no date last). */
function iosOrder(items: PassPurchase[], binding: string): PassPurchase[] {
  const time = (p: PassPurchase): number => {
    const t = p.purchaseDate === null ? NaN : Date.parse(p.purchaseDate);
    return Number.isFinite(t) ? t : -Infinity;
  };
  return items
    .filter((p) => p.binding !== null && p.binding.toUpperCase() === binding.toUpperCase())
    .sort((a, b) => time(b) - time(a) || 0);
}

/** Whether the server's product for this platform is the pass this app sells. */
export function weekProductMatches(view: EnabledView): boolean {
  const platform = passPlatform();
  return platform !== null && view.weekProducts?.[platform] === WEEK_PASS_PRODUCT_ID;
}
function termMatches(view: EnabledView, term: PassTerm = 'annual') {
  if (!productMatches(view)) return false;
  return term === 'week'
    ? weekProductMatches(view)
    : term === 'short'
      ? shortProductMatches(view)
      : true;
}
export function shortProductMatches(view: EnabledView): boolean {
  const platform = passPlatform();
  return platform !== null && view.shortProducts?.[platform] === SHORT_PASS_PRODUCT_ID;
}
export function productMatches(view: EnabledView): boolean {
  const platform = passPlatform();
  return platform !== null && view.products[platform] === CLUB_PASS_PRODUCT_ID;
}

/** How one caller runs the shared send of the listed purchases. */
type SendListed = {
  run: Run;
  items: PassPurchase[];
  /** On open true; on Retry false; before an iOS purchase always true. */
  skipRemembered: boolean;
  /**
   * Called before each send; a stop it returns ends the loop unsent. The
   * purchase uses it to mark its phase and check the stored key.
   */
  beforeSend?: () => Promise<FlowStop | null>;
};

type SendListedEnd = {
  /** The stop that ended the loop, or null when every item was gone through. */
  stop: FlowStop | null;
  /**
   * Android only: a purchase Play still owns was answered as not applied to
   * this contract (Play refuses a new purchase while it owns one).
   */
  notApplied: boolean;
  /** At least one request was made (or shared). */
  sentAny: boolean;
};

/**
 * Sends the listed purchases the server may not have applied, one at a time,
 * by one set of rules for the open, the Retry and the iOS purchase, so the
 * same answers lead to the same memories and stops. A purchase differs in
 * three things only: every 200 owes a re-read, so do `revoked` and applied
 * elsewhere, and a 401 says a purchase is kept (never on open or Retry).
 */
async function sendListed(input: SendListed): Promise<SendListedEnd> {
  const { run, items, skipRemembered, beforeSend } = input;
  const c = run.credential;
  const platform = passPlatform();
  let stop: FlowStop | null = null;
  let notApplied = false;
  let sentAny = false;
  const checked: PassPurchase[] = [];
  // iOS can buy again, and its transactions never leave the list: it stays silent.
  const markNotApplied = (): void => {
    if (platform === 'android') notApplied = true;
  };
  for (const item of items) {
    if (item.proof === null) {
      // Nothing to send, and on Android Play still owns it: the Buy path answers
      // notApplied for it too.
      markNotApplied();
      continue;
    }
    if (skipRemembered && remembered(answered, c, item.id)) continue;
    if (skipRemembered && remembered(resend, c, item.id)) {
      markNotApplied();
      continue;
    }
    if (beforeSend) {
      const early = await beforeSend();
      if (early) return { stop: early, notApplied, sentAny };
    }
    sentAny = true;
    checked.push(item);
    const { outcome, own } = await send(c, item, false);
    switch (outcome.kind) {
      case 'applied':
      case 'already-applied':
        took200(run, outcome);
        await after200(c, item, own);
        break;
      case 'revoked':
        if (own) remember(answered, c, item.id);
        // In a purchase the contract may have lost this period: re-read it.
        if (run.inPurchase) run.refresh = true;
        break;
      case 'elsewhere':
        if (own) remember(outcome.appliedElsewhere ? answered : resend, c, item.id);
        if (!outcome.appliedElsewhere) markNotApplied();
        else if (run.inPurchase) run.refresh = true;
        break;
      case 'invalid':
      case 'unbound':
        if (own) remember(resend, c, item.id);
        markNotApplied();
        break;
      case 'pending':
        stop = { kind: 'pendingStore' };
        break;
      case 'temporary': {
        const unapplied = isUnconfirmed(c, item);
        unconfirmed.add(item.id);
        stop = { kind: 'applyFailed', code: outcome.code, unapplied };
        break;
      }
      case 'unsupported':
        refusedVersion.add(c.origin);
        stop = { kind: 'unsupported', saved: isUnconfirmed(c, item) };
        break;
      case 'unauthorized':
        // Only a purchase in progress tells the owner a purchase is kept: one
        // it sent may have been paid for and not applied.
        stop = {
          kind: 'unauthorized',
          saved: run.inPurchase && checked.some((i) => isUnconfirmed(c, i)),
        };
        break;
      case 'disabled':
        stop = { kind: 'unavailable' };
        break;
    }
    if (stop) break;
  }
  return { stop, notApplied, sentAny };
}

/**
 * On opening the owner screen (and on Retry): sends the store's pass purchases
 * the server may not have applied, one at a time. Opening skips purchases this
 * launch already has a final answer for; Retry sends them again.
 */
export async function syncOnOpen(input: OpenInput): Promise<FlowAnswer> {
  const { credential, view, skipRemembered } = input;
  checkMemoryOwner(credential);
  const run: Run = { credential, view, inPurchase: false, refresh: false, space: null };
  if (refusedVersion.has(credential.origin)) {
    return { credential, result: resultOf(run, { kind: 'unsupported', saved: false }) };
  }
  const platform = passPlatform();
  const list: PurchaseList = await readPassPurchases();
  if (platform === null) return { credential, result: resultOf(run, { kind: 'done' }) };
  // A list that cannot be read may hide a paid purchase: never done, so no
  // purchase entry is offered until a read succeeds.
  if (list.kind !== 'ok') {
    return { credential, result: resultOf(run, { kind: 'storeUnavailable' }) };
  }
  const items =
    platform === 'ios'
      ? iosOrder(list.value, view.binding)
      : list.value.filter((p) => p.state === 'purchased');
  const anyPending = list.value.some((p) => p.state === 'pending');
  // Android: a purchase finally answered as not applied ends the run
  // notApplied (a later stop, or a pending purchase, wins).
  const { stop, notApplied } = await sendListed({ run, items, skipRemembered });
  const end: FlowStop = anyPending
    ? { kind: 'pendingStore' }
    : notApplied
      ? { kind: 'notApplied' }
      : { kind: 'done' };
  const result = resultOf(run, stop ?? end);
  const cleared = clearUnknownOutcome(platform, run, list.value, result);
  return cleared ?? { credential, result };
}

/**
 * Android only: a purchase sheet that never settled may still have charged.
 * A read that shows every new purchase finally answered for the flight's own
 * credential ends that flight; its late settle is handled by the procedure.
 * Only while the sheet's call is unsettled: once it has returned, the
 * procedure knows its outcome and finishes the flight itself.
 * The run's notApplied (a purchase answered as not applied, which counts as
 * finally answered) is kept in the outcome, so the purchase entry stays shut.
 * iOS never ends a flight by a read.
 */
function clearUnknownOutcome(
  platform: 'ios' | 'android',
  run: Run,
  items: PassPurchase[],
  result: FlowResult,
): FlowAnswer | null {
  const c = run.credential;
  const held = flight;
  if (
    platform !== 'android' ||
    held === null ||
    !held.buyPending ||
    (result.kind !== 'done' && result.kind !== 'notApplied') ||
    !outcomeUnknownOf(held) ||
    credKey(held.credential) !== credKey(c) ||
    memoryOwner !== credKey(c) ||
    items.some((p) => p.state === 'pending')
  )
    return null;
  const snapshot = held.snapshot;
  const settled = items.every(
    (p) =>
      (snapshot !== 'unknown' && snapshot.has(p.id)) ||
      remembered(answered, c, p.id) ||
      remembered(resend, c, p.id),
  );
  if (!settled) return null;
  const ended: FlowResult = { kind: result.kind, refresh: true, space: run.space };
  flight = null;
  held.endedByRead = true;
  const seq = recordFinish(held.id, c, ended);
  notify();
  return seq === null
    ? { credential: c, result: ended }
    : { credential: c, result: ended, flightId: held.id, outcomeSeq: seq };
}

/** When the sheet's outcome turns unknown, or null while its call has not started. */
function unknownAtOf(record: FlightRecord): number | null {
  return record.startedAt === null ? null : record.startedAt + STORE_BACKSTOP_MS.interactive;
}

function outcomeUnknownOf(record: FlightRecord): boolean {
  const at = unknownAtOf(record);
  return record.phase === 'purchasing' && at !== null && Date.now() >= at;
}

/**
 * Never overwrites a newer flight's outcome. Returns the outcome's seq, or null
 * when it wrote nothing.
 */
function recordFinish(id: number, credential: PassCredential, result: FlowResult): number | null {
  if (id <= finishedFloor || (finished?.flightId ?? 0) >= id) return null;
  const seq = ++outcomeCount;
  finished = { flightId: id, seq, late: false, credential, result };
  return seq;
}

/**
 * A flight a read had ended reports once more when its purchase call settles
 * with something to show (a 200, a stop): the owner may have paid. Only while
 * no newer purchase flight was ever raised, so a late answer never covers a
 * newer purchase's; a recover in between does not stop it (its outcome is
 * recorded apart).
 */
function recordLate(record: FlightRecord, credential: PassCredential, result: FlowResult): boolean {
  if (
    !record.endedByRead ||
    flight !== null ||
    lastPurchaseId !== record.id ||
    record.id <= finishedFloor ||
    (result.kind === 'done' && !result.refresh && result.space === null)
  )
    return false;
  finished = { flightId: record.id, seq: ++outcomeCount, late: true, credential, result };
  return true;
}

/** One purchase procedure, holding its own flight record. */
type Procedure = Run & { term: PassTerm; record: FlightRecord };

function setPhase(p: Procedure, phase: FlightPhase): void {
  if (flight !== p.record) return;
  p.record.phase = phase;
  notify();
}

function finish(p: Procedure, stop: FlowStop): FlowAnswer {
  const result = resultOf(p, stop);
  let changed = false;
  if (flight === p.record && !p.record.buyPending) {
    flight = null;
    changed = true;
  }
  if (recordFinish(p.record.id, p.credential, result) !== null) changed = true;
  else if (recordLate(p.record, p.credential, result)) changed = true;
  if (changed) notify();
  return { credential: p.credential, result };
}

/** Step 0: raises the mark synchronously, so a second press finds it. */
function raise(c: PassCredential, view: EnabledView, term: PassTerm = 'annual'): Procedure {
  const record: FlightRecord = {
    id: ++flightCount,
    phase: 'reading',
    credential: c,
    snapshot: 'unknown',
    startedAt: null,
    buyPending: false,
    endedByRead: false,
  };
  flight = record;
  lastPurchaseId = record.id;
  notify();
  checkMemoryOwner(c);
  return { term, credential: c, view, inPurchase: true, refresh: false, space: null, record };
}

/**
 * Opens the purchase sheet; the mark stays while the native call is unsettled.
 * Listeners hear the call start, so a screen can tell when its outcome turns
 * unknown.
 */
async function openSheet(p: Procedure): Promise<BuyResult> {
  if (!p.view.purchasable || p.view.sales !== 'open') return { kind: 'refused' };
  setPhase(p, 'purchasing');
  p.record.buyPending = true;
  try {
    return await buyPass(
      p.view.binding,
      () => {
        p.record.startedAt = Date.now();
        if (flight === p.record) notify();
      },
      p.term,
    );
  } finally {
    p.record.buyPending = false;
    // A body from before the sheet is as old as the screen's own view: a
    // result after the sheet carries a 200 earned after it, or none.
    p.space = null;
    // A read that ended this flight already delivered the re-read owed from
    // before the sheet: a late settle carries only what it learns itself.
    if (p.record.endedByRead) p.refresh = false;
  }
}

/** Sends a purchase just made (managed-clubs.md §9, the purchase's own send). */
async function sendJustBought(p: Procedure, purchase: PassPurchase): Promise<FlowAnswer> {
  const c = p.credential;
  if (purchase.proof === null) return finish(p, { kind: 'notApplied' });
  // After the mark was ended by a read, an answered purchase is not sent again.
  if (
    flight !== p.record &&
    (remembered(answered, c, purchase.id) || remembered(resend, c, purchase.id))
  )
    return finish(p, { kind: 'done' });
  unconfirmed.add(purchase.id);
  setPhase(p, 'applying');
  const { outcome, own } = await send(c, purchase, false);
  switch (outcome.kind) {
    case 'applied':
    case 'already-applied':
      took200(p, outcome);
      await after200(c, purchase, own);
      return finish(p, { kind: 'done' });
    case 'pending':
      return finish(p, { kind: 'pendingStore' });
    case 'invalid':
    case 'unbound':
      if (own) remember(resend, c, purchase.id);
      return finish(p, { kind: 'notApplied' });
    case 'elsewhere':
      if (!outcome.appliedElsewhere) {
        if (own) remember(resend, c, purchase.id);
        return finish(p, { kind: 'notApplied' });
      }
      if (own) remember(answered, c, purchase.id);
      p.refresh = true;
      return finish(p, { kind: 'done' });
    case 'revoked':
      if (own) remember(answered, c, purchase.id);
      p.refresh = true;
      return finish(p, { kind: 'done' });
    case 'unauthorized':
      return finish(p, { kind: 'unauthorized', saved: true });
    case 'disabled':
      return finish(p, { kind: 'unavailable' });
    case 'temporary':
      return finish(p, { kind: 'applyFailed', code: outcome.code, unapplied: true });
    case 'unsupported':
      refusedVersion.add(c.origin);
      return finish(p, { kind: 'unsupported', saved: true });
  }
}

async function buyIos(p: Procedure): Promise<FlowAnswer> {
  const c = p.credential;
  if (!(await storedMatches(c))) return finish(p, { kind: 'credentialChanged' });
  const before = await readPassPurchases();
  // Without the list, a purchase made now could not be told from an earlier
  // one: no sheet opens.
  if (before.kind !== 'ok') return finish(p, { kind: 'storeUnavailable' });
  const snapshot = new Set(before.value.map((i) => i.id));
  p.record.snapshot = snapshot;
  const binding = p.view.binding.toUpperCase();
  // A purchase the device holds that this launch has no answer for (an
  // approval that arrived after the screen's own send) is sent first: put in
  // the snapshot unsent, it could be paid for again. A press that sent
  // anything opens no sheet; the fresh view decides whether one is offered.
  const held = await sendListed({
    run: p,
    items: iosOrder(before.value, binding),
    skipRemembered: true,
    beforeSend: async () => {
      setPhase(p, 'checking');
      return (await storedMatches(c)) ? null : { kind: 'credentialChanged' };
    },
  });
  if (held.stop) return finish(p, held.stop);
  if (held.sentAny) return finish(p, { kind: 'done' });
  if (!(await storedMatches(c))) return finish(p, { kind: 'credentialChanged' });
  const bought = await openSheet(p);
  if (bought.kind === 'refused') return finish(p, { kind: 'done' });
  if (bought.kind === 'bought') {
    // A purchase bound to another contract is never sent with this key.
    if (bought.purchase.binding?.toUpperCase() !== binding || bought.purchase.proof === null)
      return finish(p, { kind: 'notApplied' });
    return sendJustBought(p, bought.purchase);
  }
  const pendingText = bought.kind === 'rejected' && bought.pendingText;
  // The sheet may have charged without saying so: the list tells.
  const after = await readPassPurchases();
  if (after.kind !== 'ok')
    return finish(p, { kind: pendingText ? 'pendingStore' : 'storeUnavailable' });
  // A delayed approval of a different pass is reconciled on the next sync.
  // It is not the outcome of this sheet.
  const fresh = iosOrder(after.value, binding).filter(
    (i) => !snapshot.has(i.id) && (i.term ?? 'annual') === p.term,
  );
  const sendable = fresh.find((i) => i.proof !== null);
  if (sendable) return sendJustBought(p, sendable);
  // A new purchase of this contract that cannot be sent may have been paid
  // for: the purchase entry stays shut, as for one the sheet handed back.
  if (fresh.length > 0) return finish(p, { kind: 'notApplied' });
  return finish(p, { kind: pendingText ? 'pendingStore' : 'done' });
}

async function buyAndroid(p: Procedure): Promise<FlowAnswer> {
  const c = p.credential;
  if (!(await storedMatches(c))) return finish(p, { kind: 'credentialChanged' });
  const list = await readPassPurchases();
  if (list.kind !== 'ok') return finish(p, { kind: 'storeUnavailable' });
  const snapshot = new Set(list.value.map((i) => i.id));
  p.record.snapshot = snapshot;
  if (list.value.some((i) => i.state === 'pending')) return finish(p, { kind: 'pendingStore' });
  const candidates: string[] = [];
  const elsewhere: string[] = [];
  const checked: PassPurchase[] = [];
  for (const item of list.value) {
    // Play requires consumption only for the SKU being bought again. Preserve the other receipt for recovery.
    if ((item.term ?? 'annual') !== p.term) continue;
    if (item.state !== 'purchased') continue;
    if (item.proof === null) return finish(p, { kind: 'notApplied' });
    setPhase(p, 'checking');
    if (!(await storedMatches(c))) return finish(p, { kind: 'credentialChanged' });
    const { outcome, own } = await send(c, item, true);
    checked.push(item);
    switch (outcome.kind) {
      case 'already-applied':
        took200(p, outcome);
        await after200(c, item, own);
        // The Buy was pressed on a view that no longer shows the contract:
        // the fresh view decides whether a purchase is offered.
        if (outcome.space === null || outcome.space.owner.validUntil !== p.view.owner.validUntil)
          return finish(p, { kind: 'done' });
        candidates.push(item.id);
        break;
      case 'applied':
        // The contract got this purchase now: no new purchase is needed.
        took200(p, outcome);
        await after200(c, item, own);
        return finish(p, { kind: 'done' });
      case 'revoked':
        // The contract may have lost this purchase's period: a re-read is owed.
        if (own) remember(answered, c, item.id);
        p.refresh = true;
        if (consumeRevoked) candidates.push(item.id);
        break;
      case 'elsewhere':
        if (outcome.appliedElsewhere) {
          if (own) remember(answered, c, item.id);
          p.refresh = true;
          elsewhere.push(item.id);
          break;
        }
        if (own) remember(resend, c, item.id);
        return finish(p, { kind: 'notApplied' });
      case 'invalid':
      case 'unbound':
        if (own) remember(resend, c, item.id);
        return finish(p, { kind: 'notApplied' });
      case 'unauthorized':
        return finish(p, {
          kind: 'unauthorized',
          saved: checked.some((i) => isUnconfirmed(c, i)),
        });
      case 'pending':
        return finish(p, { kind: 'pendingStore' });
      case 'temporary': {
        const unapplied = isUnconfirmed(c, item);
        unconfirmed.add(item.id);
        return finish(p, { kind: 'applyFailed', code: outcome.code, unapplied });
      }
      case 'unsupported':
        refusedVersion.add(c.origin);
        return finish(p, { kind: 'unsupported', saved: isUnconfirmed(c, item) });
      case 'disabled':
        return finish(p, { kind: 'unavailable' });
    }
  }
  if (elsewhere.length > 0) {
    // A purchase applied to another contract is consumed only by the owner's choice.
    choiceState = {
      term: p.term,
      credential: c,
      binding: p.view.binding,
      candidates: candidates.concat(elsewhere),
      snapshot,
      refresh: p.refresh,
    };
    return finish(p, { kind: 'choice', canBuyHere: p.view.purchasable });
  }
  return consumeAndBuy(p, candidates, snapshot);
}

/** Android: consumes the candidates, then opens the sheet. */
async function consumeAndBuy(
  p: Procedure,
  candidates: string[],
  snapshot: Set<string>,
): Promise<FlowAnswer> {
  const c = p.credential;
  // Do not spend a saved recovery token if the current view forbids a new purchase.
  if (!p.view.purchasable || p.view.sales !== 'open') return finish(p, { kind: 'done' });
  if (candidates.length > 0) {
    setPhase(p, 'consuming');
    if (!(await storedMatches(c))) return finish(p, { kind: 'credentialChanged' });
    for (const id of candidates) {
      if ((await consumePass(id)) !== 'ok') {
        // Play may still own the pass: buying now would be refused or doubled.
        await readPassPurchases();
        return finish(p, { kind: 'done' });
      }
    }
  }
  if (!(await storedMatches(c))) return finish(p, { kind: 'credentialChanged' });
  const bought = await openSheet(p);
  if (bought.kind === 'refused') return finish(p, { kind: 'done' });
  if (bought.kind === 'bought') return sendJustBought(p, bought.purchase);
  // Android's reject text does not tell cancel from already-owned: read the list.
  const after = await readPassPurchases();
  if (after.kind !== 'ok') return finish(p, { kind: 'storeUnavailable' });
  // An id listed before the sheet is never new, consumed or not: a stale list
  // must not hide the real new purchase behind a consumed one.
  const fresh = after.value.filter((i) => !snapshot.has(i.id) && (i.term ?? 'annual') === p.term);
  const purchased = fresh.find((i) => i.state === 'purchased');
  if (purchased) return sendJustBought(p, purchased);
  if (fresh.some((i) => i.state === 'pending')) return finish(p, { kind: 'pendingStore' });
  return finish(p, { kind: 'done' });
}

/** A purchase or a recover holds the mark. */
function flightUp(): boolean {
  return flight !== null || recoverMark !== null;
}

/** Null: a purchase or a recover is in progress, nothing started. */
export function prepareAndBuy(input: BuyInput): Promise<FlowAnswer | null> {
  if (flightUp()) return Promise.resolve(null);
  if (!termMatches(input.view, input.term)) return Promise.resolve(null);
  const p = raise(input.credential, input.view, input.term);
  choiceState = null;
  return passPlatform() === 'ios' ? buyIos(p) : buyAndroid(p);
}

/** "Buy for this space" on the choice; null as prepareAndBuy. */
export function continueAfterChoice(input: BuyInput): Promise<FlowAnswer | null> {
  if (flightUp()) return Promise.resolve(null);
  const choice = choiceState;
  choiceState = null;
  const p = raise(input.credential, input.view, choice?.term);
  if (
    choice === null ||
    !termMatches(input.view, choice.term) ||
    choice.binding !== input.view.binding ||
    credKey(choice.credential) !== credKey(input.credential)
  ) {
    return Promise.resolve(finish(p, { kind: 'credentialChanged' }));
  }
  // The choice's body was applied when the choice was shown: this procedure
  // carries only the owed re-read, so a result without a newer body leads to
  // a read of the contract.
  p.refresh = choice.refresh;
  p.record.snapshot = choice.snapshot;
  return consumeAndBuy(p, choice.candidates, choice.snapshot);
}

/** Cancel on the choice. */
export function dropChoice(): void {
  choiceState = null;
}

export function currentFlight(): Flight | null {
  if (flight === null) {
    if (recoverMark === null) return null;
    return {
      id: recoverMark.id,
      kind: 'recover',
      phase: 'recovering',
      outcomeUnknown: false,
      unknownAt: null,
    };
  }
  return {
    id: flight.id,
    kind: 'purchase',
    phase: flight.phase,
    outcomeUnknown: outcomeUnknownOf(flight),
    unknownAt: unknownAtOf(flight),
  };
}

export function lastFlightOutcome(): {
  flightId: number;
  seq: number;
  late: boolean;
  credential: PassCredential;
  result: FlowResult;
} | null {
  return finished === null ? null : { ...finished };
}

/**
 * Raises the recover mark synchronously, with an id from the same count as a
 * purchase's, and notifies; null while a purchase or a recover holds the mark.
 */
export function beginRecoverFlight(): number | null {
  if (flightUp()) return null;
  const id = ++flightCount;
  recoverMark = { id };
  notify();
  return id;
}

/**
 * Takes the recover mark down and records the outcome once, only while the
 * mark is this id's; notifies. A purchase's outcome is left as it is.
 */
export function endRecoverFlight(id: number, stop: RecoverStop): void {
  if (recoverMark?.id !== id) return;
  recoverMark = null;
  if (id > finishedFloor) recoverFinished = { flightId: id, seq: ++outcomeCount, stop };
  notify();
}

export function lastRecoverOutcome(): RecoverOutcomeRecord | null {
  return recoverFinished === null ? null : { ...recoverFinished };
}

/**
 * Sends one recover of purchase `id` once no activate of that id is in flight,
 * and makes every activate of that id wait for it (managed-clubs.md §9: a proof
 * is never in two requests at once). The answer is never shared.
 */
export async function sendRecoverExclusively<T>(id: string, start: () => Promise<T>): Promise<T> {
  for (;;) {
    const wait = activateOf(id) ?? recoverSends.get(id);
    if (!wait) break;
    await wait;
  }
  // Registered in the same synchronous part as the check above: an activate
  // that starts from here on finds it.
  let release!: () => void;
  const mine = new Promise<void>((resolve) => {
    release = resolve;
  });
  recoverSends.set(id, mine);
  try {
    return await start();
  } finally {
    // Only its own entry: a test reset may have let a newer press register the same id.
    if (recoverSends.get(id) === mine) recoverSends.delete(id);
    release();
  }
}

/** The origin answered in a Club API version this app does not know (this launch). */
export function versionRefused(origin: string): boolean {
  return refusedVersion.has(origin);
}

export function noteVersionRefused(origin: string): void {
  refusedVersion.add(origin);
}

export function subscribeFlight(listener: () => void): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

export function resetPassFlowForTesting(): void {
  flight = null;
  finished = null;
  recoverMark = null;
  recoverFinished = null;
  finishedFloor = flightCount;
  memoryOwner = null;
  resend.clear();
  answered.clear();
  got200.clear();
  inFlight.clear();
  recoverSends.clear();
  unconfirmed.clear();
  refusedVersion.clear();
  choiceState = null;
  consumeRevoked = CONSUME_REVOKED_BEFORE_BUY;
  listeners = [];
}

export function setConsumeRevokedForTesting(value: boolean): void {
  consumeRevoked = value;
}
