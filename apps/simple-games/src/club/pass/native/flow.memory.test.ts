/**
 * What one launch remembers about the pass purchases it sent
 * (docs/architecture/managed-clubs.md §9), on Android: a final answer is not
 * sent again on reopening, whichever run earned it; the purchases the owner is
 * told are kept follow the failures over more than one run; and one
 * credential's answers and memories are never another's. The store plugin and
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

import { resetStoreQueueForTesting } from '../../../monetization/storeQueue';
import { saveManagedOwner } from '../../storage/connections';
import { validatePasses } from '../passesApi';
import {
  continueAfterChoice,
  prepareAndBuy,
  resetPassFlowForTesting,
  syncOnOpen,
  type EnabledView,
  type FlowAnswer,
  type PassCredential,
} from './flow';
import {
  activateApplied,
  activatePending,
  ANDROID_TOKEN,
  BINDING,
  boundElsewhereBody,
  errorBody,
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
type Sent = { auth: string; body: Record<string, unknown> };

const X: PassCredential = { origin: ORIGIN, ownerToken: OWNER_TOKEN };
const Y: PassCredential = { origin: ORIGIN, ownerToken: 'c'.repeat(64) };
const VIEW = validatePasses(passesOpenTrial) as EnabledView;
/** The view the fixture's 200s answer with: an already-applied preconsume goes on to consume. */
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
};
const UNAVAILABLE = R.error('pass_verification_unavailable', 503);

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
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { 'X-Club-Api': reply.api ?? '1' },
  });
}

const ackedTokens = () =>
  plugin.acknowledgePurchase.mock.calls.map(
    (c) => (c[0] as { purchaseToken: string }).purchaseToken,
  );
const bearer = (c: PassCredential) => `Bearer ${c.ownerToken}`;
const sheetOpened = (n = 1) => vi.waitFor(() => expect(sheets.length).toBe(n));
const buy = (c: PassCredential = X, view: EnabledView = CURRENT) =>
  prepareAndBuy({ credential: c, view }) as Promise<FlowAnswer>;
const open = (c: PassCredential = X, skipRemembered = true) =>
  syncOnOpen({ credential: c, view: VIEW, skipRemembered });

/** A purchase run to its end; a sheet it opens is turned down with the list as it is. */
async function buyToEnd(c: PassCredential = X): Promise<FlowAnswer> {
  let ended = false;
  const p = buy(c).then((r) => {
    ended = true;
    return r;
  });
  await vi.waitFor(() => expect(ended || sheets.length > 0).toBe(true));
  if (!ended) sheets[0]!.reject(new Error('cancelled'));
  return p;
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
  vi.unstubAllGlobals();
});

// ---- final answers ---------------------------------------------------------

type Way = 'the send on open' | 'the purchase’s own send' | 'the preconsume';

/** Earns one answer for T1 by one of the three sends. */
async function answerOnce(way: Way): Promise<void> {
  if (way === 'the send on open') {
    list = [tx(T1, { isAcknowledged: true })];
    await open();
  } else if (way === 'the purchase’s own send') {
    list = [];
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx(T1));
    await p;
  } else {
    list = [tx(T1)];
    await buyToEnd();
  }
  expect(sent).toHaveLength(1);
  expect(sent[0]!.body.purchaseToken).toBe(T1);
}

const finals: Array<[string, Reply]> = [
  ['invalid', R.error('purchase_invalid', 400)],
  ['unbound', R.error('pass_unbound', 409)],
  ['applied to another contract', R.elsewhere(true)],
  ['applied nowhere', R.elsewhere(false)],
  ['revoked', R.error('pass_revoked', 409)],
  ['in an unknown API version', R.unsupported],
];
const ways: Way[] = ['the send on open', 'the purchase’s own send', 'the preconsume'];
const finalCases = finals.flatMap(([name, reply]) =>
  ways.map((way) => [name, way, reply] as [string, Way, Reply]),
);

describe('a final answer is not sent again on reopening', () => {
  it.each(finalCases)(
    'a purchase answered %s by %s is answered once; reopening sends nothing',
    async (_n, way, reply) => {
      answer = () => reply;
      await answerOnce(way);
      list = [tx(T1, { isAcknowledged: true })];
      await open();
      expect(sent).toHaveLength(1);
    },
  );
});

describe('a 200 clears the memory of an earlier refusal', () => {
  it('refused, then applied by Try again with a failed acknowledge: reopening sends it again and acknowledges it', async () => {
    list = [tx(T1)];
    answer = () => R.error('purchase_invalid', 400);
    expect((await open()).result.kind).toBe('notApplied');
    answer = () => R.applied;
    plugin.acknowledgePurchase.mockRejectedValueOnce(new Error('billing'));
    expect((await open(X, false)).result.kind).toBe('done');
    expect(ackedTokens()).toEqual([T1]);
    const r = await open();
    expect(sent.map((s) => s.body.purchaseToken)).toEqual([T1, T1, T1]);
    expect(ackedTokens()).toEqual([T1, T1]);
    expect(r.result.kind).toBe('done');
    // Acknowledged now: the next reopen sends nothing.
    await open();
    expect(sent).toHaveLength(3);
  });
});

// ---- what the owner is told is kept ------------------------------------------

describe('the purchases told as kept, over more than one run', () => {
  it('a purchase stopped by a temporary failure on open is told as kept on the next failure', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    answer = () => UNAVAILABLE;
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: false });
    expect((await open(X, false)).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
  });

  it('a purchase stopped by a temporary failure before buying is told as kept on the next failure', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    answer = () => UNAVAILABLE;
    expect((await buy()).result).toMatchObject({ kind: 'applyFailed', unapplied: false });
    expect((await buy()).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
  });

  it('a purchase just bought is told as kept on a later failure, also once Play shows it acknowledged', async () => {
    answer = () => UNAVAILABLE;
    const p = buy();
    await sheetOpened();
    sheets[0]!.resolve(tx(T1));
    expect((await p).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
    list = [tx(T1, { isAcknowledged: true })];
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
  });

  it('a 200 clears the mark: a later failure of the same purchase is not told as kept', async () => {
    list = [tx(T1, { isAcknowledged: true })];
    answer = () => UNAVAILABLE;
    await open();
    answer = () => R.applied;
    await open(X, false);
    answer = () => UNAVAILABLE;
    expect((await open(X, false)).result).toMatchObject({ kind: 'applyFailed', unapplied: false });
  });

  it('an unacknowledged purchase that got a 200 is not told as kept when its acknowledge failed', async () => {
    list = [tx(T1)];
    plugin.acknowledgePurchase.mockRejectedValue(new Error('billing'));
    await open();
    expect(ackedTokens()).toEqual([T1]);
    answer = () => UNAVAILABLE;
    // Not finally answered: reopening sends it again.
    expect((await open()).result).toMatchObject({ kind: 'applyFailed', unapplied: false });
    expect(sent).toHaveLength(2);
  });
});

// ---- one credential ------------------------------------------------------------

describe('one credential never adopts another’s answers or memories', () => {
  it('a 200 earned with Y does not make X’s temporary failure read as applied', async () => {
    list = [tx(T1)];
    plugin.acknowledgePurchase.mockRejectedValue(new Error('billing'));
    answer = () => R.applied;
    await open(Y);
    answer = () => UNAVAILABLE;
    expect((await open(X)).result).toMatchObject({ kind: 'applyFailed', unapplied: true });
  });

  it('a run of another credential discards a choice waiting for the owner', async () => {
    list = [tx(T1)];
    answer = () => R.elsewhere(true);
    expect((await buy()).result.kind).toBe('choice');
    list = [];
    await open(Y);
    const r = await continueAfterChoice({ credential: X, view: CURRENT });
    expect(r?.result.kind).toBe('credentialChanged');
    expect(plugin.consumePurchase).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });

  it('a purchase run takes the memories for its credential: what it learns skips on X’s reopen', async () => {
    list = [];
    await open(Y);
    list = [tx(T1)];
    answer = () => R.error('purchase_invalid', 400);
    expect((await buy()).result.kind).toBe('notApplied');
    await open(X);
    expect(sent.map((s) => s.auth)).toEqual([bearer(X)]);
  });

  it('another credential’s send on open of the same purchase waits, then sends its own', async () => {
    await saveManagedOwner(Y);
    list = [tx(T1, { isAcknowledged: true })];
    const first = deferred<Reply>();
    answer = (req) => (req.auth === bearer(X) ? first.promise : R.error('pass_unbound', 409));
    const xRun = open(X);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const yRun = open(Y);
    await new Promise((r) => setTimeout(r, 20));
    expect(sent).toHaveLength(1);
    first.resolve(R.applied);
    const y = await yRun;
    await xRun;
    expect(sent.map((s) => s.auth)).toEqual([bearer(X), bearer(Y)]);
    expect(y.credential).toEqual(Y);
    expect(y.result).toEqual({ kind: 'notApplied', refresh: false, space: null });
  });

  it('a shared answer is acknowledged once, by the run that sent it', async () => {
    list = [tx(T1)];
    const held = deferred<Reply>();
    answer = () => held.promise;
    const a = open(X, true);
    await vi.waitFor(() => expect(sent).toHaveLength(1));
    const b = open(X, false);
    await new Promise((r) => setTimeout(r, 20));
    held.resolve(R.applied);
    await a;
    await b;
    expect(sent).toHaveLength(1);
    expect(ackedTokens()).toEqual([T1]);
  });

  it('two purchases, two credentials: each reopen skips only what its own credential learned', async () => {
    list = [tx(T1, { isAcknowledged: true }), tx(T2, { isAcknowledged: true })];
    answer = () => R.elsewhere(true);
    await open(X);
    await open(Y);
    await open(X);
    expect(sent.map((s) => s.auth)).toEqual([
      bearer(X),
      bearer(X),
      bearer(Y),
      bearer(Y),
      bearer(X),
      bearer(X),
    ]);
  });
});
