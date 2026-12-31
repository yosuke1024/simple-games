/**
 * Reserved banner area (docs/ADS_POLICY.md「バナー広告の仕様」): on native
 * platforms a 64px slot is reserved from mount, so an ad loading into it
 * never resizes the board and, while none arrives, nothing moves. The slot
 * only grows (never shrinks) if the actual ad is taller. A play screen
 * borrows this growth from the gap above the slot, keeping a button still
 * under the player's finger. Only an eligible, confirmed native inventory
 * miss can fill it with a sibling app. Other failures leave it empty.
 * On the web no space is reserved, and on a launch that will
 * never initialize the ad SDK — the ad-removal purchase is active, or the
 * entitlement could not be read (issue #96) — the slot disappears entirely.
 * It is the same condition `app/boot.ts` uses before initializing the SDK, so
 * the strip is reserved exactly when something can arrive to fill it.
 *
 * While a reserved slot is mounted, the root element carries
 * `data-sg-app-banner`, which turns on `--sg-app-banner-reserve` in
 * ui/styles.css: the worst-case strip a game that sizes its board from the
 * viewport's height has to leave free (docs/ARCHITECTURE.md). It is set in a
 * layout effect, so the first paint already has it, and counted, so two slots
 * overlapping during a screen change never drop it in between.
 */
import {
  type CSSProperties,
  lazy,
  Suspense,
  useEffect,
  useLayoutEffect,
  useState,
  useSyncExternalStore,
} from 'react';
import { useAdRemovalActive } from '../../monetization/useAdRemoval';
import { isNativeAdsPlatform, onBannerSize, setBannerVisible } from '../../services/ads/banner';
import { getHouseBanner, subscribeHouseBanner } from '../../services/ads/houseBanner';

// Keep this local module out of the web build and off the startup path.
// A missing chunk must never take down the game or resize the board.
const SiblingBanner =
  import.meta.env.MODE === 'web'
    ? null
    : lazy(() => import('./SiblingBanner').catch(() => ({ default: () => <></> })));

const DEFAULT_SLOT_HEIGHT = 64;
const APP_BANNER_ATTRIBUTE = 'data-sg-app-banner';

/** Reserved slots mounted right now, across every screen. */
let reservedSlots = 0;

/** Marks the root while at least one reserved slot is mounted; returns the release. */
function holdAppBannerMark(): () => void {
  reservedSlots += 1;
  document.documentElement.setAttribute(APP_BANNER_ATTRIBUTE, '');
  let released = false;
  return () => {
    if (released) return;
    released = true;
    reservedSlots -= 1;
    if (reservedSlots === 0) document.documentElement.removeAttribute(APP_BANNER_ATTRIBUTE);
  };
}

export function BannerSlot() {
  const removed = useAdRemovalActive();
  const ad = useSyncExternalStore(subscribeHouseBanner, getHouseBanner);
  const reserved = isNativeAdsPlatform() && !removed;
  const [height, setHeight] = useState(DEFAULT_SLOT_HEIGHT);

  useLayoutEffect(() => {
    if (!reserved) return;
    return holdAppBannerMark();
  }, [reserved]);

  useEffect(() => {
    if (!reserved) return;
    void setBannerVisible(true);
    const unsubscribe = onBannerSize((adHeight) => {
      // Grow only; never shrink mid-play (no layout shift downward).
      setHeight((current) => Math.max(current, adHeight));
    });
    return () => {
      unsubscribe();
      void setBannerVisible(false);
    };
  }, [reserved]);

  if (!reserved) return null;
  const style = { height, '--sg-slot-height': `${height}px` } as CSSProperties;
  return (
    <div className="banner-slot" style={style} aria-hidden={ad ? undefined : true}>
      {SiblingBanner && ad && (
        <Suspense fallback={null}>
          <SiblingBanner ad={ad} />
        </Suspense>
      )}
    </div>
  );
}
