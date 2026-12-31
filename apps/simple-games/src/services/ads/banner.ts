/**
 * The collection's automatic ad surface: one anchored adaptive banner
 * (docs/ADS_POLICY.md). Club House's explicit reward action is separate.
 *
 * Hard rules implemented here:
 * - Ads never gate game features; every failure path is silent.
 * - Offline → no ad requests at all, and no retry loops (battery).
 * - No ad is requested before UMP says it may be (consent.ts).
 * - Ad removal (purchase or owner benefit) gates SDK startup and every
 *   request. A newly active entitlement also destroys any live banner view.
 * - Dev builds use Google's official test ad unit. The production unit ID is
 *   injected via an environment variable at build time; when absent, ads are
 *   simply disabled.
 */
import {
  AdMob,
  BannerAdPluginEvents,
  BannerAdPosition,
  BannerAdSize,
} from '@capacitor-community/admob';
import { Capacitor } from '@capacitor/core';
import { isAdRemovalActive, subscribeAdRemoval } from '../../monetization/adRemoval';
import { isOnline, subscribeOnline } from '../network';
import { clearHouseBanner, showHouseBanner } from './houseBanner';
import { canRequestAds, hasAdConsent, subscribeConsent } from './consent';
import { ensureAdSdkInitialized } from './sdk';

/**
 * AdMob app IDs and unit IDs are per-OS, so every ID here is keyed by
 * platform and nothing is ever shared between the two. That is also why the
 * environment variables carry the platform in their names
 * (docs/ADS_POLICY.md「広告 ID の管理」).
 */
type AdPlatform = 'android' | 'ios';

/**
 * Google's official test banner units (safe to hardcode; they never earn
 * revenue). Both are the ADAPTIVE banner unit for their OS — the fixed-size
 * test units would not exercise the size the app actually asks for.
 */
const TEST_BANNER_ID: Record<AdPlatform, string> = {
  android: 'ca-app-pub-3940256099942544/9214589741',
  ios: 'ca-app-pub-3940256099942544/2435281174',
};

/**
 * Production units, injected at build time and never committed. Written as
 * whole `import.meta.env.VITE_…` expressions because Vite substitutes those
 * textually — a computed lookup would leave both IDs in every build, which is
 * exactly what "an iOS build must not carry the Android ID" forbids.
 */
const PRODUCTION_BANNER_ID: Record<AdPlatform, string | undefined> = {
  android: import.meta.env.VITE_ADMOB_ANDROID_BANNER_ID,
  ios: import.meta.env.VITE_ADMOB_IOS_BANNER_ID,
};

const useTestAds: boolean =
  import.meta.env.DEV || import.meta.env.VITE_ADMOB_USE_TEST_ADS === 'true';

/** The ad platform, or null where the app shows no native banner at all. */
export function adPlatform(): AdPlatform | null {
  const platform = Capacitor.getPlatform();
  return platform === 'android' || platform === 'ios' ? platform : null;
}

export function bannerAdUnitId(): string | null {
  const platform = adPlatform();
  if (!platform) return null;
  if (useTestAds) return TEST_BANNER_ID[platform];
  // The release workflow passes '' when ads are not configured, and Vite
  // embeds that as the empty string rather than undefined — so `?? null` alone
  // would hand back '' here. The caller's `if (!adId)` already stops that, but
  // normalizing at the source keeps the next caller from having to know.
  const injected = PRODUCTION_BANNER_ID[platform]?.trim() ?? '';
  return injected === '' ? null : injected;
}

let requestSerial = 0;
let request: { id: string; failed: boolean } | null = null;
let stopWatching: (() => void) | null = null;

function watchEligibility(): () => void {
  const changed = () => {
    if (!isOnline() || document.hidden || !hasAdConsent()) clearHouseBanner();
  };
  const offline = subscribeOnline(changed);
  const consent = subscribeConsent(changed);
  document.addEventListener('visibilitychange', changed);
  return () => {
    offline();
    consent();
    document.removeEventListener('visibilitychange', changed);
  };
}

function onLoadFailed(event: unknown) {
  const error = event as { requestId?: unknown; code?: unknown; noFill?: unknown } | undefined;
  const current = request;
  if (!current || current.failed) return;
  if (error?.requestId !== undefined && error.requestId !== current.id) return;
  // The plugin has destroyed the failed native view. A promise from the
  // same show call may resolve after this event; it must not revive the view.
  current.failed = true;
  bannerCreated = false;
  bannerShowing = false;
  bannerCreatedWidth = null;
  const os = adPlatform();
  if (
    !os ||
    useTestAds ||
    !bannerWanted ||
    isAdRemovalActive() ||
    !hasAdConsent() ||
    !isOnline() ||
    document.visibilityState !== 'visible' ||
    error?.requestId !== current.id ||
    error.noFill !== true ||
    error.code !== (os === 'ios' ? 1 : 3)
  )
    return;
  showHouseBanner(os);
}

let initialized = false;
let bannerCreated = false;
let bannerShowing = false;
/** Desired banner visibility, remembered across the async SDK init. */
let bannerWanted = false;
let bannerBusy = false;
/** The viewport width the current banner was requested for (see below). */
let bannerCreatedWidth: number | null = null;
let viewportWatched = false;
let resizeTimer: ReturnType<typeof setTimeout> | null = null;
let unsubscribeAdRemoval: (() => void) | null = null;

/**
 * An adaptive banner's size is fixed at request time — the plugin measures
 * the view once inside showBanner and never re-measures (BannerExecutor.swift
 * does the same on Android). On a portrait-locked phone that is the end of
 * the story; an iPad rotating or entering Split View (issue #93) is exactly
 * the case Google documents as "load a new banner". So: after a resize
 * settles, if the width moved enough to matter, the banner is recreated —
 * once per settled resize, never per resize event, and never offline.
 */
const RESIZE_SETTLE_MS = 600;
const RECREATE_MIN_DELTA_PX = 64;

const bannerSizeListeners = new Set<(height: number) => void>();

export function isNativeAdsPlatform(): boolean {
  return Capacitor.isNativePlatform();
}

/** Fire-and-forget at app boot. Never a startup condition. */
export async function initAds(): Promise<void> {
  if (!isNativeAdsPlatform() || initialized || isAdRemovalActive()) return;
  unsubscribeAdRemoval ??= subscribeAdRemoval(() => {
    if (!isAdRemovalActive()) return;
    bannerWanted = false;
    clearHouseBanner();
    void applyBannerState();
  });
  try {
    if (!(await ensureAdSdkInitialized())) return;
    initialized = true;
    if (isAdRemovalActive()) return;
    // Fire-and-forget like the rest of init — and caught like the rest of it:
    // `void` drops the handle, not a rejection, and a plugin that refuses the
    // registration must not escape this function's own try as an unhandled
    // rejection (issue #120).
    stopWatching ??= watchEligibility();
    void AdMob.addListener(BannerAdPluginEvents.SizeChanged, (size) => {
      if (size.height > 0) clearHouseBanner();
      for (const listener of bannerSizeListeners) listener(size.height);
    }).catch(() => undefined);
    // A failed load destroys the native ad view; forget it so the next
    // game-screen entry recreates the banner instead of resuming nothing.
    void AdMob.addListener(BannerAdPluginEvents.FailedToLoad, onLoadFailed).catch(() => undefined);
    void AdMob.addListener(BannerAdPluginEvents.Loaded, (event?: { requestId?: string }) => {
      if (!event?.requestId || event.requestId === request?.id) clearHouseBanner();
    }).catch(() => undefined);
    // Ask for consent early so the first game screen does not have to wait,
    // but never wait for it here: the answer is required before an ad
    // request, not before the app finishes booting.
    void canRequestAds();
    if (!viewportWatched) {
      viewportWatched = true;
      window.addEventListener('resize', onViewportResize);
    }
    // The game screen may have been entered before init finished.
    if (bannerWanted) void applyBannerState();
  } catch {
    // SDK init failed (offline etc.): game unaffected; retried next launch.
  }
}

function onViewportResize(): void {
  if (resizeTimer !== null) clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    resizeTimer = null;
    void refreshBannerForViewport();
  }, RESIZE_SETTLE_MS);
}

async function refreshBannerForViewport(): Promise<void> {
  if (!initialized || !bannerCreated) return;
  if (isAdRemovalActive()) {
    await applyBannerState();
    return;
  }
  if (
    bannerCreatedWidth !== null &&
    Math.abs(window.innerWidth - bannerCreatedWidth) < RECREATE_MIN_DELTA_PX
  ) {
    return;
  }
  // Offline: a stale-width banner beats a queued request (no retry loops).
  if (!isOnline()) return;
  if (bannerBusy) {
    // A show/hide is in flight; let it finish and measure again.
    onViewportResize();
    return;
  }
  // Busy while the old view comes down, so a concurrent setBannerVisible
  // cannot request a new banner that the still-running removal would then
  // take with it. The wanted state it records is applied right below.
  bannerBusy = true;
  bannerCreated = false;
  bannerShowing = false;
  bannerCreatedWidth = null;
  request = null;
  try {
    await AdMob.removeBanner();
  } catch {
    // A view that was already gone: nothing to remove.
  } finally {
    bannerBusy = false;
  }
  // Hidden (home screen): stop here, so the next game entry creates the
  // banner at the new width without spending a request now.
  if (bannerWanted) await applyBannerState();
}

/** Subscribes to native banner height changes (for the reserved slot). */
export function onBannerSize(listener: (height: number) => void): () => void {
  bannerSizeListeners.add(listener);
  return () => {
    bannerSizeListeners.delete(listener);
  };
}

/**
 * Shows/hides the anchored adaptive banner. Called on game screen
 * enter/leave. The desired state is remembered, so a call made before the
 * SDK finished initializing is applied as soon as init completes.
 * All failures are silent; offline is a normal skip, not a retry loop.
 */
export async function setBannerVisible(visible: boolean): Promise<void> {
  bannerWanted = visible && !isAdRemovalActive();
  if (!bannerWanted) clearHouseBanner();
  if (!isNativeAdsPlatform() || !initialized) return;
  await applyBannerState();
}

async function applyBannerState(): Promise<void> {
  if (!initialized || bannerBusy) return;
  const wantedAtStart = bannerWanted;
  bannerBusy = true;
  try {
    if (isAdRemovalActive()) {
      await removeSuppressedBanner();
      return;
    }
    if (!bannerWanted) {
      if (bannerShowing) {
        bannerShowing = false;
        await AdMob.hideBanner();
        if (isAdRemovalActive()) await removeSuppressedBanner();
      }
      return;
    }
    if (bannerCreated) {
      bannerShowing = true;
      await AdMob.resumeBanner();
      if (isAdRemovalActive()) await removeSuppressedBanner();
      return;
    }
    if (!isOnline()) return;
    const adId = bannerAdUnitId();
    if (!adId) return;
    // Last gate before the only ad request this app makes. Awaiting here can
    // let the player leave the game screen first — or the network drop — so
    // both intents are rechecked below rather than assumed.
    if (!(await canRequestAds())) return;
    if (!bannerWanted || bannerCreated || !isOnline() || isAdRemovalActive() || !hasAdConsent())
      return;
    const requestedWidth = window.innerWidth;
    clearHouseBanner();
    const current = { id: 'banner-' + ++requestSerial, failed: false };
    request = current;
    const options = {
      requestId: current.id,
      adId,
      adSize: BannerAdSize.ADAPTIVE_BANNER,
      position: BannerAdPosition.BOTTOM_CENTER,
      margin: 0,
      isTesting: useTestAds,
    };
    await AdMob.showBanner(options);
    if (request !== current || current.failed) return;
    bannerCreated = true;
    bannerShowing = true;
    bannerCreatedWidth = requestedWidth;
    // A benefit may have been verified while the native show was in flight.
    // Removal destroys the view (and its refreshes), rather than merely
    // hiding an SDK-owned ad that can continue issuing requests.
    if (isAdRemovalActive()) await removeSuppressedBanner();
  } catch {
    // A rejected call is never evidence of missing inventory.
    if (!bannerCreated) request = null;
    clearHouseBanner();
  } finally {
    bannerBusy = false;
    // A waiting screen can disappear while show/resume is in flight, or a
    // new screen can arrive during hide. Apply only a changed intent: an
    // SDK failure with the same intent must never become a retry loop.
    if (bannerWanted !== wantedAtStart) await applyBannerState();
  }
}

async function removeSuppressedBanner(): Promise<void> {
  request = null;
  clearHouseBanner();
  if (!bannerCreated && !bannerShowing) return;
  bannerCreated = false;
  bannerShowing = false;
  bannerCreatedWidth = null;
  await AdMob.removeBanner();
}

/** Test hook. */
export function resetBannerForTesting(): void {
  stopWatching?.();
  stopWatching = null;
  request = null;
  clearHouseBanner();
  unsubscribeAdRemoval?.();
  unsubscribeAdRemoval = null;
  initialized = false;
  bannerCreated = false;
  bannerShowing = false;
  bannerWanted = false;
  bannerBusy = false;
  bannerCreatedWidth = null;
  if (resizeTimer !== null) {
    clearTimeout(resizeTimer);
    resizeTimer = null;
  }
  if (viewportWatched) {
    window.removeEventListener('resize', onViewportResize);
    viewportWatched = false;
  }
  bannerSizeListeners.clear();
}
