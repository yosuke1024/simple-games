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
type Answer = { credential: Credential; result: Result; flightId?: number };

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
  type Flight = { id: number; kind: 'purchase'; phase: string; outcomeUnknown: boolean };
  const listeners = new Set<() => void>();
  const store = {
    flight: null as Flight | null,
    outcome: null as null | { flightId: number; credential: unknown; result: unknown },
    nextId: 0,
    buys: [] as ((answer: unknown) => void)[],
  };
  const syncs: {
    input: { credential: unknown; skipRemembered: boolean };
    resolve: (a: unknown) => void;
  }[] = [];
  const prices: ((value: string | null) => void)[] = [];
  const notify = () => [...listeners].forEach((listener) => listener());
  const raise = (phase = 'reading', outcomeUnknown = false) => {
    store.flight = { id: ++store.nextId, kind: 'purchase', phase, outcomeUnknown };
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
    fake.currentFlight
      .mockReset()
      .mockImplementation(() => (store.flight ? { ...store.flight } : null));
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
    store.outcome = { flightId, credential, result };
    notify();
    for (const resolve of store.buys) resolve({ credential, result });
    store.buys = [];
    return flightId;
  };
  reset();
  return { fake, listeners, store, syncs, prices, notify, raise, finish, reset };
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
    onReloadOwner: vi.fn<ManagedPassInput['onReloadOwner']>(),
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
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: null });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    const flightId = native.store.flight!.id;
    act(() => {
      native.finish(cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    await answerSync({ result: result('done', { refresh: true, space: SPACE }), flightId });
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('a sync answer that cleared the flight first, then the listener: still once', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    const flightId = native.store.flight!.id;
    native.store.flight = null;
    native.store.outcome = {
      flightId,
      credential: cred(),
      result: result('done', { refresh: true, space: SPACE }),
    };
    await answerSync({ result: result('done', { refresh: true, space: SPACE }), flightId });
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

  it('purchase outcome unknown: the sync’s stop row or nothing, never loading, never Buy', async () => {
    native.raise('purchasing', true);
    const t = setup({ passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: null });
    await answerSync({ result: result('pendingStore') });
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: { kind: 'pendingStore' } });
    act(() => t.pass.retry());
    expect(native.fake.syncOnOpen).toHaveBeenCalledTimes(2);
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: null });
    await answerSync({ result: result('done') });
    expect(t.state).toEqual({ kind: 'purchaseUnknown', line: null });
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

  it('an unchanged 200 on open hands its body without a re-read', async () => {
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done', { space: SPACE }) });
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, false);
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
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
