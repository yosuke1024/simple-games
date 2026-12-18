import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  platform: 'android',
  online: true,
  foreground: true,
  visibility: 'visible' as DocumentVisibilityState,
  adListeners: new Map<string, Set<() => void>>(),
  appListeners: new Set<(state: { isActive: boolean }) => void>(),
  initialize: vi.fn(),
  prepare: vi.fn(),
  show: vi.fn(),
  consent: vi.fn(),
  tracking: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => mocks.platform !== 'web',
    getPlatform: () => mocks.platform,
  },
}));
vi.mock('@capacitor/app', () => ({
  App: {
    getState: () => Promise.resolve({ isActive: mocks.foreground }),
    addListener: (_event: string, listener: (state: { isActive: boolean }) => void) => {
      mocks.appListeners.add(listener);
      return Promise.resolve({
        remove: async () => {
          mocks.appListeners.delete(listener);
        },
      });
    },
  },
}));
vi.mock('@capacitor-community/admob', () => ({
  AdMob: {
    initialize: mocks.initialize,
    prepareRewardVideoAd: mocks.prepare,
    showRewardVideoAd: mocks.show,
    requestTrackingAuthorization: mocks.tracking,
    addListener: (event: string, listener: () => void) => {
      if (!mocks.adListeners.has(event)) mocks.adListeners.set(event, new Set());
      mocks.adListeners.get(event)?.add(listener);
      return Promise.resolve({
        remove: async () => {
          mocks.adListeners.get(event)?.delete(listener);
        },
      });
    },
  },
  RewardAdPluginEvents: {
    Rewarded: 'reward',
    Dismissed: 'dismiss',
    FailedToLoad: 'load-error',
    FailedToShow: 'show-error',
  },
}));
vi.mock('../network', () => ({ isOnline: () => mocks.online }));
vi.mock('./consent', () => ({ canRequestAds: mocks.consent }));

const CONTEXT = { userId: 'opaque-account', customData: 'one-use-server-session' };
const BOTH = {
  VITE_ADMOB_ANDROID_REWARDED_ID: 'injected-android-unit',
  VITE_ADMOB_IOS_REWARDED_ID: 'injected-ios-unit',
};

async function load(platform = 'android', env: Record<string, string> = BOTH) {
  mocks.platform = platform;
  vi.resetModules();
  vi.unstubAllEnvs();
  vi.stubEnv('DEV', false);
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  return import('./rewarded');
}

function emit(event: string) {
  for (const callback of mocks.adListeners.get(event) ?? []) callback();
}

function background() {
  mocks.foreground = false;
  for (const callback of mocks.appListeners) callback({ isActive: false });
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

async function flush() {
  for (let index = 0; index < 30; index += 1) await Promise.resolve();
}

function expectCleaned() {
  expect(mocks.appListeners.size).toBe(0);
  expect([...mocks.adListeners.values()].every((listeners) => listeners.size === 0)).toBe(true);
}

beforeEach(() => {
  mocks.online = true;
  mocks.foreground = true;
  mocks.visibility = 'visible';
  mocks.adListeners.clear();
  mocks.appListeners.clear();
  mocks.initialize.mockReset().mockResolvedValue(undefined);
  mocks.prepare.mockReset().mockResolvedValue({ adUnitId: 'loaded-unit' });
  // The native promise can remain pending forever when an ad is cancelled.
  mocks.show.mockReset().mockImplementation(() => new Promise(() => undefined));
  mocks.consent.mockReset().mockResolvedValue(true);
  mocks.tracking.mockReset();
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => mocks.visibility);
});

afterEach(() => {
  expect(mocks.tracking).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('reward unit configuration', () => {
  it.each([
    ['android', 'injected-android-unit'],
    ['ios', 'injected-ios-unit'],
    ['web', null],
  ])('selects only the %s unit without any SDK work', async (platform, expected) => {
    const ads = await load(platform);
    expect(ads.rewardedAdUnitId()).toBe(expected);
    expect(ads.rewardedAdsAvailable()).toBe(expected !== null);
    expect(mocks.initialize).not.toHaveBeenCalled();
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it.each(['android', 'ios'])('does not use another OS unit when %s is absent', async (os) => {
    const env =
      os === 'android'
        ? { VITE_ADMOB_IOS_REWARDED_ID: 'other-unit', VITE_ADMOB_ANDROID_REWARDED_ID: ' ' }
        : { VITE_ADMOB_ANDROID_REWARDED_ID: 'other-unit', VITE_ADMOB_IOS_REWARDED_ID: ' ' };
    const ads = await load(os, env);
    expect(ads.rewardedAdUnitId()).toBeNull();
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({
      status: 'unavailable',
      reason: 'not-configured',
    });
    expect(mocks.initialize).not.toHaveBeenCalled();
  });

  it.each([
    ['android', 'ca-app-pub-3940256099942544/5224354917'],
    ['ios', 'ca-app-pub-3940256099942544/1712485313'],
  ])('uses the official %s test unit even with production IDs present', async (os, id) => {
    const ads = await load(os, { ...BOTH, VITE_ADMOB_USE_TEST_ADS: 'true' });
    expect(ads.rewardedAdUnitId()).toBe(id);
  });
});

describe('explicit reward lifecycle', () => {
  it('does no SDK work on web, offline, or without server context', async () => {
    const webAds = await load('web');
    expect(await webAds.showRewardedAd(CONTEXT)).toEqual({
      status: 'unavailable',
      reason: 'unsupported',
    });
    const ads = await load();
    mocks.online = false;
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({
      status: 'unavailable',
      reason: 'offline',
    });
    mocks.online = true;
    expect(await ads.showRewardedAd({ ...CONTEXT, customData: ' ' })).toEqual({
      status: 'unavailable',
      reason: 'context',
    });
    expect(mocks.initialize).not.toHaveBeenCalled();
    expect(mocks.consent).not.toHaveBeenCalled();
    expect(mocks.prepare).not.toHaveBeenCalled();
  });

  it('requires both native and document foreground before SDK initialization', async () => {
    const ads = await load();
    mocks.foreground = false;
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({
      status: 'unavailable',
      reason: 'background',
    });
    mocks.foreground = true;
    mocks.visibility = 'hidden';
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({
      status: 'unavailable',
      reason: 'background',
    });
    expect(mocks.initialize).not.toHaveBeenCalled();
    expectCleaned();
  });

  it('never loads an ad without UMP permission', async () => {
    mocks.consent.mockResolvedValue(false);
    const ads = await load();
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({
      status: 'unavailable',
      reason: 'consent',
    });
    expect(mocks.prepare).not.toHaveBeenCalled();
    expectCleaned();
  });

  it('deduplicates SDK initialization with another ad surface', async () => {
    const initialization = deferred<void>();
    mocks.initialize.mockReturnValue(initialization.promise);
    const ads = await load();
    const sdk = await import('./sdk');
    const firstInit = sdk.ensureAdSdkInitialized();
    const view = ads.showRewardedAd(CONTEXT);
    await flush();
    expect(mocks.initialize).toHaveBeenCalledTimes(1);
    initialization.resolve();
    await firstInit;
    await flush();
    expect(mocks.show).toHaveBeenCalledTimes(1);
    emit('dismiss');
    expect(await view).toEqual({ status: 'cancelled' });
    expectCleaned();
  });

  it('passes server SSV values unchanged and holds the lock until dismissal', async () => {
    const show = deferred<{ amount: number; type: string }>();
    mocks.show.mockReturnValue(show.promise);
    const ads = await load();
    const view = ads.showRewardedAd(CONTEXT);
    let settled = false;
    void view.then(() => {
      settled = true;
    });
    await flush();
    expect(mocks.prepare).toHaveBeenCalledExactlyOnceWith({
      adId: 'injected-android-unit',
      isTesting: false,
      npa: true,
      ssv: CONTEXT,
    });
    emit('reward');
    show.resolve({ amount: 5, type: 'matches' });
    await flush();
    expect(settled).toBe(false);
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({ status: 'busy' });
    emit('dismiss');
    expect(await view).toEqual({ status: 'earned' });
    expectCleaned();
    // No client amount / balance is returned to accidentally grant credits.
    const next = ads.showRewardedAd({ ...CONTEXT, customData: 'next-server-session' });
    await flush();
    expect(mocks.prepare).toHaveBeenCalledTimes(2);
    emit('dismiss');
    await next;
  });

  it('uses Dismissed to finish cancellation even if show() never resolves', async () => {
    const ads = await load();
    const view = ads.showRewardedAd(CONTEXT);
    await flush();
    emit('dismiss');
    expect(await view).toEqual({ status: 'cancelled' });
    expectCleaned();
  });

  it.each(['load-error', 'show-error'])(
    'handles the SDK %s event and cleans listeners',
    async (event) => {
      const ads = await load();
      const view = ads.showRewardedAd(CONTEXT);
      await flush();
      emit(event);
      expect(await view).toEqual({
        status: 'failed',
        reason: event === 'load-error' ? 'load' : 'show',
      });
      expectCleaned();
    },
  );

  it.each(['initialize', 'prepare', 'show'] as const)(
    'handles %s rejection without an unhandled promise',
    async (method) => {
      mocks[method].mockRejectedValue(new Error('native failure'));
      const ads = await load();
      expect(await ads.showRewardedAd(CONTEXT)).toEqual({
        status: 'failed',
        reason: method === 'initialize' ? 'sdk' : method === 'prepare' ? 'load' : 'show',
      });
      expectCleaned();
    },
  );

  it('does not show an ad when connectivity disappears during consent', async () => {
    const consent = deferred<boolean>();
    mocks.consent.mockReturnValue(consent.promise);
    const ads = await load();
    const view = ads.showRewardedAd(CONTEXT);
    await flush();
    mocks.online = false;
    consent.resolve(true);
    expect(await view).toEqual({ status: 'unavailable', reason: 'offline' });
    expect(mocks.prepare).not.toHaveBeenCalled();
    expectCleaned();
  });

  it.each(['abort', 'background', 'visibility', 'timeout'])(
    'cancels pending preparation on %s and never shows its late ad',
    async (cause) => {
      vi.useFakeTimers();
      const preparation = deferred<{ adUnitId: string }>();
      mocks.prepare.mockReturnValue(preparation.promise);
      const ads = await load();
      const controller = new AbortController();
      const view = ads.showRewardedAd({ ...CONTEXT, signal: controller.signal });
      await flush();
      expect(mocks.prepare).toHaveBeenCalledTimes(1);
      if (cause === 'abort') controller.abort();
      if (cause === 'background') background();
      if (cause === 'visibility') {
        mocks.visibility = 'hidden';
        document.dispatchEvent(new Event('visibilitychange'));
      }
      if (cause === 'timeout') await vi.advanceTimersByTimeAsync(30_000);
      expect(await view).toEqual(
        cause === 'abort'
          ? { status: 'cancelled' }
          : cause === 'timeout'
            ? { status: 'failed', reason: 'timeout' }
            : { status: 'unavailable', reason: 'background' },
      );
      expectCleaned();
      expect(await ads.showRewardedAd(CONTEXT)).toEqual({ status: 'busy' });
      preparation.resolve({ adUnitId: 'late-ad' });
      await flush();
      expect(mocks.show).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
      mocks.foreground = true;
      mocks.visibility = 'visible';
      const next = ads.showRewardedAd({ ...CONTEXT, customData: 'fresh-session' });
      await flush();
      expect(mocks.prepare).toHaveBeenCalledTimes(2);
      emit('dismiss');
      expect(await next).toEqual({ status: 'cancelled' });
    },
  );

  it('does not release an already visible ad on abort or native activity pause', async () => {
    const controller = new AbortController();
    const ads = await load();
    const view = ads.showRewardedAd({ ...CONTEXT, signal: controller.signal });
    await flush();
    controller.abort();
    background();
    expect(await ads.showRewardedAd(CONTEXT)).toEqual({ status: 'busy' });
    emit('reward');
    emit('dismiss');
    expect(await view).toEqual({ status: 'earned' });
    expectCleaned();
  });
});
