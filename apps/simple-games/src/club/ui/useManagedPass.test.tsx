/**
 * The pass section's state machine (docs/architecture/managed-clubs.md §9 「パスの API」).
 * The native purchase code is a fake handed over by the mocked loader: its sends are
 * held until a test answers them, and its flight mark is a small store the test drives.
 * What is pinned: the order of the rows, one sync per key and mount, no Buy while a
 * flight, a stop, an owed re-read or an owner reload exists, answers for another key
 * dropped whole, one reload for an answer without a body, nothing repeated on its own,
 * and everything released on unmount.
 */
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trackResources } from '@/test/lifecycle';
import type { OwnerSpace } from '../api/managed';
import type { PassesView } from '../pass/passesApi';
import { useManagedPass, type ManagedPassInput, type PassRead } from './useManagedPass';

type View = Extract<PassesView, { kind: 'enabled' }>;
type Credential = { origin: string; ownerToken: string };
type Result = { kind: string; refresh: boolean; space: OwnerSpace | null; [k: string]: unknown };
type Answer = { credential: Credential; result: Result; flightId?: number; outcomeSeq?: number };

const platform = vi.hoisted(() => ({ native: true }));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: () => (platform.native ? 'android' : 'web'),
      isNativePlatform: () => platform.native,
    },
  };
});

/** The fake native module: held sends, a held price, and a flight store. */
const native = vi.hoisted(() => {
  type Flight = {
    id: number;
    kind: 'purchase';
    phase: string;
    outcomeUnknown: boolean;
    unknownAt: number | null;
  };
  const listeners = new Set<() => void>();
  const store = {
    flight: null as Flight | null,
    outcome: null as null | {
      flightId: number;
      seq: number;
      late: boolean;
      credential: unknown;
      result: unknown;
    },
    nextId: 0,
    outcomes: 0,
    buys: [] as ((answer: unknown) => void)[],
  };
  const syncs: {
    input: { credential: unknown; skipRemembered: boolean };
    resolve: (a: unknown) => void;
  }[] = [];
  const prices: ((value: string | null) => void)[] = [];
  const notify = () => [...listeners].forEach((listener) => listener());
  const raise = (phase = 'reading', outcomeUnknown = false, unknownAt: number | null = null) => {
    store.flight = { id: ++store.nextId, kind: 'purchase', phase, outcomeUnknown, unknownAt };
    notify();
    return store.flight.id;
  };
  const fake = {
    productMatches: vi.fn(),
    syncOnOpen: vi.fn(),
    getPassPrice: vi.fn(),
    currentFlight: vi.fn(),
    lastFlightOutcome: vi.fn(),
    subscribeFlight: vi.fn(),
    prepareAndBuy: vi.fn(),
    continueAfterChoice: vi.fn(),
    dropChoice: vi.fn(),
  };
  const buy = () => {
    if (store.flight) return Promise.resolve(null);
    raise('reading');
    return new Promise((resolve) => store.buys.push(resolve));
  };
  const reset = () => {
    listeners.clear();
    store.flight = null;
    store.outcome = null;
    store.nextId = 0;
    store.outcomes = 0;
    store.buys = [];
    syncs.length = 0;
    prices.length = 0;
    fake.productMatches.mockReset().mockReturnValue(true);
    fake.syncOnOpen
      .mockReset()
      .mockImplementation(
        (input: { credential: unknown; skipRemembered: boolean }) =>
          new Promise((resolve) => syncs.push({ input, resolve })),
      );
    fake.getPassPrice
      .mockReset()
      .mockImplementation(() => new Promise<string | null>((resolve) => prices.push(resolve)));
    fake.currentFlight.mockReset().mockImplementation(() => {
      const flight = store.flight;
      if (!flight) return null;
      // As the flow tells it: the outcome turns unknown once its time has come.
      const due = flight.unknownAt !== null && Date.now() >= flight.unknownAt;
      return { ...flight, outcomeUnknown: flight.outcomeUnknown || due };
    });
    fake.lastFlightOutcome.mockReset().mockImplementation(() => store.outcome);
    fake.subscribeFlight.mockReset().mockImplementation((listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    });
    fake.prepareAndBuy.mockReset().mockImplementation(buy);
    fake.continueAfterChoice.mockReset().mockImplementation(buy);
    fake.dropChoice.mockReset();
  };
  /** Ends the current flight with `result`, as the flow does: mark cleared, then the outcome. */
  const finish = (credential: unknown, result: unknown) => {
    const flightId = store.flight!.id;
    store.flight = null;
    store.outcome = { flightId, seq: ++store.outcomes, late: false, credential, result };
    notify();
    for (const resolve of store.buys) resolve({ credential, result });
    store.buys = [];
    return flightId;
  };
  /** Records an outcome without a listener call (a sync that ended the flight); returns its number. */
  const record = (flightId: number, credential: unknown, result: unknown, late = false) => {
    store.outcome = { flightId, seq: ++store.outcomes, late, credential, result };
    return store.outcome.seq;
  };
  /** A flight ended by a read reports once more when its purchase call settles late. */
  const settleLate = (flightId: number, credential: unknown, result: unknown) => {
    record(flightId, credential, result, true);
    notify();
  };
  reset();
  return {
    fake,
    listeners,
    store,
    syncs,
    prices,
    notify,
    raise,
    finish,
    record,
    settleLate,
    reset,
  };
});
const loader = vi.hoisted(() => ({ calls: 0 }));
vi.mock('../pass/loadNative', () => ({
  loadPassNative: () => {
    loader.calls += 1;
    return Promise.resolve(native.fake);
  },
}));

const ORIGIN = 'https://managed.example.com';
const KEY = 'a'.repeat(64);
const OTHER = 'b'.repeat(64);
const BINDING = '0F8D2C34-5A6B-4C7D-8E9F-0A1B2C3D4E5F';
const cred = (ownerToken = KEY): Credential => ({ origin: ORIGIN, ownerToken });

function owner(validUntil: string | null = null): OwnerSpace['owner'] {
  return { id: 'o_one', plan: 'trial', validUntil, status: 'active' };
}
function enabled(over: Partial<View> = {}): View {
  return {
    kind: 'enabled',
    sales: 'open',
    purchasable: true,
    products: { ios: 'pass', android: 'pass' },
    binding: BINDING,
    owner: owner(),
    ...over,
  };
}
const SPACE: OwnerSpace = {
  owner: owner('2027-12-16T00:00:00.000Z'),
  limits: { maxClubs: 3, maxMembersPerClub: 50 },
  clubs: [],
  benefits: {
    adRemoval: { requiredMembers: 50, memberCount: 0, active: false, validUntil: null },
  },
};
const read = (view: PassesView, token = KEY): { token: string; read: PassRead } => ({
  token,
  read: { kind: 'view', view },
});
const failed = (code: 'internal_error' | 'unsupported_server', token = KEY) => ({
  token,
  read: { kind: 'failed' as const, code },
});
const result = (kind: string, extra: Partial<Result> = {}): Result => ({
  kind,
  refresh: false,
  space: null,
  ...extra,
});

/** Lets every settled promise run, without real time (works under fake timers too). */
const flush = () =>
  act(async () => {
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
  });

function setup(initial: Partial<ManagedPassInput> = {}, reactStrictMode = false) {
  const calls = {
    onOwnerAnswer: vi.fn<ManagedPassInput['onOwnerAnswer']>(() => Promise.resolve(true)),
    onReread: vi.fn<ManagedPassInput['onReread']>(),
    onReloadOwner: vi.fn<ManagedPassInput['onReloadOwner']>(() => Promise.resolve(true)),
    onRefusedKey: vi.fn<ManagedPassInput['onRefusedKey']>(),
  };
  let props: ManagedPassInput = {
    origin: ORIGIN,
    token: KEY,
    ready: true,
    passes: null,
    onOwnerAnswer: (...a) => calls.onOwnerAnswer(...a),
    onReread: () => calls.onReread(),
    onReloadOwner: () => calls.onReloadOwner(),
    onRefusedKey: (...a) => calls.onRefusedKey(...a),
    ...initial,
  };
  const hook = renderHook((p: ManagedPassInput) => useManagedPass(p), {
    initialProps: props,
    reactStrictMode,
  });
  const update = (patch: Partial<ManagedPassInput>) => {
    props = { ...props, ...patch };
    act(() => hook.rerender(props));
  };
  return {
    hook,
    calls,
    update,
    get state() {
      return hook.result.current.state;
    },
    get pass() {
      return hook.result.current;
    },
  };
}

/** Answers the sync `index` (default: the newest). */
async function answerSync(
  answer: Partial<Answer> & { result: Result },
  index = native.syncs.length - 1,
) {
  native.syncs[index]!.resolve({ credential: cred(), ...answer });
  await flush();
}
async function givePrice(value: string | null, index = native.prices.length - 1) {
  native.prices[index]!(value);
  await flush();
}
/** Opens with an enabled view, answers the open sync `done`, and gives the price. */
async function openReady(view = enabled(), priceValue: string | null = '$9.99') {
  const t = setup({ passes: read(view) });
  await flush();
  await answerSync({ result: result('done') });
  if (view.purchasable && view.sales === 'open') await givePrice(priceValue);
  return t;
}
async function startBuy(t: ReturnType<typeof setup>) {
  act(() => t.pass.openConfirm());
  expect(t.state).toEqual({ kind: 'confirming', price: '$9.99' });
  act(() => t.pass.buy());
  await flush();
}

beforeEach(() => {
  native.reset();
  loader.calls = 0;
  platform.native = true;
  vi.stubEnv('MODE', 'production');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('the rows, in order', () => {
  it('1: hidden while the space is not shown or there is no key', async () => {
    const t = setup({ ready: false, passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({ ready: true, token: null });
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('2-3: the Web build shows only the C4 line, never loads the purchase code, ignores products', async () => {
    vi.stubEnv('MODE', 'web');
    const t = setup({ passes: null });
    await flush();
    expect(t.state).toEqual({ kind: 'web', line: null });
    t.update({ passes: read(enabled({ products: { ios: 'x', android: 'y' } })) });
    expect(t.state).toEqual({ kind: 'web', line: 'clubPassWebNote' });
    t.update({ passes: read(enabled({ sales: 'ended', purchasable: false })) });
    expect(t.state).toEqual({ kind: 'web', line: 'clubPassSalesEnded' });
    t.update({ passes: failed('internal_error') });
    expect(t.state).toEqual({ kind: 'web', line: null });
    t.update({ passes: read(enabled(), OTHER) });
    expect(t.state).toEqual({ kind: 'web', line: null });
    await flush();
    expect(loader.calls).toBe(0);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(native.fake.productMatches).not.toHaveBeenCalled();
  });

  it('4: hidden until the native code has loaded', () => {
    const t = setup({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'hidden' });
  });

  it('9b: loading with no pass state, or one read with another key', async () => {
    const t = setup({ passes: null });
    await flush();
    expect(t.state).toEqual({ kind: 'loading' });
    t.update({ passes: read(enabled(), OTHER) });
    expect(t.state).toEqual({ kind: 'loading' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('10: an unsupported server shows the version line, without Retry, and sends nothing', async () => {
    const t = setup({ passes: failed('unsupported_server') });
    await flush();
    expect(t.state).toEqual({ kind: 'unsupported', saved: false });
    act(() => t.pass.retry());
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('11: a failed read offers Retry: one re-read, then the open sync on the fresh view', async () => {
    const t = setup({ passes: failed('internal_error') });
    await flush();
    expect(t.state).toEqual({ kind: 'loadFailed', code: 'internal_error' });
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    t.update({ passes: null });
    expect(t.state).toEqual({ kind: 'loading' });
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen.mock.calls[0]![0]).toMatchObject({
      credential: cred(),
      skipRemembered: true,
    });
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('12: a service without passes, or another product, shows nothing and sends nothing', async () => {
    const t = setup({ passes: read({ kind: 'unavailable' }) });
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
    native.fake.productMatches.mockReturnValue(false);
    t.update({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('13-15: the open sync runs once, then the price is read once, then Buy', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'syncing' });
    expect(t.pass.busy).toBe(true);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen.mock.calls[0]![0]).toEqual({
      credential: cred(),
      view: enabled(),
      skipRemembered: true,
    });
    await answerSync({ result: result('done') });
    expect(t.pass.busy).toBe(false);
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: null });
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
    await givePrice('$9.99');
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    // The card's Reload brings a new object: no second sync, no second price read.
    t.update({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
  });

  it('a pass not purchasable now, or sales ended: no Buy, no price read, the sync still runs', async () => {
    const t = setup({ passes: read(enabled({ purchasable: false })) });
    await flush();
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: null });
    t.update({ passes: read(enabled({ sales: 'ended', purchasable: false })) });
    await flush();
    expect(t.state).toEqual({ kind: 'ready', salesEnded: true, price: null });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });
});

describe('the price is read at most once per pass state', () => {
  it('no price: the store line, never read again on its own, once more after Reload', async () => {
    vi.useFakeTimers();
    const t = await openReady(enabled(), null);
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
    act(() => vi.advanceTimersByTime(60 * 60_000));
    t.update({});
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledTimes(2);
    await givePrice('$9.99');
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    act(() => vi.advanceTimersByTime(60 * 60_000));
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledTimes(2);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('Try again on the store line reads the price once more and sends nothing', async () => {
    vi.useFakeTimers();
    const t = await openReady(enabled(), null);
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
    act(() => t.pass.retry());
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledTimes(2);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    await givePrice(null);
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
    // Failed again: still never read on its own.
    act(() => vi.advanceTimersByTime(60 * 60_000));
    t.update({});
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledTimes(2);
    act(() => t.pass.retry());
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledTimes(3);
    await givePrice('$9.99');
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('Try again on a stop row sends, and a failed price is read again after it', async () => {
    const t = await openReady(enabled(), null);
    act(() => {
      native.raise('applying');
    });
    act(() => {
      native.finish(cred(), result('storeUnavailable'));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
    act(() => t.pass.retry());
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(native.fake.syncOnOpen.mock.calls[1]![0]).toMatchObject({ skipRemembered: false });
    await answerSync({ result: result('done') });
    expect(native.fake.getPassPrice).toHaveBeenCalledTimes(2);
    await givePrice('$9.99');
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });
});

describe('a purchase', () => {
  it('a double press starts one purchase; no Buy while the flight exists', async () => {
    const t = await openReady();
    act(() => t.pass.openConfirm());
    act(() => {
      t.pass.buy();
      t.pass.buy();
    });
    await flush();
    expect(native.fake.prepareAndBuy).toHaveBeenCalledOnce();
    expect(native.fake.prepareAndBuy.mock.calls[0]![0]).toEqual({
      credential: cred(),
      view: enabled(),
    });
    expect(t.state).toEqual({ kind: 'checking' });
    act(() => {
      native.store.flight!.phase = 'purchasing';
      native.notify();
    });
    expect(t.state).toEqual({ kind: 'purchasing', price: '$9.99' });
    act(() => t.pass.openConfirm());
    act(() => t.pass.buy());
    expect(native.fake.prepareAndBuy).toHaveBeenCalledOnce();
    // A fresh pass state does not bring Buy back while the flight exists.
    t.update({ passes: null });
    expect(t.state).toEqual({ kind: 'purchasing', price: '$9.99' });
    t.update({ passes: failed('internal_error') });
    expect(t.state).toEqual({ kind: 'purchasing', price: '$9.99' });
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'purchasing', price: '$9.99' });
  });

  it('its outcome with a body: handed once with a re-read, refreshing, then ready', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    // The listener and the promise both saw it: applied once.
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'refreshing' });
    t.update({ passes: null });
    expect(t.state).toEqual({ kind: 'refreshing' });
    t.update({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('the re-read is owed before the body is handed (a fresh view during the call ends it)', async () => {
    const t = await openReady();
    t.calls.onOwnerAnswer.mockImplementation(() => {
      t.update({ passes: read(enabled()) });
      return Promise.resolve(true);
    });
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it.each<[string, Result, object]>([
    ['done', result('done', { refresh: true }), { kind: 'loading' }],
    ['notApplied', result('notApplied', { refresh: true }), { kind: 'notApplied' }],
    ['pendingStore', result('pendingStore', { refresh: true }), { kind: 'pendingStore' }],
    [
      'applyFailed',
      result('applyFailed', { refresh: true, code: 'internal_error', unapplied: true }),
      { kind: 'applyFailed', code: 'internal_error', unapplied: true },
    ],
    [
      'unsupported',
      result('unsupported', { refresh: true, saved: true }),
      { kind: 'unsupported', saved: true },
    ],
  ])('a re-read owed without a body (%s): the owner reloaded once', async (_c, r, shown) => {
    vi.useFakeTimers();
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), r);
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.state).toEqual(shown);
    // A reload that never brings a view: nothing more happens on its own.
    act(() => vi.advanceTimersByTime(60 * 60_000));
    t.update({});
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.state).toEqual(shown);
    if (r.kind === 'done') {
      // Only the reloaded view gives Buy back.
      t.update({ passes: null });
      expect(t.state).toEqual({ kind: 'loading' });
      t.update({ passes: read(enabled()) });
      expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    }
  });

  it('a stop with a body and a refresh: the body first, and no Buy after Retry until a fresh view', async () => {
    const t = await openReady();
    let handedBeforeStop = false;
    t.calls.onOwnerAnswer.mockImplementation(() => {
      handedBeforeStop = t.state.kind !== 'notApplied';
      return Promise.resolve(true);
    });
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('notApplied', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    expect(handedBeforeStop).toBe(true);
    expect(t.state).toEqual({ kind: 'notApplied' });
    act(() => t.pass.retry());
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(native.fake.syncOnOpen.mock.calls[1]![0]).toMatchObject({ skipRemembered: false });
    expect(t.state).toEqual({ kind: 'syncing' });
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'refreshing' });
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('a refused key: told to the screen with the purchase kept, nothing handed, no reload', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('unauthorized', { saved: true, refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onRefusedKey).toHaveBeenCalledOnce();
    expect(t.calls.onRefusedKey).toHaveBeenCalledWith(KEY, true);
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
  });

  it('the stored key changed: one owner reload, nothing else, never again on its own', async () => {
    vi.useFakeTimers();
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('credentialChanged', { refresh: true, space: null }));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'loading' });
    act(() => vi.advanceTimersByTime(60 * 60_000));
    t.update({});
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('a body the screen could not save: one owner reload, loading, no stop row', async () => {
    const t = await openReady();
    t.calls.onOwnerAnswer.mockRejectedValue(new Error('owner_state_not_saved'));
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('notApplied', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it('the choice: Buy for this space only with a fresh view whose sales are open', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: true, refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
    act(() => t.pass.buyHere());
    expect(native.fake.continueAfterChoice).not.toHaveBeenCalled();
    t.update({ passes: read(enabled({ sales: 'ended', purchasable: false })) });
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: true });
    act(() => t.pass.buyHere());
    expect(native.fake.continueAfterChoice).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'checking' });
  });

  it('the choice: no Buy for this space when the fresh view is open but not purchasable', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: true, refresh: true, space: SPACE }));
    });
    await flush();
    t.update({ passes: read(enabled({ purchasable: false })) });
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
    act(() => t.pass.buyHere());
    expect(native.fake.continueAfterChoice).not.toHaveBeenCalled();
  });

  it('cancelling a choice that owes a re-read: refreshing, then ready', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: true, refresh: true, space: SPACE }));
    });
    await flush();
    act(() => t.pass.cancelChoice());
    expect(native.fake.dropChoice).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'refreshing' });
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });
});

describe('an owed owner reload that does not happen', () => {
  it.each<[string, Result, object]>([
    ['done', result('done', { refresh: true }), { kind: 'refreshing' }],
    ['notApplied', result('notApplied', { refresh: true }), { kind: 'notApplied' }],
  ])('without a body (%s): the section reads the pass state itself, once', async (_c, r, shown) => {
    vi.useFakeTimers();
    const t = await openReady();
    t.calls.onReloadOwner.mockResolvedValue(false);
    await startBuy(t);
    act(() => {
      native.finish(cred(), r);
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    expect(t.state).toEqual(shown);
    act(() => vi.advanceTimersByTime(60 * 60_000));
    t.update({});
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    if (r.kind === 'done') {
      t.update({ passes: null });
      expect(t.state).toEqual({ kind: 'refreshing' });
      t.update({ passes: read(enabled()) });
      expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    }
  });

  it('a body the screen refused for another reason: one owner reload, the stop row kept', async () => {
    const t = await openReady();
    t.calls.onOwnerAnswer.mockRejectedValue(new Error('unreachable'));
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('notApplied', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'notApplied' });
  });

  it('a body refused for another reason and a reload that could not run: one re-read', async () => {
    const t = await openReady();
    t.calls.onOwnerAnswer.mockRejectedValue(new Error('unreachable'));
    t.calls.onReloadOwner.mockResolvedValue(false);
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'refreshing' });
  });

  it.each<[string, Result, Error | null]>([
    ['the stored key changed', result('credentialChanged', { refresh: true }), null],
    [
      'the body was not saved',
      result('notApplied', { refresh: true, space: SPACE }),
      new Error('owner_state_not_saved'),
    ],
  ])('%s: no re-read even when the reload could not run', async (_c, r, rejection) => {
    const t = await openReady();
    if (rejection) t.calls.onOwnerAnswer.mockRejectedValue(rejection);
    t.calls.onReloadOwner.mockResolvedValue(false);
    await startBuy(t);
    act(() => {
      native.finish(cred(), r);
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'loading' });
  });
});

describe('a stop row stays until a later run, a key change or Cancel', () => {
  it.each<[string, Result, object]>([
    [
      'applyFailed',
      result('applyFailed', { code: 'internal_error', unapplied: true }),
      { kind: 'applyFailed', code: 'internal_error', unapplied: true },
    ],
    ['notApplied', result('notApplied'), { kind: 'notApplied' }],
    ['pendingStore', result('pendingStore'), { kind: 'pendingStore' }],
    ['storeUnavailable', result('storeUnavailable'), { kind: 'storeUnavailable' }],
  ])('%s: a new pass state for the same key keeps it', async (_c, r, shown) => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), r);
    });
    await flush();
    expect(t.state).toEqual(shown);
    t.update({ passes: null });
    expect(t.state).toEqual(shown);
    t.update({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual(shown);
    t.update({ passes: failed('internal_error') });
    expect(t.state).toEqual(shown);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    t.update({ token: OTHER, passes: null });
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it.each<[string, Result, object]>([
    [
      'applyFailed',
      result('applyFailed', { code: 'internal_error', unapplied: true }),
      { kind: 'applyFailed', code: 'internal_error', unapplied: true },
    ],
    ['notApplied', result('notApplied'), { kind: 'notApplied' }],
    ['pendingStore', result('pendingStore'), { kind: 'pendingStore' }],
  ])('%s: a later run that ends done takes it away', async (_c, r, shown) => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), r);
    });
    await flush();
    expect(t.state).toEqual(shown);
    act(() => t.pass.retry());
    expect(t.state).toEqual({ kind: 'syncing' });
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('the choice: a new pass state keeps it, Cancel takes it away', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: false }));
    });
    await flush();
    const choice = { kind: 'choice', canBuyHere: false };
    expect(t.state).toEqual(choice);
    t.update({ passes: null });
    expect(t.state).toEqual(choice);
    t.update({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual(choice);
    act(() => t.pass.cancelChoice());
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });
});

describe('answers for another key are dropped whole', () => {
  const nothingCalled = (t: ReturnType<typeof setup>) => {
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.calls.onRefusedKey).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
  };

  it('(a) the key changes while a flight is unsettled: its outcome is dropped, the new key syncs once', async () => {
    const t = await openReady();
    await startBuy(t);
    t.update({ token: OTHER, passes: null });
    act(() => {
      native.finish(cred(), result('notApplied', { refresh: true, space: SPACE }));
    });
    await flush();
    nothingCalled(t);
    expect(t.state).toEqual({ kind: 'loading' });
    t.update({ passes: read(enabled(), OTHER) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(native.fake.syncOnOpen.mock.calls[1]![0]).toMatchObject({ credential: cred(OTHER) });
    t.update({ passes: read(enabled(), OTHER) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
  });

  it('a remounted hook observing a flight of another key', async () => {
    native.raise('applying');
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'checking' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    act(() => {
      native.finish(cred(OTHER), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    nothingCalled(t);
  });

  it('a sync for key A answering after the key became B', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ token: OTHER, passes: null });
    await answerSync({ result: result('notApplied', { refresh: true, space: SPACE }) }, 0);
    nothingCalled(t);
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it('a superseded sync of the same key hands its body and asks its re-read, but shows no stop', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ token: OTHER, passes: read(enabled(), OTHER) });
    await flush();
    t.update({ token: KEY, passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(3);
    await answerSync({ result: result('notApplied', { refresh: true, space: SPACE }) }, 0);
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    expect(t.state).toEqual({ kind: 'syncing' });
    await answerSync({ result: result('done') }, 2);
    expect(t.state).toEqual({ kind: 'refreshing' });
    // The answer for the other key, late, is not used at all.
    await answerSync(
      { result: result('notApplied', { space: SPACE }), credential: cred(OTHER) },
      1,
    );
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'refreshing' });
  });
});

describe('each outcome is applied once', () => {
  it('a sync answer carrying a flight the listener already applied is dropped', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: { kind: 'pendingStore' } });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    const flightId = native.store.flight!.id;
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    await answerSync({
      result: result('done', { refresh: true, space: SPACE }),
      flightId,
      outcomeSeq: native.store.outcome!.seq,
    });
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('a sync answer that cleared the flight first, then the listener: still once', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    const flightId = native.store.flight!.id;
    native.store.flight = null;
    const outcomeSeq = native.record(
      flightId,
      cred(),
      result('done', { refresh: true, space: SPACE }),
    );
    await answerSync({
      result: result('done', { refresh: true, space: SPACE }),
      flightId,
      outcomeSeq,
    });
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'refreshing' });
  });

  it('an observed flight ending done without a refresh still owes a re-read', async () => {
    native.raise('applying');
    const t = setup({ passes: read(enabled()) });
    await flush();
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'loading' });
    t.update({ passes: read(enabled()) });
    await flush();
    // The mount had not synced this key: it does so now, once.
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('purchase outcome unknown: the sync’s stop row or the pending row, never loading, never Buy', async () => {
    const pending = { kind: 'purchaseUnknown', line: { kind: 'pendingStore' } };
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual(pending);
    await answerSync({ result: result('notApplied') });
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: { kind: 'notApplied' } });
    act(() => t.pass.retry());
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(t.state).toEqual(pending);
    await answerSync({ result: result('done') });
    expect(t.state).toEqual(pending);
    // Try again on the pending row sends as on any stop row.
    act(() => t.pass.retry());
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(3);
    expect(native.fake.syncOnOpen.mock.calls[2]![0]).toMatchObject({ skipRemembered: false });
    expect(native.fake.prepareAndBuy).not.toHaveBeenCalled();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('results in either order: the newest stop shows, each applied once', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('pendingStore'));
    });
    await flush();
    act(() => t.pass.retry());
    await answerSync({ result: result('notApplied') });
    expect(t.state).toEqual({ kind: 'notApplied' });
    act(() => native.notify());
    await flush();
    expect(t.state).toEqual({ kind: 'notApplied' });
  });

  it('answers that arrive while the space is not shown are applied once it shows again', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ ready: false });
    await answerSync({ result: result('notApplied', { space: SPACE }) });
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({ ready: true });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, false);
    expect(t.state).toEqual({ kind: 'notApplied' });
  });

  /** A held mark whose sync read ended the flight with `first`; returns the flight id. */
  async function endedByRead(first: Result) {
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    const flightId = native.store.flight!.id;
    native.store.flight = null;
    const outcomeSeq = native.record(flightId, cred(), first);
    await answerSync({ result: first, flightId, outcomeSeq });
    act(() => native.notify());
    await flush();
    return { t, flightId };
  }

  it('a flight ended by a read: its late outcome is applied once', async () => {
    const { t, flightId } = await endedByRead(result('pendingStore'));
    expect(t.state).toEqual({ kind: 'pendingStore' });
    act(() => native.settleLate(flightId, cred(), result('notApplied', { space: SPACE })));
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, false);
    expect(t.state).toEqual({ kind: 'notApplied' });
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('a late outcome done hands its body and its re-read, and leaves the stop row', async () => {
    const { t, flightId } = await endedByRead(result('pendingStore'));
    act(() => native.settleLate(flightId, cred(), result('done', { refresh: true, space: SPACE })));
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    expect(t.state).toEqual({ kind: 'pendingStore' });
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('a late outcome reaches a screen opened after the read ended the flight', async () => {
    const t = await openReady();
    act(() => native.settleLate(7, cred(), result('done', { refresh: true, space: SPACE })));
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('a refused key is told at once, even while the space is not shown', async () => {
    const t = await openReady();
    await startBuy(t);
    t.update({ ready: false });
    act(() => {
      native.finish(cred(), result('unauthorized', { saved: true }));
    });
    await flush();
    expect(t.calls.onRefusedKey).toHaveBeenCalledOnce();
    expect(t.calls.onRefusedKey).toHaveBeenCalledWith(KEY, true);
    t.update({ ready: true });
    await flush();
    expect(t.calls.onRefusedKey).toHaveBeenCalledOnce();
  });

  it('a superseded sync held while the space was hidden still shows no stop', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ token: OTHER, passes: read(enabled(), OTHER) });
    await flush();
    t.update({ token: KEY, passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') }, 2);
    await givePrice('$9.99');
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    t.update({ ready: false });
    await answerSync({ result: result('notApplied', { space: SPACE }) }, 0);
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    t.update({ ready: true });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, false);
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('an unchanged 200 on open hands its body without a re-read', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done', { space: SPACE }) });
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, false);
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
  });
});

describe('a new key starts clean', () => {
  it('a stop row belongs to its key: the new key shows no stop', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('notApplied') });
    expect(t.state).toEqual({ kind: 'notApplied' });
    t.update({ token: OTHER, passes: null });
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it('the old key’s view never lets the new key’s choice offer Buy here', async () => {
    const t = await openReady();
    // The pass state on screen is still the old key's.
    t.update({ token: OTHER });
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(OTHER), result('choice', { canBuyHere: true }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
    act(() => t.pass.buyHere());
    expect(native.fake.continueAfterChoice).not.toHaveBeenCalled();
  });

  it('a 404 from a send hides the section for its key only', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('unavailable') });
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({ token: OTHER, passes: null });
    expect(t.state).toEqual({ kind: 'loading' });
  });
});

describe('a 404 from a send hides the section until the next pass state', () => {
  it('nothing shows and nothing is read while it is hidden', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('unavailable') });
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({});
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('a later stop row stays hidden too', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('unavailable') });
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('notApplied'));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
  });

  it('the screen’s next pass state brings the section back', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('unavailable'));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });
});

describe('a new pass state', () => {
  it('one without passes takes away the view Buy here needs', async () => {
    const t = await openReady();
    t.update({ passes: read({ kind: 'unavailable' }) });
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: true }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
  });

  it('closes the confirmation card: Buy must be pressed again', async () => {
    const t = await openReady();
    act(() => t.pass.openConfirm());
    expect(t.state).toEqual({ kind: 'confirming', price: '$9.99' });
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('a failed read does not end an owed re-read; only a view does', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'refreshing' });
    t.update({ passes: failed('internal_error') });
    expect(t.state).toEqual({ kind: 'loadFailed', code: 'internal_error' });
    t.update({ passes: null });
    expect(t.state).toEqual({ kind: 'refreshing' });
  });
});

describe('how one answer is applied', () => {
  it('a superseded sync that answers after the newest one: its body counts, its stop does not', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ token: OTHER, passes: read(enabled(), OTHER) });
    await flush();
    t.update({ token: KEY, passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(3);
    await answerSync({ result: result('done') }, 2);
    await answerSync({ result: result('notApplied', { refresh: true, space: SPACE }) }, 0);
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    expect(t.state).toEqual({ kind: 'refreshing' });
  });

  it('a key change while the body is being saved drops the answer’s stop', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    let release!: () => void;
    t.calls.onOwnerAnswer.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve(true);
        }),
    );
    await answerSync({ result: result('notApplied', { space: SPACE }) });
    t.update({ token: OTHER, passes: null });
    act(() => release());
    await flush();
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it('a later done ends the stop row shown before it', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('notApplied') });
    expect(t.state).toEqual({ kind: 'notApplied' });
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('done', { space: SPACE }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'refreshing' });
  });

  it('a choice the flow says cannot be bought here never offers Buy here', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: false }));
    });
    await flush();
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
    act(() => t.pass.buyHere());
    expect(native.fake.continueAfterChoice).not.toHaveBeenCalled();
  });

  it('a refused key with no purchase kept is told as such', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('unauthorized', { saved: false }));
    });
    await flush();
    expect(t.calls.onRefusedKey).toHaveBeenCalledOnce();
    expect(t.calls.onRefusedKey).toHaveBeenCalledWith(KEY, false);
  });

  it('a refused key leaves no stop row for when the same key comes back', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('notApplied') });
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('unauthorized', { saved: false }));
    });
    await flush();
    t.update({ ready: false });
    t.update({ ready: true, passes: null });
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it('after the stored key changed, the next fresh view sends that key once more', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('credentialChanged', { refresh: true }));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(t.state).toEqual({ kind: 'syncing' });
  });

  it('a send that ends storeUnavailable leaves the store line', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('storeUnavailable') });
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
  });

  it('under an unknown purchase outcome, the unsupported-server line is still shown', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('unsupported', { saved: true }) });
    expect(t.state).toEqual({
      kind: 'purchaseUnknown',
      line: { kind: 'unsupported', saved: true },
    });
  });
});

describe('sends', () => {
  it('a double press of Try again sends once', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('notApplied') });
    act(() => {
      t.pass.retry();
      t.pass.retry();
    });
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
  });

  it('a send that fails never leaves the section syncing or busy', async () => {
    native.fake.syncOnOpen.mockImplementationOnce(() => Promise.reject(new Error('offline')));
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.pass.busy).toBe(false);
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: null });
  });

  it('no send for another product, even while a purchase outcome is unknown', async () => {
    native.fake.productMatches.mockReturnValue(false);
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: { kind: 'pendingStore' } });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('the open sync comes before an owed re-read', async () => {
    native.raise('applying');
    const t = setup({ passes: read(enabled()) });
    await flush();
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'syncing' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('Retry after a failed read: the re-read, then the open sync once more on the fresh view', async () => {
    const t = await openReady();
    t.update({ passes: failed('internal_error') });
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
  });
});

describe('whose flight it is', () => {
  /** Opens, buys, and reaches a choice that may be bought here on a fresh view. */
  async function choiceHere() {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: true, refresh: true, space: SPACE }));
    });
    await flush();
    t.update({ passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: true });
    return t;
  }

  it('the own purchase owes a re-read only when its result says so', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { space: SPACE }));
    });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, false);
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('Buy here is the own purchase too: no re-read unless its result says so', async () => {
    const t = await choiceHere();
    act(() => t.pass.buyHere());
    act(() => {
      native.finish(cred(), result('done', { space: SPACE }));
    });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenLastCalledWith(KEY, SPACE, false);
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
  });

  it('after Buy here, a body that cannot be saved shows loading, not the old choice', async () => {
    const t = await choiceHere();
    t.calls.onOwnerAnswer.mockRejectedValue(new Error('owner_state_not_saved'));
    act(() => t.pass.buyHere());
    act(() => {
      native.finish(cred(), result('notApplied', { space: SPACE }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'loading' });
  });

  it('a flight raised and finished inside one call is still applied', async () => {
    const t = await choiceHere();
    native.fake.continueAfterChoice.mockImplementationOnce(() => {
      native.raise('reading');
      native.finish(cred(), result('credentialChanged'));
      return Promise.resolve(null);
    });
    act(() => t.pass.buyHere());
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
  });

  it('an outcome recorded before this mount is not applied again', async () => {
    native.raise('reading');
    native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
  });

  it('no Buy here while an owner reload is owed', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.calls.onOwnerAnswer.mockRejectedValueOnce(new Error('owner_state_not_saved'));
    await answerSync({ result: result('notApplied', { space: SPACE }) });
    expect(t.state).toEqual({ kind: 'loading' });
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('choice', { canBuyHere: true }));
    });
    await flush();
    expect(t.state).toEqual({ kind: 'choice', canBuyHere: false });
  });
});

describe('answers held while the space is not shown', () => {
  it('each is applied once', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ ready: false });
    await answerSync({ result: result('notApplied', { space: SPACE }) });
    t.update({ ready: true });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    t.update({ ready: false });
    t.update({ ready: true });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('an observed done that arrived while hidden still owes the re-read', async () => {
    native.raise('applying');
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ ready: false });
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    t.update({ ready: true });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
  });

  it('they apply in arrival order, each finishing before the next: the newest stop shows', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ ready: false });
    act(() => {
      native.raise('reading');
    });
    // The first carries a body, so applying it waits for the screen.
    act(() => {
      native.finish(cred(), result('pendingStore', { space: SPACE }));
    });
    await flush();
    await answerSync({ result: result('notApplied') });
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({ ready: true });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'notApplied' });
  });
});

describe('the price and the confirmation', () => {
  it('a rerender does not ask the store again while a price read runs', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
    t.update({});
    t.update({});
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
  });

  it('a rejected price read is not asked again on a rerender: the store line', async () => {
    native.fake.getPassPrice.mockReset().mockRejectedValue(new Error('store'));
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
    t.update({});
    await flush();
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'storeUnavailable' });
  });

  it('the confirmation opens only from a shown Buy button', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: null });
    act(() => t.pass.openConfirm());
    await givePrice('$9.99');
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('Cancel closes the confirmation', async () => {
    const t = await openReady();
    act(() => t.pass.openConfirm());
    act(() => t.pass.cancelConfirm());
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('a purchase starts only from the confirmation card', async () => {
    const t = await openReady();
    act(() => t.pass.buy());
    await flush();
    expect(native.fake.prepareAndBuy).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('after a purchase, the card does not reopen without a press', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('notApplied'));
    });
    await flush();
    act(() => t.pass.retry());
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });
});

describe('mount and unmount', () => {
  it('a mount during a flight shows its phase, syncs nothing, offers no Buy', async () => {
    native.raise('consuming');
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'consuming' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('StrictMode: one load, one sync, and its result applied', async () => {
    // The mount effect runs twice here, as in a development build.
    const t = setup({ passes: read(enabled()) }, true);
    await flush();
    expect(loader.calls).toBe(1);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    await answerSync({ result: result('notApplied') });
    expect(t.state).toEqual({ kind: 'notApplied' });
    expect(native.listeners.size).toBe(1);
  });

  it('nothing repeats on its own', async () => {
    vi.useFakeTimers();
    const t = await openReady();
    act(() => vi.advanceTimersByTime(24 * 60 * 60_000));
    t.update({});
    t.update({});
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.getPassPrice).toHaveBeenCalledOnce();
    expect(native.fake.prepareAndBuy).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
  });

  it('unmount releases the listener, registers nothing, and changes no state later', async () => {
    const errors = vi.spyOn(console, 'error');
    const tracker = trackResources();
    try {
      const t = setup({ passes: read(enabled()) });
      await flush();
      expect(native.listeners.size).toBe(1);
      t.hook.unmount();
      expect(native.listeners.size).toBe(0);
      await answerSync({ result: result('notApplied', { refresh: true, space: SPACE }) });
      act(() => native.raise('applying'));
      act(() => {
        native.finish(cred(), result('done', { refresh: true, space: SPACE }));
      });
      await flush();
      expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
      expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
      expect(errors).not.toHaveBeenCalled();
      tracker.assertReleased();
    } finally {
      tracker.restore();
    }
  });
});

describe('the purchase’s outcome turns unknown on time', () => {
  const PURCHASING = { kind: 'purchasing', price: '$9.99' };
  const PENDING = { kind: 'purchaseUnknown', line: { kind: 'pendingStore' } };
  const UNKNOWN_IN = 10 * 60_000;

  /** Buys and lets the sheet call leave the store queue: the flow now tells `unknownAt`. */
  async function sheetOpen() {
    vi.useFakeTimers();
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.store.flight!.phase = 'purchasing';
      native.store.flight!.unknownAt = Date.now() + UNKNOWN_IN;
      native.notify();
    });
    expect(t.state).toEqual(PURCHASING);
    return t;
  }
  const counts = (t: ReturnType<typeof setup>) => [
    native.fake.syncOnOpen.mock.calls.length,
    native.fake.getPassPrice.mock.calls.length,
    native.fake.prepareAndBuy.mock.calls.length,
    native.fake.lastFlightOutcome.mock.calls.length,
    t.calls.onOwnerAnswer.mock.calls.length,
    t.calls.onReread.mock.calls.length,
    t.calls.onReloadOwner.mock.calls.length,
    t.calls.onRefusedKey.mock.calls.length,
  ];

  it('the pending row with Try again appears by itself; nothing is sent or read for it', async () => {
    const t = await sheetOpen();
    const before = counts(t);
    act(() => vi.advanceTimersByTime(UNKNOWN_IN - 1));
    expect(t.state).toEqual(PURCHASING);
    act(() => vi.advanceTimersByTime(1_000));
    expect(t.state).toEqual(PENDING);
    expect(counts(t)).toEqual(before);
    // It redraws once: no timer is left behind for this flight.
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no timer before the sheet call has left the store queue', async () => {
    vi.useFakeTimers();
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.store.flight!.phase = 'purchasing';
      native.notify();
    });
    expect(t.state).toEqual(PURCHASING);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('the timer goes when the flight ends', async () => {
    const t = await sheetOpen();
    expect(vi.getTimerCount()).toBe(1);
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(vi.getTimerCount()).toBe(0);
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });

  it('the timer goes on unmount, and nothing runs at its time', async () => {
    const errors = vi.spyOn(console, 'error');
    const t = await sheetOpen();
    expect(vi.getTimerCount()).toBe(1);
    const before = counts(t);
    t.hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
    act(() => vi.advanceTimersByTime(UNKNOWN_IN + 1_000));
    expect(counts(t)).toEqual(before);
    expect(errors).not.toHaveBeenCalled();
  });

  it('a wall clock behind the timer: the timer is armed once more, and the row appears on time', async () => {
    const t = await sheetOpen();
    const before = counts(t);
    // The device's clock steps back a second while the sheet is out.
    vi.setSystemTime(Date.now() - 1_000);
    act(() => vi.advanceTimersByTime(UNKNOWN_IN + 100));
    expect(t.state).toEqual(PURCHASING);
    expect(vi.getTimerCount()).toBe(1);
    act(() => vi.advanceTimersByTime(1_000));
    expect(t.state).toEqual(PENDING);
    expect(vi.getTimerCount()).toBe(0);
    expect(counts(t)).toEqual(before);
  });

  it('a wall clock far behind the timer: the delay stays within setTimeout’s limit, and nothing loops', async () => {
    const LIMIT = 2_147_483_647;
    vi.useFakeTimers();
    const t = await openReady();
    await startBuy(t);
    const armed = vi.spyOn(globalThis, 'setTimeout');
    act(() => {
      native.store.flight!.phase = 'purchasing';
      // The clock stepped back 40 days after the flow fixed its time.
      native.store.flight!.unknownAt = Date.now() + 40 * 24 * 60 * 60_000;
      native.notify();
    });
    expect(t.state).toEqual(PURCHASING);
    expect(armed).toHaveBeenCalledOnce();
    expect(armed.mock.calls[0]![1]).toBeLessThanOrEqual(LIMIT);
    const others = () =>
      Object.entries(native.fake)
        .filter(([name]) => name !== 'currentFlight')
        .map(([name, fn]) => [name, fn.mock.calls.length]);
    const before = others();
    act(() => vi.advanceTimersByTime(1_000));
    expect(armed).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(1);
    expect(others()).toEqual(before);
    expect(t.state).toEqual(PURCHASING);
  });

  it('the timer armed once more goes on unmount', async () => {
    const t = await sheetOpen();
    vi.setSystemTime(Date.now() - 1_000);
    act(() => vi.advanceTimersByTime(UNKNOWN_IN + 100));
    expect(vi.getTimerCount()).toBe(1);
    t.hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('the clock never starts a send', () => {
  const PENDING = { kind: 'purchaseUnknown', line: { kind: 'pendingStore' } };
  const UNKNOWN_IN = 10 * 60_000;
  /** Every call into the native module that reads the store or sends. */
  const storeCalls = () => [
    native.fake.syncOnOpen.mock.calls.length,
    native.fake.getPassPrice.mock.calls.length,
    native.fake.prepareAndBuy.mock.calls.length,
    native.fake.continueAfterChoice.mock.calls.length,
    native.fake.dropChoice.mock.calls.length,
    native.fake.lastFlightOutcome.mock.calls.length,
  ];

  /** Another screen's sheet is out when this one opens: its open send is held back. */
  async function openDuringSheet(token = KEY) {
    vi.useFakeTimers();
    native.raise('purchasing', false, Date.now() + UNKNOWN_IN);
    const t = setup({ token, passes: read(enabled(), token) });
    await flush();
    expect(t.state).toEqual({ kind: 'purchasing', price: null });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    return t;
  }
  async function turnUnknown(t: ReturnType<typeof setup>) {
    act(() => vi.advanceTimersByTime(UNKNOWN_IN + 1_000));
    await flush();
    expect(t.state).toEqual(PENDING);
  }

  it('the redraw that shows the pending row starts no send and no read', async () => {
    const t = await openDuringSheet();
    const before = storeCalls();
    await turnUnknown(t);
    expect(storeCalls()).toEqual(before);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    // Nor does any later render while the flight lasts.
    t.update({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual(PENDING);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('Try again on that row sends once; the flight’s end adds no second send', async () => {
    const t = await openDuringSheet();
    await turnUnknown(t);
    act(() => t.pass.retry());
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.syncs[0]!.input.skipRemembered).toBe(false);
    await answerSync({ result: result('pendingStore') });
    act(() => {
      native.finish(cred(), result('done', { space: SPACE }));
    });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'refreshing' });
  });

  it('with no Try again, the held-back open send runs when the flight ends', async () => {
    const t = await openDuringSheet();
    await turnUnknown(t);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    act(() => {
      native.finish(cred(), result('done', { space: SPACE }));
    });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.syncs[0]!.input.skipRemembered).toBe(true);
    expect(t.state).toEqual({ kind: 'syncing' });
  });

  it('with no enabled pass state yet, Try again on that row is followed by the send once the pass state comes', async () => {
    vi.useFakeTimers();
    native.raise('purchasing', false, Date.now() + UNKNOWN_IN);
    const t = setup({ passes: failed('internal_error') });
    await flush();
    expect(t.state).toEqual({ kind: 'purchasing', price: null });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    const before = storeCalls();
    await turnUnknown(t);
    // The timer's redraw starts nothing.
    expect(storeCalls()).toEqual(before);
    expect(t.calls.onReread).not.toHaveBeenCalled();
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen.mock.calls[0]![0]).toMatchObject({ skipRemembered: false });
  });

  it('a screen opened when the outcome is already unknown sends at open, once', async () => {
    vi.useFakeTimers();
    native.raise('purchasing', false, Date.now() - 1);
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual(PENDING);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
    await answerSync({ result: result('pendingStore') });
    act(() => {
      native.finish(cred(), result('done', { space: SPACE }));
    });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('a key change starts clean: each key first seen with the outcome unknown sends at open', async () => {
    const t = await openDuringSheet();
    await turnUnknown(t);
    t.update({ token: OTHER, passes: read(enabled(), OTHER) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.syncs[0]!.input.credential).toEqual(cred(OTHER));
    await answerSync({ credential: cred(OTHER), result: result('pendingStore') });
    t.update({ token: KEY, passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(native.syncs[1]!.input.credential).toEqual(cred());
  });
});

describe('Try again always does something', () => {
  it('with no enabled view known: the stop goes, the pass state is read once, the send skips nothing', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: null });
    await flush();
    const pending = { kind: 'purchaseUnknown', line: { kind: 'pendingStore' } };
    expect(t.state).toEqual(pending);
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen.mock.calls[0]![0]).toMatchObject({ skipRemembered: false });
    // Used by that one send: the next send for this key skips what is remembered again.
    await answerSync({ result: result('credentialChanged', { refresh: true }) });
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(native.fake.syncOnOpen.mock.calls[1]![0]).toMatchObject({ skipRemembered: true });
  });

  it('a stop row over a view without passes: Try again reads the pass state once', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('notApplied'));
    });
    await flush();
    t.update({ passes: read({ kind: 'disabled' } as unknown as PassesView) });
    expect(t.state).toEqual({ kind: 'notApplied' });
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    // Nothing shows for a service without passes.
    expect(t.state).toEqual({ kind: 'hidden' });
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
  });

  it('a key change drops the one send that skips nothing', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: null });
    await flush();
    act(() => t.pass.retry());
    expect(t.calls.onReread).toHaveBeenCalledOnce();
    t.update({ token: OTHER });
    t.update({ token: KEY, passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.syncOnOpen.mock.calls[0]![0]).toMatchObject({ skipRemembered: true });
  });
});

describe('a sync’s answer is applied before the section stops being busy', () => {
  it('no Buy shows while its body is being saved; the stop row follows', async () => {
    const t = await openReady();
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('notApplied'));
    });
    await flush();
    let release!: (accepted: boolean) => void;
    t.calls.onOwnerAnswer.mockImplementation(
      () => new Promise<boolean>((resolve) => (release = resolve)),
    );
    act(() => t.pass.retry());
    await answerSync({ result: result('notApplied', { space: SPACE }) });
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'syncing' });
    expect(t.pass.busy).toBe(true);
    await act(async () => release(true));
    await flush();
    expect(t.state).toEqual({ kind: 'notApplied' });
    expect(t.pass.busy).toBe(false);
  });

  it('an answer held while the space is hidden still ends the busy section', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.pass.busy).toBe(true);
    t.update({ ready: false });
    await answerSync({ result: result('notApplied') });
    expect(t.pass.busy).toBe(false);
  });

  it('an answer for a key no longer shown still ends the busy section', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    t.update({ token: OTHER, passes: null });
    expect(t.pass.busy).toBe(true);
    await answerSync({ result: result('notApplied') });
    expect(t.pass.busy).toBe(false);
  });
});

describe('a stop row closes the confirmation', () => {
  it.each<[string, Result, (t: ReturnType<typeof setup>) => void]>([
    ['a line', result('notApplied'), () => undefined],
    ['the choice', result('choice', { canBuyHere: false }), (t) => t.pass.cancelChoice()],
  ])('%s: once it goes, Buy must be pressed again', async (_c, r, leave) => {
    const t = await openReady();
    act(() => t.pass.openConfirm());
    expect(t.state).toEqual({ kind: 'confirming', price: '$9.99' });
    // Another screen's purchase of this key ends with a stop.
    act(() => {
      native.raise('applying');
    });
    act(() => {
      native.finish(cred(), r);
    });
    await flush();
    if (r.kind === 'notApplied') {
      act(() => t.pass.retry());
      await answerSync({ result: result('done') });
    } else {
      act(() => leave(t));
    }
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
  });
});

describe('the fallback pass read after an owed reload', () => {
  /** A purchase that owes a fresh owner state without a body, with the reload held. */
  async function owedReload() {
    const t = await openReady();
    let settle!: (accepted: boolean) => void;
    t.calls.onReloadOwner.mockImplementation(
      () => new Promise<boolean>((resolve) => (settle = resolve)),
    );
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { refresh: true }));
    });
    await flush();
    expect(t.calls.onReloadOwner).toHaveBeenCalledOnce();
    return {
      t,
      settle: async (accepted: boolean) => {
        await act(async () => settle(accepted));
        await flush();
      },
    };
  }

  it('happens once when the reload fails while the section still waits', async () => {
    const { t, settle } = await owedReload();
    await settle(false);
    expect(t.calls.onReread).toHaveBeenCalledOnce();
  });

  it('not once a pass state for the key has arrived meanwhile', async () => {
    const { t, settle } = await owedReload();
    t.update({ passes: read(enabled()) });
    await settle(false);
    expect(t.calls.onReread).not.toHaveBeenCalled();
  });

  it('not after a key change', async () => {
    const { t, settle } = await owedReload();
    t.update({ token: OTHER, passes: null });
    await settle(false);
    expect(t.calls.onReread).not.toHaveBeenCalled();
  });

  it('not once the space is no longer shown (a refused key)', async () => {
    const { t, settle } = await owedReload();
    t.update({ ready: false });
    await settle(false);
    expect(t.calls.onReread).not.toHaveBeenCalled();
  });
});

describe('refusals and rejections at the edges', () => {
  it('a refusal earned with another key while hidden is held, and told if that key shows again', async () => {
    const t = await openReady();
    t.update({ ready: false });
    act(() => native.settleLate(7, cred(OTHER), result('unauthorized', { saved: true })));
    await flush();
    expect(t.calls.onRefusedKey).not.toHaveBeenCalled();
    t.update({ token: OTHER, passes: null, ready: true });
    await flush();
    expect(t.calls.onRefusedKey).toHaveBeenCalledOnce();
    expect(t.calls.onRefusedKey).toHaveBeenCalledWith(OTHER, true);
  });

  it('a body rejected after unmount starts no reload', async () => {
    const t = await openReady();
    let reject!: (e: Error) => void;
    t.calls.onOwnerAnswer.mockImplementation(
      () => new Promise<boolean>((_resolve, fail) => (reject = fail)),
    );
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    t.hook.unmount();
    await act(async () => reject(new Error('storage write failed')));
    await flush();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
  });
});
