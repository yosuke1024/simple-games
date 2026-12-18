import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ClubConnection } from '@/storage/schemas';
import type { ClubRootProps } from '@/ui/clubBridge';
import { ClubRoot } from './ClubRoot';

const mock = vi.hoisted(() => ({
  connections: [] as ClubConnection[],
  last: undefined as string | undefined,
  generation: 0,
  enabled: true,
  read: vi.fn(),
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: { isNativePlatform: () => false },
  registerPlugin: () => ({}),
}));
vi.mock('@/state/SettingsContext', () => ({
  useSettings: () => ({ settings: {}, locale: 'en', t: (key: string) => key }),
}));
vi.mock('../online/api', () => ({ onlineAvailable: () => mock.enabled }));
vi.mock('../online/useOnline', () => ({ useOnline: () => ({}) }));
vi.mock('../online/storage', () => ({
  onlineGeneration: () => mock.generation,
}));
vi.mock('../storage/connections', async (original) => ({
  ...(await original<typeof import('../storage/connections')>()),
  readClubOverview: async (withLastClub: boolean) => {
    if (withLastClub) mock.read();
    return {
      connections: mock.connections,
      pending: [],
      owner: null,
      lastClub: withLastClub ? mock.last : undefined,
    };
  },
  loadPendingJoins: async () => [],
}));
vi.mock('./ClubScreen', () => ({
  ClubScreen: ({
    connection,
    navigation,
  }: {
    connection: ClubConnection;
    navigation?: React.ReactNode;
  }) => (
    <>
      <h2>Records: {connection.clubName}</h2>
      {navigation}
    </>
  ),
}));
vi.mock('../online/OnlineScreens', () => ({
  OnlineBalance: () => <span>Shared balance</span>,
  OnlineTabs: ({ onSelect }: { onSelect: (value: string) => void }) => (
    <button onClick={() => onSelect('play')}>Play tab</button>
  ),
  OnlineClubScreen: ({
    connection,
    game,
    onSwitch,
  }: {
    connection: ClubConnection;
    game?: string;
    onSwitch: () => void;
  }) => (
    <>
      <h2>Play: {connection.clubName}</h2>
      <span>{game ?? 'all games'}</span>
      <button onClick={onSwitch}>Switch Club</button>
    </>
  ),
}));
function club(name: string): ClubConnection {
  return {
    endpoint: `https://${name.toLowerCase()}.example.com`,
    clubId: name,
    clubName: name,
    memberId: `member-${name}`,
    memberToken: 'secret',
    nickname: 'Sam',
    role: 'member',
    joinedAt: '2026-12-01',
  };
}
const family = club('Family');
const friends = club('Friends');
function open(props: Partial<ClubRootProps> = {}) {
  return render(
    <ClubRoot
      entry="home"
      onBack={vi.fn()}
      onConnectionsChanged={vi.fn()}
      onPlayChallenge={vi.fn()}
      onPlayOnline={vi.fn()}
      {...props}
    />,
  );
}
beforeEach(() => {
  mock.connections = [family, friends];
  mock.last = undefined;
  mock.generation++;
  mock.enabled = true;
  mock.read.mockClear();
});
afterEach(cleanup);

describe('Club records and direct online entry', () => {
  it('opens an explicitly chosen Club records route without interpreting it as Play', async () => {
    open({ clubEndpoint: friends.endpoint, clubTab: 'records' });
    await screen.findByRole('heading', { name: 'Records: Friends' });
    expect(screen.queryByRole('heading', { name: 'Play: Friends' })).toBeNull();
    expect(mock.read).not.toHaveBeenCalled();
  });
  it('opens an explicit Play route and still offers the Club picker', async () => {
    open({ clubEndpoint: friends.endpoint, clubTab: 'play' });
    await screen.findByRole('heading', { name: 'Play: Friends' });
    fireEvent.click(screen.getByRole('button', { name: 'Switch Club' }));
    await screen.findByRole('button', { name: 'Family' });
    expect(
      screen.getByRole('button', { name: 'Family · clubOnlinePlay BETA' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Family · clubOnlinePlay BETA' }));
    await screen.findByRole('heading', { name: 'Play: Family' });
  });
  it('falls back to joined Clubs when a direct endpoint is no longer joined', async () => {
    open({ clubEndpoint: 'https://gone.example.com', clubTab: 'play' });
    await screen.findByRole('button', { name: 'Family' });
    expect(screen.queryByRole('heading', { name: /Play:/ })).toBeNull();
  });
  it('opens the only joined Club with the selected game', async () => {
    mock.connections = [family];
    open({ onlineGame: 'reversi' });
    await screen.findByRole('heading', { name: 'Play: Family' });
    expect(screen.getByText('reversi')).toBeInTheDocument();
  });
  it('opens the previously used joined Club with the selected game', async () => {
    mock.last = friends.endpoint;
    open({ onlineGame: 'gomoku' });
    await screen.findByRole('heading', { name: 'Play: Friends' });
    expect(screen.getByText('gomoku')).toBeInTheDocument();
  });
  it.each([undefined, 'https://gone.example.com'])(
    'keeps multiple Clubs as an explicit choice when previous is %s',
    async (last) => {
      mock.last = last;
      open({ onlineGame: 'reversi' });
      await screen.findByRole('button', { name: 'Friends' });
      expect(screen.queryByRole('heading', { name: /Play:/ })).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: 'Friends' }));
      await screen.findByRole('heading', { name: 'Play: Friends' });
      expect(screen.getByText('reversi')).toBeInTheDocument();
    },
  );
  it('retains the existing session return endpoint', async () => {
    open({ onlineEndpoint: family.endpoint });
    await screen.findByRole('heading', { name: 'Play: Family' });
  });
  it('keeps explicit record entry usable without online support', async () => {
    mock.enabled = false;
    open({ clubEndpoint: family.endpoint, clubTab: 'play' });
    await screen.findByRole('heading', { name: 'Records: Family' });
    await waitFor(() => expect(mock.read).not.toHaveBeenCalled());
  });
});
