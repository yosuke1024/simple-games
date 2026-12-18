/**
 * The pass section's state machine (docs/architecture/managed-clubs.md §9 「パスの API」).
 * The native purchase code is a fake handed over by the mocked loader: its sends are
 * held until a test answers them, and its flight mark is a small store the test drives.
 * What is pinned: the order of the rows, one sync per key and mount, no Buy while a
 * flight, a stop, an owed re-read or an owner reload exists, answers for another key
 * dropped whole, one reload for an answer without a body, nothing repeated on its own,
 * and everything released on unmount.
 */
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { Activity, useLayoutEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { trackResources } from '@/test/lifecycle';
import type { OwnerSpace } from '../api/managed';
import type { PassesView } from '../pass/passesApi';
import {
  useManagedPass,
  type ManagedPass,
  type ManagedPassInput,
  type PassRead,
} from './useManagedPass';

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

/**
 * The fake native module: held sends, a held price, and a flight store. "Check earlier
 * purchases" is added only by `withRecover()`, so the other tests run against a module
 * without that capability.
 */
const native = vi.hoisted(() => {
  type Flight = {
    id: number;
    kind: 'purchase' | 'recover';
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
    recoverOutcome: null as null | { flightId: number; seq: number; stop: unknown },
    /** Origins that answered in a Club API version the app does not know. */
    refused: new Set<string>(),
  };
  /** Each recoverFromStore that started: its input and the end of its promise. */
  const recovers: {
    input: {
      origin: string;
      excludeBinding: string | null;
      replaceConfirmed: boolean;
      resume: boolean;
    };
    resolve: (stop: unknown) => void;
  }[] = [];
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
  const recoverFake = {
    recoverFromStore: vi.fn(),
    lastRecoverOutcome: vi.fn(),
    versionRefused: vi.fn(),
  };
  /** Raises a recover mark as the flow does (synchronously, with a notify); returns its id. */
  const raiseRecover = () => {
    store.flight = {
      id: ++store.nextId,
      kind: 'recover',
      phase: 'recovering',
      outcomeUnknown: false,
      unknownAt: null,
    };
    notify();
    return store.flight.id;
  };
  /** Gives the fake module the recover capability. */
  const withRecover = () => {
    Object.assign(fake, recoverFake);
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
    store.recoverOutcome = null;
    store.refused.clear();
    recovers.length = 0;
    syncs.length = 0;
    prices.length = 0;
    const loose = fake as Record<string, unknown>;
    delete loose.recoverFromStore;
    delete loose.lastRecoverOutcome;
    delete loose.versionRefused;
    recoverFake.recoverFromStore
      .mockReset()
      .mockImplementation((input: (typeof recovers)[number]['input']) => {
        if (store.flight) return null;
        raiseRecover();
        return new Promise((resolve) => recovers.push({ input, resolve }));
      });
    recoverFake.lastRecoverOutcome.mockReset().mockImplementation(() => store.recoverOutcome);
    recoverFake.versionRefused
      .mockReset()
      .mockImplementation((origin: string) => store.refused.has(origin));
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
  /**
   * Ends the recover mark with `stop`, as the flow does: an unknown version is noted for
   * the origin first, then the mark goes, the outcome is recorded under the same count as
   * a purchase's, and the listeners hear it.
   */
  const endRecover = (
    stop: { kind: string; [k: string]: unknown },
    origin = 'https://managed.example.com',
  ) => {
    const flightId = store.flight!.id;
    if (stop.kind === 'unsupported') store.refused.add(origin);
    store.flight = null;
    store.recoverOutcome = { flightId, seq: ++store.outcomes, stop };
    notify();
    for (const { resolve } of recovers.splice(0)) resolve(stop);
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
    recovers,
    recoverFake,
    raiseRecover,
    endRecover,
    withRecover,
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

/**
 * `useAlongside`, when given, runs inside the test component's render right after the
 * hook, with what the hook returned in that render: a probe of each render, or a hook of
 * the test's own.
 */
function setup(
  initial: Partial<ManagedPassInput> = {},
  reactStrictMode = false,
  useAlongside?: (pass: ManagedPass) => void,
) {
  const calls = {
    onOwnerAnswer: vi.fn<ManagedPassInput['onOwnerAnswer']>(() => Promise.resolve(true)),
    onReread: vi.fn<ManagedPassInput['onReread']>(),
    onReloadOwner: vi.fn<ManagedPassInput['onReloadOwner']>(() => Promise.resolve(true)),
    onRefusedKey: vi.fn<ManagedPassInput['onRefusedKey']>(),
    onRecovered: vi.fn<ManagedPassInput['onRecovered']>(),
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
    rejected: false,
    // A space with a club: not a place that offers the earlier purchase check.
    clubCount: 1,
    screenBusy: false,
    onRecovered: (v) => calls.onRecovered(v),
    ...initial,
  };
  const hook = renderHook(
    (p: ManagedPassInput) => {
      const pass = useManagedPass(p);
      useAlongside?.(pass);
      return pass;
    },
    {
      initialProps: props,
      reactStrictMode,
    },
  );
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

  it('the flight listener is released on unmount while a recover runs, and the redraw timer is never armed for a recover', async () => {
    // Fake timers first, so the tracker wraps them and its restore leaves them in place.
    vi.useFakeTimers();
    const errors = vi.spyOn(console, 'error');
    const tracker = trackResources();
    try {
      native.withRecover();
      const t = setup({ token: null, ready: false, passes: null, clubCount: null });
      await flush();
      act(() => t.pass.openRecover());
      act(() => t.pass.startRecover());
      await flush();
      expect(t.pass.recover).toEqual({ kind: 'recovering' });
      // The recover's outcome is never unknown: nothing waits on the clock for it.
      expect(vi.getTimerCount()).toBe(0);
      act(() => vi.advanceTimersByTime(24 * 60 * 60_000));
      expect(t.pass.recover).toEqual({ kind: 'recovering' });
      expect(native.listeners.size).toBe(1);
      t.hook.unmount();
      expect(native.listeners.size).toBe(0);
      act(() => {
        native.endRecover({ kind: 'recovered', ownerToken: OTHER });
      });
      await flush();
      expect(t.calls.onRecovered).not.toHaveBeenCalled();
      expect(native.recoverFake.recoverFromStore).toHaveBeenCalledOnce();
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

/*
 * "Check earlier purchases" (managed-clubs.md §9 「鍵をなくしたとき」). The fake module gets
 * the capability from `withRecover()`; its recover holds the flight mark until the test
 * ends it with a stop, as the flow does.
 */
const KEYLESS: Partial<ManagedPassInput> = {
  token: null,
  ready: false,
  passes: null,
  clubCount: null,
  rejected: false,
};
const REFUSED: Partial<ManagedPassInput> = {
  token: KEY,
  ready: false,
  passes: null,
  clubCount: null,
  rejected: true,
};
const RECOVERED_KEY = 'c'.repeat(64);
const ENTRY = { kind: 'entry' };
const NONE = { kind: 'none' };
const RECOVERING = { kind: 'recovering' };
type Stop = { kind: string; [k: string]: unknown };
const lineOf = (line: Stop, retry: boolean, entry: boolean) => ({
  kind: 'line',
  line,
  retry,
  entry,
});
const recoverCalls = () => native.recoverFake.recoverFromStore.mock.calls.length;
const lastRecoverInput = () => native.recoverFake.recoverFromStore.mock.lastCall?.[0] as unknown;

/** A screen with the capability: no key, a refused key, or anything else given. */
async function recoverScreen(initial: Partial<ManagedPassInput> = KEYLESS) {
  native.withRecover();
  const t = setup(initial);
  await flush();
  return t;
}
/** A space with no club whose pass state was read with its key; the open send answered. */
async function emptySpace(
  view = enabled(),
  answer: Result = result('done'),
  extra: Partial<ManagedPassInput> = {},
) {
  const t = await recoverScreen({ ready: true, clubCount: 0, passes: read(view), ...extra });
  await answerSync({ result: answer });
  if (answer.kind === 'done' && view.purchasable && view.sales === 'open') await givePrice('$9.99');
  return t;
}
/** Opens the confirmation and presses its action button. */
async function press(t: ReturnType<typeof setup>) {
  act(() => t.pass.openRecover());
  act(() => t.pass.startRecover());
  await flush();
}
async function endRecover(stop: Stop) {
  act(() => {
    native.endRecover(stop);
  });
  await flush();
}
/** A fresh mount for the next case of a table: the previous one is gone. */
function fresh() {
  cleanup();
  native.reset();
}
/** A recover another screen started: its mark is up before this screen opens. */
function recoverElsewhere() {
  native.withRecover();
  act(() => {
    native.raiseRecover();
  });
}

describe('where the earlier purchase check is offered', () => {
  it('a key-less screen that finished loading', async () => {
    const t = await recoverScreen({ ...KEYLESS, screenBusy: true });
    expect(t.pass.recover).toEqual(NONE);
    t.update({ screenBusy: false });
    expect(t.pass.recover).toEqual(ENTRY);
    expect(t.state).toEqual({ kind: 'hidden' });
  });

  it('a refused key, also with an unfinished Trial', async () => {
    const t = await recoverScreen(REFUSED);
    expect(t.pass.recover).toEqual(ENTRY);
    // An unfinished Trial whose key was refused: the screen shows the same inputs, and a
    // pass state read earlier with that key does not take the entry away.
    t.update({ passes: read(enabled()) });
    expect(t.pass.recover).toEqual(ENTRY);
  });

  it('a space with no club, its pass state read with this key: Trial, lapsed Trial, Basic, lapsed Basic', async () => {
    const owners: OwnerSpace['owner'][] = [
      { id: 'o_one', plan: 'trial', validUntil: '2027-01-01T00:00:00.000Z', status: 'active' },
      { id: 'o_one', plan: 'trial', validUntil: '2026-01-01T00:00:00.000Z', status: 'expired' },
      { id: 'o_one', plan: 'basic', validUntil: '2027-12-16T00:00:00.000Z', status: 'active' },
      { id: 'o_one', plan: 'basic', validUntil: '2026-01-01T00:00:00.000Z', status: 'expired' },
    ];
    for (const o of owners) {
      fresh();
      const t = await emptySpace(enabled({ owner: o }));
      expect(t.pass.recover).toEqual(ENTRY);
    }
  });

  it('the choice and the notApplied row with no club', async () => {
    const t = await emptySpace(enabled(), result('choice', { canBuyHere: true }));
    expect(t.state.kind).toBe('choice');
    expect(t.pass.recover).toEqual(ENTRY);
    fresh();
    const u = await emptySpace(enabled(), result('notApplied'));
    expect(u.state).toEqual({ kind: 'notApplied' });
    expect(u.pass.recover).toEqual(ENTRY);
  });
});

describe('where it is not offered', () => {
  it('while the screen loads or runs an action (screenBusy)', async () => {
    const t = await recoverScreen(KEYLESS);
    expect(t.pass.recover).toEqual(ENTRY);
    t.update({ screenBusy: true });
    expect(t.pass.recover).toEqual(NONE);
    expect(t.pass.recoverBusy).toBe(true);
    fresh();
    const u = await emptySpace();
    expect(u.pass.recover).toEqual(ENTRY);
    u.update({ screenBusy: true });
    expect(u.pass.recover).toEqual(NONE);
  });

  it('a stored key whose space is not shown yet (no 401)', async () => {
    const t = await recoverScreen({ token: KEY, ready: false, passes: null, clubCount: null });
    expect(t.pass.recover).toEqual(NONE);
  });

  it('an unfinished Trial whose key was not refused', async () => {
    // The screen shows the Trial's card: a key, no space, no refusal.
    const t = await recoverScreen({
      token: KEY,
      ready: false,
      rejected: false,
      passes: null,
      clubCount: null,
    });
    expect(t.pass.recover).toEqual(NONE);
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
  });

  it('a space with a club', async () => {
    const t = await emptySpace(enabled(), result('done'), { clubCount: 1 });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    expect(t.pass.recover).toEqual(NONE);
    t.update({ clubCount: 3 });
    expect(t.pass.recover).toEqual(NONE);
  });

  it('a pass state that failed, is unavailable, belongs to another key, or names another product', async () => {
    const t = await recoverScreen({ ready: true, clubCount: 0, passes: failed('internal_error') });
    expect(t.pass.recover).toEqual(NONE);
    t.update({ passes: read({ kind: 'unavailable' }) });
    expect(t.pass.recover).toEqual(NONE);
    t.update({ passes: read(enabled(), OTHER) });
    expect(t.pass.recover).toEqual(NONE);
    native.fake.productMatches.mockReturnValue(false);
    t.update({ passes: read(enabled({ products: { ios: 'x', android: 'y' } })) });
    expect(t.pass.recover).toEqual(NONE);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('a section hidden by a send’s 404, and a section showing the version line', async () => {
    const t = await emptySpace(enabled(), result('unavailable'));
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(t.pass.recover).toEqual(NONE);
    fresh();
    const u = await emptySpace(enabled(), result('unsupported', { saved: false }));
    expect(u.state).toEqual({ kind: 'unsupported', saved: false });
    expect(u.pass.recover).toEqual(NONE);
  });

  it('once the origin answered in an unknown version, in every place (key-less, refused, space)', async () => {
    native.store.refused.add(ORIGIN);
    const t = await recoverScreen(KEYLESS);
    expect(t.pass.recover).toEqual(NONE);
    t.update(REFUSED);
    expect(t.pass.recover).toEqual(NONE);
    fresh();
    native.store.refused.add(ORIGIN);
    const u = await emptySpace();
    expect(u.pass.recover).toEqual(NONE);
    // Another origin is not affected.
    fresh();
    native.store.refused.add('https://other.example.com');
    const v = await recoverScreen(KEYLESS);
    expect(v.pass.recover).toEqual(ENTRY);
  });

  it('while the open send runs', async () => {
    const t = await recoverScreen({ ready: true, clubCount: 0, passes: read(enabled()) });
    expect(t.state).toEqual({ kind: 'syncing' });
    expect(t.pass.recover).toEqual(NONE);
    await answerSync({ result: result('done') });
    expect(t.pass.recover).toEqual(ENTRY);
  });

  it('not even in the render where the pass state first lands, before the open send has started', async () => {
    // Each render's section state and entry, read inside that render: a look after the
    // effects ran would miss a render whose send had not started yet.
    const renders: { state: string; recover: string }[] = [];
    native.withRecover();
    setup({ ready: true, clubCount: 0, passes: read(enabled()) }, false, (pass) => {
      renders.push({ state: pass.state.kind, recover: pass.recover.kind });
    });
    await flush();
    await answerSync({ result: result('done') });
    expect(renders.some((r) => r.state === 'syncing')).toBe(true);
    expect(renders.filter((r) => r.state === 'syncing' && r.recover === 'entry')).toEqual([]);
    expect(renders[renders.length - 1]!.recover).toBe('entry');
  });

  it('while a purchase flight is up, and while a recover flight is up', async () => {
    const t = await recoverScreen(KEYLESS);
    act(() => {
      native.raise('reading');
    });
    expect(t.pass.recover).toEqual(NONE);
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(t.pass.recover).toEqual(ENTRY);
    act(() => {
      native.raiseRecover();
    });
    expect(t.pass.recover).toEqual(RECOVERING);
    fresh();
    const u = await emptySpace();
    await startBuy(u);
    expect(u.pass.recover).toEqual(NONE);
  });

  it('in the Web build, before the native code loads, and with a native module that has no recoverFromStore', async () => {
    vi.stubEnv('MODE', 'web');
    native.withRecover();
    const t = setup(KEYLESS);
    await flush();
    expect(t.pass.recover).toEqual(NONE);
    act(() => t.pass.openRecover());
    act(() => t.pass.startRecover());
    expect(loader.calls).toBe(0);
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
    fresh();
    vi.stubEnv('MODE', 'production');
    native.withRecover();
    const u = setup(KEYLESS);
    expect(u.pass.recover).toEqual(NONE);
    await flush();
    expect(u.pass.recover).toEqual(ENTRY);
    fresh();
    // No withRecover(): the module as it is without the capability.
    const v = setup(KEYLESS);
    await flush();
    expect(v.pass.recover).toEqual(NONE);
    act(() => v.pass.openRecover());
    expect(v.pass.recover).toEqual(NONE);
    fresh();
    const w = setup({ ready: true, clubCount: 0, passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    expect(w.pass.recover).toEqual(NONE);
  });

  it('while the confirmation is shown', async () => {
    const t = await recoverScreen(KEYLESS);
    act(() => t.pass.openRecover());
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: false });
  });
});

describe('the place and the screen are checked at the press', () => {
  it('a club created while the confirmation is open: the confirmation goes and the press sends nothing', async () => {
    const t = await emptySpace();
    act(() => t.pass.openRecover());
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: true });
    const drawn = t.pass;
    t.update({ clubCount: 1 });
    expect(t.pass.recover).toEqual(NONE);
    act(() => drawn.startRecover());
    await flush();
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
    // Gone for good: it does not come back over a later space.
    t.update({ clubCount: 0 });
    expect(t.pass.recover).toEqual(ENTRY);
  });

  it('a club created while a temporary line is shown: the line goes, and Try again pressed on the old render sends nothing', async () => {
    const t = await emptySpace();
    await press(t);
    await endRecover({ kind: 'temporary', code: 'rate_limited' });
    expect(t.pass.recover).toEqual(
      lineOf({ kind: 'temporary', code: 'rate_limited' }, true, false),
    );
    const drawn = t.pass;
    t.update({ clubCount: 1 });
    expect(t.pass.recover).toEqual(NONE);
    act(() => drawn.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(1);
    t.update({ clubCount: 0 });
    expect(t.pass.recover).toEqual(ENTRY);
  });

  it('a key typed and accepted while the line is shown: the line and the confirmation go', async () => {
    const t = await recoverScreen(KEYLESS);
    await press(t);
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    t.update({ token: KEY, ready: true, clubCount: 0, passes: read(enabled()) });
    expect(t.pass.recover).toEqual(NONE);
    await answerSync({ result: result('done') });
    expect(t.pass.recover).toEqual(ENTRY);
    fresh();
    const u = await recoverScreen(KEYLESS);
    act(() => u.pass.openRecover());
    expect(u.pass.recover).toEqual({ kind: 'confirming', replace: false });
    u.update({ token: KEY, ready: true, clubCount: 0, passes: read(enabled()) });
    await answerSync({ result: result('done') });
    expect(u.pass.recover).toEqual(ENTRY);
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
  });

  it('Issue a new key pressed while the screen runs an action (screenBusy: a Create, a key save or a Reload in flight) sends nothing; the confirmation stays', async () => {
    for (const place of ['keyless', 'space'] as const) {
      fresh();
      const t = place === 'keyless' ? await recoverScreen(KEYLESS) : await emptySpace();
      const replace = place === 'space';
      act(() => t.pass.openRecover());
      t.update({ screenBusy: true });
      expect(t.pass.recover).toEqual({ kind: 'confirming', replace });
      expect(t.pass.recoverBusy).toBe(true);
      act(() => t.pass.startRecover());
      await flush();
      expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
      t.update({ screenBusy: false });
      expect(t.pass.recover).toEqual({ kind: 'confirming', replace });
      expect(t.pass.recoverBusy).toBe(false);
      act(() => t.pass.startRecover());
      await flush();
      expect(recoverCalls()).toBe(1);
    }
  });

  it('Try again pressed while the screen runs an action sends nothing; the line stays', async () => {
    const t = await recoverScreen(KEYLESS);
    await press(t);
    await endRecover({ kind: 'temporary', code: 'unreachable' });
    const line = lineOf({ kind: 'temporary', code: 'unreachable' }, true, false);
    t.update({ screenBusy: true });
    expect(t.pass.recover).toEqual(line);
    act(() => t.pass.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(1);
    expect(t.pass.recover).toEqual(line);
    t.update({ screenBusy: false });
    act(() => t.pass.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(2);
  });

  it('a send’s 404 applied after the confirmation was drawn: Issue a new key pressed before the next draw sends nothing', async () => {
    const t = await emptySpace(enabled(), result('notApplied'));
    act(() => t.pass.openRecover());
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: true });
    // The section's Try again sends while the confirmation shows.
    act(() => t.pass.retry());
    expect(native.syncs).toHaveLength(2);
    const drawn = t.pass;
    await act(async () => {
      native.syncs[1]!.resolve({ credential: cred(), result: result('unavailable') });
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
      // The answer hid the section; the press comes before the screen has drawn that.
      drawn.startRecover();
    });
    await flush();
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(t.pass.recover).toEqual(NONE);
  });

  it('a send’s 404 applied after a line with Try again was drawn: its Try again pressed before the next draw sends nothing, and the line goes', async () => {
    const t = await emptySpace(enabled(), result('notApplied'));
    await press(t);
    await endRecover({ kind: 'temporary', code: 'unreachable' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'temporary', code: 'unreachable' }, true, false));
    // The section's Try again sends while the line shows.
    act(() => t.pass.retry());
    expect(native.syncs).toHaveLength(2);
    const drawn = t.pass;
    await act(async () => {
      native.syncs[1]!.resolve({ credential: cred(), result: result('unavailable') });
      for (let i = 0; i < 20; i += 1) await Promise.resolve();
      // The answer hid the section; the press comes before the screen has drawn that.
      drawn.retryRecover();
    });
    await flush();
    expect(recoverCalls()).toBe(1);
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(t.pass.recover).toEqual(NONE);
  });
});

describe('the confirmation and the press', () => {
  it('the confirmation says the key will be replaced only when the screen has a key (refused and pending included)', async () => {
    const t = await recoverScreen(KEYLESS);
    act(() => t.pass.openRecover());
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: false });
    fresh();
    // A refused key, also one an unfinished Trial left: stored until replaced.
    const u = await recoverScreen(REFUSED);
    act(() => u.pass.openRecover());
    expect(u.pass.recover).toEqual({ kind: 'confirming', replace: true });
    fresh();
    const v = await emptySpace();
    act(() => v.pass.openRecover());
    expect(v.pass.recover).toEqual({ kind: 'confirming', replace: true });
  });

  it('nothing is read or sent until the action button is pressed', async () => {
    const t = await recoverScreen(KEYLESS);
    act(() => t.pass.openRecover());
    act(() => t.pass.cancelRecover());
    act(() => t.pass.openRecover());
    await flush();
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
    expect(native.fake.prepareAndBuy).not.toHaveBeenCalled();
    act(() => t.pass.startRecover());
    await flush();
    expect(recoverCalls()).toBe(1);
    expect(lastRecoverInput()).toEqual({
      origin: ORIGIN,
      excludeBinding: null,
      replaceConfirmed: false,
      resume: false,
    });
  });

  it('the press hands the binding only for a space shown with a key that was not refused', async () => {
    const t = await emptySpace();
    await press(t);
    expect(lastRecoverInput()).toEqual({
      origin: ORIGIN,
      excludeBinding: BINDING,
      replaceConfirmed: true,
      resume: false,
    });
    fresh();
    // A refused key with a pass state read before the refusal: nothing is skipped.
    const u = await recoverScreen({ ...REFUSED, passes: read(enabled()) });
    await press(u);
    expect(lastRecoverInput()).toEqual({
      origin: ORIGIN,
      excludeBinding: null,
      replaceConfirmed: true,
      resume: false,
    });
    fresh();
    const v = await recoverScreen(KEYLESS);
    await press(v);
    expect(lastRecoverInput()).toEqual({
      origin: ORIGIN,
      excludeBinding: null,
      replaceConfirmed: false,
      resume: false,
    });
  });

  it('Cancel goes back to the choice, the notApplied row or the entry and keeps the choice; from the entry under a line, the line does not come back and the general entry shows', async () => {
    const t = await emptySpace(enabled(), result('choice', { canBuyHere: true }));
    const choice = t.state;
    act(() => t.pass.openRecover());
    act(() => t.pass.cancelRecover());
    expect(t.state).toEqual(choice);
    expect(t.pass.recover).toEqual(ENTRY);
    expect(native.fake.dropChoice).not.toHaveBeenCalled();
    fresh();
    const u = await emptySpace(enabled(), result('notApplied'));
    act(() => u.pass.openRecover());
    act(() => u.pass.cancelRecover());
    expect(u.state).toEqual({ kind: 'notApplied' });
    expect(u.pass.recover).toEqual(ENTRY);
    fresh();
    const v = await recoverScreen(KEYLESS);
    act(() => v.pass.openRecover());
    act(() => v.pass.cancelRecover());
    expect(v.pass.recover).toEqual(ENTRY);
    await press(v);
    await endRecover({ kind: 'notFound' });
    expect(v.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    act(() => v.pass.openRecover());
    expect(v.pass.recover).toEqual({ kind: 'confirming', replace: false });
    act(() => v.pass.cancelRecover());
    expect(v.pass.recover).toEqual(ENTRY);
  });

  it('a double press starts one recover', async () => {
    const t = await recoverScreen(KEYLESS);
    act(() => t.pass.openRecover());
    act(() => {
      t.pass.startRecover();
      t.pass.startRecover();
    });
    act(() => t.pass.startRecover());
    await flush();
    expect(recoverCalls()).toBe(1);
    expect(t.pass.recover).toEqual(RECOVERING);
  });

  it('the press drops the choice only when the recover started, and keeps the notApplied stop: after a line without Try again, the notApplied row with Check and Try again shows and no Buy', async () => {
    const t = await emptySpace(enabled(), result('choice', { canBuyHere: true }));
    act(() => t.pass.openRecover());
    // Another flight took the mark first: nothing started.
    native.recoverFake.recoverFromStore.mockReturnValueOnce(null);
    act(() => t.pass.startRecover());
    await flush();
    expect(native.fake.dropChoice).not.toHaveBeenCalled();
    expect(t.state.kind).toBe('choice');
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: true });
    act(() => t.pass.startRecover());
    await flush();
    expect(native.fake.dropChoice).toHaveBeenCalledOnce();
    expect(t.state).toEqual(RECOVERING);
    fresh();
    const u = await emptySpace(enabled(), result('notApplied'));
    await press(u);
    expect(native.fake.dropChoice).not.toHaveBeenCalled();
    await endRecover({ kind: 'notFound' });
    expect(u.state).toEqual({ kind: 'notApplied' });
    expect(u.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('Try again on a recover line closes the purchase confirmation opened under it: it does not come back when that recover ends', async () => {
    const t = await emptySpace();
    await press(t);
    await endRecover({ kind: 'temporary', code: 'unreachable' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'temporary', code: 'unreachable' }, true, false));
    act(() => t.pass.openConfirm());
    expect(t.state).toEqual({ kind: 'confirming', price: '$9.99' });
    act(() => t.pass.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(2);
    expect(t.state).toEqual(RECOVERING);
    await endRecover({ kind: 'notFound' });
    expect(t.state).toEqual({ kind: 'ready', salesEnded: false, price: '$9.99' });
    expect(native.fake.prepareAndBuy).not.toHaveBeenCalled();
  });

  it('no entry under the purchase confirmation; a purchase flight drops the recover line and confirmation', async () => {
    const t = await emptySpace();
    expect(t.pass.recover).toEqual(ENTRY);
    act(() => t.pass.openConfirm());
    expect(t.state).toEqual({ kind: 'confirming', price: '$9.99' });
    expect(t.pass.recover).toEqual(NONE);
    act(() => t.pass.openRecover());
    expect(t.pass.recover).toEqual(NONE);
    act(() => t.pass.cancelConfirm());
    expect(t.pass.recover).toEqual(ENTRY);
    // A purchase (another screen's) while the recover confirmation is open.
    act(() => t.pass.openRecover());
    act(() => {
      native.raise('reading');
    });
    expect(t.pass.recover).toEqual(NONE);
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(t.pass.recover).toEqual(ENTRY);
    // And while a recover line shows.
    await press(t);
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    act(() => {
      native.raise('reading');
    });
    expect(t.pass.recover).toEqual(NONE);
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(t.pass.recover).toEqual(ENTRY);
  });
});

describe('a recover’s outcome', () => {
  it('each stop shows its line; recovered calls onRecovered once and shows no line', async () => {
    const cases: [Stop, boolean][] = [
      [{ kind: 'notFound' }, false],
      [{ kind: 'revoked' }, false],
      [{ kind: 'limited' }, false],
      [{ kind: 'proofStale' }, false],
      [{ kind: 'unavailable' }, false],
      [{ kind: 'pendingStore' }, true],
      [{ kind: 'temporary', code: 'rate_limited' }, true],
      [{ kind: 'temporary', code: 'unreachable' }, true],
    ];
    for (const [stop, retry] of cases) {
      fresh();
      const t = await recoverScreen(KEYLESS);
      await press(t);
      expect(t.pass.recover).toEqual(RECOVERING);
      await endRecover(stop);
      expect(t.pass.recover).toEqual(lineOf(stop, retry, !retry));
      expect(t.calls.onRecovered).not.toHaveBeenCalled();
    }
    fresh();
    const t = await recoverScreen(REFUSED);
    await press(t);
    await endRecover({ kind: 'recovered', ownerToken: RECOVERED_KEY });
    expect(t.calls.onRecovered).toHaveBeenCalledOnce();
    expect(t.calls.onRecovered).toHaveBeenCalledWith(RECOVERED_KEY);
    expect(t.pass.recover.kind).not.toBe('line');
    expect(t.pass.recover.kind).not.toBe('confirming');
  });

  it('notSaved changed shows nothing; notSaved failed shows the generic line with Try again', async () => {
    const t = await recoverScreen(KEYLESS);
    await press(t);
    await endRecover({ kind: 'notSaved', reason: 'changed' });
    expect(t.pass.recover).toEqual(ENTRY);
    await press(t);
    await endRecover({ kind: 'notSaved', reason: 'failed' });
    expect(t.pass.recover).toEqual(
      lineOf({ kind: 'temporary', code: 'internal_error' }, true, false),
    );
    expect(t.calls.onRecovered).not.toHaveBeenCalled();
  });

  it('replaceUnconfirmed reopens the confirmation with the replace sentence', async () => {
    const t = await recoverScreen(KEYLESS);
    act(() => t.pass.openRecover());
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: false });
    act(() => t.pass.startRecover());
    await flush();
    await endRecover({ kind: 'replaceUnconfirmed' });
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: true });
    act(() => t.pass.startRecover());
    await flush();
    expect(recoverCalls()).toBe(2);
    expect(lastRecoverInput()).toMatchObject({ replaceConfirmed: true, resume: false });
  });

  it('unsupported on a space shows the section’s version line and no Buy; on a key-less screen, the recover line', async () => {
    const t = await emptySpace();
    await press(t);
    await endRecover({ kind: 'unsupported' });
    expect(t.state).toEqual({ kind: 'unsupported', saved: false });
    expect(t.pass.recover).toEqual(NONE);
    fresh();
    const u = await recoverScreen(KEYLESS);
    await press(u);
    await endRecover({ kind: 'unsupported' });
    expect(u.pass.recover).toEqual(lineOf({ kind: 'unsupported' }, false, false));
  });

  it('an outcome is applied once, also across the purchase listener', async () => {
    const t = await recoverScreen(REFUSED);
    await press(t);
    await endRecover({ kind: 'recovered', ownerToken: RECOVERED_KEY });
    act(() => native.notify());
    act(() => native.notify());
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    expect(t.calls.onRecovered).toHaveBeenCalledOnce();
    // A line taken away by the owner does not come back with a later notify.
    await press(t);
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    act(() => t.pass.openRecover());
    act(() => t.pass.cancelRecover());
    expect(t.pass.recover).toEqual(ENTRY);
    act(() => native.notify());
    await flush();
    expect(t.pass.recover).toEqual(ENTRY);
  });

  it('a screen opened during the recover shows recovering, then the line; its Try again opens the confirmation', async () => {
    recoverElsewhere();
    const t = setup(KEYLESS);
    await flush();
    expect(t.pass.recover).toEqual(RECOVERING);
    await endRecover({ kind: 'temporary', code: 'internal_error' });
    expect(t.pass.recover).toEqual(
      lineOf({ kind: 'temporary', code: 'internal_error' }, true, false),
    );
    act(() => t.pass.retryRecover());
    await flush();
    expect(native.recoverFake.recoverFromStore).not.toHaveBeenCalled();
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: false });
    act(() => t.pass.startRecover());
    await flush();
    expect(lastRecoverInput()).toMatchObject({ resume: false });
  });

  it('the pressing screen’s Try again resumes; a screen that only saw the recover does not', async () => {
    const a = await recoverScreen(KEYLESS);
    const b = setup(KEYLESS);
    await flush();
    await press(a);
    expect(b.pass.recover).toEqual(RECOVERING);
    await endRecover({ kind: 'temporary', code: 'unreachable' });
    const line = lineOf({ kind: 'temporary', code: 'unreachable' }, true, false);
    expect(a.pass.recover).toEqual(line);
    expect(b.pass.recover).toEqual(line);
    act(() => b.pass.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(1);
    expect(b.pass.recover).toEqual({ kind: 'confirming', replace: false });
    act(() => a.pass.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(2);
    expect(lastRecoverInput()).toEqual({
      origin: ORIGIN,
      excludeBinding: null,
      replaceConfirmed: false,
      resume: true,
    });
  });

  it('Try again resumes only the check this screen pressed: a line from a check it only saw opens the confirmation, also after an earlier press of its own', async () => {
    const a = await recoverScreen(KEYLESS);
    const b = setup(KEYLESS);
    await flush();
    await press(a);
    await endRecover({ kind: 'notFound' });
    expect(a.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    await press(b);
    await endRecover({ kind: 'temporary', code: 'unreachable' });
    expect(a.pass.recover).toEqual(lineOf({ kind: 'temporary', code: 'unreachable' }, true, false));
    act(() => a.pass.retryRecover());
    await flush();
    expect(recoverCalls()).toBe(2);
    expect(a.pass.recover).toEqual({ kind: 'confirming', replace: false });
  });

  it('a check’s ending recorded before this screen was opened is never applied by it, also when a purchase ends later', async () => {
    native.withRecover();
    native.store.recoverOutcome = {
      flightId: 6,
      seq: ++native.store.outcomes,
      stop: { kind: 'recovered', ownerToken: RECOVERED_KEY },
    };
    const t = await openReady();
    expect(t.calls.onRecovered).not.toHaveBeenCalled();
    // A purchase ending runs the flight listener with no flight up.
    await startBuy(t);
    act(() => {
      native.finish(cred(), result('done'));
    });
    await flush();
    act(() => native.notify());
    await flush();
    expect(t.calls.onRecovered).not.toHaveBeenCalled();
  });

  it('native arrives before the screen’s key: the screen renders with token null and screenBusy true, the key comes later, and the outcome still shows its line', async () => {
    const t = await recoverScreen({ ...KEYLESS, screenBusy: true });
    expect(t.pass.recover).toEqual(NONE);
    // Another screen's recover: its mark is seen before this screen knows its key.
    act(() => {
      native.raiseRecover();
    });
    t.update({ token: KEY, ready: true, clubCount: 0, passes: read(enabled()), screenBusy: false });
    expect(t.state).toEqual(RECOVERING);
    expect(t.pass.recover).toEqual(RECOVERING);
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
  });

  it('a mark first seen before the key was known is recorded with the key once known; a screen that never knew its key while the mark was up shows no line', async () => {
    const t = await recoverScreen({ ...KEYLESS, screenBusy: true });
    act(() => {
      native.raiseRecover();
    });
    // The stored key was read: there is none.
    t.update({ screenBusy: false });
    await endRecover({ kind: 'revoked' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'revoked' }, false, true));
    fresh();
    const u = await recoverScreen({ ...KEYLESS, screenBusy: true });
    act(() => {
      native.raiseRecover();
    });
    await endRecover({ kind: 'revoked' });
    u.update({ screenBusy: false });
    expect(u.pass.recover).toEqual(ENTRY);
  });

  it('a purchase’s late settle recorded while a recover runs is applied once, after the recover mark is gone', async () => {
    const t = await emptySpace();
    let id = 0;
    act(() => {
      id = native.raise('reading');
    });
    // A read ended the purchase flight; its purchase call has not settled yet.
    act(() => {
      native.store.flight = null;
      native.record(id, cred(), result('pendingStore'));
      native.notify();
    });
    await flush();
    expect(t.state).toEqual({ kind: 'pendingStore' });
    expect(t.pass.recover).toEqual(ENTRY);
    await press(t);
    act(() => {
      native.settleLate(id, cred(), result('done', { refresh: true, space: SPACE }));
    });
    await flush();
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    await endRecover({ kind: 'notFound' });
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledWith(KEY, SPACE, true);
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
  });

  it('an outcome for a key the screen no longer shows is dropped, except recovered', async () => {
    const t = await recoverScreen(REFUSED);
    await press(t);
    // A key typed while the recover runs, refused as well: the same place, another key.
    t.update({ token: OTHER });
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(ENTRY);
    await press(t);
    t.update({ token: KEY });
    await endRecover({ kind: 'replaceUnconfirmed' });
    expect(t.pass.recover).toEqual(ENTRY);
    await press(t);
    t.update({ token: OTHER });
    await endRecover({ kind: 'recovered', ownerToken: RECOVERED_KEY });
    expect(t.calls.onRecovered).toHaveBeenCalledOnce();
    expect(t.calls.onRecovered).toHaveBeenCalledWith(RECOVERED_KEY);
  });

  it('the line goes with a key change and with a new pass state', async () => {
    const t = await recoverScreen(KEYLESS);
    await press(t);
    await endRecover({ kind: 'limited' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'limited' }, false, true));
    t.update(REFUSED);
    expect(t.pass.recover).toEqual(ENTRY);
    fresh();
    const u = await emptySpace();
    await press(u);
    await endRecover({ kind: 'temporary', code: 'rate_limited' });
    expect(u.pass.recover).toEqual(
      lineOf({ kind: 'temporary', code: 'rate_limited' }, true, false),
    );
    u.update({ passes: read(enabled()) });
    expect(u.pass.recover).toEqual(ENTRY);
  });
});

describe('the line and the entry', () => {
  it('a line without Try again (notFound, revoked, limited, proofStale, unavailable) keeps the entry under it; pressing it drops the line and opens the confirmation', async () => {
    const t = await recoverScreen(KEYLESS);
    for (const kind of ['notFound', 'revoked', 'limited', 'proofStale', 'unavailable']) {
      await press(t);
      await endRecover({ kind });
      expect(t.pass.recover).toEqual(lineOf({ kind }, false, true));
      act(() => t.pass.openRecover());
      expect(t.pass.recover).toEqual({ kind: 'confirming', replace: false });
      act(() => t.pass.cancelRecover());
      expect(t.pass.recover).toEqual(ENTRY);
    }
    expect(recoverCalls()).toBe(5);
  });

  it('a line with Try again (temporary, pendingStore) shows no entry', async () => {
    for (const stop of [{ kind: 'temporary', code: 'internal_error' }, { kind: 'pendingStore' }]) {
      fresh();
      const t = await recoverScreen(KEYLESS);
      await press(t);
      await endRecover(stop);
      const line = lineOf(stop, true, false);
      expect(t.pass.recover).toEqual(line);
      act(() => t.pass.openRecover());
      expect(t.pass.recover).toEqual(line);
    }
  });

  it('the version line shows no entry, and no place shows the entry afterwards', async () => {
    const t = await recoverScreen(KEYLESS);
    await press(t);
    await endRecover({ kind: 'unsupported' });
    const line = lineOf({ kind: 'unsupported' }, false, false);
    expect(t.pass.recover).toEqual(line);
    act(() => t.pass.openRecover());
    act(() => t.pass.retryRecover());
    await flush();
    expect(t.pass.recover).toEqual(line);
    expect(recoverCalls()).toBe(1);
    t.update(REFUSED);
    expect(t.pass.recover).toEqual(NONE);
    // The refusal is this launch's: other screens of the origin offer nothing either.
    const u = setup(KEYLESS);
    await flush();
    expect(u.pass.recover).toEqual(NONE);
    const v = setup({ ready: true, clubCount: 0, passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    expect(v.pass.recover).toEqual(NONE);
  });
});

describe('the held open send', () => {
  /** A space with no club opened while another screen's recover runs. */
  async function openedDuringRecover() {
    recoverElsewhere();
    const t = setup({ ready: true, clubCount: 0, passes: read(enabled()) });
    await flush();
    expect(t.state).toEqual(RECOVERING);
    expect(t.pass.recover).toEqual(RECOVERING);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    return t;
  }

  it('a screen opened during a recover that ended with a line does not send on open; the section shows no Buy', async () => {
    const t = await openedDuringRecover();
    await endRecover({ kind: 'notFound' });
    expect(t.state).toEqual({ kind: 'hidden' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    t.update({});
    await flush();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    expect(native.fake.getPassPrice).not.toHaveBeenCalled();
  });

  it('the same with a line that has Try again, for each stop a recover can end with (the stops its time limits end with included; no time limit runs here)', async () => {
    const stops: Stop[] = [
      { kind: 'temporary', code: 'unreachable' },
      { kind: 'temporary', code: 'internal_error' },
      { kind: 'temporary', code: 'rate_limited' },
      { kind: 'pendingStore' },
      { kind: 'notSaved', reason: 'failed' },
    ];
    for (const stop of stops) {
      fresh();
      const t = await openedDuringRecover();
      await endRecover(stop);
      expect(t.state).toEqual({ kind: 'hidden' });
      expect(t.pass.recover.kind).toBe('line');
      t.update({});
      await flush();
      expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
      expect(native.fake.getPassPrice).not.toHaveBeenCalled();
    }
  });

  it('a screen opened during a recover that ended without a line (notSaved changed, replaceUnconfirmed) sends on open once the mark is gone', async () => {
    for (const stop of [{ kind: 'notSaved', reason: 'changed' }, { kind: 'replaceUnconfirmed' }]) {
      fresh();
      const t = await openedDuringRecover();
      await endRecover(stop);
      expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
      expect(t.pass.recover).toEqual(NONE);
      await answerSync({ result: result('done') });
      expect(t.pass.recover).toEqual(ENTRY);
      t.update({});
      await flush();
      expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    }
  });

  it('once the held send has run, a later check of this screen that ends with a line leaves Buy in place', async () => {
    const t = await openedDuringRecover();
    await endRecover({ kind: 'notSaved', reason: 'changed' });
    await answerSync({ result: result('done') });
    await givePrice('$9.99');
    const ready = { kind: 'ready', salesEnded: false, price: '$9.99' };
    expect(t.state).toEqual(ready);
    await press(t);
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    expect(t.state).toEqual(ready);
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('after a line, a new pass state for this key (the card’s Reload) lets the held send run once', async () => {
    const t = await openedDuringRecover();
    await endRecover({ kind: 'notFound' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    t.update({});
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('after a line, a Try again whose recover ends without a line lets the held send run', async () => {
    const t = await openedDuringRecover();
    await endRecover({ kind: 'temporary', code: 'unreachable' });
    // This screen only saw that recover: Try again opens the confirmation first.
    act(() => t.pass.retryRecover());
    expect(t.pass.recover).toEqual({ kind: 'confirming', replace: true });
    act(() => t.pass.startRecover());
    await flush();
    expect(t.state).toEqual(RECOVERING);
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    await endRecover({ kind: 'notSaved', reason: 'changed' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });

  it('the held send stays held when the line was dropped for the screen’s key (the outcome decides by its kind)', async () => {
    recoverElsewhere();
    // The mark is first seen with no key known to be stored; the key comes while it is up.
    const t = setup(KEYLESS);
    await flush();
    t.update({ token: KEY, ready: true, clubCount: 0, passes: read(enabled()) });
    expect(t.state).toEqual(RECOVERING);
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(ENTRY);
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({});
    await flush();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  it('the held send stays held when the line goes because the place changed (a club created)', async () => {
    const t = await openedDuringRecover();
    await endRecover({ kind: 'notFound' });
    expect(t.pass.recover).toEqual(lineOf({ kind: 'notFound' }, false, true));
    t.update({ clubCount: 1 });
    expect(t.pass.recover).toEqual(NONE);
    expect(t.state).toEqual({ kind: 'hidden' });
    t.update({});
    await flush();
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
  });

  /**
   * A space with no club opened while another screen's recover runs, that recover ending
   * in the render where the native code first arrives: the test component's layout effect
   * (which runs before the hook's passive effects) ends it with `stop` and tells no
   * listener, so the hook finds no flight when it subscribes.
   */
  async function recoverEndsBeforeTheListener(stop: Stop) {
    recoverElsewhere();
    let ended = false;
    const t = setup({ ready: true, clubCount: 0, passes: read(enabled()) }, false, (pass) => {
      useLayoutEffect(() => {
        if (ended || pass.state.kind !== 'recovering') return;
        ended = true;
        const flightId = native.store.flight!.id;
        native.store.flight = null;
        native.store.recoverOutcome = { flightId, seq: ++native.store.outcomes, stop };
      });
    });
    await flush();
    expect(ended).toBe(true);
    return t;
  }

  it('a recover that ends before the screen listens, with a line: the open send stays held and the line shows', async () => {
    for (const stop of [
      { kind: 'temporary', code: 'unreachable' },
      { kind: 'notFound' },
    ] as Stop[]) {
      fresh();
      const t = await recoverEndsBeforeTheListener(stop);
      expect(t.pass.recover.kind).toBe('line');
      expect(t.state).toEqual({ kind: 'hidden' });
      t.update({});
      await flush();
      expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
      expect(native.fake.getPassPrice).not.toHaveBeenCalled();
    }
    fresh();
    const t = await recoverEndsBeforeTheListener({ kind: 'temporary', code: 'rate_limited' });
    expect(t.pass.recover).toEqual(
      lineOf({ kind: 'temporary', code: 'rate_limited' }, true, false),
    );
  });

  it('a recover that ends before the screen listens, without a line: the held send runs as when the ending was heard', async () => {
    const t = await recoverEndsBeforeTheListener({ kind: 'notSaved', reason: 'changed' });
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    expect(t.state).toEqual({ kind: 'syncing' });
    await answerSync({ result: result('done') });
    expect(t.pass.recover).toEqual(ENTRY);
  });

  it('the screen’s own first pass read landing after the recover ended with a line lets the held send run', async () => {
    recoverElsewhere();
    // The space shows; its pass state is still being read.
    const t = setup({ ready: true, clubCount: 0, passes: null });
    await flush();
    expect(t.state).toEqual(RECOVERING);
    await endRecover({ kind: 'notFound' });
    expect(native.fake.syncOnOpen).not.toHaveBeenCalled();
    t.update({ passes: read(enabled()) });
    await flush();
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
  });
});

describe('a flight that ends after the render that saw it and before the screen listens', () => {
  const UNKNOWN_IN = 10 * 60_000;

  /**
   * Mounts with `initial`; in the render where the native code first arrives and `sees`
   * holds, the test component's layout effect (which runs before the hook's passive
   * effects) calls `end`, which ends the flight without telling any listener. The hook
   * then finds no flight when it subscribes. Renders are counted.
   */
  async function endsUnheard(
    initial: Partial<ManagedPassInput>,
    sees: (pass: ManagedPass) => boolean,
    end: () => void,
    reactStrictMode = false,
  ) {
    let ended = false;
    let renders = 0;
    const t = setup(initial, reactStrictMode, (pass) => {
      renders += 1;
      useLayoutEffect(() => {
        if (ended || !sees(pass)) return;
        ended = true;
        end();
      });
    });
    await flush();
    expect(ended).toBe(true);
    return { t, renders: () => renders };
  }
  /** Ends the recover mark with `stop` and records it, as the flow does, but tells no one. */
  const recoverEnds = (stop: Stop) => () => {
    const flightId = native.store.flight!.id;
    native.store.flight = null;
    native.store.recoverOutcome = { flightId, seq: ++native.store.outcomes, stop };
  };
  const recovering = (pass: ManagedPass) => pass.recover.kind === 'recovering';

  it('a key-less or refused screen: a recover ending with the saved key calls onRecovered once, and the check is no longer shown running', async () => {
    for (const [initial, strict] of [
      [KEYLESS, false],
      [REFUSED, false],
      [KEYLESS, true],
    ] as [Partial<ManagedPassInput>, boolean][]) {
      fresh();
      recoverElsewhere();
      const { t } = await endsUnheard(
        initial,
        recovering,
        recoverEnds({ kind: 'recovered', ownerToken: RECOVERED_KEY }),
        strict,
      );
      expect(t.calls.onRecovered).toHaveBeenCalledOnce();
      expect(t.calls.onRecovered).toHaveBeenCalledWith(RECOVERED_KEY);
      expect(t.pass.recover).not.toEqual(RECOVERING);
      // A later notify finds the outcome applied already.
      act(() => native.notify());
      await flush();
      expect(t.calls.onRecovered).toHaveBeenCalledOnce();
    }
  });

  it('a key-less screen: a recover ending with a line shows what the heard ending shows', async () => {
    for (const stop of [
      { kind: 'notFound' },
      { kind: 'temporary', code: 'unreachable' },
      { kind: 'pendingStore' },
    ] as Stop[]) {
      fresh();
      recoverElsewhere();
      const heard = setup(KEYLESS);
      await flush();
      expect(heard.pass.recover).toEqual(RECOVERING);
      await endRecover(stop);
      const shown = heard.pass.recover;
      expect(shown.kind).toBe('line');

      fresh();
      recoverElsewhere();
      const { t } = await endsUnheard(KEYLESS, recovering, recoverEnds(stop));
      expect(t.pass.recover).toEqual(shown);
      expect(t.calls.onRecovered).not.toHaveBeenCalled();
    }
  });

  it('a space opened while a purchase runs: its outcome is applied as when the ending was heard, and the redraw timer starts no send later', async () => {
    vi.useFakeTimers();
    const ending = () => result('done', { space: SPACE });
    const snapshot = (t: ReturnType<typeof setup>) => ({
      state: t.state,
      syncs: native.fake.syncOnOpen.mock.calls.length,
      answers: t.calls.onOwnerAnswer.mock.calls,
      reloads: t.calls.onReloadOwner.mock.calls.length,
      rereads: t.calls.onReread.mock.calls.length,
      buys: native.fake.prepareAndBuy.mock.calls.length,
      timers: vi.getTimerCount(),
    });

    native.raise('purchasing', false, Date.now() + UNKNOWN_IN);
    const heard = setup({ passes: read(enabled()) });
    await flush();
    expect(heard.state).toEqual({ kind: 'purchasing', price: null });
    act(() => {
      native.finish(cred(), ending());
    });
    await flush();
    const expected = snapshot(heard);
    expect(expected.syncs).toBe(1);

    fresh();
    native.raise('purchasing', false, Date.now() + UNKNOWN_IN);
    const { t } = await endsUnheard(
      { passes: read(enabled()) },
      (pass) => pass.state.kind === 'purchasing',
      () => {
        const flightId = native.store.flight!.id;
        native.store.flight = null;
        native.record(flightId, cred(), ending());
      },
    );
    expect(t.state).not.toEqual({ kind: 'purchasing', price: null });
    expect(snapshot(t)).toEqual(expected);
    act(() => vi.advanceTimersByTime(UNKNOWN_IN + 60_000));
    await flush();
    expect(snapshot(t)).toEqual(expected);
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).toHaveBeenCalledOnce();
  });

  it('a mount that saw no flight applies nothing at subscription and draws no extra render', async () => {
    /** Outcomes recorded before this mount: a purchase's late settle and a recover's ending. */
    const recordedBefore = () => {
      native.withRecover();
      native.record(5, cred(), result('done', { refresh: true, space: SPACE }), true);
      native.store.recoverOutcome = {
        flightId: 6,
        seq: ++native.store.outcomes,
        stop: { kind: 'recovered', ownerToken: RECOVERED_KEY },
      };
    };
    recordedBefore();
    const space = setup({ ready: true, clubCount: 0, passes: read(enabled()) });
    await flush();
    expect(space.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(space.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(space.calls.onRecovered).not.toHaveBeenCalled();

    // A key-less screen sends and reads nothing on open: any render after the
    // subscription would be one the subscription drew.
    fresh();
    recordedBefore();
    let renders = 0;
    let rendersAtSubscription: number | null = null;
    const subscribe = native.fake.subscribeFlight.getMockImplementation()!;
    native.fake.subscribeFlight.mockImplementation((listener: () => void) => {
      rendersAtSubscription = renders;
      return subscribe(listener);
    });
    const keyless = setup(KEYLESS, false, () => {
      renders += 1;
    });
    await flush();
    expect(rendersAtSubscription).not.toBeNull();
    expect(renders).toBe(rendersAtSubscription);
    expect(keyless.calls.onRecovered).not.toHaveBeenCalled();
  });

  /**
   * A purchase's late `done` recorded before this mount, for a flight this mount never
   * saw: it stays the last outcome until another purchase ends.
   */
  const lateDoneBefore = () => {
    native.withRecover();
    native.record(5, cred(), result('done', { refresh: true, space: SPACE }), true);
  };
  const READY = { kind: 'ready', salesEnded: false, price: '$9.99' };

  it('an older late purchase outcome is not applied when a recover begins and ends while the screen listens', async () => {
    lateDoneBefore();
    const t = setup({ passes: read(enabled()) });
    await flush();
    await answerSync({ result: result('done') });
    await givePrice('$9.99');
    expect(t.state).toEqual(READY);
    act(() => {
      native.raiseRecover();
    });
    await endRecover({ kind: 'notFound' });
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    expect(t.state).toEqual(READY);
  });

  it('an older late purchase outcome is not applied when the render saw a recover that ended before the screen listens', async () => {
    lateDoneBefore();
    native.raiseRecover();
    const { t } = await endsUnheard(
      { passes: read(enabled()) },
      recovering,
      recoverEnds({ kind: 'notSaved', reason: 'changed' }),
    );
    // The recover left no row: the open send held back for it runs now.
    expect(native.fake.syncOnOpen).toHaveBeenCalledOnce();
    await answerSync({ result: result('done') });
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
    expect(t.calls.onReloadOwner).not.toHaveBeenCalled();
    expect(t.calls.onReread).not.toHaveBeenCalled();
    await givePrice('$9.99');
    expect(t.state).toEqual(READY);
    act(() => native.notify());
    await flush();
    expect(t.calls.onOwnerAnswer).not.toHaveBeenCalled();
  });
});

describe('the flights a render saw before the screen listened', () => {
  it('a screen hidden and shown again does not take a flight it heard long before as unheard: no extra render', async () => {
    let renders = 0;
    let rendersAtSubscription: number | null = null;
    const subscribe = native.fake.subscribeFlight.getMockImplementation()!;
    native.fake.subscribeFlight.mockImplementation((listener: () => void) => {
      rendersAtSubscription = renders;
      return subscribe(listener);
    });
    function Probe({ input }: { input: ManagedPassInput }) {
      renders += 1;
      useManagedPass(input);
      return null;
    }
    const input: ManagedPassInput = {
      origin: ORIGIN,
      token: KEY,
      ready: true,
      passes: read(enabled()),
      onOwnerAnswer: () => Promise.resolve(true),
      onReread: () => undefined,
      onReloadOwner: () => Promise.resolve(true),
      onRefusedKey: () => undefined,
      rejected: false,
      clubCount: 1,
      screenBusy: false,
      onRecovered: () => undefined,
    };
    const tree = (mode: 'visible' | 'hidden') => (
      <Activity mode={mode}>
        <Probe input={input} />
      </Activity>
    );
    const view = render(tree('visible'));
    await flush();
    await answerSync({ result: result('done') });
    await givePrice('$9.99');
    // A purchase heard from start to end while the screen listens, and drawn meanwhile.
    act(() => {
      native.raise('reading');
    });
    act(() => {
      native.finish(cred(), result('notApplied'));
    });
    await flush();
    act(() => view.rerender(tree('hidden')));
    await flush();
    expect(native.listeners.size).toBe(0);
    act(() => view.rerender(tree('visible')));
    await flush();
    expect(native.listeners.size).toBe(1);
    expect(rendersAtSubscription).not.toBeNull();
    expect(renders).toBe(rendersAtSubscription);
  });
});
