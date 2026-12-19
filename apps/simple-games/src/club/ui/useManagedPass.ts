/**
 * The owner screen's pass section as a state machine (docs/architecture/managed-clubs.md
 * §9 「パスの API」, 「売るもの」). The screen owns the one `GET /managed/passes` read and
 * hands its result in; this hook decides what the section shows, sends the purchases
 * left on the device once per key and mount, and starts a purchase only when pressed.
 * Nothing here repeats on its own (docs/OFFLINE_POLICY.md). Its one timer redraws the
 * screen when a purchase's outcome turns unknown, so the pending row and Try again
 * appear then; it sends nothing and reads nothing. "Check earlier purchases" (§9
 * 「鍵をなくしたとき」) starts only from its confirmation or its line's Try again, and
 * its outcome comes through the same flight mark as a purchase's.
 *
 * The native purchase code is reached only through ../pass/loadNative; its types come
 * through the loader's return type, so the Web build never names it.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClubErrorCode } from '../api/errors';
import type { OwnerSpace } from '../api/managed';
import { loadPassNative } from '../pass/loadNative';
import { passLineKey, passPurchaseInThisBuild, type PassLineKey } from '../pass/passLine';
import type { PassesView } from '../pass/passesApi';

type NativePass = NonNullable<Awaited<ReturnType<typeof loadPassNative>>>;
type FlowAnswer = NonNullable<Awaited<ReturnType<NativePass['prepareAndBuy']>>>;
type FlowResult = FlowAnswer['result'];
type Credential = FlowAnswer['credential'];
type EnabledView = Extract<PassesView, { kind: 'enabled' }>;
type RecoverStop = NonNullable<ReturnType<NativePass['lastRecoverOutcome']>>['stop'];

export type PassRead = { kind: 'view'; view: PassesView } | { kind: 'failed'; code: ClubErrorCode };
/** A stop row, shown alone or under `purchaseUnknown`. */
export type PassLine =
  | { kind: 'pendingStore' }
  | { kind: 'notApplied' }
  | { kind: 'storeUnavailable' }
  | { kind: 'applyFailed'; code: ClubErrorCode; unapplied: boolean }
  | { kind: 'unsupported'; saved: boolean };
export type PassPrices = {
  price: string | null;
  weekPrice?: string | null;
  shortPrice?: string | null;
  partialPrices?: boolean;
};

async function readStorePrices(native: NativePass, hasShort: boolean, hasWeek: boolean) {
  const [value, short, week] = await Promise.all([
    native.getPassPrice(),
    hasShort ? native.getPassPrice('short') : null,
    hasWeek ? native.getPassPrice('week') : null,
  ]);
  return { value, short, week };
}

export type PassSectionState =
  | { kind: 'hidden' }
  | { kind: 'loading' }
  | { kind: 'web'; line: PassLineKey | null }
  | { kind: 'loadFailed'; code: ClubErrorCode }
  | { kind: 'syncing' }
  | { kind: 'refreshing' }
  | { kind: 'checking' }
  | { kind: 'consuming' }
  | { kind: 'applying' }
  /** `price` null: no Buy button. */
  | (PassPrices & {
      kind: 'ready';
      salesEnded: boolean;
      topUpLater?: boolean;
    })
  | { kind: 'confirming'; term?: 'short' | 'week'; price: string }
  | { kind: 'purchasing'; term?: 'short' | 'week'; price: string | null }
  /** Never a Buy button, never a loading line; with no stop, the pending row. */
  | { kind: 'purchaseUnknown'; line: PassLine }
  | { kind: 'choice'; canBuyHere: boolean }
  /** "Check earlier purchases" is in progress: never a Buy button. */
  | { kind: 'recovering' }
  | PassLine;
/** How a "Check earlier purchases" press ended, when it leaves a line. */
export type RecoverLine =
  | { kind: 'notFound' }
  | { kind: 'revoked' }
  | { kind: 'limited' }
  | { kind: 'proofStale' }
  | { kind: 'unavailable' }
  | { kind: 'unsupported' }
  | { kind: 'pendingStore' }
  | { kind: 'temporary'; code: ClubErrorCode };
/** What the screen draws of "Check earlier purchases" (managed-clubs.md §9 「鍵をなくしたとき」). */
export type RecoverView =
  | { kind: 'none' }
  | { kind: 'entry' }
  | { kind: 'confirming'; replace: boolean }
  | { kind: 'recovering' }
  /** retry: the line offers Try again. entry: the entry is drawn under the line. */
  | { kind: 'line'; line: RecoverLine; retry: boolean; entry: boolean };
export type ManagedPassInput = {
  origin: string;
  /** The owner screen's key. */
  token: string | null;
  /** The owner space is shown: a space, no unfinished Trial signup, no refused key. */
  ready: boolean;
  /** The screen's one `GET /passes` result, with the key it was read with. */
  passes: { token: string; read: PassRead } | null;
  onOwnerAnswer: (
    ownerToken: string,
    space: OwnerSpace,
    readPassState: boolean,
  ) => Promise<boolean>;
  /** Reads the pass state once more: one request. */
  onReread: () => void;
  /**
   * The owner card's Reload: the owner, then the pass state once. True when the owner
   * answer was accepted; false when the reload could not run (another action is busy)
   * or failed.
   */
  onReloadOwner: () => Promise<boolean>;
  onRefusedKey: (ownerToken: string, purchaseSaved: boolean) => void;
  /** The screen's key was refused by a 401 (it stays stored until replaced). */
  rejected: boolean;
  /** Clubs in the space the screen shows; null when it shows none. */
  clubCount: number | null;
  /** The screen is loading or running one of its own actions. */
  screenBusy: boolean;
  /** A recover saved this key: the screen switches to it and reads the owner once. */
  onRecovered: (ownerToken: string) => void;
};
export type ManagedPass = {
  state: PassSectionState;
  busy: boolean;
  recover: RecoverView;
  /** Disables the recover buttons: the section or the screen is running something. */
  recoverBusy: boolean;
  /** Store display prices only, before an owner exists. */
  previewPrices(): Promise<PassPrices>;
  openConfirm(term?: 'short' | 'week'): void;
  cancelConfirm(): void;
  buy(): void;
  buyHere(): void;
  cancelChoice(): void;
  retry(): void;
  openRecover(): void;
  cancelRecover(): void;
  startRecover(): void;
  retryRecover(): void;
};

type Stop = PassLine | { kind: 'choice'; canBuyHere: boolean; refresh: boolean };
type Held = {
  answer: { credential: Credential; result: FlowResult };
  observed: boolean;
  bodyOnly: boolean;
};

const LINE_KINDS: ReadonlySet<string> = new Set([
  'pendingStore',
  'notApplied',
  'storeUnavailable',
  'applyFailed',
  'unsupported',
]);
const isLine = (stop: Stop | PassSectionState | null): stop is PassLine =>
  stop !== null && LINE_KINDS.has(stop.kind);
/**
 * The redraw runs this long after the flow's `unknownAt`, so the flow, which compares
 * the same clock, already tells the outcome unknown when the screen asks again.
 */
const UNKNOWN_REDRAW_MARGIN_MS = 50;

/** The stop a result leaves, or null; the kinds that act otherwise are handled by the caller. */
function lineOf(result: FlowResult): PassLine | null {
  switch (result.kind) {
    case 'pendingStore':
    case 'notApplied':
    case 'storeUnavailable':
      return { kind: result.kind };
    case 'applyFailed':
      return { kind: 'applyFailed', code: result.code, unapplied: result.unapplied };
    case 'unsupported':
      return { kind: 'unsupported', saved: result.saved };
    default:
      return null;
  }
}

/** The line a recover's ending leaves; null for the endings that act otherwise. */
function recoverLineOf(stop: RecoverStop): RecoverLine | null {
  switch (stop.kind) {
    case 'notFound':
    case 'revoked':
    case 'limited':
    case 'proofStale':
    case 'unavailable':
    case 'unsupported':
    case 'pendingStore':
      return { kind: stop.kind };
    case 'temporary':
      return { kind: 'temporary', code: stop.code };
    case 'notSaved':
      // A save that failed after the server replaced the key: the generic line.
      return stop.reason === 'failed' ? { kind: 'temporary', code: 'internal_error' } : null;
    default:
      return null;
  }
}

/**
 * The ending leaves a row: an open send held back for this recover then stays held,
 * since some endings come from a time limit and a send must never follow the clock.
 */
const leavesLine = (stop: RecoverStop): boolean =>
  stop.kind !== 'recovered' &&
  stop.kind !== 'replaceUnconfirmed' &&
  !(stop.kind === 'notSaved' && stop.reason === 'changed');

/** The lines that offer Try again; the others offer the entry under them instead. */
const hasRetry = (line: RecoverLine): boolean =>
  line.kind === 'temporary' || line.kind === 'pendingStore';

/**
 * The screen knows its key: it has one, or it is neither loading nor running an action.
 * A screen just opened may get the native code before its stored key is read.
 */
const keyKnown = (now: ManagedPassInput): boolean => now.token !== null || !now.screenBusy;

export function useManagedPass(input: ManagedPassInput): ManagedPass {
  // The screen's closures change with its key: every callback is called through this.
  const latest = useRef(input);
  latest.current = input;
  // Asked once per mount: the build cannot change while the app runs.
  const [nativeBuild] = useState(passPurchaseInThisBuild);
  const [native, setNative] = useState<NativePass | null>(null);
  const [busy, setBusy] = useState(false);
  const [, setTick] = useState(0);

  const alive = useRef(false);
  const loadStarted = useRef(false);
  const busyRef = useRef(false);
  const syncedFor = useRef<string | null>(null);
  // The flight this key's open send was held back for. When that flight's outcome turns
  // unknown the send stays held: the redraw that shows the pending row follows the clock,
  // not an owner action. It runs when the flight ends without leaving a row (a row's Try
  // again sends instead; after the applied-elsewhere choice, Cancel lets it run), and never
  // once Try again has sent. Try again pressed with no enabled view lets go of it: the send
  // then follows the pass state that press reads.
  const heldOpen = useRef<{ token: string; flightId: number } | null>(null);
  // Try again with no enabled view known: the next send for this key skips nothing that
  // is remembered. Used by exactly that one send; dropped on a key change.
  const noSkipFor = useRef<string | null>(null);
  const syncSeq = useRef(0);
  // The newest sync still running, with the key it sends for.
  const syncRunning = useRef<{ seq: number; token: string } | null>(null);
  const refreshNeeded = useRef(false);
  const awaitingOwner = useRef(false);
  const ownFlights = useRef(new Set<number>());
  const seenFlights = useRef(new Set<number>());
  // Flights a render saw before the flight listener was added: the listener's subscription
  // takes them as seen, so an ending that came before it is applied as it would have been.
  // Collected only while the listener is not added (`subscribed`), so a later run of the
  // subscription never takes flights it heard long before as unheard ones.
  const renderFlights = useRef(new Set<number>());
  const subscribed = useRef(false);
  // Each recorded flight outcome has its own number: a flight ended by a read may report
  // once more when its purchase call settles late, and each report is applied once.
  const appliedOutcomes = useRef(new Set<number>());
  const stop = useRef<Stop | null>(null);
  // A 404 from a send: nothing shows until the screen's next pass state.
  const hiddenUntilView = useRef(false);
  const confirmOpen = useRef(false);
  const selectedTerm = useRef<'short' | 'week' | undefined>(undefined);
  const latestView = useRef<EnabledView | null>(null);
  const price = useRef<{
    value: string | null;
    short?: string | null;
    week?: string | null;
    forRead: object;
  } | null>(null);
  const priceReading = useRef(false);
  const held = useRef<Held[]>([]);
  const seenPasses = useRef<ManagedPassInput['passes']>(null);
  const seenToken = useRef<string | null | undefined>(undefined);
  // "Check earlier purchases": the confirmation shown, the line a recover left (with the
  // flight it came from), and the recover this mount started (its Try again resumes).
  const recoverConfirm = useRef<{ replace: boolean } | null>(null);
  const recoverLine = useRef<{ line: RecoverLine; flightId: number } | null>(null);
  const recoverPress = useRef<{
    flightId: number;
    token: string | null;
    replaceConfirmed: boolean;
  } | null>(null);
  // The screen's key when each flight was first seen with the key known: an outcome shows
  // only on the key it was seen with.
  const flightTokens = useRef(new Map<number, string | null>());
  // A recover ended with a row while this key's open send was held back for it: the send
  // stays held until an owner action or a new pass state, never on a time limit's ending.
  const recoverHeldFor = useRef<string | null>(null);

  const rerender = useCallback(() => {
    if (alive.current) setTick((n) => n + 1);
  }, []);

  // Events read from the inputs, applied once per new value (idempotent on a rerender).
  // These ref writes during render, like `latest` above and `stateRef` below, rely on
  // the owner screen never rendering concurrently (no transition, no Suspense): a render
  // is never thrown away after it wrote, and each write is keyed to the identity of the
  // value it reads, so running it twice changes nothing.
  if (seenToken.current !== input.token) {
    seenToken.current = input.token;
    stop.current = null;
    confirmOpen.current = false;
    latestView.current = null;
    hiddenUntilView.current = false;
    noSkipFor.current = null;
    heldOpen.current = null;
    recoverConfirm.current = null;
    recoverLine.current = null;
    recoverPress.current = null;
    recoverHeldFor.current = null;
  }
  if (seenPasses.current !== input.passes) {
    seenPasses.current = input.passes;
    const passes = input.passes;
    if (passes && passes.token === input.token) {
      awaitingOwner.current = false;
      hiddenUntilView.current = false;
      // A new pass state for this key: the recover line goes, and an open send it held
      // back runs from this state.
      recoverLine.current = null;
      recoverHeldFor.current = null;
      if (passes.read.kind === 'view') {
        latestView.current = passes.read.view.kind === 'enabled' ? passes.read.view : null;
        refreshNeeded.current = false;
        confirmOpen.current = false;
      }
    }
  }

  /**
   * A fresh owner state is owed and no usable body came: the owner is read once more.
   * When that reload cannot run or fails, the section reads the pass state itself, once,
   * so it is never left waiting for a view that will not come.
   */
  const reloadOwed = (ownerToken: string) => {
    void latest.current
      .onReloadOwner()
      .catch(() => false)
      .then((accepted) => {
        if (accepted || !alive.current || !awaitingOwner.current) return;
        // Only for the key whose reload was owed, and only while its space shows: a
        // refused key leads to recovery without reading passes.
        if (latest.current.token !== ownerToken || !latest.current.ready) return;
        awaitingOwner.current = false;
        latest.current.onReread();
        rerender();
      });
  };

  /** Applies one answer: the credential first, then the body, then the state. */
  const apply = async (
    answer: { credential: Credential; result: FlowResult },
    observed: boolean,
    bodyOnly = false,
  ): Promise<void> => {
    if (!alive.current) return;
    const now = latest.current;
    const { credential, result } = answer;
    const ownKey = credential.origin === now.origin && credential.ownerToken === now.token;
    // A refused key is told at once even while the space is not shown: the screen then
    // offers recovery and says whether a purchase was kept.
    const refusedNow = ownKey && result.kind === 'unauthorized' && !bodyOnly;
    if (!now.ready && !refusedNow) {
      // Applied in arrival order once the space shows again.
      held.current.push({ answer, observed, bodyOnly });
      return;
    }
    // An answer earned with another key is not this space's: nothing of it is used.
    if (!ownKey) return;
    if (result.kind !== 'credentialChanged' && result.kind !== 'unauthorized') {
      const owed = result.refresh || (observed && result.kind === 'done');
      // Before any call: the fresh view may arrive while the call runs.
      if (owed) refreshNeeded.current = true;
      if (result.space) {
        try {
          await now.onOwnerAnswer(credential.ownerToken, result.space, owed);
        } catch (e) {
          if (!alive.current) return;
          awaitingOwner.current = true;
          rerender();
          if (e instanceof Error && e.message === 'owner_state_not_saved') {
            // The stored key is no longer this screen's: the owner is read once more and
            // nothing shows until the screen is reopened.
            void latest.current.onReloadOwner().catch(() => false);
            return;
          }
          reloadOwed(credential.ownerToken);
        }
      } else if (owed) {
        awaitingOwner.current = true;
        reloadOwed(credential.ownerToken);
      }
    }
    if (!alive.current) return;
    const after = latest.current;
    if (bodyOnly || credential.origin !== after.origin || credential.ownerToken !== after.token) {
      rerender();
      return;
    }
    switch (result.kind) {
      case 'done':
        stop.current = null;
        break;
      case 'choice':
        stop.current = { kind: 'choice', canBuyHere: result.canBuyHere, refresh: result.refresh };
        // A stop row closes the confirmation: once the row goes, Buy is pressed again.
        confirmOpen.current = false;
        break;
      case 'unavailable':
        stop.current = null;
        hiddenUntilView.current = true;
        break;
      case 'unauthorized':
        stop.current = null;
        after.onRefusedKey(credential.ownerToken, result.saved);
        break;
      case 'credentialChanged':
        // The stored key is no longer this screen's: read the owner again, once.
        stop.current = null;
        syncedFor.current = null;
        awaitingOwner.current = true;
        void after.onReloadOwner().catch(() => false);
        break;
      default:
        stop.current = lineOf(result);
        if (stop.current) confirmOpen.current = false;
    }
    rerender();
  };

  const startSync = (n: NativePass, token: string, view: EnabledView, skipRemembered: boolean) => {
    const noSkip = noSkipFor.current === token;
    if (noSkip) noSkipFor.current = null;
    const seq = ++syncSeq.current;
    syncRunning.current = { seq, token };
    busyRef.current = true;
    setBusy(true);
    const finish = () => {
      if (syncRunning.current?.seq !== seq) return;
      syncRunning.current = null;
      busyRef.current = false;
      if (alive.current) setBusy(false);
    };
    void n
      .syncOnOpen({
        credential: { origin: latest.current.origin, ownerToken: token },
        view,
        skipRemembered: skipRemembered && !noSkip,
      })
      .then(
        // The section stops being busy only once the answer was applied (or held, or
        // dropped): no render in between shows Buy over a stop about to be set.
        async (answer) => {
          try {
            if (!alive.current) return;
            if (answer.outcomeSeq !== undefined) {
              // The flight listener may have applied this outcome already.
              if (appliedOutcomes.current.has(answer.outcomeSeq)) return;
              appliedOutcomes.current.add(answer.outcomeSeq);
            }
            // A newer sync has started: this one's body still counts, its stop does not.
            await apply(answer, false, seq !== syncSeq.current);
          } finally {
            finish();
            rerender();
          }
        },
        () => {
          finish();
          rerender();
        },
      );
  };

  /** Records the screen's key for a flight the first time it is seen with the key known. */
  const noteFlightToken = (flightId: number, now: ManagedPassInput) => {
    if (!flightTokens.current.has(flightId) && keyKnown(now)) {
      flightTokens.current.set(flightId, now.token);
    }
  };

  /**
   * Applies a recover's ending. Called from the flight listener, whose closure is the
   * render the native code arrived in: it reads only refs and the latest input.
   */
  const applyRecover = (ending: RecoverStop, flightId: number, own: boolean) => {
    if (!alive.current) return;
    const now = latest.current;
    // Whether an open send held back for this recover may run is decided by how it
    // ended, before and apart from whether its row is shown here.
    const heldBack = heldOpen.current;
    if (heldBack !== null && heldBack.token === now.token && heldBack.flightId === flightId) {
      recoverHeldFor.current = leavesLine(ending) ? now.token : null;
    }
    if (ending.kind === 'recovered') {
      // The key is saved already: the screen switches to it whatever it showed.
      recoverLine.current = null;
      recoverConfirm.current = null;
      // The outcome carries no origin: it is taken as this screen's. That holds while one
      // managed origin mounts this screen (ClubRoot mounts ManagedScreen for that origin
      // only); a second one would need the outcome to name its origin.
      now.onRecovered(ending.ownerToken);
      return;
    }
    // Shown only on the key the screen had when it first saw this flight with its key
    // known: a row for one key never lands on another.
    const seen = flightTokens.current.get(flightId);
    if (seen === undefined || seen !== now.token) return;
    if (ending.kind === 'replaceUnconfirmed') {
      // A key is stored and the confirmation pressed did not say it would be replaced.
      if (own) recoverConfirm.current = { replace: true };
      return;
    }
    if (ending.kind === 'unsupported' && now.ready) {
      // The section's own version line: no Buy, no entry, no Try again.
      stop.current = { kind: 'unsupported', saved: false };
      return;
    }
    const line = recoverLineOf(ending);
    if (line !== null) recoverLine.current = { line, flightId };
  };

  // Mount: one load of the native code in the app build; `alive` alone drops late
  // results, so a development build's second effect run neither loses nor repeats one.
  useEffect(() => {
    alive.current = true;
    if (nativeBuild && !loadStarted.current) {
      loadStarted.current = true;
      loadPassNative().then(
        (n) => {
          if (alive.current && n) setNative(n);
        },
        () => undefined,
      );
    }
    return () => {
      alive.current = false;
    };
  }, [nativeBuild]);

  // The flight mark is module state: listen while mounted, and only then.
  useEffect(() => {
    if (!native) return;
    const onFlight = () => {
      const flight = native.currentFlight();
      if (flight) {
        seenFlights.current.add(flight.id);
        noteFlightToken(flight.id, latest.current);
      } else {
        const outcome = native.lastFlightOutcome();
        if (
          outcome &&
          !appliedOutcomes.current.has(outcome.seq) &&
          // A late outcome is recorded while this screen listens: it is new to it even
          // when the screen was opened after the read that ended the flight.
          (ownFlights.current.has(outcome.flightId) ||
            seenFlights.current.has(outcome.flightId) ||
            outcome.late)
        ) {
          appliedOutcomes.current.add(outcome.seq);
          // A late `done` brings a body and maybe a re-read, never a reason to take away
          // the stop row the read left: it is applied body-only. Any other late outcome
          // sets its row as usual.
          void apply(
            { credential: outcome.credential, result: outcome.result },
            !ownFlights.current.has(outcome.flightId),
            outcome.late && outcome.result.kind === 'done',
          );
        }
        // A recover's ending is recorded apart, under the same count of outcomes.
        const ended =
          typeof native.lastRecoverOutcome === 'function' ? native.lastRecoverOutcome() : null;
        if (
          ended &&
          !appliedOutcomes.current.has(ended.seq) &&
          (ownFlights.current.has(ended.flightId) || seenFlights.current.has(ended.flightId))
        ) {
          appliedOutcomes.current.add(ended.seq);
          applyRecover(ended.stop, ended.flightId, ownFlights.current.has(ended.flightId));
        }
      }
      rerender();
    };
    // Flights the render saw are this mount's to apply, as if it had listened then.
    const sawFlight = renderFlights.current.size > 0;
    renderFlights.current.forEach((id) => seenFlights.current.add(id));
    renderFlights.current.clear();
    subscribed.current = true;
    // A purchase outcome recorded before this subscription, for a flight this mount
    // neither saw nor started, belongs to an earlier screen: it stays the last outcome
    // until another purchase ends, and a later run of the listener (any check that ends,
    // or the catch-up below) must not apply it here. A late one recorded from now on is
    // new to this screen and is still applied.
    const before = native.lastFlightOutcome();
    if (
      before &&
      !ownFlights.current.has(before.flightId) &&
      !seenFlights.current.has(before.flightId)
    ) {
      appliedOutcomes.current.add(before.seq);
    }
    const present = native.currentFlight();
    if (present) {
      seenFlights.current.add(present.id);
      noteFlightToken(present.id, latest.current);
    } else if (sawFlight) {
      // A flight the render saw ended before this listener was added, so no notify reaches
      // it: the listener runs once now, and applies that ending (a purchase's or a
      // recover's) under its own conditions and redraws, as it would have when the ending
      // was heard. The render recorded that flight's key already. A mount whose render saw
      // no flight does nothing here.
      onFlight();
    }
    const unsubscribe = native.subscribeFlight(onFlight);
    return () => {
      subscribed.current = false;
      unsubscribe();
    };
    // `apply` and `applyRecover` read only refs and the latest input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [native, rerender]);

  // Answers that arrived while the space was not shown.
  useEffect(() => {
    if (!input.ready || held.current.length === 0) return;
    const queued = held.current;
    held.current = [];
    void (async () => {
      for (const { answer, observed, bodyOnly } of queued) await apply(answer, observed, bodyOnly);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [input.ready]);

  // The state is the first row that applies (a flight in progress wins over any pass state).
  let state: PassSectionState;
  let wantSync: EnabledView | null = null;
  let wantPrice = false;
  const { token, passes } = input;
  const current = passes && passes.token === token ? passes.read : null;
  const syncable = (view: EnabledView | null): view is EnabledView =>
    view !== null && native !== null && native.productMatches(view) && syncedFor.current !== token;
  if (!input.ready || token === null) {
    state = { kind: 'hidden' };
  } else if (!nativeBuild) {
    state = {
      kind: 'web',
      line: current?.kind === 'view' ? passLineKey(current.view, false) : null,
    };
  } else if (native === null) {
    state = { kind: 'hidden' };
  } else {
    const flight = native.currentFlight();
    const enabled =
      current?.kind === 'view' && current.view.kind === 'enabled' ? current.view : null;
    if (flight && !flight.outcomeUnknown) {
      if (syncedFor.current !== token) heldOpen.current = { token, flightId: flight.id };
      state =
        flight.kind === 'recover'
          ? { kind: 'recovering' }
          : flight.phase === 'consuming'
            ? { kind: 'consuming' }
            : flight.phase === 'purchasing'
              ? {
                  kind: 'purchasing',
                  price:
                    (selectedTerm.current
                      ? price.current?.[selectedTerm.current]
                      : price.current?.value) ?? null,
                  ...(selectedTerm.current ? { term: selectedTerm.current } : {}),
                }
              : { kind: 'checking' };
    } else if (flight) {
      state = {
        kind: 'purchaseUnknown',
        line: isLine(stop.current) ? stop.current : { kind: 'pendingStore' },
      };
      // A screen opened while the store's answer is unknown still sends what the device
      // holds; one that held its send back while this flight was in progress keeps it held.
      const heldBack = heldOpen.current;
      const heldForThis =
        heldBack !== null && heldBack.token === token && heldBack.flightId === flight.id;
      if (!heldForThis && syncRunning.current?.token !== token && syncable(enabled))
        wantSync = enabled;
    } else if (syncRunning.current?.token === token) {
      state = { kind: 'syncing' };
    } else if (hiddenUntilView.current) {
      state = { kind: 'hidden' };
    } else if (stop.current) {
      const s = stop.current;
      const view = latestView.current;
      state =
        s.kind === 'choice'
          ? {
              kind: 'choice',
              canBuyHere:
                s.canBuyHere &&
                !refreshNeeded.current &&
                !awaitingOwner.current &&
                view !== null &&
                view.purchasable,
            }
          : s;
    } else if (awaitingOwner.current) {
      state = { kind: 'loading' };
    } else if (current === null) {
      state = refreshNeeded.current ? { kind: 'refreshing' } : { kind: 'loading' };
    } else if (current.kind === 'failed') {
      state =
        current.code === 'unsupported_server'
          ? { kind: 'unsupported', saved: false }
          : { kind: 'loadFailed', code: current.code };
    } else if (enabled === null || !native.productMatches(enabled)) {
      state = { kind: 'hidden' };
    } else if (recoverHeldFor.current === token) {
      // The recover this open send waited for left a row: the send waits for the owner's
      // next action or a new pass state, and no Buy shows meanwhile.
      state = { kind: 'hidden' };
    } else if (syncedFor.current !== token) {
      state = { kind: 'syncing' };
      wantSync = enabled;
    } else if (refreshNeeded.current) {
      state = { kind: 'refreshing' };
    } else if (enabled.sales === 'ended') {
      state = { kind: 'ready', salesEnded: true, price: null };
    } else if (!enabled.purchasable) {
      // A blocked offer is final for this read. A price-less ready state
      // means a price read is pending and can still open the chosen details.
      state =
        enabled.owner.plan === 'basic' &&
        enabled.owner.validUntil &&
        enabled.owner.status === 'active'
          ? { kind: 'ready', salesEnded: false, price: null, topUpLater: true }
          : { kind: 'hidden' };
    } else {
      const known = price.current;
      const hasWeek = enabled.weekProducts && native.weekProductMatches(enabled);
      const hasShort = enabled.shortProducts && native.shortProductMatches(enabled);
      const weekPrice = hasWeek ? known?.week : null;
      const shortPrice = hasShort ? known?.short : null;
      const partial = !known?.value || (hasWeek && !weekPrice) || (hasShort && !shortPrice);
      if (
        known &&
        (known.forRead === passes || !partial) &&
        (known.value !== null || shortPrice || weekPrice)
      ) {
        const selected =
          selectedTerm.current === 'week'
            ? weekPrice
            : selectedTerm.current === 'short'
              ? shortPrice
              : known.value;
        state =
          confirmOpen.current && selected
            ? {
                kind: 'confirming',
                price: selected,
                ...(selectedTerm.current ? { term: selectedTerm.current } : {}),
              }
            : {
                kind: 'ready',
                salesEnded: false,
                price: known.value,
                ...(partial ? { partialPrices: true } : {}),
                ...(shortPrice ? { shortPrice } : {}),
                ...(weekPrice ? { weekPrice } : {}),
              };
      } else if (known !== null && known.forRead === passes) {
        // The store gave no price for this pass state: no Buy until the owner's next action
        // (Try again here, or a new pass state).
        state = { kind: 'storeUnavailable' };
      } else {
        state = { kind: 'ready', salesEnded: false, price: null };
        wantPrice = true;
      }
    }
  }
  const stateRef = useRef(state);
  stateRef.current = state;

  // "Check earlier purchases" (managed-clubs.md §9 「鍵をなくしたとき」), apart from the
  // section's state: it is offered on a screen with no space as well. Native build only,
  // and only with a native module that has it.
  const capable = (n: NativePass | null): n is NativePass =>
    nativeBuild && n !== null && typeof n.recoverFromStore === 'function';
  const enabledOf = (now: ManagedPassInput): EnabledView | null => {
    const read = now.passes && now.passes.token === now.token ? now.passes.read : null;
    return read?.kind === 'view' && read.view.kind === 'enabled' ? read.view : null;
  };
  /**
   * The place offers the check at all, the version aside. Drawing uses the input of the
   * render; a press checks it again with the latest input.
   */
  const placeBaseOf = (now: ManagedPassInput): boolean => {
    if (!capable(native)) return false;
    const enabledNow = enabledOf(now);
    return (
      // No space is shown: no key, or the stored key was refused.
      (now.clubCount === null && (now.token === null || now.rejected)) ||
      // A space with no club, its pass state read with this key and the product known, the
      // section neither hidden by a send's 404 nor showing the version line.
      (now.ready &&
        now.clubCount === 0 &&
        enabledNow !== null &&
        native.productMatches(enabledNow) &&
        !hiddenUntilView.current &&
        stop.current?.kind !== 'unsupported')
    );
  };
  const placeOf = (now: ManagedPassInput): boolean =>
    placeBaseOf(now) && native !== null && !native.versionRefused(now.origin);

  const live = native !== null ? native.currentFlight() : null;
  if (live !== null) {
    noteFlightToken(live.id, input);
    // Taken as seen when the flight listener is added (idempotent on a rerender); once it
    // listens, it hears the flight itself.
    if (!subscribed.current) renderFlights.current.add(live.id);
  }
  let recover: RecoverView = { kind: 'none' };
  if (capable(native)) {
    // Dropped for good once their place is gone, so no later render brings them back
    // over a different space (idempotent on a rerender).
    if (recoverConfirm.current !== null && !placeOf(input)) recoverConfirm.current = null;
    const shownLine = recoverLine.current;
    if (
      shownLine !== null &&
      !(shownLine.line.kind === 'unsupported' ? placeBaseOf(input) : placeOf(input))
    ) {
      recoverLine.current = null;
    }
    // A purchase is the later action: it wins over what the recover left.
    if (live?.kind === 'purchase') {
      recoverLine.current = null;
      recoverConfirm.current = null;
    }
    // An open send this render asks for (wantSync) starts only in an effect after it:
    // that render is busy already, so the entry does not show for one frame and go.
    const idle =
      live === null &&
      wantSync === null &&
      syncRunning.current === null &&
      !busyRef.current &&
      !input.screenBusy;
    // No entry under the purchase confirmation.
    const entryHere = placeOf(input) && idle && state.kind !== 'confirming';
    const confirmNow = recoverConfirm.current;
    const lineNow = recoverLine.current;
    if (live?.kind === 'recover') {
      recover = { kind: 'recovering' };
    } else if (confirmNow !== null) {
      recover = { kind: 'confirming', replace: confirmNow.replace };
    } else if (lineNow !== null) {
      const retry = hasRetry(lineNow.line);
      recover = {
        kind: 'line',
        line: lineNow.line,
        retry,
        entry: entryHere && !retry && lineNow.line.kind !== 'unsupported',
      };
    } else if (entryHere) {
      recover = { kind: 'entry' };
    }
  }
  const recoverRef = useRef(recover);
  recoverRef.current = recover;

  // The one redraw when the purchase's outcome turns unknown (managed-clubs.md §9): the
  // pending row and Try again then appear without any event. It sends and reads nothing,
  // and goes with the flight and on unmount. The delay is capped at setTimeout's limit, so
  // a wall clock that stepped far back re-arms the timer at that limit instead of firing at
  // once. The timer counts elapsed time while the flow compares the wall clock: when that
  // clock stepped back, the same flight is still not unknown at the fire, and the timer is
  // armed once more for the time left, so the row is not lost.
  // One timer is live at a time; its handle stays in a ref so the cleanup clears it.
  const purchasingFlight =
    state.kind === 'purchasing' && native !== null ? native.currentFlight() : null;
  const redrawFlightId = purchasingFlight?.id ?? null;
  const redrawAt = purchasingFlight?.unknownAt ?? null;
  const redrawTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!native || redrawFlightId === null || redrawAt === null) return;
    const arm = () => {
      redrawTimer.current = setTimeout(
        fire,
        Math.min(Math.max(0, redrawAt - Date.now()) + UNKNOWN_REDRAW_MARGIN_MS, 2_147_483_647),
      );
    };
    const fire = () => {
      redrawTimer.current = null;
      const flight = native.currentFlight();
      if (
        flight !== null &&
        flight.id === redrawFlightId &&
        !flight.outcomeUnknown &&
        Date.now() < redrawAt
      ) {
        arm();
        return;
      }
      rerender();
    };
    arm();
    return () => {
      if (redrawTimer.current !== null) clearTimeout(redrawTimer.current);
      redrawTimer.current = null;
    };
  }, [native, redrawFlightId, redrawAt, rerender]);

  // The open sync: once per key and mount, marked before the call.
  useEffect(() => {
    if (!wantSync || !native || token === null || syncedFor.current === token) return;
    syncedFor.current = token;
    startSync(native, token, wantSync, true);
  });

  // The price: at most once per pass state while no price is known.
  useEffect(() => {
    if (!wantPrice || !native || priceReading.current || !passes) return;
    priceReading.current = true;
    const forRead = passes;
    const view = latestView.current;
    const hasWeek = view?.weekProducts && native.weekProductMatches(view);
    const hasShort = view?.shortProducts && native.shortProductMatches(view);
    readStorePrices(native, !!hasShort, !!hasWeek).then(
      ({ value, short, week }) => {
        priceReading.current = false;
        if (latest.current.passes === forRead) price.current = { value, short, week, forRead };
        rerender();
      },
      () => {
        priceReading.current = false;
        if (latest.current.passes === forRead) price.current = { value: null, forRead };
        rerender();
      },
    );
  });

  const credential = (): Credential | null => {
    const now = latest.current;
    return now.token === null ? null : { origin: now.origin, ownerToken: now.token };
  };

  /**
   * Starts one recover from the owner's press; false when none started (another flight
   * holds the mark). Its outcome comes only through the flight listener.
   */
  const pressRecover = (
    n: NativePass,
    now: ManagedPassInput,
    replaceConfirmed: boolean,
    resume: boolean,
  ): boolean => {
    const enabledNow = enabledOf(now);
    const started = n.recoverFromStore({
      origin: now.origin,
      // Proofs bound to the space shown with a working key would only replace its key.
      excludeBinding: now.ready && enabledNow !== null ? enabledNow.binding : null,
      replaceConfirmed,
      resume,
    });
    if (started === null) return false;
    // A purchase confirmation opened under a recover line goes: the recover is the later
    // action, and the confirmation must not come back by itself when it ends.
    confirmOpen.current = false;
    const flight = n.currentFlight();
    if (flight !== null) {
      ownFlights.current.add(flight.id);
      recoverPress.current = { flightId: flight.id, token: now.token, replaceConfirmed };
      flightTokens.current.set(flight.id, now.token);
    }
    void started.catch(() => undefined);
    return true;
  };

  return {
    state,
    busy,
    recover,
    recoverBusy: busy || input.screenBusy,
    async previewPrices() {
      if (!nativeBuild) return { price: null };
      const store = native ?? (await loadPassNative());
      if (!store) return { price: null };
      const {
        value: price,
        week: weekPrice,
        short: shortPrice,
      } = await readStorePrices(store, true, true);
      return { price, weekPrice, shortPrice, partialPrices: !weekPrice || !shortPrice || !price };
    },
    openConfirm(term) {
      const ready = stateRef.current;
      if (
        ready.kind !== 'ready' ||
        !(term === 'week' ? ready.weekPrice : term === 'short' ? ready.shortPrice : ready.price)
      )
        return;
      selectedTerm.current = term;
      confirmOpen.current = true;
      rerender();
    },
    cancelConfirm() {
      confirmOpen.current = false;
      rerender();
    },
    buy() {
      const c = credential();
      const view = latestView.current;
      if (busyRef.current || !native || !c || !view || stateRef.current.kind !== 'confirming')
        return;
      if (native.currentFlight()) return;
      confirmOpen.current = false;
      // The results come only through the flight's outcome, once per flight.
      void native
        .prepareAndBuy({
          credential: c,
          view,
          ...(selectedTerm.current ? { term: selectedTerm.current } : {}),
        })
        .catch(() => undefined);
      const started = native.currentFlight();
      if (started) ownFlights.current.add(started.id);
      rerender();
    },
    buyHere() {
      const c = credential();
      const view = latestView.current;
      const now = stateRef.current;
      if (busyRef.current || !native || !c || !view || now.kind !== 'choice' || !now.canBuyHere)
        return;
      if (native.currentFlight()) return;
      void native.continueAfterChoice({ credential: c, view }).catch(() => undefined);
      const started = native.currentFlight();
      if (started) {
        ownFlights.current.add(started.id);
        stop.current = null;
      }
      rerender();
    },
    cancelChoice() {
      if (!native || stop.current?.kind !== 'choice') return;
      native.dropChoice();
      stop.current = null;
      rerender();
    },
    retry() {
      const now = stateRef.current;
      if (busyRef.current) return;
      if (now.kind === 'loadFailed') {
        syncedFor.current = null;
        latest.current.onReread();
        return;
      }
      // A failed price read is forgotten only here, on the owner's Try again; it is never
      // repeated on its own.
      const failedPrice = price.current !== null && price.current.value === null;
      if (now.kind === 'ready' && now.partialPrices) {
        price.current = null;
        rerender();
        return;
      }
      if (now.kind === 'storeUnavailable' && stop.current === null) {
        // The store gave no price for this pass state: read the price once more, send nothing.
        if (failedPrice) price.current = null;
        rerender();
        return;
      }
      const line = now.kind === 'purchaseUnknown' ? now.line : isLine(now) ? now : null;
      const c = credential();
      const view = latestView.current;
      if (!line || !native || !c) return;
      if (!view) {
        // The version line offers no Try again (ManagedPassSection).
        if (line.kind === 'unsupported') return;
        // No enabled view to send with: the pass state is read once more, and the send it
        // leads to skips nothing remembered. Buy cannot come back before that send, which
        // runs before the ready row; a view without passes hides the section, a failed
        // read shows its own row. Try again is the owner's action, so the send that follows
        // the re-read is the owner's, not the clock's: an open send held back for a flight
        // does not wait for that flight's end, and it skips nothing remembered (noSkipFor).
        stop.current = null;
        syncedFor.current = null;
        heldOpen.current = null;
        noSkipFor.current = c.ownerToken;
        latest.current.onReread();
        rerender();
        return;
      }
      stop.current = null;
      if (failedPrice) price.current = null;
      // Retry sends what the reopening would skip. It is this key's send: an open send
      // still held back does not follow it.
      syncedFor.current = c.ownerToken;
      startSync(native, c.ownerToken, view, false);
      rerender();
    },
    openRecover() {
      const shown = recoverRef.current;
      if (shown.kind !== 'entry' && !(shown.kind === 'line' && shown.entry)) return;
      recoverLine.current = null;
      // A refused key or an unfinished Trial's key is still stored until replaced.
      recoverConfirm.current = { replace: latest.current.token !== null };
      rerender();
    },
    cancelRecover() {
      recoverConfirm.current = null;
      rerender();
    },
    startRecover() {
      const now = latest.current;
      const confirm = recoverConfirm.current;
      // Checked again at the press: the screen may have changed its place since the draw,
      // and one of its own actions in flight could replace the key this would save.
      if (busyRef.current || now.screenBusy || !capable(native) || confirm === null) return;
      if (native.currentFlight() !== null || !placeOf(now)) return;
      if (!pressRecover(native, now, confirm.replace, false)) {
        rerender();
        return;
      }
      recoverConfirm.current = null;
      recoverLine.current = null;
      // The choice goes only once a recover started. A notApplied stop stays: it keeps Buy
      // closed for the purchase the store still holds.
      if (stop.current?.kind === 'choice') {
        native.dropChoice();
        stop.current = null;
      }
      rerender();
    },
    retryRecover() {
      const now = latest.current;
      const shown = recoverLine.current;
      if (busyRef.current || now.screenBusy || !capable(native)) return;
      if (shown === null || !hasRetry(shown.line)) return;
      if (!placeOf(now)) {
        // The place is gone: nothing is sent, and the line goes with it.
        recoverLine.current = null;
        recoverConfirm.current = null;
        rerender();
        return;
      }
      const press = recoverPress.current;
      if (press !== null && press.flightId === shown.flightId) {
        // This mount pressed that recover: Try again goes on from where it stopped.
        if (pressRecover(native, now, press.replaceConfirmed, true)) recoverLine.current = null;
        rerender();
        return;
      }
      // A recover this screen only saw: its confirmation was never shown here.
      recoverLine.current = null;
      recoverConfirm.current = { replace: now.token !== null };
      rerender();
    },
  };
}
