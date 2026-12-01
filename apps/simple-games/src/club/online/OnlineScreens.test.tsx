import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import '../i18n';
import type { ClubConnection } from '@/storage/schemas';
import { OnlineBalance, OnlineClubScreen } from './OnlineScreens';
import type { OnlineModel } from './useOnline';
import type { OnlineClient } from './api';

const fixtures = vi.hoisted(() => ({ search: vi.fn(), platform: 'ios' }));
vi.mock('@/app/nearbyGate', () => ({ searchOnlineListings: fixtures.search }));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => true, getPlatform: () => fixtures.platform },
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
    notice: null,
    refresh: vi.fn(async () => {}),
    accept: vi.fn(async () => {}),
    watch: vi.fn(async () => {}),
  };
}
beforeEach(() => {
  fixtures.search.mockReset();
  fixtures.platform = 'ios';
});
afterEach(cleanup);

describe('Club shared credits and member matching', () => {
  it('keeps the ad action next to the shared balance even above the daily floor', () => {
    const state = model();
    state.account!.balance = 8;
    render(<OnlineBalance model={state} />);
    expect(screen.getByText('8 matches')).toBeInTheDocument();
    expect(screen.getByText('Shared across all Clubs')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Watch an ad to add 5 matches' }));
    expect(state.watch).toHaveBeenCalledTimes(1);
    expect(screen.getByText(/brings the balance up to 3/)).toBeInTheDocument();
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
    fireEvent.click(screen.getByRole('button', { name: 'Enable online play' }));
    expect(state.accept).toHaveBeenCalledTimes(1);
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
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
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
    fireEvent.click(screen.getByRole('button', { name: 'Find an opponent' }));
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
