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
import { INTERNAL_BUILD, PREVIEW_GAMES } from '../../app/internalGames';
import { GAMES } from '../../app/registry';
import {
  getRecentGames,
  initRecentGames,
  recordGameOpened,
  resetRecentGamesForTesting,
} from '../../app/recentGames';
import {
  initAdRemoval,
  setAdRemovalStore,
  isAdRemovalPurchased,
  resetAdRemovalForTesting,
} from '../../monetization/adRemoval';
import { setOnlineForTesting } from '../../services/network';
import { setWebAdsConfigForTesting } from '../../services/ads/web/config';
import { SettingsProvider } from '../../state/SettingsContext';
import {
  createMemoryKV,
  preferencesKV,
  preferencesKVWithReadStatus,
  type KVStore,
} from '../../storage/kv';
import { settingsSchema, STORAGE_KEYS } from '../../storage/schemas';
import { clearLocalData } from '../../storage/repo';
import { SettingsScreen, type SettingsScreenProps } from './SettingsScreen';

function renderSettings(
  props: Partial<SettingsScreenProps> = {},
  initialSettings = settingsSchema.defaultValue(),
  initialReadable = true,
) {
  return render(
    <SettingsProvider initialSettings={initialSettings} initialReadable={initialReadable}>
      <SettingsScreen onBack={() => undefined} onOpenClub={() => undefined} {...props} />
    </SettingsProvider>,
  );
}

function openFavorites() {
  const toggle = screen.getByRole('button', { name: 'Favorites' });
  if (toggle.getAttribute('aria-expanded') === 'false') fireEvent.click(toggle);
  return screen.getByRole('region', { name: 'Favorites' });
}

beforeEach(() => {
  capacitorMock.platform = 'web';
  localStorage.clear();
  resetRecentGamesForTesting();
  resetFavoriteGamesForTesting();
  openExternalMock.mockClear();
  vi.mocked(clearLocalData).mockClear();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  setWebAdsConfigForTesting(null);
  setOnlineForTesting(true);
  resetAdRemovalForTesting();
});

it('keeps the sticky filter and focused controls below a wrapping header', () => {
  let resize!: () => void;
  const disconnect = vi.fn();
  const observed: Element[] = [];
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(update: () => void) {
        resize = update;
      }
      observe(element: Element) {
        observed.push(element);
      }
      disconnect = disconnect;
    },
  );
  try {
    const view = renderSettings();
    const bar = view.container.querySelector<HTMLElement>('.settings-screen > header')!;
    const root = bar.parentElement!;
    expect(observed).toContain(bar);
    const height = vi.spyOn(bar, 'offsetHeight', 'get');
    height.mockReturnValue(112);
    resize();
    expect(root.style.getPropertyValue('--settings-bar')).toBe('112px');
    height.mockReturnValue(56);
    resize();
    expect(root.style.getPropertyValue('--settings-bar')).toBe('56px');
    view.unmount();
    expect(disconnect).toHaveBeenCalledOnce();
  } finally {
    vi.unstubAllGlobals();
  }
});

it('keeps one native language selector with a wrapping label for its current choice', async () => {
  const user = userEvent.setup();
  renderSettings();
  const control = screen.getByRole('combobox', { name: 'Language' });
  const shown = () => control.parentElement?.querySelector('[aria-hidden="true"]');
  expect(shown()).toHaveTextContent('System');
  await user.selectOptions(control, 'ja');
  expect(shown()).toHaveTextContent('日本語');
  expect(control).toHaveAccessibleName('言語');
  expect(control).toHaveFocus();
  expect(screen.getAllByRole('combobox')).toEqual([control]);
});

it('can reload the original settings without making a change or overwriting them', async () => {
  const original = { ...settingsSchema.defaultValue(), sound: false };
  await preferencesKV.set(STORAGE_KEYS.settings, JSON.stringify(original));
  const write = vi.spyOn(Storage.prototype, 'setItem');
  const user = userEvent.setup();
  renderSettings({}, settingsSchema.defaultValue(), false);
  expect(screen.getByRole('status')).toHaveTextContent('Could not load these settings.');
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  expect(screen.getByRole('switch', { name: 'Sound' })).toHaveAttribute('aria-checked', 'false');
  expect(write).not.toHaveBeenCalled();
  expect(screen.getByRole('combobox')).toHaveFocus();
});

it.each([true, false])(
  'offers one read-only retry for missing favorites (other settings readable: %s)',
  async (readable) => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.favorites]: JSON.stringify({ schemaVersion: 1, ids: ['hearts'] }),
    });
    vi.spyOn(kv, 'get').mockRejectedValueOnce(new Error('locked'));
    const write = vi.spyOn(kv, 'set');
    await initFavoriteGames(kv);
    const user = userEvent.setup();
    renderSettings({}, settingsSchema.defaultValue(), readable);
    const notice = screen.getByRole('status');
    if (readable) expect(notice).toHaveTextContent('Favorites');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
    const heart = within(openFavorites()).getByRole('button', { name: 'Hearts' });
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(write).not.toHaveBeenCalled();
  },
);

it('does not take focus back when settings finish loading after the user moved on', async () => {
  let resolve!: (value: string | null) => void;
  const delayed = new Promise<string | null>((done) => {
    resolve = done;
  });
  const read = vi.spyOn(preferencesKVWithReadStatus, 'get').mockReturnValueOnce(delayed);
  const user = userEvent.setup();
  renderSettings({}, settingsSchema.defaultValue(), false);
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  expect(read).toHaveBeenCalledOnce();
  const back = screen.getByRole('button', { name: 'Back' });
  back.focus();
  resolve(null);
  await waitFor(() => expect(screen.queryByRole('status')).not.toBeInTheDocument());
  expect(back).toHaveFocus();
});

describe('when device storage is full', () => {
  it('keeps the chosen preference active and retries without making the user toggle it twice', async () => {
    const write = vi.spyOn(preferencesKV, 'set').mockResolvedValueOnce(undefined);
    const user = userEvent.setup();
    renderSettings();
    const sound = screen.getByRole('switch', { name: 'Sound' });
    await user.click(sound);
    const notice = await screen.findByRole('status');
    expect(notice).toHaveTextContent('Could not confirm this change was saved.');
    expect(sound).toHaveAttribute('aria-checked', 'false');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[0]).toEqual(write.mock.calls[1]);
    expect(sound).toHaveFocus();
  });

  it('keeps keyboard users in the picker if the failed choice has since been filtered out', async () => {
    const kv = createMemoryKV();
    await initFavoriteGames(kv);
    vi.spyOn(kv, 'set').mockRejectedValueOnce(new Error('quota'));
    const user = userEvent.setup();
    renderSettings();
    const picker = openFavorites();
    await user.click(within(picker).getByRole('button', { name: 'Hearts' }));
    const notice = await within(picker).findByRole('status');
    const field = within(picker).getByRole('searchbox');
    await user.type(field, 'sudoku');
    expect(within(picker).queryByRole('button', { name: 'Hearts' })).toBeNull();
    within(picker).getByRole('button', { name: 'Try again' }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    expect(field).toHaveFocus();
    expect(field).toHaveValue('sudoku');
  });

  it('can save a pin again without reversing it', async () => {
    const kv = createMemoryKV();
    await initFavoriteGames(kv);
    vi.spyOn(kv, 'set').mockRejectedValueOnce(new Error('quota'));
    const user = userEvent.setup();
    renderSettings();
    const picker = openFavorites();
    const pin = within(picker).getByRole('button', { name: 'Hearts' });
    await user.click(pin);
    const notice = await within(picker).findByRole('status');
    expect(pin).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(picker).getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(notice).not.toBeInTheDocument());
    expect(pin).toHaveFocus();
    expect(await kv.get(STORAGE_KEYS.favorites)).toContain('hearts');
  });
});

it('takes Escape one layer at a time, and releases it on exit', async () => {
  const onBack = vi.fn();
  const user = userEvent.setup();
  const { unmount } = renderSettings({ onBack });
  const heading = screen.getByRole('banner', { name: 'Settings' });
  expect(heading).toHaveFocus();
  await user.tab();
  expect(screen.getByRole('button', { name: 'Back' })).toHaveFocus();
  fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Escape' });
  fireEvent.keyDown(heading, { key: 'Escape', isComposing: true });
  fireEvent.keyDown(heading, { key: 'Escape', ctrlKey: true });
  fireEvent.keyDown(heading, { key: 'Escape', repeat: true });
  openFavorites();
  await user.keyboard('{Escape}');
  expect(screen.queryByRole('searchbox')).toBeNull();
  expect(onBack).not.toHaveBeenCalled();
  await user.keyboard('{Escape}');
  expect(onBack).toHaveBeenCalledTimes(1);
  unmount();
  await user.keyboard('{Escape}');
  expect(onBack).toHaveBeenCalledTimes(1);
});

describe('ads and support section', () => {
  async function offerSupport(owned = false) {
    await initAdRemoval(createMemoryKV());
    const store = {
      isAvailable: () => true,
      ownership: vi.fn(async () => (owned ? ('owned' as const) : ('unowned' as const))),
      getPrice: vi.fn(async (): Promise<string | null> => '¥650'),
      purchase: vi.fn(async () => true),
      restore: vi.fn(async () => owned),
    };
    setAdRemovalStore(store);
    return store;
  }

  it.each(['ios', 'android'] as const)(
    'requires an explicit confirmation of the store price on %s',
    async (platform) => {
      capacitorMock.platform = platform;
      const store = await offerSupport();
      renderSettings();
      const support = await screen.findByRole('button', { name: 'Support SimpleGames ¥650' });
      fireEvent.click(support);
      const modal = screen.getByRole('alertdialog');
      expect(modal).toHaveTextContent('one-time payment of ¥650');
      expect(store.purchase).not.toHaveBeenCalled();
      expect(isAdRemovalPurchased()).toBe(false);
      fireEvent.click(within(modal).getByRole('button', { name: 'Cancel' }));
      expect(screen.queryByRole('alertdialog')).toBeNull();
      expect(store.purchase).not.toHaveBeenCalled();
      fireEvent.click(support);
      const buy = within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Buy for ¥650',
      });
      fireEvent.click(buy);
      fireEvent.click(buy);
      expect(await screen.findByText(/Banner ads are removed/)).toBeVisible();
      expect(store.purchase).toHaveBeenCalledTimes(1);
      expect(store.restore).not.toHaveBeenCalled();
    },
  );

  it('offers an explicit restore for an existing iOS purchase with a missing local cache', async () => {
    capacitorMock.platform = 'ios';
    const store = await offerSupport(true);
    renderSettings();
    expect(await screen.findByText(/already owns banner removal/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Support SimpleGames/ })).toBeNull();
    expect(store.getPrice).not.toHaveBeenCalled();
    expect(store.restore).not.toHaveBeenCalled();
    expect(isAdRemovalPurchased()).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Restore Purchase' }));
    expect(await screen.findByText(/Banner ads are removed/)).toBeVisible();
    expect(store.purchase).not.toHaveBeenCalled();
    expect(store.restore).toHaveBeenCalledOnce();
  });

  it('offers retry without a price, and no false success after cancel or failed restore', async () => {
    capacitorMock.platform = 'ios';
    const store = await offerSupport();
    store.getPrice.mockResolvedValueOnce(null);
    store.purchase.mockResolvedValueOnce(false);
    renderSettings();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(screen.queryByRole('button', { name: /Support SimpleGames/ })).toBeNull();
    fireEvent.click(retry);
    fireEvent.click(await screen.findByRole('button', { name: 'Support SimpleGames ¥650' }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Buy for ¥650' }),
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Restore Purchase' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Restore Purchase' }));
    expect(await screen.findByText(/Could not restore a previous purchase/)).toBeVisible();
    expect(isAdRemovalPurchased()).toBe(false);
    expect(screen.queryByText(/Banner ads are removed/)).toBeNull();
  });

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
  it('quietly marks only external links unavailable, then re-enables them without opening any', async () => {
    const user = userEvent.setup();
    renderSettings();
    const privacy = screen.getByRole('button', { name: 'Privacy Policy' });
    const sound = screen.getByRole('switch', { name: 'Sound' });
    const community = screen.getByRole('button', { name: /Reddit/ });
    privacy.focus();
    act(() => setOnlineForTesting(false));
    expect(community).toHaveAttribute('aria-disabled', 'true');
    expect(privacy).toHaveFocus();
    expect(privacy).toHaveAttribute('aria-disabled', 'true');
    expect(privacy).toHaveAccessibleDescription('Links need internet access');
    expect(screen.getByRole('button', { name: 'Terms of Use' })).toHaveAttribute('tabindex', '-1');
    expect(sound).toBeEnabled();
    expect(screen.queryByRole('alert')).toBeNull();
    await user.keyboard('{Enter}');
    await user.click(privacy);
    await user.click(community);
    // Reconnecting under a finger must not turn the end of an offline
    // tap into an unexpected handoff to the browser.
    fireEvent.pointerDown(privacy);
    act(() => setOnlineForTesting(true));
    fireEvent.pointerUp(privacy);
    fireEvent.click(privacy, { detail: 1 });
    expect(openExternalMock).not.toHaveBeenCalled();
    expect(privacy).not.toHaveAttribute('aria-disabled', 'true');
    expect(privacy.tabIndex).toBe(0);
    expect(screen.getByText('Links need internet access')).not.toBeVisible();
    await user.click(privacy);
    expect(openExternalMock).toHaveBeenCalledExactlyOnceWith(PRIVACY_URL);
  });

  it('opens the hosted pages rather than showing a copy', async () => {
    const user = userEvent.setup();
    renderSettings();

    await user.click(screen.getByRole('button', { name: 'Privacy Policy' }));
    expect(openExternalMock).toHaveBeenLastCalledWith(PRIVACY_URL);

    await user.click(screen.getByRole('button', { name: 'Terms of Use' }));
    expect(openExternalMock).toHaveBeenLastCalledWith(TERMS_URL);
    await user.click(screen.getByRole('button', { name: /Reddit/ }));
    expect(openExternalMock).toHaveBeenLastCalledWith('https://www.reddit.com/r/SimpleGamesApp/');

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
    const favorite = within(openFavorites()).getByRole('button', {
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
    const favorite = within(openFavorites()).getByRole('button', {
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
it('makes the theme control one tab stop and moves selection with the arrow keys', async () => {
  const user = userEvent.setup();
  renderSettings();
  const system = screen.getByRole('radio', { name: 'System' });
  const dark = screen.getByRole('radio', { name: 'Dark' });
  expect(system).toHaveAttribute('tabindex', '0');
  expect(dark).toHaveAttribute('tabindex', '-1');
  system.focus();
  await user.keyboard('{ArrowLeft}');
  expect(dark).toHaveFocus();
  expect(dark).toHaveAttribute('aria-checked', 'true');
  await user.keyboard('{ArrowRight}');
  expect(system).toHaveFocus();
  expect(system).toHaveAttribute('aria-checked', 'true');
  await user.tab();
  expect(screen.getByRole('switch', { name: 'Sound' })).toHaveFocus();
});

describe('favorites', () => {
  it('finds a Japanese heading and lets Enter focus the matching title without pinning it', () => {
    renderSettings({}, { ...settingsSchema.defaultValue(), language: 'ja' });
    fireEvent.click(screen.getByRole('button', { name: 'お気に入り' }));
    const field = screen.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'ナンプレ' } });
    const pick = screen.getByRole('button', { name: 'Sudoku' });
    expect(screen.queryByRole('button', { name: 'Sudoku 6×6' })).toBeNull();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(pick).toHaveFocus();
    expect(pick).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the filter and the first pin above the keyboard without pulling back a scrolled list', () => {
    const viewport = Object.assign(new EventTarget(), { height: 640, scale: 1, offsetTop: 0 });
    vi.stubGlobal('visualViewport', viewport);
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      renderSettings();
      const region = openFavorites();
      const field = within(region).getByRole('searchbox');
      const row = region.querySelector('.favorite-pick')!;
      const button = screen.getByRole('button', { name: 'Favorites' });
      const rect = (top: number, height: number) => new DOMRect(0, top, 280, height);
      const position = vi.spyOn(region, 'getBoundingClientRect').mockReturnValue(rect(460, 2000));
      vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(rect(404, 56));
      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(rect(524, 48));
      region.scrollIntoView = vi.fn();
      button.scrollIntoView = vi.fn();
      const resize = (height: number) => {
        viewport.height = height;
        viewport.dispatchEvent(new Event('resize'));
        vi.advanceTimersToNextFrame();
      };
      field.focus();
      resize(303);
      expect(button.scrollIntoView).toHaveBeenCalledOnce();
      expect(field).toHaveFocus();
      resize(140);
      expect(region.scrollIntoView).toHaveBeenCalledOnce();
      viewport.scale = 1.5;
      resize(112);
      viewport.scale = 1;
      position.mockReturnValue(rect(-512, 2000));
      resize(120);
      position.mockReturnValue(rect(460, 2000));
      field.blur();
      resize(120);
      expect(region.scrollIntoView).toHaveBeenCalledOnce();
      expect(button.scrollIntoView).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('reveals the first row again when the settings header returns after typing', () => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame'] });
    try {
      renderSettings();
      const region = openFavorites();
      const field = within(region).getByRole('searchbox');
      const toggle = screen.getByRole('button', { name: 'Favorites' });
      toggle.style.scrollMarginTop = '48px';
      vi.spyOn(region, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 600, 200));
      vi.spyOn(toggle, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -48, 600, 48));
      region.scrollIntoView = vi.fn();
      field.focus();
      window.dispatchEvent(new Event('resize'));
      vi.advanceTimersToNextFrame();
      expect(region.scrollIntoView).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the picker off the path to other settings until asked, and forgets the filter on collapse', async () => {
    const user = userEvent.setup();
    renderSettings();
    const toggle = screen.getByRole('button', { name: 'Favorites' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('region', { name: 'Favorites' })).toBeNull();
    expect(document.querySelector('.favorite-pick')).toBeNull();
    toggle.focus();
    await user.keyboard('{Enter}');
    const field = screen.getByRole('searchbox');
    expect(field).toHaveFocus();
    await user.keyboard('６ｘ６{Enter}');
    const match = screen.getByRole('button', { name: 'Sudoku 6×6' });
    expect(match).toHaveFocus();
    expect(match).toHaveAttribute('aria-pressed', 'false');
    expect(screen.queryByRole('button', { name: 'Sudoku' })).toBeNull();
    await user.keyboard('{Enter}');
    expect(match).toHaveAttribute('aria-pressed', 'true');
    await user.keyboard('{Escape}');
    expect(toggle).toHaveFocus();
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('searchbox')).toBeNull();
    await user.click(toggle);
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByRole('searchbox')).not.toHaveFocus();
    expect(screen.getByRole('button', { name: 'Sudoku 6×6' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('moves from the filter across the choices without toggling any favorite', async () => {
    await initFavoriteGames(createMemoryKV());
    renderSettings();
    const picker = openFavorites();
    const field = within(picker).getByRole('searchbox');
    const choices = within(picker).getAllByRole('button', { pressed: false });
    field.focus();
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    expect(choices[0]).toHaveFocus();
    fireEvent.keyDown(choices[0]!, { key: 'End' });
    expect(choices[choices.length - 1]).toHaveFocus();
    fireEvent.keyDown(choices[choices.length - 1]!, { key: '/' });
    expect(field).toHaveFocus();
    expect(within(picker).queryByRole('button', { pressed: true })).toBeNull();
  });

  it('lists every game, none of them pinned on a fresh install', async () => {
    await initFavoriteGames(createMemoryKV());
    renderSettings();

    const picker = openFavorites();
    const picks = within(picker).getAllByRole('button', { pressed: false });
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
      within(openFavorites())
        .getAllByRole('button', { pressed: false })
        .map((button) => button.textContent);
    const nativeTitles = GAMES.filter(
      (game) =>
        !game.channel ||
        (game.channel === 'web-beta' && INTERNAL_BUILD && PREVIEW_GAMES.includes(game.id)),
    );
    expect(nativeTitles).toHaveLength(85);

    capacitorMock.platform = 'ios';
    const ios = renderSettings();
    expect(titles()).not.toContain('Blackjack');
    expect(titles()).not.toContain('Texas Hold’em');
    expect(titles()).toEqual(
      nativeTitles.filter((game) => game.unavailableOn !== 'ios').map((game) => game.title),
    );
    ios.unmount();

    capacitorMock.platform = 'android';
    renderSettings();
    expect(titles()).toContain('Blackjack');
    expect(titles()).toContain('Texas Hold’em');
    expect(titles()).toEqual(nativeTitles.map((game) => game.title));
  });

  it('can return to the rest of Settings beside the sticky filter, without exiting', async () => {
    const user = userEvent.setup();
    const onBack = vi.fn();
    renderSettings({ onBack });
    const picker = openFavorites();
    await user.type(within(picker).getByRole('searchbox'), 'hearts');
    await user.click(within(picker).getByRole('button', { name: 'Close' }));
    expect(screen.getByRole('button', { name: 'Favorites' })).toHaveFocus();
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(onBack).not.toHaveBeenCalled();
  });

  it('pins and unpins the game its row names', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderSettings();

    const picker = openFavorites();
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

    const picker = openFavorites();
    within(picker).getByRole('button', { name: 'Hearts' }).focus();
    await user.keyboard('{Enter}');

    expect(getFavoriteGames()).toEqual(['hearts']);
  });

  it('shows what is already pinned when the screen opens', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('nonogram');
    renderSettings();

    const picker = openFavorites();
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
    const picker = openFavorites();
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
  it('keeps the user in Settings while deleting and reports failures next to Reset', async () => {
    let fail!: (error: Error) => void;
    vi.mocked(clearLocalData).mockImplementationOnce(
      () =>
        new Promise<void>((_, reject) => {
          fail = reject;
        }),
    );
    const user = userEvent.setup();
    const onBack = vi.fn();
    const onOpenClub = vi.fn();
    renderSettings({ onBack, onOpenClub });
    const reset = screen.getByRole('button', { name: 'Reset Local Data' });
    await user.click(reset);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(screen.getByRole('switch', { name: 'Sound' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Club House' }));
    await user.click(screen.getByRole('button', { name: 'Back' }));
    await user.keyboard('{Escape}');
    expect(onOpenClub).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
    await act(async () => fail(new Error('could not verify')));
    const status = await screen.findByRole('status');
    expect(status).toHaveTextContent('Could not delete local data');
    expect(reset.parentElement).toContainElement(status);
    expect(reset).toBeEnabled();
    expect(reset).toHaveFocus();
  });

  describe('contributed game settings', () => {
    it('persists both board options independently and keeps legacy match settings', async () => {
      const koi = { schemaVersion: 1, config: { rounds: 12 } };
      const go = { schemaVersion: 1, config: { side: -1, difficulty: 'hard' } };
      await preferencesKV.set('ko.prefs', JSON.stringify(koi));
      await preferencesKV.set('g9.prefs', JSON.stringify(go));
      const user = userEvent.setup();
      const view = renderSettings();
      const open = async () => {
        await user.click(screen.getByRole('button', { name: 'Game settings' }));
        return {
          months: await screen.findByRole('switch', { name: 'Show month numbers on cards' }),
          territory: await screen.findByRole('switch', { name: 'Show territory during play' }),
        };
      };
      const { months, territory } = await open();
      expect(months).toBeChecked();
      expect(territory).toBeChecked();
      await user.click(months);
      expect(months).not.toBeChecked();
      expect(territory).toBeChecked();
      expect(await GAMES.find(({ id }) => id === 'koi-koi')!.loadBoardHints!()).toBe(false);
      expect(await GAMES.find(({ id }) => id === 'go-9x9')!.loadBoardHints!()).toBe(true);
      await user.click(territory);
      view.unmount();
      renderSettings();
      const next = await open();
      expect(next.months).not.toBeChecked();
      expect(next.territory).not.toBeChecked();
      await user.click(next.territory);
      await waitFor(async () => {
        expect(JSON.parse((await preferencesKV.get('ko.prefs'))!)).toEqual({
          ...koi,
          showMonthNumbers: false,
        });
        expect(JSON.parse((await preferencesKV.get('g9.prefs'))!)).toEqual({
          ...go,
          showTerritory: true,
        });
      });
      expect(await preferencesKV.get(STORAGE_KEYS.settings)).toBeNull();
    });

    it('offers a retry for a refused display change without losing the game options', async () => {
      const stored = { schemaVersion: 1, config: { rounds: 6 } };
      await preferencesKV.set('ko.prefs', JSON.stringify(stored));
      const user = userEvent.setup();
      renderSettings();
      await user.click(screen.getByRole('button', { name: 'Game settings' }));
      const section = within(await screen.findByRole('region', { name: 'Hanafuda Koi-Koi' }));
      const control = section.getByRole('switch');
      vi.spyOn(preferencesKV, 'set').mockResolvedValueOnce();
      await user.click(control);
      expect(await section.findByRole('alert')).toHaveTextContent('Could not confirm');
      expect(JSON.parse((await preferencesKV.get('ko.prefs'))!)).toEqual(stored);
      await user.click(section.getByRole('button', { name: 'Try again' }));
      await waitFor(async () => {
        expect(JSON.parse((await preferencesKV.get('ko.prefs'))!)).toEqual({
          ...stored,
          showMonthNumbers: false,
        });
      });
      expect(section.queryByRole('alert')).toBeNull();
      expect(control).not.toBeChecked();
    });

    it('loads only on request, isolates failures, and retries the affected section', async () => {
      const contributor = GAMES.find((game) => game.id === 'sudoku')!;
      const load = vi
        .spyOn(contributor, 'loadSettingsSection')
        .mockRejectedValueOnce(new Error('offline'));
      const onBack = vi.fn();
      const user = userEvent.setup();
      try {
        renderSettings({ onBack });
        const row = screen.getByRole('button', { name: 'Game settings' });
        expect(load).not.toHaveBeenCalled();
        expect(row).toHaveAttribute('aria-expanded', 'false');
        await user.click(row);
        const retry = await screen.findByRole('button', { name: /Sudoku.*Try again/ });
        expect(load).toHaveBeenCalledOnce();
        expect(await screen.findByRole('region', { name: 'Kakuro' })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Reset Local Data' })).toBeEnabled();
        await user.click(retry);
        const sudoku = await screen.findByRole('region', { name: 'Sudoku' });
        expect(load).toHaveBeenCalledTimes(2);
        expect(load).toHaveBeenNthCalledWith(1, false);
        expect(load).toHaveBeenLastCalledWith(true);
        await user.click(within(sudoku).getByRole('switch'));
        await user.keyboard('{Escape}');
        expect(row).toHaveAttribute('aria-expanded', 'false');
        expect(row).toHaveFocus();
        expect(onBack).not.toHaveBeenCalled();
        await user.keyboard('{Escape}');
        expect(onBack).toHaveBeenCalledOnce();
      } finally {
        load.mockRestore();
      }
    });

    it('re-reads the visible controls after a reset', async () => {
      localStorage.clear();
      const user = userEvent.setup();
      renderSettings();
      await user.click(screen.getByRole('button', { name: 'Game settings' }));
      const sudoku = await screen.findByRole('region', { name: 'Sudoku' });
      const control = within(sudoku).getByRole('switch');
      await user.click(control);
      expect(control).toHaveAttribute('aria-checked', 'false');
      await user.click(screen.getByRole('button', { name: 'Reset Local Data' }));
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      expect(await screen.findByRole('status')).toHaveTextContent('Local data deleted.');
      const next = await screen.findByRole('region', { name: 'Sudoku' });
      expect(within(next).getByRole('switch')).toHaveAttribute('aria-checked', 'true');
    });
  });

  it('cannot be touched while the delete is in flight', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');

    let finishDelete = () => undefined as void;
    vi.mocked(clearLocalData).mockImplementationOnce(
      () => new Promise<void>((resolve) => (finishDelete = () => resolve())),
    );

    const user = userEvent.setup();
    renderSettings();
    const picker = openFavorites();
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
