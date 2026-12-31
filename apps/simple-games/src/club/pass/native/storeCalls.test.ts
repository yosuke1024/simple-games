import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { plugin, capacitorMock } = vi.hoisted(() => ({
  plugin: {
    getPurchases: vi.fn(),
    getProduct: vi.fn(),
    purchaseProduct: vi.fn(),
    acknowledgePurchase: vi.fn(),
    consumePurchase: vi.fn(),
    restorePurchases: vi.fn(),
  },
  capacitorMock: { platform: 'android' as string },
}));

vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    getPlatform: () => capacitorMock.platform,
    isNativePlatform: () => capacitorMock.platform !== 'web',
  },
}));

import { resetStoreQueueForTesting, STORE_BACKSTOP_MS } from '../../../monetization/storeQueue';
import { ANDROID_TOKEN, BINDING, IOS_JWS, PRODUCT } from './__fixtures__/wire';
import {
  acknowledgePass,
  buyPass,
  CLUB_PASS_PRODUCT_ID,
  consumePass,
  getPassPrice,
  passPlatform,
  readPassPurchases,
  restoreStore,
  STORE_CALL_LIMIT_MS,
  withTimeLimit,
} from './storeCalls';

type Deferred<T> = {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
};

function deferred<T = unknown>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

/** The one argument of the only call made to a plugin method. */
function onlyArgument(fn: ReturnType<typeof vi.fn>): unknown {
  expect(fn).toHaveBeenCalledTimes(1);
  return fn.mock.calls[0]?.[0];
}

const FORBIDDEN_KEYS = ['isConsumable', 'quantity', 'planIdentifier', 'billingPlanType'];

const iosItem = (over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  transactionId: '2000000000000001',
  jwsRepresentation: IOS_JWS,
  appAccountToken: BINDING,
  purchaseDate: '2026-12-01T10:00:00.000Z',
  ...over,
});

const androidItem = (over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  transactionId: 'GPA.0000-0000-0000-00000',
  purchaseToken: ANDROID_TOKEN,
  purchaseState: '1',
  isAcknowledged: false,
  appAccountToken: BINDING,
  purchaseDate: '2026-12-01T19:00:00Z',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  capacitorMock.platform = 'android';
});

afterEach(() => {
  resetStoreQueueForTesting();
  vi.useRealTimers();
});

describe('the fixture and the constant', () => {
  it('name the same product', () => {
    expect(CLUB_PASS_PRODUCT_ID).toBe(PRODUCT);
  });
});

describe('passPlatform', () => {
  it('is the store of a native platform, and null anywhere else', () => {
    capacitorMock.platform = 'ios';
    expect(passPlatform()).toBe('ios');
    capacitorMock.platform = 'android';
    expect(passPlatform()).toBe('android');
    capacitorMock.platform = 'web';
    expect(passPlatform()).toBeNull();
    capacitorMock.platform = 'electron';
    expect(passPlatform()).toBeNull();
  });
});

describe('the exact plugin options per platform', () => {
  it('iOS lists only current entitlements, with no binding filter', async () => {
    capacitorMock.platform = 'ios';
    plugin.getPurchases.mockResolvedValue({ purchases: [] });
    await readPassPurchases();
    expect(onlyArgument(plugin.getPurchases)).toStrictEqual({
      productType: 'inapp',
      onlyCurrentEntitlements: true,
    });
  });

  it('Android lists one-time products and nothing else', async () => {
    plugin.getPurchases.mockResolvedValue({ purchases: [] });
    await readPassPurchases();
    expect(onlyArgument(plugin.getPurchases)).toStrictEqual({ productType: 'inapp' });
  });

  it('the price is asked for the pass as a one-time product', async () => {
    plugin.getProduct.mockResolvedValue({
      product: { identifier: 'club_pass_12m', priceString: '$9.99' },
    });
    await getPassPrice();
    expect(onlyArgument(plugin.getProduct)).toStrictEqual({
      productIdentifier: PRODUCT,
      productType: 'inapp',
    });
  });

  it('the iOS purchase carries the binding and no acknowledge option', async () => {
    capacitorMock.platform = 'ios';
    plugin.purchaseProduct.mockResolvedValue(iosItem());
    await buyPass(BINDING, () => undefined);
    const options = onlyArgument(plugin.purchaseProduct);
    expect(options).toStrictEqual({
      productIdentifier: PRODUCT,
      productType: 'inapp',
      appAccountToken: BINDING,
    });
    expect(Object.keys(options as object)).not.toContain('autoAcknowledgePurchases');
  });

  it('the Android purchase turns the automatic acknowledge off and carries the binding', async () => {
    plugin.purchaseProduct.mockResolvedValue(androidItem());
    await buyPass(BINDING, () => undefined);
    expect(onlyArgument(plugin.purchaseProduct)).toStrictEqual({
      productIdentifier: PRODUCT,
      productType: 'inapp',
      appAccountToken: BINDING,
      autoAcknowledgePurchases: false,
    });
  });

  it('never asks for a consumable, a quantity or a plan on either platform', async () => {
    for (const platform of ['ios', 'android']) {
      vi.clearAllMocks();
      capacitorMock.platform = platform;
      plugin.purchaseProduct.mockResolvedValue(platform === 'ios' ? iosItem() : androidItem());
      await buyPass(BINDING, () => undefined);
      const keys = Object.keys(onlyArgument(plugin.purchaseProduct) as object);
      for (const key of FORBIDDEN_KEYS) expect(keys, `${platform}: ${key}`).not.toContain(key);
    }
  });

  it('acknowledge and consume pass the token and nothing else', async () => {
    plugin.acknowledgePurchase.mockResolvedValue(undefined);
    plugin.consumePurchase.mockResolvedValue(undefined);
    await acknowledgePass(ANDROID_TOKEN);
    await consumePass(ANDROID_TOKEN);
    expect(onlyArgument(plugin.acknowledgePurchase)).toStrictEqual({
      purchaseToken: ANDROID_TOKEN,
    });
    expect(onlyArgument(plugin.consumePurchase)).toStrictEqual({ purchaseToken: ANDROID_TOKEN });
  });
});

describe('readPassPurchases', () => {
  it('an empty Android list is an empty answer, not a failure', async () => {
    plugin.getPurchases.mockResolvedValue({ purchases: [] });
    expect(await readPassPurchases()).toEqual({ kind: 'ok', value: [] });
  });

  it.each([
    ['no purchases key', {}],
    ['purchases as an object', { purchases: {} }],
    ['a stray bare transaction', androidItem()],
    ['null', null],
    ['undefined', undefined],
  ])('a list that is not an array is a failure (%s)', async (_label, value) => {
    plugin.getPurchases.mockResolvedValue(value);
    expect(await readPassPurchases()).toEqual({ kind: 'failed' });
  });

  it('a rejected read is a failure', async () => {
    plugin.getPurchases.mockRejectedValue(new Error('billing unavailable'));
    expect(await readPassPurchases()).toEqual({ kind: 'failed' });
  });

  it.each<[string, string, unknown[]]>([
    ['Android', 'android', []],
    ['Android', 'android', [androidItem()]],
    ['iOS', 'ios', [iosItem()]],
  ])(
    '%s: a query the store answered with a failure is a failure, whatever the list holds',
    async (_label, platform, purchases) => {
      capacitorMock.platform = platform;
      plugin.getPurchases.mockResolvedValue({ purchases, queryFailed: true });
      expect(await readPassPurchases()).toEqual({ kind: 'failed' });
    },
  );

  it.each([
    ['false', { queryFailed: false }],
    ['a value other than true', { queryFailed: 'true' }],
  ])('a failure mark of %s is not a failure', async (_label, mark) => {
    plugin.getPurchases.mockResolvedValue({ purchases: [], ...mark });
    expect(await readPassPurchases()).toEqual({ kind: 'ok', value: [] });
  });

  it('off a native platform it fails without calling the store', async () => {
    capacitorMock.platform = 'web';
    expect(await readPassPurchases()).toEqual({ kind: 'failed' });
    expect(plugin.getPurchases).not.toHaveBeenCalled();
  });

  it('iOS keeps the pass, drops revoked, other products and id-less items', async () => {
    capacitorMock.platform = 'ios';
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        iosItem({ transactionId: 'kept' }),
        iosItem({ transactionId: 'kept-null-revocation', revocationDate: null }),
        iosItem({ transactionId: 'revoked', revocationDate: '2026-12-02T00:00:00.000Z' }),
        iosItem({ transactionId: 'other', productIdentifier: 'remove_ads' }),
        iosItem({ transactionId: '' }),
        iosItem({ transactionId: 7 }),
        'not an object',
        null,
      ],
    });
    const result = await readPassPurchases();
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.value.map((p) => p.id)).toEqual(['kept', 'kept-null-revocation']);
    expect(result.value[0]).toEqual({
      id: 'kept',
      proof: { platform: 'ios', signedTransaction: IOS_JWS },
      binding: BINDING,
      state: 'purchased',
      acknowledged: null,
      purchaseDate: '2026-12-01T10:00:00.000Z',
    });
  });

  it('iOS gives a null binding when the key is absent', async () => {
    capacitorMock.platform = 'ios';
    const item: Record<string, unknown> = iosItem();
    delete item.appAccountToken;
    plugin.getPurchases.mockResolvedValue({ purchases: [item] });
    const result = await readPassPurchases();
    expect(result.kind === 'ok' && result.value[0]?.binding).toBeNull();
  });

  it("Android maps '1' to purchased and '2' to pending, and drops every other state", async () => {
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        androidItem({ purchaseToken: 'bought', isAcknowledged: true }),
        androidItem({ purchaseToken: 'waiting' }),
        androidItem({ purchaseToken: 'pending', purchaseState: '2' }),
        androidItem({ purchaseToken: 'unspecified', purchaseState: '0' }),
        androidItem({ purchaseToken: 'number', purchaseState: 1 }),
        androidItem({ purchaseToken: 'other', productIdentifier: 'remove_ads' }),
        androidItem({ purchaseToken: '' }),
      ],
    });
    const result = await readPassPurchases();
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.value.map((p) => [p.id, p.state, p.acknowledged])).toEqual([
      ['bought', 'purchased', true],
      ['waiting', 'purchased', false],
      ['pending', 'pending', false],
    ]);
    expect(result.value[0]).toEqual({
      id: 'bought',
      proof: { platform: 'android', purchaseToken: 'bought' },
      binding: BINDING,
      state: 'purchased',
      acknowledged: true,
      // The device's local time with a Z: never used.
      purchaseDate: null,
    });
  });

  it('Android counts a purchase as acknowledged only when the store says true', async () => {
    const missing: Record<string, unknown> = androidItem({ purchaseToken: 'missing' });
    delete missing.isAcknowledged;
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        missing,
        androidItem({ purchaseToken: 'null', isAcknowledged: null }),
        androidItem({ purchaseToken: 'text', isAcknowledged: 'true' }),
        androidItem({ purchaseToken: 'yes', isAcknowledged: true }),
      ],
    });
    const result = await readPassPurchases();
    expect(result.kind === 'ok' && result.value.map((p) => [p.id, p.acknowledged])).toEqual([
      ['missing', false],
      ['null', false],
      ['text', false],
      ['yes', true],
    ]);
  });

  it('Android gives a null binding when the store returns null', async () => {
    plugin.getPurchases.mockResolvedValue({ purchases: [androidItem({ appAccountToken: null })] });
    const result = await readPassPurchases();
    expect(result.kind === 'ok' && result.value[0]?.binding).toBeNull();
  });
});

describe('the proof form checks (a purchase is kept, its proof is null)', () => {
  const jwsPart = (n: number) => 'a'.repeat(n);

  it.each([
    ['a 3-part JWS', IOS_JWS, true],
    ['a JWS at the 32,768 limit', `${jwsPart(32766 - 2)}.b.c`, true],
    ['a JWS one over the limit', `${jwsPart(32767 - 2)}.b.c`, false],
    ['2 parts', 'aaaa.bbbb', false],
    ['4 parts', 'a.b.c.d', false],
    ['an empty part', 'a..c', false],
    ['a padding character', 'a.b.c=', false],
    ['a non-string', 42, false],
  ])('iOS: %s', async (_label, jws, valid) => {
    capacitorMock.platform = 'ios';
    plugin.getPurchases.mockResolvedValue({ purchases: [iosItem({ jwsRepresentation: jws })] });
    const result = await readPassPurchases();
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]?.proof).toEqual(
      valid ? { platform: 'ios', signedTransaction: jws } : null,
    );
  });

  it.each([
    ['a plain token', ANDROID_TOKEN, true],
    ['a token at the 8,192 limit', 't'.repeat(8192), true],
    ['a token one over the limit', 't'.repeat(8193), false],
    ['a token with a space', 'abc def', false],
    ['a token with a newline', 'abc\ndef', false],
  ])('Android: %s', async (_label, token, valid) => {
    plugin.getPurchases.mockResolvedValue({ purchases: [androidItem({ purchaseToken: token })] });
    const result = await readPassPurchases();
    expect(result.kind).toBe('ok');
    if (result.kind !== 'ok') return;
    expect(result.value).toHaveLength(1);
    expect(result.value[0]?.id).toBe(token);
    expect(result.value[0]?.proof).toEqual(
      valid ? { platform: 'android', purchaseToken: token } : null,
    );
  });
});

describe('buyPass', () => {
  it.each([
    ['lower case', BINDING.toLowerCase()],
    ['empty', ''],
    ['no dashes', BINDING.split('-').join('')],
    ['a trailing space', `${BINDING} `],
  ])('refuses a binding that is not the contract form (%s): no call, no start', async (_l, b) => {
    const onStarted = vi.fn();
    for (const platform of ['ios', 'android']) {
      capacitorMock.platform = platform;
      expect(await buyPass(b, onStarted)).toEqual({ kind: 'refused' });
    }
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(onStarted).not.toHaveBeenCalled();
  });

  it('refuses off a native platform without a call', async () => {
    capacitorMock.platform = 'web';
    const onStarted = vi.fn();
    expect(await buyPass(BINDING, onStarted)).toEqual({ kind: 'refused' });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(onStarted).not.toHaveBeenCalled();
  });

  it('calls onStarted when the queue reaches the call, not before', async () => {
    const read = deferred();
    plugin.getPurchases.mockReturnValue(read.promise);
    const sheet = deferred();
    plugin.purchaseProduct.mockReturnValue(sheet.promise);
    const onStarted = vi.fn(() => {
      // The sheet is opened right after this, inside the same turn.
      expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    });
    const listing = readPassPurchases();
    const buying = buyPass(BINDING, onStarted);
    await Promise.resolve();
    expect(onStarted).not.toHaveBeenCalled();
    read.resolve({ purchases: [] });
    await listing;
    await vi.waitFor(() => expect(onStarted).toHaveBeenCalledTimes(1));
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
    sheet.resolve(androidItem());
    expect((await buying).kind).toBe('bought');
  });

  it('a pass transaction is bought, read by the list rules', async () => {
    plugin.purchaseProduct.mockResolvedValue(androidItem());
    expect(await buyPass(BINDING, () => undefined)).toEqual({
      kind: 'bought',
      purchase: {
        id: ANDROID_TOKEN,
        proof: { platform: 'android', purchaseToken: ANDROID_TOKEN },
        binding: BINDING,
        state: 'purchased',
        acknowledged: false,
        purchaseDate: null,
      },
    });
  });

  it('a pass bought with a proof that fails the form is still bought, with a null proof', async () => {
    capacitorMock.platform = 'ios';
    plugin.purchaseProduct.mockResolvedValue(iosItem({ jwsRepresentation: 'not-a-jws' }));
    const result = await buyPass(BINDING, () => undefined);
    expect(result.kind === 'bought' && result.purchase.proof).toBeNull();
  });

  it.each([
    ['the ad removal', () => androidItem({ productIdentifier: 'remove_ads' })],
    ['a pending pass', () => androidItem({ purchaseState: '2' })],
    ['a pass in an unknown state', () => androidItem({ purchaseState: '0' })],
    ['undefined', () => undefined],
    ['a string', () => 'done'],
    ['an array', () => [androidItem()]],
  ])('Android: %s is unknown', async (_label, value) => {
    plugin.purchaseProduct.mockResolvedValue(value());
    expect(await buyPass(BINDING, () => undefined)).toEqual({ kind: 'unknown' });
  });

  it('iOS: the ad removal is unknown', async () => {
    capacitorMock.platform = 'ios';
    plugin.purchaseProduct.mockResolvedValue(iosItem({ productIdentifier: 'remove_ads' }));
    expect(await buyPass(BINDING, () => undefined)).toEqual({ kind: 'unknown' });
  });

  it("iOS: a rejection with 'Transaction pending' says so; any other text does not", async () => {
    capacitorMock.platform = 'ios';
    plugin.purchaseProduct.mockRejectedValueOnce(new Error('Transaction pending'));
    expect(await buyPass(BINDING, () => undefined)).toEqual({
      kind: 'rejected',
      pendingText: true,
    });
    plugin.purchaseProduct.mockRejectedValueOnce(new Error('User cancelled'));
    expect(await buyPass(BINDING, () => undefined)).toEqual({
      kind: 'rejected',
      pendingText: false,
    });
    plugin.purchaseProduct.mockRejectedValueOnce('Transaction pending');
    expect(await buyPass(BINDING, () => undefined)).toEqual({
      kind: 'rejected',
      pendingText: false,
    });
  });

  it('Android: a rejection never reads as pending, whatever its text', async () => {
    plugin.purchaseProduct.mockRejectedValue(new Error('Transaction pending'));
    expect(await buyPass(BINDING, () => undefined)).toEqual({
      kind: 'rejected',
      pendingText: false,
    });
  });

  it('puts no time limit on the purchase sheet', async () => {
    vi.useFakeTimers();
    const sheet = deferred();
    plugin.purchaseProduct.mockReturnValue(sheet.promise);
    let result: unknown = 'pending';
    void buyPass(BINDING, () => undefined).then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(STORE_CALL_LIMIT_MS * 4);
    expect(result).toBe('pending');
    sheet.resolve(androidItem());
    await vi.advanceTimersByTimeAsync(0);
    expect(result).toMatchObject({ kind: 'bought' });
  });
});

describe('acknowledgePass and consumePass', () => {
  const actions = [
    ['acknowledgePass', acknowledgePass, plugin.acknowledgePurchase],
    ['consumePass', consumePass, plugin.consumePurchase],
  ] as const;

  describe.each(actions)('%s', (_name, action, call) => {
    it.each([
      ['undefined', undefined],
      ['null', null],
      ['an empty object', {}],
      ['an object without a purchase', { ok: true }],
    ])('%s is ok', async (_label, value) => {
      call.mockResolvedValue(value);
      expect(await action(ANDROID_TOKEN)).toBe('ok');
    });

    it.each([
      ['an object with transactionId', { transactionId: 'GPA.1' }],
      ['an object with purchaseToken', { purchaseToken: 'other' }],
      ['an object with an undefined transactionId', { transactionId: undefined }],
      ['a string', 'ok'],
      ['an array', []],
    ])('%s is a failure', async (_label, value) => {
      call.mockResolvedValue(value);
      expect(await action(ANDROID_TOKEN)).toBe('failed');
    });

    it('a rejection is a failure', async () => {
      call.mockRejectedValue(new Error('item not owned'));
      expect(await action(ANDROID_TOKEN)).toBe('failed');
    });

    it('never calls the plugin on iOS or off a native platform', async () => {
      call.mockResolvedValue(undefined);
      for (const platform of ['ios', 'web']) {
        capacitorMock.platform = platform;
        expect(await action(ANDROID_TOKEN)).toBe('failed');
      }
      expect(call).not.toHaveBeenCalled();
    });

    it('times out at 15 s, does not read the late value, and leaves no timer', async () => {
      vi.useFakeTimers();
      const late = deferred();
      call.mockReturnValue(late.promise);
      let result: unknown = 'pending';
      void action(ANDROID_TOKEN).then((r) => (result = r));
      await vi.advanceTimersByTimeAsync(STORE_CALL_LIMIT_MS - 1);
      expect(result).toBe('pending');
      await vi.advanceTimersByTimeAsync(1);
      expect(result).toBe('timeout');
      expect(vi.getTimerCount()).toBe(0);
      // A late answer, even a stray purchase, changes nothing and is not read.
      let reads = 0;
      late.resolve({
        get transactionId() {
          reads += 1;
          return 'GPA.late';
        },
      });
      await vi.advanceTimersByTimeAsync(0);
      expect(result).toBe('timeout');
      expect(reads).toBe(0);
    });

    it('clears its timer when the store answers first', async () => {
      vi.useFakeTimers();
      call.mockResolvedValue(undefined);
      const result = action(ANDROID_TOKEN);
      await vi.advanceTimersByTimeAsync(0);
      expect(await result).toBe('ok');
      expect(vi.getTimerCount()).toBe(0);
    });
  });
});

describe('getPassPrice', () => {
  it('returns the price text', async () => {
    plugin.getProduct.mockResolvedValue({
      product: { identifier: 'club_pass_12m', priceString: '$9.99' },
    });
    expect(await getPassPrice()).toBe('$9.99');
  });

  it.each([
    ['wrong product', { product: { identifier: 'remove_ads', priceString: '$3.99' } }],
    ['unidentified price', { product: { priceString: '$9.99' } }],
    ['whitespace price', { product: { identifier: 'club_pass_12m', priceString: '  ' } }],
    ['an empty price', { product: { priceString: '' } }],
    ['no price', { product: {} }],
    ['a numeric price', { product: { priceString: 9.99 } }],
    ['no product', {}],
    ['null', null],
  ])('%s is null', async (_label, value) => {
    plugin.getProduct.mockResolvedValue(value);
    expect(await getPassPrice()).toBeNull();
  });

  it('a rejection is null', async () => {
    plugin.getProduct.mockRejectedValue(new Error('not found'));
    expect(await getPassPrice()).toBeNull();
  });

  it('a read past 15 s is null', async () => {
    vi.useFakeTimers();
    plugin.getProduct.mockReturnValue(deferred().promise);
    let result: unknown = 'pending';
    void getPassPrice().then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(STORE_CALL_LIMIT_MS);
    expect(result).toBeNull();
  });
});

describe('the 15 s caller limit', () => {
  it('a list read times out at 15 s and its late value is not read', async () => {
    vi.useFakeTimers();
    const late = deferred();
    plugin.getPurchases.mockReturnValue(late.promise);
    let result: unknown = 'pending';
    void readPassPurchases().then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(STORE_CALL_LIMIT_MS - 1);
    expect(result).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toEqual({ kind: 'timeout' });
    expect(vi.getTimerCount()).toBe(0);
    let reads = 0;
    late.resolve({
      get purchases() {
        reads += 1;
        return [androidItem()];
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(result).toEqual({ kind: 'timeout' });
    expect(reads).toBe(0);
  });

  it('counts the wait in the queue: a read behind an open sheet times out uncalled', async () => {
    vi.useFakeTimers();
    plugin.purchaseProduct.mockReturnValue(deferred().promise);
    void buyPass(BINDING, () => undefined);
    let result: unknown = 'pending';
    void readPassPurchases().then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(STORE_CALL_LIMIT_MS);
    expect(result).toEqual({ kind: 'timeout' });
    expect(plugin.getPurchases).not.toHaveBeenCalled();
  });
});

describe('withTimeLimit', () => {
  it('passes a value through and clears its timer', async () => {
    vi.useFakeTimers();
    const result = withTimeLimit(Promise.resolve(3), 1000);
    await vi.advanceTimersByTimeAsync(0);
    expect(await result).toEqual({ kind: 'ok', value: 3 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('turns a rejection into a failure and clears its timer', async () => {
    vi.useFakeTimers();
    const result = withTimeLimit(Promise.reject(new Error('no')), 1000);
    await vi.advanceTimersByTimeAsync(0);
    expect(await result).toEqual({ kind: 'failed' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('times out with one timer, and a late rejection is neither read nor left unhandled', async () => {
    vi.useFakeTimers();
    const late = deferred<number>();
    const result = withTimeLimit(late.promise, 1000);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toEqual({ kind: 'timeout' });
    expect(vi.getTimerCount()).toBe(0);
    late.reject(new Error('late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(await result).toEqual({ kind: 'timeout' });
  });
});

describe('restoreStore', () => {
  it('restoreStore (iOS) calls restorePurchases once through the interactive queue and resolves ok', async () => {
    vi.useFakeTimers();
    capacitorMock.platform = 'ios';
    const read = deferred();
    plugin.getPurchases.mockReturnValueOnce(read.promise);
    const restore = deferred();
    plugin.restorePurchases.mockReturnValue(restore.promise);
    const listing = readPassPurchases();
    let result: unknown = 'pending';
    void restoreStore().then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(0);
    // It waits its turn behind the read in the shared queue.
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    read.resolve({ purchases: [] });
    await listing;
    await vi.advanceTimersByTimeAsync(0);
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(plugin.restorePurchases).toHaveBeenCalledWith();
    // An interactive item: a read behind it is not let through at the read
    // backstop, only its own 15 s caller limit ends it, uncalled.
    plugin.getProduct.mockResolvedValue({
      product: { identifier: 'club_pass_12m', priceString: '$9.99' },
    });
    let price: unknown = 'pending';
    void getPassPrice().then((r) => (price = r));
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
    expect(price).toBeNull();
    expect(plugin.getProduct).not.toHaveBeenCalled();
    expect(result).toBe('pending');
    restore.resolve(undefined);
    await vi.advanceTimersByTimeAsync(0);
    expect(result).toEqual({ kind: 'ok', value: undefined });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it("restoreStore resolves 'failed' on a rejection or a synchronous throw", async () => {
    capacitorMock.platform = 'ios';
    plugin.restorePurchases.mockRejectedValueOnce(new Error('sign-in cancelled'));
    expect(await restoreStore()).toEqual({ kind: 'failed' });
    plugin.restorePurchases.mockImplementationOnce(() => {
      throw new Error('not available');
    });
    expect(await restoreStore()).toEqual({ kind: 'failed' });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(2);
    // Neither failure holds the queue: the next call runs.
    plugin.getPurchases.mockResolvedValue({ purchases: [] });
    expect(await readPassPurchases()).toEqual({ kind: 'ok', value: [] });
  });

  it("restoreStore resolves 'timeout' at the interactive limit counted from the call (the queue wait included), and a later settle is not read", async () => {
    vi.useFakeTimers();
    capacitorMock.platform = 'ios';
    // A read ahead of it that never settles: the queue lets the restore run
    // only at the read backstop, 15 s after the call.
    plugin.getPurchases.mockReturnValueOnce(deferred().promise);
    const late = deferred();
    plugin.restorePurchases.mockReturnValue(late.promise);
    void readPassPurchases();
    let result: unknown = 'pending';
    void restoreStore().then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive - STORE_BACKSTOP_MS.read - 1);
    expect(result).toBe('pending');
    await vi.advanceTimersByTimeAsync(1);
    expect(result).toEqual({ kind: 'timeout' });
    // A late settle, even a rejection, changes nothing and is not left unhandled.
    late.reject(new Error('late'));
    await vi.advanceTimersByTimeAsync(0);
    expect(result).toEqual({ kind: 'timeout' });
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
  });

  it("restoreStore on Android or the Web calls nothing and resolves 'failed'", async () => {
    plugin.restorePurchases.mockResolvedValue(undefined);
    for (const platform of ['android', 'web', 'electron']) {
      capacitorMock.platform = platform;
      expect(await restoreStore(), platform).toEqual({ kind: 'failed' });
    }
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(plugin.getPurchases).not.toHaveBeenCalled();
  });
});
