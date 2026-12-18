/**
 * "Check earlier purchases" (docs/architecture/managed-clubs.md §9
 * 「鍵をなくしたとき」): which proofs one press sends, in what order and how
 * many, the iOS restore, what each answer ends with, what a Try again resumes,
 * and the flight mark it shares with the purchase. The store plugin and the
 * Club server are fakes; every value is made up (./__fixtures__/wire.ts).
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
/** Set to make the read before the request, or the save after a 200, throw. */
const storage = vi.hoisted(() => ({ snapshotThrows: false, saveThrows: false }));
vi.mock('../../storage/connections', async (original) => {
  const actual = await original<typeof import('../../storage/connections')>();
  return {
    ...actual,
    snapshotManagedOwner: (...args: Parameters<typeof actual.snapshotManagedOwner>) =>
      storage.snapshotThrows
        ? Promise.reject(new Error('storage'))
        : actual.snapshotManagedOwner(...args),
    replaceManagedOwnerIfUnchanged: (
      ...args: Parameters<typeof actual.replaceManagedOwnerIfUnchanged>
    ) =>
      storage.saveThrows
        ? Promise.reject(new Error('storage'))
        : actual.replaceManagedOwnerIfUnchanged(...args),
  };
});

import { resetStoreQueueForTesting, STORE_BACKSTOP_MS } from '../../../monetization/storeQueue';
import { preferencesKVWithReadStatus } from '@/storage/kv';
import { loadManagedOwner, saveManagedOwner } from '../../storage/connections';
import { validatePasses } from '../passesApi';
import {
  continueAfterChoice,
  currentFlight,
  lastFlightOutcome,
  lastRecoverOutcome,
  noteVersionRefused,
  prepareAndBuy,
  resetPassFlowForTesting,
  sendRecoverExclusively,
  subscribeFlight,
  syncOnOpen,
  versionRefused,
  type EnabledView,
  type FlowAnswer,
  type PassCredential,
  type RecoverOutcomeRecord,
  type RecoverStop,
} from './flow';
import { recoverFromStore, resetRecoverForTesting, type RecoverInput } from './recover';
import { readPassPurchases, STORE_CALL_LIMIT_MS } from './storeCalls';
import {
  activateApplied,
  ANDROID_TOKEN,
  BINDING,
  errorBody,
  ORIGIN,
  OWNER_TOKEN,
  PASS_ERROR_STATUS,
  passesAfterPurchase,
  passesOpenTrial,
  PRODUCT,
  RECOVERED_TOKEN,
  recovered,
  type PassErrorCode,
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
type Sent = { path: string; auth: string | undefined; body: Record<string, unknown> };
type Answer = (req: Sent) => Reply | Promise<Reply>;

const RECOVER = '/api/v1/managed/passes/recover';
const ACTIVATE = '/api/v1/managed/passes/activate';
const X: PassCredential = { origin: ORIGIN, ownerToken: OWNER_TOKEN };
const VIEW = validatePasses(passesOpenTrial) as EnabledView;
const CURRENT = validatePasses(passesAfterPurchase) as EnabledView;
const OTHER_BINDING = '11111111-2222-4333-8444-555555555555';
/** A press on a device with no key (the beforeEach stores none). */
const INPUT: RecoverInput = {
  origin: ORIGIN,
  excludeBinding: null,
  replaceConfirmed: false,
  resume: false,
};

const R = {
  recovered: { status: 200, body: recovered } as Reply,
  applied: { status: 200, body: activateApplied } as Reply,
  pass: (code: PassErrorCode): Reply => ({
    status: PASS_ERROR_STATUS[code],
    body: errorBody(code),
  }),
  error: (code: string, status: number): Reply => ({ status, body: errorBody(code) }),
};
const NOT_FOUND = R.pass('pass_not_found');
/** An answer in a Club API version this app does not know. */
const UNSUPPORTED: Reply = { status: 200, body: {}, api: '2' };
const STALE = R.pass('pass_proof_stale');

let list: unknown[] = [];
let sent: Sent[] = [];
let sheets: Deferred<unknown>[] = [];
let answer: Answer = () => NOT_FOUND;

/** The replies in request order; a request past the last one is not answered as the Club would. */
function inOrder(...replies: Array<Reply | Promise<Reply>>): Answer {
  let n = 0;
  return () => {
    const reply = replies[n];
    n += 1;
    if (reply === undefined) throw new Error('a request the test did not expect');
    return reply;
  };
}

/** A made-up signed transaction per id, so a request tells which one was sent. */
const jws = (id: string) => `aaaa.bbbb.${id}`;
const ios = (id: string, over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  transactionId: id,
  jwsRepresentation: jws(id),
  appAccountToken: BINDING,
  purchaseDate: '2026-12-01T00:00:00.000Z',
  ...over,
});
const android = (token: string, over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  purchaseToken: token,
  purchaseState: '1',
  isAcknowledged: true,
  appAccountToken: BINDING,
  ...over,
});
/** iOS transactions dated one day apart, the first the newest. */
const newestFirst = (...ids: string[]) =>
  ids.map((id, i) => ios(id, { purchaseDate: new Date(Date.UTC(2026, 10, 30 - i)).toISOString() }));

async function router(url: string, init: RequestInit): Promise<Response> {
  const headers = init.headers as Record<string, string>;
  const req: Sent = {
    path: new URL(url).pathname,
    auth: headers.Authorization,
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

/** Which proofs the recover requests carried, by transaction id or purchase token. */
const recoverSent = () =>
  sent
    .filter((s) => s.path === RECOVER)
    .map((s) =>
      typeof s.body.signedTransaction === 'string'
        ? s.body.signedTransaction.slice('aaaa.bbbb.'.length)
        : s.body.purchaseToken,
    );

const press = (over: Partial<RecoverInput> = {}): Promise<RecoverStop> => {
  const started = recoverFromStore({ ...INPUT, ...over });
  expect(started).not.toBeNull();
  return started as Promise<RecoverStop>;
};
const buy = () => prepareAndBuy({ credential: X, view: CURRENT }) as Promise<FlowAnswer>;
const open = () => syncOnOpen({ credential: X, view: VIEW, skipRemembered: true });
const sheetOpened = (n = 1) => vi.waitFor(() => expect(sheets.length).toBe(n));
const tick = (): Promise<unknown> =>
  vi.isFakeTimers() ? vi.advanceTimersByTimeAsync(20) : new Promise((r) => setTimeout(r, 20));
/** Fake clock and timers: the store calls' limits run on them. */
const fakeClock = () => vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
const temporary = (code = 'internal_error'): RecoverStop =>
  ({ kind: 'temporary', code }) as RecoverStop;
const RECOVERED: RecoverStop = { kind: 'recovered', ownerToken: RECOVERED_TOKEN };

beforeEach(async () => {
  device.platform = 'ios';
  list = [];
  sent = [];
  sheets = [];
  answer = () => NOT_FOUND;
  storage.snapshotThrows = false;
  storage.saveThrows = false;
  for (const fn of Object.values(plugin)) fn.mockReset();
  plugin.getPurchases.mockImplementation(() => Promise.resolve({ purchases: list }));
  plugin.restorePurchases.mockResolvedValue(undefined);
  plugin.purchaseProduct.mockImplementation(() => {
    const d = deferred<unknown>();
    sheets.push(d);
    return d.promise;
  });
  plugin.acknowledgePurchase.mockResolvedValue(undefined);
  plugin.consumePurchase.mockResolvedValue(undefined);
  vi.stubGlobal('fetch', vi.fn(router));
  await saveManagedOwner(null);
});

afterEach(() => {
  resetStoreQueueForTesting();
  resetPassFlowForTesting();
  resetRecoverForTesting();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// ---- order and the cap -----------------------------------------------------

describe('order and the cap', () => {
  it('iOS: sends the newest purchase first, one at a time, and stops at the first 200', async () => {
    list = [
      ios('old', { purchaseDate: '2026-01-01T00:00:00.000Z' }),
      ios('new', { purchaseDate: '2026-03-01T00:00:00.000Z' }),
      ios('mid', { purchaseDate: '2026-02-01T00:00:00.000Z' }),
    ];
    answer = inOrder(NOT_FOUND, R.recovered);
    expect(await press()).toEqual(RECOVERED);
    expect(recoverSent()).toEqual(['new', 'mid']);
    // The key is saved before anything reads it back from the server.
    expect(await loadManagedOwner()).toEqual({ origin: ORIGIN, ownerToken: RECOVERED_TOKEN });
  });

  it('iOS: purchases without a readable date go last, in list order', async () => {
    list = [
      ios('nodate', { purchaseDate: undefined }),
      ios('baddate', { purchaseDate: 'not a date' }),
      ios('dated', { purchaseDate: '2025-01-01T00:00:00.000Z' }),
    ];
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['dated', 'nodate', 'baddate']);
  });

  it('Android: sends purchased items in the plugin order and never a pending one', async () => {
    device.platform = 'android';
    list = [
      android('t3'),
      android('pending-1', { purchaseState: '2' }),
      android('t1'),
      android('t2'),
    ];
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['t3', 't1', 't2']);
  });

  it.each(['ios', 'android'])('sends at most 3 proofs in one press (%s)', async (platform) => {
    device.platform = platform;
    const ids = ['p1', 'p2', 'p3', 'p4', 'p5'];
    list = platform === 'ios' ? newestFirst(...ids) : ids.map((id) => android(id));
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['p1', 'p2', 'p3']);
  });

  it('sends the next proof only after the previous request ended', async () => {
    list = newestFirst('a', 'b');
    const first = deferred<Reply>();
    answer = inOrder(first.promise, R.recovered);
    const p = press();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await tick();
    await tick();
    expect(recoverSent()).toEqual(['a']);
    first.resolve(NOT_FOUND);
    expect(await p).toEqual(RECOVERED);
    expect(recoverSent()).toEqual(['a', 'b']);
  });

  it('a proof that fails the form check is not sent and not counted', async () => {
    list = [
      ios('bad', { jwsRepresentation: 'not a signed transaction' }),
      ...newestFirst('a', 'b', 'c'),
    ];
    list[0] = { ...(list[0] as object), purchaseDate: '2026-12-31T00:00:00.000Z' };
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['a', 'b', 'c']);

    sent = [];
    device.platform = 'android';
    list = [android('bad token'), android('t1'), android('t2'), android('t3')];
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['t1', 't2', 't3']);
  });
});

// ---- the binding filter ----------------------------------------------------

describe('the binding filter', () => {
  beforeEach(async () => {
    await saveManagedOwner(X);
  });

  it('with a key that was not refused, proofs bound to that binding are skipped, case ignored (iOS)', async () => {
    list = [
      ios('mine', { purchaseDate: '2026-12-05T00:00:00.000Z' }),
      ios('mine-lower', {
        appAccountToken: BINDING.toLowerCase(),
        purchaseDate: '2026-12-04T00:00:00.000Z',
      }),
      ios('other', { appAccountToken: OTHER_BINDING, purchaseDate: '2026-12-03T00:00:00.000Z' }),
      ios('unbound', { appAccountToken: undefined, purchaseDate: '2026-12-02T00:00:00.000Z' }),
    ];
    const stop = await press({ excludeBinding: BINDING.toLowerCase(), replaceConfirmed: true });
    expect(stop).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['other', 'unbound']);
  });

  it('the same on Android (obfuscatedAccountId)', async () => {
    device.platform = 'android';
    list = [
      android('mine'),
      android('other', { appAccountToken: OTHER_BINDING }),
      android('mine-lower', { appAccountToken: BINDING.toLowerCase() }),
      android('unbound', { appAccountToken: undefined }),
    ];
    const stop = await press({ excludeBinding: BINDING, replaceConfirmed: true });
    expect(stop).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['other', 'unbound']);
  });

  it('with no key or a refused key (excludeBinding null), nothing is skipped', async () => {
    list = newestFirst('a', 'b', 'c');
    list[1] = { ...(list[1] as object), appAccountToken: BINDING.toLowerCase() };
    expect(await press({ excludeBinding: null, replaceConfirmed: true })).toEqual({
      kind: 'notFound',
    });
    expect(recoverSent()).toEqual(['a', 'b', 'c']);

    sent = [];
    device.platform = 'android';
    list = [android('t1'), android('t2')];
    expect(await press({ excludeBinding: null, replaceConfirmed: true })).toEqual({
      kind: 'notFound',
    });
    expect(recoverSent()).toEqual(['t1', 't2']);
  });

  it('iOS: when every pass is bound to the shown binding, no restore and notFound', async () => {
    list = [ios('a'), ios('b', { appAccountToken: BINDING.toLowerCase() })];
    const stop = await press({ excludeBinding: BINDING, replaceConfirmed: true });
    expect(stop).toEqual({ kind: 'notFound' });
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);
  });
});

// ---- iOS restore -----------------------------------------------------------

describe('iOS restore', () => {
  it('a list with a pass never restores', async () => {
    list = [ios('a')];
    expect(await press()).toEqual({ kind: 'notFound' });
    list = [ios('a')];
    answer = () => R.recovered;
    expect(await press()).toEqual(RECOVERED);
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
  });

  it('an empty list restores once, reads again, and sends', async () => {
    plugin.restorePurchases.mockImplementation(() => {
      list = [ios('a')];
      return Promise.resolve();
    });
    answer = inOrder(R.recovered);
    expect(await press()).toEqual(RECOVERED);
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a']);
  });

  it('still empty after the restore: notFound, one restore only', async () => {
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(sent).toEqual([]);
  });

  it.each([0, 1, 2])(
    'pass_proof_stale before a restore: restore, read again, send from the first again (at most 3 more) — stale at proof %i',
    async (at) => {
      list = newestFirst('a', 'b', 'c', 'd');
      plugin.restorePurchases.mockImplementation(() => {
        // The same transactions, signed again by the store.
        list = newestFirst('a', 'b', 'c', 'd').map((t) => ({
          ...t,
          jwsRepresentation: jws(`${t.transactionId}2`),
        }));
        return Promise.resolve();
      });
      const before = Array.from({ length: at }, () => NOT_FOUND);
      answer = inOrder(...before, STALE, NOT_FOUND, NOT_FOUND, NOT_FOUND);
      expect(await press()).toEqual({ kind: 'notFound' });
      expect(recoverSent()).toEqual([...['a', 'b', 'c'].slice(0, at + 1), 'a2', 'b2', 'c2']);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    },
  );

  it('pass_proof_stale after the restore: proofStale, no second restore', async () => {
    // The restore came from an empty list.
    plugin.restorePurchases.mockImplementation(() => {
      list = [ios('a'), ios('b')];
      return Promise.resolve();
    });
    answer = inOrder(STALE);
    expect(await press()).toEqual({ kind: 'proofStale' });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(recoverSent()).toEqual(['a']);

    // The restore came from a stale answer.
    plugin.restorePurchases.mockClear();
    plugin.restorePurchases.mockImplementation(() => Promise.resolve());
    sent = [];
    list = [ios('c')];
    answer = inOrder(STALE, STALE);
    expect(await press()).toEqual({ kind: 'proofStale' });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(recoverSent()).toEqual(['c', 'c']);

    // A Try again of a press that had restored does not restore again.
    plugin.restorePurchases.mockClear();
    plugin.restorePurchases.mockImplementation(() => {
      list = [ios('d')];
      return Promise.resolve();
    });
    list = [];
    sent = [];
    answer = inOrder(R.pass('pass_verification_unavailable'), STALE);
    expect(await press()).toEqual(temporary('pass_verification_unavailable'));
    expect(await press({ resume: true })).toEqual({ kind: 'proofStale' });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(recoverSent()).toEqual(['d', 'd']);
  });

  it('a rejected restore stops with temporary, reads nothing again and sends nothing', async () => {
    plugin.restorePurchases.mockRejectedValue(new Error('cancelled'));
    expect(await press()).toEqual(temporary());
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);

    // After a stale answer: the rejected restore ends the press the same way.
    plugin.getPurchases.mockClear();
    list = [ios('a'), ios('b')];
    answer = inOrder(STALE);
    expect(await press()).toEqual(temporary());
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(recoverSent()).toEqual(['a']);
  });

  describe('a revoked answer before a stale one still counts when the restore finds nothing', () => {
    const REVOKED = R.pass('pass_revoked');

    it('the list is empty after the restore: revoked', async () => {
      list = newestFirst('a', 'b', 'c');
      plugin.restorePurchases.mockImplementation(() => {
        list = [];
        return Promise.resolve();
      });
      answer = inOrder(REVOKED, STALE);
      expect(await press()).toEqual({ kind: 'revoked' });
      expect(recoverSent()).toEqual(['a', 'b']);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    });

    it('the list after the restore holds only passes bound to the shown binding: revoked', async () => {
      await saveManagedOwner(X);
      list = newestFirst('a', 'b', 'c').map((t) => ({ ...t, appAccountToken: OTHER_BINDING }));
      plugin.restorePurchases.mockImplementation(() => {
        list = [ios('mine'), ios('mine-lower', { appAccountToken: BINDING.toLowerCase() })];
        return Promise.resolve();
      });
      answer = inOrder(REVOKED, STALE);
      expect(await press({ excludeBinding: BINDING, replaceConfirmed: true })).toEqual({
        kind: 'revoked',
      });
      expect(recoverSent()).toEqual(['a', 'b']);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    });

    it('without an earlier revoked answer the same press ends notFound', async () => {
      list = newestFirst('a', 'b', 'c');
      plugin.restorePurchases.mockImplementation(() => {
        list = [];
        return Promise.resolve();
      });
      answer = inOrder(NOT_FOUND, STALE);
      expect(await press()).toEqual({ kind: 'notFound' });
      expect(recoverSent()).toEqual(['a', 'b']);
    });

    it('a list that cannot be read after the restore stays a failure', async () => {
      list = newestFirst('a', 'b', 'c');
      plugin.restorePurchases.mockImplementation(() => {
        plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
        return Promise.resolve();
      });
      answer = inOrder(REVOKED, STALE);
      expect(await press()).toEqual(temporary());
      expect(recoverSent()).toEqual(['a', 'b']);
    });
  });

  describe('a restore after a stale answer that does not finish', () => {
    /** The same transactions, signed again by the store. */
    const signedAgain = () =>
      newestFirst('a', 'b', 'c').map((t) => ({
        ...t,
        jwsRepresentation: jws(`${t.transactionId}2`),
      }));
    /** Per restore call: how many recover requests and list reads came before it. */
    let restoreAt: Array<{ sent: number; reads: number }> = [];
    /** Restores that fail for the first `failing` calls, then bring the list `after`. */
    const restores = (failing: number, after: () => unknown[]) => {
      restoreAt = [];
      plugin.restorePurchases.mockImplementation(() => {
        restoreAt.push({
          sent: recoverSent().length,
          reads: plugin.getPurchases.mock.calls.length,
        });
        if (restoreAt.length <= failing) return Promise.reject(new Error('cancelled'));
        list = after();
        return Promise.resolve();
      });
    };

    it('Try again restores first, reads the list, and sends from its start; the stale proof is not sent again', async () => {
      list = newestFirst('a', 'b', 'c');
      restores(1, signedAgain);
      const replies = inOrder(NOT_FOUND, STALE, NOT_FOUND, NOT_FOUND, NOT_FOUND);
      /** How many list reads had happened when each request was sent. */
      const readsAtSend: number[] = [];
      answer = (req) => {
        readsAtSend.push(plugin.getPurchases.mock.calls.length);
        return replies(req);
      };
      expect(await press()).toEqual(temporary());
      expect(recoverSent()).toEqual(['a', 'b']);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(1);

      expect(await press({ resume: true })).toEqual({ kind: 'notFound' });
      // The proof answered stale would be answered stale again: the press owes
      // the restore, so the restore goes before any request, then a fresh read.
      expect(recoverSent()).toEqual(['a', 'b', 'a2', 'b2', 'c2']);
      expect(restoreAt).toEqual([
        { sent: 2, reads: 1 },
        { sent: 2, reads: 1 },
      ]);
      expect(readsAtSend).toEqual([1, 1, 2, 2, 2]);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(2);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    });

    it('the restore fails again on Try again: temporary, nothing sent, and the next Try again restores again', async () => {
      list = newestFirst('a', 'b', 'c');
      restores(2, signedAgain);
      answer = inOrder(NOT_FOUND, STALE, R.recovered);
      expect(await press()).toEqual(temporary());
      expect(await press({ resume: true })).toEqual(temporary());
      expect(recoverSent()).toEqual(['a', 'b']);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(2);

      expect(await press({ resume: true })).toEqual(RECOVERED);
      expect(recoverSent()).toEqual(['a', 'b', 'a2']);
      expect(restoreAt.map((r) => r.sent)).toEqual([2, 2, 2]);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(3);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    });

    it('a revoked answer before the stale one still counts on Try again when the restored list is empty', async () => {
      list = newestFirst('a', 'b', 'c');
      restores(1, () => []);
      answer = inOrder(R.pass('pass_revoked'), STALE);
      expect(await press()).toEqual(temporary());
      expect(await press({ resume: true })).toEqual({ kind: 'revoked' });
      expect(recoverSent()).toEqual(['a', 'b']);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(2);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    });

    it('a Try again after the stored key changed does not restore first: the list is read again', async () => {
      list = newestFirst('a', 'b', 'c');
      restores(1, signedAgain);
      answer = inOrder(NOT_FOUND, STALE, NOT_FOUND, NOT_FOUND, NOT_FOUND);
      expect(await press()).toEqual(temporary());
      await saveManagedOwner(X);
      expect(await press({ resume: true, replaceConfirmed: true })).toEqual({ kind: 'notFound' });
      expect(recoverSent()).toEqual(['a', 'b', 'a', 'b', 'c']);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    });

    it('a Try again on another store does not restore: Android reads its own list', async () => {
      list = newestFirst('a', 'b', 'c');
      restores(1, signedAgain);
      answer = inOrder(NOT_FOUND, STALE, NOT_FOUND, NOT_FOUND);
      expect(await press()).toEqual(temporary());
      device.platform = 'android';
      list = [android('t1'), android('t2')];
      expect(await press({ resume: true })).toEqual({ kind: 'notFound' });
      expect(recoverSent()).toEqual(['a', 'b', 't1', 't2']);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    });
  });

  it('a restore that finished before a list read that failed: Try again reads the list again', async () => {
    list = newestFirst('a', 'b', 'c');
    plugin.restorePurchases.mockImplementation(() => {
      plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
      return Promise.resolve();
    });
    answer = inOrder(NOT_FOUND, STALE, NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press()).toEqual(temporary());
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(await press({ resume: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(3);
    expect(recoverSent()).toEqual(['a', 'b', 'a', 'b', 'c']);
  });

  it('the restore waits in the store queue behind a read', async () => {
    const reads: Deferred<unknown>[] = [];
    plugin.getPurchases.mockImplementation(() => {
      const d = deferred<unknown>();
      reads.push(d);
      return d.promise;
    });
    answer = inOrder(R.recovered);
    const p = press();
    await vi.waitFor(() => expect(reads).toHaveLength(1));
    const outside = readPassPurchases();
    reads[0]!.resolve({ purchases: [] });
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    await tick();
    await tick();
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    reads[1]!.resolve({ purchases: [] });
    await outside;
    await vi.waitFor(() => expect(plugin.restorePurchases).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(reads).toHaveLength(3));
    reads[2]!.resolve({ purchases: [ios('a')] });
    expect(await p).toEqual(RECOVERED);
  });

  it("the restore's limit ends the press with temporary internal_error and takes the mark down; a late settle reads nothing, sends nothing and records nothing", async () => {
    fakeClock();
    const restore = deferred<void>();
    plugin.restorePurchases.mockReturnValue(restore.promise);
    let ended = false;
    const p = press().then((stop) => {
      ended = true;
      return stop;
    });
    await vi.waitFor(() => expect(plugin.restorePurchases).toHaveBeenCalledTimes(1));
    // vi.waitFor may itself move the fake clock a few polls on: the margin is
    // wide, and the second step goes past the limit wherever the first ended.
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive - 30_000);
    expect(ended).toBe(false);
    expect(currentFlight()).toMatchObject({ kind: 'recover', phase: 'recovering' });
    await vi.advanceTimersByTimeAsync(30_000);
    expect(await p).toEqual(temporary());
    expect(currentFlight()).toBeNull();
    const recorded = lastRecoverOutcome();
    expect(recorded).toMatchObject({ stop: temporary() });

    list = [ios('a')];
    restore.resolve();
    await tick();
    await tick();
    expect(lastRecoverOutcome()).toEqual(recorded);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(sent).toEqual([]);

    // A purchase can start.
    list = [];
    await saveManagedOwner(X);
    const bought = buy();
    expect(currentFlight()).toMatchObject({ kind: 'purchase' });
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await bought;
  });

  it('Android: never calls restorePurchases, and pass_proof_stale stops with proofStale', async () => {
    device.platform = 'android';
    expect(await press()).toEqual({ kind: 'notFound' });
    list = [android('t1'), android('t2')];
    answer = inOrder(STALE);
    expect(await press()).toEqual({ kind: 'proofStale' });
    expect(recoverSent()).toEqual(['t1']);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
  });
});

// ---- lists that cannot be read ---------------------------------------------

describe('lists that cannot be read', () => {
  it('iOS failed or timeout: temporary, no restore, nothing sent', async () => {
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    expect(await press()).toEqual(temporary());
    plugin.getPurchases.mockResolvedValueOnce({ purchases: 'not a list' });
    expect(await press()).toEqual(temporary());

    fakeClock();
    plugin.getPurchases.mockReturnValueOnce(new Promise(() => undefined));
    let ended = false;
    const p = press().then((stop) => {
      ended = true;
      return stop;
    });
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(3));
    // vi.waitFor may itself move the fake clock a few polls on: the margin is
    // wide, and the second step goes past the limit wherever the first ended.
    await vi.advanceTimersByTimeAsync(STORE_CALL_LIMIT_MS - 5_000);
    expect(ended).toBe(false);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(await p).toEqual(temporary());

    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('Android queryFailed: temporary, not notFound', async () => {
    device.platform = 'android';
    plugin.getPurchases.mockResolvedValueOnce({ purchases: [], queryFailed: true });
    expect(await press()).toEqual(temporary());
    plugin.getPurchases.mockResolvedValueOnce({ purchases: [android('t1')], queryFailed: true });
    expect(await press()).toEqual(temporary());
    plugin.getPurchases.mockRejectedValueOnce(new Error('billing'));
    expect(await press()).toEqual(temporary());
    expect(sent).toEqual([]);
  });

  it('Android: only pending purchases: pendingStore', async () => {
    device.platform = 'android';
    list = [android('p1', { purchaseState: '2' }), android('p2', { purchaseState: '2' })];
    expect(await press()).toEqual({ kind: 'pendingStore' });
    expect(sent).toEqual([]);
  });

  it('Android: nothing purchased or pending: notFound', async () => {
    device.platform = 'android';
    expect(await press()).toEqual({ kind: 'notFound' });
    // A purchase in another state grants nothing.
    list = [android('t1', { purchaseState: '0' })];
    expect(await press()).toEqual({ kind: 'notFound' });
    // A pending purchase bound to the space shown with a working key is not this device's to find.
    await saveManagedOwner(X);
    list = [android('p1', { purchaseState: '2' })];
    expect(await press({ excludeBinding: BINDING, replaceConfirmed: true })).toEqual({
      kind: 'notFound',
    });
    expect(sent).toEqual([]);
  });
});

// ---- answers ---------------------------------------------------------------

describe('answers', () => {
  it.each<[string, Reply]>([
    ['400 invalid_request', R.error('invalid_request', 400)],
    ['400 purchase_invalid', R.pass('purchase_invalid')],
    ['413 too_large', R.error('too_large', 413)],
    ['404 pass_not_found', R.pass('pass_not_found')],
  ])(
    '400 invalid_request / purchase_invalid, 413, 404 pass_not_found go to the next proof — %s',
    async (_name, reply) => {
      list = newestFirst('a', 'b', 'c');
      answer = inOrder(reply, R.recovered);
      expect(await press()).toEqual(RECOVERED);
      expect(recoverSent()).toEqual(['a', 'b']);
    },
  );

  it('409 pass_revoked goes on; exhausted with one revoked: revoked, without: notFound', async () => {
    const revoked = R.pass('pass_revoked');
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(revoked, R.recovered);
    expect(await press()).toEqual(RECOVERED);
    expect(recoverSent()).toEqual(['a', 'b']);

    await saveManagedOwner(null);
    sent = [];
    answer = inOrder(NOT_FOUND, revoked, NOT_FOUND);
    expect(await press()).toEqual({ kind: 'revoked' });
    expect(recoverSent()).toEqual(['a', 'b', 'c']);

    sent = [];
    answer = inOrder(NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(recoverSent()).toEqual(['a', 'b', 'c']);
  });

  it.each<[string, Reply]>([
    ['passes_disabled', R.pass('passes_disabled')],
    ['not_found', R.error('not_found', 404)],
  ])('404 passes_disabled and not_found: unavailable — %s', async (_name, reply) => {
    list = newestFirst('a', 'b');
    answer = inOrder(reply);
    expect(await press()).toEqual({ kind: 'unavailable' });
    expect(recoverSent()).toEqual(['a']);
  });

  it('429 recover_limited: limited', async () => {
    list = newestFirst('a', 'b');
    answer = inOrder(R.pass('recover_limited'));
    expect(await press()).toEqual({ kind: 'limited' });
    expect(recoverSent()).toEqual(['a']);
  });

  it.each<[string, Reply, string]>([
    ['429 rate_limited', R.error('rate_limited', 429), 'rate_limited'],
    ['500', R.error('internal_error', 500), 'internal_error'],
    ['503', R.pass('pass_verification_unavailable'), 'pass_verification_unavailable'],
    ['no answer', 'unreachable', 'unreachable'],
    [
      'a malformed 200',
      { status: 200, body: { ...recovered, ownerToken: 'short' } },
      'malformed_response',
    ],
  ])(
    '429 rate_limited, 500, 503, no answer, a malformed 200: temporary with that code, no next proof — %s',
    async (_name, reply, code) => {
      list = newestFirst('a', 'b');
      answer = inOrder(reply);
      expect(await press()).toEqual(temporary(code));
      expect(recoverSent()).toEqual(['a']);
      expect(await loadManagedOwner()).toBeNull();
    },
  );

  it('an unknown X-Club-Api: unsupported; the next press and syncOnOpen send nothing to that origin', async () => {
    list = newestFirst('a', 'b');
    // Even a 200 carrying a key: the answer of an unknown version is not read.
    answer = inOrder({ status: 200, body: recovered, api: '2' });
    expect(await press()).toEqual({ kind: 'unsupported' });
    expect(recoverSent()).toEqual(['a']);
    expect(await loadManagedOwner()).toBeNull();
    expect(versionRefused(ORIGIN)).toBe(true);

    expect(await press({ resume: true })).toEqual({ kind: 'unsupported' });
    expect(await press()).toEqual({ kind: 'unsupported' });
    await open();
    expect(sent).toHaveLength(1);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
  });

  it('the request carries no Authorization header and no preconsume', async () => {
    await saveManagedOwner(X);
    list = [ios('a')];
    await press({ replaceConfirmed: true });
    device.platform = 'android';
    list = [android(ANDROID_TOKEN)];
    await press({ replaceConfirmed: true });
    expect(sent).toEqual([
      { path: RECOVER, auth: undefined, body: { platform: 'ios', signedTransaction: jws('a') } },
      {
        path: RECOVER,
        auth: undefined,
        body: { platform: 'android', purchaseToken: ANDROID_TOKEN },
      },
    ]);
  });
});

// ---- Try again -------------------------------------------------------------

describe('Try again', () => {
  it('after a temporary failure, Try again sends the same proof first and not the ones answered before', async () => {
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.pass('pass_verification_unavailable'), R.recovered);
    expect(await press()).toEqual(temporary('pass_verification_unavailable'));
    expect(await press({ resume: true })).toEqual(RECOVERED);
    expect(recoverSent()).toEqual(['a', 'b', 'b']);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);

    // A 200 that was saved leaves nothing to resume.
    sent = [];
    answer = inOrder(NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press({ resume: true, replaceConfirmed: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'b', 'c']);
  });

  it('a resumed press sends no more than the rest of its 3', async () => {
    list = newestFirst('a', 'b', 'c', 'd', 'e');
    answer = inOrder(R.pass('pass_revoked'), R.error('internal_error', 500), NOT_FOUND, NOT_FOUND);
    expect(await press()).toEqual(temporary());
    // The revoked answer of the first press still counts when the walk runs out.
    expect(await press({ resume: true })).toEqual({ kind: 'revoked' });
    expect(recoverSent()).toEqual(['a', 'b', 'b', 'c']);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
  });

  it('after a list failure, Try again reads the list again', async () => {
    list = newestFirst('a');
    plugin.getPurchases.mockRejectedValueOnce(new Error('store'));
    expect(await press()).toEqual(temporary());
    answer = inOrder(R.recovered);
    expect(await press({ resume: true })).toEqual(RECOVERED);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a']);
  });

  it('after the stored key changed, Try again does not resume (replaceUnconfirmed or a fresh read)', async () => {
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500), NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press()).toEqual(temporary());
    await saveManagedOwner(X);
    // The confirmation the owner pressed did not say a key would be replaced.
    expect(await press({ resume: true })).toEqual({ kind: 'replaceUnconfirmed' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(recoverSent()).toEqual(['a', 'b']);
    // Confirmed this time: the list is read again and sent from its start.
    expect(await press({ resume: true, replaceConfirmed: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'b', 'a', 'b', 'c']);

    // A key that changed between a press and its confirmed Try again (here a
    // Trial signup started): the list is read again and sent from its start.
    sent = [];
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500), R.recovered);
    expect(await press({ replaceConfirmed: true })).toEqual(temporary());
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'd'.repeat(64), pendingTrial: true });
    expect(await press({ resume: true, replaceConfirmed: true })).toEqual(RECOVERED);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(4);
    expect(recoverSent()).toEqual(['a', 'b', 'a']);
  });

  it('a stored key replaced by another key of the same origin: Try again reads the list again', async () => {
    await saveManagedOwner(X);
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500), NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press({ replaceConfirmed: true })).toEqual(temporary());
    // Only the key differs: same origin, no Trial signup on either side.
    await saveManagedOwner({ origin: ORIGIN, ownerToken: 'd'.repeat(64) });
    expect(await press({ resume: true, replaceConfirmed: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'b', 'a', 'b', 'c']);
  });

  it('a Trial signup that ended on the same stored key: Try again reads the list again', async () => {
    await saveManagedOwner({ origin: ORIGIN, ownerToken: OWNER_TOKEN, pendingTrial: true });
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500), NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press({ replaceConfirmed: true })).toEqual(temporary());
    // The key stays; only the pending Trial mark is gone.
    await saveManagedOwner(X);
    expect(await press({ resume: true, replaceConfirmed: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'b', 'a', 'b', 'c']);
  });

  it('a Try again for another origin does not resume: the list is read again', async () => {
    const elsewhere = 'https://elsewhere.example.com';
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500), NOT_FOUND, NOT_FOUND, NOT_FOUND);
    expect(await press()).toEqual(temporary());
    expect(await press({ origin: elsewhere, resume: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'b', 'a', 'b', 'c']);
    expect(sent.slice(2).every((s) => s.path === RECOVER)).toBe(true);
  });

  it('a Try again on another store does not resume: the list is read again', async () => {
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500), NOT_FOUND, NOT_FOUND);
    expect(await press()).toEqual(temporary());
    device.platform = 'android';
    list = [android('t1'), android('t2')];
    expect(await press({ resume: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'b', 't1', 't2']);
  });

  it('a press off iOS and Android: temporary, no store read and no request, even as a Try again', async () => {
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(NOT_FOUND, R.error('internal_error', 500));
    expect(await press()).toEqual(temporary());
    plugin.getPurchases.mockClear();
    sent = [];
    device.platform = 'web';
    expect(await press({ resume: true })).toEqual(temporary());
    expect(await press()).toEqual(temporary());
    expect(plugin.getPurchases).not.toHaveBeenCalled();
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });

  it('a press with resume false drops the resume point', async () => {
    list = newestFirst('a', 'b', 'c');
    answer = inOrder(
      NOT_FOUND,
      R.error('internal_error', 500),
      R.pass('recover_limited'),
      R.recovered,
    );
    expect(await press()).toEqual(temporary());
    expect(await press({ resume: false })).toEqual({ kind: 'limited' });
    expect(await press({ resume: true })).toEqual(RECOVERED);
    expect(recoverSent()).toEqual(['a', 'b', 'a', 'a']);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(3);
  });

  it('nothing else is remembered: a press after notFound reads and sends again', async () => {
    list = newestFirst('a');
    answer = inOrder(NOT_FOUND, R.pass('pass_revoked'), NOT_FOUND);
    expect(await press()).toEqual({ kind: 'notFound' });
    expect(await press({ resume: true })).toEqual({ kind: 'revoked' });
    expect(await press({ resume: true })).toEqual({ kind: 'notFound' });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(3);
    expect(recoverSent()).toEqual(['a', 'a', 'a']);
  });
});

// ---- the shared flight mark ------------------------------------------------

describe('the shared flight mark', () => {
  it('raises the mark synchronously and notifies; a second recoverFromStore returns null and sends nothing', async () => {
    list = newestFirst('a');
    const seen: Array<ReturnType<typeof currentFlight>> = [];
    const off = subscribeFlight(() => seen.push(currentFlight()));
    const p = press();
    expect(seen).toEqual([
      {
        id: expect.any(Number),
        kind: 'recover',
        phase: 'recovering',
        outcomeUnknown: false,
        unknownAt: null,
      },
    ]);
    expect(recoverFromStore(INPUT)).toBeNull();
    expect(await p).toEqual({ kind: 'notFound' });
    off();
    expect(recoverFromStore(INPUT)).not.toBeNull();
    await vi.waitFor(() => expect(currentFlight()).toBeNull());
    // One request per press that started; the refused press read and sent nothing.
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(recoverSent()).toEqual(['a', 'a']);
  });

  it('prepareAndBuy and continueAfterChoice return null while a recover is in progress', async () => {
    list = newestFirst('a');
    const held = deferred<Reply>();
    answer = inOrder(held.promise);
    const p = press();
    await expect(prepareAndBuy({ credential: X, view: CURRENT })).resolves.toBeNull();
    await expect(continueAfterChoice({ credential: X, view: CURRENT })).resolves.toBeNull();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    await expect(prepareAndBuy({ credential: X, view: CURRENT })).resolves.toBeNull();
    held.resolve(NOT_FOUND);
    await p;
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(currentFlight()).toBeNull();
  });

  it('recoverFromStore returns null while a purchase flight is up', async () => {
    device.platform = 'android';
    await saveManagedOwner(X);
    const bought = buy();
    expect(currentFlight()).toMatchObject({ kind: 'purchase', phase: 'reading' });
    expect(recoverFromStore(INPUT)).toBeNull();
    await sheetOpened();
    expect(recoverFromStore({ ...INPUT, resume: true })).toBeNull();
    sheets[0]!.reject(new Error('cancelled'));
    await bought;
    expect(recoverSent()).toEqual([]);
    expect(currentFlight()).toBeNull();
    expect(await press({ replaceConfirmed: true })).toEqual({ kind: 'notFound' });
  });

  it.each<[string, () => Promise<void> | void, RecoverStop, Partial<RecoverInput>?]>([
    [
      'a 200 saved',
      () => {
        list = [ios('a')];
        answer = () => R.recovered;
      },
      RECOVERED,
    ],
    ['notFound', () => void (list = [ios('a')]), { kind: 'notFound' }],
    ['replaceUnconfirmed', () => saveManagedOwner(X), { kind: 'replaceUnconfirmed' }],
    [
      'a list that cannot be read',
      () => void plugin.getPurchases.mockRejectedValueOnce(new Error('store')),
      temporary(),
    ],
    [
      'a store read that throws',
      () =>
        void plugin.getPurchases.mockImplementationOnce(() => {
          throw new Error('bridge');
        }),
      temporary(),
    ],
    [
      'a restore that throws',
      () =>
        void plugin.restorePurchases.mockImplementationOnce(() => {
          throw new Error('bridge');
        }),
      temporary(),
    ],
    [
      'a request that throws before it is sent',
      () => void (list = [ios('a')]),
      temporary(),
      // Not an origin the request can be built for: recover() rejects before any fetch.
      { origin: `${ORIGIN}/elsewhere` },
    ],
    [
      'a read of the stored owner that throws',
      () => void (storage.snapshotThrows = true),
      temporary(),
    ],
    [
      'a save that throws',
      () => {
        list = [ios('a')];
        answer = () => R.recovered;
        storage.saveThrows = true;
      },
      temporary(),
    ],
  ])(
    'the mark is gone after every ending, including a throw from the store or the save — %s',
    async (_name, arrange, stop, over = {}) => {
      await arrange();
      const p = press(over);
      const id = currentFlight()?.id;
      expect(currentFlight()).toMatchObject({ kind: 'recover' });
      expect(await p).toEqual(stop);
      expect(currentFlight()).toBeNull();
      expect(lastRecoverOutcome()).toEqual({ flightId: id, seq: expect.any(Number), stop });
      // Nothing holds the mark: the next press starts.
      storage.snapshotThrows = false;
      storage.saveThrows = false;
      const next = recoverFromStore({ ...INPUT, replaceConfirmed: true });
      expect(next).not.toBeNull();
      await next;
      expect(currentFlight()).toBeNull();
    },
  );

  it('the outcome is recorded once with a new seq; lastFlightOutcome is unchanged', async () => {
    device.platform = 'android';
    await saveManagedOwner(X);
    const bought = buy();
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await bought;
    const purchase = lastFlightOutcome();
    expect(purchase).not.toBeNull();

    const records: RecoverOutcomeRecord[] = [];
    const off = subscribeFlight(() => {
      const record = lastRecoverOutcome();
      if (record) records.push(record);
    });
    list = [android('t1')];
    const p = press({ replaceConfirmed: true });
    const id = currentFlight()!.id;
    expect(lastRecoverOutcome()).toBeNull();
    const stop = await p;
    await tick();
    const first = lastRecoverOutcome()!;
    expect(first).toEqual({ flightId: id, seq: expect.any(Number), stop });
    expect(first.seq).toBeGreaterThan(purchase!.seq);
    expect(records.map((r) => r.seq)).toEqual([first.seq]);

    const second = await press({ replaceConfirmed: true });
    await tick();
    const next = lastRecoverOutcome()!;
    expect(next.stop).toEqual(second);
    expect(next.seq).toBeGreaterThan(first.seq);
    expect(next.flightId).toBeGreaterThan(id);
    expect(new Set(records.map((r) => r.seq)).size).toBe(2);
    off();
    expect(lastFlightOutcome()).toEqual(purchase);
  });

  it("the recover mark's id comes from the same count as a purchase's", async () => {
    device.platform = 'android';
    await saveManagedOwner(X);
    const first = buy();
    const purchaseId = currentFlight()!.id;
    await sheetOpened();
    sheets[0]!.reject(new Error('cancelled'));
    await first;

    const p = press({ replaceConfirmed: true });
    const recoverId = currentFlight()!.id;
    await p;

    const second = buy();
    const nextId = currentFlight()!.id;
    await sheetOpened(2);
    sheets[1]!.reject(new Error('cancelled'));
    await second;

    expect(recoverId).toBe(purchaseId + 1);
    expect(nextId).toBe(recoverId + 1);
  });
});

// ---- one request per proof -------------------------------------------------

describe('one request per proof', () => {
  beforeEach(() => {
    device.platform = 'android';
    list = [android(ANDROID_TOKEN)];
  });

  it('a recover waits for an activate of the same proof in flight, then sends; the answers are not shared', async () => {
    const activateReply = deferred<Reply>();
    answer = (req) => (req.path === ACTIVATE ? activateReply.promise : R.recovered);
    const opened = open();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const p = press();
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(2));
    await tick();
    await tick();
    expect(sent.map((s) => s.path)).toEqual([ACTIVATE]);
    activateReply.resolve(R.applied);
    expect(await p).toEqual(RECOVERED);
    expect((await opened).result.kind).toBe('done');
    expect(sent.map((s) => s.path)).toEqual([ACTIVATE, RECOVER]);
    expect(sent[0]!.auth).toBe(`Bearer ${OWNER_TOKEN}`);
    expect(sent[1]!.auth).toBeUndefined();
  });

  it('an activate (syncOnOpen) waits for a recover of the same proof in flight, then sends its own request', async () => {
    const recoverReply = deferred<Reply>();
    answer = (req) => (req.path === RECOVER ? recoverReply.promise : R.applied);
    const p = press();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const opened = open();
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(2));
    await tick();
    await tick();
    expect(sent.map((s) => s.path)).toEqual([RECOVER]);
    recoverReply.resolve(R.recovered);
    expect(await p).toEqual(RECOVERED);
    expect((await opened).result.kind).toBe('done');
    expect(sent.map((s) => s.path)).toEqual([RECOVER, ACTIVATE]);
    expect(sent[1]!.auth).toBe(`Bearer ${OWNER_TOKEN}`);
  });

  it('a recover waiting for an activate of the same proof sends nothing once that activate is answered in an unknown API version', async () => {
    const activateReply = deferred<Reply>();
    answer = (req) => (req.path === ACTIVATE ? activateReply.promise : R.recovered);
    const opened = open();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const p = press();
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(2));
    await tick();
    await tick();
    expect(sent.map((s) => s.path)).toEqual([ACTIVATE]);
    activateReply.resolve(UNSUPPORTED);
    expect(await p).toEqual({ kind: 'unsupported' });
    expect((await opened).result.kind).toBe('unsupported');
    expect(recoverSent()).toEqual([]);
    expect(sent.map((s) => s.path)).toEqual([ACTIVATE]);
    expect(await loadManagedOwner()).toBeNull();
  });

  it('an activate (syncOnOpen) waiting for a recover of the same proof sends nothing once that recover is answered in an unknown API version', async () => {
    const recoverReply = deferred<Reply>();
    answer = (req) => (req.path === RECOVER ? recoverReply.promise : R.applied);
    const p = press();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const opened = open();
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(2));
    await tick();
    await tick();
    expect(sent.map((s) => s.path)).toEqual([RECOVER]);
    recoverReply.resolve(UNSUPPORTED);
    expect(await p).toEqual({ kind: 'unsupported' });
    // The same stop as an activate answered in that version itself.
    expect((await opened).result).toEqual({
      kind: 'unsupported',
      saved: false,
      refresh: false,
      space: null,
    });
    expect(sent.map((s) => s.path)).toEqual([RECOVER]);
    expect(plugin.acknowledgePurchase).not.toHaveBeenCalled();
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
  });

  it('a recover whose request throws synchronously leaves nothing for the next activate to wait for', async () => {
    await expect(
      sendRecoverExclusively(ANDROID_TOKEN, (): Promise<string> => {
        throw new Error('sync');
      }),
    ).rejects.toThrow('sync');
    answer = () => R.applied;
    expect((await open()).result.kind).toBe('done');
    expect(sent.map((s) => s.path)).toEqual([ACTIVATE]);
  });

  it('a stale settle after the test reset does not remove a newer registration of the same id', async () => {
    const older = deferred<string>();
    const olderSend = sendRecoverExclusively(ANDROID_TOKEN, () => older.promise);
    resetPassFlowForTesting();
    const newer = deferred<string>();
    const newerSend = sendRecoverExclusively(ANDROID_TOKEN, () => newer.promise);
    older.resolve('older');
    await expect(olderSend).resolves.toBe('older');

    const third = vi.fn(() => Promise.resolve('third'));
    const thirdSend = sendRecoverExclusively(ANDROID_TOKEN, third);
    await tick();
    expect(third).not.toHaveBeenCalled();
    newer.resolve('newer');
    await expect(newerSend).resolves.toBe('newer');
    await expect(thirdSend).resolves.toBe('third');
    expect(third).toHaveBeenCalledTimes(1);
  });
});

// ---- an origin refused while a press waits ----------------------------------

describe('an origin refused while a press waits', () => {
  it('refused while the store read is pending: nothing sent, unsupported', async () => {
    list = newestFirst('a');
    answer = () => R.recovered;
    const read = deferred<{ purchases: unknown[] }>();
    plugin.getPurchases.mockImplementationOnce(() => read.promise);
    const p = press();
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(1));
    noteVersionRefused(ORIGIN);
    read.resolve({ purchases: list });
    expect(await p).toEqual({ kind: 'unsupported' });
    expect(sent).toEqual([]);
    expect(await loadManagedOwner()).toBeNull();
  });

  it('iOS: refused while a stale answer was on its way: no restore, nothing more sent, unsupported', async () => {
    list = newestFirst('a', 'b');
    const stale = deferred<Reply>();
    answer = inOrder(stale.promise, R.recovered);
    const p = press();
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    noteVersionRefused(ORIGIN);
    stale.resolve(STALE);
    expect(await p).toEqual({ kind: 'unsupported' });
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(recoverSent()).toEqual(['a']);
  });

  it('iOS: refused while an empty list was being read: no restore, nothing sent, unsupported', async () => {
    list = [];
    const read = deferred<{ purchases: unknown[] }>();
    plugin.getPurchases.mockImplementationOnce(() => read.promise);
    const p = press();
    await vi.waitFor(() => expect(plugin.getPurchases).toHaveBeenCalledTimes(1));
    noteVersionRefused(ORIGIN);
    read.resolve({ purchases: [] });
    expect(await p).toEqual({ kind: 'unsupported' });
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
  });
});

// ---- before anything is sent -----------------------------------------------

describe('before anything is sent', () => {
  it.each<[string, Parameters<typeof saveManagedOwner>[0]]>([
    ['a key', X],
    ['a Trial signup in progress', { ...X, pendingTrial: true }],
    [
      'a key of another origin',
      { origin: 'https://elsewhere.example.com', ownerToken: OWNER_TOKEN },
    ],
  ])(
    'a stored key with replaceConfirmed false: replaceUnconfirmed, no store read, nothing sent — %s',
    async (_name, owner) => {
      await saveManagedOwner(owner);
      list = [ios('a')];
      expect(await press({ replaceConfirmed: false })).toEqual({ kind: 'replaceUnconfirmed' });
      expect(plugin.getPurchases).not.toHaveBeenCalled();
      expect(plugin.restorePurchases).not.toHaveBeenCalled();
      expect(sent).toEqual([]);
      expect(await loadManagedOwner()).toMatchObject({ ownerToken: OWNER_TOKEN });
    },
  );

  it('a record that cannot be read: temporary, nothing sent', async () => {
    list = [ios('a')];
    answer = () => R.recovered;
    const read = vi
      .spyOn(preferencesKVWithReadStatus, 'get')
      .mockRejectedValue(new Error('storage'));
    try {
      expect(await press({ replaceConfirmed: true })).toEqual(temporary());
      expect(read).toHaveBeenCalled();
    } finally {
      read.mockRestore();
    }
    expect(plugin.getPurchases).not.toHaveBeenCalled();
    expect(sent).toEqual([]);
    expect(await loadManagedOwner()).toBeNull();
  });

  it('recover.ts names no product', () => {
    const source = readFileSync(
      resolve(dirname(fileURLToPath(import.meta.url)), 'recover.ts'),
      'utf8',
    );
    expect(source).not.toMatch(/productIdentifier/);
    expect(source).not.toMatch(/club_pass_12m/);
  });
});
