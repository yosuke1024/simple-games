/**
 * The purchase mark (docs/architecture/managed-clubs.md §9): one purchase at a
 * time, held while the store's sheet is unsettled, ended on Android by a read
 * that shows every new purchase answered, and never overwritten by a late
 * settle. The store plugin and the Club server are fakes; every value is made
 * up (./__fixtures__/wire.ts).
 */
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { plugin, device } = vi.hoisted(() => ({
  plugin: {
    getPurchases: vi.fn(),
    getProduct: vi.fn(),
    purchaseProduct: vi.fn(),
    acknowledgePurchase: vi.fn(),
    consumePurchase: vi.fn(),
    restorePurchases: vi.fn(),
  },
  device: { platform: 'android' },
}));
vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: () => device.platform,
      isNativePlatform: () => device.platform !== 'web',
    },
  };
});
vi.mock('@/ui/clubFeatures', async () => {
  const wire = await import('./__fixtures__/wire');
  return { MANAGED_CLUB_ORIGIN: wire.ORIGIN, PRIVATE_CLUBS_ENABLED: false };
});

import { resetStoreQueueForTesting, STORE_BACKSTOP_MS } from '../../../monetization/storeQueue';
import { saveManagedOwner } from '../../storage/connections';
import { validatePasses } from '../passesApi';
import {
  continueAfterChoice,
  currentFlight,
  lastFlightOutcome,
  lastRecoverOutcome,
  prepareAndBuy,
  resetPassFlowForTesting,
  subscribeFlight,
  syncOnOpen,
  type EnabledView,
  type FlowAnswer,
  type PassCredential,
} from './flow';
import { recoverFromStore, resetRecoverForTesting, type RecoverInput } from './recover';
import { acknowledgePass } from './storeCalls';
import {
  activateApplied,
  activatePending,
  ANDROID_TOKEN,
  BINDING,
  boundElsewhereBody,
  errorBody,
  IOS_JWS,
  ORIGIN,
  OWNER_TOKEN,
  passesAfterPurchase,
  passesOpenTrial,
  PRODUCT,
} from './__fixtures__/wire';

// ---- harness -------------------------------------------------------------

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void; reject(reason: unknown): void };
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Reply = { status: number; body: unknown; api?: string };
type Sent = { url: string; auth: string; body: Record<string, unknown> };

const X: PassCredential = { origin: ORIGIN, ownerToken: OWNER_TOKEN };
const Y: PassCredential = { origin: ORIGIN, ownerToken: 'c'.repeat(64) };
const VIEW = validatePasses(passesOpenTrial) as EnabledView;
/**
 * A Buy is pressed on a view that shows the contract the fixture's 200s answer
 * with: an already-applied preconsume then goes on to consume.
 */
const CURRENT = validatePasses(passesAfterPurchase) as EnabledView;
const T1 = ANDROID_TOKEN;
const T2 = 'fake-purchase-token-2';

const R = {
  applied: { status: 200, body: activateApplied } as Reply,
  already: { status: 200, body: { ...activateApplied, result: 'already-applied' } } as Reply,
  pending: { status: 202, body: activatePending } as Reply,
  error: (code: string, status: number): Reply => ({ status, body: errorBody(code) }),
  unsupported: { status: 200, body: {}, api: '2' } as Reply,
  elsewhere: (appliedElsewhere: boolean): Reply => ({
    status: 409,
    body: boundElsewhereBody(appliedElsewhere),
  }),
};

let list: unknown[] = [];
let sent: Sent[] = [];
let sheets: Deferred<unknown>[] = [];
let answer: (req: Sent) => Reply | Promise<Reply> = () => R.applied;

const tx = (token: string, over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  purchaseToken: token,
  purchaseState: '1',
  isAcknowledged: false,
  appAccountToken: BINDING,
  ...over,
});

async function router(url: string, init: RequestInit): Promise<Response> {
  const headers = init.headers as Record<string, string>;
  const req: Sent = {
    url,
    auth: headers.Authorization ?? '',
    body: JSON.parse(init.body as string) as Record<string, unknown>,
  };
  sent.push(req);
  const reply = await answer(req);
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { 'X-Club-Api': reply.api ?? '1' },
  });
}

const sheetOpened = (n = 1) => vi.waitFor(() => expect(sheets.length).toBe(n));
const buy = (c: PassCredential = X) =>
  prepareAndBuy({ credential: c, view: CURRENT }) as Promise<FlowAnswer>;
const open = (c: PassCredential = X, skipRemembered = true) =>
  syncOnOpen({ credential: c, view: VIEW, skipRemembered });
const tick = (): Promise<unknown> =>
  vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(20) : new Promise((r) => setTimeout(r, 20));
/** A "Check earlier purchases" press on a device that holds X, the replace confirmed. */
const RECOVER: RecoverInput = {
  origin: ORIGIN,
  excludeBinding: null,
  replaceConfirmed: true,
  resume: false,
};
const isRecover = (req: Sent) => req.url.endsWith('/managed/passes/recover');
/** Fake clock and timers: the store queue's backstop and the 15 s limits run on them. */
const fakeClock = () => vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });

/** A source file next to this test, or under it by a relative path. */
const source = (file: string): string =>
  readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), file), 'utf8');
/** A timer named at all: called, passed on or stored. */
const TIMER_NAME = /\bset(?:Timeout|Interval)\b/;
/** The time-limit helpers of storeCalls.ts: the one restoreStore uses and the read-limit one. */
const TIME_LIMIT_HELPER = /\b(?:withTimeLimit|limitedRead)\b/;

/**
 * A purchase whose sheet has been open past the interactive backstop: the
 * store queue lets the next call through then, and the outcome is unknown.
 */
async function unknownOutcome(): Promise<{ id: number; done: Promise<FlowAnswer> }> {
  const done = buy();
  await sheetOpened();
  expect(currentFlight()).toMatchObject({ phase: 'purchasing', outcomeUnknown: false });
  await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive);
  const flight = currentFlight();
  expect(flight?.outcomeUnknown).toBe(true);
  return { id: flight!.id, done };
}

beforeEach(async () => {
  device.platform = 'android';
  list = [];
  sent = [];
  sheets = [];
  answer = () => R.applied;
  for (const fn of Object.values(plugin)) fn.mockReset();
  plugin.getPurchases.mockImplementation(() => Promise.resolve({ purchases: list }));
  plugin.purchaseProduct.mockImplementation(() => {
    const d = deferred<unknown>();
    sheets.push(d);
    return d.promise;
  });
  plugin.acknowledgePurchase.mockResolvedValue(undefined);
  plugin.consumePurchase.mockResolvedValue(undefined);
  vi.stubGlobal('fetch', vi.fn(router));
  await saveManagedOwner(X);
});

afterEach(() => {
  resetStoreQueueForTesting();
  resetPassFlowForTesting();
  resetRecoverForTesting();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('one purchase at a time', () => {
  it('a second press while a flight exists starts nothing and resolves null', async () => {
    const first = buy();
    expect(currentFlight()).toMatchObject({ phase: 'reading' });
    await expect(prepareAndBuy({ credential: X, view: VIEW })).resolves.toBeNull();
    await expect(continueAfterChoice({ credential: X, view: VIEW })).resolves.toBeNull();
    await sheetOpened();
    await expect(prepareAndBuy({ credential: X, view: VIEW })).resolves.toBeNull();
    await tick();
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    sheets[0]!.reject(new Error('cancelled'));
    await first;
    expect(currentFlight()).toBeNull();
  });

  it('the mark stays while the sheet is unsettled, whatever the open sync says', async () => {
    fakeClock();
    const p = buy();
    await sheetOpened();
    // The read waits behind the open sheet and gives up at its own limit.
    const sync = open();
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await sync).result).toEqual({ kind: 'storeUnavailable', refresh: false, space: null });
    expect(currentFlight()).toMatchObject({ phase: 'purchasing', outcomeUnknown: false });
    sheets[0]!.reject(new Error('cancelled'));
    await p;
    expect(currentFlight()).toBeNull();
  });

  it('a recover and a purchase never run together (either order)', async () => {
    // A purchase first: no recover starts while its mark is up.
    const purchase = buy();
    expect(currentFlight()).toMatchObject({ kind: 'purchase' });
    expect(recoverFromStore(RECOVER)).toBeNull();
    await sheetOpened();
    expect(recoverFromStore(RECOVER)).toBeNull();
    await tick();
    expect(sent.filter(isRecover)).toHaveLength(0);
    // Only the purchase's own read went to the store.
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(lastRecoverOutcome()).toBeNull();
    sheets[0]!.reject(new Error('cancelled'));
    await purchase;
    expect(currentFlight()).toBeNull();

    // A recover first: no purchase starts while its mark is up.
    list = [tx(T1)];
    const held = deferred<Reply>();
    answer = (req) => (isRecover(req) ? held.promise : R.applied);
    const read = deferred<unknown>();
    plugin.getPurchases.mockImplementationOnce(() => read.promise);
    const recovering = recoverFromStore(RECOVER);
    expect(recovering).not.toBeNull();
    expect(currentFlight()).toMatchObject({ kind: 'recover', phase: 'recovering' });
    await expect(prepareAndBuy({ credential: X, view: VIEW })).resolves.toBeNull();
    await expect(continueAfterChoice({ credential: X, view: VIEW })).resolves.toBeNull();
    expect(recoverFromStore(RECOVER)).toBeNull();
    read.resolve({ purchases: [tx(T1)] });
    // The recover's own request goes out while its mark is still up.
    await vi.waitFor(() => expect(sent.filter(isRecover)).toHaveLength(1));
    await expect(prepareAndBuy({ credential: X, view: VIEW })).resolves.toBeNull();
    held.resolve(R.error('pass_not_found', 404));
    expect(await recovering).toEqual({ kind: 'notFound' });
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
    expect(sent.filter((req) => !isRecover(req))).toHaveLength(0);
    expect(currentFlight()).toBeNull();

    // Once it is over, a purchase starts again.
    list = [];
    const after = buy();
    await sheetOpened(2);
    sheets[1]!.reject(new Error('cancelled'));
    await after;
    expect(currentFlight()).toBeNull();
  });

  it('outcomeUnknown is read from the clock alone: flow.ts and recover.ts register no timer', async () => {
    // Only the clock is fake, and nothing moves it but the test (vi.waitFor would).
    vi.useFakeTimers({ toFake: ['Date'] });
    const p = buy();
    while (sheets.length === 0) await new Promise((r) => setTimeout(r, 5));
    vi.setSystemTime(Date.now() + STORE_BACKSTOP_MS.interactive - 1);
    expect(currentFlight()?.outcomeUnknown).toBe(false);
    vi.setSystemTime(Date.now() + 1);
    expect(currentFlight()?.outcomeUnknown).toBe(true);
    for (const file of ['flow.ts', 'recover.ts']) {
      expect(TIMER_NAME.test(source(file)), file).toBe(false);
      expect(TIME_LIMIT_HELPER.test(source(file)), file).toBe(false);
    }
    sheets[0]!.reject(new Error('cancelled'));
    await p;
  });

  it('the pass screens keep to the one redraw timer of useManagedPass.ts', () => {
    const hook = source('../../ui/useManagedPass.ts');
    expect(hook.match(/\bsetTimeout\s*\(/g), 'useManagedPass.ts').toHaveLength(1);
    expect(/\bsetInterval\b/.test(hook), 'useManagedPass.ts').toBe(false);
    for (const file of ['../../ui/ManagedPassRecover.tsx', '../../ui/ManagedPassSection.tsx']) {
      expect(TIMER_NAME.test(source(file)), file).toBe(false);
    }
  });

  it('the timer gates see what they look for', () => {
    // A timer named without a call (passed or stored) still counts.
    for (const planted of ['setTimeout(f, 1)', 'setInterval (f, 1)', 'const later = setTimeout;'])
      expect(TIMER_NAME.test(planted), planted).toBe(true);
    expect(TIMER_NAME.test('resetTimeout(); offsetIntervals')).toBe(false);
    // storeCalls.ts holds the time limits, so both patterns find something there.
    expect(TIMER_NAME.test(source('storeCalls.ts'))).toBe(true);
    expect(TIME_LIMIT_HELPER.test(source('storeCalls.ts'))).toBe(true);
    expect(TIME_LIMIT_HELPER.test("import { withTimeLimit } from './storeCalls';")).toBe(true);
    expect(TIME_LIMIT_HELPER.test('limitedRead(run)')).toBe(true);
    // The files the gates read are the real ones.
    expect(source('recover.ts')).toMatch(/export function recoverFromStore\(/);
    expect(source('../../ui/useManagedPass.ts').length).toBeGreaterThan(0);
  });
});

describe('Android: a read ends a flight whose outcome is unknown', () => {
  beforeEach(() => {
    fakeClock();
  });

  it.each<[string, () => void, string]>([
    [
      'a new purchase answered with a 200 and acknowledged',
      () => {
        list = [tx(T1)];
        answer = () => R.applied;
      },
      'done',
    ],
    [
      'a new purchase answered as not applied',
      () => {
        list = [tx(T1)];
        answer = () => R.error('purchase_invalid', 400);
      },
      'notApplied',
    ],
    ['an empty list', () => (list = []), 'done'],
  ])('ends it after %s; the answer and the outcome agree', async (_n, arrange, kind) => {
    const { id } = await unknownOutcome();
    arrange();
    const r = await open();
    expect(currentFlight()).toBeNull();
    expect(r.flightId).toBe(id);
    expect(r.outcomeSeq).toEqual(expect.any(Number));
    expect(r.result.kind).toBe(kind);
    expect(r.result.refresh).toBe(true);
    expect(lastFlightOutcome()).toEqual({
      flightId: id,
      seq: r.outcomeSeq,
      late: false,
      credential: X,
      result: r.result,
    });
  });

  it.each<[string, () => void]>([
    ['a failed read', () => plugin.getPurchases.mockRejectedValueOnce(new Error('store'))],
    ['a new purchase that cannot be sent', () => (list = [tx('bad token')])],
    [
      'a temporary failure',
      () => {
        list = [tx(T1)];
        answer = () => R.error('pass_verification_unavailable', 503);
      },
    ],
    [
      'an unknown API version',
      () => {
        list = [tx(T1)];
        answer = () => R.unsupported;
      },
    ],
    [
      'a 200 whose acknowledge failed',
      () => {
        list = [tx(T1)];
        plugin.acknowledgePurchase.mockRejectedValue(new Error('billing'));
      },
    ],
    ['a pending purchase', () => (list = [tx(T1, { purchaseState: '2' })])],
  ])('keeps it after %s', async (_n, arrange) => {
    const { id } = await unknownOutcome();
    arrange();
    const r = await open();
    expect(currentFlight()?.id).toBe(id);
    expect(r.flightId).toBeUndefined();
    expect(r.outcomeSeq).toBeUndefined();
    expect(lastFlightOutcome()).toBeNull();
  });

  it('keeps it when the acknowledge times out', async () => {
    const { id } = await unknownOutcome();
    list = [tx(T1)];
    plugin.acknowledgePurchase.mockReturnValue(new Promise(() => undefined));
    const p = open();
    await vi.waitFor(() => expect(plugin.acknowledgePurchase).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(15_000);
    await p;
    expect(currentFlight()?.id).toBe(id);
  });

  it('keeps it after a run of another credential', async () => {
    const { id } = await unknownOutcome();
    list = [];
    const r = await open(Y);
    expect(currentFlight()?.id).toBe(id);
    expect(r.flightId).toBeUndefined();
  });

  it('a late settle after the read never touches a newer flight', async () => {
    const { id, done } = await unknownOutcome();
    list = [];
    await open();
    expect(currentFlight()).toBeNull();
    const ended = lastFlightOutcome();
    const newer = buy();
    await sheetOpened(2);
    const second = currentFlight();
    expect(second).toMatchObject({ phase: 'purchasing' });
    expect(second!.id).toBeGreaterThan(id);
    // The late purchase is still sent with its own credential; its answer is held.
    const late = deferred<Reply>();
    answer = () => late.promise;
    sheets[0]!.resolve(tx(T1));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(sent.map((s) => [s.auth, s.body.purchaseToken])).toEqual([
      [`Bearer ${OWNER_TOKEN}`, T1],
    ]);
    await tick();
    expect(currentFlight()).toEqual(second);
    expect(lastFlightOutcome()).toEqual(ended);
    // The newer flight ends first; the late answer then neither overwrites nor clears.
    sheets[1]!.reject(new Error('cancelled'));
    const newerAnswer = await newer;
    const newest = lastFlightOutcome();
    expect(newest).toMatchObject({
      flightId: second!.id,
      late: false,
      credential: X,
      result: newerAnswer.result,
    });
    late.resolve(R.applied);
    await done;
    expect(plugin.acknowledgePurchase).toHaveBeenCalledTimes(1);
    expect(lastFlightOutcome()).toEqual(newest);
    expect(currentFlight()).toBeNull();
  });

  it('a late settle while a newer flight runs leaves its mark and phase alone', async () => {
    const { done } = await unknownOutcome();
    list = [];
    await open();
    const newer = buy();
    await sheetOpened(2);
    const second = currentFlight();
    // The late purchase is sent; its acknowledge then waits behind the newer sheet.
    sheets[0]!.resolve(tx(T1));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await tick();
    expect(currentFlight()).toEqual(second);
    sheets[1]!.reject(new Error('cancelled'));
    await newer;
    await done;
  });

  it('a read before the outcome is unknown never ends the flight', async () => {
    list = [tx(T1)];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const p = buy();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const id = currentFlight()!.id;
    list = [];
    const r = await open();
    expect(r.flightId).toBeUndefined();
    expect(currentFlight()).toMatchObject({ id, phase: 'checking' });
    held.resolve(R.error('pass_verification_unavailable', 503));
    await p;
  });

  it('a late settle of a purchase the read already answered sends nothing again', async () => {
    const { done } = await unknownOutcome();
    list = [tx(T1)];
    await open();
    expect(sent).toHaveLength(1);
    const ended = lastFlightOutcome();
    sheets[0]!.resolve(tx(T1));
    await done;
    expect(sent).toHaveLength(1);
    expect(plugin.acknowledgePurchase).toHaveBeenCalledTimes(1);
    expect(lastFlightOutcome()).toEqual(ended);
  });

  it("flight ids are shared: a recover after a read ended the purchase flight takes the next id, and the purchase's late settle is still recorded (late: true) after the recover", async () => {
    const { id, done } = await unknownOutcome();
    list = [];
    expect((await open()).flightId).toBe(id);
    expect(currentFlight()).toBeNull();
    const ended = lastFlightOutcome()!;
    const recovering = recoverFromStore(RECOVER);
    expect(recovering).not.toBeNull();
    expect(currentFlight()).toEqual({
      id: id + 1,
      kind: 'recover',
      phase: 'recovering',
      outcomeUnknown: false,
      unknownAt: null,
    });
    expect(await recovering).toEqual({ kind: 'notFound' });
    const recovered = lastRecoverOutcome()!;
    expect(recovered).toEqual({
      flightId: id + 1,
      seq: expect.any(Number),
      stop: { kind: 'notFound' },
    });
    expect(recovered.seq).toBeGreaterThan(ended.seq);
    // The recover's outcome is kept apart from the purchase's.
    expect(lastFlightOutcome()).toEqual(ended);
    expect(currentFlight()).toBeNull();
    // The purchase settles late, after the recover: still recorded.
    answer = () => R.applied;
    sheets[0]!.resolve(tx(T1));
    const r = await done;
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    const late = lastFlightOutcome()!;
    expect(late).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: true,
      credential: X,
      result: r.result,
    });
    expect(late.seq).toBeGreaterThan(recovered.seq);
    expect(lastRecoverOutcome()).toEqual(recovered);
  });

  it("the purchase's late settle during a recover is recorded once (late: true) while the recover mark is up, and currentFlight stays the recover's", async () => {
    const { id, done } = await unknownOutcome();
    list = [];
    expect((await open()).flightId).toBe(id);
    // The recover's read lists another purchase, and its request is held.
    plugin.getPurchases.mockImplementationOnce(() => Promise.resolve({ purchases: [tx(T2)] }));
    const held = deferred<Reply>();
    answer = (req) => (isRecover(req) ? held.promise : R.applied);
    const recovering = recoverFromStore(RECOVER)!;
    const mark = currentFlight();
    expect(mark).toMatchObject({ kind: 'recover', phase: 'recovering' });
    expect(mark!.id).toBeGreaterThan(id);
    await vi.waitFor(() => expect(sent.filter(isRecover)).toHaveLength(1));
    const heard = vi.fn();
    subscribeFlight(heard);
    sheets[0]!.resolve(tx(T1));
    const r = await done;
    const late = lastFlightOutcome()!;
    expect(late).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: true,
      credential: X,
      result: r.result,
    });
    expect(currentFlight()).toEqual(mark);
    expect(heard).toHaveBeenCalledTimes(1);
    // The recover then ends: the purchase's outcome is not recorded again.
    held.resolve(R.error('pass_not_found', 404));
    expect(await recovering).toEqual({ kind: 'notFound' });
    expect(currentFlight()).toBeNull();
    expect(lastFlightOutcome()).toEqual(late);
    expect(lastRecoverOutcome()).toMatchObject({ flightId: mark!.id, stop: { kind: 'notFound' } });
    expect(lastRecoverOutcome()!.seq).toBeGreaterThan(late.seq);
  });
});

describe('Android: a flight ended by a read reports once more when its purchase settles late', () => {
  beforeEach(() => {
    fakeClock();
  });

  /** Ends the flight by a read of an empty list; returns what that read recorded. */
  async function endedByRead() {
    const { id, done } = await unknownOutcome();
    list = [];
    const r = await open();
    expect(r.flightId).toBe(id);
    const first = lastFlightOutcome()!;
    expect(first).toMatchObject({ flightId: id, seq: r.outcomeSeq, late: false });
    const heard = vi.fn();
    subscribeFlight(heard);
    return { id, done, first, heard };
  }

  it('a late send answered 200 is recorded as a second outcome, heard once', async () => {
    const { id, done, first, heard } = await endedByRead();
    answer = () => R.applied;
    sheets[0]!.resolve(tx(T1));
    const r = await done;
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    const second = lastFlightOutcome()!;
    expect(second).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: true,
      credential: X,
      result: r.result,
    });
    expect(second.seq).toBeGreaterThan(first.seq);
    expect(heard).toHaveBeenCalledTimes(1);
    expect(currentFlight()).toBeNull();
  });

  it('a late send answered 503 is recorded likewise: applyFailed', async () => {
    const { id, done, first, heard } = await endedByRead();
    answer = () => R.error('pass_verification_unavailable', 503);
    sheets[0]!.resolve(tx(T1));
    await done;
    expect(lastFlightOutcome()).toMatchObject({
      flightId: id,
      late: true,
      result: { kind: 'applyFailed', unapplied: true },
    });
    expect(lastFlightOutcome()!.seq).toBeGreaterThan(first.seq);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('a late plain done records nothing and is heard by nobody', async () => {
    const { done, first, heard } = await endedByRead();
    sheets[0]!.reject(new Error('cancelled'));
    expect((await done).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(lastFlightOutcome()).toEqual(first);
    expect(heard).not.toHaveBeenCalled();
  });

  it.each<[string, Reply]>([
    ['revoked', R.error('pass_revoked', 409)],
    ['applied to another contract', R.elsewhere(true)],
  ])('a late send answered %s carries only a re-read, and is still recorded', async (_n, reply) => {
    const { id, done, first, heard } = await endedByRead();
    answer = () => reply;
    sheets[0]!.resolve(tx(T1));
    const r = await done;
    expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
    expect(lastFlightOutcome()).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: true,
      credential: X,
      result: r.result,
    });
    expect(lastFlightOutcome()!.seq).toBeGreaterThan(first.seq);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('nothing is recorded once a newer flight was raised', async () => {
    const { done, heard } = await endedByRead();
    const newer = buy();
    await sheetOpened(2);
    sheets[1]!.reject(new Error('cancelled'));
    await newer;
    const newest = lastFlightOutcome();
    heard.mockClear();
    sheets[0]!.resolve(tx(T1));
    await done;
    expect(lastFlightOutcome()).toEqual(newest);
    expect(heard).not.toHaveBeenCalled();
  });
});

describe('Android: a late settle carries nothing from before the read that ended its flight', () => {
  beforeEach(() => {
    fakeClock();
  });

  /**
   * A renewal: the held purchase T1 answers already-applied to the preconsume
   * (a 200 with a body), is consumed, and the sheet stays open past the backstop.
   */
  async function afterPreconsume200(): Promise<{ id: number; done: Promise<FlowAnswer> }> {
    list = [tx(T1)];
    answer = (req) => (req.body.preconsume ? R.already : R.applied);
    const out = await unknownOutcome();
    expect(sent).toHaveLength(1);
    expect(plugin.consumePurchase).toHaveBeenCalledTimes(1);
    return out;
  }

  it('a late purchase the read already applied records nothing more', async () => {
    const { id, done } = await afterPreconsume200();
    list = [tx(T1, { isAcknowledged: true }), tx(T2)];
    const r = await open();
    expect(r.flightId).toBe(id);
    expect(sent.map((s) => s.body.purchaseToken)).toEqual([T1, T2]);
    const ended = lastFlightOutcome();
    expect(ended).toMatchObject({ flightId: id, late: false, result: { kind: 'done' } });
    const heard = vi.fn();
    subscribeFlight(heard);
    sheets[0]!.resolve(tx(T2));
    expect((await done).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(sent).toHaveLength(2);
    expect(lastFlightOutcome()).toEqual(ended);
    expect(heard).not.toHaveBeenCalled();
  });

  it.each<[string, (sheet: Deferred<unknown>) => void]>([
    ['a cancelled sheet', (sheet) => sheet.reject(new Error('cancelled'))],
    [
      'another product handed back',
      (sheet) => sheet.resolve(tx(T2, { productIdentifier: 'remove_ads' })),
    ],
  ])('%s with nothing new listed records nothing more', async (_n, settle) => {
    const { id, done } = await afterPreconsume200();
    list = [tx(T1, { isAcknowledged: true })];
    expect((await open()).flightId).toBe(id);
    const ended = lastFlightOutcome();
    const heard = vi.fn();
    subscribeFlight(heard);
    settle(sheets[0]!);
    expect((await done).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(lastFlightOutcome()).toEqual(ended);
    expect(heard).not.toHaveBeenCalled();
  });

  it('a late send records its own 200 afresh', async () => {
    const { id, done } = await afterPreconsume200();
    list = [tx(T1, { isAcknowledged: true })];
    expect((await open()).flightId).toBe(id);
    answer = () => ({
      status: 200,
      body: { ...activateApplied, limits: { maxClubs: 9, maxMembersPerClub: 50 } },
    });
    sheets[0]!.resolve(tx(T2));
    const r = await done;
    expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
    expect(lastFlightOutcome()).toMatchObject({ flightId: id, late: true, result: r.result });
  });
});

describe('Android: once the sheet has settled, the procedure finishes its own flight', () => {
  beforeEach(() => {
    fakeClock();
  });

  const NEWER = '2028-09-09T09:00:00.000Z';
  const NEWER_BODY = {
    ...activateApplied,
    owner: { ...activateApplied.owner, validUntil: NEWER },
    benefits: { adRemoval: { ...activateApplied.benefits.adRemoval, validUntil: NEWER } },
  };

  /**
   * A renewal whose sheet was open past the backstop: T1 answered
   * already-applied to the preconsume (a body from before the sheet) and was
   * consumed. A Retry then reads `retryList` and sends it, its send of T1 held
   * (T2 answers with a later expiry); the procedure's own read after the sheet
   * is held too.
   */
  async function settledWhileRetrySends(retryList: unknown[]) {
    list = [tx(T1)];
    answer = (req) => (req.body.preconsume ? R.already : R.applied);
    const { id, done } = await unknownOutcome();
    expect(plugin.consumePurchase).toHaveBeenCalledTimes(1);
    list = retryList;
    const held = deferred<Reply>();
    answer = (req) =>
      req.body.purchaseToken === T1 ? held.promise : { status: 200, body: NEWER_BODY };
    const retry = open(X, false);
    await vi.waitFor(() => expect(sent).toHaveLength(1 + retryList.length));
    await tick();
    const read = deferred<unknown>();
    plugin.getPurchases.mockImplementationOnce(() => read.promise);
    return { id, done, held, retry, read };
  }

  it('a Retry read that arrives after the sheet settled does not end the flight; nothing from before the sheet comes back', async () => {
    const { id, done, held, retry, read } = await settledWhileRetrySends([
      tx(T1, { isAcknowledged: true }),
    ]);
    sheets[0]!.reject(new Error('cancelled'));
    await tick();
    expect(currentFlight()).toMatchObject({ id, phase: 'purchasing', outcomeUnknown: true });
    held.resolve(R.already);
    const r = await retry;
    expect(r.flightId).toBeUndefined();
    expect(r.outcomeSeq).toBeUndefined();
    expect(currentFlight()?.id).toBe(id);
    expect(lastFlightOutcome()).toBeNull();
    read.resolve({ purchases: [tx(T1, { isAcknowledged: true })] });
    const d = await done;
    // The preconsume's 200 still owes a re-read; its body is as old as the screen's.
    expect(d.result).toEqual({ kind: 'done', refresh: true, space: null });
    expect(currentFlight()).toBeNull();
    expect(lastFlightOutcome()).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: false,
      credential: X,
      result: d.result,
    });
  });

  it('a new purchase the Retry applied is sent by the procedure too: its result carries that 200, never the preconsume body', async () => {
    const { id, done, held, retry, read } = await settledWhileRetrySends([
      tx(T2),
      tx(T1, { isAcknowledged: true }),
    ]);
    sheets[0]!.reject(new Error('item already owned'));
    await tick();
    held.resolve(R.already);
    const r = await retry;
    expect(r.flightId).toBeUndefined();
    expect(currentFlight()?.id).toBe(id);
    read.resolve({
      purchases: [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })],
    });
    const d = await done;
    expect(sent.map((s) => [s.body.purchaseToken, s.body.preconsume])).toEqual([
      [T1, true],
      [T2, undefined],
      [T1, undefined],
      [T2, undefined],
    ]);
    expect(d.result).toMatchObject({ kind: 'done', refresh: true });
    expect(d.result.space?.owner.validUntil).toBe(NEWER);
    expect(lastFlightOutcome()).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: false,
      credential: X,
      result: d.result,
    });
  });
});

describe('the flight tells when its outcome turns unknown', () => {
  it('unknownAt is null until the sheet call starts, then the start plus the backstop, heard once', async () => {
    fakeClock();
    const seen: Array<{ phase: string | null; unknownAt: number | null | undefined; now: number }> =
      [];
    subscribeFlight(() => {
      const f = currentFlight();
      seen.push({ phase: f?.phase ?? null, unknownAt: f?.unknownAt, now: Date.now() });
    });
    const p = buy();
    await sheetOpened();
    expect(seen.map((e) => e.phase)).toEqual(['reading', 'purchasing', 'purchasing']);
    expect(seen[0]!.unknownAt).toBeNull();
    expect(seen[1]!.unknownAt).toBeNull();
    expect(seen[2]!.unknownAt).toBe(seen[2]!.now + STORE_BACKSTOP_MS.interactive);
    const at = currentFlight()!.unknownAt!;
    expect(at).toBe(seen[2]!.unknownAt);
    vi.setSystemTime(at - 1);
    expect(currentFlight()?.outcomeUnknown).toBe(false);
    vi.setSystemTime(at);
    expect(currentFlight()).toMatchObject({ outcomeUnknown: true, unknownAt: at });
    sheets[0]!.reject(new Error('cancelled'));
    await p;
    expect(seen).toHaveLength(4);
  });
});

describe('outcome sequence numbers', () => {
  it('grow with every recorded outcome', async () => {
    const seqs: number[] = [];
    for (let i = 0; i < 3; i += 1) {
      const p = buy();
      await sheetOpened(i + 1);
      sheets[i]!.reject(new Error('cancelled'));
      await p;
      const outcome = lastFlightOutcome()!;
      expect(outcome.late).toBe(false);
      seqs.push(outcome.seq);
    }
    expect(seqs[1]!).toBeGreaterThan(seqs[0]!);
    expect(seqs[2]!).toBeGreaterThan(seqs[1]!);
  });
});

describe('iOS: only the native settle ends a flight', () => {
  it('a read does not end it; the settle does, with the flight’s credential', async () => {
    fakeClock();
    device.platform = 'ios';
    const p = buy();
    await sheetOpened();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive);
    const id = currentFlight()!.id;
    expect(currentFlight()?.outcomeUnknown).toBe(true);
    list = [];
    expect((await open()).flightId).toBeUndefined();
    expect(currentFlight()?.id).toBe(id);
    sheets[0]!.resolve({
      productIdentifier: PRODUCT,
      transactionId: '5',
      jwsRepresentation: IOS_JWS,
      appAccountToken: BINDING,
    });
    const r = await p;
    expect(currentFlight()).toBeNull();
    expect(lastFlightOutcome()).toEqual({
      flightId: id,
      seq: expect.any(Number),
      late: false,
      credential: X,
      result: r.result,
    });
  });
});

describe('listeners and shared requests', () => {
  it('a listener hears every phase, and the end', async () => {
    list = [tx(T1)];
    answer = (req) => (req.body.preconsume ? R.already : R.applied);
    const phases: Array<string | null> = [];
    subscribeFlight(() => phases.push(currentFlight()?.phase ?? null));
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx(T2));
    await p;
    // 'purchasing' twice: when the sheet is asked for, and when its call starts.
    expect(phases).toEqual([
      'reading',
      'checking',
      'consuming',
      'purchasing',
      'purchasing',
      'applying',
      null,
    ]);
  });

  it('a throwing listener neither stops the others nor makes the purchase throw', async () => {
    const phases: Array<string | null> = [];
    subscribeFlight(() => {
      throw new Error('listener');
    });
    subscribeFlight(() => phases.push(currentFlight()?.phase ?? null));
    let p: Promise<FlowAnswer> | undefined;
    expect(() => (p = buy())).not.toThrow();
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    expect((await p!).result.kind).toBe('done');
    expect(phases).toEqual(['reading', 'purchasing', 'purchasing', null]);
  });

  it('an unsubscribed listener hears nothing', async () => {
    const heard = vi.fn();
    const stop = subscribeFlight(heard);
    stop();
    const p = buy();
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await p;
    expect(heard).not.toHaveBeenCalled();
  });

  it('the outcome carries the credential the flight was started with', async () => {
    const p = buy();
    await sheetOpened();
    await saveManagedOwner(Y);
    sheets[0]!.resolve(tx(T1));
    await p;
    expect(lastFlightOutcome()?.credential).toEqual(X);
  });

  it('a Retry after a remount awaits the request still in flight: one request', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const first = open(X, true);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const unsubscribe = subscribeFlight(() => undefined);
    unsubscribe();
    const retry = open(X, false);
    await tick();
    held.resolve(R.already);
    expect((await retry).result.kind).toBe('done');
    await first;
    expect(sent).toHaveLength(1);
  });
});

describe('Android: when a read may end a flight, and what it leaves', () => {
  beforeEach(() => {
    fakeClock();
  });

  it('a listener hears a flight ended by a read', async () => {
    const { id } = await unknownOutcome();
    const heard = vi.fn(() => currentFlight());
    subscribeFlight(heard);
    list = [];
    expect((await open()).flightId).toBe(id);
    expect(heard).toHaveBeenCalled();
    expect(heard).toHaveLastReturnedWith(null);
  });

  it('a run that ends in a stop never ends the flight, even with every listed purchase answered before', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    await open();
    list = [];
    const { id } = await unknownOutcome();
    list = [tx(T1, { isAcknowledged: true })];
    answer = () => R.error('pass_verification_unavailable', 503);
    const r = await open(X, false);
    expect(r.result.kind).toBe('applyFailed');
    expect(r.flightId).toBeUndefined();
    expect(currentFlight()?.id).toBe(id);
  });

  it('a run whose credential lost the memories while it ran never ends the flight', async () => {
    const { id } = await unknownOutcome();
    list = [];
    const xRead = deferred<unknown>();
    plugin.getPurchases.mockImplementationOnce(() => xRead.promise);
    const xRun = open(X);
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(2));
    // Y's run takes the memories before X's read returns.
    const yRun = open(Y);
    xRead.resolve({ purchases: [] });
    const x = await xRun;
    expect(x.result.kind).toBe('done');
    expect(x.flightId).toBeUndefined();
    expect(currentFlight()?.id).toBe(id);
    await yRun;
    expect(currentFlight()?.id).toBe(id);
  });

  it('a purchase listed before the sheet does not keep the flight, though its acknowledge failed', async () => {
    list = [tx(T1)];
    answer = () => R.already;
    plugin.acknowledgePurchase.mockRejectedValue(new Error('billing'));
    const { id } = await unknownOutcome();
    expect(plugin.consumePurchase).toHaveBeenCalledTimes(1);
    answer = () => R.applied;
    const r = await open();
    expect(sent).toHaveLength(2);
    expect(r.flightId).toBe(id);
    expect(currentFlight()).toBeNull();
  });

  it('a flight from a choice is ended by a read that shows only the purchases listed before', async () => {
    list = [tx(T1), tx(T2)];
    answer = (req) => (req.body.purchaseToken === T1 ? R.already : R.elsewhere(true));
    plugin.acknowledgePurchase.mockRejectedValue(new Error('billing'));
    expect((await buy()).result.kind).toBe('choice');
    const p = continueAfterChoice({ credential: X, view: CURRENT }) as Promise<FlowAnswer>;
    await sheetOpened();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive);
    const id = currentFlight()!.id;
    expect(currentFlight()?.outcomeUnknown).toBe(true);
    const r = await open();
    expect(r.flightId).toBe(id);
    expect(currentFlight()).toBeNull();
    sheets[0]!.reject(new Error('cancelled'));
    await p;
  });

  it('once the sheet has settled the outcome is known: a read does not end the flight', async () => {
    const { id, done } = await unknownOutcome();
    const held = deferred<Reply>();
    answer = () => held.promise;
    sheets[0]!.resolve(tx(T1));
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    expect(currentFlight()).toEqual({
      id,
      kind: 'purchase',
      phase: 'applying',
      outcomeUnknown: false,
      unknownAt: expect.any(Number),
    });
    list = [];
    expect((await open()).flightId).toBeUndefined();
    expect(currentFlight()?.id).toBe(id);
    held.resolve(R.applied);
    await done;
    expect(currentFlight()).toBeNull();
  });

  it('a late settle of a purchase the read answered as not applied sends nothing again', async () => {
    const { done } = await unknownOutcome();
    list = [tx(T1)];
    answer = () => R.error('purchase_invalid', 400);
    expect((await open()).result.kind).toBe('notApplied');
    expect(currentFlight()).toBeNull();
    sheets[0]!.resolve(tx(T1));
    expect((await done).result.kind).toBe('done');
    expect(sent).toHaveLength(1);
  });

  it('a late settle that finishes while a newer flight runs leaves the newer mark up', async () => {
    const { done } = await unknownOutcome();
    list = [];
    await open();
    const newer = buy();
    await sheetOpened(2);
    const second = currentFlight();
    // Acknowledged already: the late send waits for nothing in the store queue.
    sheets[0]!.resolve(tx(T1, { isAcknowledged: true }));
    await done;
    expect(sent).toHaveLength(1);
    expect(currentFlight()).toEqual(second);
    sheets[1]!.reject(new Error('cancelled'));
    await newer;
    expect(currentFlight()).toBeNull();
  });
});

describe('time in the store queue is not sheet time', () => {
  it('a sheet still waiting behind another store call never reads as unknown', async () => {
    const ack = deferred<unknown>();
    plugin.acknowledgePurchase.mockReturnValue(ack.promise);
    // The buy's read puts another store call in the queue ahead of the sheet.
    plugin.getPurchases.mockImplementationOnce(async () => {
      await Promise.resolve();
      void acknowledgePass(T2);
      return { purchases: [] };
    });
    const p = buy();
    await vi.waitFor(() => expect(currentFlight()?.phase).toBe('purchasing'));
    await tick();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(currentFlight()?.outcomeUnknown).toBe(false);
    expect(currentFlight()?.unknownAt).toBeNull();
    ack.resolve(undefined);
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await p;
  });
});
