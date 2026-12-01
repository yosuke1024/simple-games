import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RemoteConnection } from '../remoteGate';
import { en } from '../i18n/en';
import { RemotePanel } from './RemotePanel';

vi.mock('@/state/SettingsContext', () => ({ useSettings: () => ({ locale: 'en' }) }));
vi.mock('@capacitor/share', () => ({ Share: { share: vi.fn().mockResolvedValue(undefined) } }));
afterEach(cleanup);

function connection() {
  let changed = () => {};
  const state: {
    status: RemoteConnection['connectionStatus'];
    links: Array<{ peerId: string; seat: number; link: string }>;
  } = { status: 'idle', links: [] };
  const plugin: RemoteConnection = {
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
        incomingLink="test-invitation"
        onLinkConsumed={consumed}
      />,
    );
    expect(plugin.receiveLink).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(en.remoteWaiting);
  });

  it('keeps a rejected invitation editable and explains failure', async () => {
    const { plugin } = connection();
    vi.mocked(plugin.receiveLink).mockRejectedValue(new Error('legacy-link'));
    render(<RemotePanel plugin={plugin} host={false} onJoin={() => {}} />);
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
