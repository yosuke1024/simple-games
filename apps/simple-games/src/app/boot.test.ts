/**
 * The boot sequence's one guarantee: a step that fails costs only itself.
 *
 * These reads shared a single `try` until issue #96, so the first
 * rejection skipped every step after it — an unreadable entitlement took the
 * settings and the recent-games row down with it, silently. The steps are
 * mocked here because what is under test is the sequence, not what any one
 * step reads.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { preferencesKVWithReadStatus } from '../storage/kv';
import type { RecordLoad } from '../storage/repo';
import { settingsSchema, type Settings } from '../storage/schemas';
import { initShellState, startAdsUnlessRemoved } from './boot';

const mocks = vi.hoisted(() => ({
  initNetwork: vi.fn<() => Promise<void>>(),
  initAdRemoval: vi.fn<() => Promise<void>>(),
  initReview: vi.fn<() => Promise<void>>(),
  initRecentGames: vi.fn<() => Promise<void>>(),
  initFavoriteGames: vi.fn<() => Promise<void>>(),
  initCategoryDisclosure: vi.fn<() => Promise<void>>(),
  initShortcutLaunch: vi.fn<() => Promise<void>>(),
  initHomeShortcuts: vi.fn<() => Promise<void>>(),
  initQuickActions: vi.fn<() => Promise<void>>(),
  initClubGate: vi.fn<() => Promise<void>>(),
  loadRecordWithStatus: vi.fn<() => Promise<RecordLoad<Settings>>>(),
  isAdRemovalActive: vi.fn<() => boolean>(),
  initAds: vi.fn<() => Promise<void>>(),
}));

vi.mock('../monetization/adRemoval', () => ({
  initAdRemoval: mocks.initAdRemoval,
  isAdRemovalActive: mocks.isAdRemovalActive,
}));
vi.mock('../services/ads/banner', () => ({ initAds: mocks.initAds }));
vi.mock('../services/network', () => ({ initNetwork: mocks.initNetwork }));
vi.mock('../services/review', () => ({ initReview: mocks.initReview }));
vi.mock('../storage/repo', () => ({ loadRecordWithStatus: mocks.loadRecordWithStatus }));
vi.mock('./recentGames', () => ({ initRecentGames: mocks.initRecentGames }));
vi.mock('./categoryDisclosure', () => ({ initCategoryDisclosure: mocks.initCategoryDisclosure }));
vi.mock('./favoriteGames', () => ({ initFavoriteGames: mocks.initFavoriteGames }));
vi.mock('./shortcutLaunch', () => ({ initShortcutLaunch: mocks.initShortcutLaunch }));
vi.mock('../services/homeShortcut/homeShortcut', () => ({
  initHomeShortcuts: mocks.initHomeShortcuts,
}));
vi.mock('../services/homeShortcut/quickActions', () => ({
  initQuickActions: mocks.initQuickActions,
}));
vi.mock('./clubGate', () => ({ initClubGate: mocks.initClubGate }));

const storedSettings: RecordLoad<Settings> = {
  value: { ...settingsSchema.defaultValue(), theme: 'dark' },
  readable: true,
};

const failing = () => Promise.reject(new Error('storage unavailable'));

beforeEach(() => {
  mocks.initNetwork.mockReset().mockResolvedValue(undefined);
  mocks.initAdRemoval.mockReset().mockResolvedValue(undefined);
  mocks.initReview.mockReset().mockResolvedValue(undefined);
  mocks.initRecentGames.mockReset().mockResolvedValue(undefined);
  mocks.initFavoriteGames.mockReset().mockResolvedValue(undefined);
  mocks.initCategoryDisclosure.mockReset().mockResolvedValue(undefined);
  mocks.initShortcutLaunch.mockReset().mockResolvedValue(undefined);
  mocks.initHomeShortcuts.mockReset().mockResolvedValue(undefined);
  mocks.initQuickActions.mockReset().mockResolvedValue(undefined);
  mocks.initClubGate.mockReset().mockResolvedValue(undefined);
  mocks.loadRecordWithStatus.mockReset().mockResolvedValue(storedSettings);
  mocks.isAdRemovalActive.mockReset().mockReturnValue(false);
  mocks.initAds.mockReset().mockResolvedValue(undefined);
});

describe('initShellState (issue #96)', () => {
  it('reads every shared record and hands back the stored settings', async () => {
    await expect(initShellState()).resolves.toEqual(storedSettings);
    expect(mocks.initNetwork).toHaveBeenCalledTimes(1);
    expect(mocks.initAdRemoval).toHaveBeenCalledTimes(1);
    expect(mocks.initReview).toHaveBeenCalledTimes(1);
    expect(mocks.initRecentGames).toHaveBeenCalledTimes(1);
    expect(mocks.initFavoriteGames).toHaveBeenCalledTimes(1);
    expect(mocks.initCategoryDisclosure).toHaveBeenCalledTimes(1);
    // The shortcut steps (issues #110 and #114): which game a home-screen
    // shortcut launched us into, whether the launcher pins at all, and the
    // iOS mirror of the favourites onto the quick actions.
    expect(mocks.initShortcutLaunch).toHaveBeenCalledTimes(1);
    expect(mocks.initHomeShortcuts).toHaveBeenCalledTimes(1);
    expect(mocks.initQuickActions).toHaveBeenCalledTimes(1);
    // Whether this device has joined a Club House (docs/architecture/club.md §3).
    expect(mocks.initClubGate).toHaveBeenCalledTimes(1);
  });

  // The mirror's first write is the stored shelf, which means the shelf has
  // to be loaded first (services/homeShortcut/quickActions.ts).
  it('mirrors the favourites only after they have been read', async () => {
    await initShellState();
    const favorites = mocks.initFavoriteGames.mock.invocationCallOrder[0]!;
    const quickActions = mocks.initQuickActions.mock.invocationCallOrder[0]!;
    expect(quickActions).toBeGreaterThan(favorites);
  });

  it('overlaps independent reads but waits for the shelf before mirroring and for ads before returning', async () => {
    let finishFavorites!: () => void;
    let finishEntitlement!: () => void;
    mocks.initFavoriteGames.mockReturnValue(
      new Promise((done) => {
        finishFavorites = done;
      }),
    );
    mocks.initAdRemoval.mockReturnValue(
      new Promise((done) => {
        finishEntitlement = done;
      }),
    );
    let mirrored!: () => void;
    const quickActionsStarted = new Promise<void>((resolve) => {
      mirrored = resolve;
    });
    mocks.initQuickActions.mockImplementation(async () => mirrored());
    const ready = vi.fn();
    const boot = initShellState().then(ready);

    expect(mocks.initAdRemoval).toHaveBeenCalledOnce();
    expect(mocks.initFavoriteGames).toHaveBeenCalledOnce();
    expect(mocks.initShortcutLaunch).toHaveBeenCalledOnce();
    expect(mocks.loadRecordWithStatus).toHaveBeenCalledOnce();
    expect(mocks.loadRecordWithStatus).toHaveBeenCalledWith(
      settingsSchema,
      preferencesKVWithReadStatus,
    );
    expect(mocks.initQuickActions).not.toHaveBeenCalled();
    finishFavorites();
    await quickActionsStarted;
    expect(mocks.initQuickActions).toHaveBeenCalledOnce();
    expect(ready).not.toHaveBeenCalled();
    finishEntitlement();
    await boot;
    expect(ready).toHaveBeenCalledWith(storedSettings);
  });

  it('runs the later steps even when an earlier one fails', async () => {
    mocks.initAdRemoval.mockImplementation(failing);
    mocks.initReview.mockImplementation(failing);

    // A shared `try` used to drop the player's language and theme here.
    await expect(initShellState()).resolves.toEqual(storedSettings);
    expect(mocks.initRecentGames).toHaveBeenCalledTimes(1);
    expect(mocks.initFavoriteGames).toHaveBeenCalledTimes(1);
    expect(mocks.initCategoryDisclosure).toHaveBeenCalledTimes(1);
    expect(mocks.initShortcutLaunch).toHaveBeenCalledTimes(1);
    expect(mocks.initHomeShortcuts).toHaveBeenCalledTimes(1);
    expect(mocks.initQuickActions).toHaveBeenCalledTimes(1);
  });

  // A shortcut step that fails must cost only itself: the settings read
  // behind it is the player's language and theme.
  it('still reads the settings when a shortcut step fails', async () => {
    mocks.initShortcutLaunch.mockImplementation(failing);
    mocks.initHomeShortcuts.mockImplementation(failing);
    mocks.initQuickActions.mockImplementation(failing);
    await expect(initShellState()).resolves.toEqual(storedSettings);
  });

  it('falls back to the default settings when their own read fails', async () => {
    mocks.loadRecordWithStatus.mockImplementation(failing);
    await expect(initShellState()).resolves.toEqual({
      value: settingsSchema.defaultValue(),
      readable: false,
    });
  });

  it('never rejects, whatever every step does', async () => {
    mocks.initNetwork.mockImplementation(failing);
    mocks.initAdRemoval.mockImplementation(failing);
    mocks.initReview.mockImplementation(failing);
    mocks.initRecentGames.mockImplementation(failing);
    mocks.initFavoriteGames.mockImplementation(failing);
    mocks.initCategoryDisclosure.mockImplementation(failing);
    mocks.initShortcutLaunch.mockImplementation(failing);
    mocks.initHomeShortcuts.mockImplementation(failing);
    mocks.initQuickActions.mockImplementation(failing);
    mocks.initClubGate.mockImplementation(failing);
    mocks.loadRecordWithStatus.mockImplementation(failing);
    await expect(initShellState()).resolves.toEqual({
      value: settingsSchema.defaultValue(),
      readable: false,
    });
  });
});

describe('startAdsUnlessRemoved', () => {
  it('leaves the ad SDK alone when the ad removal takes effect', () => {
    // Purchased, or an entitlement that could not be read at all: either way
    // no ad code runs this launch (docs/ADS_POLICY.md).
    mocks.isAdRemovalActive.mockReturnValue(true);
    startAdsUnlessRemoved();
    expect(mocks.initAds).not.toHaveBeenCalled();
  });

  it('starts it on an ordinary launch', () => {
    mocks.isAdRemovalActive.mockReturnValue(false);
    startAdsUnlessRemoved();
    expect(mocks.initAds).toHaveBeenCalledTimes(1);
  });
});
