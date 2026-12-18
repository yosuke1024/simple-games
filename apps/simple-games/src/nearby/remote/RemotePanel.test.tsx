import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PublicListing, RemoteConnection, PublicStatus } from '../remoteGate';
import { en } from '../i18n/en';
import { PROTOCOL_VERSION } from '../session';
import { RemotePanel } from './RemotePanel';

const settings = vi.hoisted(() => ({ locale: 'en' }));
vi.mock('@/state/SettingsContext', () => ({ useSettings: () => ({ locale: settings.locale }) }));
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn().mockResolvedValue(undefined) } }));
afterEach(cleanup);
afterEach(() => {
  settings.locale = 'en';
});

function connection() {
  let changed = () => {};
  const state: {
    status: RemoteConnection['connectionStatus'];
    links: Array<{ peerId: string; seat: number; link: string }>;
    publicStatus: PublicStatus;
    publicRefusal?: 'club-stopped' | null;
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
    get publicRefusal() {
      return state.publicRefusal ?? null;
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

describe('club-stopped lobby refusal', () => {
  const clubStoppedText = (l: string) => `stopped ${l}`;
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
  const refusedHost = () => {
    const club = connection();
    Object.assign(club.plugin, { online: { clubStoppedText } });
    club.state.publicStatus = 'failed';
    club.state.publicRefusal = 'club-stopped';
    return club;
  };
  const refusedMember = async () => {
    const club = connection();
    Object.assign(club.plugin, { online: { initialListing: selected, clubStoppedText } });
    vi.mocked(club.plugin.joinPublic).mockImplementationOnce(async () => {
      club.state.publicStatus = 'failed';
      club.state.publicRefusal = 'club-stopped';
      throw new Error('public-unavailable');
    });
    render(<RemotePanel plugin={club.plugin} host={false} onJoin={vi.fn()} />);
    await waitFor(() => expect(club.plugin.joinPublic).toHaveBeenCalledOnce());
    expect(await screen.findByRole('alert')).toHaveTextContent('stopped en');
    return club;
  };
  it("host: a club-stopped failure shows Club's sentence, and Open a game stays enabled and retries", async () => {
    const { plugin } = refusedHost();
    render(<RemotePanel plugin={plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    expect(screen.queryByText(en.remotePublicHostError)).toBeNull();
    const start = screen.getByRole('button', { name: en.remotePublicStart });
    expect(start).toBeEnabled();
    fireEvent.click(start);
    await waitFor(() => expect(plugin.publishPublic).toHaveBeenCalledOnce());
  });
  it("Club member: a club-stopped reserve shows Club's sentence; Reconnect retries the same listing", async () => {
    const { plugin } = await refusedMember();
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    expect(screen.queryByText(en.remotePublicError)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en.remoteRetry }));
    await waitFor(() => expect(plugin.joinPublic).toHaveBeenCalledTimes(2));
    expect(plugin.joinPublic).toHaveBeenLastCalledWith('chosen');
  });
  it("after the background, the same alert keeps Club's sentence", async () => {
    const member = await refusedMember();
    member.state.publicStatus = 'idle';
    member.notify();
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    expect(screen.queryByText(en.remotePublicError)).toBeNull();
    expect(screen.getByRole('button', { name: en.remoteRetry })).toBeInTheDocument();
    cleanup();

    const host = connection();
    Object.assign(host.plugin, { online: { clubStoppedText } });
    vi.mocked(host.plugin.publishPublic).mockImplementationOnce(async () => {
      host.state.publicStatus = 'failed';
      host.state.publicRefusal = 'club-stopped';
      throw new Error('public-unavailable');
    });
    render(<RemotePanel plugin={host.plugin} host seats={[1]} onJoin={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    expect(await screen.findByRole('alert')).toHaveTextContent('stopped en');
    host.state.publicStatus = 'idle';
    host.notify();
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    expect(screen.queryByText(en.remotePublicHostError)).toBeNull();
  });
  it('no refusal, or a status that cannot carry it, keeps the existing lines', async () => {
    const member = connection();
    Object.assign(member.plugin, { online: { clubStoppedText } });
    member.state.publicStatus = 'failed';
    render(<RemotePanel plugin={member.plugin} host={false} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(en.remotePublicError);
    cleanup();

    const unrefused = refusedHost();
    unrefused.state.publicRefusal = null;
    render(<RemotePanel plugin={unrefused.plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(en.remotePublicHostError);
    cleanup();

    const publishing = connection();
    Object.assign(publishing.plugin, { online: { clubStoppedText } });
    publishing.state.publicRefusal = 'club-stopped';
    vi.mocked(publishing.plugin.publishPublic).mockImplementationOnce(async () => {
      publishing.state.publicStatus = 'publishing';
      throw new Error('public-unavailable');
    });
    render(<RemotePanel plugin={publishing.plugin} host seats={[1]} onJoin={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.remotePublicHostError);
    expect(screen.queryByText('stopped en')).toBeNull();
    cleanup();

    const connectionFailed = connection();
    Object.assign(connectionFailed.plugin, { online: { clubStoppedText } });
    connectionFailed.state.publicRefusal = 'club-stopped';
    connectionFailed.state.status = 'failed';
    render(<RemotePanel plugin={connectionFailed.plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(en.remotePublicHostError);
  });
  it('a panel that mounts on an idle client holding an old reason shows no alert', () => {
    const quiet = connection();
    Object.assign(quiet.plugin, { online: { clubStoppedText } });
    quiet.state.publicRefusal = 'club-stopped';
    render(<RemotePanel plugin={quiet.plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('a connected panel with nothing to show stays hidden on an idle client holding an old reason', () => {
    const quiet = connection();
    Object.assign(quiet.plugin, { online: { clubStoppedText } });
    quiet.state.status = 'connected';
    quiet.state.publicRefusal = 'club-stopped';
    quiet.plugin.authenticated = () => true;
    render(<RemotePanel plugin={quiet.plugin} host seats={[]} onJoin={vi.fn()} />);
    expect(screen.queryByRole('region', { name: en.remoteInternet })).toBeNull();
    expect(screen.queryByText('stopped en')).toBeNull();
  });
  it('an automatic recruit that was refused keeps the sentence after the background', () => {
    const { plugin, state, notify } = refusedHost();
    render(<RemotePanel plugin={plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    state.publicStatus = 'idle';
    notify();
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    expect(screen.queryByText(en.remotePublicHostError)).toBeNull();
    expect(screen.getByRole('button', { name: en.remotePublicStart })).toBeEnabled();
  });
  it('the next attempt clears the sentence', () => {
    const { plugin, state, notify } = refusedHost();
    render(<RemotePanel plugin={plugin} host seats={[1]} onJoin={vi.fn()} />);
    state.publicStatus = 'idle';
    notify();
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    state.publicStatus = 'publishing';
    state.publicRefusal = null;
    notify();
    expect(screen.queryByText('stopped en')).toBeNull();
    state.publicStatus = 'idle';
    notify();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('a panel that never saw the refusal shows the generic line for a local failure', async () => {
    const club = connection();
    Object.assign(club.plugin, { online: { clubStoppedText } });
    club.state.publicRefusal = 'club-stopped';
    vi.mocked(club.plugin.publishPublic).mockRejectedValueOnce(new Error('public-unavailable'));
    render(<RemotePanel plugin={club.plugin} host seats={[1]} onJoin={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.remotePublicHostError);
    expect(screen.queryByText('stopped en')).toBeNull();
  });
  it('the panel stays on screen while the sentence is up', () => {
    const { plugin, state, notify } = refusedHost();
    state.status = 'connected';
    plugin.authenticated = () => true;
    render(<RemotePanel plugin={plugin} host seats={[]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
    state.publicStatus = 'idle';
    notify();
    expect(screen.getByRole('region', { name: en.remoteInternet })).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('stopped en');
  });
  it('a connected panel hides again once a later attempt succeeded', () => {
    const { plugin, state, notify } = refusedHost();
    state.status = 'connected';
    plugin.authenticated = () => true;
    render(<RemotePanel plugin={plugin} host seats={[]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    state.publicStatus = 'publishing';
    state.publicRefusal = null;
    notify();
    state.publicStatus = 'waiting';
    notify();
    expect(screen.getByRole('region', { name: en.remoteInternet })).toBeInTheDocument();
    state.publicStatus = 'idle';
    notify();
    expect(screen.queryByRole('region', { name: en.remoteInternet })).toBeNull();
  });
  it('without a Club context a held reason is ignored', () => {
    const { plugin, state, notify } = connection();
    state.publicStatus = 'failed';
    state.publicRefusal = 'club-stopped';
    render(<RemotePanel plugin={plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(en.remotePublicHostError);
    state.publicStatus = 'idle';
    notify();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('the reconnecting branch never shows the sentence', () => {
    const { plugin } = refusedHost();
    render(<RemotePanel plugin={plugin} host reconnecting onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent(en.remoteError);
    expect(screen.queryByText('stopped en')).toBeNull();
  });
  it('a held reason gives the reconnecting branch no alert once the client idles', () => {
    const { plugin, state, notify } = refusedHost();
    const view = render(<RemotePanel plugin={plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toBe('stopped en');
    state.publicStatus = 'idle';
    notify();
    view.rerender(<RemotePanel plugin={plugin} host seats={[1]} reconnecting onJoin={vi.fn()} />);
    expect(screen.getByRole('button', { name: en.remoteRetry })).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.queryByText('stopped en')).toBeNull();
  });
  it('the sentence follows the device language', () => {
    settings.locale = 'ja';
    const { plugin } = refusedHost();
    render(<RemotePanel plugin={plugin} host seats={[1]} onJoin={vi.fn()} />);
    expect(screen.getByRole('alert')).toHaveTextContent('stopped ja');
  });
});
