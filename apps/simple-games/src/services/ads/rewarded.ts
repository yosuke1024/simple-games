/**
 * Club House's explicit "watch an ad for five matches" action only.
 * This module never grants credits. Even `earned` means only that the SDK
 * reported completion: the caller must read the balance verified by SSV.
 * No preload at startup, automatic retry, tracking prompt, or banner changes.
 */
import { AdMob, RewardAdPluginEvents } from '@capacitor-community/admob';
import { App } from '@capacitor/app';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { isOnline } from '../network';
import { canRequestAds } from './consent';
import { ensureAdSdkInitialized } from './sdk';

type AdPlatform = 'android' | 'ios';

// Google's official demo units, specific to this format and operating system.
const TEST_UNIT: Record<AdPlatform, string> = {
  android: 'ca-app-pub-3940256099942544/5224354917',
  ios: 'ca-app-pub-3940256099942544/1712485313',
};
const PRODUCTION_UNIT: Record<AdPlatform, string | undefined> = {
  android: import.meta.env.VITE_ADMOB_ANDROID_REWARDED_ID,
  ios: import.meta.env.VITE_ADMOB_IOS_REWARDED_ID,
};
const useTestAds = import.meta.env.DEV || import.meta.env.VITE_ADMOB_USE_TEST_ADS === 'true';
const LOAD_TIMEOUT_MS = 30_000;

export type RewardViewResult =
  | { status: 'earned' | 'cancelled' | 'busy' }
  | {
      status: 'unavailable' | 'failed';
      reason:
        | 'unsupported'
        | 'not-configured'
        | 'offline'
        | 'background'
        | 'context'
        | 'consent'
        | 'sdk'
        | 'load'
        | 'timeout'
        | 'show';
    };

export interface RewardViewOptions {
  /** Opaque server-issued identity, never a nickname, email, or club secret. */
  userId: string;
  /** One-use, server-issued SSV session value. Never derive it from the balance. */
  customData: string;
  /** Cancels preparation. An already visible native ad cannot be dismissed here. */
  signal?: AbortSignal;
}

export function rewardedAdUnitId(): string | null {
  if (!Capacitor.isNativePlatform()) return null;
  const platform = Capacitor.getPlatform();
  if (platform !== 'android' && platform !== 'ios') return null;
  if (useTestAds) return TEST_UNIT[platform];
  return PRODUCTION_UNIT[platform]?.trim() || null;
}

/** Configuration only: querying availability never initializes the SDK. */
export function rewardedAdsAvailable(): boolean {
  return rewardedAdUnitId() !== null;
}

let active: object | null = null;

/**
 * Invoke only after an explicit reward button press and server session creation.
 * The SDK resolves show() when the reward is earned, before its full-screen UI
 * closes. Keep the single-ad lock until Dismissed, including after an abort.
 * No ad-removal check: that entitlement removes banners; this optional action
 * follows the same match-credit rules for purchased, owner, and free accounts.
 */
export async function showRewardedAd(options: RewardViewOptions): Promise<RewardViewResult> {
  if (active) return { status: 'busy' };
  if (!Capacitor.isNativePlatform()) return { status: 'unavailable', reason: 'unsupported' };
  const adId = rewardedAdUnitId();
  if (!adId) return { status: 'unavailable', reason: 'not-configured' };
  if (!options.userId.trim() || !options.customData.trim()) {
    return { status: 'unavailable', reason: 'context' };
  }
  if (!isOnline()) return { status: 'unavailable', reason: 'offline' };
  if (options.signal?.aborted) return { status: 'cancelled' };

  const session = {};
  active = session;
  let settled = false;
  let starting = true;
  let cleaned = false;
  let presenting = false;
  let earned = false;
  let foreground = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const handles: PluginListenerHandle[] = [];
  let resolveResult!: (result: RewardViewResult) => void;
  const result = new Promise<RewardViewResult>((resolve) => {
    resolveResult = resolve;
  });

  function release() {
    // A timed-out native prepare() cannot be cancelled. Do not let a second
    // request race it and replace the SDK's single stored ad / SSV identity.
    if (settled && !starting && cleaned && active === session) active = null;
  }

  function finish(value: RewardViewResult) {
    if (settled) return;
    settled = true;
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', onAbort);
    document.removeEventListener('visibilitychange', onVisibility);
    void Promise.allSettled(handles.map((handle) => handle.remove())).then(() => {
      cleaned = true;
      release();
      resolveResult(value);
    });
  }

  function onAbort() {
    if (!presenting) finish({ status: 'cancelled' });
  }

  function onVisibility() {
    if (!presenting && document.visibilityState === 'hidden') {
      finish({ status: 'unavailable', reason: 'background' });
    }
  }

  async function keepHandle(promise: Promise<PluginListenerHandle>) {
    const handle = await promise;
    if (settled) await handle.remove();
    else handles.push(handle);
  }

  function canContinue(): boolean {
    if (settled) return false;
    if (options.signal?.aborted) finish({ status: 'cancelled' });
    else if (!foreground || document.visibilityState === 'hidden') {
      finish({ status: 'unavailable', reason: 'background' });
    } else if (!isOnline()) finish({ status: 'unavailable', reason: 'offline' });
    return !settled;
  }

  options.signal?.addEventListener('abort', onAbort, { once: true });
  document.addEventListener('visibilitychange', onVisibility);

  void (async () => {
    try {
      await keepHandle(
        App.addListener('appStateChange', ({ isActive }) => {
          foreground = isActive;
          // A full-screen ad can itself pause the host activity. Once shown,
          // only the ad SDK's completion/dismissal events end this session.
          if (!isActive && !presenting) {
            finish({ status: 'unavailable', reason: 'background' });
          }
        }),
      );
      foreground = (await App.getState()).isActive;
      if (!canContinue()) return;
      if (!(await ensureAdSdkInitialized())) {
        finish({ status: 'failed', reason: 'sdk' });
        return;
      }
      if (!canContinue()) return;
      if (!(await canRequestAds())) {
        finish({ status: 'unavailable', reason: 'consent' });
        return;
      }
      if (!canContinue()) return;
      await Promise.all([
        keepHandle(
          AdMob.addListener(RewardAdPluginEvents.Rewarded, () => {
            if (!settled && presenting) earned = true;
          }),
        ),
        keepHandle(
          AdMob.addListener(RewardAdPluginEvents.Dismissed, () => {
            if (presenting) finish({ status: earned ? 'earned' : 'cancelled' });
          }),
        ),
        keepHandle(
          AdMob.addListener(RewardAdPluginEvents.FailedToLoad, () => {
            finish({ status: 'failed', reason: 'load' });
          }),
        ),
        keepHandle(
          AdMob.addListener(RewardAdPluginEvents.FailedToShow, () => {
            finish({ status: 'failed', reason: 'show' });
          }),
        ),
      ]);
      if (!canContinue()) return;
      timer = setTimeout(() => finish({ status: 'failed', reason: 'timeout' }), LOAD_TIMEOUT_MS);
      try {
        await AdMob.prepareRewardVideoAd({
          adId,
          isTesting: useTestAds,
          npa: true,
          ssv: { userId: options.userId, customData: options.customData },
        });
      } catch {
        finish({ status: 'failed', reason: 'load' });
        return;
      } finally {
        clearTimeout(timer);
      }
      if (!canContinue()) return;
      foreground = (await App.getState()).isActive;
      if (!canContinue()) return;
      presenting = true;
      // Do not await: cancelling an ad need not resolve the SDK's show promise.
      void AdMob.showRewardVideoAd().then(
        () => {
          if (!settled) earned = true;
        },
        () => finish({ status: 'failed', reason: 'show' }),
      );
    } catch {
      finish({ status: 'failed', reason: 'sdk' });
    } finally {
      starting = false;
      release();
    }
  })();
  return result;
}
