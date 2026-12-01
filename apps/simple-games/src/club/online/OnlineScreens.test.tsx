import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import type { ClubConnection } from '@/storage/schemas';
import {
  OnlineBalance,
  OnlineClubScreen,
  OnlineDeletionSupport,
  type OnlineRoomRead,
} from './OnlineScreens';
import type { OnlineModel } from './useOnline';
import type { OnlineClient, OnlineDeletionRequest } from './api';

const fixtures = vi.hoisted(() => ({ search: vi.fn(), platform: 'ios', native: true }));
vi.mock('@/app/nearbyGate', () => ({ searchOnlineListings: fixtures.search }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => fixtures.native, getPlatform: () => fixtures.platform },
  registerPlugin: () => ({}),
}));
vi.mock('@/services/ads/rewarded', () => ({
  showRewardedAd: vi.fn(),
  rewardedAdsAvailable: () => true,
}));
vi.mock('@/state/SettingsContext', async () => {
  const { translate } = await import('@/i18n');
  return {
    useSettings: () => ({
      locale: 'en',
      settings: {},
      t: (key: Parameters<typeof translate>[1], vars?: Parameters<typeof translate>[2]) =>
        translate('en', key, vars),
    }),
  };
});
const connection: ClubConnection = {
  endpoint: 'https://club.example.com',
  clubId: 'local',
  clubName: 'Family',
  memberId: 'member',
  memberToken: 'member-secret',
  nickname: 'Sam',
  role: 'member',
  joinedAt: '2026-12-01',
};
const onlineSession = {
  membership: {
    clubId: 'scoped-family',
    memberId: 'member',
    nickname: 'Sam',
    allowedGameIds: null,
  },
  rating: { value: 1032, games: 2 },
};
const credentials = {
  clubId: 'scoped-family',
  memberId: 'member',
  accessToken: 'scoped-secret',
  expires: Date.now() + 300000,
};
const listing = {
  id: 'one',
  game: 'reversi',
  protocol: 1,
  capacity: 2,
  humans: 1,
  chatEnabled: true,
  hostKey: 'opaque-key',
  expires: Date.now() + 300000,
};
function model(): OnlineModel {
  return {
    client: {
      session: vi.fn(async () => onlineSession),
      credentials: vi.fn(async () => credentials),
      rankings: vi.fn(async () => ({
        v: 1,
        clubId: 'scoped-family',
        entries: [],
        me: { memberId: 'member', rating: 1032, games: 2, rank: null },
      })),
      launch: vi.fn(async (_connection, gameId, initialListing) => ({
        ...credentials,
        id: 'launch',
        onlineDisclosureAccepted: true,
        clubName: 'Family',
        displayName: 'Sam',
        gameId,
        initialListing,
        api: {},
      })),
    } as unknown as OnlineClient,
    account: {
      id: 'account',
      balance: 3,
      day: '2026-12-01',
      timeZone: 'Asia/Tokyo',
      serverTime: Date.now(),
    },
    consent: true,
    busy: false,
    rewardBusy: false,
    activeSession: false,
    notice: null,
    refresh: vi.fn(async () => {}),
    accept: vi.fn(async () => {}),
    watch: vi.fn(async () => {}),
  };
}
beforeEach(() => {
  fixtures.search.mockReset().mockResolvedValue([]);
  fixtures.platform = 'ios';
  fixtures.native = true;
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('online deletion support code', () => {
  it('does not expose code issuance on the web', () => {
    fixtures.native = false;
    const state = model();
    state.client.createDeletionRequest = vi.fn();
    render(<OnlineDeletionSupport model={state} />);
    expect(screen.queryByText('Online data deletion')).not.toBeInTheDocument();
    expect(state.client.createDeletionRequest).not.toHaveBeenCalled();
  });
  it('requires an explicit action, prevents double issuance and copies only the code', async () => {
    const state = model();
    const requestCode = 'ab'.repeat(32);
    const now = Date.now();
    let finish!: (value: { v: 1; requestCode: string; expires: number }) => void;
    state.client.serverNow = () => now;
    state.client.createDeletionRequest = vi.fn(
      () =>
        new Promise<OnlineDeletionRequest>((resolve) => {
          finish = resolve;
        }),
    );
    const copy = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText: copy } });
    render(<OnlineDeletionSupport model={state} />);
    expect(state.client.createDeletionRequest).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Online data deletion'));
    const create = screen.getByRole('button', { name: 'Create a deletion request code' });
    fireEvent.click(create);
    fireEvent.click(create);
    expect(state.client.createDeletionRequest).toHaveBeenCalledTimes(1);
    await act(async () => finish({ v: 1, requestCode, expires: now + 86400000 }));
    expect(screen.getByRole('textbox')).toHaveValue(requestCode);
    expect(screen.getByText(/Creating it deletes nothing/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    await screen.findByRole('status');
    expect(copy).toHaveBeenCalledExactlyOnceWith(requestCode);
  });
  it.each(['activeSession', 'rewardBusy', 'busy'] as const)('refuses issuance while %s', (key) => {
    const state = model();
    state[key] = true;
    state.client.createDeletionRequest = vi.fn();
    render(<OnlineDeletionSupport model={state} />);
    fireEvent.click(screen.getByText('Online data deletion'));
    const create = screen.getByRole('button', { name: 'Create a deletion request code' });
    expect(create).toBeDisabled();
    fireEvent.click(create);
    expect(state.client.createDeletionRequest).not.toHaveBeenCalled();
  });
  it('clears a previous code before reissuing and keeps failure retryable', async () => {
    const state = model();
    state.client.serverNow = () => Date.now();
    state.client.createDeletionRequest = vi
      .fn()
      .mockResolvedValueOnce({ v: 1, requestCode: 'ab'.repeat(32), expires: Date.now() + 60000 })
      .mockRejectedValueOnce(new Error('unreachable'));
    render(<OnlineDeletionSupport model={state} />);
    fireEvent.click(screen.getByText('Online data deletion'));
    const create = screen.getByRole('button', { name: 'Create a deletion request code' });
    fireEvent.click(create);
    await screen.findByRole('textbox');
    fireEvent.click(create);
    await screen.findByRole('alert');
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(create).toBeEnabled();
  });
  it('disables copying when the server-based expiry is reached', async () => {
    const state = model();
    let now = Date.now();
    state.client.serverNow = () => now;
    state.client.createDeletionRequest = vi.fn(async (): Promise<OnlineDeletionRequest> => ({
      v: 1,
      requestCode: 'ab'.repeat(32),
      expires: now + 1000,
    }));
    vi.useFakeTimers();
    render(<OnlineDeletionSupport model={state} />);
    fireEvent.click(screen.getByText('Online data deletion'));
    fireEvent.click(screen.getByRole('button', { name: 'Create a deletion request code' }));
    await act(async () => {});
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeEnabled();
    now += 1000;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeDisabled();
  });
  it('does not display a late code after the screen is closed', async () => {
    const state = model();
    let finish!: (value: { v: 1; requestCode: string; expires: number }) => void;
    state.client.createDeletionRequest = vi.fn(
      () =>
        new Promise<OnlineDeletionRequest>((resolve) => {
          finish = resolve;
        }),
    );
    const { unmount } = render(<OnlineDeletionSupport model={state} />);
    fireEvent.click(screen.getByText('Online data deletion'));
    fireEvent.click(screen.getByRole('button', { name: 'Create a deletion request code' }));
    unmount();
    await act(async () =>
      finish({ v: 1, requestCode: 'ab'.repeat(32), expires: Date.now() + 60000 }),
    );
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

describe('Club shared credits and member matching', () => {
  it('keeps the ad action next to the shared balance even above the daily floor', () => {
    const state = model();
    state.account!.balance = 8;
    render(<OnlineBalance model={state} />);
    expect(screen.getByText('8 matches')).toBeInTheDocument();
    expect(screen.getByText('Shared across all Clubs')).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Watch an ad to add 5 matches' }));
    expect(state.watch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/brings the balance up to 3/)).not.toBeVisible();
    expect(screen.getByText(/Online play has server costs/)).not.toBeVisible();
    expect(screen.getByText('Online data deletion')).not.toBeVisible();
    fireEvent.click(screen.getByText('How to Play'));
    expect(screen.getByText('Shared across all Clubs')).toBeVisible();
    expect(screen.getByText(/brings the balance up to 3/)).toBeVisible();
    expect(screen.getByText(/Online play has server costs/)).toBeVisible();
    expect(screen.getByText('Online data deletion')).toBeVisible();
    expect(screen.getByText(/Creating it deletes nothing/)).not.toBeVisible();
    fireEvent.click(screen.getByText('Online data deletion'));
    expect(screen.getByText(/Creating it deletes nothing/)).toBeVisible();
  });
  it('keeps a failed balance retry visible without opening help', () => {
    const state = model();
    state.account = null;
    state.notice = 'clubOnlineError';
    render(<OnlineBalance model={state} />);
    expect(screen.getByRole('button', { name: 'Watch an ad to add 5 matches' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('Could not connect.');
    const retry = screen.getByRole('button', { name: 'Refresh' });
    expect(retry).toBeVisible();
    fireEvent.click(retry);
    expect(state.refresh).toHaveBeenCalledTimes(1);
    expect(state.watch).not.toHaveBeenCalled();
  });
  it('keeps reward actions disabled while an online session is retained', () => {
    const state = model();
    state.activeSession = true;
    render(<OnlineBalance model={state} />);
    const ad = screen.getByRole('button', { name: 'Watch an ad to add 5 matches' });
    expect(ad).toBeDisabled();
    fireEvent.click(ad);
    expect(state.watch).not.toHaveBeenCalled();
  });
  it('shows one shared connection failure and retries both balance and membership', async () => {
    const state = model();
    state.account = null;
    state.notice = 'clubOnlineError';
    vi.mocked(state.client.session).mockRejectedValueOnce(new Error('offline'));
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    await waitFor(() => expect(screen.queryByText('Loading…')).not.toBeInTheDocument());
    expect(screen.getAllByText(/Could not connect/)).toHaveLength(1);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(state.client.session).toHaveBeenCalledTimes(2));
    expect(state.refresh).toHaveBeenCalledTimes(1);
  });
  it('never searches before consent, and entering online does not accept it silently', () => {
    const state = model();
    state.consent = false;
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    expect(state.client.session).not.toHaveBeenCalled();
    expect(fixtures.search).not.toHaveBeenCalled();
    expect(screen.getByText(/Cloudflare/)).toBeVisible();
    expect(screen.getByText(/harassment/)).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Enable online play' }));
    expect(state.accept).toHaveBeenCalledTimes(1);
  });
  it('waits for the account before asking for consent after a connection failure', () => {
    const state = model();
    state.account = null;
    state.consent = false;
    state.notice = 'clubOnlineError';
    const props = {
      connection,
      tab: 'play' as const,
      onTab: vi.fn(),
      onBack: vi.fn(),
      onPublic: vi.fn(),
      onSwitch: vi.fn(),
      onLaunch: vi.fn(),
    };
    const { rerender } = render(<OnlineClubScreen {...props} model={state} />);
    expect(screen.queryByText(/Online play uses a saved key/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Enable online play' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Refresh' })).toBeVisible();
    state.account = model().account;
    state.notice = null;
    rerender(<OnlineClubScreen {...props} model={state} />);
    expect(screen.getByText(/Online play uses a saved key/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Enable online play' })).toBeEnabled();
    expect(state.accept).not.toHaveBeenCalled();
    expect(state.client.session).not.toHaveBeenCalled();
  });
  it('preserves the game filter and opaque selected listing in the same Club', async () => {
    const state = model();
    const onLaunch = vi.fn();
    fixtures.search.mockResolvedValue([listing]);
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        game="reversi"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={onLaunch}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Find an opponent' })).toBeEnabled(),
    );
    await screen.findByRole('button', { name: /Join · Reversi/ });
    expect(fixtures.search).toHaveBeenCalledWith(credentials, 'reversi');
    fireEvent.click(screen.getByRole('button', { name: /Join · Reversi/ }));
    await waitFor(() =>
      expect(state.client.launch).toHaveBeenCalledWith(connection, 'reversi', listing),
    );
    expect(onLaunch).toHaveBeenCalledWith(
      expect.objectContaining({ clubId: 'scoped-family', initialListing: listing }),
    );
  });
  it('does not begin candidate discovery after the app backgrounds during member lookup', async () => {
    const state = model();
    let resume!: () => void;
    const pending = new Promise<void>((resolve) => {
      resume = resolve;
    });
    vi.mocked(state.client.session).mockImplementation(async () => {
      await pending;
      return onlineSession as never;
    });
    let visible = true;
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
      visible ? 'visible' : 'hidden',
    );
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    visible = false;
    await act(async () => {
      resume();
      await pending;
    });
    expect(fixtures.search).not.toHaveBeenCalled();
  });
  it('searches once on entry, keeps candidates on return, and searches a changed filter once', async () => {
    const state = model();
    const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
    const props = {
      connection,
      model: state,
      tab: 'play' as const,
      read,
      onTab: vi.fn(),
      onBack: vi.fn(),
      onPublic: vi.fn(),
      onSwitch: vi.fn(),
      onLaunch: vi.fn(),
    };
    fixtures.search.mockResolvedValue([
      listing,
      { ...listing, id: 'two' },
      { ...listing, id: 'three' },
      { ...listing, id: 'four' },
    ]);
    const first = render(<OnlineClubScreen {...props} />);
    await screen.findAllByRole('button', { name: /Join · Reversi/ });
    expect(screen.getAllByRole('button', { name: /Join · Reversi/ })).toHaveLength(3);
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    first.unmount();
    render(<OnlineClubScreen {...props} />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Find an opponent' })).toBeEnabled(),
    );
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('combobox')).toHaveValue('reversi');
    fixtures.search.mockResolvedValue([]);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'gomoku' } });
    await screen.findByText('No available rooms in this Club right now.');
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    expect(fixtures.search).toHaveBeenLastCalledWith(credentials, 'gomoku');
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
    await waitFor(() => expect(fixtures.search).toHaveBeenCalledTimes(3));
    expect(screen.getByRole('combobox')).toHaveValue('gomoku');
  });
  it('keeps a failed search and selected game on return until an explicit retry', async () => {
    const state = model();
    const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
    const props = {
      connection,
      model: state,
      tab: 'play' as const,
      read,
      onTab: vi.fn(),
      onBack: vi.fn(),
      onPublic: vi.fn(),
      onSwitch: vi.fn(),
      onLaunch: vi.fn(),
    };
    fixtures.search.mockRejectedValueOnce(new Error('offline'));
    const first = render(<OnlineClubScreen {...props} />);
    await screen.findByRole('alert');
    first.unmount();
    render(<OnlineClubScreen {...props} />);
    await screen.findByRole('alert');
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('combobox')).toHaveValue('reversi');
    fixtures.search.mockResolvedValue([]);
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
    await screen.findByText('No available rooms in this Club right now.');
    expect(fixtures.search).toHaveBeenCalledTimes(2);
  });
  it('offers an explicit public Club switch only after an empty search', async () => {
    const state = model();
    const onPublic = vi.fn();
    fixtures.search.mockResolvedValue([]);
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={onPublic}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Find an opponent' })).toBeEnabled(),
    );
    await screen.findByText('No available rooms in this Club right now.');
    expect(onPublic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Look in PixAppsClub' }));
    expect(onPublic).toHaveBeenCalledTimes(1);
  });
  it('hides games withheld on iOS and disables start when the shared balance is zero', async () => {
    const state = model();
    state.account!.balance = 0;
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        game="reversi"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    await screen.findByText('Your rating in this Club: 1032');
    expect(screen.queryByRole('option', { name: 'Blackjack' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recruit players' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Watch an ad to add 5 matches' })).toBeEnabled();
  });
  it('offers a working retry after membership lookup fails', async () => {
    const state = model();
    vi.mocked(state.client.session).mockRejectedValueOnce(new Error('offline'));
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    await screen.findByRole('alert');
    const buttons = screen.getAllByRole('button', { name: 'Refresh' });
    fireEvent.click(buttons[buttons.length - 1]!);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Find an opponent' })).toBeEnabled(),
    );
    expect(state.client.session).toHaveBeenCalledTimes(2);
  });
  it('does not start a game while a requested reward ad is being prepared', async () => {
    const state = model();
    state.rewardBusy = true;
    render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        game="reversi"
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={vi.fn()}
      />,
    );
    await screen.findByText('Your rating in this Club: 1032');
    expect(screen.getByRole('button', { name: 'Find an opponent' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Recruit players' })).toBeDisabled();
    expect(state.client.launch).not.toHaveBeenCalled();
  });
});
