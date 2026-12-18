/**
 * The web build's display-ad slot (docs/ADS_POLICY.md「Web 版」,
 * docs/WEB_VERSION.md). On the native app this renders nothing — the app's
 * only ad surface remains the anchored banner (BannerSlot) — and the AdSense
 * integration below is referenced only when the bundle is built with
 * `--mode web`, so the native artifact carries no web-ad code at all
 * (verified in CI by .github/scripts/check-dist-ads-separation.sh).
 *
 * Layout rule: whether the slot exists is decided at build/boot time and its
 * height is fixed from mount and never grows (BannerSlot starts at 64px and
 * may grow to the native ad's height), so a loading, failing, or offline ad
 * never moves the game list. When nothing can fill it, AdUnit takes the slot
 * out of the layout, which moves only what comes after it.
 */
import { Suspense, lazy } from 'react';
import { webAdsSlotEnabled } from '../../services/ads/web/config';
import { useAdRemovalActive } from '../../monetization/useAdRemoval';

// `import.meta.env.MODE` is replaced at build time, so in the default
// (native-mode) build this whole expression folds to `null` and the dynamic
// import — and with it every ad-network identifier — is dropped from the
// bundle.
// A lost connection or a content blocker can also stop the local module
// from loading. Leave the space quiet in both placements, without letting a
// rejected import unmount the game or its results.
export const WebDisplayAd =
  import.meta.env.MODE === 'web'
    ? lazy(() => import('../../services/ads/web/AdUnit').catch(() => ({ default: () => null })))
    : null;

export function WebAdSlot() {
  const removed = useAdRemovalActive();
  if (!WebDisplayAd || removed || !webAdsSlotEnabled('home')) return null;
  return (
    <div className="web-ad-slot">
      <Suspense fallback={null}>
        <WebDisplayAd placement="home" />
      </Suspense>
    </div>
  );
}
