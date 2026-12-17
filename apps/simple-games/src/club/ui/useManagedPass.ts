/**
 * The owner screen's pass section as a state machine (docs/architecture/managed-clubs.md
 * §9 「パスの API」, 「売るもの」). The screen owns the one `GET /managed/passes` read and
 * hands its result in; this hook decides what the section shows, sends the purchases
 * left on the device once per key and mount, and starts a purchase only when pressed.
 * Nothing here repeats on its own (docs/OFFLINE_POLICY.md). Its one timer redraws the
 * screen when a purchase's outcome turns unknown, so the pending row and Try again
 * appear then; it sends nothing and reads nothing.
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

export type PassRead = { kind: 'view'; view: PassesView } | { kind: 'failed'; code: ClubErrorCode };
/** A stop row, shown alone or under `purchaseUnknown`. */
export type PassLine =
  | { kind: 'pendingStore' }
  | { kind: 'notApplied' }
  | { kind: 'storeUnavailable' }
  | { kind: 'applyFailed'; code: ClubErrorCode; unapplied: boolean }
  | { kind: 'unsupported'; saved: boolean };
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
  | { kind: 'ready'; salesEnded: boolean; price: string | null }
  | { kind: 'confirming'; price: string }
  | { kind: 'purchasing'; price: string | null }
  /** Never a Buy button, never a loading line; with no stop, the pending row. */
  | { kind: 'purchaseUnknown'; line: PassLine }
  | { kind: 'choice'; canBuyHere: boolean }
  | PassLine;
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
};
export type ManagedPass = {
  state: PassSectionState;
  busy: boolean;
  openConfirm(): void;
  cancelConfirm(): void;
  buy(): void;
  buyHere(): void;
  cancelChoice(): void;
  retry(): void;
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
  // Each recorded flight outcome has its own number: a flight ended by a read may report
  // once more when its purchase call settles late, and each report is applied once.
  const appliedOutcomes = useRef(new Set<number>());
  const stop = useRef<Stop | null>(null);
  // A 404 from a send: nothing shows until the screen's next pass state.
  const hiddenUntilView = useRef(false);
  const confirmOpen = useRef(false);
  const latestView = useRef<EnabledView | null>(null);
  const price = useRef<{ value: string | null; forRead: object } | null>(null);
  const priceReading = useRef(false);
  const held = useRef<Held[]>([]);
  const seenPasses = useRef<ManagedPassInput['passes']>(null);
  const seenToken = useRef<string | null | undefined>(undefined);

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
  }
  if (seenPasses.current !== input.passes) {
    seenPasses.current = input.passes;
    const passes = input.passes;
    if (passes && passes.token === input.token) {
      awaitingOwner.current = false;
      hiddenUntilView.current = false;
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
        // refused key gets the key form, not a pass read.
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
    // offers the key form, and says whether a purchase was kept.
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
      }
      rerender();
    };
    const present = native.currentFlight();
    if (present) seenFlights.current.add(present.id);
    const unsubscribe = native.subscribeFlight(onFlight);
    return unsubscribe;
    // `apply` reads only refs and the latest input.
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
        flight.phase === 'consuming'
          ? { kind: 'consuming' }
          : flight.phase === 'purchasing'
            ? { kind: 'purchasing', price: price.current?.value ?? null }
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
    } else if (syncedFor.current !== token) {
      state = { kind: 'syncing' };
      wantSync = enabled;
    } else if (refreshNeeded.current) {
      state = { kind: 'refreshing' };
    } else if (enabled.sales === 'ended') {
      state = { kind: 'ready', salesEnded: true, price: null };
    } else if (!enabled.purchasable) {
      state = { kind: 'ready', salesEnded: false, price: null };
    } else {
      const known = price.current;
      if (known !== null && known.value !== null) {
        state = confirmOpen.current
          ? { kind: 'confirming', price: known.value }
          : { kind: 'ready', salesEnded: false, price: known.value };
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
    native.getPassPrice().then(
      (value) => {
        priceReading.current = false;
        if (price.current?.value == null) price.current = { value, forRead };
        rerender();
      },
      () => {
        priceReading.current = false;
        if (price.current?.value == null) price.current = { value: null, forRead };
        rerender();
      },
    );
  });

  const credential = (): Credential | null => {
    const now = latest.current;
    return now.token === null ? null : { origin: now.origin, ownerToken: now.token };
  };

  return {
    state,
    busy,
    openConfirm() {
      if (stateRef.current.kind !== 'ready' || stateRef.current.price === null) return;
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
      void native.prepareAndBuy({ credential: c, view }).catch(() => undefined);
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
  };
}
