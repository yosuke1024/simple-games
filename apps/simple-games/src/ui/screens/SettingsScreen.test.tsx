/**
 * The settings screen says what the build actually does. Two platforms ship
 * from this source: the Android app shows one banner and sells its removal,
 * the web build (docs/WEB_VERSION.md) does neither. A claim that is true in
 * one of them is a false claim in the other, so it is gated, not translated.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { capacitorMock, openExternalMock } = vi.hoisted(() => ({
  // 'web' is jsdom's own answer; 'android' and 'ios' are the two apps.
  capacitorMock: { platform: 'web' as 'web' | 'android' | 'ios' },
  openExternalMock: vi.fn(),
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => capacitorMock.platform !== 'web',
    getPlatform: () => capacitorMock.platform,
  },
}));
vi.mock('../openExternal', () => ({ openExternal: openExternalMock }));
// The real implementation, wrapped so a test can read which keys the screen
// handed it — "Reset Local Data" is only as true as that list is complete.
vi.mock('../../storage/repo', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../storage/repo')>();
  return { ...actual, clearLocalData: vi.fn(actual.clearLocalData) };
});

import { PRIVACY_URL, TERMS_URL } from '@simple-games/brand';
import {
  getFavoriteGames,
  initFavoriteGames,
  resetFavoriteGamesForTesting,
  toggleFavoriteGame,
} from '../../app/favoriteGames';
import { GAMES } from '../../app/registry';
import {
  getRecentGames,
  initRecentGames,
  recordGameOpened,
  resetRecentGamesForTesting,
} from '../../app/recentGames';
import { initAdRemoval, resetAdRemovalForTesting } from '../../monetization/adRemoval';
import { setWebAdsConfigForTesting } from '../../services/ads/web/config';
import { SettingsProvider } from '../../state/SettingsContext';
import { createMemoryKV, type KVStore } from '../../storage/kv';
import { settingsSchema, STORAGE_KEYS } from '../../storage/schemas';
import { clearLocalData } from '../../storage/repo';
import { SettingsScreen, type SettingsScreenProps } from './SettingsScreen';

function renderSettings(
  props: Partial<SettingsScreenProps> = {},
  initialSettings = settingsSchema.defaultValue(),
) {
  return render(
    <SettingsProvider initialSettings={initialSettings}>
      <SettingsScreen onBack={() => undefined} onOpenClub={() => undefined} {...props} />
    </SettingsProvider>,
  );
}

beforeEach(() => {
  capacitorMock.platform = 'web';
  resetRecentGamesForTesting();
  resetFavoriteGamesForTesting();
  openExternalMock.mockClear();
  vi.mocked(clearLocalData).mockClear();
});

afterEach(() => {
  cleanup();
  setWebAdsConfigForTesting(null);
  resetAdRemovalForTesting();
});

describe('ads and support section', () => {
  it('lists the purchase benefits on the app build', () => {
    capacitorMock.platform = 'android';
    renderSettings();
    expect(screen.getByText(/Permanently removes banner ads/)).toBeVisible();
    expect(screen.getByText(/Reward ads for extra matches are not removed/)).toBeVisible();
    expect(screen.getByText(/Daily matches in Club House increase from 3 to 5/)).toBeVisible();
  });

  it('is absent on the web build, which has no banner and sells nothing', () => {
    renderSettings();
    expect(screen.queryByText(/Permanently removes banner ads/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Support SimpleGames$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Restore Purchase' })).not.toBeInTheDocument();
  });

  /**
   * A read failure is not "nothing purchased" — it is "we don't know" — and the
   * one place that must never blur the two is the screen that thanks a payer
   * by name. Claiming a purchase nobody made would be a false receipt; the
   * ordinary support copy (still true — a free player still sees a banner
   * here, docs/ADS_POLICY.md) is what stays on screen instead (issue #96,
   * #120).
   */
  it('does not claim a purchase when the entitlement could not be read (issue #96, #120)', async () => {
    capacitorMock.platform = 'android';
    const unreadableKV: KVStore = {
      get: () => Promise.reject(new Error('storage unavailable')),
      set: () => Promise.resolve(),
      remove: () => Promise.resolve(),
    };
    await initAdRemoval(unreadableKV);
    renderSettings();

    expect(
      screen.queryByText(/Banner ads are removed\. Thank you for supporting Simple Games\./),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/Permanently removes banner ads/)).toBeInTheDocument();
  });

  /**
   * Contrast with the case above: a cached purchase that DOES read back is the
   * one time the thanks copy is the true thing to show.
   */
  it('thanks a player whose cached purchase reads back (issue #120)', async () => {
    capacitorMock.platform = 'android';
    const kv = createMemoryKV({
      [STORAGE_KEYS.iap]: JSON.stringify({
        schemaVersion: 1,
        adRemovalPurchased: true,
        purchasedAt: 123,
      }),
    });
    await initAdRemoval(kv);
    renderSettings();

    expect(
      screen.getByText(/Banner ads are removed\. Thank you for supporting Simple Games\./),
    ).toBeInTheDocument();
    expect(screen.getByText(/Reward ads for extra matches are not removed/)).toBeVisible();
    expect(screen.getByText(/Daily matches in Club House increase from 3 to 5/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Support SimpleGames/ })).not.toBeInTheDocument();
  });
});

/**
 * The privacy policy and terms are links to pixapps.ai, not bundled text
 * (2026-08-02, packages/brand PRIVACY_URL). These tests exist to keep the
 * single source single: the day someone re-adds a copy of the policy here,
 * there are two wordings to keep true again, and one of them will drift.
 */
describe('policy links', () => {
  it('opens the hosted pages rather than showing a copy', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole('button', { name: 'Privacy Policy' }));
    expect(openExternalMock).toHaveBeenLastCalledWith(PRIVACY_URL);

    await user.click(screen.getByRole('button', { name: 'Terms of Use' }));
    expect(openExternalMock).toHaveBeenLastCalledWith(TERMS_URL);

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('carries no bundled policy text on either platform', () => {
    for (const native of [true, false]) {
      capacitorMock.platform = native ? 'android' : 'web';
      const { unmount } = renderSettings();
      // Sentences the retired privacy1-5 / privacyWebAds keys used to render.
      expect(screen.queryByText(/No account/)).not.toBeInTheDocument();
      expect(screen.queryByText(/stored only on this device/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Google AdSense/)).not.toBeInTheDocument();
      unmount();
    }
  });

  /**
   * The two facts a player can still read with no connection — which is why
   * they were kept while the summary went. Both are needed by the screen for
   * their own reasons, so neither is a second copy of the policy.
   */
  it('still states offline what deleting does, and that ads and a purchase exist', async () => {
    capacitorMock.platform = 'android';
    const user = userEvent.setup();
    renderSettings();
    expect(screen.getByText(/Permanently removes banner ads/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reset Local Data' }));
    expect(screen.getByText(/removes your game, statistics, and settings/)).toBeInTheDocument();
  });
});

/**
 * "Reset Local Data" has to be true the moment it finishes, not after the next
 * launch: every shared record the shell keeps in memory is reloaded, or the
 * deleted data is still on screen and the button has lied.
 */
describe('reset local data', () => {
  it('clears the home shortcut row, not just the stored copy', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    expect(getRecentGames()).toEqual(['sudoku']);

    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole('button', { name: /Reset Local Data/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(getRecentGames()).toEqual([]));
  });

  it('awaits Nearby reset before deleting the other local records', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    let finishNearby!: () => void;
    const onResetNearby = vi.fn(() => new Promise<void>((resolve) => (finishNearby = resolve)));
    renderSettings({ onResetNearby });
    const favorite = within(screen.getByRole('region', { name: 'Favorites' })).getByRole('button', {
      name: 'Sudoku',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Reset Local Data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(onResetNearby).toHaveBeenCalledOnce();
    expect(clearLocalData).not.toHaveBeenCalled();
    expect(getRecentGames()).toEqual(['sudoku']);
    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(favorite).toBeDisabled();

    await act(async () => finishNearby());

    expect(clearLocalData).toHaveBeenCalledOnce();
    await waitFor(() => expect(favorite).toBeEnabled());
    expect(getRecentGames()).toEqual([]);
    expect(getFavoriteGames()).toEqual([]);
    expect(favorite).toHaveAttribute('aria-pressed', 'false');
  });

  it('reports failed Nearby reset and preserves the other games and settings', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    const onResetNearby = vi.fn(async () => {
      throw new Error('Nearby store could not be erased');
    });
    renderSettings(
      { onResetNearby },
      { ...settingsSchema.defaultValue(), theme: 'dark', sound: false },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reset Local Data' }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Could not delete local data. Please try again.',
    );
    expect(onResetNearby).toHaveBeenCalledOnce();
    expect(clearLocalData).not.toHaveBeenCalled();
    expect(getRecentGames()).toEqual(['sudoku']);
    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(screen.getByRole('radio', { name: 'Dark' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: 'Sound' })).toHaveAttribute('aria-checked', 'false');
    const favorite = within(screen.getByRole('region', { name: 'Favorites' })).getByRole('button', {
      name: 'Sudoku',
    });
    expect(favorite).toHaveAttribute('aria-pressed', 'true');
    expect(favorite).toBeEnabled();
  });
});

/**
 * Pinning without the gesture (issue #109). The collection home offers a long
 * press and a right-click, which are quicker and which a keyboard cannot
 * perform — so this list is the route that has to work, and these pin down
 * that it does: every game present, both directions, and reachable by keyboard
 * alone.
 */
describe('favorites', () => {
  it('lists every game, none of them pinned on a fresh install', async () => {
    await initFavoriteGames(createMemoryKV());
    renderSettings();

    const picker = screen.getByRole('region', { name: 'Favorites' });
    const picks = within(picker).getAllByRole('button');
    // What this build offers (app/gameChannel.ts): jsdom is the browser, so
    // the beta titles are here and the ones in development are not.
    expect(picks.map((button) => button.textContent)).toEqual(
      GAMES.filter((game) => game.channel !== 'in-development').map((game) => game.title),
    );
    expect(picks.every((button) => button.getAttribute('aria-pressed') === 'false')).toBe(true);
  });

  /**
   * The iOS app leaves two titles out (app/iosWithheldGames.ts), so its
   * picker has no row for them — a row would be a door the collection does
   * not have. Android lists them with the rest.
   */
  it('has no row in the iOS app for a title it leaves out', async () => {
    await initFavoriteGames(createMemoryKV());
    const titles = () =>
      within(screen.getByRole('region', { name: 'Favorites' }))
        .getAllByRole('button')
        .map((button) => button.textContent);
    const released = GAMES.filter((game) => !game.channel);

    capacitorMock.platform = 'ios';
    const ios = renderSettings();
    expect(titles()).not.toContain('Blackjack');
    expect(titles()).not.toContain('Texas Hold’em');
    expect(titles()).toEqual(
      released.filter((game) => game.unavailableOn !== 'ios').map((game) => game.title),
    );
    ios.unmount();

    capacitorMock.platform = 'android';
    renderSettings();
    expect(titles()).toContain('Blackjack');
    expect(titles()).toContain('Texas Hold’em');
    expect(titles()).toEqual(released.map((game) => game.title));
  });

  it('pins and unpins the game its row names', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderSettings();

    const picker = screen.getByRole('region', { name: 'Favorites' });
    const sudoku = within(picker).getByRole('button', { name: 'Sudoku' });

    await user.click(sudoku);
    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(sudoku).toHaveAttribute('aria-pressed', 'true');

    await user.click(sudoku);
    expect(getFavoriteGames()).toEqual([]);
    expect(sudoku).toHaveAttribute('aria-pressed', 'false');
  });

  it('can be worked from the keyboard alone', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderSettings();

    const picker = screen.getByRole('region', { name: 'Favorites' });
    within(picker).getByRole('button', { name: 'Hearts' }).focus();
    await user.keyboard('{Enter}');

    expect(getFavoriteGames()).toEqual(['hearts']);
  });

  it('shows what is already pinned when the screen opens', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('nonogram');
    renderSettings();

    const picker = screen.getByRole('region', { name: 'Favorites' });
    expect(within(picker).getByRole('button', { name: 'Nonogram' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('is emptied by "Reset Local Data", in storage and on screen', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');

    const user = userEvent.setup();
    renderSettings();
    await user.click(screen.getByRole('button', { name: /Reset Local Data/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(clearLocalData).toHaveBeenCalled());
    const [keys] = vi.mocked(clearLocalData).mock.calls[0] ?? [[]];
    expect(keys).toContain(STORAGE_KEYS.favorites);
    await waitFor(() => expect(getFavoriteGames()).toEqual([]));
    const picker = screen.getByRole('region', { name: 'Favorites' });
    expect(within(picker).getByRole('button', { name: 'Sudoku' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });
});

/**
 * The picker writes to a record "Reset Local Data" is in the middle of
 * deleting. A star tapped in that window would write this screen's stale copy
 * of the shelf back to storage, and the delete would have run while the data
 * survived it.
 */
describe('favorites during a reset', () => {
  it('cannot be touched while the delete is in flight', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');

    let finishDelete = () => undefined as void;
    vi.mocked(clearLocalData).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishDelete = () => resolve())),
    );

    const user = userEvent.setup();
    renderSettings();
    const picker = screen.getByRole('region', { name: 'Favorites' });
    await user.click(screen.getByRole('button', { name: /Reset Local Data/ }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    await waitFor(() =>
      expect(within(picker).getByRole('button', { name: 'Sudoku' })).toBeDisabled(),
    );
    // And the delete really is still in flight — otherwise this pins nothing.
    expect(getFavoriteGames()).toEqual(['sudoku']);

    finishDelete();
    await waitFor(() =>
      expect(within(picker).getByRole('button', { name: 'Sudoku' })).toBeEnabled(),
    );
    await waitFor(() => expect(getFavoriteGames()).toEqual([]));
  });
});
