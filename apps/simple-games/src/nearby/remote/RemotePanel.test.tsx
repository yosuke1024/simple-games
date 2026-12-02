import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicListing, RemoteConnection, PublicStatus } from '../remoteGate';
import { en } from '../i18n/en';
import { PROTOCOL_VERSION } from '../session';
import { RemotePanel } from './RemotePanel';

vi.mock('@/state/SettingsContext', () => ({ useSettings: () => ({ locale: 'en' }) }));
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn().mockResolvedValue(undefined) } }));
afterEach(cleanup);

function connection() {
  let changed = () => {};
  const state: {
    status: RemoteConnection['connectionStatus'];
    links: Array<{ peerId: string; seat: number; link: string }>;
    publicStatus: PublicStatus;
    pendingCount?: number;
    listings: PublicListing[];
    availableAt: number;
  } = { status: 'idle', links: [], publicStatus: 'idle', listings: [], availableAt: 0 };
  const plugin: RemoteConnection = {
    selectListing: vi.fn(),
    onlineRoomId: () => undefined,
    get publicStatus() {
      return state.publicStatus;
    },
    get publicPendingCount() {
      return state.pendingCount ?? 0;
    },
    get publicListings() {
      return state.listings;
    },
    get publicSearchAvailableAt() {
      return state.availableAt;
    },
    publishPublic: vi.fn().mockResolvedValue(undefined),
    searchPublic: vi.fn().mockResolvedValue(undefined),
    joinPublic: vi.fn().mockResolvedValue({ peerId: 'public-guest' }),
    updatePublicSeats: vi.fn(),
    closePublic: vi.fn().mockResolvedValue(undefined),
    markPublicJoined: vi.fn(),
    publicPeer: () => false,
    get connectionStatus() {
      return state.status;
    },
    get outgoingLinks() {
      return state.links;
    },
    start: vi.fn().mockResolvedValue(undefined),
    connect: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    addListener: vi.fn().mockResolvedValue({ remove: vi.fn() }),
    readHistory: vi.fn().mockResolvedValue({ data: null }),
    writeHistory: vi.fn().mockResolvedValue(undefined),
    clearHistory: vi.fn().mockResolvedValue(undefined),
    createInvite: vi.fn().mockResolvedValue('invitation'),
    receiveLink: vi.fn().mockResolvedValue({ peerId: 'guest' }),
    retryConnections: vi.fn().mockResolvedValue(undefined),
    authenticated: () => false,
    invitationSeat: () => 1,
    subscribe: (callback) => {
      changed = callback;
      return () => {
        changed = () => {};
      };
    },
  };
  return { plugin, state, notify: () => act(changed) };
}

describe('remote beta invitation flow', () => {
  it('distinguishes a connecting guest from an empty recruiting lobby without inflating the human count', () => {
    const { plugin, state, notify } = connection();
    state.publicStatus = 'waiting';
    render(<RemotePanel plugin={plugin} host onJoin={vi.fn()} />);
    expect(screen.getByText(en.remotePublicWaiting)).toBeTruthy();
    state.pendingCount = 1;
    notify();
    expect(screen.getByText(en.connecting)).toBeTruthy();
    expect(screen.queryByText(en.remotePublicWaiting)).toBeNull();
    state.pendingCount = 0;
    notify();
    expect(screen.getByText(en.remotePublicWaiting)).toBeTruthy();
  });
  it('joins the Club-selected room only after controller startup, and retries that same room explicitly', async () => {
    const { plugin } = connection();
    const selected = {
      id: 'chosen',
      game: 'yacht' as const,
      capacity: 2,
      humans: 1,
      chatEnabled: false,
      protocol: 7,
      hostKey: 'host-key',
      expires: Date.now() + 10000,
    };
    Object.assign(plugin, { online: { initialListing: selected } });
    vi.mocked(plugin.joinPublic).mockRejectedValueOnce(new Error('temporary-connect-failure'));
    const join = vi.fn();
    const view = render(<RemotePanel plugin={plugin} host={false} launching onJoin={join} />);
    expect(plugin.joinPublic).not.toHaveBeenCalled();
    view.rerender(<RemotePanel plugin={plugin} host={false} launching={false} onJoin={join} />);
    await waitFor(() => expect(plugin.joinPublic).toHaveBeenCalledExactlyOnceWith('chosen'));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.remotePublicError);
    expect(plugin.searchPublic).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: en.remotePublicRefresh })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en.remoteRetry }));
    await waitFor(() => expect(join).toHaveBeenCalledExactlyOnceWith('public-guest'));
    expect(plugin.joinPublic).toHaveBeenCalledTimes(2);
    expect(plugin.joinPublic).toHaveBeenLastCalledWith('chosen');
    expect(plugin.selectListing).toHaveBeenLastCalledWith(selected);
    expect(plugin.searchPublic).not.toHaveBeenCalled();
  });

  it('lets a host share invitations without asking for a reply link', () => {
    const { plugin, state } = connection();
    state.links = [{ peerId: 'guest', seat: 1, link: 'test-invitation' }];
    render(<RemotePanel plugin={plugin} host onJoin={() => {}} />);
    expect(screen.getByText(en.remoteBetaNotice)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.remoteShare })).toHaveValue('test-invitation');
    expect(screen.queryByRole('textbox', { name: en.remoteInput })).not.toBeInTheDocument();
    expect(screen.getByText(en.remoteInvite)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.remoteShare })).toBeEnabled();
  });

  it('consumes an incoming invitation once and starts joining without a reply step', async () => {
    const { plugin, state, notify } = connection();
    const join = vi.fn();
    const consumed = vi.fn();
    const view = render(
      <RemotePanel
        plugin={plugin}
        host={false}
        onJoin={join}
        incomingLink="test-invitation"
        onLinkConsumed={consumed}
      />,
    );
    await waitFor(() => expect(join).toHaveBeenCalledExactlyOnceWith('guest'));
    expect(consumed).toHaveBeenCalledOnce();
    state.status = 'connecting';
    notify();
    view.rerender(
      <RemotePanel
        plugin={plugin}
        host={false}
        onJoin={join}
        incomingLink={null}
        onLinkConsumed={consumed}
      />,
    );
    expect(plugin.searchPublic).not.toHaveBeenCalled();
    expect(plugin.receiveLink).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(en.remoteWaiting);
  });

  it('keeps a rejected invitation editable and explains failure', async () => {
    const { plugin } = connection();
    vi.mocked(plugin.receiveLink).mockRejectedValue(new Error('legacy-link'));
    render(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} />);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: en.remotePublicRefresh })).toBeEnabled(),
    );
    fireEvent.click(screen.getByText(en.remotePrivate));
    const input = screen.getByRole('textbox', { name: en.remoteInput });
    fireEvent.change(input, { target: { value: 'old-invitation' } });
    fireEvent.click(screen.getByRole('button', { name: en.remoteOpen }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.remoteError);
    expect(input).toHaveValue('old-invitation');
    expect(screen.getByRole('button', { name: en.remoteOpen })).toBeEnabled();
  });

  it('offers a bounded retry after background connection failure', async () => {
    const { plugin, state, notify } = connection();
    render(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} reconnecting />);
    state.status = 'failed';
    notify();
    expect(screen.getByRole('alert')).toHaveTextContent(en.remoteError);
    fireEvent.click(screen.getByRole('button', { name: en.remoteRetry }));
    await waitFor(() => expect(plugin.retryConnections).toHaveBeenCalledOnce());
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });
});

const candidate = (id: string, humans = 1): PublicListing => ({
  id,
  game: 'reversi',
  protocol: PROTOCOL_VERSION,
  capacity: 2,
  humans,
  chatEnabled: false,
});

describe('public game discovery', () => {
  it('searches once after setup and shows at most three stable candidates', async () => {
    const { plugin, state } = connection();
    state.listings = [candidate('a'), candidate('b'), candidate('c'), candidate('d')];
    const view = render(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} />);
    await waitFor(() => expect(plugin.searchPublic).toHaveBeenCalledOnce());
    expect(screen.getAllByRole('button', { name: /^Join · Game / })).toHaveLength(3);
    expect(screen.queryByText('Game 4')).not.toBeInTheDocument();
    view.rerender(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} />);
    expect(plugin.searchPublic).toHaveBeenCalledOnce();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: en.remotePublicRefresh })).toBeEnabled(),
    );
    fireEvent.click(screen.getByRole('button', { name: en.remotePublicRefresh }));
    await waitFor(() => expect(plugin.searchPublic).toHaveBeenCalledTimes(2));
  });

  it('reserves only the chosen candidate then joins the authenticated peer', async () => {
    const { plugin, state } = connection();
    state.listings = [candidate('first'), candidate('second')];
    const join = vi.fn();
    render(<RemotePanel plugin={plugin} host={false} onJoin={join} />);
    const button = screen.getByRole('button', { name: 'Join · Game 2' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(join).toHaveBeenCalledExactlyOnceWith('public-guest'));
    expect(plugin.joinPublic).toHaveBeenCalledExactlyOnceWith('second');
  });

  it('offers hosting when empty and does not poll the search', async () => {
    const { plugin } = connection();
    const host = vi.fn();
    render(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} onHostRequested={host} />);
    fireEvent.click(await screen.findByRole('button', { name: en.remotePublicCreate }));
    await waitFor(() => expect(host).toHaveBeenCalledOnce());
    expect(plugin.searchPublic).toHaveBeenCalledOnce();
  });

  it('explains join failure and retains the other choices', async () => {
    const { plugin, state } = connection();
    state.listings = [candidate('a'), candidate('b')];
    vi.mocked(plugin.joinPublic).mockRejectedValue(new Error('seat-claimed'));
    const join = vi.fn();
    render(<RemotePanel plugin={plugin} host={false} onJoin={join} />);
    const button = screen.getByRole('button', { name: 'Join · Game 1' });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toHaveTextContent(en.remotePublicError);
    expect(screen.getByRole('button', { name: 'Join · Game 2' })).toBeEnabled();
    expect(join).not.toHaveBeenCalled();
  });

  it('waits for explicit host publication and updates seats without republishing', async () => {
    const { plugin, state, notify } = connection();
    const publish = vi.fn().mockResolvedValue(undefined);
    const view = render(
      <RemotePanel
        plugin={plugin}
        host
        onJoin={() => {}}
        seats={[1, 2, 3]}
        publicSeats={[1, 2, 3]}
        onPublish={publish}
      />,
    );
    expect(plugin.publishPublic).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    await waitFor(() => expect(publish).toHaveBeenCalledOnce());
    state.publicStatus = 'waiting';
    notify();
    expect(plugin.updatePublicSeats).toHaveBeenLastCalledWith([1, 2, 3], 1);
    view.rerender(
      <RemotePanel
        plugin={plugin}
        host
        onJoin={() => {}}
        seats={[2, 3]}
        publicSeats={[2]}
        humans={2}
        onPublish={publish}
      />,
    );
    expect(plugin.updatePublicSeats).toHaveBeenLastCalledWith([2], 2);
    fireEvent.click(screen.getByRole('button', { name: en.remotePublicStop }));
    await waitFor(() => expect(plugin.closePublic).toHaveBeenCalledOnce());
    expect(publish).toHaveBeenCalledOnce();
  });

  it('leaves online provisional seat publication to the controller until admission is acknowledged', () => {
    const { plugin, state } = connection();
    Object.assign(plugin, { online: {} });
    state.publicStatus = 'waiting';
    const view = render(
      <RemotePanel plugin={plugin} host onJoin={vi.fn()} publicSeats={[1, 2, 3]} humans={1} />,
    );
    view.rerender(
      <RemotePanel plugin={plugin} host onJoin={vi.fn()} publicSeats={[2, 3]} humans={2} />,
    );
    expect(plugin.updatePublicSeats).not.toHaveBeenCalled();
  });

  it('keeps a close failure visible when all host seats are already connected', () => {
    const { plugin, state } = connection();
    state.status = 'connected';
    state.publicStatus = 'failed';
    plugin.authenticated = () => true;
    render(<RemotePanel plugin={plugin} host seats={[]} onJoin={() => {}} />);
    expect(screen.getByRole('alert')).toHaveTextContent(en.remotePublicHostError);
  });

  it('disables refresh during the search cooldown', async () => {
    const { plugin, state } = connection();
    state.availableAt = Date.now() + 10000;
    render(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} />);
    await waitFor(() => expect(plugin.searchPublic).toHaveBeenCalledOnce());
    expect(screen.getByRole('button', { name: en.remotePublicRefresh })).toBeDisabled();
    expect(screen.getByText(/Refresh available in/)).toBeInTheDocument();
  });
});
