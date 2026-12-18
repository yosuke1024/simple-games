/**
 * The one line the owner screen shows under the owner card from the pass state
 * (`GET /managed/passes`, managed-clubs.md chapter 9 「パスの API」). Meant for
 * both builds: it decides a line, it never offers a purchase.
 */
import { Capacitor } from '@capacitor/core';
import type { PassesView } from './passesApi';

/**
 * True only in the native app build, where the pass is sold (chapter 9 「売るもの」:
 * only inside the iOS / Android app). A browser, the Web build included, cannot
 * buy here. The native purchase loader must ask this same question, so the
 * build that shows the Web guidance and the build that sells never overlap.
 */
export function passPurchaseInThisBuild(): boolean {
  return import.meta.env.MODE !== 'web' && Capacitor.isNativePlatform();
}

export type PassLineKey = 'clubPassSalesEnded' | 'clubPassWebNote';

/**
 * Which line, if any, the pass state gives. Sales ended is told on both builds
 * (chapter 9 「販売を終えるとき」). The Web guidance shows only where this build
 * cannot buy and only when the app would offer the purchase (`purchasable`,
 * chapter 9 「売るもの」). Sales ended is checked first, so the two lines never
 * show together even if a reply said both. No answer, a service without passes,
 * or a pass the app would not sell now gives no line.
 */
export function passLineKey(view: PassesView | null, purchaseHere: boolean): PassLineKey | null {
  if (view?.kind !== 'enabled') return null;
  if (view.sales === 'ended') return 'clubPassSalesEnded';
  if (view.purchasable && !purchaseHere) return 'clubPassWebNote';
  return null;
}
