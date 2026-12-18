/**
 * The pass purchase procedure and the send on open on Android
 * (docs/architecture/managed-clubs.md §9): when a purchase is acknowledged,
 * consumed, bought, and sent, and with which credential. The store plugin and
 * the Club server are fakes; every value is made up (./__fixtures__/wire.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { plugin, device } = vi.hoisted(() => ({
  plugin: {
    getPurchases: vi.fn(),
    getProduct: vi.fn(),
    purchaseProduct: vi.fn(),
    acknowledgePurchase: vi.fn(),
    consumePurchase: vi.fn(),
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
/** Set to make reading the stored owner key throw. */
const ownerRead = vi.hoisted(() => ({ fails: false }));
vi.mock('../../storage/connections', async (original) => {
  const actual = await original<typeof import('../../storage/connections')>();
  return {
    ...actual,
    loadManagedOwner: (...args: Parameters<typeof actual.loadManagedOwner>) =>
      ownerRead.fails ? Promise.reject(new Error('storage')) : actual.loadManagedOwner(...args),
  };
});

import { resetStoreQueueForTesting } from '../../../monetization/storeQueue';
import { saveManagedOwner } from '../../storage/connections';
import { validatePasses } from '../passesApi';
import {
  continueAfterChoice,
  currentFlight,
  dropChoice,
  prepareAndBuy,
  resetPassFlowForTesting,
  setConsumeRevokedForTesting,
  syncOnOpen,
  type EnabledView,
  type FlowAnswer,
  type PassCredential,
} from './flow';
import {
  activateApplied,
  activatePending,
  ANDROID_TOKEN,
  basicOwner,
  BINDING,
  boundElsewhereBody,
  errorBody,
  ORIGIN,
  OWNER_TOKEN,
  passesAfterPurchase,
  passesOpenTrial,
  passesSalesEnded,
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

type Reply = { status: number; body: unknown; api?: string } | 'unreachable';
type Sent = { auth: string; body: Record<string, unknown> };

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
  elsewhere: (appliedElsewhere: boolean): Reply => ({
    status: 409,
    body: boundElsewhereBody(appliedElsewhere),
  }),
  unsupported: { status: 200, body: {}, api: '2' } as Reply,
  /** A 200 whose body fails validation: no space. */
  badBody: {
    status: 200,
    body: { ...activateApplied, limits: { maxClubs: 9, maxMembersPerClub: 50 } },
  } as Reply,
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

async function router(_url: string, init: RequestInit): Promise<Response> {
  const headers = init.headers as Record<string, string>;
  const req: Sent = {
    auth: headers.Authorization ?? '',
    body: JSON.parse(init.body as string) as Record<string, unknown>,
  };
  sent.push(req);
  const reply = await answer(req);
  if (reply === 'unreachable') throw new TypeError('network down');
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { 'X-Club-Api': reply.api ?? '1' },
  });
}

const tokensSent = () => sent.map((s) => s.body.purchaseToken);
const ackedTokens = () =>
  plugin.acknowledgePurchase.mock.calls.map(
    (c) => (c[0] as { purchaseToken: string }).purchaseToken,
  );
const consumedTokens = () =>
  plugin.consumePurchase.mock.calls.map((c) => (c[0] as { purchaseToken: string }).purchaseToken);
const bearer = (c: PassCredential) => `Bearer ${c.ownerToken}`;
const sheetOpened = (n = 1) => vi.waitFor(() => expect(sheets.length).toBe(n));
const buy = (view: EnabledView = CURRENT) =>
  prepareAndBuy({ credential: X, view }) as Promise<FlowAnswer>;
const open = (c: PassCredential = X, skipRemembered = true, view: EnabledView = VIEW) =>
  syncOnOpen({ credential: c, view, skipRemembered });

beforeEach(async () => {
  device.platform = 'android';
  ownerRead.fails = false;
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
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// ---- purchase ------------------------------------------------------------

describe('the purchase on Android', () => {
  it('buys and acknowledges a short pass without consuming the annual recovery token', async () => {
    const productIdentifier = 'club_pass_30d';
    list = [tx(T1)];
    const next = prepareAndBuy({
      credential: X,
      view: { ...CURRENT, shortProducts: { ios: productIdentifier, android: productIdentifier } },
      term: 'short',
    });
    await sheetOpened();
    expect(plugin.purchaseProduct).toHaveBeenCalledWith(
      expect.objectContaining({
        productIdentifier,
        autoAcknowledgePurchases: false,
        appAccountToken: BINDING,
      }),
    );
    sheets[0]!.resolve(tx(T2, { productIdentifier }));
    await next;
    expect(ackedTokens()).toEqual([T2]);
    expect(tokensSent()).toEqual([T2]);
    expect(consumedTokens()).toEqual([]);
  });
  it('buys with the binding and no auto-acknowledge, sends it, acknowledges before answering', async () => {
    const ack = deferred<unknown>();
    plugin.acknowledgePurchase.mockReturnValue(ack.promise);
    const answerPromise = buy();
    let resolved = false;
    void answerPromise.then(() => (resolved = true));
    await sheetOpened();
    expect(plugin.purchaseProduct).toHaveBeenCalledWith({
      productIdentifier: PRODUCT,
      productType: 'inapp',
      appAccountToken: BINDING,
      autoAcknowledgePurchases: false,
    });
    const args = plugin.purchaseProduct.mock.calls[0]![0] as Record<string, unknown>;
    expect('isConsumable' in args).toBe(false);
    sheets[0]!.resolve(tx(T1));
    await vi.waitFor(() => expect(ackedTokens()).toEqual([T1]));
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body).toEqual({ platform: 'android', purchaseToken: T1 });
    expect(resolved).toBe(false);
    ack.resolve(undefined);
    const r = await answerPromise;
    expect(r.credential).toEqual(X);
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });

  it('a preconsume answered applied buys nothing: acknowledge, then done with its body', async () => {
    list = [tx(T1)];
    answer = () => R.applied;
    const r = await buy();
    expect(sent[0]!.body).toEqual({ platform: 'android', purchaseToken: T1, preconsume: true });
    expect(ackedTokens()).toEqual([T1]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
  });

  it('a preconsume answered already-applied is acknowledged, consumed, then the sheet opens', async () => {
    list = [tx(T1)];
    answer = () => R.already;
    const p = buy();
    await sheetOpened();
    expect(ackedTokens()).toEqual([T1]);
    expect(consumedTokens()).toEqual([T1]);
    const ackOrder = plugin.acknowledgePurchase.mock.invocationCallOrder[0]!;
    expect(ackOrder).toBeLessThan(plugin.consumePurchase.mock.invocationCallOrder[0]!);
    expect(plugin.consumePurchase.mock.invocationCallOrder[0]!).toBeLessThan(
      plugin.purchaseProduct.mock.invocationCallOrder[0]!,
    );
    sheets[0]!.reject(new Error('cancelled'));
    list = [];
    const r = await p;
    // The preconsume's 200 owes a re-read; its body, from before the sheet, is dropped.
    expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
  });

  it('a revoked purchase is consumed before buying while the switch is on, and not when off', async () => {
    list = [tx(T1)];
    answer = () => R.error('pass_revoked', 409);
    const on = buy();
    await sheetOpened();
    expect(consumedTokens()).toEqual([T1]);
    expect(ackedTokens()).toEqual([]);
    list = [];
    sheets[0]!.reject(new Error('cancelled'));
    await on;
    resetPassFlowForTesting();
    list = [tx(T1)];
    plugin.consumePurchase.mockClear();
    setConsumeRevokedForTesting(false);
    const off = buy();
    await sheetOpened(2);
    expect(consumedTokens()).toEqual([]);
    sheets[1]!.reject(new Error('cancelled'));
    await off;
  });

  it('a purchase applied elsewhere asks the owner, and is consumed only after the choice', async () => {
    list = [tx(T1)];
    answer = () => R.elsewhere(true);
    const r = await buy();
    expect(r.result).toEqual({ kind: 'choice', canBuyHere: true, refresh: true, space: null });
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(currentFlight()).toBeNull();
    const p = continueAfterChoice({ credential: X, view: VIEW }) as Promise<FlowAnswer>;
    await sheetOpened();
    expect(consumedTokens()).toEqual([T1]);
    sheets[0]!.reject(new Error('cancelled'));
    list = [];
    expect((await p).result).toEqual({ kind: 'done', refresh: true, space: null });
  });

  it('a preconsume answered revoked owes a re-read: a cancelled sheet after it is done with refresh', async () => {
    list = [tx(T1)];
    answer = () => R.error('pass_revoked', 409);
    const p = buy();
    await sheetOpened();
    list = [];
    sheets[0]!.reject(new Error('cancelled'));
    expect((await p).result).toEqual({ kind: 'done', refresh: true, space: null });
  });

  it('the choice offers no purchase here when the contract is not purchasable, sales open or not', async () => {
    list = [tx(T1)];
    answer = () => R.elsewhere(true);
    const full: EnabledView = { ...CURRENT, sales: 'open', purchasable: false };
    expect((await buy(full)).result).toMatchObject({ kind: 'choice', canBuyHere: false });
    const ended = validatePasses(passesSalesEnded) as EnabledView;
    expect((await buy(ended)).result).toMatchObject({ kind: 'choice', canBuyHere: false });
  });

  it('a preconsume already-applied with an end date the screen has not seen ends done, before consuming', async () => {
    list = [tx(T1)];
    answer = () => R.already;
    const r = await buy(VIEW);
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
    expect(ackedTokens()).toEqual([T1]);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a preconsume already-applied whose body fails validation ends done, before consuming', async () => {
    list = [tx(T1)];
    answer = () => ({
      status: 200,
      body: {
        ...activateApplied,
        result: 'already-applied',
        limits: { maxClubs: 9, maxMembersPerClub: 50 },
      },
    });
    const r = await buy();
    expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('after consuming, a rejected sheet: a new purchase is sent, the consumed one listed again is not', async () => {
    list = [tx(T1)];
    answer = (req) => (req.body.preconsume ? R.already : R.applied);
    const p = buy();
    await sheetOpened();
    expect(consumedTokens()).toEqual([T1]);
    list = [tx(T1, { isAcknowledged: true }), tx(T2)];
    sheets[0]!.reject(new Error('cancelled'));
    const r = await p;
    expect(sent.map((s) => [s.body.purchaseToken, s.body.preconsume])).toEqual([
      [T1, true],
      [T2, undefined],
    ]);
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
  });

  it('a rejected sheet and a list that cannot be read after it: storeUnavailable', async () => {
    const p = buy();
    await sheetOpened();
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    sheets[0]!.reject(new Error('cancelled'));
    expect((await p).result).toEqual({ kind: 'storeUnavailable', refresh: false, space: null });
    expect(sent).toEqual([]);
  });

  it('continuing a choice made for another credential consumes nothing', async () => {
    list = [tx(T1)];
    answer = () => R.elsewhere(true);
    await buy();
    await saveManagedOwner(Y);
    const r = await continueAfterChoice({ credential: Y, view: VIEW });
    expect(r?.result).toEqual({ kind: 'credentialChanged', refresh: false, space: null });
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it.each<[string, Reply, string]>([
    ['202', R.pending, 'pendingStore'],
    ['400 purchase_invalid', R.error('purchase_invalid', 400), 'notApplied'],
    ['400 invalid_request', R.error('invalid_request', 400), 'notApplied'],
    ['413', R.error('too_large', 413), 'notApplied'],
    ['409 elsewhere false', R.elsewhere(false), 'notApplied'],
    ['409 unbound', R.error('pass_unbound', 409), 'notApplied'],
    ['429', R.error('rate_limited', 429), 'applyFailed'],
    ['503', R.error('pass_verification_unavailable', 503), 'applyFailed'],
    ['500', R.error('internal_error', 500), 'applyFailed'],
    ['no answer', 'unreachable', 'applyFailed'],
    ['401', R.error('unauthorized', 401), 'unauthorized'],
    ['404', R.error('passes_disabled', 404), 'unavailable'],
    ['an unknown API version', R.unsupported, 'unsupported'],
  ])(
    'a preconsume answered %s neither consumes nor buys nor acknowledges',
    async (_n, reply, kind) => {
      list = [tx(T1)];
      answer = () => reply;
      const r = await buy();
      expect(r.result.kind).toBe(kind);
      expect(r.result.refresh).toBe(false);
      expect(plugin.consumePurchase).not.toHaveBeenCalled();
      expect(plugin.purchaseProduct).not.toHaveBeenCalled();
      expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    },
  );

  it.each<[string, Reply, string]>([
    ['202', R.pending, 'pendingStore'],
    ['409 unbound', R.error('pass_unbound', 409), 'notApplied'],
    ['503', R.error('pass_verification_unavailable', 503), 'applyFailed'],
    ['401', R.error('unauthorized', 401), 'unauthorized'],
    ['404', R.error('passes_disabled', 404), 'unavailable'],
    ['an unknown API version', R.unsupported, 'unsupported'],
  ])('a stop at %s after an earlier preconsume 200 carries that 200', async (_n, reply, kind) => {
    list = [tx(T1), tx(T2)];
    answer = (req) => (req.body.purchaseToken === T1 ? R.already : reply);
    const r = await buy();
    expect(r.result.kind).toBe(kind);
    expect(r.result.refresh).toBe(true);
    expect(r.result.space?.owner).toEqual(basicOwner);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a choice after an earlier 200 carries that 200', async () => {
    list = [tx(T1), tx(T2)];
    answer = (req) => (req.body.purchaseToken === T1 ? R.already : R.elsewhere(true));
    const r = await buy();
    expect(r.result).toMatchObject({ kind: 'choice', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
  });

  it('a preconsume 200 then a failed consume stops with done, carrying the 200, and buys nothing', async () => {
    list = [tx(T1)];
    answer = () => R.already;
    plugin.consumePurchase.mockRejectedValue(new Error('billing'));
    const r = await buy();
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
  });

  it('a stray purchase handed back by consume is a failure: no purchase', async () => {
    list = [tx(T1)];
    answer = () => R.already;
    plugin.consumePurchase.mockResolvedValue({ purchaseToken: 'stray' });
    const r = await buy();
    expect(r.result.kind).toBe('done');
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a list that is not an array buys nothing: storeUnavailable', async () => {
    plugin.getPurchases.mockResolvedValue({ purchases: tx(T1) });
    const r = await buy();
    expect(r.result).toEqual({ kind: 'storeUnavailable', refresh: false, space: null });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('a pending purchase in the list is never sent and nothing is bought', async () => {
    list = [tx(T1, { purchaseState: '2' })];
    const r = await buy();
    expect(r.result).toEqual({ kind: 'pendingStore', refresh: false, space: null });
    expect(sent).toEqual([]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a purchase whose token fails the form check is never sent: notApplied, nothing consumed', async () => {
    list = [tx('bad token')];
    const r = await buy();
    expect(r.result.kind).toBe('notApplied');
    expect(sent).toEqual([]);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('an empty list, a refused sheet, and the old purchase shown after: sent, done with refresh', async () => {
    answer = () => R.already;
    const p = buy();
    await sheetOpened();
    list = [tx(T1, { isAcknowledged: true })];
    sheets[0]!.reject(new Error('already owned'));
    const r = await p;
    expect(tokensSent()).toEqual([T1]);
    expect(sent[0]!.body.preconsume).toBeUndefined();
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
  });

  it('after a refused sheet, a purchase that was listed before is not sent again', async () => {
    setConsumeRevokedForTesting(false);
    list = [tx(T1)];
    answer = () => R.error('pass_revoked', 409);
    const p = buy();
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    const r = await p;
    expect(sent).toHaveLength(1);
    expect(sent[0]!.body.preconsume).toBe(true);
    expect(r.result.kind).toBe('done');
  });

  it('a new pending purchase after a refused sheet is pendingStore', async () => {
    const p = buy();
    await sheetOpened();
    list = [tx(T1, { purchaseState: '2' })];
    sheets[0]!.reject(new Error('pending'));
    expect((await p).result.kind).toBe('pendingStore');
    expect(sent).toEqual([]);
  });

  it('another product handed back by the sheet sends nothing', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx(T1, { productIdentifier: 'remove_ads' }));
    const r = await p;
    expect(r.result.kind).toBe('done');
    expect(sent).toEqual([]);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
  });

  it('401 while checking: saved only when a checked purchase is unacknowledged without a 200', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    answer = () => R.error('unauthorized', 401);
    expect((await buy()).result).toMatchObject({ kind: 'unauthorized', saved: false });
    resetPassFlowForTesting();
    list = [tx(T1)];
    expect((await buy()).result).toMatchObject({ kind: 'unauthorized', saved: true });
  });

  it('a credential change before the sheet buys nothing', async () => {
    plugin.getPurchases.mockImplementation(async () => {
      await saveManagedOwner(Y);
      return { purchases: [] };
    });
    const r = await buy();
    expect(r.result).toEqual({ kind: 'credentialChanged', refresh: false, space: null });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a credential change between two preconsume sends sends no more', async () => {
    list = [tx(T1), tx(T2)];
    answer = async () => {
      await saveManagedOwner(Y);
      return R.already;
    };
    const r = await buy();
    expect(tokensSent()).toEqual([T1]);
    expect(r.result).toMatchObject({ kind: 'credentialChanged', refresh: true });
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a credential change before consuming consumes nothing', async () => {
    list = [tx(T1)];
    plugin.acknowledgePurchase.mockImplementation(async () => {
      await saveManagedOwner(Y);
    });
    answer = () => R.already;
    const r = await buy();
    expect(r.result.kind).toBe('credentialChanged');
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a credential change during the sheet: the purchase is sent and acknowledged with the old one', async () => {
    const p = buy();
    await sheetOpened();
    await saveManagedOwner(Y);
    sheets[0]!.resolve(tx(T1));
    const r = await p;
    expect(sent.map((s) => s.auth)).toEqual([bearer(X)]);
    expect(ackedTokens()).toEqual([T1]);
    expect(r.credential).toEqual(X);
    expect(r.result.kind).toBe('done');
  });

  it('the just-bought send: every answer and what it finishes', async () => {
    const cases: Array<[Reply, Record<string, unknown>]> = [
      [R.pending, { kind: 'pendingStore', refresh: false }],
      [R.error('purchase_invalid', 400), { kind: 'notApplied', refresh: false }],
      [R.elsewhere(true), { kind: 'done', refresh: true, space: null }],
      [R.error('pass_revoked', 409), { kind: 'done', refresh: true, space: null }],
      [R.error('unauthorized', 401), { kind: 'unauthorized', saved: true }],
      [R.error('passes_disabled', 404), { kind: 'unavailable' }],
      [
        R.error('rate_limited', 429),
        { kind: 'applyFailed', code: 'rate_limited', unapplied: true },
      ],
      [R.unsupported, { kind: 'unsupported', saved: true }],
    ];
    for (const [reply, expected] of cases) {
      resetPassFlowForTesting();
      resetStoreQueueForTesting();
      sheets = [];
      answer = () => reply;
      const p = buy();
      await sheetOpened();
      sheets[0]!.resolve(tx(T1));
      expect((await p).result).toMatchObject(expected);
    }
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
  });
});

// ---- the send on open ------------------------------------------------------

describe('the send on open on Android', () => {
  it('acknowledges after a 200 only, also when the body does not validate', async () => {
    list = [tx(T1)];
    answer = () => ({
      status: 200,
      body: { ...activateApplied, limits: { maxClubs: 9, maxMembersPerClub: 50 } },
    });
    const r = await open();
    expect(ackedTokens()).toEqual([T1]);
    expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
  });

  it.each<[string, Reply]>([
    ['409 elsewhere true', R.elsewhere(true)],
    ['409 elsewhere false', R.elsewhere(false)],
    ['409 revoked', R.error('pass_revoked', 409)],
    ['202', R.pending],
  ])('never acknowledges on %s', async (_n, reply) => {
    list = [tx(T1)];
    answer = () => reply;
    await open();
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });

  it('a purchase list that cannot be read, on open and on Retry: storeUnavailable', async () => {
    plugin.getPurchases.mockRejectedValue(new Error('store'));
    expect((await open()).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
    expect((await open(X, false)).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
    expect(sent).toEqual([]);
  });

  it('a list Play answered with a failure: storeUnavailable on open, no request, and no sheet at Buy', async () => {
    plugin.getPurchases.mockImplementation(() =>
      Promise.resolve({ purchases: [tx(T1)], queryFailed: true }),
    );
    expect((await open()).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
    expect((await buy()).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
    expect(sent).toEqual([]);
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it.each<[string, Reply]>([
    ['400 purchase_invalid', R.error('purchase_invalid', 400)],
    ['409 unbound', R.error('pass_unbound', 409)],
    ['409 elsewhere false', R.elsewhere(false)],
  ])(
    'a purchase answered %s is not applied: notApplied, and again on reopen without a request',
    async (_n, reply) => {
      list = [tx(T1, { isAcknowledged: true })];
      answer = () => reply;
      expect((await open()).result).toEqual({ kind: 'notApplied', refresh: false, space: null });
      expect((await open(X, true)).result).toEqual({
        kind: 'notApplied',
        refresh: false,
        space: null,
      });
      expect(sent).toHaveLength(1);
    },
  );

  it('a purchase with nothing to send is not applied either: notApplied, no request', async () => {
    // A token with a space in it is never sent: the purchase has no proof.
    list = [tx('not a token', { isAcknowledged: true })];
    expect((await open()).result).toEqual({ kind: 'notApplied', refresh: false, space: null });
    expect(sent).toHaveLength(0);
  });

  it('a not-applied purchase does not stop the run: a later purchase is still sent', async () => {
    list = [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })];
    answer = (req) =>
      req.body.purchaseToken === T1 ? R.error('purchase_invalid', 400) : R.applied;
    const r = await open();
    expect(tokensSent()).toEqual([T1, T2]);
    expect(r.result).toMatchObject({ kind: 'notApplied', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
  });

  it('a later purchase’s stop wins over a not-applied one', async () => {
    list = [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })];
    answer = (req) =>
      req.body.purchaseToken === T1
        ? R.error('purchase_invalid', 400)
        : R.error('pass_verification_unavailable', 503);
    expect((await open()).result).toMatchObject({ kind: 'applyFailed' });
  });

  it('a pending purchase’s pendingStore wins over a not-applied one', async () => {
    list = [tx(T1, { isAcknowledged: true }), tx(T2, { purchaseState: '2' })];
    answer = () => R.error('purchase_invalid', 400);
    expect((await open()).result.kind).toBe('pendingStore');
  });

  it.each<[string, Reply]>([
    ['a 200', R.already],
    ['revoked', R.error('pass_revoked', 409)],
    ['applied to another contract', R.elsewhere(true)],
  ])(
    'a purchase remembered as answered by %s never makes a reopen notApplied',
    async (_n, reply) => {
      list = [tx(T1, { isAcknowledged: true })];
      answer = () => reply;
      expect((await open()).result.kind).toBe('done');
      expect((await open()).result).toEqual({ kind: 'done', refresh: false, space: null });
      expect(sent).toHaveLength(1);
    },
  );

  it.each<[string, Reply]>([
    ['400 purchase_invalid', R.error('purchase_invalid', 400)],
    ['409 unbound', R.error('pass_unbound', 409)],
    ['409 elsewhere false', R.elsewhere(false)],
  ])('a shared answer %s makes the run that shared it notApplied too', async (_n, reply) => {
    list = [tx(T1, { isAcknowledged: true })];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const a = open(X, true);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const b = open(X, false);
    await new Promise((r) => setTimeout(r, 20));
    held.resolve(reply);
    expect((await a).result.kind).toBe('notApplied');
    expect((await b).result.kind).toBe('notApplied');
    expect(sent).toHaveLength(1);
  });

  it('revoked and applied-elsewhere answers are silent', async () => {
    list = [tx(T1), tx(T2)];
    answer = (req) =>
      req.body.purchaseToken === T1 ? R.error('pass_revoked', 409) : R.elsewhere(true);
    const r = await open();
    expect(r.result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(tokensSent()).toEqual([T1, T2]);
  });

  it('a pending purchase is never sent, and reads pendingStore', async () => {
    list = [tx(T1, { purchaseState: '2' })];
    const r = await open();
    expect(sent).toEqual([]);
    expect(r.result.kind).toBe('pendingStore');
  });

  it('a token that fails the form check is never sent', async () => {
    list = [tx('bad token'), tx(T1, { isAcknowledged: true })];
    await open();
    expect(tokensSent()).toEqual([T1]);
  });

  it('a 200 with the expiry unchanged owes no re-read; a moved expiry does', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    const same = validatePasses(passesAfterPurchase) as EnabledView;
    expect((await open(X, false, same)).result.refresh).toBe(false);
    expect((await open(X, false, VIEW)).result.refresh).toBe(true);
  });

  it.each<[string, Reply, Record<string, unknown>]>([
    ['202', R.pending, { kind: 'pendingStore' }],
    ['429', R.error('rate_limited', 429), { kind: 'applyFailed', code: 'rate_limited' }],
    ['an unknown API version', R.unsupported, { kind: 'unsupported' }],
    ['401', R.error('unauthorized', 401), { kind: 'unauthorized', saved: false }],
    ['404', R.error('passes_disabled', 404), { kind: 'unavailable' }],
  ])('a stop at %s after an earlier 200 carries that 200', async (_n, reply, expected) => {
    list = [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })];
    answer = (req) => (req.body.purchaseToken === T1 ? R.applied : reply);
    const r = await open();
    expect(r.result).toMatchObject({ ...expected, refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
  });

  it('reopening skips answered and resend ids; Retry sends both', async () => {
    list = [tx(T1), tx(T2)];
    answer = (req) => (req.body.purchaseToken === T1 ? R.elsewhere(true) : R.elsewhere(false));
    await open();
    expect(sent).toHaveLength(2);
    await open(X, true);
    expect(sent).toHaveLength(2);
    await open(X, false);
    expect(tokensSent().slice(2)).toEqual([T1, T2]);
  });

  it('an acknowledge that times out: the run goes on, no re-read, and the id is sent again on reopen', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    list = [tx(T1)];
    plugin.acknowledgePurchase.mockReturnValue(new Promise(() => undefined));
    const p = open();
    await vi.waitFor(() => expect(plugin.acknowledgePurchase).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(15_000);
    const r = await p;
    expect(r.result.kind).toBe('done');
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    resetStoreQueueForTesting();
    plugin.acknowledgePurchase.mockResolvedValue(undefined);
    await open();
    expect(tokensSent()).toEqual([T1, T1]);
  });

  it('first temporary failure: unapplied while unacknowledged, not when acknowledged', async () => {
    answer = () => R.error('pass_verification_unavailable', 503);
    list = [tx(T1)];
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
    resetPassFlowForTesting();
    list = [tx(T1, { isAcknowledged: true })];
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: false });
  });

  it('an unknown API version: no acknowledge or consume, and the same launch sends nothing more there', async () => {
    list = [tx(T1)];
    answer = () => R.unsupported;
    expect((await open()).result).toMatchObject({ kind: 'unsupported', saved: true });
    const again = await open(X, false);
    expect(again.result).toEqual({
      kind: 'unsupported',
      saved: false,
      refresh: false,
      space: null,
    });
    expect(sent).toHaveLength(1);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });
});

// ---- credentials and memories --------------------------------------------

describe('memories belong to one credential', () => {
  it('an answer remembered under Y does not stop X from sending on reopen', async () => {
    list = [tx(T1)];
    answer = () => R.elsewhere(true);
    await open(Y);
    await open(X, true);
    expect(sent.map((s) => s.auth)).toEqual([bearer(Y), bearer(X)]);
  });

  it('X after Y: memories emptied, so X reopens and sends again even after Y answered twice', async () => {
    list = [tx(T1)];
    answer = () => R.error('purchase_invalid', 400);
    await open(Y);
    await open(Y, true);
    expect(sent).toHaveLength(1);
    await open(X, true);
    expect(sent).toHaveLength(2);
  });

  it('a Y run in flight when X took the memories adds nothing to them and skips nothing by them', async () => {
    const yT1 = deferred<Reply>();
    answer = (req) => {
      if (req.auth === bearer(Y)) return req.body.purchaseToken === T1 ? yT1.promise : R.pending;
      return R.error('purchase_invalid', 400);
    };
    list = [tx(T1), tx(T2)];
    const yRun = open(Y);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    list = [tx(T2)];
    await open(X);
    expect(sent.map((s) => [s.auth, s.body.purchaseToken])).toEqual([
      [bearer(Y), T1],
      [bearer(X), T2],
    ]);
    list = [tx(T1), tx(T2)];
    yT1.resolve(R.elsewhere(true));
    await yRun;
    // Y sent T2 although X remembered it.
    expect(sent[2]).toMatchObject({ auth: bearer(Y), body: { purchaseToken: T2 } });
    // Y's elsewhere answer for T1 is not X's: X sends T1, and skips its own T2.
    await open(X, true);
    expect(sent.slice(3).map((s) => [s.auth, s.body.purchaseToken])).toEqual([[bearer(X), T1]]);
  });
});

describe('one proof in one request at a time', () => {
  it('another credential’s preconsume waits for an open send, then sends its own and adopts nothing', async () => {
    await saveManagedOwner(Y);
    list = [tx(T1)];
    const first = deferred<Reply>();
    answer = (req) => (req.auth === bearer(X) ? first.promise : R.elsewhere(false));
    const xRun = open(X);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const yBuy = prepareAndBuy({ credential: Y, view: VIEW }) as Promise<FlowAnswer>;
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
    first.resolve(R.already);
    const y = await yBuy;
    await xRun;
    expect(sent.map((s) => [s.auth, s.body.preconsume])).toEqual([
      [bearer(X), undefined],
      [bearer(Y), true],
    ]);
    expect(y.credential).toEqual(Y);
    expect(y.result).toEqual({ kind: 'notApplied', refresh: false, space: null });
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a preconsume waiting for an open send sends nothing once that send is answered in an unknown API version', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const a = open(X, true);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const b = buy();
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
    held.resolve(R.unsupported);
    expect((await a).result.kind).toBe('unsupported');
    // The same stop as a preconsume answered in that version itself.
    expect((await b).result).toEqual({
      kind: 'unsupported',
      saved: false,
      refresh: false,
      space: null,
    });
    expect(sent).toHaveLength(1);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('the same credential and kind share one request', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const a = open(X, true);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const b = open(X, false);
    await new Promise((r) => setTimeout(r, 20));
    held.resolve(R.applied);
    expect((await a).result.kind).toBe('done');
    expect((await b).result).toMatchObject({ kind: 'done', refresh: true });
    expect(sent).toHaveLength(1);
  });

  it('the same credential, open send then preconsume: two requests, one after the other', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    const held = deferred<Reply>();
    let calls = 0;
    answer = () => (++calls === 1 ? held.promise : R.already);
    const a = open(X, true);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const b = buy();
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
    held.resolve(R.already);
    await a;
    await sheetOpened();
    expect(sent.map((s) => s.body.preconsume)).toEqual([undefined, true]);
    expect(consumedTokens()).toEqual([T1]);
    sheets[0]!.reject(new Error('cancelled'));
    list = [];
    await b;
  });
});

// ---- what each step needs before it goes on ----------------------------------

describe('the stored key before the store is touched', () => {
  it('a key changed before Buy stops the purchase before the list is read', async () => {
    await saveManagedOwner(Y);
    const r = await buy();
    expect(r.result).toEqual({ kind: 'credentialChanged', refresh: false, space: null });
    expect(plugin.getPurchases).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a stored key of another origin with the same token counts as changed', async () => {
    await saveManagedOwner({ origin: 'https://other.example.com', ownerToken: OWNER_TOKEN });
    expect((await buy()).result.kind).toBe('credentialChanged');
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a stored key that cannot be read counts as changed: nothing is read or bought', async () => {
    ownerRead.fails = true;
    expect((await buy()).result.kind).toBe('credentialChanged');
    expect(plugin.getPurchases).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });
});

describe('the sends and what they carry', () => {
  it('a send that throws before any request is a temporary failure, not a final answer', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    // An origin that carries a path: the send throws before any request is made.
    const elsewhere: PassCredential = { origin: `${ORIGIN}/path`, ownerToken: OWNER_TOKEN };
    const r = await open(elsewhere);
    expect(r.result).toMatchObject({ kind: 'applyFailed', code: 'internal_error' });
    expect(sent).toEqual([]);
  });

  it.each<[string, Reply, Reply]>([
    ['a body that fails validation, then one with the expiry unchanged', R.badBody, R.applied],
    ['a body with the expiry unchanged, then one that fails validation', R.applied, R.badBody],
  ])(
    'on open, %s: the re-read stays owed and the space is the last 200’s body',
    async (_n, first, second) => {
      list = [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })];
      answer = (req) => (req.body.purchaseToken === T1 ? first : second);
      const r = await open(X, true, CURRENT);
      expect(r.result).toMatchObject({ kind: 'done', refresh: true });
      // A body that could not be used is not replaced by an older one.
      if (second === R.badBody) expect(r.result.space).toBeNull();
      else expect(r.result.space?.owner).toEqual(basicOwner);
    },
  );

  it('in a purchase a 200 owes a re-read even when the expiry is the one on screen', async () => {
    const p = buy(CURRENT);
    await sheetOpened();
    sheets[0]!.resolve(tx(T1));
    const r = await p;
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner.validUntil).toBe(CURRENT.owner.validUntil);
  });

  it('a stop on open ends the send: a later purchase is not sent', async () => {
    list = [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })];
    answer = () => R.error('pass_verification_unavailable', 503);
    expect((await open()).result.kind).toBe('applyFailed');
    expect(tokensSent()).toEqual([T1]);
  });

  it('a purchase from the sheet whose token fails the form check is not sent: notApplied', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('bad token'));
    expect((await p).result).toEqual({ kind: 'notApplied', refresh: false, space: null });
    expect(sent).toEqual([]);
  });

  it('the purchase’s own send goes even for a purchase this launch already answered', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    await open();
    expect(sent).toHaveLength(1);
    list = [];
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx(T1, { isAcknowledged: true }));
    expect((await p).result).toMatchObject({ kind: 'done', refresh: true });
    expect(sent).toHaveLength(2);
    expect(sent[1]!.body).toEqual({ platform: 'android', purchaseToken: T1 });
  });

  it('401 while checking is saved when an earlier checked purchase is unacknowledged without a 200', async () => {
    list = [tx(T1), tx(T2, { isAcknowledged: true })];
    answer = (req) =>
      req.body.purchaseToken === T1 ? R.error('pass_revoked', 409) : R.error('unauthorized', 401);
    expect((await buy()).result).toMatchObject({ kind: 'unauthorized', saved: true });
    expect(tokensSent()).toEqual([T1, T2]);
  });

  it('an unknown API version while checking is saved only for an unacknowledged purchase', async () => {
    list = [tx(T1)];
    answer = () => R.unsupported;
    expect((await buy()).result).toMatchObject({ kind: 'unsupported', saved: true });
    resetPassFlowForTesting();
    list = [tx(T1, { isAcknowledged: true })];
    expect((await buy()).result).toMatchObject({ kind: 'unsupported', saved: false });
  });

  it('a consume that times out opens no sheet', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    list = [tx(T1)];
    answer = () => R.already;
    plugin.consumePurchase.mockReturnValue(new Promise(() => undefined));
    const p = buy();
    await vi.waitFor(() => expect(plugin.consumePurchase).toHaveBeenCalled());
    await vi.advanceTimersByTimeAsync(15_000);
    expect((await p).result).toMatchObject({ kind: 'done', refresh: true });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a binding the contract cannot have calls no store: done, no line', async () => {
    const r = await buy({ ...CURRENT, binding: 'not-a-binding' });
    expect(r.result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });
});

describe('the choice', () => {
  /** T1 answered already-applied, T2 applied to another contract: a choice. */
  async function choice(): Promise<void> {
    list = [tx(T1), tx(T2)];
    answer = (req) => (req.body.purchaseToken === T1 ? R.already : R.elsewhere(true));
    expect((await buy()).result.kind).toBe('choice');
    expect(sent).toHaveLength(2);
  }

  it('continuing consumes every earlier candidate, carries the earlier re-read but not its body, and sends no listed purchase again', async () => {
    await choice();
    const p = continueAfterChoice({ credential: X, view: CURRENT }) as Promise<FlowAnswer>;
    await sheetOpened();
    expect(consumedTokens()).toEqual([T1, T2]);
    sheets[0]!.reject(new Error('cancelled'));
    const r = await p;
    expect(sent).toHaveLength(2);
    expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
  });

  describe('the body the choice was shown with is not carried past it', () => {
    /** The choice itself carries the already-applied body: the screen applies it then. */
    async function choiceWithBody(): Promise<void> {
      list = [tx(T1), tx(T2)];
      answer = (req) => (req.body.purchaseToken === T1 ? R.already : R.elsewhere(true));
      const r = await buy();
      expect(r.result).toMatchObject({ kind: 'choice', refresh: true });
      expect(r.result.space?.owner).toEqual(basicOwner);
    }

    it('a consume that fails ends done with the owed re-read and no body', async () => {
      await choiceWithBody();
      plugin.consumePurchase.mockRejectedValue(new Error('billing'));
      const r = (await continueAfterChoice({ credential: X, view: CURRENT })) as FlowAnswer;
      expect(plugin.purchaseProduct).not.toHaveBeenCalled();
      expect(r.result).toEqual({ kind: 'done', refresh: true, space: null });
    });

    it('a consume that times out ends done with the owed re-read and no body', async () => {
      await choiceWithBody();
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      plugin.consumePurchase.mockReturnValue(new Promise(() => undefined));
      const p = continueAfterChoice({ credential: X, view: CURRENT }) as Promise<FlowAnswer>;
      await vi.waitFor(() => expect(plugin.consumePurchase).toHaveBeenCalled());
      await vi.advanceTimersByTimeAsync(15_000);
      expect((await p).result).toEqual({ kind: 'done', refresh: true, space: null });
      expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    });

    it('a sheet the owner cancels after consuming ends done with the owed re-read and no body', async () => {
      await choiceWithBody();
      const p = continueAfterChoice({ credential: X, view: CURRENT }) as Promise<FlowAnswer>;
      await sheetOpened();
      sheets[0]!.reject(new Error('cancelled'));
      list = [];
      expect((await p).result).toEqual({ kind: 'done', refresh: true, space: null });
    });
  });

  it('a choice is used once', async () => {
    await choice();
    const p = continueAfterChoice({ credential: X, view: CURRENT }) as Promise<FlowAnswer>;
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await p;
    const again = await continueAfterChoice({ credential: X, view: CURRENT });
    expect(again?.result.kind).toBe('credentialChanged');
    expect(plugin.consumePurchase).toHaveBeenCalledTimes(2);
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
  });

  it('Cancel discards the choice', async () => {
    await choice();
    dropChoice();
    const r = await continueAfterChoice({ credential: X, view: CURRENT });
    expect(r?.result.kind).toBe('credentialChanged');
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });

  it('a new purchase discards an earlier choice', async () => {
    await choice();
    list = [];
    const p = buy();
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await p;
    const r = await continueAfterChoice({ credential: X, view: CURRENT });
    expect(r?.result.kind).toBe('credentialChanged');
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
  });
});

it('does not open a sheet when sales are closed, the time limit is reached, or the product changed', async () => {
  await buy({ ...VIEW, sales: 'ended', purchasable: false });
  await buy({ ...VIEW, purchasable: false });
  expect(await buy({ ...VIEW, products: { ios: 'other', android: 'other' } })).toBeNull();
  expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  expect(plugin.consumePurchase).not.toHaveBeenCalled();
});
it('does not confuse another term arriving during cancellation with the selected product', async () => {
  const p = buy();
  await sheetOpened();
  list = [tx('other', { productIdentifier: 'club_pass_7d' })];
  sheets[0]!.reject(new Error('cancelled'));
  await p;
  expect(sent).toEqual([]);
  expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
});
