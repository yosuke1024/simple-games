import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OnlineAccount } from './api';
import { nextOnlineDayDelay, useOnline } from './useOnline';

const mock = vi.hoisted(() => ({
  generation: 0,
  visible: true,
  identity: { installationKey: 'persisted-key', consentVersion: 2 },
  account: vi.fn(),
  resume: vi.fn(),
  prepare: vi.fn(),
  reward: vi.fn(),
  show: vi.fn(),
  ensure: vi.fn(),
  change: vi.fn(),
  purchase: vi.fn(),
  purchaseSignal: null as (() => void) | null,
  publish: null as ((value: OnlineAccount) => void) | null,
}));
vi.mock('./api', () => ({
  OnlineApiError: class extends Error {},
  OnlineClient: class {
    constructor(_fetch: unknown, publish: (value: OnlineAccount) => void) {
      mock.publish = publish;
    }
    account = mock.account;
    resumeRewards = mock.resume;
    prepareReward = mock.prepare;
    reward = mock.reward;
    syncPurchase = mock.purchase;
  },
}));
vi.mock('@/monetization/adRemoval', () => ({
  subscribeAdRemovalPurchase: (listener: () => void) => {
    mock.purchaseSignal = listener;
    return () => {
      mock.purchaseSignal = null;
    };
  },
}));
vi.mock('./storage', () => ({
  ONLINE_DISCLOSURE_VERSION: 2,
  onlineGeneration: () => mock.generation,
  readOnlineIdentity: async () => mock.identity,
  ensureOnlineIdentity: mock.ensure,
  changeOnlineIdentity: mock.change,
}));
vi.mock('@/services/ads/rewarded', () => ({
  showRewardedAd: mock.show,
  rewardedAdsAvailable: () => true,
}));

const account: OnlineAccount = {
  id: 'account',
  balance: 3,
  day: '2026-12-01',
  timeZone: 'UTC',
  serverTime: Date.parse('2026-12-01T12:00:00Z'),
};
const prepared = { rewardId: 'reward', userId: 'opaque', customData: 'signed' };
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
async function flush() {
  await act(async () => {
    for (let index = 0; index < 20; index++) await Promise.resolve();
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  mock.generation = 0;
  mock.identity.consentVersion = 2;
  mock.visible = true;
  mock.publish = null;
  mock.account.mockReset().mockImplementation(async () => {
    mock.publish?.(account);
    return account;
  });
  mock.resume.mockReset().mockResolvedValue(undefined);
  mock.prepare.mockReset().mockResolvedValue(prepared);
  mock.reward.mockReset().mockResolvedValue({ status: 'pending', account });
  mock.show.mockReset().mockResolvedValue({ status: 'earned' });
  mock.ensure.mockReset().mockResolvedValue(mock.identity);
  mock.change.mockReset().mockResolvedValue(mock.identity);
  mock.purchase.mockReset().mockResolvedValue(null);
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
    mock.visible ? 'visible' : 'hidden',
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('online credit and reward lifecycle', () => {
  it('checks purchase proof on a visible visit and a completed store action without blocking the balance', async () => {
    const task = deferred<null>();
    mock.purchase.mockReturnValueOnce(task.promise);
    const { result } = renderHook(() => useOnline(true));
    await flush();
    expect(mock.purchase).toHaveBeenCalledOnce();
    expect(result.current.account).toEqual(account);
    expect(result.current.busy).toBe(false);
    act(() => {
      mock.purchaseSignal?.();
    });
    expect(mock.purchase).toHaveBeenCalledOnce();
    await act(async () => task.resolve(null));
    await flush();
    expect(mock.purchase).toHaveBeenCalledTimes(2);
  });
  it('keeps a benefit verification failure separate from balance availability and does not retry automatically', async () => {
    mock.purchase.mockRejectedValue(new Error('store unavailable'));
    const { result } = renderHook(() => useOnline(true));
    await flush();
    expect(result.current.account).toEqual(account);
    expect(result.current.notice).toBe('clubOnlinePurchasePending');
    await act(async () => vi.advanceTimersByTimeAsync(60000));
    expect(mock.purchase).toHaveBeenCalledOnce();
  });
  it('clears only a pending purchase notice when a later store action is verified', async () => {
    mock.purchase
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ...account, balance: 5, dailyFloor: 5 });
    const { result } = renderHook(() => useOnline(true));
    await flush();
    expect(result.current.notice).toBe('clubOnlinePurchasePending');
    act(() => {
      mock.purchaseSignal?.();
    });
    await flush();
    expect(result.current.notice).toBeNull();
    expect(mock.purchase).toHaveBeenCalledTimes(2);
  });
  it('asks once for the combined disclosure when upgrading an earlier online consent', async () => {
    mock.identity.consentVersion = 1;
    const { result } = renderHook(() => useOnline(true));
    await flush();
    expect(result.current.consent).toBe(false);
    await act(async () => {
      await result.current.accept();
    });
    expect(mock.change.mock.calls[0]![0](mock.identity)).toMatchObject({ consentVersion: 2 });
    expect(result.current.consent).toBe(true);
  });

  it('does no work while disabled or hidden and refreshes only on foreground return', async () => {
    const { result, rerender } = renderHook(({ enabled }) => useOnline(enabled), {
      initialProps: { enabled: false },
    });
    await flush();
    expect(mock.account).not.toHaveBeenCalled();
    mock.visible = false;
    rerender({ enabled: true });
    await flush();
    expect(mock.account).not.toHaveBeenCalled();
    mock.visible = true;
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await flush();
    expect(mock.account).toHaveBeenCalledTimes(1);
    expect(result.current.account?.balance).toBe(3);
    rerender({ enabled: false });
    act(() => mock.publish?.({ ...account, balance: 8 }));
    expect(result.current.account).toBeNull();
  });

  it('never grants for an SDK completion and serializes repeated button presses', async () => {
    const ad = deferred<{ status: 'earned' }>();
    mock.show.mockReturnValue(ad.promise);
    mock.reward.mockResolvedValue({ status: 'granted', account: { ...account, balance: 8 } });
    const { result } = renderHook(() => useOnline(true));
    await flush();
    let watch!: Promise<void>;
    act(() => {
      watch = result.current.watch();
      void result.current.watch();
    });
    await flush();
    expect(mock.prepare).toHaveBeenCalledTimes(1);
    expect(mock.reward).not.toHaveBeenCalled();
    expect(result.current.account?.balance).toBe(3);
    await act(async () => {
      ad.resolve({ status: 'earned' });
      await watch;
    });
    expect(mock.reward).toHaveBeenCalledExactlyOnceWith('reward');
    // Even a granted status is not a local +5. Only the account observer changes it.
    expect(result.current.account?.balance).toBe(3);
    act(() => mock.publish?.({ ...account, balance: 8 }));
    expect(result.current.account?.balance).toBe(8);
    expect(result.current.notice).toBe('clubOnlineAdGranted');
  });

  it('stops bounded reward checks in the background and retains the pending notice', async () => {
    const { result } = renderHook(() => useOnline(true));
    await flush();
    let watch!: Promise<void>;
    act(() => {
      watch = result.current.watch();
    });
    await flush();
    expect(mock.reward).toHaveBeenCalledTimes(1);
    mock.visible = false;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
      await watch;
    });
    expect(mock.reward).toHaveBeenCalledTimes(1);
    expect(result.current.notice).toBe('clubOnlineAdPending');
    expect(result.current.rewardBusy).toBe(false);
  });

  it.each(['reset', 'unmount'])('does not launch a prepared ad after %s', async (cause) => {
    const preparation = deferred<typeof prepared>();
    mock.prepare.mockReturnValue(preparation.promise);
    const { result, unmount } = renderHook(() => useOnline(true));
    await flush();
    let watch!: Promise<void>;
    act(() => {
      watch = result.current.watch();
    });
    if (cause === 'reset') mock.generation++;
    else unmount();
    await act(async () => {
      preparation.resolve(prepared);
      await watch;
    });
    expect(mock.show).not.toHaveBeenCalled();
    expect(mock.reward).not.toHaveBeenCalled();
    unmount();
  });

  it('cannot apply a delayed consent to the identity created after Reset', async () => {
    const identity = deferred<typeof mock.identity>();
    mock.ensure.mockReturnValue(identity.promise);
    const { result } = renderHook(() => useOnline(true));
    await flush();
    let acceptance!: Promise<void>;
    act(() => {
      acceptance = result.current.accept();
    });
    mock.generation++;
    await act(async () => {
      identity.resolve(mock.identity);
      await acceptance;
    });
    expect(mock.change).not.toHaveBeenCalled();
  });

  it('tries a daily refill once and never retries an outage on a timer', async () => {
    const nearMidnight = { ...account, balance: 2, serverTime: Date.parse('2026-12-01T23:59:59Z') };
    mock.account
      .mockImplementationOnce(async () => {
        mock.publish?.(nearMidnight);
        return nearMidnight;
      })
      .mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useOnline(true));
    await flush();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(mock.account).toHaveBeenCalledTimes(2);
    expect(result.current.account?.balance).toBe(2);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3 * 60 * 60 * 1000);
    });
    expect(mock.account).toHaveBeenCalledTimes(2);
    await act(async () => {
      await result.current.refresh();
    });
    expect(mock.account).toHaveBeenCalledTimes(3);
  });

  it('schedules the local server day boundary across a daylight-saving change', () => {
    // US fall-back makes this local calendar day 25 hours long.
    const midnight = Date.parse('2026-11-01T04:00:00Z');
    const delay = nextOnlineDayDelay(midnight, 'America/New_York');
    expect(delay).toBeGreaterThanOrEqual(25 * 60 * 60 * 1000);
    expect(delay).toBeLessThan(25 * 60 * 60 * 1000 + 1000);
  });
});
