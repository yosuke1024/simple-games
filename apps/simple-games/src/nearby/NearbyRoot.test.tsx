import { isGroupGameId } from '../app/nearbyGameIds';
import { StrictMode, type ReactElement } from 'react';
import type { Match } from './yacht';
import type { GameAdapter } from './gameTypes';
import { act, cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { Setup } from './controller';
import type { Gathering } from './history';
import type { Session, Wire } from './session';
import { CATEGORIES } from './yacht';
import { en } from './i18n/en';
import { NEARBY_GAME_CODES } from '../app/nearbyGameIds';
import { GAME_TITLES } from './games';
import type { NearbyGameId } from './gameTypes';
import { NearbyRoot } from './NearbyRoot';

const clubLaunch: import('./online').OnlineLaunchContext = {
  id: 'launch',
  onlineDisclosureAccepted: true,
  clubId: 'club',
  clubName: 'Club',
  memberId: 'member',
  displayName: 'Host',
  gameId: 'yacht',
  accessToken: 'token',
  expires: Date.now() + 300000,
  clubStoppedText: (l: string) => `stopped ${l}`,
  api: {
    propose: vi.fn(),
    ready: vi.fn(),
    commit: vi.fn(),
    cancel: vi.fn(),
    get: vi.fn(),
    result: vi.fn(),
  },
};
interface FixtureController {
  setup: Setup;
  state: string;
  session: Session;
  peer: Session;
  queue: Array<{ receiver: 'local' | 'peer'; wire: Wire }>;
  start: Mock<() => Promise<void>>;
  connect: Mock<(id: string) => Promise<void>>;
  stop: Mock<() => Promise<void>>;
  block: Mock<() => Promise<void>>;
  establish: () => void;
  flush: () => void;
}

const fixtures = vi.hoisted(() => ({
  controllers: [] as FixtureController[],
  waitStart: vi.fn<() => Promise<void> | undefined>(),
  saved: [] as Gathering[],
  load: vi.fn(),
  remove: vi.fn(),
  clear: vi.fn(),
  block: vi.fn(),
  // 'web' is jsdom's own answer; 'android' and 'ios' are the two apps.
  platform: 'web' as 'web' | 'android' | 'ios',
  peerChatEnabled: false,
  adsRemoved: false,
  locale: 'en' as 'en' | 'ja',
  publishPublic: vi.fn(async () => {}),
  createRemote: vi.fn(),
  adapters: [] as GameAdapter[],
  addListener: vi.fn(),
  notifications: { requestPermission: vi.fn(), getStatus: vi.fn(), configureNearby: vi.fn() },
  radio: { start: vi.fn(), connect: vi.fn(), send: vi.fn(), stop: vi.fn() },
}));

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => fixtures.platform !== 'web',
    getPlatform: () => fixtures.platform,
  },
  registerPlugin: (name: string) =>
    name === 'MatchNotifications' ? fixtures.notifications : fixtures.radio,
}));
vi.mock('@capacitor/app', () => ({ App: { addListener: fixtures.addListener } }));
vi.mock('../services/ads/banner', () => ({
  isNativeAdsPlatform: () => fixtures.platform !== 'web',
  setBannerVisible: vi.fn(async () => undefined),
  onBannerSize: () => () => {},
}));
vi.mock('../monetization/useAdRemoval', () => ({ useAdRemovalActive: () => fixtures.adsRemoved }));
vi.mock('./remoteGate', () => ({
  createRemotePlugin: fixtures.createRemote,
  RemotePanel: () => null,
}));

vi.mock('../state/SettingsContext', async () => {
  const { translate } = await import('../i18n');
  return {
    useSettings: () => ({
      locale: fixtures.locale,
      settings: { reducedMotion: true },
      t: (key: Parameters<typeof translate>[1], vars?: Parameters<typeof translate>[2]) =>
        translate('en', key, vars),
    }),
  };
});
vi.mock('./history', async () => ({
  ...(await vi.importActual<typeof import('./history')>('./history')),
  readLocalHistory: fixtures.load,
  deleteGathering: fixtures.remove,
  clearHistory: fixtures.clear,
  blockIdentity: fixtures.block,
}));

// Native lifecycle and persistence have their own tests. This seam exposes
// asynchronous delivery explicitly while retaining the real admission/chat/game
// protocol, so UI tests cannot bypass mutual Ready by assigning a fake match.
vi.mock('./controller', async () => {
  const { Session } = await import('./session');
  class FakeController {
    state = 'idle';
    reason = 'ended';
    peers: Array<{ id: string; name: string; roomName: string; gameId: NearbyGameId }> = [];
    label = 'F-ABC123';
    code = '123456';
    storageFailed = false;
    gathering: Gathering | null = null;
    session: Session;
    peer: Session;
    queue: FixtureController['queue'] = [];

    constructor(
      readonly setup: Setup,
      private readonly changed: () => void,
      _plugin: unknown,
      adapter: GameAdapter,
    ) {
      fixtures.adapters.push(adapter);
      this.peers = [
        { id: 'peer-1', name: 'P-811234', roomName: 'Friday games', gameId: setup.gameId },
      ];
      this.session = new Session({
        adapter,
        host: setup.host,
        chatEnabled: setup.chatEnabled,
        name: setup.name,
        roomName: setup.host ? setup.roomName : undefined,
        nonce: 'a'.repeat(32),
        identity: 'c'.repeat(32),
        die: () => 6,
        send: (wire) => this.queue.push({ receiver: 'peer', wire }),
        changed: () => {
          if (this.session.paired) {
            this.state = this.session.suspended ? 'reconnecting' : 'room';
            this.gathering ??= {
              id: this.session.sid,
              at: 1000,
              label: this.label,
              roomName: this.session.roomName,
              transport: setup.transport,
              host: setup.host,
              names: this.session.names as [string, string],
              messages: [],
              games: [],
            };
          }
          this.changed();
        },
      });
      this.peer = new Session({
        adapter,
        host: !setup.host,
        chatEnabled: fixtures.peerChatEnabled,
        name: setup.host ? 'Guest' : 'Host',
        roomName: setup.host ? undefined : 'Friday games',
        nonce: 'b'.repeat(32),
        identity: 'd'.repeat(32),
        die: () => 6,
        send: (wire) => this.queue.push({ receiver: 'local', wire }),
        changed: () => {},
      });
      fixtures.controllers.push(this);
    }
    start = vi.fn(async () => {
      this.state = 'discovering';
      this.changed();
      const waiting = fixtures.waitStart();
      if (waiting) await waiting;
    });
    connect = vi.fn(async (_id: string) => this.establish());
    stop = vi.fn(async () => {
      this.session.end('Ended locally', false);
      this.state = 'ended';
      this.changed();
    });
    block = vi.fn(async () => this.stop());
    ready = vi.fn(async () => this.session.ready());
    private rematchPending = false;
    requestRematch() {
      this.rematchPending = true;
      this.session.proposeGame();
    }
    establish() {
      this.state = 'connecting';
      this.session.start();
      this.peer.start();
      this.flush();
    }
    flush() {
      let count = 0;
      while (this.queue.length) {
        if (++count > 100) throw new Error('Unexpected protocol loop');
        const next = this.queue.shift()!;
        (next.receiver === 'local' ? this.session : this.peer).receive(JSON.stringify(next.wire));
      }
      if (this.rematchPending && this.session.gameProposed && !this.session.pending) {
        this.rematchPending = false;
        this.session.ready();
        this.flush();
      }
      this.changed();
    }
  }
  return { NearbyController: FakeController };
});

function savedGathering(): Gathering {
  return {
    id: 'e'.repeat(32),
    at: 1000,
    endedAt: 2000,
    label: 'F-ABC123',
    transport: 'ble',
    host: true,
    names: ['Saved host', 'Saved guest'],
    messages: [
      { id: 'old-1', sender: 'self', text: 'Saved locally', status: 'delivered', at: 1500 },
    ],
    games: [{ round: 1, at: 1400, finished: true, scores: [21, 18] }],
  };
}

beforeEach(() => {
  fixtures.controllers.length = 0;
  fixtures.waitStart.mockReset();
  fixtures.adapters.length = 0;
  fixtures.createRemote
    .mockReset()
    .mockResolvedValue({ publicStatus: 'idle', publishPublic: fixtures.publishPublic });
  fixtures.platform = 'web';
  fixtures.peerChatEnabled = false;
  fixtures.adsRemoved = false;
  fixtures.locale = 'en';
  fixtures.block.mockResolvedValue(undefined);
  fixtures.saved = [];
  vi.clearAllMocks();
  fixtures.addListener.mockResolvedValue({ remove: vi.fn(async () => {}) });
  fixtures.load.mockImplementation(async () => ({
    version: 1,
    identity: 'c'.repeat(32),
    blocked: [],
    gatherings: structuredClone(fixtures.saved),
  }));
  fixtures.remove.mockImplementation(async (id: string) => {
    fixtures.saved = fixtures.saved.filter((g) => g.id !== id);
  });
  fixtures.clear.mockImplementation(async () => {
    fixtures.saved = [];
  });
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(document, 'visibilityState');
});

async function renderNearby(element: ReactElement) {
  let view!: ReturnType<typeof render>;
  await act(async () => {
    view = render(element);
  });
  // This also waits for the real game's lazy import on its first render.
  await waitFor(
    () =>
      expect(
        screen.queryByRole('button', { name: en.create }) ??
          screen.queryByRole('button', { name: en.start }) ??
          screen.queryByRole('button', { name: en.remotePublicStart }),
      ).toBeTruthy(),
    { timeout: 4000 },
  );
  return view;
}

function begin(host = true, chatEnabled = false) {
  fireEvent.click(screen.getByRole('radio', { name: host ? en.create : en.join }));
  fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
    target: { value: '  Player  ' },
  });
  if (host && chatEnabled) fireEvent.click(screen.getByRole('checkbox', { name: en.useChat }));
  fireEvent.click(screen.getByRole('checkbox', { name: en.accept }));
  fireEvent.click(screen.getByRole('button', { name: host ? en.start : en.search }));
  return fixtures.controllers.at(-1)!;
}
function hostRoom(chatEnabled = false) {
  const controller = begin(true, chatEnabled);
  act(() => controller.establish());
  fireEvent.click(screen.getByRole('button', { name: en.approve }));
  act(() => controller.flush());
  act(() => controller.flush());
  return controller;
}

describe('Nearby Play user flows', () => {
  it('reserves one remote waiting banner outside scrolling content and releases it when hidden or play begins', async () => {
    fixtures.platform = 'android';
    const props = { gameId: 'yacht' as const, onExit: () => {}, onlineLaunch: clubLaunch };
    const view = await renderNearby(<NearbyRoot {...props} />);
    expect(screen.queryByRole('radio', { name: en.remoteInternet })).toBeNull();
    let slot = view.container.querySelector('.banner-slot')!;
    expect(slot).not.toBeNull();
    expect(slot.parentElement).toHaveClass('nearby-ad-waiting');
    expect(view.container.querySelector('.nearby-content')!.contains(slot)).toBe(false);
    view.rerender(<NearbyRoot {...props} visible={false} />);
    expect(view.container.querySelector('.banner-slot')).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-sg-app-banner');
    view.rerender(<NearbyRoot {...props} visible />);
    expect(view.container.querySelectorAll('.banner-slot')).toHaveLength(1);
    fixtures.adsRemoved = true;
    view.rerender(<NearbyRoot {...props} visible />);
    expect(view.container.querySelector('.banner-slot')).toBeNull();
    fixtures.adsRemoved = false;
    view.rerender(<NearbyRoot {...props} visible />);
    expect(screen.queryByRole('textbox', { name: en.name })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: en.accept })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    });
    const controller = fixtures.controllers.at(-1)!;
    act(() => {
      controller.establish();
      controller.session.approve();
      controller.flush();
      controller.flush();
    });
    expect(view.container.querySelectorAll('.banner-slot')).toHaveLength(1);
    act(() => {
      controller.session.proposeGame();
      controller.flush();
      controller.session.ready();
      controller.peer.ready();
      controller.flush();
    });
    expect(controller.session.match).not.toBeNull();
    slot = view.container.querySelector('.banner-slot')!;
    expect(slot).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-sg-app-banner');
  });
  it('uses the Club-selected guest room directly without a role, name, consent, or search step', async () => {
    const selected = {
      id: 'selected-room',
      game: 'yacht' as const,
      protocol: 7,
      capacity: 2,
      humans: 1,
      chatEnabled: false,
      hostKey: 'key',
      expires: Date.now() + 10000,
    };
    await act(async () => {
      render(
        <NearbyRoot
          gameId="yacht"
          onExit={() => {}}
          onlineLaunch={{ ...clubLaunch, initialListing: selected }}
        />,
      );
    });
    await waitFor(() => expect(fixtures.controllers).toHaveLength(1));
    expect(fixtures.controllers[0]!.setup).toMatchObject({
      host: false,
      name: 'Host',
      transport: 'remote',
    });
    expect(fixtures.controllers[0]!.start).toHaveBeenCalledOnce();
    expect(screen.queryByRole('textbox', { name: en.name })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: en.accept })).toBeNull();
    expect(screen.queryByRole('button', { name: en.remotePublicSearch })).toBeNull();
    expect(fixtures.publishPublic).not.toHaveBeenCalled();
  });
  it('publishes a Club host from one action without a chat setting', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} onlineLaunch={clubLaunch} />);
    expect(screen.queryByRole('checkbox', { name: en.useChat })).not.toBeInTheDocument();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    });
    expect(fixtures.publishPublic).toHaveBeenCalledExactlyOnceWith({
      language: 'en',
      chatEnabled: false,
      seats: [1],
      humans: 1,
    });
    expect(fixtures.controllers[0]!.session.match).toBeNull();
  });

  it('shrinks the waiting content viewport for a keyboard without removing the reserved slot', async () => {
    fixtures.platform = 'android';
    const original = Object.getOwnPropertyDescriptor(window, 'visualViewport');
    const viewport = Object.assign(new EventTarget(), { height: 700 });
    Object.defineProperty(window, 'visualViewport', { configurable: true, value: viewport });
    try {
      const view = await renderNearby(
        <NearbyRoot gameId="yacht" onlineLaunch={clubLaunch} onExit={() => {}} />,
      );
      const frame = view.container.querySelector('.nearby-ad-waiting')!;
      expect(frame).toHaveStyle({ maxHeight: '700px' });
      act(() => {
        viewport.height = 280;
        viewport.dispatchEvent(new Event('resize'));
      });
      expect(frame).toHaveStyle({ maxHeight: '280px' });
      expect(view.container.querySelectorAll('.banner-slot')).toHaveLength(1);
    } finally {
      if (original) Object.defineProperty(window, 'visualViewport', original);
      else Reflect.deleteProperty(window, 'visualViewport');
    }
  });

  it('hides filtered legacy text without rewriting it, but previews the specifically reported original', async () => {
    const offensive = 'send nudes';
    fixtures.saved = [
      {
        ...savedGathering(),
        roomName: offensive,
        messages: [
          { id: 'old-peer', sender: 'peer', text: offensive, at: 1500, status: 'delivered' },
        ],
      },
    ];
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: new RegExp(en.contentHidden) }));
    expect(screen.queryByText(offensive)).not.toBeInTheDocument();
    expect(screen.getAllByText(en.contentHidden)).toHaveLength(2);
    fireEvent.click(within(screen.getByRole('article')).getByRole('button', { name: en.report }));
    expect(
      (screen.getByRole('textbox', { name: en.reportContent }) as HTMLTextAreaElement).value,
    ).toContain(offensive);
    expect(fixtures.saved[0]!.roomName).toBe(offensive);
    expect(fixtures.saved[0]!.messages[0]!.text).toBe(offensive);
    expect(fixtures.remove).not.toHaveBeenCalled();
  });

  it('can report and block an unapproved peer without admitting them', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = begin();
    act(() => controller.establish());
    expect(controller.session.paired).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: en.report }));
    expect(
      (screen.getByRole('textbox', { name: en.reportContent }) as HTMLTextAreaElement).value,
    ).toContain('Guest');
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: en.block }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: en.block }),
      );
    });
    expect(controller.block).toHaveBeenCalledOnce();
    expect(controller.session.paired).toBe(false);
    expect(controller.state).toBe('ended');
  });

  it('blocks a saved peer after leaving, reports only the selected message, and keeps legacy history readable', async () => {
    fixtures.saved = [
      {
        ...savedGathering(),
        peerIdentity: 'd'.repeat(32),
        messages: [
          {
            id: 'peer-message',
            sender: 'peer',
            text: 'Selected peer message',
            at: 1700,
            status: 'delivered',
          },
          {
            id: 'private-message',
            sender: 'self',
            text: 'Unselected private text',
            at: 1800,
            status: 'delivered',
          },
        ],
      },
    ];
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: /Saved host/ }));
    fireEvent.click(
      within(screen.getByText('Selected peer message').closest('article')!).getByRole('button', {
        name: en.report,
      }),
    );
    const evidence = (
      screen.getByRole('textbox', { name: en.reportContent }) as HTMLTextAreaElement
    ).value;
    expect(evidence).toContain('Selected peer message');
    expect(evidence).not.toContain('Unselected private text');
    expect(evidence).not.toContain('d'.repeat(32));
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: en.blockPlayer }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: en.blockPlayer }),
      );
    });
    expect(fixtures.block).toHaveBeenCalledExactlyOnceWith('d'.repeat(32));
    expect(screen.getByRole('status')).toHaveTextContent(en.blocked);
    expect(fixtures.controllers).toHaveLength(0);
    expect(fixtures.radio.start).not.toHaveBeenCalled();
    expect(fixtures.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    fixtures.saved = [savedGathering()];
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    // The prior list stays visible during reload. Await the new fixture before
    // selecting its identically named row, rather than opening the old peer.
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.history }));
    });
    fireEvent.click(await screen.findByRole('button', { name: /Saved host/ }));
    expect(screen.queryByRole('button', { name: en.blockPlayer })).not.toBeInTheDocument();
    expect(screen.getByText('Saved locally')).toBeVisible();
  });

  it('keeps the history and block action available if saving a local block fails', async () => {
    fixtures.saved = [{ ...savedGathering(), peerIdentity: 'd'.repeat(32) }];
    fixtures.block.mockRejectedValueOnce(new Error('disk full'));
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: /Saved host/ }));
    fireEvent.click(screen.getByRole('button', { name: en.blockPlayer }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: en.blockPlayer }),
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent(en.storageError);
    expect(screen.queryByText(en.blocked)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.blockPlayer })).toBeEnabled();
    expect(screen.getByText('Saved locally')).toBeVisible();
  });

  it('leaves older saved entries accessible even with a date beyond the device calendar', async () => {
    fixtures.saved = [{ ...savedGathering(), at: Number.MAX_SAFE_INTEGER, roomName: 'Local room' }];
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: /Local room/ }));
    expect(screen.getByText('Saved locally')).toBeVisible();
    expect(fixtures.remove).not.toHaveBeenCalled();
  });

  it('opens older gatherings on demand and keeps the expanded list after visiting one', async () => {
    fixtures.saved = Array.from({ length: 42 }, (_, i) => ({
      ...savedGathering(),
      id: i.toString(16).padStart(32, '0'),
      roomName: 'Room ' + (i + 1),
    }));
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    const filter = await screen.findByRole('searchbox');
    const reads = fixtures.load.mock.calls.length;
    expect(screen.queryByText('Room 13')).toBeNull();
    fireEvent.change(filter, { target: { value: 'Room 42' } });
    expect(screen.getByText('Room 42')).toBeVisible();
    fireEvent.change(filter, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: en.historyOlder }));
    const row = () => screen.getByRole('button', { name: /Room 13 / });
    expect(row()).toHaveFocus();
    fireEvent.click(row());
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(row()).toHaveFocus();
    expect(fixtures.load).toHaveBeenCalledTimes(reads);
  });

  it('filters by gathering and game only, restores the list and discloses long history on request', async () => {
    const entry = savedGathering();
    fixtures.saved = Array.from({ length: 12 }, (_, index) => ({
      ...entry,
      id: index.toString(16).padStart(32, '0'),
      roomName: index === 11 ? 'Friday night' : 'Lakeside ' + index,
      messages: Array.from({ length: 60 }, (_, j) => ({
        ...entry.messages[0]!,
        id: 'm' + j,
        text: 'Text number ' + j,
      })),
      games: Array.from({ length: 40 }, (_, j) => ({ ...entry.games[0]!, round: j + 1 })),
    }));
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    const filter = () => screen.getByRole('searchbox', { name: en.historyFilter });
    await screen.findByRole('searchbox');
    const reads = fixtures.load.mock.calls.length;
    for (const value of ['Text number', 'Saved host']) {
      fireEvent.change(filter(), { target: { value } });
      expect(screen.getByText(en.historyNoMatch)).toBeVisible();
      expect(screen.queryByRole('button', { name: en.clear })).toBeNull();
    }
    fireEvent.change(filter(), { target: { value: 'ｙａｃｈｔ' } });
    expect(screen.getAllByRole('button', { name: /Lakeside/ })).toHaveLength(11);
    fireEvent.change(filter(), { target: { value: 'friday' } });
    const open = () => screen.getByRole('button', { name: /Friday night/ });
    fireEvent.keyDown(filter(), { key: 'Enter' });
    expect(open()).toHaveFocus();
    fireEvent.click(open());
    expect(screen.queryByText('Text number 0')).toBeNull();
    expect(screen.getByText('Text number 59')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Yacht · 40' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Yacht · 1' })).toBeNull();
    for (const key of ['historyEarlierRounds', 'historyEarlierMessages'] as const) {
      for (let i = 0; i < 10; i++) {
        const more = screen.queryByRole('button', { name: en[key] });
        if (!more) break;
        fireEvent.click(more);
      }
    }
    expect(screen.getByText('Text number 0')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Yacht · 1' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: en.delete }));
    expect(within(screen.getByRole('alertdialog')).getByText('Friday night')).toBeVisible();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(filter()).toHaveValue('friday');
    expect(open()).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(filter()).toHaveValue('');
    expect(screen.getByRole('button', { name: en.clear })).toBeVisible();
    expect(fixtures.load).toHaveBeenCalledTimes(reads);
  });

  it('cancels a slow history read and ignores its result on the next visit', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    let finish!: (value: unknown) => void;
    fixtures.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const open = () => fireEvent.click(screen.getByRole('button', { name: en.history }));
    open();
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByText(en.historyEmpty)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(screen.getByRole('textbox', { name: en.name })).toBeEnabled();
    await act(async () => {
      open();
    });
    await act(async () => finish({ blocked: [], gatherings: [savedGathering()] }));
    expect(screen.getByText(en.historyEmpty)).toBeVisible();
    expect(screen.queryByText(/Saved host/)).toBeNull();
    expect(fixtures.controllers).toHaveLength(0);
  });

  it('retries a failed history read from the list and never re-reads just to show a deletion', async () => {
    fixtures.saved = [savedGathering()];
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fixtures.load.mockRejectedValueOnce(new Error('read failed'));
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    expect(await screen.findByRole('alert')).toHaveTextContent(en.storageError);
    expect(screen.queryByText(en.historyEmpty)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Saved host/ }));
    const reads = fixtures.load.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: en.delete }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: en.delete }),
      );
    });
    expect(fixtures.load).toHaveBeenCalledTimes(reads);
    expect(screen.getByText(en.historyEmpty)).toBeVisible();
    expect(fixtures.controllers).toHaveLength(0);
  });

  it('keeps local history next to Back and returns to the same editable setup with one Back press', async () => {
    const exit = vi.fn();
    await renderNearby(<NearbyRoot gameId="yacht" onExit={exit} />);
    const name = screen.getByRole('textbox', { name: en.name });
    fireEvent.change(name, { target: { value: '🌻'.repeat(25) } });
    expect(name).toHaveAttribute('aria-invalid', 'true');
    fireEvent.change(name, { target: { value: 'Tester' } });
    expect(name).toHaveAccessibleDescription(en.nameHint);
    fireEvent.keyDown(window, { key: 'Escape', isComposing: true });
    expect(exit).not.toHaveBeenCalled();
    const history = () =>
      within(screen.getByRole('banner')).getByRole('button', { name: en.history });
    await act(async () => {
      fireEvent.click(history());
    });
    expect(screen.getByRole('heading', { name: en.history })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(history()).toHaveFocus();
    expect(screen.getByRole('textbox', { name: en.name })).toHaveValue('Tester');
    expect(fixtures.controllers).toHaveLength(0);
  });

  it('generates an editable gathering name and keeps it separate from player names', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: en.create }));
    const roomName = screen.getByRole('textbox', { name: en.roomName });
    expect((roomName as HTMLInputElement).value).toMatch(/^Yacht \d{4}$/);
    expect(screen.getAllByRole('radio')).toHaveLength(4); // Role and Bluetooth/LAN share one setup screen; online still starts in Club House.
    fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
      target: { value: 'Yosuke' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: en.accept }));
    for (const invalid of ['', 'x'.repeat(25)]) {
      fireEvent.change(roomName, { target: { value: invalid } });
      expect(screen.getByRole('button', { name: en.start })).toBeDisabled();
    }
    fireEvent.change(roomName, { target: { value: '  Friday games  ' } });
    fireEvent.click(screen.getByRole('button', { name: en.start }));
    const controller = fixtures.controllers.at(-1)!;
    expect(controller.setup).toMatchObject({ name: 'Yosuke', roomName: 'Friday games' });
    expect(screen.getByRole('heading', { name: 'Friday games' })).toBeVisible();
    act(() => controller.establish());
    fireEvent.click(screen.getByRole('button', { name: en.approve }));
    act(() => controller.flush());
    expect(controller.session.names).toEqual(['Yosuke', 'Guest']);
    expect(screen.getByRole('heading', { name: 'Friday games' })).toBeVisible();
  });

  it.each([true, false])('prefills a locally saved display name in host=%s setup', async (host) => {
    fixtures.load.mockResolvedValue({ displayName: 'Remembered player', gatherings: [] });
    await renderNearby(<NearbyRoot gameId="nim" onExit={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: host ? en.create : en.join }));
    });
    expect(screen.getByRole('textbox', { name: en.name })).toHaveValue('Remembered player');
    expect(fixtures.controllers).toHaveLength(0);
  });

  it('does not overwrite an edited or cleared display name when storage finishes loading', async () => {
    let finish!: (value: unknown) => void;
    fixtures.load.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: en.create }));
    const name = screen.getByRole('textbox', { name: en.name });
    fireEvent.change(name, { target: { value: 'New player' } });
    fireEvent.change(name, { target: { value: '' } });
    await act(async () => {
      finish({ displayName: 'Old player' });
    });
    expect(name).toHaveValue('');
  });

  it('shows gathering names in new histories and keeps personal names in the transcript', async () => {
    fixtures.saved = [{ ...savedGathering(), roomName: 'Friday games' }];
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.history }));
    });
    fireEvent.click(screen.getByRole('button', { name: /Friday games/ }));
    expect(screen.getByRole('heading', { name: 'Friday games' })).toBeVisible();
    expect(screen.getByText('Saved host · Saved guest')).toBeVisible();
    expect(screen.getByText('Saved host', { selector: 'strong' })).toBeVisible();
  });

  it.each((Object.keys(NEARBY_GAME_CODES) as NearbyGameId[]).filter((id) => !isGroupGameId(id)))(
    'prepares and starts %s through its real game adapter and board',
    async (gameId) => {
      await renderNearby(<NearbyRoot gameId={gameId} onExit={() => {}} />);
      expect(screen.getByRole('heading', { name: GAME_TITLES[gameId] })).toBeInTheDocument();
      const c = hostRoom(false);
      expect(c.session.gameId).toBe(gameId);
      expect(c.peer.gameId).toBe(gameId);
      expect(c.session.match).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: en.ready }));
      act(() => {
        c.flush();
        c.peer.ready();
        c.flush();
      });
      expect(c.session.match?.gameId).toBe(gameId);
      expect(c.session.adapter.isView(c.session.match!.state)).toBe(true);
      expect(c.peer.adapter.isView(c.peer.match!.state)).toBe(true);
      expect(c.session.result).toEqual(c.peer.result);
      expect(screen.getByRole('region', { name: GAME_TITLES[gameId] })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: en.chat })).not.toBeInTheDocument();
    },
  );

  it('opens home and local history without constructing a connection or starting radios', async () => {
    fixtures.saved = [savedGathering()];
    const exit = vi.fn();
    await renderNearby(<NearbyRoot gameId="yacht" onExit={exit} />);
    expect(fixtures.controllers).toHaveLength(0);
    expect(fixtures.load).toHaveBeenCalledOnce(); // Saved display name is restored without opening a radio.
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: /Saved host · Saved guest/ }));
    expect(screen.getByText('Saved locally')).toBeInTheDocument();
    expect(screen.getByText(en.historyReadOnly)).toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(fixtures.controllers).toHaveLength(0);
    expect(fixtures.radio.start).not.toHaveBeenCalled();
    expect(fixtures.radio.connect).not.toHaveBeenCalled();
    expect(fixtures.radio.send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(exit).toHaveBeenCalledOnce();
  });

  it.each([true, false])(
    'requires a valid name and conduct consent before %s host setup starts',
    async (host) => {
      await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
      fireEvent.click(screen.getByRole('radio', { name: host ? en.create : en.join }));
      const start = screen.getByRole('button', { name: host ? en.start : en.search });
      expect(start).toBeDisabled();
      expect(screen.getAllByRole('textbox')).toHaveLength(host ? 2 : 1);
      expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
      fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
        target: { value: 'Player' },
      });
      expect(start).toBeDisabled();
      fireEvent.click(screen.getByRole('checkbox', { name: en.accept }));
      fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
        target: { value: 'x'.repeat(25) },
      });
      expect(start).toBeDisabled();
      expect(fixtures.controllers).toHaveLength(0);
      fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
        target: { value: '  Player  ' },
      });
      fireEvent.click(start);
      expect(fixtures.controllers).toHaveLength(1);
      expect(fixtures.controllers[0]?.setup).toMatchObject({
        host,
        name: 'Player',
        transport: 'ble',
      });
      expect(fixtures.controllers[0]?.start).toHaveBeenCalledOnce();
      expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    },
  );

  it('defaults hosting to no chat, keeps that policy fixed, and still prepares and plays Yacht', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('radio', { name: en.create }));
    const toggle = screen.getByRole('checkbox', { name: en.useChat });
    expect(toggle).not.toBeChecked();
    expect(toggle).toHaveAccessibleDescription(en.chatSettingHint);
    fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
      target: { value: 'Player' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: en.accept }));
    fireEvent.click(screen.getByRole('button', { name: en.start }));
    const controller = fixtures.controllers.at(-1)!;
    expect(controller.setup.chatEnabled).toBe(false);
    expect(screen.queryByRole('checkbox', { name: en.useChat })).not.toBeInTheDocument();

    act(() => controller.establish());
    expect(screen.getByText(en.chatOff)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.ready })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.approve }));
    act(() => controller.flush());
    act(() => controller.flush());
    expect(screen.getByText(en.chatOff)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
    expect(screen.queryByRole('button', { name: en.chat })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.unreadChat })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    fireEvent.click(screen.getByText(en.room));
    expect(screen.queryByRole('button', { name: en.hideChat })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.showChat })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.block })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.dissolve })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: en.ready }));
    act(() => {
      controller.peer.ready();
      controller.flush();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Roll/ }));
    act(() => controller.flush());
    expect(controller.session.match!.revision).toBe(1);
    expect(controller.peer.match).toEqual(controller.session.match);
    expect(screen.queryByRole('button', { name: en.chat })).not.toBeInTheDocument();
  });

  it.each([false, true])(
    'shows the host’s chat policy before guest Ready (chat=%s)',
    async (chatEnabled) => {
      fixtures.peerChatEnabled = chatEnabled;
      await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
      fireEvent.click(screen.getByRole('radio', { name: en.join }));
      expect(screen.queryByRole('checkbox', { name: en.useChat })).not.toBeInTheDocument();
      expect(screen.queryByText(en.chatSettingHint)).not.toBeInTheDocument();
      fireEvent.change(screen.getByRole('textbox', { name: en.name }), {
        target: { value: 'Guest' },
      });
      fireEvent.click(screen.getByRole('checkbox', { name: en.accept }));
      fireEvent.click(screen.getByRole('button', { name: en.search }));
      expect(screen.queryByText(en.chatOn)).not.toBeInTheDocument();
      expect(screen.queryByText(en.chatOff)).not.toBeInTheDocument();
      const controller = fixtures.controllers.at(-1)!;
      fireEvent.click(screen.getByRole('button', { name: /Friday games/ }));
      expect(screen.getByText(chatEnabled ? en.chatOn : en.chatOff)).toBeInTheDocument();
      expect(screen.queryByRole('checkbox', { name: en.useChat })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: en.ready })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: en.chat })).not.toBeInTheDocument();

      act(() => {
        controller.peer.approve();
        controller.flush();
      });
      act(() => controller.flush());
      expect(controller.session.chatEnabled).toBe(chatEnabled);
      expect(screen.getByText(chatEnabled ? en.chatOn : en.chatOff)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
      if (chatEnabled) expect(screen.getByRole('button', { name: en.chat })).toBeInTheDocument();
      else expect(screen.queryByRole('button', { name: en.chat })).not.toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
    },
  );

  it('opens game preparation after approval and keeps chat an optional panel', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = begin(true, true);
    expect(controller.setup.chatEnabled).toBe(true);
    act(() => controller.establish());
    expect(screen.getByText(en.chatOn)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: en.useChat })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Guest wants to join' })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.approve }));
    expect(screen.getByRole('button', { name: en.approve })).toBeDisabled();
    expect(screen.getByRole('button', { name: en.reject })).toBeDisabled();
    expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
    act(() => controller.flush());
    expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
    expect(screen.queryByRole('button', { name: en.propose })).not.toBeInTheDocument();
    expect(controller.session.localReady).toBe(false);
    expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    fireEvent.change(screen.getByRole('textbox', { name: en.message }), {
      target: { value: 'Hello nearby' },
    });
    fireEvent.click(screen.getByRole('button', { name: en.send }));
    expect(screen.getByText(en.sending)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.send })).toBeDisabled();
    expect(controller.session.match).toBeNull();
    act(() => controller.flush());
    expect(screen.getByText(en.delivered)).toBeInTheDocument();
    expect(controller.peer.messages[0]?.text).toBe('Hello nearby');
    expect(screen.queryByRole('button', { name: en.roll })).not.toBeInTheDocument();
  });

  it('lets a joining player choose a gathering and wait without an approval button or join comment', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = begin(false);
    fireEvent.click(screen.getByRole('button', { name: /Friday games/ }));
    expect(controller.connect).toHaveBeenCalledWith('peer-1');
    expect(screen.getByRole('heading', { name: en.awaiting })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: en.approve })).not.toBeInTheDocument();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    act(() => {
      controller.peer.approve();
      controller.flush();
    });
    expect(screen.queryByRole('textbox', { name: en.message })).not.toBeInTheDocument();
    act(() => controller.flush());
    expect(controller.peer.gameProposed).toBe(true);
    expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: en.ready }));
    act(() => {
      controller.peer.ready();
      controller.flush();
      controller.peer.act({ kind: 'roll' });
      controller.flush();
      controller.peer.act({ kind: 'score', category: 'choice' });
      controller.flush();
    });
    expect(screen.getByText('Player 0 · Host 30')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Roll/ }));
    act(() => controller.flush());
    const choice = screen.getByRole('button', { name: /^Choice: 30 if taken now; Host: 30/ });
    expect(choice.querySelector('.yt-box-points')).toHaveTextContent('30');
    expect(choice.querySelector('.yt-box-cpu')).toHaveTextContent('30');
    fireEvent.click(screen.getByRole('button', { name: /^Yacht: 50 if taken now; Host:/ }));
    act(() => controller.flush());
    expect((controller.session.match!.state as Match).scores[1][11]).toBe(50);
    expect((controller.session.match!.state as Match).scores[0][11]).toBeNull();
    expect(screen.getByText('Player 50 · Host 30')).toBeInTheDocument();
    expect(screen.getAllByText(en.opponent)).toHaveLength(2);
    expect(screen.queryByText('CPU')).not.toBeInTheDocument();
  });

  it('requires both Ready, preserves chat across panels and a full match, and returns to the same gathering', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom(true);
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    fireEvent.change(screen.getByRole('textbox', { name: en.message }), {
      target: { value: 'Before the game' },
    });
    fireEvent.click(screen.getByRole('button', { name: en.send }));
    act(() => controller.flush());
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    act(() => controller.flush());
    fireEvent.click(screen.getByRole('button', { name: en.ready }));
    expect(controller.session.match).toBeNull();
    expect(screen.getByRole('button', { name: en.waitingReady })).toBeDisabled();
    act(() => {
      controller.peer.ready();
      controller.flush();
    });
    expect(screen.getByRole('button', { name: /^Roll/ })).toBeEnabled();
    expect(screen.getByRole('group', { name: 'Dice' }).querySelectorAll('.yt-pip')).toHaveLength(
      45,
    );
    expect(
      screen.getByRole('group', { name: 'Score sheet' }).querySelectorAll('.yt-box'),
    ).toHaveLength(12);
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Roll/ }));
    expect(screen.getByRole('button', { name: en.pending })).toBeDisabled();
    act(() => controller.flush());
    const revision = controller.session.match!.revision;
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    expect(screen.getByText('Before the game')).toBeInTheDocument();
    expect(controller.session.match!.revision).toBe(revision);
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    act(() => {
      for (const category of CATEGORIES) {
        for (const actor of [controller.session, controller.peer]) {
          if ((actor.match!.state as Match).rolls === 0) {
            actor.act({ kind: 'roll' });
            controller.flush();
          }
          actor.act({ kind: 'score', category });
          controller.flush();
        }
      }
    });
    expect(controller.session.matchComplete).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(en.draw);
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    expect(screen.getByText('Before the game')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.message })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    fireEvent.click(screen.getByRole('button', { name: en.rematch }));
    act(() => controller.flush());
    expect(screen.getByRole('button', { name: en.waitingReady })).toBeDisabled();
    expect(controller.session.match!.round).toBe(1);
    act(() => {
      controller.peer.ready();
      controller.flush();
    });
    expect(controller.session.match!.round).toBe(2);
    expect(controller.session.match!.revision).toBe(0);
    expect(controller.session.messages[0]?.text).toBe('Before the game');
  });

  it('confirms leaving, supports cancellation, and leaves local history intact', async () => {
    fixtures.saved = [savedGathering()];
    const before = structuredClone(fixtures.saved);
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom();
    fireEvent.click(screen.getByRole('button', { name: en.dissolve }));
    const dialog = screen.getByRole('alertdialog', { name: en.leaveTitle });
    expect(within(dialog).getByText(en.leaveBody)).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole('button', { name: en.cancel }));
    expect(controller.stop).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: en.dissolve }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: en.leave }),
    );
    await screen.findByRole('heading', { name: en.ended });
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(fixtures.clear).not.toHaveBeenCalled();
    expect(fixtures.remove).not.toHaveBeenCalled();
    expect(fixtures.saved).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: en.retry.replace('{game}', 'Yacht') }));
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    expect(
      await screen.findByRole('button', { name: /Saved host · Saved guest/ }),
    ).toBeInTheDocument();
  });

  it('retains the shared Yacht board and chat during reconnection, then resumes the same turn', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom(true);
    act(() => {
      controller.peer.sendChat('Still here');
      controller.flush();
      controller.session.proposeGame();
      controller.flush();
      controller.session.ready();
      controller.peer.ready();
      controller.flush();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Roll/ }));
    act(() => controller.flush());
    const firstDie = screen.getByRole('button', { name: 'Die 1: 6' });
    fireEvent.click(firstDie);
    act(() => controller.flush());
    expect(firstDie).toHaveAccessibleName('Die 1: 6, held');
    const before = structuredClone(controller.session.match);
    act(() => controller.session.suspend());
    expect(screen.getAllByText(en.reconnecting).length).toBeGreaterThan(0);
    for (const button of within(screen.getByRole('group', { name: 'Dice' })).getAllByRole('button'))
      expect(button).toBeDisabled();
    for (const button of within(screen.getByRole('group', { name: 'Score sheet' })).getAllByRole(
      'button',
    ))
      expect(button).toBeDisabled();
    fireEvent.keyDown(window, { key: 'r' });
    fireEvent.click(firstDie);
    expect(controller.session.match).toEqual(before);
    fireEvent.click(screen.getByRole('button', { name: en.unreadChat }));
    expect(screen.getByText('Still here')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: en.message })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    expect(screen.getByRole('button', { name: 'Die 1: 6, held' })).toBeDisabled();
    act(() => controller.session.resume());
    expect(screen.queryByText(en.reconnecting)).not.toBeInTheDocument();
    expect(controller.session.match).toEqual(before);
    expect(screen.getByRole('button', { name: /^Roll/ })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: /^Choice: 30 if taken now; Guest:/ }));
    act(() => controller.flush());
    expect((controller.session.match!.state as Match).scores[0][10]).toBe(30);
    expect((controller.peer.match!.state as Match).scores[0][10]).toBe(30);
    expect(screen.getByRole('button', { name: /^Choice: scored 30; Guest:/ })).toBeDisabled();
    expect(screen.queryByText('CPU')).not.toBeInTheDocument();
    expect(controller.stop).not.toHaveBeenCalled();
  });

  it('keeps a live game when leaving its screen and ignores hidden keyboard and native back events', async () => {
    fixtures.platform = 'android';
    const exit = vi.fn();
    const activeChanged = vi.fn();
    const registerStop = vi.fn<(stop: (() => Promise<void>) | null) => void>();
    const view = await renderNearby(
      <NearbyRoot
        gameId="yacht"
        onExit={exit}
        onActiveChange={activeChanged}
        onRegisterStop={registerStop}
      />,
    );
    const controller = hostRoom(true);
    act(() => {
      controller.session.ready();
      controller.peer.ready();
      controller.flush();
    });
    fireEvent.click(screen.getByRole('button', { name: /^Roll/ }));
    act(() => controller.flush());
    const before = structuredClone(controller.session.match);
    const oldBack = fixtures.addListener.mock.calls
      .filter(([event]) => event === 'backButton')
      .at(-1)![1] as () => void;
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    act(oldBack);
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    expect(exit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    expect(exit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    expect(exit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(exit).toHaveBeenCalledOnce();
    expect(controller.stop).not.toHaveBeenCalled();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    view.rerender(
      <NearbyRoot
        gameId="yacht"
        onExit={exit}
        visible={false}
        onActiveChange={activeChanged}
        onRegisterStop={registerStop}
      />,
    );
    expect(screen.queryByRole('heading')).not.toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(window, { key: 'r' });
    fireEvent.keyDown(window, { key: '1' });
    act(oldBack);
    expect(exit).toHaveBeenCalledOnce();
    expect(controller.session.match).toEqual(before);
    expect(controller.stop).not.toHaveBeenCalled();
    expect(activeChanged.mock.calls.map(([active]) => active)).toEqual([false, true]);
    expect(registerStop).toHaveBeenCalledTimes(1);
    view.rerender(
      <NearbyRoot
        gameId="yacht"
        onExit={exit}
        visible
        onActiveChange={activeChanged}
        onRegisterStop={registerStop}
      />,
    );
    expect(screen.getByRole('button', { name: /^Roll/ })).toBeEnabled();
    expect(controller.session.match).toEqual(before);
    expect(fixtures.controllers).toHaveLength(1);
    // The app can await this before clearing local history, even while the view is retained.
    const stop = registerStop.mock.calls[0]![0]!;
    await act(async () => {
      await stop();
    });
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(activeChanged.mock.calls.map(([active]) => active)).toEqual([false, true, false]);
    view.unmount();
    expect(registerStop).toHaveBeenLastCalledWith(null);
    expect(activeChanged).toHaveBeenLastCalledWith(false);
  });

  it('keeps a draft safe during composition, validation and a pending send, even for direct submits', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom(true);
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    const draft = screen.getByRole('textbox', { name: en.message });
    const form = draft.closest('form')!;
    const send = vi.spyOn(controller.session, 'sendChat');
    const change = (value: string) => fireEvent.change(draft, { target: { value } });
    change('🎯'.repeat(161));
    expect(screen.getByText('161 / 160')).toBeVisible();
    expect(draft).toHaveAttribute('aria-invalid', 'true');
    fireEvent.submit(form);
    expect(send).not.toHaveBeenCalled();
    change('🎯'.repeat(160));
    expect(draft).not.toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: en.send })).toBeEnabled();
    fireEvent.compositionStart(draft);
    change('いま');
    fireEvent.submit(form);
    expect(send).not.toHaveBeenCalled();
    fireEvent.compositionEnd(draft);
    change(' 今 ');
    fireEvent.submit(form);
    expect(send).toHaveBeenCalledExactlyOnceWith('今');
    change('あとで');
    fireEvent.submit(form);
    expect(send).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    expect(screen.getByRole('textbox', { name: en.message })).toHaveValue('あとで');
    act(() => controller.flush());
    expect(screen.getByRole('button', { name: en.send })).toBeEnabled();
  });

  it('stops at the chat limit without submitting a message that would close the session', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom(true);
    const session = controller.session;
    for (let i = 0; i < 1000; i++)
      session.messages.push({
        id: 'message-' + i,
        sender: 'peer',
        text: 'Message ' + i,
        status: 'delivered',
      });
    const send = vi.spyOn(session, 'sendChat');
    fireEvent.click(screen.getByRole('button', { name: en.chat }));
    expect(screen.getByText(en.chatFull)).toBeVisible();
    expect(screen.getByText('Message 999')).toBeVisible();
    expect(screen.queryByText('Message 2')).toBeNull();
    expect(screen.getAllByRole('article').length).toBeLessThan(30);
    fireEvent.click(screen.getByRole('button', { name: en.historyEarlierMessages }));
    expect(screen.getAllByRole('article').length).toBeGreaterThan(30);
    const input = screen.getByRole('textbox', { name: en.message });
    fireEvent.change(input, { target: { value: 'Are we there?' } });
    fireEvent.submit(input.closest('form')!);
    expect(send).not.toHaveBeenCalled();
    expect(session.paired).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
  });

  it('keeps a reader in place while a message arrives and marks it seen only at the tail', async () => {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom(true);
    const inbound = (value: string) =>
      act(() => {
        controller.peer.sendChat(value);
        controller.flush();
      });
    inbound('Earlier');
    fireEvent.click(screen.getByRole('button', { name: en.unreadChat }));
    const log = screen.getByRole('log');
    Object.defineProperties(log, { scrollHeight: { value: 880 }, clientHeight: { value: 200 } });
    log.scrollTop = 350;
    fireEvent.scroll(log);
    inbound('Newest');
    expect(log.scrollTop).toBe(350);
    const toggle = screen.getByRole('button', { name: en.closeChat });
    expect(toggle).toHaveAttribute('data-unread', 'true');
    fireEvent.click(screen.getByRole('button', { name: en.chatLatest }));
    expect(toggle).toHaveAttribute('data-unread', 'false');
    expect(log).toHaveFocus();
    expect(log.scrollTop).toBeGreaterThanOrEqual(680);
    fireEvent.click(screen.getByRole('button', { name: en.hideChat }));
    inbound('Do not show');
    expect(screen.queryByText('Do not show')).toBeNull();
    expect(toggle).toHaveAttribute('data-unread', 'false');
    fireEvent.click(screen.getByRole('button', { name: en.showChat }));
    expect(screen.getByText('Do not show')).toBeVisible();
    expect(screen.queryByRole('button', { name: en.chatLatest })).toBeNull();
  });

  it('shows a quiet unread mark without replacing the game and does not read chat while hidden', async () => {
    const view = await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    const controller = hostRoom(true);
    act(() => {
      controller.peer.sendChat('First message');
      controller.flush();
    });
    expect(screen.getByRole('button', { name: en.ready })).toBeInTheDocument();
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    const chat = screen.getByRole('button', { name: en.unreadChat });
    expect(chat).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(chat);
    expect(screen.getByRole('heading', { name: en.chat })).toHaveFocus();
    expect(screen.getByText('First message')).toBeInTheDocument();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    act(() => {
      controller.peer.sendChat('In background');
      controller.flush();
    });
    expect(screen.getByRole('button', { name: en.closeChat })).toHaveAttribute(
      'data-unread',
      'true',
    );
    Reflect.deleteProperty(document, 'visibilityState');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.getByRole('button', { name: en.closeChat })).toHaveAttribute(
      'data-unread',
      'false',
    );
    view.rerender(<NearbyRoot gameId="yacht" onExit={() => {}} visible={false} />);
    act(() => {
      controller.peer.sendChat('While away');
      controller.flush();
    });
    // Hidden chat remains unread, even though its DOM is retained.
    const hiddenToggle = view.container.querySelector('.nearby-chat-toggle')!;
    expect(hiddenToggle).toHaveAttribute('data-unread', 'true');
    expect(controller.stop).not.toHaveBeenCalled();
    view.rerender(<NearbyRoot gameId="yacht" onExit={() => {}} visible />);
    expect(screen.getByText('While away')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.closeChat })).toHaveAttribute(
      'data-unread',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: en.closeChat }));
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.chat })).toHaveFocus();
    expect(screen.getByRole('button', { name: en.ready })).toBeEnabled();
    act(() => {
      controller.peer.sendChat('Another message');
      controller.flush();
    });
    expect(screen.getByRole('button', { name: en.unreadChat })).toBeInTheDocument();
    expect(screen.queryByRole('log')).not.toBeInTheDocument();
  });

  it.each(['Back', 'hidden', 'Escape'])(
    'stops a local guest search on %s without retaining it like a host',
    async (how) => {
      const props = { gameId: 'yacht' as const, onExit: vi.fn(), onActiveChange: vi.fn() };
      const view = await renderNearby(<NearbyRoot {...props} />);
      const controller = begin(false);
      expect(props.onActiveChange).toHaveBeenLastCalledWith(false);
      const end = controller.stop.getMockImplementation()!;
      let finish!: () => void;
      const stopped = new Promise<void>((resolve) => {
        finish = resolve;
      });
      controller.stop.mockImplementationOnce(async () => {
        await stopped;
        await end();
      });
      if (how === 'hidden') view.rerender(<NearbyRoot {...props} visible={false} />);
      else if (how === 'Back') fireEvent.click(screen.getByRole('button', { name: en.back }));
      else {
        fireEvent.keyDown(window, { key: 'Escape' });
        fireEvent.keyDown(window, { key: 'Escape' });
      }
      expect(controller.stop).toHaveBeenCalledTimes(1);
      expect(props.onExit).not.toHaveBeenCalled();
      await act(async () => {
        finish();
        await stopped;
      });
      expect(props.onExit).toHaveBeenCalledTimes(how === 'hidden' ? 0 : 1);
      expect(controller.connect).not.toHaveBeenCalled();
    },
  );

  it.each([false, true])(
    'only retains a local guest after approval (approved=%s)',
    async (approved) => {
      const props = { gameId: 'yacht' as const, onExit: vi.fn(), onActiveChange: vi.fn() };
      const view = await renderNearby(<NearbyRoot {...props} />);
      const controller = begin(false);
      fireEvent.click(screen.getByRole('button', { name: /Friday games/ }));
      if (approved) {
        act(() => {
          controller.peer.approve();
          controller.flush();
        });
        act(() => controller.flush());
      }
      expect(props.onActiveChange).toHaveBeenLastCalledWith(approved);
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: en.back }));
      });
      expect(props.onExit).toHaveBeenCalledOnce();
      view.rerender(<NearbyRoot {...props} visible={false} />);
      expect(controller.stop).toHaveBeenCalledTimes(approved ? 0 : 1);
    },
  );

  it('lets a guest stop searching from outside the list, preserving the form for an explicit retry', async () => {
    const onExit = vi.fn();
    await renderNearby(<NearbyRoot gameId="yacht" onExit={onExit} />);
    const controller = begin(false);
    const stop = screen.getByRole('button', { name: en.stopSearch });
    expect(stop.closest('.nearby-scroll')).toBeNull();
    expect(
      screen.getByRole('button', { name: /Friday games/ }).closest('.nearby-scroll'),
    ).not.toBeNull();
    expect(screen.queryByRole('button', { name: en.leave })).toBeNull();
    await act(async () => {
      fireEvent.click(stop);
    });
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(onExit).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: en.name })).toHaveValue('  Player  ');
    expect(screen.getByRole('button', { name: en.search })).toBeEnabled();
    expect(controller.start).toHaveBeenCalledTimes(1);
  });

  it('can retry before the stopped permission request returns, ignoring its late failure', async () => {
    let settle!: (reason: Error) => void;
    fixtures.waitStart.mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        settle = reject;
      }),
    );
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    begin(false);
    const stop = () => screen.getByRole('button', { name: en.stopSearch });
    const search = () => screen.getByRole('button', { name: en.search });
    await act(async () => {
      fireEvent.click(stop());
    });
    expect(search()).toBeEnabled();
    expect(fixtures.controllers).toHaveLength(1);
    await act(async () => {
      fireEvent.click(search());
    });
    expect(fixtures.controllers).toHaveLength(2);
    await act(async () => {
      settle(new Error('stale permission failure'));
    });
    expect(stop()).toBeEnabled();
    expect(fixtures.controllers[1]!.stop).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(stop());
    });
    expect(search()).toBeEnabled();
    expect(fixtures.controllers[0]!.stop).toHaveBeenCalledOnce();
    expect(fixtures.controllers[1]!.stop).toHaveBeenCalledOnce();
  });

  it('reports discovery as active without repeated notifications when callbacks change, and clears on unmount', async () => {
    const first = vi.fn();
    const second = vi.fn();
    const view = await renderNearby(
      <NearbyRoot gameId="yacht" onExit={() => {}} onActiveChange={first} />,
    );
    const controller = begin();
    expect(first.mock.calls.map(([active]) => active)).toEqual([false, true]);
    view.rerender(<NearbyRoot gameId="yacht" onExit={() => {}} onActiveChange={second} />);
    expect(second).not.toHaveBeenCalled();
    view.unmount();
    expect(second).toHaveBeenCalledExactlyOnceWith(false);
    expect(controller.stop).toHaveBeenCalledOnce();
  });

  it('blocks Back during a delayed clear and removes the saved name from the next setup', async () => {
    let finish!: () => void;
    fixtures.clear.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    fixtures.load.mockResolvedValue({ displayName: 'Old player', gatherings: [] });
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: en.create }));
    });
    expect(screen.getByRole('textbox', { name: en.name })).toHaveValue('Old player');
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.history }));
    });
    fireEvent.click(screen.getByRole('button', { name: en.clear }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: en.clear }),
    );
    expect(screen.getByRole('button', { name: en.back })).toBeDisabled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByRole('heading', { name: en.history })).toBeInTheDocument();
    fixtures.load.mockResolvedValue({ gatherings: [] });
    await act(async () => {
      finish();
    });
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    await act(async () => {
      fireEvent.click(screen.getByRole('radio', { name: en.create }));
    });
    expect(screen.getByRole('textbox', { name: en.name })).toHaveValue('');
  });

  it('deletes only the selected local history after warning that the peer copy remains', async () => {
    fixtures.saved = [
      savedGathering(),
      { ...savedGathering(), id: 'f'.repeat(32), names: ['Other', 'Friend'] },
    ];
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: /Saved host · Saved guest/ }));
    fireEvent.click(screen.getByRole('button', { name: en.delete }));
    expect(within(screen.getByRole('alertdialog')).getByText(en.deleteBody)).toBeInTheDocument();
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: en.cancel }),
    );
    expect(fixtures.remove).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: en.delete }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: en.delete }),
    );
    expect(fixtures.remove).toHaveBeenCalledExactlyOnceWith('e'.repeat(32));
    expect(await screen.findByRole('button', { name: /Other · Friend/ })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Saved host · Saved guest/ }),
    ).not.toBeInTheDocument();
    expect(fixtures.saved).toHaveLength(1);
    expect(fixtures.clear).not.toHaveBeenCalled();
    expect(fixtures.controllers).toHaveLength(0);
    expect(fixtures.radio.send).not.toHaveBeenCalled();
  });

  it('shows a failed local deletion without hiding or claiming to delete the saved history', async () => {
    fixtures.saved = [savedGathering()];
    fixtures.remove.mockRejectedValueOnce(new Error('Device storage unavailable'));
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} />);
    fireEvent.click(screen.getByRole('button', { name: en.history }));
    fireEvent.click(await screen.findByRole('button', { name: /Saved host · Saved guest/ }));
    fireEvent.click(screen.getByRole('button', { name: en.delete }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: en.delete }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(en.storageError);
    expect(screen.getByText('Saved locally')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: en.delete })).toBeEnabled();
    expect(screen.getByRole('alert')).toHaveFocus();
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('button', { name: /Saved host · Saved guest/ })).toHaveFocus();
    expect(fixtures.saved).toEqual([savedGathering()]);
    expect(fixtures.clear).not.toHaveBeenCalled();
    expect(fixtures.controllers).toHaveLength(0);
  });
});

/**
 * A title the iOS app leaves out (app/iosWithheldGames.ts) reaches Nearby by
 * no door there — not the supported-games list, not discovery, not the
 * game's own Play Together (app/nearbyGate.ts). Should anything still hand
 * NearbyRoot one of those ids, the iOS app mounts no table for it: the
 * collection-wide browser shows instead. Android opens the table.
 */
describe('a title the iOS app leaves out', () => {
  it.each(['blackjack', 'texas-holdem'] as const)(
    'mounts the browser rather than the %s table in the iOS app',
    async (gameId) => {
      fixtures.platform = 'ios';
      const selected = vi.fn();
      await act(async () => {
        render(
          <NearbyRoot
            gameId={gameId}
            onExit={() => {}}
            onOpenGame={() => {}}
            onGameSelected={selected}
          />,
        );
      });
      expect(screen.getByRole('heading', { name: 'Find nearby opponents' })).toBeVisible();
      expect(screen.getByRole('button', { name: en.search })).toBeVisible();
      const supported = screen.getByRole('region', { name: en.supportedGames });
      expect(
        within(supported).queryByRole('link', { name: GAME_TITLES[gameId] }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: en.create })).not.toBeInTheDocument();
      expect(document.querySelector(`[data-game="${gameId}"]`)).toBeNull();
      expect(fixtures.controllers).toHaveLength(0);
      expect(selected).not.toHaveBeenCalled();
    },
  );

  it.each(['blackjack', 'texas-holdem'] as const)(
    'mounts the %s table on Android',
    async (gameId) => {
      fixtures.platform = 'android';
      await act(async () => {
        render(<NearbyRoot gameId={gameId} onExit={() => {}} onOpenGame={() => {}} />);
      });
      expect(
        await screen.findByRole('radio', { name: en.create }, { timeout: 3000 }),
      ).toBeVisible();
      expect(
        screen.queryByRole('heading', { name: 'Find nearby opponents' }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole('region', { name: en.supportedGames })).not.toBeInTheDocument();
    },
  );
});

describe('submitted Club host settings', () => {
  const launch = { ...clubLaunch, hostSetup: { chatEnabled: true, boardSize: 5 as const } };
  it.each([
    ['header', 'ios'],
    ['native', 'android'],
    ['escape', 'web'],
  ] as const)('returns an ended online match to Club with %s back', async (action, platform) => {
    fixtures.platform = platform;
    const exit = vi.fn();
    await act(async () => {
      render(
        <NearbyRoot
          gameId="reversi"
          onlineLaunch={{ ...launch, gameId: 'reversi', hostSetup: { chatEnabled: false } }}
          onExit={exit}
        />,
      );
    });
    await waitFor(() => expect(fixtures.publishPublic).toHaveBeenCalledOnce());
    const controller = fixtures.controllers[0]!;
    act(() => controller.establish());
    await act(async () => controller.stop());
    expect(screen.getByRole('heading', { name: en.ended })).toBeVisible();
    if (action === 'header') fireEvent.click(screen.getByRole('button', { name: en.back }));
    else if (action === 'escape') fireEvent.keyDown(window, { key: 'Escape' });
    else {
      const callback = fixtures.addListener.mock.calls
        .filter(([event]) => event === 'backButton')
        .at(-1)![1] as () => void;
      act(callback);
    }
    expect(exit).toHaveBeenCalledOnce();
    expect(fixtures.createRemote).toHaveBeenCalledOnce();
    expect(fixtures.publishPublic).toHaveBeenCalledOnce();
    expect(screen.queryByText(en.connecting)).not.toBeInTheDocument();
  });
  it('starts another online match only from the explicit ended-screen retry', async () => {
    const exit = vi.fn();
    await act(async () => {
      render(<NearbyRoot gameId="yacht" onlineLaunch={launch} onExit={exit} />);
    });
    await waitFor(() => expect(fixtures.publishPublic).toHaveBeenCalledOnce());
    await act(async () => fixtures.controllers[0]!.stop());
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.retry.replace('{game}', 'Yacht') }));
    });
    expect(exit).not.toHaveBeenCalled();
    expect(fixtures.createRemote).toHaveBeenCalledTimes(2);
    expect(fixtures.publishPublic).toHaveBeenCalledTimes(2);
    expect(fixtures.controllers).toHaveLength(2);
    expect(fixtures.controllers[1]!.setup.chatEnabled).toBe(false);
  });
  it('keeps the ordinary Nearby ended-screen back route to setup', async () => {
    const exit = vi.fn();
    await renderNearby(<NearbyRoot gameId="yacht" onExit={exit} />);
    const controller = hostRoom();
    await act(async () => controller.stop());
    fireEvent.click(screen.getByRole('button', { name: en.back }));
    expect(exit).not.toHaveBeenCalled();
    expect(screen.getByRole('radio', { name: en.create })).toBeVisible();
    expect(fixtures.controllers).toHaveLength(1);
    expect(fixtures.createRemote).not.toHaveBeenCalled();
  });
  it('uses the chosen board without chat, starting and publishing only once under StrictMode', async () => {
    await act(async () => {
      render(
        <StrictMode>
          <NearbyRoot
            gameId="dots-and-boxes"
            onlineLaunch={{ ...launch, gameId: 'dots-and-boxes' }}
            onExit={() => {}}
          />
        </StrictMode>,
      );
    });
    await waitFor(() => expect(fixtures.publishPublic).toHaveBeenCalledOnce());
    expect(fixtures.controllers).toHaveLength(1);
    expect(fixtures.controllers[0]!.start).toHaveBeenCalledOnce();
    expect(fixtures.controllers[0]!.setup).toMatchObject({ host: true, chatEnabled: false });
    expect(fixtures.adapters[0]!.create(() => 0)).toMatchObject({ board: { n: 5 } });
    expect(screen.queryByRole('button', { name: en.remotePublicStart })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: en.useChat })).toBeNull();
    expect(fixtures.controllers[0]!.session.match).toBeNull();
  });
  it('retries plugin creation explicitly without reopening the settings', async () => {
    fixtures.createRemote.mockRejectedValueOnce(new Error('offline'));
    await act(async () => {
      render(<NearbyRoot gameId="yacht" onlineLaunch={launch} onExit={() => {}} />);
    });
    await screen.findByRole('button', { name: en.remoteRetry });
    expect(screen.getByRole('alert')).toHaveTextContent(en.remoteError);
    expect(screen.queryByText(en.remoteUnavailable)).toBeNull();
    expect(fixtures.controllers).toHaveLength(0);
    expect(screen.queryByRole('checkbox', { name: en.useChat })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.remoteRetry }));
    });
    expect(fixtures.controllers[0]!.setup.chatEnabled).toBe(false);
    expect(fixtures.publishPublic).toHaveBeenCalledOnce();
  });
  it.each([
    ['club-membership-required', en.remoteError],
    ['unsupported', en.remoteUnavailable],
  ])('distinguishes a %s failure from device support', async (reason, message) => {
    fixtures.createRemote.mockRejectedValueOnce(new Error(reason));
    await act(async () => {
      render(<NearbyRoot gameId="yacht" onlineLaunch={launch} onExit={() => {}} />);
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByRole('button', { name: en.remoteRetry })).toBeEnabled();
    expect(fixtures.controllers).toHaveLength(0);
  });
  it.each(['document', 'native'] as const)(
    'does not start after background then foreground during plugin creation (%s)',
    async (mode) => {
      fixtures.platform = 'ios';
      let resolve!: (value: unknown) => void;
      fixtures.createRemote.mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      );
      await act(async () => {
        render(<NearbyRoot gameId="yacht" onlineLaunch={launch} onExit={() => {}} />);
      });
      await waitFor(() => expect(fixtures.createRemote).toHaveBeenCalledOnce());
      if (mode === 'document') {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        fireEvent(document, new Event('visibilitychange'));
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          value: 'visible',
        });
        fireEvent(document, new Event('visibilitychange'));
      } else {
        const callback = fixtures.addListener.mock.calls.find(
          ([event]) => event === 'appStateChange',
        )![1];
        act(() => {
          callback({ isActive: false });
          callback({ isActive: true });
        });
      }
      await act(async () =>
        resolve({ publicStatus: 'idle', publishPublic: fixtures.publishPublic }),
      );
      expect(fixtures.controllers).toHaveLength(0);
      expect(fixtures.publishPublic).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(en.remoteError);
      expect(screen.queryByText(en.remoteUnavailable)).toBeNull();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: en.remoteRetry }));
      });
      expect(fixtures.controllers[0]!.setup.chatEnabled).toBe(false);
      expect(fixtures.publishPublic).toHaveBeenCalledOnce();
    },
  );
});

describe('Nearby host optional arrival notifications', () => {
  it('arms after explicit opt-in and clears the target when the host view is destroyed', async () => {
    fixtures.platform = 'ios';
    fixtures.notifications.requestPermission.mockResolvedValue({ permission: 'granted' });
    fixtures.notifications.getStatus.mockResolvedValue({ permission: 'granted' });
    fixtures.notifications.configureNearby.mockResolvedValue(undefined);
    const view = await renderNearby(<NearbyRoot gameId="yacht" onExit={vi.fn()} />);
    expect(fixtures.notifications.requestPermission).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.click(screen.getByRole('checkbox', { name: en.matchNotifyRequests })),
    );
    expect(fixtures.notifications.requestPermission).toHaveBeenCalledWith({ online: false });
    await act(async () => {
      begin();
    });
    expect(fixtures.controllers[0]?.start).toHaveBeenCalledOnce();
    expect(fixtures.notifications.configureNearby).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true, game: 'yacht' }),
    );
    view.unmount();
    await act(async () => {});
    expect(fixtures.notifications.configureNearby).toHaveBeenLastCalledWith({ enabled: false });
  });
});

describe('the online start alert', () => {
  async function refusedStart(refusal: 'club-stopped' | null, error = true) {
    await renderNearby(<NearbyRoot gameId="yacht" onExit={() => {}} onlineLaunch={clubLaunch} />);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: en.remotePublicStart }));
    });
    const controller = fixtures.controllers.at(-1)!;
    Object.assign(controller, {
      onlineRound: {
        error,
        paused: false,
        refusal,
        resultError: false,
        resultsBusy: false,
        ratingUpdates: [],
        retryResults: vi.fn(),
        refusalText: (l: string) => (refusal === 'club-stopped' ? `stopped ${l}` : null),
        context: clubLaunch,
      },
    });
    return controller;
  }
  it("shows Club's sentence in the start alert only for a club-stopped refusal", async () => {
    const controller = await refusedStart('club-stopped');
    act(() => controller.flush());
    const alerts = screen.getAllByRole('alert').filter((a) => a.textContent === 'stopped en');
    expect(alerts).toHaveLength(1);
    expect(screen.queryByText(en.onlineStartError)).toBeNull();
  });
  it('no start alert without a start error, even if a sentence is on offer', async () => {
    // The stub still offers the sentence; only error may open the alert.
    const controller = await refusedStart('club-stopped', false);
    act(() => controller.flush());
    expect(screen.queryByText('stopped en')).toBeNull();
    expect(screen.queryByText(en.onlineStartError)).toBeNull();
    expect(
      screen
        .queryAllByRole('alert')
        .filter((a) => a.textContent === 'stopped en' || a.textContent === en.onlineStartError),
    ).toHaveLength(0);
  });
  it("Club's sentence appears once in the whole screen, in the start alert", async () => {
    const controller = await refusedStart('club-stopped');
    act(() => controller.flush());
    // A pattern, not the exact string: a copy appended to another line counts too.
    const found = screen.getAllByText(/stopped en/);
    expect(found).toHaveLength(1);
    expect(found[0]).toHaveAttribute('role', 'alert');
  });
  it('any other start failure still shows onlineStartError', async () => {
    const controller = await refusedStart(null);
    act(() => controller.flush());
    expect(
      screen.getAllByRole('alert').filter((a) => a.textContent === en.onlineStartError),
    ).toHaveLength(1);
    expect(screen.queryByText(/^stopped /)).toBeNull();
  });
  it('the start alert follows the device language', async () => {
    const controller = await refusedStart('club-stopped');
    fixtures.locale = 'ja';
    act(() => controller.flush());
    const found = screen.getAllByText(/stopped ja/);
    expect(found).toHaveLength(1);
    expect(found[0]).toHaveAttribute('role', 'alert');
    expect(screen.queryByText(/stopped en/)).toBeNull();
  });
});
