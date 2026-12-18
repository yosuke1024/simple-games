/**
 * The pass purchase procedure and the send on open on iOS
 * (docs/architecture/managed-clubs.md §9): which transactions are sent, in what
 * order, and what a purchase finishes with. iOS never acknowledges or consumes:
 * the plugin finishes the transaction at purchase. The store plugin and the
 * Club server are fakes; every value is made up (./__fixtures__/wire.ts).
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
  device: { platform: 'ios' },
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

import { resetStoreQueueForTesting } from '../../../monetization/storeQueue';
import { saveManagedOwner } from '../../storage/connections';
import { validatePasses } from '../passesApi';
import {
  currentFlight,
  prepareAndBuy,
  productMatches,
  resetPassFlowForTesting,
  subscribeFlight,
  syncOnOpen,
  type EnabledView,
  type FlowAnswer,
  type PassCredential,
} from './flow';
import {
  activateApplied,
  basicOwner,
  BINDING,
  boundElsewhereBody,
  errorBody,
  ORIGIN,
  OWNER_TOKEN,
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

type Reply = { status: number; body: unknown; api?: string } | 'unreachable';
type Sent = { auth: string; body: Record<string, unknown> };

const X: PassCredential = { origin: ORIGIN, ownerToken: OWNER_TOKEN };
const VIEW = validatePasses(passesOpenTrial) as EnabledView;
const OTHER_BINDING = '11111111-2222-4333-8444-555555555555';

const R = {
  applied: { status: 200, body: activateApplied } as Reply,
  already: { status: 200, body: { ...activateApplied, result: 'already-applied' } } as Reply,
  error: (code: string, status: number): Reply => ({ status, body: errorBody(code) }),
  elsewhere: (appliedElsewhere: boolean): Reply => ({
    status: 409,
    body: boundElsewhereBody(appliedElsewhere),
  }),
};

let list: unknown[] = [];
let sent: Sent[] = [];
let sheets: Deferred<unknown>[] = [];
let answer: (req: Sent) => Reply | Promise<Reply> = () => R.applied;

/** A made-up signed transaction per id, so a request tells which one was sent. */
const jws = (id: string) => `aaaa.bbbb.${id}`;
const tx = (id: string, over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  transactionId: id,
  jwsRepresentation: jws(id),
  appAccountToken: BINDING,
  purchaseDate: '2026-12-01T00:00:00.000Z',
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

const signedSent = () => sent.map((s) => s.body.signedTransaction);
const sheetOpened = (n = 1) => vi.waitFor(() => expect(sheets.length).toBe(n));
const buy = (view: EnabledView = VIEW) =>
  prepareAndBuy({ credential: X, view }) as Promise<FlowAnswer>;
const open = (skipRemembered = true) => syncOnOpen({ credential: X, view: VIEW, skipRemembered });

beforeEach(async () => {
  device.platform = 'ios';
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
  vi.stubGlobal('fetch', vi.fn(router));
  await saveManagedOwner(X);
});

afterEach(() => {
  resetStoreQueueForTesting();
  resetPassFlowForTesting();
  vi.unstubAllGlobals();
});

// ---- the send on open ------------------------------------------------------

describe('the send on open on iOS', () => {
  it('reads current entitlements with no binding filter, and never acknowledges or consumes', async () => {
    list = [tx('1')];
    await open();
    expect(plugin.getPurchases).toHaveBeenCalledWith({
      productType: 'inapp',
      onlyCurrentEntitlements: true,
    });
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });

  it('sends only this contract’s transactions: another or no binding is skipped', async () => {
    list = [
      tx('1', { appAccountToken: OTHER_BINDING }),
      tx('2', { appAccountToken: undefined }),
      tx('3'),
    ];
    await open();
    expect(signedSent()).toEqual([jws('3')]);
  });

  it('matches the binding without regard to case', async () => {
    list = [tx('1', { appAccountToken: BINDING.toLowerCase() })];
    await open();
    expect(signedSent()).toEqual([jws('1')]);
  });

  it('sends the newest first, a transaction without a date last', async () => {
    list = [
      tx('old', { purchaseDate: '2026-01-01T00:00:00.000Z' }),
      tx('none', { purchaseDate: undefined }),
      tx('new', { purchaseDate: '2026-11-01T00:00:00.000Z' }),
    ];
    answer = () => R.error('pass_revoked', 409);
    await open();
    expect(signedSent()).toEqual([jws('new'), jws('old'), jws('none')]);
  });

  it('a purchase list that cannot be read, on open and on Retry: storeUnavailable', async () => {
    plugin.getPurchases.mockRejectedValue(new Error('store'));
    expect((await open()).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
    expect((await open(false)).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
    expect(sent).toEqual([]);
  });

  it('a transaction answered as not applied stays silent: done, on open and on reopen', async () => {
    list = [tx('1')];
    answer = () => R.error('purchase_invalid', 400);
    expect((await open()).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect((await open()).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(sent).toHaveLength(1);
  });

  it('a 200 then a temporary failure: applyFailed carries the moved expiry and the body', async () => {
    list = [
      tx('a', { purchaseDate: '2026-11-01T00:00:00.000Z' }),
      tx('b', { purchaseDate: '2026-10-01T00:00:00.000Z' }),
    ];
    answer = (req) =>
      req.body.signedTransaction === jws('a') ? R.applied : R.error('internal_error', 500);
    const r = await open();
    expect(r.result).toMatchObject({ kind: 'applyFailed', code: 'internal_error', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
  });
});

// ---- purchase ------------------------------------------------------------

describe('the purchase on iOS', () => {
  it('opens the sheet with the binding and nothing else', async () => {
    const p = buy();
    await sheetOpened();
    expect(plugin.purchaseProduct).toHaveBeenCalledWith({
      productIdentifier: PRODUCT,
      productType: 'inapp',
      appAccountToken: BINDING,
    });
    sheets[0]!.resolve(tx('9'));
    const r = await p;
    expect(signedSent()).toEqual([jws('9')]);
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
  });

  it('a transaction bound to another contract is not sent: notApplied', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9', { appAccountToken: OTHER_BINDING }));
    expect((await p).result).toEqual({ kind: 'notApplied', refresh: false, space: null });
    expect(sent).toEqual([]);
  });

  it('a transaction whose proof fails the form check is not sent: notApplied', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9', { jwsRepresentation: 'not-a-jws' }));
    expect((await p).result.kind).toBe('notApplied');
    expect(sent).toEqual([]);
  });

  it('a rejected sheet, then a new transaction in the list: sent', async () => {
    list = [tx('1')];
    await open();
    sent = [];
    const p = buy();
    await sheetOpened();
    list = [tx('1'), tx('2')];
    sheets[0]!.reject(new Error('something'));
    const r = await p;
    expect(signedSent()).toEqual([jws('2')]);
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
  });

  it('a rejected sheet with only the earlier transactions listed sends nothing', async () => {
    list = [tx('1')];
    await open();
    sent = [];
    const p = buy();
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    expect((await p).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(sent).toEqual([]);
  });

  it('a list that cannot be read before the sheet opens no sheet: storeUnavailable', async () => {
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    expect((await buy()).result).toEqual({ kind: 'storeUnavailable', refresh: false, space: null });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('a rejected sheet and a list that cannot be read after it: pendingStore with the pending text, storeUnavailable without', async () => {
    const p = buy();
    await sheetOpened();
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    sheets[0]!.reject(new Error('Transaction pending'));
    expect((await p).result).toEqual({ kind: 'pendingStore', refresh: false, space: null });
    const q = buy();
    await sheetOpened(2);
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    sheets[1]!.reject(new Error('Transaction cancelled'));
    expect((await q).result).toEqual({ kind: 'storeUnavailable', refresh: false, space: null });
    expect(sent).toEqual([]);
  });

  it('a purchase whose send failed, then a Retry whose list cannot be read, is never done', async () => {
    answer = () => R.error('pass_verification_unavailable', 503);
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9'));
    expect((await p).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    expect((await open(false)).result).toEqual({
      kind: 'storeUnavailable',
      refresh: false,
      space: null,
    });
  });

  it('“Transaction pending” reads pendingStore; any other rejection is done', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.reject(new Error('Transaction pending'));
    expect((await p).result.kind).toBe('pendingStore');
    const q = buy();
    await sheetOpened(2);
    sheets[1]!.reject(new Error('Transaction cancelled'));
    expect((await q).result.kind).toBe('done');
  });

  it('another product’s transaction from the sheet is not sent', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9', { productIdentifier: 'remove_ads' }));
    expect((await p).result.kind).toBe('done');
    expect(sent).toEqual([]);
  });

  it('a binding the contract cannot have calls no store: done, no line', async () => {
    const view: EnabledView = { ...VIEW, binding: 'not-a-binding' };
    const r = await buy(view);
    expect(r.result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a parallel send on open of the same transaction is awaited: one request, done with refresh, no sheet', async () => {
    list = [tx('7')];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const opened = open();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const p = buy();
    await new Promise((r) => setTimeout(r, 20));
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    held.resolve(R.already);
    const r = await p;
    await opened;
    expect(sent).toHaveLength(1);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
  });
});

describe('productMatches', () => {
  it('is true only when the server names this app’s product for this platform', () => {
    expect(productMatches(VIEW)).toBe(true);
    expect(productMatches({ ...VIEW, products: { ios: 'other_pass', android: PRODUCT } })).toBe(
      false,
    );
    device.platform = 'android';
    expect(productMatches({ ...VIEW, products: { ios: 'other_pass', android: PRODUCT } })).toBe(
      true,
    );
    device.platform = 'web';
    expect(productMatches(VIEW)).toBe(false);
  });
});

describe('iOS: what the purchase sends, and what a launch remembers', () => {
  it('a 200 is final: reopening does not send the transaction again', async () => {
    list = [tx('1')];
    await open();
    await open();
    expect(signedSent()).toEqual([jws('1')]);
  });

  it('a key changed while the list was read opens no sheet', async () => {
    plugin.getPurchases.mockImplementationOnce(async () => {
      await saveManagedOwner({ origin: ORIGIN, ownerToken: 'c'.repeat(64) });
      return { purchases: [] };
    });
    expect((await buy()).result).toEqual({
      kind: 'credentialChanged',
      refresh: false,
      space: null,
    });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a transaction from the sheet matches the binding without regard to case', async () => {
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9', { appAccountToken: BINDING.toLowerCase() }));
    expect((await p).result).toMatchObject({ kind: 'done', refresh: true });
    expect(signedSent()).toEqual([jws('9')]);
  });

  it('after a rejected sheet, a new transaction bound to another contract is not sent: done', async () => {
    list = [tx('1')];
    await open();
    sent = [];
    const p = buy();
    await sheetOpened();
    list = [tx('1'), tx('2', { appAccountToken: OTHER_BINDING })];
    sheets[0]!.reject(new Error('Transaction cancelled'));
    expect((await p).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(sent).toEqual([]);
  });

  it.each<[string, Error]>([
    ['cancelled', new Error('Transaction cancelled')],
    ['pending', new Error('Transaction pending')],
  ])(
    'after a sheet rejected as %s, a new transaction of this contract that cannot be sent is notApplied',
    async (_n, reason) => {
      list = [tx('1')];
      await open();
      sent = [];
      const p = buy();
      await sheetOpened();
      list = [tx('1'), tx('2', { jwsRepresentation: 'not-a-jws' })];
      sheets[0]!.reject(reason);
      expect((await p).result).toEqual({ kind: 'notApplied', refresh: false, space: null });
      expect(sent).toEqual([]);
    },
  );

  it('after a sheet that handed back another product, a new transaction that cannot be sent is notApplied; one that can is sent', async () => {
    const p = buy();
    await sheetOpened();
    list = [tx('2', { jwsRepresentation: 'not-a-jws' })];
    sheets[0]!.resolve(tx('2', { productIdentifier: 'remove_ads' }));
    expect((await p).result.kind).toBe('notApplied');
    list = [];
    const q = buy();
    await sheetOpened(2);
    list = [tx('3', { jwsRepresentation: 'not-a-jws' }), tx('4')];
    sheets[1]!.resolve(tx('4', { productIdentifier: 'remove_ads' }));
    expect((await q).result).toMatchObject({ kind: 'done', refresh: true });
    expect(signedSent()).toEqual([jws('4')]);
  });

  it('a transaction just bought whose send failed is told as kept on the next failure', async () => {
    answer = () => R.error('pass_verification_unavailable', 503);
    list = [tx('8')];
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: false });
    resetPassFlowForTesting();
    list = [];
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9'));
    expect((await p).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
    list = [tx('9')];
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
  });
});

describe('iOS: what the device holds is sent before the sheet opens', () => {
  it('a listed purchase the send on open never saw is sent and applied: done with refresh, no sheet', async () => {
    list = [tx('5')];
    const phases: Array<string | null> = [];
    subscribeFlight(() => phases.push(currentFlight()?.phase ?? null));
    const r = await buy();
    expect(signedSent()).toEqual([jws('5')]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(r.result).toMatchObject({ kind: 'done', refresh: true });
    expect(r.result.space?.owner).toEqual(basicOwner);
    expect(phases).toEqual(['reading', 'checking', null]);
  });

  it('a temporary failure of that send stops the press: applyFailed, no sheet', async () => {
    list = [tx('5')];
    answer = () => R.error('pass_verification_unavailable', 503);
    expect((await buy()).result).toMatchObject({ kind: 'applyFailed', refresh: false });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('an answer that it is not applied ends done with no sheet; the next press opens the sheet without sending', async () => {
    list = [tx('5')];
    answer = () => R.error('purchase_invalid', 400);
    expect((await buy()).result).toEqual({ kind: 'done', refresh: false, space: null });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    const p = buy();
    await sheetOpened();
    expect(sent).toHaveLength(1);
    sheets[0]!.reject(new Error('Transaction cancelled'));
    expect((await p).result).toEqual({ kind: 'done', refresh: false, space: null });
  });

  it.each<[string, Reply]>([
    ['revoked', R.error('pass_revoked', 409)],
    ['applied to another contract', R.elsewhere(true)],
  ])(
    'an answer %s owes a re-read, as everywhere in a purchase: done with refresh, no sheet',
    async (_n, reply) => {
      list = [tx('5')];
      answer = () => reply;
      expect((await buy()).result).toEqual({ kind: 'done', refresh: true, space: null });
      expect(plugin.purchaseProduct).not.toHaveBeenCalled();
      // The same answers on open stay silent.
      expect((await open(false)).result).toEqual({ kind: 'done', refresh: false, space: null });
    },
  );

  it('when everything listed is remembered, the sheet opens with no request first', async () => {
    list = [
      tx('5'),
      tx('6', { appAccountToken: OTHER_BINDING }),
      tx('7', { jwsRepresentation: 'x' }),
    ];
    await open();
    expect(signedSent()).toEqual([jws('5')]);
    const p = buy();
    await sheetOpened();
    expect(sent).toHaveLength(1);
    sheets[0]!.reject(new Error('Transaction cancelled'));
    await p;
  });

  it('401: the purchase is told as kept only when a sent purchase may be unapplied', async () => {
    answer = () => R.error('pass_verification_unavailable', 503);
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx('9'));
    expect((await p).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
    list = [tx('9')];
    answer = () => R.error('unauthorized', 401);
    expect((await buy()).result).toMatchObject({ kind: 'unauthorized', saved: true });
    resetPassFlowForTesting();
    expect((await buy()).result).toMatchObject({ kind: 'unauthorized', saved: false });
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
  });

  it('a key changed while one is sent sends no more and opens no sheet', async () => {
    list = [
      tx('5', { purchaseDate: '2026-11-01T00:00:00.000Z' }),
      tx('6', { purchaseDate: '2026-10-01T00:00:00.000Z' }),
    ];
    answer = async () => {
      await saveManagedOwner({ origin: ORIGIN, ownerToken: 'c'.repeat(64) });
      return R.error('pass_revoked', 409);
    };
    // The revoked answer owes a re-read; the stop then comes before the next send.
    expect((await buy()).result).toEqual({
      kind: 'credentialChanged',
      refresh: true,
      space: null,
    });
    expect(signedSent()).toEqual([jws('5')]);
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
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
