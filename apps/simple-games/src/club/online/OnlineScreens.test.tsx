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

const fixtures = vi.hoisted(() => ({
  search: vi.fn(),
  addListener: vi.fn(),
  platform: 'ios',
  native: true,
  permission: vi.fn(),
}));
vi.mock('@capacitor/app', () => ({ App: { addListener: fixtures.addListener } }));
vi.mock('@/app/nearbyGate', async (original) => ({
  ...(await original<typeof import('@/app/nearbyGate')>()),
  searchOnlineListings: fixtures.search,
}));
vi.mock('@/nearby/notifications', () => ({
  matchNotificationsAvailable: () => fixtures.native,
  matchNotifications: { requestPermission: fixtures.permission },
}));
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
  chatEnabled: false,
  hostKey: 'opaque-key',
  expires: Date.now() + 300000,
};
function model(): OnlineModel {
  return {
    client: {
      serverNow: () => Date.now(),
      session: vi.fn(async () => onlineSession),
      credentials: vi.fn(async () => credentials),
      pushAvailable: vi.fn(async () => true),
      registerPush: vi.fn(async () => 'a'.repeat(32)),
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
        clubStoppedText: () => 'stopped',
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
  fixtures.addListener.mockReset().mockResolvedValue({ remove: vi.fn() });
  fixtures.search.mockReset().mockResolvedValue([]);
  fixtures.platform = 'ios';
  fixtures.native = true;
  fixtures.permission.mockReset().mockResolvedValue({
    permission: 'granted',
    pushAvailable: true,
    token: { provider: 'apns', value: 'b'.repeat(64), environment: 'production' },
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('online deletion support code', () => {
  it('selects the code for manual copy after a clipboard refusal without keeping old success', async () => {
    const state = model();
    state.client.createDeletionRequest = vi.fn(async () => ({
      v: 1 as const,
      requestCode: 'bc'.repeat(32),
      expires: Date.now() + 60000,
    }));
    const copy = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('clipboard unavailable'));
    vi.stubGlobal('navigator', { clipboard: { writeText: copy } });
    render(<OnlineDeletionSupport model={state} />);
    fireEvent.click(screen.getByText('Online data deletion'));
    fireEvent.click(screen.getByRole('button', { name: 'Create a deletion request code' }));
    const button = await screen.findByRole('button', { name: 'Copy code' });
    fireEvent.click(button);
    await screen.findByText('Code copied');
    fireEvent.click(button);
    await screen.findByText(/copy the code manually/i);
    expect(screen.queryByText('Code copied')).toBeNull();
    const field = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(field).toHaveFocus();
    expect(field.selectionEnd - field.selectionStart).toEqual(64);
    expect(state.client.createDeletionRequest).toHaveBeenCalledOnce();
  });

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
  function openOnline(state: OnlineModel, tab: 'play' | 'ranking', member = connection) {
    const props = {
      connection: member,
      model: state,
      tab,
      onTab: vi.fn(),
      onBack: vi.fn(),
      onPublic: vi.fn(),
      onSwitch: vi.fn(),
      onLaunch: vi.fn(),
    };
    render(<OnlineClubScreen {...props} />);
    return props;
  }
  it('shows a request failure on rankings before consent and permits an account-only retry', () => {
    const state = model();
    state.consent = false;
    state.account = null;
    state.notice = 'clubOnlineError';
    openOnline(state, 'ranking');
    expect(screen.getByRole('status')).toHaveTextContent('Could not connect');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    expect(state.refresh).toHaveBeenCalledTimes(1);
    expect(state.accept).not.toHaveBeenCalled();
    expect(state.client.session).not.toHaveBeenCalled();
    expect(state.client.rankings).not.toHaveBeenCalled();
    expect(screen.queryByText(/Watch an ad/)).toBeNull();
  });
  it('does not leave a blank rankings panel during account setup', () => {
    const state = model();
    state.consent = false;
    state.account = null;
    state.busy = true;
    openOnline(state, 'ranking');
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.getByRole('tabpanel')).toHaveAccessibleName(/Match rankings/);
  });
  it('uses the newest rating and the personal rank, even outside the returned top rows', async () => {
    const state = model();
    vi.mocked(state.client.rankings).mockResolvedValue({
      v: 1,
      clubId: 'scoped-family',
      entries: [{ memberId: 'other', nickname: 'Sam', rating: 1780, rank: 1, games: 4 }],
      me: { memberId: 'member', rating: 1217, games: 16, rank: 51 },
    });
    openOnline(state, 'ranking');
    await screen.findByText('Sam');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveTextContent('#51');
    expect(panel).toHaveTextContent('Your rating in this Club: 1217');
    expect(panel).not.toHaveTextContent('1032');
    expect(panel).not.toHaveTextContent('You ·');
    expect(screen.queryByRole('button', { name: /#51/ })).toBeNull();
    expect(screen.getByRole('tab', { selected: true })).toHaveAttribute('aria-controls', panel.id);
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }));
    await waitFor(() => expect(state.client.rankings).toHaveBeenCalledTimes(2));
    expect(fixtures.search).not.toHaveBeenCalled();
  });
  it('never suggests switching to the same Public Club after an empty search', async () => {
    const state = model();
    openOnline(state, 'play', { ...connection, endpoint: 'https://club.pixapps.ai' });
    await screen.findByText('No available rooms in this Club right now.');
    expect(screen.queryByRole('button', { name: 'Look in PixAppsClub' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Switch Club' })).toBeEnabled();
  });

  it('uses the server-confirmed daily floor and keeps the shared balance and reward action', () => {
    const state = model();
    state.account!.balance = 8;
    const { rerender } = render(<OnlineBalance model={state} />);
    fireEvent.click(screen.getByText('How to Play'));
    expect(screen.getByText(/brings the balance up to 3 if it is below 3/)).toBeVisible();

    state.account = { ...state.account!, dailyFloor: 5 };
    rerender(<OnlineBalance model={state} />);
    expect(screen.getByText(/brings the balance up to 5 if it is below 5/)).toBeVisible();
    expect(screen.queryByText(/brings the balance up to 3/)).not.toBeInTheDocument();
    expect(screen.getByText('8 matches')).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Watch an ad to add 5 matches' }));
    expect(state.watch).toHaveBeenCalledTimes(1);

    state.account = { ...state.account!, dailyFloor: 3 };
    rerender(<OnlineBalance model={state} />);
    expect(screen.getByText(/brings the balance up to 3 if it is below 3/)).toBeVisible();
  });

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
    expect(screen.queryByText(/Cloudflare/)).not.toBeInTheDocument();
    expect(screen.queryByText(/The game, player count and chat setting/)).not.toBeInTheDocument();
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
    expect(fixtures.search).toHaveBeenCalledWith(
      credentials,
      'reversi',
      undefined,
      expect.any(AbortSignal),
    );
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
    expect(fixtures.search).toHaveBeenLastCalledWith(
      credentials,
      'gomoku',
      undefined,
      expect.any(AbortSignal),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
    await waitFor(() => expect(fixtures.search).toHaveBeenCalledTimes(3));
    expect(screen.getByRole('combobox')).toHaveValue('gomoku');
  });
  it('keeps a failed search and selected game on a quick return, with an explicit retry', async () => {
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
    expect(screen.getByText(/No matches remaining/)).toBeVisible();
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

describe('Club recruitment settings', () => {
  function open(state = model(), game?: 'reversi') {
    const onLaunch = vi.fn();
    const view = render(
      <OnlineClubScreen
        connection={connection}
        model={state}
        tab="play"
        game={game}
        onTab={vi.fn()}
        onBack={vi.fn()}
        onPublic={vi.fn()}
        onSwitch={vi.fn()}
        onLaunch={onLaunch}
      />,
    );
    return { ...view, state, onLaunch };
  }
  async function settings() {
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Recruit players' })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Recruit players' }));
    expect(screen.getByRole('button', { name: 'Start hosting' })).toBeEnabled();
    await screen.findByRole('checkbox', { name: 'Notify me of join requests' });
  }
  it('retains the notification choice and host settings across the OS permission dialog', async () => {
    const { state, onLaunch } = open(model(), 'reversi');
    await settings();
    let allow!: () => void;
    fixtures.permission.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          allow = () =>
            resolve({
              permission: 'granted',
              pushAvailable: true,
              token: { provider: 'apns', value: 'b'.repeat(64), environment: 'production' },
            });
        }),
    );
    expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Notify me of join requests' }));
    await waitFor(() => expect(fixtures.permission).toHaveBeenCalledOnce());
    const start = screen.getByRole('button', { name: 'Start hosting' });
    expect(start).toBeDisabled();
    fireEvent.submit(start.closest('form')!);
    expect(state.client.launch).not.toHaveBeenCalled();
    const callback = fixtures.addListener.mock.calls.find(
      ([event]) => event === 'appStateChange',
    )![1];
    const visibility = vi.spyOn(document, 'visibilityState', 'get');
    act(() => {
      visibility.mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
      callback({ isActive: false });
    });
    await act(async () => allow());
    act(() => {
      visibility.mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
      callback({ isActive: true });
    });
    expect(screen.getByRole('checkbox', { name: 'Notify me of join requests' })).toBeChecked();
    expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Game' })).toHaveValue('reversi');
    fireEvent.click(screen.getByRole('button', { name: 'Start hosting' }));
    await waitFor(() => expect(onLaunch).toHaveBeenCalledOnce());
    expect(onLaunch).toHaveBeenCalledWith(
      expect.objectContaining({
        hostSetup: expect.objectContaining({
          chatEnabled: false,
          notifications: expect.objectContaining({ deviceId: 'a'.repeat(32) }),
        }),
      }),
    );
  });
  it('does not apply a completed registration to a newly reopened host form', async () => {
    const { state } = open();
    let complete!: (id: string) => void;
    vi.mocked(state.client.registerPush).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          complete = resolve;
        }),
    );
    await settings();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Notify me of join requests' }));
    await waitFor(() => expect(state.client.registerPush).toHaveBeenCalledOnce());
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await settings();
    await act(async () => complete('a'.repeat(32)));
    expect(screen.getByRole('checkbox', { name: 'Notify me of join requests' })).not.toBeChecked();
    expect(screen.getByRole('button', { name: 'Start hosting' })).toBeEnabled();
  });
  it('opens from All supported games and keeps search independent while changing 2/4-seat games', async () => {
    const { state } = open();
    await settings();
    expect(state.client.launch).not.toHaveBeenCalled();
    const game = screen.getByRole('combobox', { name: 'Game' });
    for (const [id, seats] of [
      ['reversi', 2],
      ['ludo', 4],
      ['durak', 2],
    ] as const) {
      fireEvent.change(game, { target: { value: id } });
      expect(screen.getByText(`${seats} player slots`)).toBeVisible();
    }
    expect(screen.queryByRole('option', { name: 'Blackjack' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('combobox', { name: 'Game' })).toHaveValue('');
    expect(fixtures.search).toHaveBeenCalledTimes(1);
  });
  it('starts only on submission, passing the final game, chat and board exactly once', async () => {
    const { state, onLaunch } = open(model(), 'reversi');
    await settings();
    expect(screen.getByRole('combobox', { name: 'Game' })).toHaveValue('reversi');
    fireEvent.change(screen.getByRole('combobox', { name: 'Game' }), {
      target: { value: 'dots-and-boxes' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Choose a board' }), {
      target: { value: '5' },
    });
    expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
    const form = screen.getByRole('button', { name: 'Start hosting' }).closest('form')!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(onLaunch).toHaveBeenCalledOnce());
    expect(state.client.launch).toHaveBeenCalledExactlyOnceWith(
      connection,
      'dots-and-boxes',
      undefined,
    );
    expect(onLaunch).toHaveBeenCalledWith(
      expect.objectContaining({
        gameId: 'dots-and-boxes',
        hostSetup: { chatEnabled: false, boardSize: 5 },
      }),
    );
  });
  it('keeps settings after a failed launch and omits board settings for another game', async () => {
    const { state, onLaunch } = open();
    vi.mocked(state.client.launch).mockRejectedValueOnce(new Error('offline'));
    await settings();
    fireEvent.change(screen.getByRole('combobox', { name: 'Game' }), {
      target: { value: 'dots-and-boxes' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Choose a board' }), {
      target: { value: '4' },
    });
    expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start hosting' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('combobox', { name: 'Choose a board' })).toHaveValue('4');
    expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole('combobox', { name: 'Game' }), { target: { value: 'ludo' } });
    expect(screen.queryByRole('combobox', { name: 'Choose a board' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Start hosting' }));
    await waitFor(() => expect(onLaunch).toHaveBeenCalledOnce());
    expect(onLaunch).toHaveBeenCalledWith(
      expect.objectContaining({ gameId: 'ludo', hostSetup: { chatEnabled: false } }),
    );
  });
  it.each(['background', 'native-background', 'back', 'unmount'] as const)(
    'invalidates delayed launch on %s without later auto-start',
    async (cancel) => {
      const { state, onLaunch, unmount } = open(model(), 'reversi');
      await settings();
      let resolve!: (value: Awaited<ReturnType<OnlineClient['launch']>>) => void;
      const result = await state.client.launch(connection, 'reversi');
      vi.mocked(state.client.launch)
        .mockClear()
        .mockImplementationOnce(
          () =>
            new Promise((done) => {
              resolve = done;
            }),
        );
      expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Start hosting' }));
      if (cancel === 'background') {
        const visibility = vi.spyOn(document, 'visibilityState', 'get');
        visibility.mockReturnValue('hidden');
        fireEvent(document, new Event('visibilitychange'));
        visibility.mockReturnValue('visible');
        fireEvent(document, new Event('visibilitychange'));
      } else if (cancel === 'native-background') {
        const callback = fixtures.addListener.mock.calls.find(
          ([event]) => event === 'appStateChange',
        )![1];
        act(() => {
          callback({ isActive: false });
          callback({ isActive: true });
        });
      } else if (cancel === 'back') fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      else unmount();
      await act(async () => resolve(result));
      expect(onLaunch).not.toHaveBeenCalled();
      if (cancel === 'background' || cancel === 'native-background') {
        expect(screen.queryByRole('checkbox', { name: 'Use chat' })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Start hosting' })).toBeEnabled();
        fireEvent.click(screen.getByRole('button', { name: 'Start hosting' }));
        await waitFor(() => expect(onLaunch).toHaveBeenCalledOnce());
      }
    },
  );
  it('limits setup choices to games allowed by the selected Club', async () => {
    const state = model();
    vi.mocked(state.client.session).mockResolvedValue({
      ...onlineSession,
      membership: { ...onlineSession.membership, allowedGameIds: ['ludo'] },
    } as never);
    open(state);
    await settings();
    expect(screen.getByRole('combobox', { name: 'Game' })).toHaveValue('ludo');
    expect(screen.getAllByRole('option')).toHaveLength(1);
    expect(screen.getByText('4 player slots')).toBeVisible();
  });
});

describe('Club listing freshness', () => {
  const flush = () => act(async () => {});
  const advance = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  function props(state = model(), read?: OnlineRoomRead) {
    return {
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
  }
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date', 'performance'] });
  });
  it('waits for the pending first search before arming the next refresh timer', async () => {
    let finish!: (rows: (typeof listing)[]) => void;
    fixtures.search.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const schedule = vi.spyOn(globalThis, 'setTimeout');
    try {
      render(<OnlineClubScreen {...props()} />);
      await flush();
      expect(fixtures.search).toHaveBeenCalledOnce();
      expect(
        schedule.mock.calls.filter(([, delay]) => delay !== undefined && delay > 0 && delay < 1000),
      ).toHaveLength(0);
      await advance(35000);
      expect(fixtures.search).toHaveBeenCalledOnce();
      await act(async () => finish([]));
      await advance(29999);
      expect(fixtures.search).toHaveBeenCalledOnce();
      await advance(1);
      expect(fixtures.search).toHaveBeenCalledTimes(2);
    } finally {
      schedule.mockRestore();
    }
  });
  it('expires empty results and revalidates retained rooms every 30 seconds without growing past three', async () => {
    const read: OnlineRoomRead = { filter: '', listings: null, searched: false };
    const first = { ...listing, expires: Date.now() + 300000 };
    const second = { ...first, id: 'two' };
    const third = { ...first, id: 'three' };
    const replacement = { ...first, id: 'four' };
    fixtures.search
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([first, second, third])
      .mockResolvedValueOnce([first, third, replacement, { ...first, id: 'overflow' }]);
    render(<OnlineClubScreen {...props(model(), read)} />);
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    await advance(29999);
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    expect(fixtures.search).toHaveBeenLastCalledWith(
      credentials,
      null,
      [],
      expect.any(AbortSignal),
    );
    await advance(30000);
    expect(fixtures.search).toHaveBeenLastCalledWith(
      credentials,
      null,
      ['one', 'two', 'three'],
      expect.any(AbortSignal),
    );
    expect(read.listings?.map((row) => row.id)).toEqual(['one', 'three', 'four']);
    expect(screen.getAllByRole('button', { name: /Join · Reversi/ })).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
    await flush();
    expect(fixtures.search).toHaveBeenLastCalledWith(
      credentials,
      null,
      undefined,
      expect.any(AbortSignal),
    );
  });
  it('reuses a fresh empty result on a quick return and refreshes it after the TTL', async () => {
    const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
    const screenProps = props(model(), read);
    const first = render(<OnlineClubScreen {...screenProps} />);
    await flush();
    first.unmount();
    await advance(10000);
    const second = render(<OnlineClubScreen {...screenProps} />);
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    second.unmount();
    await advance(20000);
    render(<OnlineClubScreen {...screenProps} />);
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('combobox')).toHaveValue('reversi');
  });
  it.each(['document', 'native'] as const)(
    'aborts search in %s background and ignores late results before a single refresh on return',
    async (source) => {
      let finish!: (rows: (typeof listing)[]) => void;
      fixtures.search.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      let visible = true;
      vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() =>
        visible ? 'visible' : 'hidden',
      );
      const read: OnlineRoomRead = { filter: '', listings: null, searched: false };
      const view = render(<OnlineClubScreen {...props(model(), read)} />);
      await flush();
      const signal = fixtures.search.mock.calls[0]![3] as AbortSignal;
      const native = fixtures.addListener.mock.calls[0]![1] as (state: {
        isActive: boolean;
      }) => void;
      await act(async () => {
        if (source === 'native') native({ isActive: false });
        else {
          visible = false;
          document.dispatchEvent(new Event('visibilitychange'));
        }
      });
      expect(signal.aborted).toBe(true);
      await advance(60000);
      await act(async () => finish([listing]));
      expect(read.listings).toBeNull();
      expect(fixtures.search).toHaveBeenCalledTimes(1);
      await act(async () => {
        if (source === 'native') native({ isActive: true });
        else {
          visible = true;
          document.dispatchEvent(new Event('visibilitychange'));
        }
      });
      expect(fixtures.search).toHaveBeenCalledTimes(2);
      view.unmount();
      await advance(60000);
      expect(fixtures.search).toHaveBeenCalledTimes(2);
    },
  );
  it('refreshes a stale cache on foreground return, retaining live IDs and the selected filter', async () => {
    const first = { ...listing, expires: Date.now() + 300000 };
    fixtures.search.mockResolvedValue([first]);
    const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
    render(<OnlineClubScreen {...props(model(), read)} />);
    await flush();
    const native = fixtures.addListener.mock.calls[0]![1] as (state: { isActive: boolean }) => void;
    await act(async () => native({ isActive: false }));
    await advance(30000);
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    await act(async () => native({ isActive: true }));
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    expect(fixtures.search).toHaveBeenLastCalledWith(
      credentials,
      'reversi',
      ['one'],
      expect.any(AbortSignal),
    );
  });
  it('backs off failures to 60 then 120 seconds and returns to 30 seconds after success', async () => {
    fixtures.search
      .mockRejectedValueOnce(new Error('offline'))
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue([]);
    const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
    render(<OnlineClubScreen {...props(model(), read)} />);
    await flush();
    expect(read.failures).toBe(1);
    await advance(59999);
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(read.failures).toBe(2);
    await advance(119999);
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(fixtures.search).toHaveBeenCalledTimes(3);
    expect(read.failures).toBe(0);
    expect(read.error).toBeNull();
    await advance(30000);
    expect(fixtures.search).toHaveBeenCalledTimes(4);
  });
  it('removes expired candidates even during failure backoff and never launches them', async () => {
    const state = model();
    fixtures.search
      .mockResolvedValueOnce([{ ...listing, expires: Date.now() + 35000 }])
      .mockRejectedValue(new Error('offline'));
    render(<OnlineClubScreen {...props(state)} />);
    await flush();
    await advance(30000);
    expect(screen.getByRole('button', { name: /Join · Reversi/ })).toBeEnabled();
    await advance(5001);
    expect(screen.queryByRole('button', { name: /Join · Reversi/ })).not.toBeInTheDocument();
    expect(state.client.launch).not.toHaveBeenCalled();
    expect(fixtures.search).toHaveBeenCalledTimes(2);
  });
  it('stops discovery in host settings and while an ad is active, then refreshes on return', async () => {
    const state = model();
    const screenProps = props(state);
    const view = render(<OnlineClubScreen {...screenProps} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'Recruit players' }));
    await advance(60000);
    expect(fixtures.search).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    view.rerender(<OnlineClubScreen {...screenProps} model={{ ...state, rewardBusy: true }} />);
    await advance(60000);
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    view.rerender(<OnlineClubScreen {...screenProps} />);
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(3);
    view.rerender(<OnlineClubScreen {...screenProps} tab="ranking" />);
    await advance(60000);
    expect(fixtures.search).toHaveBeenCalledTimes(3);
  });
  it('caps an unattended view at ten minutes and resumes after an explicit refresh', async () => {
    render(<OnlineClubScreen {...props()} />);
    await flush();
    for (let n = 0; n < 20; n++) await advance(30000);
    expect(fixtures.search).toHaveBeenCalledTimes(20);
    await advance(600000);
    expect(fixtures.search).toHaveBeenCalledTimes(20);
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(21);
    await advance(30000);
    expect(fixtures.search).toHaveBeenCalledTimes(22);
  });
  it.each(['join', 'host'] as const)(
    'keeps %s available during slow automatic refresh and cancels its late result',
    async (action) => {
      const state = model();
      const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
      const screenProps = props(state, read);
      const first = { ...listing, expires: Date.now() + 300000 };
      let finish!: (rows: (typeof listing)[]) => void;
      fixtures.search.mockResolvedValueOnce([first]).mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      render(<OnlineClubScreen {...screenProps} />);
      await flush();
      await advance(30000);
      expect(fixtures.search).toHaveBeenCalledTimes(2);
      const signal = fixtures.search.mock.calls[1]![3] as AbortSignal;
      expect(screen.getByRole('button', { name: /Join · Reversi/ })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Recruit players' })).toBeEnabled();
      fireEvent.click(
        screen.getByRole('button', {
          name: action === 'join' ? /Join · Reversi/ : 'Recruit players',
        }),
      );
      await flush();
      expect(signal.aborted).toBe(true);
      await act(async () => finish([{ ...first, id: 'late-room' }]));
      expect(read.listings?.map((row) => row.id)).toEqual(['one']);
      if (action === 'join') {
        expect(state.client.launch).toHaveBeenCalledExactlyOnceWith(connection, 'reversi', first);
        expect(screenProps.onLaunch).toHaveBeenCalledTimes(1);
      } else {
        expect(screen.getByRole('button', { name: 'Start hosting' })).toBeEnabled();
        expect(screen.getByRole('heading', { name: 'Recruit players' })).toBeVisible();
        expect(screenProps.onLaunch).not.toHaveBeenCalled();
      }
    },
  );
  it('does not carry a search error into the rankings tab', async () => {
    const read: OnlineRoomRead = {
      filter: 'reversi',
      listings: [],
      searched: true,
      error: 'clubOnlineError',
    };
    const screenProps = props(model(), read);
    render(<OnlineClubScreen {...screenProps} tab="ranking" />);
    await flush();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(fixtures.search).not.toHaveBeenCalled();
    expect(screenProps.model.client.rankings).toHaveBeenCalledOnce();
    expect(read.error).toBe('clubOnlineError');
  });
  it('revalidates immediately after returning from a selected room, even inside the TTL', async () => {
    const state = model();
    fixtures.search.mockResolvedValue([{ ...listing, expires: Date.now() + 300000 }]);
    const read: OnlineRoomRead = { filter: 'reversi', listings: null, searched: false };
    const screenProps = props(state, read);
    const first = render(<OnlineClubScreen {...screenProps} onLaunch={() => first.unmount()} />);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: /Join · Reversi/ }));
    await flush();
    expect(read.searched).toBe(false);
    fixtures.search.mockResolvedValue([]);
    render(<OnlineClubScreen {...screenProps} />);
    await flush();
    expect(fixtures.search).toHaveBeenCalledTimes(2);
    expect(screen.queryByRole('button', { name: /Join · Reversi/ })).not.toBeInTheDocument();
  });
});
