/**
 * What the shell does at boot: local-only reads first (fast, offline-first),
 * then the fire-and-forget work that must never gate a frame.
 *
 * The reads share nothing but the order they run in, so they are guarded one
 * by one. They used to share a single `try` in `main.tsx`, which meant the
 * first rejection skipped every step after it — settings back to defaults and
 * an empty recent-games row because one unrelated record failed to read
 * (issue #96). A step that fails now costs only itself; its own module keeps
 * its defaults and the rest of boot carries on.
 */
import { initAdRemoval, isAdRemovalActive } from '../monetization/adRemoval';
import { initAds } from '../services/ads/banner';
import { initHomeShortcuts } from '../services/homeShortcut/homeShortcut';
import { initQuickActions } from '../services/homeShortcut/quickActions';
import { initNetwork } from '../services/network';
import { initReview } from '../services/review';
import { preferencesKVWithReadStatus } from '../storage/kv';
import { loadRecordWithStatus, type RecordLoad } from '../storage/repo';
import { settingsSchema, type Settings } from '../storage/schemas';
import { initCategoryDisclosure } from './categoryDisclosure';
import { initClubGate } from './clubGate';
import { initFavoriteGames } from './favoriteGames';
import { initRecentGames } from './recentGames';
import { initShortcutLaunch } from './shortcutLaunch';

/** Runs one boot step on its own. Boot itself cannot fail. */
async function bootStep(step: () => Promise<void>): Promise<void> {
  try {
    await step();
  } catch {
    // Even an unexpected failure must not prevent playing: the step's module
    // keeps its defaults, and the steps after it still run.
  }
}

/**
 * Reads the shared records and returns the settings the first render needs.
 * Each game loads its own records when it is opened; the shell loads none of
 * them. Start independent reads together so the first frame doesn't wait
 * for a round trip through the native bridge for every single record.
 *
 * The three shortcut steps are local plugin calls rather than record reads:
 * which game, if any, a home-screen shortcut launched us into (issues #110 and
 * #114) — needed before the first render, so the game paints first — whether
 * the Android launcher takes pin requests at all, and, on iOS, the mirroring
 * of the favourites shelf onto the app icon's quick actions, which is why that
 * step follows `initFavoriteGames`. Off its platform each answers at once.
 *
 * `initClubGate` reads `sg.club` — only whether this device has joined a Club
 * House, and the cached names (docs/architecture/club.md §3). It loads none of
 * the Club layer and sends nothing; the shell decides from its answer whether
 * the layer is wanted at all (app/clubGate.ts).
 */
export async function initShellState(): Promise<RecordLoad<Settings>> {
  let settings: RecordLoad<Settings> = { value: settingsSchema.defaultValue(), readable: false };
  await Promise.all([
    bootStep(initNetwork),
    bootStep(initAdRemoval),
    bootStep(initReview),
    bootStep(initRecentGames),
    bootStep(initFavoriteGames).then(() => bootStep(initQuickActions)),
    bootStep(initCategoryDisclosure),
    bootStep(initShortcutLaunch),
    bootStep(initHomeShortcuts),
    bootStep(initClubGate),
    bootStep(async () => {
      settings = await loadRecordWithStatus(settingsSchema, preferencesKVWithReadStatus);
    }),
  ]);
  return settings;
}

/**
 * Starts the ad SDK, unless the ad removal takes effect this launch — the
 * purchase is active, or the entitlement could not be read at all (issue
 * #96). Fire-and-forget: nothing here gates the app, and when no banner can
 * appear the SDK is never initialized (battery, and none of that code
 * belongs in a paying player's launch).
 */
export function startAdsUnlessRemoved(): void {
  if (isAdRemovalActive()) return;
  void initAds();
}
