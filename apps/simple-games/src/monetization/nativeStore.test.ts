import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { plugin, capacitorMock } = vi.hoisted(() => ({
  plugin: {
    isBillingSupported: vi.fn(),
    getProduct: vi.fn(),
    purchaseProduct: vi.fn(),
    restorePurchases: vi.fn(),
    getPurchases: vi.fn(),
  },
  capacitorMock: { platform: 'android' as string },
}));

vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => capacitorMock.platform },
}));

import { createMemoryKV } from '../storage/kv';
import {
  getAdRemovalPrice,
  getAdRemovalOffer,
  initAdRemoval,
  isPurchaseAvailable,
  purchaseAdRemoval,
  resetAdRemovalForTesting,
  restoreAdRemoval,
} from './adRemoval';
import {
  initNativeStore,
  isEntitlingTransaction,
  resetNativeStoreForTesting,
  readAdRemovalPurchaseProof,
} from './nativeStore';
import { isAdRemovalActive, subscribeAdRemovalPurchase } from './adRemoval';
import { resetStoreQueueForTesting, STORE_BACKSTOP_MS } from './storeQueue';

beforeEach(async () => {
  vi.clearAllMocks();
  capacitorMock.platform = 'android';
  plugin.isBillingSupported.mockResolvedValue({ isBillingSupported: true });
  plugin.getProduct.mockResolvedValue({
    product: { identifier: 'remove_ads', priceString: '¥580' },
  });
  await initAdRemoval(createMemoryKV());
});

afterEach(() => {
  resetStoreQueueForTesting();
  vi.useRealTimers();
  resetNativeStoreForTesting();
  resetAdRemovalForTesting();
});

describe('platform selection', () => {
  it('stays unavailable on the web, without probing any store', async () => {
    capacitorMock.platform = 'web';
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(false);
    expect(plugin.isBillingSupported).not.toHaveBeenCalled();
    expect(plugin.getProduct).not.toHaveBeenCalled();
  });

  it('probes Play on Android and the product itself on iOS', async () => {
    await initNativeStore();
    expect(plugin.isBillingSupported).toHaveBeenCalled();
    expect(plugin.getProduct).not.toHaveBeenCalled();

    resetNativeStoreForTesting();
    vi.clearAllMocks();
    capacitorMock.platform = 'ios';
    await initNativeStore();
    // The App Store is always "supported" on iOS, so that probe would say
    // nothing about whether there is anything to sell.
    expect(plugin.isBillingSupported).not.toHaveBeenCalled();
    expect(plugin.getProduct).toHaveBeenCalledWith({
      productIdentifier: 'remove_ads',
      productType: 'inapp',
    });
  });
});

describe('read-only online purchase proof', () => {
  it('extracts only a settled remove_ads Play token without requiring a product/availability probe', async () => {
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: 'other', purchaseState: '1', purchaseToken: 'other-token' },
        { productIdentifier: 'remove_ads', purchaseState: '2', purchaseToken: 'pending-token' },
        { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'owned-token' },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toEqual({
      platform: 'android',
      purchaseToken: 'owned-token',
    });
    expect(plugin.getPurchases).toHaveBeenCalledWith({ productType: 'inapp' });
    expect(plugin.getProduct).not.toHaveBeenCalled();
    expect(plugin.isBillingSupported).not.toHaveBeenCalled();
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
  });
  it('reads current StoreKit entitlements and never falls back to receipt or a revoked transaction', async () => {
    capacitorMock.platform = 'ios';
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        {
          productIdentifier: 'remove_ads',
          revocationDate: '2026-12-02',
          jwsRepresentation: 'revoked.payload.signature',
        },
        { productIdentifier: 'remove_ads', receipt: 'legacy-receipt' },
        {
          productIdentifier: 'remove_ads',
          transactionId: 't1',
          jwsRepresentation: 'header.payload.signature',
        },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toEqual({
      platform: 'ios',
      signedTransaction: 'header.payload.signature',
    });
    expect(plugin.getPurchases).toHaveBeenCalledWith({
      productType: 'inapp',
      onlyCurrentEntitlements: true,
    });
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
  });
  it('returns no assertion for unavailable, empty, malformed or nonnative store responses', async () => {
    plugin.getPurchases.mockRejectedValueOnce(new Error('offline'));
    expect(await readAdRemovalPurchaseProof()).toBeNull();
    plugin.getPurchases.mockResolvedValueOnce({ purchases: [] });
    expect(await readAdRemovalPurchaseProof()).toBeNull();
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [
        { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'bad token' },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toBeNull();
    capacitorMock.platform = 'web';
    const calls = plugin.getPurchases.mock.calls.length;
    expect(await readAdRemovalPurchaseProof()).toBeNull();
    expect(plugin.getPurchases).toHaveBeenCalledTimes(calls);
  });
  it('bounds an unresponsive store query and ignores its late proof', async () => {
    vi.useFakeTimers();
    let resolve!: (value: unknown) => void;
    plugin.getPurchases.mockImplementationOnce(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    const proof = readAdRemovalPurchaseProof();
    await vi.advanceTimersByTimeAsync(8000);
    await expect(proof).resolves.toBeNull();
    resolve({
      purchases: [
        { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'late-token' },
      ],
    });
    vi.useRealTimers();
  });
});

describe('isEntitlingTransaction', () => {
  it('grants nothing before a platform is chosen', () => {
    expect(isEntitlingTransaction({ purchaseState: '1' } as never)).toBe(false);
  });

  it('accepts only Play’s settled state on Android', async () => {
    await initNativeStore();
    expect(isEntitlingTransaction({ purchaseState: '1' } as never)).toBe(true);
    expect(isEntitlingTransaction({ purchaseState: '2' } as never)).toBe(false);
    expect(isEntitlingTransaction({ purchaseState: '0' } as never)).toBe(false);
  });

  it('accepts a StoreKit transaction unless it was revoked', async () => {
    capacitorMock.platform = 'ios';
    await initNativeStore();
    expect(
      isEntitlingTransaction({ transactionId: 't1', jwsRepresentation: 'a.b.c' } as never),
    ).toBe(true);
    expect(
      isEntitlingTransaction({
        transactionId: 't1',
        revocationDate: '2026-08-17T00:00:00Z',
      } as never),
    ).toBe(false);
  });
});

describe('availability', () => {
  it('becomes available only after Play confirms billing support', async () => {
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(true);
  });

  it('stays unavailable when Play reports no billing support', async () => {
    plugin.isBillingSupported.mockResolvedValue({ isBillingSupported: false });
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(false);
  });

  it('stays unavailable when the support probe throws (no Play services)', async () => {
    plugin.isBillingSupported.mockRejectedValue(new Error('no play services'));
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(false);
  });

  it('stays unavailable on iOS when the product is not configured', async () => {
    capacitorMock.platform = 'ios';
    plugin.getProduct.mockRejectedValue(new Error('Product not found'));
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(false);
  });

  it('becomes available on iOS once the product resolves', async () => {
    capacitorMock.platform = 'ios';
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(true);
  });
});

describe('price', () => {
  it('reads the localized price from the store product', async () => {
    await initNativeStore();
    expect(await getAdRemovalPrice()).toBe('¥580');
    expect(plugin.getProduct).toHaveBeenCalledWith({
      productIdentifier: 'remove_ads',
      productType: 'inapp',
    });
  });

  it('returns a null price when the product is missing', async () => {
    plugin.getProduct.mockRejectedValue(new Error('Product not found'));
    await initNativeStore();
    expect(await getAdRemovalPrice()).toBeNull();
  });
});

describe('purchase', () => {
  it('grants the entitlement on a settled purchase', async () => {
    plugin.purchaseProduct.mockResolvedValue({
      transactionId: 't1',
      productIdentifier: 'remove_ads',
      purchaseState: '1',
    });
    await initNativeStore();
    expect(await purchaseAdRemoval()).toBe(true);
  });

  it('grants nothing on a pending purchase', async () => {
    plugin.purchaseProduct.mockResolvedValue({
      transactionId: 't1',
      productIdentifier: 'remove_ads',
      purchaseState: '2',
    });
    await initNativeStore();
    expect(await purchaseAdRemoval()).toBe(false);
  });

  it('treats a cancelled purchase as a quiet no', async () => {
    plugin.purchaseProduct.mockRejectedValue(new Error('User cancelled'));
    await initNativeStore();
    expect(await purchaseAdRemoval()).toBe(false);
  });

  it('treats an iOS "Ask to Buy" deferral as a quiet no', async () => {
    capacitorMock.platform = 'ios';
    // StoreKit rejects rather than returning a pending transaction.
    plugin.purchaseProduct.mockRejectedValue(new Error('Transaction pending'));
    await initNativeStore();
    expect(await purchaseAdRemoval()).toBe(false);
  });
});

describe('restore', () => {
  it('finds a previously settled remove_ads purchase', async () => {
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: 'other_thing', purchaseState: '1' },
        { productIdentifier: 'remove_ads', purchaseState: '1' },
      ],
    });
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(true);
    expect(plugin.getPurchases).toHaveBeenCalledWith({ productType: 'inapp' });
  });

  it('asks StoreKit for current entitlements only', async () => {
    capacitorMock.platform = 'ios';
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: 'a.b.c' },
      ],
    });
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(true);
    expect(plugin.getPurchases).toHaveBeenCalledWith({
      productType: 'inapp',
      onlyCurrentEntitlements: true,
    });
  });

  it('does not restore a refunded iOS purchase', async () => {
    capacitorMock.platform = 'ios';
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        {
          productIdentifier: 'remove_ads',
          transactionId: 't1',
          jwsRepresentation: 'a.b.c',
          revocationDate: '2026-08-17T00:00:00Z',
        },
      ],
    });
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(false);
  });

  it('still checks ownership when restorePurchases itself fails', async () => {
    plugin.restorePurchases.mockRejectedValue(new Error('offline'));
    plugin.getPurchases.mockResolvedValue({
      purchases: [{ productIdentifier: 'remove_ads', purchaseState: '1' }],
    });
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(true);
  });

  it('finds nothing without a purchase', async () => {
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({ purchases: [] });
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(false);
  });

  it('grants nothing when the ownership query fails', async () => {
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockRejectedValue(new Error('offline'));
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// The serial store queue (every plugin call goes through storeQueue.ts). The
// queue changes only the ORDER of calls; the tests below pin that every
// method still answers what it answered before, plus the one deliberate
// change: a purchase call that settles with another product's transaction
// grants nothing.
// ---------------------------------------------------------------------------

const PASS_PRODUCT_ID = 'club_pass_12m';

interface Gate<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason: unknown) => void;
}

function gate<T>(): Gate<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function flushMicrotasks(): Promise<void> {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

/** A memory store that records every write, to show what was (not) saved. */
function recordingKV() {
  const kv = createMemoryKV();
  const writes: Array<[string, string]> = [];
  const set = kv.set;
  kv.set = (key, value) => {
    writes.push([key, value]);
    return set(key, value);
  };
  return { kv, writes };
}

describe('store queue: the five calls answer as before', () => {
  it.each([
    {
      platform: 'android',
      owned: { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'tok' },
      proof: { platform: 'android', purchaseToken: 'tok' },
    },
    {
      platform: 'ios',
      owned: { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: 'a.b.c' },
      proof: { platform: 'ios', signedTransaction: 'a.b.c' },
    },
  ])('returns the settled answers on $platform', async ({ platform, owned, proof }) => {
    vi.useFakeTimers();
    capacitorMock.platform = platform;
    plugin.purchaseProduct.mockResolvedValue(owned);
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({ purchases: [owned] });
    await initNativeStore();
    expect(isPurchaseAvailable()).toBe(true);
    expect(await getAdRemovalPrice()).toBe('¥580');
    expect(await readAdRemovalPurchaseProof()).toEqual(proof);
    expect(await restoreAdRemoval()).toBe(true);
    resetAdRemovalForTesting();
    await initAdRemoval(createMemoryKV());
    resetNativeStoreForTesting();
    await initNativeStore();
    expect(await purchaseAdRemoval()).toBe(true);
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
  });

  it.each(['android', 'ios'])(
    'returns the quiet false/null on every rejection on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      plugin.isBillingSupported.mockRejectedValue(new Error('down'));
      plugin.getProduct.mockRejectedValue(new Error('down'));
      plugin.purchaseProduct.mockRejectedValue(new Error('down'));
      plugin.restorePurchases.mockRejectedValue(new Error('down'));
      plugin.getPurchases.mockRejectedValue(new Error('down'));
      await initNativeStore();
      expect(isPurchaseAvailable()).toBe(false);
      expect(await getAdRemovalPrice()).toBeNull();
      expect(await purchaseAdRemoval()).toBe(false);
      expect(await restoreAdRemoval()).toBe(false);
      expect(await readAdRemovalPurchaseProof()).toBeNull();
      expect(isAdRemovalActive()).toBe(false);
    },
  );

  it.each(['android', 'ios'])(
    'returns a null proof after 8 s of silence on %s',
    async (platform) => {
      capacitorMock.platform = platform;
      vi.useFakeTimers();
      plugin.getPurchases.mockImplementationOnce(() => new Promise(() => {}));
      const proof = readAdRemovalPurchaseProof();
      await vi.advanceTimersByTimeAsync(8000);
      await expect(proof).resolves.toBeNull();
    },
  );
});

describe('store queue: no new time limits on the shipped calls', () => {
  it('makes the store available when the Android probe answers after more than 15 s', async () => {
    vi.useFakeTimers();
    const probe = gate<{ isBillingSupported: boolean }>();
    plugin.isBillingSupported.mockImplementationOnce(() => probe.promise);
    const init = initNativeStore();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read + 5000);
    expect(isPurchaseAvailable()).toBe(false);
    probe.resolve({ isBillingSupported: true });
    await init;
    expect(isPurchaseAvailable()).toBe(true);
  });

  it('makes the store available when the iOS product probe answers after more than 15 s', async () => {
    capacitorMock.platform = 'ios';
    vi.useFakeTimers();
    const probe = gate<{ product: { identifier: string; priceString: string } }>();
    plugin.getProduct.mockImplementationOnce(() => probe.promise);
    const init = initNativeStore();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read + 5000);
    expect(isPurchaseAvailable()).toBe(false);
    probe.resolve({ product: { identifier: 'remove_ads', priceString: '¥580' } });
    await init;
    expect(isPurchaseAvailable()).toBe(true);
  });

  it.each([
    { platform: 'android', owned: { productIdentifier: 'remove_ads', purchaseState: '1' } },
    {
      platform: 'ios',
      owned: { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: 'a.b.c' },
    },
  ])(
    'grants ad removal for a remove_ads purchase that settles late on $platform',
    async ({ platform, owned }) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      const sheet = gate<unknown>();
      plugin.purchaseProduct.mockImplementationOnce(() => sheet.promise);
      const bought = purchaseAdRemoval();
      // Past the queue's interactive backstop: the caller still waits.
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive + 1000);
      sheet.resolve(owned);
      expect(await bought).toBe(true);
      expect(isAdRemovalActive()).toBe(true);
    },
  );

  it.each([
    { platform: 'android', owned: { productIdentifier: 'remove_ads', purchaseState: '1' } },
    {
      platform: 'ios',
      owned: { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: 'a.b.c' },
    },
  ])(
    'restores ad removal for a restore that settles late on $platform',
    async ({ platform, owned }) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      const listing = gate<{ purchases: unknown[] }>();
      plugin.restorePurchases.mockResolvedValue(undefined);
      plugin.getPurchases.mockImplementationOnce(() => listing.promise);
      const restored = restoreAdRemoval();
      // Past the queue's interactive backstop: the caller still waits.
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive + 1000);
      listing.resolve({ purchases: [owned] });
      expect(await restored).toBe(true);
      expect(isAdRemovalActive()).toBe(true);
    },
  );
});

/**
 * Which backstop each shipped call uses, seen from the line: behind a call
 * that never settles, the next call starts after that call's backstop.
 */
describe('store queue: the backstop of each shipped call', () => {
  it.each(['android', 'ios'])(
    'holds later calls behind an open purchase sheet for the interactive backstop on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      plugin.getProduct.mockClear(); // the iOS boot probe is a getProduct too
      plugin.purchaseProduct.mockImplementationOnce(() => new Promise(() => {}));
      void purchaseAdRemoval();
      const price = getAdRemovalPrice();
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
      expect(plugin.getProduct).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive - STORE_BACKSTOP_MS.read - 1);
      expect(plugin.getProduct).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(plugin.getProduct).toHaveBeenCalledTimes(1);
      expect(await price).toBe('¥580');
    },
  );

  it.each(['android', 'ios'])(
    'holds later calls behind a restore for the interactive backstop on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      plugin.getProduct.mockClear();
      plugin.restorePurchases.mockImplementationOnce(() => new Promise(() => {}));
      void restoreAdRemoval();
      const price = getAdRemovalPrice();
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read);
      expect(plugin.getProduct).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.interactive - STORE_BACKSTOP_MS.read - 1);
      expect(plugin.getProduct).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(plugin.getProduct).toHaveBeenCalledTimes(1);
      expect(await price).toBe('¥580');
    },
  );

  it.each(['android', 'ios'])(
    'holds later calls behind a proof read only for the read backstop on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      plugin.getProduct.mockClear();
      plugin.getPurchases.mockImplementationOnce(() => new Promise(() => {}));
      const proof = readAdRemovalPurchaseProof();
      const price = getAdRemovalPrice();
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1);
      expect(plugin.getProduct).not.toHaveBeenCalled();
      await expect(proof).resolves.toBeNull(); // its own 8 s limit
      await vi.advanceTimersByTimeAsync(1);
      expect(plugin.getProduct).toHaveBeenCalledTimes(1);
      expect(await price).toBe('¥580');
    },
  );

  it.each(['android', 'ios'])(
    'holds later calls behind a price read only for the read backstop on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      plugin.getProduct.mockImplementationOnce(() => new Promise(() => {}));
      plugin.restorePurchases.mockResolvedValue(undefined);
      plugin.getPurchases.mockResolvedValue({ purchases: [] });
      void getAdRemovalPrice();
      // A restore follows, not a proof read, whose own 8 s would end first.
      const restored = restoreAdRemoval();
      await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1);
      expect(plugin.restorePurchases).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
      expect(await restored).toBe(false);
    },
  );

  it('holds later calls behind the Android boot probe only for the read backstop', async () => {
    vi.useFakeTimers();
    plugin.isBillingSupported.mockImplementationOnce(() => new Promise(() => {}));
    void initNativeStore();
    const price = getAdRemovalPrice();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1);
    expect(plugin.getProduct).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(plugin.getProduct).toHaveBeenCalledTimes(1);
    expect(await price).toBe('¥580');
  });

  it('holds later calls behind the iOS boot probe only for the read backstop', async () => {
    vi.useFakeTimers();
    capacitorMock.platform = 'ios';
    plugin.getProduct.mockImplementationOnce(() => new Promise(() => {}));
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({ purchases: [] });
    void initNativeStore();
    // A restore follows: a price read would be a getProduct like the probe.
    const restored = restoreAdRemoval();
    await vi.advanceTimersByTimeAsync(STORE_BACKSTOP_MS.read - 1);
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(plugin.restorePurchases).toHaveBeenCalledTimes(1);
    expect(await restored).toBe(false);
  });
});

describe('store queue: purchase checks the product', () => {
  it('calls the plugin with exactly the two shipped purchase options', async () => {
    plugin.purchaseProduct.mockResolvedValue({
      productIdentifier: 'remove_ads',
      purchaseState: '1',
    });
    await initNativeStore();
    await purchaseAdRemoval();
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
    const options = plugin.purchaseProduct.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(options).toStrictEqual({ productIdentifier: 'remove_ads', productType: 'inapp' });
    expect(Object.keys(options).sort()).toEqual(['productIdentifier', 'productType']);
  });

  it.each([
    {
      platform: 'android',
      stray: {
        productIdentifier: PASS_PRODUCT_ID,
        purchaseState: '1',
        transactionId: 'p1',
        jwsRepresentation: 'a.b.c',
      },
    },
    {
      platform: 'ios',
      stray: {
        productIdentifier: PASS_PRODUCT_ID,
        transactionId: 'p1',
        jwsRepresentation: 'a.b.c',
      },
    },
  ])(
    'grants nothing when the purchase call settles with a pass transaction on $platform',
    async ({ platform, stray }) => {
      capacitorMock.platform = platform;
      const { kv, writes } = recordingKV();
      resetAdRemovalForTesting();
      await initAdRemoval(kv);
      const purchased = vi.fn();
      subscribeAdRemovalPurchase(purchased);
      plugin.purchaseProduct.mockResolvedValue(stray);
      await initNativeStore();
      // The transaction would entitle by the platform rule alone…
      expect(isEntitlingTransaction(stray as never)).toBe(true);
      // …but it is not remove_ads.
      expect(await purchaseAdRemoval()).toBe(false);
      expect(isAdRemovalActive()).toBe(false);
      expect(purchased).not.toHaveBeenCalled();
      expect(writes).toEqual([]);
    },
  );

  it.each(['android', 'ios'])(
    'returns false when the purchase cannot start and the plugin rejects on %s',
    async (platform) => {
      capacitorMock.platform = platform;
      plugin.purchaseProduct.mockRejectedValue(new Error('billing flow could not start'));
      await initNativeStore();
      expect(await purchaseAdRemoval()).toBe(false);
      expect(isAdRemovalActive()).toBe(false);
    },
  );
});

/**
 * The restore wrote exactly one record: the ad-removal entitlement under
 * sg.iap, with exactly its three fields, so nothing about the pass was saved.
 */
function expectOnlyTheAdRemovalRecord(writes: Array<[string, string]>): void {
  expect(writes.map(([key]) => key)).toEqual(['sg.iap']);
  const payload = JSON.parse(writes[0]![1]) as Record<string, unknown>;
  expect(Object.keys(payload).sort()).toEqual([
    'adRemovalPurchased',
    'purchasedAt',
    'schemaVersion',
  ]);
  expect(payload.adRemovalPurchased).toBe(true);
  expect(payload.schemaVersion).toBe(1);
  expect(typeof payload.purchasedAt).toBe('number');
}

describe('store queue: pass purchases in the list change nothing', () => {
  it('restores and proves only remove_ads on Android', async () => {
    vi.useFakeTimers();
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: PASS_PRODUCT_ID, purchaseState: '1', purchaseToken: 'pass-token' },
      ],
    });
    const { kv, writes } = recordingKV();
    resetAdRemovalForTesting();
    await initAdRemoval(kv);
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(false);
    expect(await readAdRemovalPurchaseProof()).toBeNull();
    expect(writes).toEqual([]);

    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: PASS_PRODUCT_ID, purchaseState: '1', purchaseToken: 'pass-token' },
        { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'ads-token' },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toEqual({
      platform: 'android',
      purchaseToken: 'ads-token',
    });
    expect(await restoreAdRemoval()).toBe(true);
    await flushMicrotasks();
    expectOnlyTheAdRemovalRecord(writes);
  });

  it('restores and proves only remove_ads on iOS', async () => {
    vi.useFakeTimers();
    capacitorMock.platform = 'ios';
    plugin.restorePurchases.mockResolvedValue(undefined);
    plugin.getPurchases.mockResolvedValue({
      purchases: [{ productIdentifier: PASS_PRODUCT_ID, jwsRepresentation: 'pass.jws.sig' }],
    });
    const { kv, writes } = recordingKV();
    resetAdRemovalForTesting();
    await initAdRemoval(kv);
    await initNativeStore();
    expect(await restoreAdRemoval()).toBe(false);
    expect(await readAdRemovalPurchaseProof()).toBeNull();
    expect(writes).toEqual([]);

    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { productIdentifier: PASS_PRODUCT_ID, jwsRepresentation: 'pass.jws.sig' },
        { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: 'ads.jws.sig' },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toEqual({
      platform: 'ios',
      signedTransaction: 'ads.jws.sig',
    });
    expect(await restoreAdRemoval()).toBe(true);
    await flushMicrotasks();
    expectOnlyTheAdRemovalRecord(writes);
  });
});

describe('store queue: ordering of the shipped calls', () => {
  it.each(['android', 'ios'])(
    'runs restore’s two plugin calls in one item with nothing in between on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      plugin.getProduct.mockClear();
      const log: string[] = [];
      const restoring = gate<void>();
      const listing = gate<{ purchases: unknown[] }>();
      plugin.restorePurchases.mockImplementationOnce(() => {
        log.push('restorePurchases');
        return restoring.promise;
      });
      plugin.getPurchases.mockImplementationOnce(() => {
        log.push('getPurchases');
        return listing.promise;
      });
      plugin.getProduct.mockImplementationOnce(() => {
        log.push('getProduct');
        return Promise.resolve({ product: { identifier: 'remove_ads', priceString: '¥580' } });
      });

      const restored = restoreAdRemoval();
      const price = getAdRemovalPrice();
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(0);
      expect(log).toEqual(['restorePurchases']);
      restoring.resolve();
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(0);
      expect(log).toEqual(['restorePurchases', 'getPurchases']);
      listing.resolve({
        purchases: [
          {
            productIdentifier: 'remove_ads',
            ...(platform === 'android' ? { purchaseState: '1' } : {}),
            transactionId: 't1',
            jwsRepresentation: 'a.b.c',
          },
        ],
      });
      await flushMicrotasks();
      expect(log).toEqual(['restorePurchases', 'getPurchases', 'getProduct']);
      expect(await restored).toBe(true);
      expect(await price).toBe('¥580');
    },
  );

  it.each([
    {
      platform: 'android',
      owned: { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'tok' },
      expected: { platform: 'android', purchaseToken: 'tok' },
    },
    {
      platform: 'ios',
      owned: {
        productIdentifier: 'remove_ads',
        transactionId: 't1',
        jwsRepresentation: 'tok.jws.sig',
      },
      expected: { platform: 'ios', signedTransaction: 'tok.jws.sig' },
    },
  ])(
    'does not overlap a price read and a proof read on $platform',
    async ({ platform, owned, expected }) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      await initNativeStore();
      plugin.getProduct.mockClear(); // the iOS boot probe is a getProduct too
      const product = gate<{ product: { identifier: string; priceString: string } }>();
      plugin.getProduct.mockImplementationOnce(() => product.promise);
      plugin.getPurchases.mockResolvedValue({ purchases: [owned] });
      const price = getAdRemovalPrice();
      const proof = readAdRemovalPurchaseProof();
      await flushMicrotasks();
      await vi.advanceTimersByTimeAsync(0);
      expect(plugin.getProduct).toHaveBeenCalledTimes(1);
      expect(plugin.getPurchases).not.toHaveBeenCalled();
      product.resolve({ product: { identifier: 'remove_ads', priceString: '¥580' } });
      expect(await price).toBe('¥580');
      expect(await proof).toEqual(expected);
      expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    { platform: 'android', settle: 'resolve' },
    { platform: 'android', settle: 'reject' },
    { platform: 'ios', settle: 'resolve' },
    { platform: 'ios', settle: 'reject' },
  ])(
    'counts queue wait in the proof’s 8 s and does not read the late result ($platform, late $settle)',
    async ({ platform, settle }) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      const { kv, writes } = recordingKV();
      resetAdRemovalForTesting();
      await initAdRemoval(kv);
      await initNativeStore();
      const sheet = gate<unknown>();
      plugin.purchaseProduct.mockImplementationOnce(() => sheet.promise);
      const late = gate<unknown>();
      plugin.getPurchases.mockImplementationOnce(() => late.promise);

      const bought = purchaseAdRemoval();
      const proof = readAdRemovalPurchaseProof();
      await vi.advanceTimersByTimeAsync(8000);
      // Still waiting behind the open purchase sheet: never reached the store.
      expect(plugin.getPurchases).not.toHaveBeenCalled();
      await expect(proof).resolves.toBeNull();

      sheet.reject(new Error('User cancelled'));
      expect(await bought).toBe(false);
      await flushMicrotasks();
      // The queued read still runs (the queue drops nothing)…
      expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
      const owned =
        platform === 'ios'
          ? {
              productIdentifier: 'remove_ads',
              transactionId: 't1',
              jwsRepresentation: 'late.jws.sig',
            }
          : { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'late' };
      if (settle === 'resolve') late.resolve({ purchases: [owned] });
      else late.reject(new Error('late failure'));
      await flushMicrotasks();
      // …but the answer already given stays null.
      await expect(proof).resolves.toBeNull();
      // Nor does the late result act anywhere else: no entitlement, nothing
      // saved, and nothing kept for the next read, which asks the store again.
      expect(isAdRemovalActive()).toBe(false);
      expect(writes).toEqual([]);
      const fresh =
        platform === 'ios'
          ? {
              productIdentifier: 'remove_ads',
              transactionId: 't1',
              jwsRepresentation: 'fresh.jws.sig',
            }
          : { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: 'fresh' };
      plugin.getPurchases.mockResolvedValueOnce({ purchases: [fresh] });
      await expect(readAdRemovalPurchaseProof()).resolves.toEqual(
        platform === 'ios'
          ? { platform: 'ios', signedTransaction: 'fresh.jws.sig' }
          : { platform: 'android', purchaseToken: 'fresh' },
      );
      expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    },
  );
});

describe('read-only online purchase proof: the shipped checks on the store answer', () => {
  it.each(['android', 'ios'])(
    'leaves no timer behind after a proof read that answers on %s',
    async (platform) => {
      vi.useFakeTimers();
      capacitorMock.platform = platform;
      plugin.getPurchases.mockResolvedValue({
        purchases: [
          {
            productIdentifier: 'remove_ads',
            ...(platform === 'ios'
              ? { transactionId: '42', jwsRepresentation: 'a.b.c' }
              : { purchaseState: '1', purchaseToken: 'tok' }),
          },
        ],
      });
      expect(await readAdRemovalPurchaseProof()).not.toBeNull();
      await flushMicrotasks();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it.each(['not-a-jws', 'a.b', 'a.b.c.d', 'a b.c.d', 'a.b.c\n', 'a..c', 'a.b.c=', ''])(
    'returns no iOS assertion for the malformed JWS %j',
    async (jws) => {
      vi.useFakeTimers();
      capacitorMock.platform = 'ios';
      plugin.getPurchases.mockResolvedValueOnce({
        purchases: [
          { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: jws },
        ],
      });
      expect(await readAdRemovalPurchaseProof()).toBeNull();
    },
  );

  it('caps the iOS JWS at 32768 characters', async () => {
    vi.useFakeTimers();
    capacitorMock.platform = 'ios';
    const atCap = 'a'.repeat(32768 - 4) + '.b.c';
    expect(atCap).toHaveLength(32768);
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [
        { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: atCap },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toEqual({
      platform: 'ios',
      signedTransaction: atCap,
    });
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [
        { productIdentifier: 'remove_ads', transactionId: 't1', jwsRepresentation: `${atCap}c` },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toBeNull();
  });

  it('caps the Android token at 8192 characters', async () => {
    vi.useFakeTimers();
    const atCap = 't'.repeat(8192);
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [{ productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: atCap }],
    });
    expect(await readAdRemovalPurchaseProof()).toEqual({
      platform: 'android',
      purchaseToken: atCap,
    });
    plugin.getPurchases.mockResolvedValueOnce({
      purchases: [
        { productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: `${atCap}t` },
      ],
    });
    expect(await readAdRemovalPurchaseProof()).toBeNull();
  });

  it.each(['', 'tok en', 'tok\ten', 'token\n'])(
    'returns no Android assertion for the token %j',
    async (token) => {
      vi.useFakeTimers();
      plugin.getPurchases.mockResolvedValueOnce({
        purchases: [{ productIdentifier: 'remove_ads', purchaseState: '1', purchaseToken: token }],
      });
      expect(await readAdRemovalPurchaseProof()).toBeNull();
    },
  );
});

describe('StoreKit ownership before offering banner removal', () => {
  const owned = {
    productIdentifier: 'remove_ads',
    transactionId: '42',
    jwsRepresentation: 'a.b.c',
  };
  beforeEach(async () => {
    capacitorMock.platform = 'ios';
    await initNativeStore();
  });
  it('offers only restore for a current verified entitlement and never buys, syncs or writes on its own', async () => {
    plugin.getPurchases.mockResolvedValue({ purchases: [owned] });
    expect(await getAdRemovalOffer()).toEqual({ kind: 'owned' });
    expect(plugin.getPurchases).toHaveBeenCalledWith({
      productType: 'inapp',
      onlyCurrentEntitlements: true,
    });
    expect(plugin.purchaseProduct).not.toHaveBeenCalled();
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
    expect(isAdRemovalActive()).toBe(false);
  });
  it('does not treat passes or refunded purchases as banner removal', async () => {
    plugin.getPurchases.mockResolvedValue({
      purchases: [
        { ...owned, revocationDate: '2026-12-01' },
        { ...owned, productIdentifier: PASS_PRODUCT_ID },
      ],
    });
    expect(await getAdRemovalOffer()).toEqual({ kind: 'buy', price: '¥580' });
  });
  it('withholds the offer on unreadable ownership, wrong SKU or missing price', async () => {
    plugin.getPurchases
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ purchases: [] });
    expect(await getAdRemovalOffer()).toEqual({ kind: 'unavailable' });
    plugin.getProduct
      .mockResolvedValueOnce({ product: { identifier: PASS_PRODUCT_ID, priceString: '¥150' } })
      .mockResolvedValueOnce({ product: { identifier: 'remove_ads', priceString: '  ' } });
    expect(await getAdRemovalOffer()).toEqual({ kind: 'unavailable' });
    expect(await getAdRemovalOffer()).toEqual({ kind: 'unavailable' });
  });
  it.each([
    { transactionId: '' },
    { jwsRepresentation: undefined },
    { jwsRepresentation: 'bad' },
    { purchaseState: '2' },
    { revocationReason: 'other' },
  ])('rejects incomplete or invalid transactions %o on purchase and restore', async (override) => {
    const invalid = { ...owned, ...override };
    plugin.purchaseProduct.mockResolvedValue(invalid);
    plugin.getPurchases.mockResolvedValue({ purchases: [invalid] });
    expect(await purchaseAdRemoval()).toBe(false);
    expect(await restoreAdRemoval()).toBe(false);
    expect(isAdRemovalActive()).toBe(false);
  });
  it('never queues another sheet or restore while the first sheet is pending', async () => {
    const sheet = gate<unknown>();
    plugin.purchaseProduct.mockImplementationOnce(() => sheet.promise);
    const first = purchaseAdRemoval();
    expect(await purchaseAdRemoval()).toBe(false);
    expect(await restoreAdRemoval()).toBe(false);
    sheet.resolve(owned);
    expect(await first).toBe(true);
    expect(plugin.purchaseProduct).toHaveBeenCalledTimes(1);
    expect(plugin.restorePurchases).not.toHaveBeenCalled();
  });
});
