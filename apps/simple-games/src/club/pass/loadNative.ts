/**
 * The one way into the native-only pass code (src/club/pass/native/). MODE is a
 * build-time constant: in the Web build this `if`, with its import(), is folded
 * away (the inverse of src/main.tsx:37-39). Same question as passPurchaseInThisBuild()
 * in ./passLine, asked inline on purpose: folding through a call is unproven.
 * .github/scripts/check-dist-ads-separation.sh proves the fold on both artifacts.
 */
import { Capacitor } from '@capacitor/core';

export function loadPassNative(): Promise<typeof import('./native') | null> {
  if (import.meta.env.MODE !== 'web' && Capacitor.isNativePlatform()) return import('./native');
  return Promise.resolve(null);
}
