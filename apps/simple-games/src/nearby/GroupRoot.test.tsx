import { loadGroupGame, type NearbyGroupGame } from './groupGames';
import { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { SettingsProvider } from '../state/SettingsContext';
import { settingsSchema } from '../storage/schemas';
import type { GroupSetup } from './groupController';
import type { Control, GroupSession, GroupSnapshot, GroupGame } from './groupSession';
import type { SavedGroup } from './history';
import { nearbyText } from './i18n';
import type { NearbyMessages } from './i18n';
import GroupRoot, { type GroupSelection } from './GroupRoot';
import { createLudo, isLudoState, ludoResult } from './games/ludo';

interface FixtureController {
  setup: GroupSetup;
  status: string;
  reason: string;
  hostSession: GroupSession | null;
  snapshot: GroupSnapshot | null;
  codes: Map<string, string>;
  participants: Map<string, { name: string; identity: string }>;
  block: Mock;
  start: Mock;
  stop: Mock;
  control: Mock;
  approve: Mock;
  ready: Mock;
  startRound: Mock;
  join: Mock;
  act: Mock;
  notify: () => void;
  receiveSnapshot: (snapshot: GroupSnapshot) => void;
}
const fixture = vi.hoisted(() => ({
  controllers: [] as FixtureController[],
  waitStart: vi.fn<() => Promise<void> | undefined>(),
  saved: [] as SavedGroup[],
  load: vi.fn(),
  remove: vi.fn(),
  clear: vi.fn(),
  addListener: vi.fn(),
  notifications: { requestPermission: vi.fn(), getStatus: vi.fn(), configureNearby: vi.fn() },
  radio: {},
  adsRemoved: false,
  publishPublic: vi.fn(async () => {}),
  createRemote: vi.fn(),
  remotePanel: vi.fn((_props: { plugin: unknown }) => null),
  // 'web' is jsdom's own answer; 'android' and 'ios' are the two apps.
  platform: 'web' as 'web' | 'android' | 'ios',
}));
vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => fixture.platform !== 'web',
    getPlatform: () => fixture.platform,
  },
  registerPlugin: (name: string) =>
    name === 'MatchNotifications' ? fixture.notifications : fixture.radio,
}));
vi.mock('@capacitor/app', () => ({ App: { addListener: fixture.addListener } }));
vi.mock('../services/ads/banner', () => ({
  isNativeAdsPlatform: () => fixture.platform !== 'web',
  setBannerVisible: vi.fn(async () => undefined),
  onBannerSize: () => () => {},
}));
vi.mock('../monetization/useAdRemoval', () => ({ useAdRemovalActive: () => fixture.adsRemoved }));
vi.mock('./remoteGate', () => ({
  createRemotePlugin: fixture.createRemote,
  RemotePanel: fixture.remotePanel,
}));

vi.mock('./history', async () => ({
  ...(await vi.importActual<typeof import('./history')>('./history')),
  readLocalHistory: fixture.load,
  deleteGroup: fixture.remove,
  clearHistory: fixture.clear,
}));

// Keep the real host seat/Ready/game rules and shared board while replacing radio,
// encryption, storage writes and CPU scheduling (covered by controller integration tests).
vi.mock('./groupController', async () => {
  const { GroupSession } = await import('./groupSession');
  const { createLudo, applyLudo, isLudoState, ludoCpuAction, ludoResult } =
    await import('./games/ludo');
  const game = {
    id: 'ludo' as const,
    capacity: 4,
    create: () => createLudo(() => 0),
    valid: isLudoState,
    turn: (s: unknown) => (isLudoState(s) ? s.turn : -1),
    finished: (s: unknown) => isLudoState(s) && ludoResult(s) !== null,
    apply: (s: unknown, seat: number, action: unknown) =>
      isLudoState(s) ? applyLudo(s, seat, action, () => 0) : null,
    result: (s: unknown) => (isLudoState(s) ? ludoResult(s) : null),
    cpu: (s: unknown) => (isLudoState(s) ? ludoCpuAction(s) : null),
  };
  class FakeController {
    status = 'idle';
    reason = '';
    storageFailed = false;
    hostSession: GroupSession | null = null;
    snapshot: GroupSnapshot | null = null;
    codes = new Map<string, string>();
    participants = new Map<string, { name: string; identity: string }>();
    peers = [{ id: 'peer-ludo', name: 'P-8E1234', roomName: 'Saturday Ludo', gameId: 'ludo' }];
    constructor(
      readonly setup: GroupSetup,
      private readonly changed: () => void,
      _plugin?: unknown,
      readonly adapter: GroupGame = game,
    ) {
      fixture.controllers.push(this);
    }
    start = vi.fn(async () => {
      if (this.setup.host) {
        this.hostSession = new GroupSession({
          name: this.setup.name,
          title: this.setup.roomName,
          room: 'a'.repeat(32),
          game: this.adapter,
          send: () => {},
          changed: () => this.notify(),
        });
        this.status = 'room';
      } else this.status = 'searching';
      this.notify();
      const waiting = fixture.waitStart();
      if (waiting) await waiting;
    });
    notify = () => {
      if (this.hostSession) {
        for (const peer of this.hostSession.members.keys())
          this.hostSession.acknowledgements.set(peer, this.hostSession.revision);
        this.snapshot = this.hostSession.snapshot();
      }
      this.changed();
    };
    receiveSnapshot(snapshot: GroupSnapshot) {
      this.snapshot = structuredClone(snapshot);
      this.status = 'room';
      this.notify();
    }
    stop = vi.fn(async () => {
      this.hostSession?.end();
      this.status = 'ended';
      this.notify();
    });
    block = vi.fn(async (peer: string) => {
      const seat = this.hostSession?.members.get(peer);
      if (seat !== undefined) this.hostSession!.release(seat);
      else if (!this.hostSession) await this.stop();
      this.participants.delete(peer);
      this.notify();
    });
    join = vi.fn(async () => {
      this.status = 'connecting';
      this.notify();
    });
    approve = vi.fn((peer: string, seat: number) => this.hostSession?.approve(peer, seat));
    decline = vi.fn((peer: string) => this.hostSession?.reject(peer));
    control = vi.fn((seat: number, control: Control) => this.hostSession?.control(seat, control));
    ready = vi.fn(() => this.hostSession?.ready());
    preparePublic = vi.fn();
    get canReadyAndStart() {
      return (
        !!this.hostSession &&
        this.hostSession.joinOpen &&
        this.hostSession.seats.every(
          (seat, i) =>
            seat.control === 'cpu' ||
            (seat.control === 'human' && seat.connected && (i === 0 || seat.ready)),
        )
      );
    }
    readyAndStart = vi.fn(() => {
      if (!this.canReadyAndStart) return;
      this.hostSession!.ready();
      this.hostSession!.start();
    });
    get canStartRound() {
      return this.hostSession?.canStart ?? false;
    }
    startRound = vi.fn(() => this.hostSession?.start());
    act = vi.fn((action: unknown) => {
      const session = this.hostSession;
      if (session) session.act('host', session.revision, session.seats[0]!.epoch, action);
    });
    setForeground = vi.fn();
    get canAct() {
      return (
        this.status === 'room' &&
        (this.hostSession
          ? this.hostSession.canAct(0)
          : !!this.snapshot &&
            this.snapshot.seats[this.snapshot.you]?.control === 'human' &&
            this.snapshot.seats.every((s) => s.control !== 'human' || s.connected) &&
            this.adapter.turn(this.snapshot.state) === this.snapshot.you)
      );
    }
  }
  return { GroupController: FakeController, ludoGroupGame: game };
});

const clubLaunch: import('./online').OnlineLaunchContext = {
  id: 'launch',
  onlineDisclosureAccepted: true,
  clubId: 'club',
  clubName: 'Club',
  memberId: 'member',
  displayName: 'Host',
  gameId: 'ludo',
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
const text = (key: keyof NearbyMessages, vars?: Record<string, string | number>) =>
  nearbyText('en', key, vars);
const last = () => fixture.controllers.at(-1)!;
async function mount(
  initial?: GroupSelection,
  strict = false,
  loadedGame?: NearbyGroupGame,
  onlineLaunch?: import('./online').OnlineLaunchContext,
  language: 'en' | 'ja' = 'en',
) {
  const onExit = vi.fn();
  const onActiveChange = vi.fn();
  const props = {
    onExit,
    onActiveChange,
    initial,
    onlineLaunch,
    gameId: loadedGame?.game.id ?? ('ludo' as const),
    loadedGame,
  };
  let view!: ReturnType<typeof render>;
  await act(async () => {
    const element = (
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language }}>
        <GroupRoot {...props} />
      </SettingsProvider>
    );
    view = render(strict ? <StrictMode>{element}</StrictMode> : element);
  });
  const setVisible = (visible: boolean) =>
    view.rerender(
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language }}>
        <GroupRoot {...props} visible={visible} />
      </SettingsProvider>,
    );
  return { ...view, onExit, onActiveChange, props, setVisible };
}
async function hostRoom() {
  const view = await mount();
  fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'Host' } });
  fireEvent.change(screen.getByLabelText(text('roomName')), { target: { value: 'Saturday Ludo' } });
  fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: text('create') }));
  });
  return view;
}
function guestSnapshot(): GroupSnapshot {
  return {
    group: 1,
    type: 'state',
    room: 'a'.repeat(32),
    title: 'Saturday Ludo',
    revision: 2,
    round: 0,
    you: 1,
    state: null,
    seats: [
      { name: 'Host', control: 'human', connected: true, ready: true, epoch: 0 },
      { name: 'Guest', control: 'human', connected: true, ready: false, epoch: 1 },
      { name: '', control: 'cpu', connected: false, ready: true, epoch: 0 },
      { name: '', control: 'cpu', connected: false, ready: true, epoch: 0 },
    ],
  };
}
beforeEach(() => {
  fixture.createRemote
    .mockReset()
    .mockResolvedValue({ publicStatus: 'idle', publishPublic: fixture.publishPublic });
  vi.clearAllMocks();
  fixture.platform = 'web';
  fixture.adsRemoved = false;
  fixture.controllers.length = 0;
  fixture.waitStart.mockReset();
  fixture.saved = [];
  fixture.addListener.mockResolvedValue({ remove: vi.fn() });
  fixture.load.mockImplementation(async () => ({
    version: 1,
    identity: 'c'.repeat(32),
    blocked: [],
    gatherings: [],
    groups: structuredClone(fixture.saved),
  }));
  fixture.remove.mockImplementation(async (id: string) => {
    fixture.saved = fixture.saved.filter((g) => g.id !== id);
  });
  fixture.clear.mockImplementation(async () => {
    fixture.saved = [];
  });
});
afterEach(cleanup);

describe('Ludo group room', () => {
  it('keeps one remote waiting banner outside the scroll area and unmounts it for hidden or playing rooms', async () => {
    fixture.platform = 'android';
    const view = await mount(undefined, false, undefined, clubLaunch);
    expect(screen.queryByRole('radio', { name: text('remoteInternet') })).toBeNull();
    const slot = view.container.querySelector('.banner-slot')!;
    expect(slot.parentElement).toHaveClass('nearby-ad-waiting');
    expect(view.container.querySelector('.nearby-content')!.contains(slot)).toBe(false);
    view.setVisible(false);
    expect(view.container.querySelector('.banner-slot')).toBeNull();
    view.setVisible(true);
    expect(view.container.querySelectorAll('.banner-slot')).toHaveLength(1);
    fixture.adsRemoved = true;
    view.setVisible(true);
    expect(view.container.querySelector('.banner-slot')).toBeNull();
    fixture.adsRemoved = false;
    view.setVisible(true);
    expect(screen.queryByLabelText(text('name'))).toBeNull();
    expect(screen.queryByRole('checkbox', { name: text('accept') })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('remotePublicStart') }));
    });
    expect(view.container.querySelectorAll('.banner-slot')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: text('groupStart') }));
    expect(last().hostSession!.round).toBe(1);
    expect(view.container.querySelector('.banner-slot')).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-sg-app-banner');
  });

  it('connects a Club-selected fixed-seat room once, without reopening its setup', async () => {
    const selected = {
      id: 'selected-room',
      game: 'ludo' as const,
      protocol: 7,
      capacity: 4,
      humans: 2,
      chatEnabled: false,
      hostKey: 'key',
      expires: Date.now() + 10000,
    };
    await mount(undefined, true, undefined, { ...clubLaunch, initialListing: selected });
    expect(fixture.controllers).toHaveLength(1);
    expect(last().start).toHaveBeenCalledOnce();
    expect(last().setup).toMatchObject({ host: false, transport: 'remote' });
    expect(screen.queryByLabelText(text('name'))).toBeNull();
    expect(screen.queryByRole('checkbox', { name: text('accept') })).toBeNull();
    expect(screen.queryByRole('radio', { name: text('create') })).toBeNull();
    expect(fixture.publishPublic).not.toHaveBeenCalled();
    act(() => {
      last().status = 'ended';
      last().notify();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('remoteRetry') }));
    });
    expect(fixture.controllers).toHaveLength(2);
    expect(last().setup).toMatchObject({ host: false, name: 'Host', transport: 'remote' });
    expect(last().start).toHaveBeenCalledOnce();
  });
  it('publishes the Club host from its single setup action and does not start a match', async () => {
    await mount(undefined, false, undefined, clubLaunch);
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('remotePublicStart') }));
    });
    expect(fixture.publishPublic).toHaveBeenCalledOnce();
    expect(last().hostSession!.round).toBe(0);
    expect(screen.queryByRole('button', { name: text('ready') })).toBeNull();
  });

  it('shows four fixed seats and starts with host plus three CPUs after host Ready', async () => {
    await hostRoom();
    const cards = document.querySelectorAll('.group-seats > .nearby-card');
    expect(cards).toHaveLength(4);
    expect(screen.getAllByRole('combobox')).toHaveLength(3);
    for (let seat = 2; seat <= 4; seat++) {
      expect(screen.getByLabelText(text('groupSwitch', { seat }))).toHaveValue('cpu');
      expect(
        within(cards[seat - 1] as HTMLElement).getByText(text('groupCpuName', { seat })),
      ).toBeVisible();
    }
    expect(screen.queryByRole('button', { name: text('ready') })).toBeNull();
    expect(screen.getByRole('button', { name: text('groupStart') })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: text('groupStart') }));
    expect(last().hostSession?.round).toBe(1);
    expect(document.querySelector('.group-seat-controls')).not.toHaveAttribute('open');
    expect(screen.getByLabelText(text('groupSwitch', { seat: 2 }))).not.toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Roll the die' }));
    expect(last().act).toHaveBeenCalledWith({ kind: 'roll' });
    expect(last().snapshot?.state).toMatchObject({ turn: 1, rollIndex: 1 });
  });

  it('identifies your own seat and shows who is still preparing, without a false waiting notice', async () => {
    await hostRoom();
    const session = last().hostSession!;
    const card = (index: number) =>
      within(document.querySelectorAll<HTMLElement>('.group-seats > .nearby-card')[index]!);
    expect(card(0).getByText(text('groupYou'))).toBeVisible();
    expect(screen.queryByText(text('groupWaiting'))).toBeNull();
    act(() => {
      session.request('guest-a', 'Aki');
      session.approve('guest-a', 1);
      session.request('guest-b', 'Yuki');
      session.approve('guest-b', 2);
      session.ready('guest-b');
    });
    expect(card(1).getByText(text('groupPreparing'))).toBeVisible();
    expect(card(2).getByText(text('groupReady'))).toBeVisible();
    expect(card(3).queryByText(text('groupReady'))).toBeNull();
    expect(screen.getByText(text('groupWaiting'))).toBeVisible();
    act(() => {
      session.ready('guest-a');
    });
    expect(card(1).getByText(text('groupReady'))).toBeVisible();
    expect(screen.queryByText(text('groupWaiting'))).toBeNull();
    expect(screen.getByRole('button', { name: text('groupStart') })).toBeEnabled();
    expect(session.round).toBe(0);
  });

  it('starts three ready humans and one CPU without requiring a fourth participant', async () => {
    await hostRoom();
    const session = last().hostSession!;
    act(() => {
      session.request('guest-a', 'Aki');
      session.approve('guest-a', 1);
      session.request('guest-b', 'Yuki');
      session.approve('guest-b', 2);
    });
    expect(session.seats.map((seat) => seat.control)).toEqual(['human', 'human', 'human', 'cpu']);
    expect(screen.getByLabelText(text('groupSwitch', { seat: 4 }))).toHaveValue('cpu');
    expect(screen.getByRole('button', { name: text('groupStart') })).toBeDisabled();
    act(() => {
      session.ready('guest-a');
      session.ready('guest-b');
    });
    expect(screen.getByRole('button', { name: text('groupStart') })).toBeEnabled();
    fireEvent.click(screen.getByRole('button', { name: text('groupStart') }));
    expect(session.round).toBe(1);
    expect(screen.getByRole('group', { name: 'Ludo board' })).toBeVisible();
    expect(session.seats[3]!.control).toBe('cpu');
  });

  it('starts only one room when the setup form is submitted twice before yielding', async () => {
    await mount();
    fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'Host' } });
    fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
    const form = screen.getByRole('button', { name: text('create') }).closest('form')!;
    await act(async () => {
      fireEvent.submit(form);
      fireEvent.submit(form);
    });
    expect(fixture.controllers).toHaveLength(1);
    expect(last().start).toHaveBeenCalledTimes(1);
  });

  it('lets a group guest stop searching without losing the display name or leaving the form', async () => {
    const view = await mount();
    fireEvent.click(screen.getByRole('radio', { name: text('join') }));
    fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'From here' } });
    fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('search') }));
    });
    const controller = last();
    const stop = screen.getByRole('button', { name: text('stopSearch') });
    expect(stop.closest('.nearby-scroll')).toBeNull();
    expect(screen.queryByRole('button', { name: text('leave') })).toBeNull();
    await act(async () => {
      fireEvent.click(stop);
    });
    expect(controller.stop).toHaveBeenCalledOnce();
    expect(view.onExit).not.toHaveBeenCalled();
    expect(screen.getByLabelText(text('name'))).toHaveValue('From here');
    expect(screen.getByRole('button', { name: text('search') })).toBeEnabled();
    expect(fixture.controllers).toHaveLength(1);
  });

  it('can retry before the stopped permission request returns, ignoring its late failure', async () => {
    let settle!: (reason: Error) => void;
    fixture.waitStart.mockReturnValueOnce(
      new Promise<void>((_, reject) => {
        settle = reject;
      }),
    );
    await mount();
    fireEvent.click(screen.getByRole('radio', { name: text('join') }));
    fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'Guest' } });
    fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('search') }));
    });
    const stop = () => screen.getByRole('button', { name: text('stopSearch') });
    const search = () => screen.getByRole('button', { name: text('search') });
    await act(async () => {
      fireEvent.click(stop());
    });
    expect(search()).toBeEnabled();
    expect(fixture.controllers).toHaveLength(1);
    await act(async () => {
      fireEvent.click(search());
    });
    expect(fixture.controllers).toHaveLength(2);
    await act(async () => {
      settle(new Error('stale permission failure'));
    });
    expect(stop()).toBeEnabled();
    expect(fixture.controllers[1]!.stop).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(stop());
    });
    expect(search()).toBeEnabled();
    expect(fixture.controllers[0]!.stop).toHaveBeenCalledOnce();
    expect(fixture.controllers[1]!.stop).toHaveBeenCalledOnce();
  });

  it('starts a selected room only once through the app StrictMode effect cycle', async () => {
    await mount(
      { name: 'Guest', roomName: 'Saturday Ludo', label: 'P-8E1234', transport: 'ble' },
      true,
    );
    expect(fixture.controllers).toHaveLength(1);
    expect(last().start).toHaveBeenCalledTimes(1);
    expect(last().status).toBe('searching');
  });

  it('assigns approval to the selected seat and waits for that human to be ready', async () => {
    await hostRoom();
    const session = last().hostSession!;
    act(() => {
      session.request('guest-a', 'Aki');
    });
    const request = screen
      .getByRole('heading', { name: text('request', { name: 'Aki' }) })
      .closest('section')!;
    fireEvent.click(
      within(request).getByRole('button', { name: text('groupJoinSeat', { seat: 3 }) }),
    );
    expect(last().approve).toHaveBeenCalledWith('guest-a', 2);
    expect(session.seats[2]).toMatchObject({ name: 'Aki', control: 'human', connected: true });
    expect(screen.getByRole('button', { name: text('groupStart') })).toBeDisabled();
    act(() => {
      session.ready('guest-a');
    });
    expect(screen.getByRole('button', { name: text('groupStart') })).toBeEnabled();
  });

  it('preserves the board when a connected human becomes CPU and the host restores them', async () => {
    await hostRoom();
    const session = last().hostSession!;
    act(() => {
      session.request('guest-a', 'Aki');
      session.approve('guest-a', 1);
      session.ready('guest-a');
      session.ready();
      session.start();
    });
    fireEvent.click(screen.getByText(text('groupSeats'), { selector: 'summary' }));
    const before = structuredClone(session.state);
    const select = screen.getByLabelText(text('groupSwitch', { seat: 2 }));
    fireEvent.change(select, { target: { value: 'cpu' } });
    expect(last().control).toHaveBeenLastCalledWith(1, 'cpu');
    expect(session.state).toEqual(before);
    expect(within(select).getByRole('option', { name: text('groupHuman') })).toBeEnabled();
    fireEvent.change(select, { target: { value: 'human' } });
    expect(session.seats[1]).toMatchObject({ control: 'human', name: 'Aki' });
    expect(session.state).toEqual(before);
    expect(
      within(select).queryByRole('option', { name: text('groupOpen') }),
    ).not.toBeInTheDocument();
  });

  it('waits for a disconnected human and lets the host replace that seat with CPU', async () => {
    await hostRoom();
    const session = last().hostSession!;
    act(() => {
      session.request('guest-a', 'Aki');
      session.approve('guest-a', 1);
      session.ready('guest-a');
      session.ready();
      session.start();
      // Seated: guest-a acknowledged a state before its link dropped.
      session.receive('guest-a', {
        group: 1,
        type: 'ack',
        room: session.options.room,
        revision: session.revision,
      });
      session.disconnect('guest-a');
    });
    fireEvent.click(screen.getByText(text('groupSeats'), { selector: 'summary' }));
    expect(screen.getByText(text('groupAway'), { selector: '[role="status"]' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Roll the die' })).not.toBeInTheDocument();
    expect(screen.getByText(text('groupWaiting'))).toBeVisible();
    fireEvent.change(screen.getByLabelText(text('groupSwitch', { seat: 2 })), {
      target: { value: 'cpu' },
    });
    expect(screen.queryByText(text('groupWaiting'))).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roll the die' })).toBeEnabled();
  });

  it('offers an applicant only seats that no person holds, even while their person is away', async () => {
    await hostRoom();
    const session = last().hostSession!;
    act(() => {
      session.request('guest-a', 'Aki');
      session.approve('guest-a', 1);
      // Seated: guest-a acknowledged a state before its link dropped.
      session.receive('guest-a', {
        group: 1,
        type: 'ack',
        room: session.options.room,
        revision: session.revision,
      });
      session.disconnect('guest-a');
      session.request('guest-b', 'Bo');
    });
    const card = screen.getByText(text('request', { name: 'Bo' })).closest('section')!;
    expect(
      within(card).queryByRole('button', { name: text('groupJoinSeat', { seat: 2 }) }),
    ).not.toBeInTheDocument();
    expect(
      within(card).getByRole('button', { name: text('groupJoinSeat', { seat: 3 }) }),
    ).toBeVisible();
  });

  it('keeps the board on a guest that is reconnecting and warns that leaving gives the seat away', async () => {
    await mount({ name: 'Guest', roomName: 'Saturday Ludo', label: 'P-8E1234', transport: 'ble' });
    const snapshot = guestSnapshot();
    snapshot.state = createLudo(() => 0);
    snapshot.round = 1;
    act(() => {
      last().receiveSnapshot(snapshot);
    });
    act(() => {
      last().status = 'reconnecting';
      last().notify();
    });
    expect(screen.getByText(text('groupReconnecting'))).toBeVisible();
    expect(document.querySelector('.ludo-board, [class*="ludo"]')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: text('leave') }));
    const dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(text('groupLeaveSeat'))).toBeVisible();
    expect(within(dialog).queryByText(text('groupHostStops'))).not.toBeInTheDocument();
  });

  it('requires leave confirmation and ends the host room without navigating away', async () => {
    const view = await hostRoom();
    fireEvent.click(screen.getByRole('button', { name: text('leave') }));
    let dialog = screen.getByRole('alertdialog');
    expect(within(dialog).getByText(text('groupHostStops'))).toBeVisible();
    fireEvent.click(within(dialog).getByRole('button', { name: text('cancel') }));
    expect(last().stop).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: text('leave') }));
    dialog = screen.getByRole('alertdialog');
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: text('leave') }));
    });
    expect(last().stop).toHaveBeenCalledTimes(1);
    expect(last().hostSession?.closed).toBe(true);
    expect(view.onExit).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: text('groupBackToSetup') })).toBeVisible();
  });

  it('keeps a joined guest out of host controls and disables Ready while CPU controls their seat', async () => {
    await mount({ name: 'Guest', roomName: 'Saturday Ludo', label: 'P-8E1234', transport: 'ble' });
    expect(last().start).toHaveBeenCalledWith('P-8E1234');
    const snapshot = guestSnapshot();
    act(() => {
      last().receiveSnapshot(snapshot);
    });
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: text('groupStart') })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: text('ready') }));
    expect(last().ready).toHaveBeenCalledTimes(1);
    snapshot.seats[1]!.control = 'cpu';
    snapshot.revision++;
    act(() => {
      last().receiveSnapshot(snapshot);
    });
    expect(screen.getByRole('button', { name: text('ready') })).toBeDisabled();
    snapshot.seats[1]!.control = 'human';
    snapshot.revision++;
    act(() => {
      last().receiveSnapshot(snapshot);
    });
    expect(screen.getByRole('button', { name: text('ready') })).toBeEnabled();
  });

  it('shows guest waiting and the terminal host-left explanation', async () => {
    await mount({ name: 'Guest', roomName: 'Saturday Ludo', label: 'P-8E1234', transport: 'lan' });
    const snapshot = guestSnapshot();
    snapshot.state = createLudo(() => 0);
    snapshot.round = 1;
    snapshot.seats[0]!.connected = false;
    act(() => {
      last().receiveSnapshot(snapshot);
    });
    expect(screen.getByText(text('groupWaiting'))).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Roll the die' })).not.toBeInTheDocument();
    act(() => {
      last().status = 'ended';
      last().reason = 'hostLeft';
      last().notify();
    });
    expect(screen.getByText(text('groupHostLeft'))).toBeVisible();
    expect(screen.queryByRole('button', { name: text('leave') })).not.toBeInTheDocument();
  });
});

describe('Ludo local history', () => {
  it('keeps large group history compact until selected and names the gathering before deleting', async () => {
    fixture.saved = Array.from({ length: 12 }, (_, i) => ({
      id: i.toString(16).padStart(32, '0'),
      at: 1000,
      roomName: 'Gathering ' + i,
      transport: 'ble',
      gameId: i === 5 ? 'hearts' : 'ludo',
      rounds: Array.from({ length: 40 }, (_, j) => ({
        round: j + 1,
        names: ['Guest ' + j, 'Yuki', 'P3', 'P4'],
        winner: 0,
        finished: true,
        scores: [1, 2, 3, 4],
      })),
    }));
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
    expect(screen.queryByText(/Guest 39/)).toBeNull();
    const query = screen.getByRole('searchbox');
    fireEvent.change(query, { target: { value: 'Hearts' } });
    const row = screen.getByRole('button', { name: /Gathering 5/ });
    expect(row).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: text('clear') })).toBeNull();
    fireEvent.click(row);
    expect(screen.getByText(text('groupWinner', { name: 'Guest 39' }))).toBeVisible();
    expect(screen.queryByText(/Guest 0/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: text('delete') }));
    expect(within(screen.getByRole('alertdialog')).getByText('Gathering 5')).toBeVisible();
    expect(fixture.remove).not.toHaveBeenCalled();
    expect(fixture.controllers).toHaveLength(0);
  });

  it('shows a cancellable history read and retries inside the list without losing setup', async () => {
    const view = await mount();
    fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'Test A' } });
    const open = () => fireEvent.click(screen.getByRole('button', { name: text('history') }));
    let finish!: (value: unknown) => void;
    fixture.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    open();
    expect(screen.getByRole('status')).toBeVisible();
    expect(screen.queryByRole('button', { name: text('clear') })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: text('back') }));
    expect(screen.getByLabelText(text('name'))).toHaveValue('Test A');
    expect(view.onExit).not.toHaveBeenCalled();
    fixture.load.mockRejectedValueOnce(new Error('storage offline'));
    await act(async () => {
      open();
    });
    await act(async () => finish({ groups: [] }));
    expect(screen.getByRole('alert')).toHaveTextContent(text('storageError'));
    expect(screen.queryByText(text('historyEmpty'))).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    });
    expect(screen.getByText(text('historyEmpty'))).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(fixture.controllers).toHaveLength(0);
  });

  it('does not submit invalid input through the form even with conduct accepted', async () => {
    await mount();
    const name = screen.getByLabelText(text('name'));
    fireEvent.change(name, { target: { value: 'x'.repeat(25) } });
    fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
    await act(async () => {
      fireEvent.submit(name.closest('form')!);
    });
    expect(fixture.controllers).toHaveLength(0);
    expect(screen.getByLabelText(text('name'))).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the same setup and keyboard position when reading history and offers name guidance', async () => {
    const view = await mount();
    const name = screen.getByRole('textbox', { name: text('name') });
    expect(name).toHaveAccessibleDescription(text('nameHint'));
    fireEvent.change(name, { target: { value: '🍀'.repeat(24) } });
    expect(screen.getByText('24 / 24')).toBeVisible();
    expect(name).not.toHaveAttribute('aria-invalid', 'true');
    const room = screen.getByRole('textbox', { name: text('roomName') });
    fireEvent.change(room, { target: { value: 'T'.repeat(25) } });
    expect(room).toHaveAttribute('aria-invalid', 'true');
    const history = () =>
      within(screen.getByRole('banner')).getByRole('button', { name: text('history') });
    await act(async () => {
      fireEvent.click(history());
    });
    expect(screen.getByRole('heading', { name: text('history') })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape', isComposing: true });
    expect(screen.getByRole('heading', { name: text('history') })).toHaveFocus();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(history()).toHaveFocus();
    expect(screen.getByLabelText(text('name'))).toHaveValue('🍀'.repeat(24));
    expect(view.onExit).not.toHaveBeenCalled();
    expect(fixture.controllers).toHaveLength(0);
  });
  it('reads four-player results without starting a connection and confirms one-record deletion', async () => {
    fixture.saved = [
      {
        id: 'd'.repeat(32),
        at: 1000,
        roomName: 'Saved Ludo',
        transport: 'ble',
        rounds: [
          {
            round: 1,
            names: ['Host', 'Aki', 'Yuki', 'CPU 4'],
            scores: [1, 4, 2, 0],
            winner: 1,
            finished: true,
          },
        ],
      },
    ];
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
    expect(fixture.controllers).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Saved Ludo' })).toBeVisible();
    expect(screen.getByText('Host / Aki / Yuki / CPU 4')).toBeVisible();
    expect(screen.getByText(text('groupWinner', { name: 'Aki' }))).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: text('delete') }));
    const dialog = screen.getByRole('alertdialog');
    expect(fixture.remove).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: text('delete') }));
    });
    expect(fixture.remove).toHaveBeenCalledWith('d'.repeat(32));
    expect(screen.queryByRole('heading', { name: 'Saved Ludo' })).not.toBeInTheDocument();
    expect(fixture.controllers).toHaveLength(0);
  });

  it('keeps a failed deletion by the selected group, with a way back to the same list position', async () => {
    fixture.saved = Array.from({ length: 5 }, (_, index) => ({
      id: index.toString().padStart(32, '0'),
      at: 1000,
      roomName: 'Group ' + index,
      transport: 'ble',
      rounds: [],
    }));
    fixture.remove.mockRejectedValueOnce(new Error('storage offline'));
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
    fireEvent.click(screen.getByRole('button', { name: 'Group 3' }));
    const remove = async () => {
      fireEvent.click(screen.getByRole('button', { name: text('delete') }));
      await act(async () => {
        fireEvent.click(
          within(screen.getByRole('alertdialog')).getByRole('button', { name: text('delete') }),
        );
      });
    };
    await remove();
    expect(screen.getByRole('alert')).toHaveFocus();
    const entry = screen.getByRole('button', { name: 'Group 3' }).closest('article')!;
    expect(within(entry).getByRole('alert')).toHaveTextContent(text('storageError'));
    expect(fixture.saved).toHaveLength(5);
    await remove();
    expect(fixture.saved).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Group 4' })).toHaveFocus();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('removes a saved name even when Back returns to setup while a clear is finishing', async () => {
    fixture.load.mockResolvedValueOnce({ displayName: 'Stored', blocked: [], gatherings: [] });
    await mount();
    expect(screen.getByLabelText(text('name'))).toHaveValue('Stored');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
    let finish!: () => void;
    const write = new Promise<void>((resolve) => {
      finish = resolve;
    });
    fixture.clear.mockImplementationOnce(() => write);
    fireEvent.click(screen.getByRole('button', { name: text('clear') }));
    fireEvent.click(
      within(screen.getByRole('alertdialog')).getByRole('button', { name: text('clear') }),
    );
    fireEvent.click(screen.getByRole('button', { name: text('back') }));
    await act(async () => {
      finish();
      await write;
    });
    expect(screen.getByLabelText(text('name'))).toHaveValue('');
    expect(screen.getByRole('button', { name: text('history') })).toHaveFocus();
  });

  it('requires confirmation before deleting all Nearby data', async () => {
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
    fireEvent.click(screen.getByRole('button', { name: text('clear') }));
    const dialog = screen.getByRole('alertdialog');
    expect(fixture.clear).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(dialog).getByRole('button', { name: text('clear') }));
    });
    expect(fixture.clear).toHaveBeenCalledTimes(1);
    expect(fixture.controllers).toHaveLength(0);
  });
});

/**
 * The group history lists every saved gathering, whatever its game. In the
 * iOS app a gathering of a title it leaves out (app/iosWithheldGames.ts) — one
 * a TestFlight build joined, say — is not shown: the history would otherwise
 * name a game the app does not have. It stays saved, untouched, and Android
 * shows it.
 */
describe('group history and the titles the iOS app leaves out', () => {
  const group = (char: string, gameId: SavedGroup['gameId'], roomName: string): SavedGroup => ({
    gameId,
    id: char.repeat(32),
    at: 1000,
    roomName,
    transport: 'ble',
    rounds: [
      {
        round: 1,
        names: ['Host', 'Aki', 'CPU 3', 'CPU 4'],
        scores: [1, 2, 0, 0],
        winner: 1,
        finished: true,
      },
    ],
  });
  const saved = () => [
    group('a', 'blackjack', 'Card night'),
    group('b', 'hearts', 'Hearts night'),
    group('c', 'texas-holdem', 'Poker night'),
    group('d', undefined, 'Saved Ludo'),
  ];
  async function openHistory() {
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
  }

  it('hides those gatherings in the iOS app and leaves the saved history as it was', async () => {
    fixture.platform = 'ios';
    fixture.saved = saved();
    await openHistory();
    expect(screen.getByRole('heading', { name: 'Hearts night' })).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Saved Ludo' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Card night' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Poker night' })).not.toBeInTheDocument();
    expect(screen.queryByText('Blackjack')).not.toBeInTheDocument();
    expect(screen.queryByText('Texas Hold’em')).not.toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(2);
    expect(fixture.saved).toEqual(saved());
    expect(fixture.remove).not.toHaveBeenCalled();
    expect(fixture.clear).not.toHaveBeenCalled();
    expect(fixture.controllers).toHaveLength(0);
  });

  it('shows every gathering on Android', async () => {
    fixture.platform = 'android';
    fixture.saved = saved();
    await openHistory();
    for (const roomName of ['Card night', 'Hearts night', 'Poker night', 'Saved Ludo']) {
      expect(screen.getByRole('heading', { name: roomName })).toBeVisible();
    }
    expect(screen.getByText('Blackjack')).toBeVisible();
    expect(screen.getByText('Texas Hold’em')).toBeVisible();
    expect(fixture.saved).toEqual(saved());
  });
});

describe('Ludo room report and block controls', () => {
  it('reports only selected pending room/name text and confirms blocking that peer', async () => {
    await hostRoom();
    const controller = last();
    act(() => {
      controller.participants.set('link-private', { name: 'Aki', identity: 'f'.repeat(32) });
      controller.hostSession!.request('link-private', 'Aki');
    });
    const request = screen
      .getByRole('heading', { name: text('request', { name: 'Aki' }) })
      .closest('section')!;
    fireEvent.click(within(request).getByRole('button', { name: text('report') }));
    const report = screen.getByRole('dialog', { name: text('report') });
    const content = within(report).getByLabelText(text('reportContent')) as HTMLTextAreaElement;
    expect(content.value).toContain('Saturday Ludo\nAki');
    expect(content.value).not.toContain('link-private');
    expect(content.value).not.toContain('f'.repeat(32));
    expect(within(report).getByRole('button', { name: text('reportCopy') })).toBeDisabled();
    expect(controller.block).not.toHaveBeenCalled();
    fireEvent.click(within(report).getByRole('button', { name: text('cancel') }));
    fireEvent.click(within(request).getByRole('button', { name: text('blockPlayer') }));
    const confirmation = screen.getByRole('alertdialog');
    expect(within(confirmation).getByText(text('blockHistoryBody'))).toBeVisible();
    expect(controller.block).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(within(confirmation).getByRole('button', { name: text('blockPlayer') }));
    });
    expect(controller.block).toHaveBeenCalledWith('link-private');
    expect(controller.stop).not.toHaveBeenCalled();
    expect(controller.status).toBe('room');
  });

  it('lets the host block one approved participant without closing another seat', async () => {
    await hostRoom();
    const controller = last();
    act(() => {
      for (const [peer, name, seat] of [
        ['guest-a', 'Aki', 1],
        ['guest-b', 'Yuki', 2],
      ] as const) {
        controller.participants.set(peer, { name, identity: (seat === 1 ? 'd' : 'e').repeat(32) });
        controller.hostSession!.request(peer, name);
        controller.hostSession!.approve(peer, seat);
      }
    });
    const aki = screen.getByText('Aki').closest('.nearby-card')! as HTMLElement;
    fireEvent.click(within(aki).getByRole('button', { name: text('blockPlayer') }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: text('blockPlayer') }),
      );
    });
    expect(controller.block).toHaveBeenCalledWith('guest-a');
    expect(controller.hostSession!.seats[1]!.connected).toBe(false);
    expect(controller.hostSession!.seats[2]!.connected).toBe(true);
    expect(controller.status).toBe('room');
  });

  it.each(['before approval', 'in the lobby'])(
    'lets a guest report the host and block them %s',
    async (stage) => {
      await mount({
        name: 'Guest',
        roomName: 'Saturday Ludo',
        label: 'P-8E1234',
        transport: 'ble',
      });
      const controller = last();
      act(() => {
        controller.status = 'connecting';
        controller.participants.set('host-link', { name: 'Host', identity: 'f'.repeat(32) });
        controller.codes.set('host-link', '123456');
        if (stage === 'in the lobby') controller.receiveSnapshot(guestSnapshot());
        controller.notify();
      });
      expect(screen.getByText(text('confirmation', { code: '123456' }))).toBeVisible();
      expect(screen.getByRole('button', { name: text('report') })).toBeVisible();
      fireEvent.click(screen.getByRole('button', { name: text('report') }));
      const report = screen.getByRole('dialog');
      expect(
        (within(report).getByLabelText(text('reportContent')) as HTMLTextAreaElement).value,
      ).toContain('Saturday Ludo\nHost');
      fireEvent.click(within(report).getByRole('button', { name: text('cancel') }));
      fireEvent.click(screen.getByRole('button', { name: text('blockPlayer') }));
      await act(async () => {
        fireEvent.click(
          within(screen.getByRole('alertdialog')).getByRole('button', {
            name: text('blockPlayer'),
          }),
        );
      });
      expect(controller.block).toHaveBeenCalledWith('host-link');
      expect(controller.status).toBe('ended');
    },
  );

  it('keeps host details inside the collapsed seat controls during a round and preserves their actions', async () => {
    await mount({ name: 'Guest', roomName: 'Saturday Ludo', label: 'P-8E1234', transport: 'ble' });
    const controller = last();
    const snapshot = guestSnapshot();
    snapshot.state = createLudo(() => 0);
    snapshot.round = 1;
    act(() => {
      controller.participants.set('host-link', { name: 'Host', identity: 'f'.repeat(32) });
      controller.codes.set('host-link', '123456');
      controller.receiveSnapshot(snapshot);
    });
    const controls = document.querySelector('.group-seat-controls')! as HTMLElement;
    const code = screen.getByText(text('confirmation', { code: '123456' }));
    const reportButton = within(controls).getByRole('button', { name: text('report') });
    expect(controls).not.toHaveAttribute('open');
    expect(controls).toContainElement(code);
    expect(code).not.toBeVisible();
    expect(reportButton).not.toBeVisible();
    fireEvent.click(within(controls).getByText(text('groupSeats'), { selector: 'summary' }));
    expect(code).toBeVisible();
    expect(reportButton).toBeVisible();
    fireEvent.click(reportButton);
    const report = screen.getByRole('dialog');
    expect(
      (within(report).getByLabelText(text('reportContent')) as HTMLTextAreaElement).value,
    ).toContain('Saturday Ludo\nHost');
    fireEvent.click(within(report).getByRole('button', { name: text('cancel') }));
    fireEvent.click(within(controls).getByRole('button', { name: text('blockPlayer') }));
    await act(async () => {
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: text('blockPlayer') }),
      );
    });
    expect(controller.block).toHaveBeenCalledWith('host-link');
    expect(controller.status).toBe('ended');
  });

  it('reports one saved group without attaching its identifiers or other history', async () => {
    fixture.saved = [
      {
        id: 'd'.repeat(32),
        at: 1000,
        roomName: 'Chosen game',
        transport: 'ble',
        rounds: [
          {
            round: 1,
            names: ['Host', 'Aki', 'Yuki', 'CPU 4'],
            scores: [0, 0, 0, 0],
            winner: null,
            finished: false,
          },
        ],
      },
      {
        id: 'e'.repeat(32),
        at: 2000,
        roomName: 'Other private game',
        transport: 'lan',
        rounds: [
          {
            round: 1,
            names: ['Other host', 'Other guest', 'CPU 3', 'CPU 4'],
            scores: [0, 0, 0, 0],
            winner: null,
            finished: false,
          },
        ],
      },
    ];
    await mount();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('history') }));
    });
    const chosen = screen.getByRole('heading', { name: 'Chosen game' }).closest('article')!;
    fireEvent.click(within(chosen).getByRole('button', { name: text('report') }));
    const content = within(screen.getByRole('dialog')).getByLabelText(
      text('reportContent'),
    ) as HTMLTextAreaElement;
    expect(content.value).toContain('Chosen game\nHost\nAki\nYuki\nCPU 4');
    expect(content.value).not.toContain('d'.repeat(32));
    expect(content.value).not.toContain('Other private game');
    expect(content.value).not.toContain('Other guest');
    expect(fixture.controllers).toHaveLength(0);
  });

  it('reports and hides a discovered listing locally without joining or blocking', async () => {
    await mount({ name: 'Guest', roomName: 'Saturday Ludo', label: 'P-8E1234', transport: 'ble' });
    const controller = last();
    fireEvent.click(screen.getByRole('button', { name: text('report') }));
    const report = screen.getByRole('dialog');
    const content = within(report).getByLabelText(text('reportContent')) as HTMLTextAreaElement;
    expect(content.value).toContain('Saturday Ludo');
    expect(content.value).not.toContain('P-8E1234');
    expect(content.value).not.toContain('peer-ludo');
    fireEvent.click(within(report).getByRole('button', { name: text('cancel') }));
    fireEvent.click(screen.getByRole('button', { name: text('hideListing') }));
    expect(screen.queryByRole('button', { name: /Saturday Ludo/ })).not.toBeInTheDocument();
    expect(screen.getByText(text('hideListingHint'))).toBeVisible();
    expect(controller.join).not.toHaveBeenCalled();
    expect(controller.block).not.toHaveBeenCalled();
    expect(controller.stop).not.toHaveBeenCalled();
  });
});

describe('Ludo room navigation cleanup', () => {
  it.each(['searching', 'connecting'])(
    'stops an unapproved guest %s before leaving the view',
    async (status) => {
      const view = await mount({
        name: 'Guest',
        roomName: 'Saturday Ludo',
        label: 'P-8E1234',
        transport: 'ble',
      });
      const controller = last();
      let finish!: () => void;
      const stopped = new Promise<void>((resolve) => {
        finish = resolve;
      });
      controller.stop.mockImplementation(async () => {
        await stopped;
        controller.status = 'ended';
        controller.notify();
      });
      act(() => {
        controller.status = status;
        controller.notify();
      });
      expect(view.onActiveChange).toHaveBeenLastCalledWith(false);
      if (status === 'connecting') fireEvent.keyDown(window, { key: 'Escape' });
      else fireEvent.click(screen.getByRole('button', { name: text('back') }));
      expect(controller.stop).toHaveBeenCalledTimes(1);
      expect(view.onExit).not.toHaveBeenCalled();
      await act(async () => {
        finish();
        await stopped;
      });
      expect(view.onExit).toHaveBeenCalledTimes(1);
    },
  );

  it.each(['searching', 'connecting'])(
    'stops an unapproved guest %s when hidden',
    async (status) => {
      const view = await mount({
        name: 'Guest',
        roomName: 'Saturday Ludo',
        label: 'P-8E1234',
        transport: 'lan',
      });
      const controller = last();
      act(() => {
        controller.status = status;
        controller.notify();
      });
      await act(async () => {
        view.setVisible(false);
      });
      expect(controller.stop).toHaveBeenCalledTimes(1);
      expect(controller.status).toBe('ended');
      expect(view.onExit).not.toHaveBeenCalled();
    },
  );

  it.each(['host', 'guest'])(
    'preserves an approved %s room on Back and while hidden',
    async (role) => {
      const view =
        role === 'host'
          ? await hostRoom()
          : await mount({
              name: 'Guest',
              roomName: 'Saturday Ludo',
              label: 'P-8E1234',
              transport: 'ble',
            });
      const controller = last();
      if (role === 'guest')
        act(() => {
          controller.receiveSnapshot(guestSnapshot());
        });
      expect(view.onActiveChange).toHaveBeenLastCalledWith(true);
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: text('back') }));
      });
      expect(view.onExit).toHaveBeenCalledTimes(1);
      await act(async () => {
        view.setVisible(false);
      });
      expect(controller.stop).not.toHaveBeenCalled();
      expect(controller.status).toBe('room');
    },
  );

  it.each(['delete', 'clear'] as const)(
    'does not reopen history after Back during a pending %s',
    async (operation) => {
      fixture.saved = [
        { id: 'd'.repeat(32), at: 1000, roomName: 'Saved Ludo', transport: 'ble', rounds: [] },
      ];
      await mount();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: text('history') }));
      });
      let finish!: () => void;
      const written = new Promise<void>((resolve) => {
        finish = resolve;
      });
      const mutation = operation === 'delete' ? fixture.remove : fixture.clear;
      mutation.mockImplementationOnce(() => written);
      fireEvent.click(screen.getByRole('button', { name: text(operation) }));
      fireEvent.click(
        within(screen.getByRole('alertdialog')).getByRole('button', { name: text(operation) }),
      );
      expect(mutation).toHaveBeenCalledTimes(1);
      const reads = fixture.load.mock.calls.length;
      fireEvent.click(screen.getByRole('button', { name: text('back') }));
      fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'New name' } });
      await act(async () => {
        finish();
        await written;
      });
      expect(screen.queryByRole('heading', { name: text('history') })).not.toBeInTheDocument();
      expect(screen.getByLabelText(text('name'))).toHaveValue('New name');
      expect(fixture.load).toHaveBeenCalledTimes(reads);
    },
  );
});

it.each([
  'hearts',
  'daifugo',
  'sevens',
  'old-maid',
  'crazy-eights',
  'durak',
  'spades',
  'texas-holdem',
  'blackjack',
  'indian-rummy',
] as const)('starts the real %s group board and retains its state while hidden', async (id) => {
  const loaded = await loadGroupGame(id);
  const ui = await mount(undefined, false, loaded);
  fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'Host' } });
  fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
  await act(async () => fireEvent.click(screen.getByRole('button', { name: text('create') })));
  fireEvent.click(screen.getByRole('button', { name: text('groupStart') }));
  const state = last().snapshot!.state;
  expect(loaded.game.valid(state, 0)).toBe(true);
  expect(ui.container.querySelector(`[data-game="${id}"]`)).toBeInTheDocument();
  ui.setVisible(false);
  expect(last().snapshot!.state).toEqual(state);
  expect(last().stop).not.toHaveBeenCalled();
});

describe('submitted Club fixed-seat host settings', () => {
  const launch = { ...clubLaunch, hostSetup: { chatEnabled: true } };
  it('starts and publishes once under StrictMode without a second settings action', async () => {
    await mount(undefined, true, undefined, launch);
    expect(fixture.controllers).toHaveLength(1);
    expect(last().start).toHaveBeenCalledOnce();
    expect(last().setup).toMatchObject({ host: true, chatEnabled: false });
    expect(fixture.publishPublic).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        language: 'en',
        chatEnabled: false,
        humans: 1,
      }),
    );
    expect(last().hostSession!.round).toBe(0);
    expect(screen.queryByRole('button', { name: text('remotePublicStart') })).toBeNull();
    expect(screen.queryByRole('checkbox', { name: text('useChat') })).toBeNull();
  });
  it('disables stale chat settings when plugin creation fails and the host retries', async () => {
    fixture.createRemote.mockRejectedValueOnce(new Error('offline'));
    await mount(undefined, false, undefined, launch);
    expect(screen.getByRole('alert')).toHaveTextContent(text('remoteError'));
    expect(screen.queryByText(text('remoteUnavailable'))).toBeNull();
    expect(fixture.controllers).toHaveLength(0);
    expect(screen.queryByRole('checkbox', { name: text('useChat') })).toBeNull();
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: text('remoteRetry') }));
    });
    expect(last().setup.chatEnabled).toBe(false);
    expect(fixture.publishPublic).toHaveBeenCalledOnce();
  });
  it.each([
    ['club-membership-required', 'remoteError'],
    ['unsupported', 'remoteUnavailable'],
  ] as const)('distinguishes a %s failure from device support', async (reason, message) => {
    fixture.createRemote.mockRejectedValueOnce(new Error(reason));
    await mount(undefined, false, undefined, launch);
    expect(screen.getByRole('alert')).toHaveTextContent(text(message));
    expect(screen.getByRole('button', { name: text('remoteRetry') })).toBeEnabled();
    expect(fixture.controllers).toHaveLength(0);
  });
  it.each(['document', 'native'] as const)(
    'cancels a pending launch across background and return until explicit retry (%s)',
    async (mode) => {
      fixture.platform = 'ios';
      let resolve!: (value: unknown) => void;
      fixture.createRemote.mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      );
      await mount(undefined, false, undefined, launch);
      if (mode === 'document') {
        Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
        fireEvent(document, new Event('visibilitychange'));
        Object.defineProperty(document, 'visibilityState', {
          configurable: true,
          value: 'visible',
        });
        fireEvent(document, new Event('visibilitychange'));
      } else {
        const callback = fixture.addListener.mock.calls.find(
          ([event]) => event === 'appStateChange',
        )![1];
        act(() => {
          callback({ isActive: false });
          callback({ isActive: true });
        });
      }
      await act(async () =>
        resolve({ publicStatus: 'idle', publishPublic: fixture.publishPublic }),
      );
      expect(fixture.controllers).toHaveLength(0);
      expect(fixture.publishPublic).not.toHaveBeenCalled();
      expect(screen.getByRole('alert')).toHaveTextContent(text('remoteError'));
      expect(screen.queryByText(text('remoteUnavailable'))).toBeNull();
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: text('remoteRetry') }));
      });
      expect(last().setup.chatEnabled).toBe(false);
      expect(fixture.publishPublic).toHaveBeenCalledOnce();
    },
  );
});

describe('group host optional arrival notifications', () => {
  it('arms one group gathering after opt-in and clears it on destruction', async () => {
    fixture.platform = 'android';
    fixture.notifications.requestPermission.mockResolvedValue({ permission: 'granted' });
    fixture.notifications.getStatus.mockResolvedValue({ permission: 'granted' });
    fixture.notifications.configureNearby.mockResolvedValue(undefined);
    const view = await mount();
    expect(fixture.notifications.requestPermission).not.toHaveBeenCalled();
    await act(async () =>
      fireEvent.click(screen.getByRole('checkbox', { name: text('matchNotifyRequests') })),
    );
    fireEvent.change(screen.getByLabelText(text('name')), { target: { value: 'Host' } });
    fireEvent.click(screen.getByRole('checkbox', { name: text('accept') }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: text('create') })));
    expect(last().start).toHaveBeenCalledOnce();
    expect(fixture.notifications.configureNearby).toHaveBeenCalledWith(
      expect.objectContaining({ enabled: true, game: 'ludo' }),
    );
    view.unmount();
    await act(async () => {});
    expect(fixture.notifications.configureNearby).toHaveBeenLastCalledWith({ enabled: false });
  });
});

describe('the group online start alert', () => {
  async function refusedStart(
    refusal: 'club-stopped' | null,
    error = true,
    language: 'en' | 'ja' = 'en',
  ) {
    await mount(undefined, false, undefined, clubLaunch, language);
    await act(async () => {
      fireEvent.click(
        screen.getByRole('button', { name: nearbyText(language, 'remotePublicStart') }),
      );
    });
    const controller = last();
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
    act(() => controller.notify());
    expect(screen.getAllByRole('alert').filter((a) => a.textContent === 'stopped en')).toHaveLength(
      1,
    );
    expect(screen.queryByText(text('onlineStartError'))).toBeNull();
  });
  it('no start alert without a start error, even if a sentence is on offer', async () => {
    // The stub still offers the sentence; only error may open the alert.
    const controller = await refusedStart('club-stopped', false);
    act(() => controller.notify());
    expect(screen.queryByText('stopped en')).toBeNull();
    expect(screen.queryByText(text('onlineStartError'))).toBeNull();
    expect(
      screen
        .queryAllByRole('alert')
        .filter(
          (a) => a.textContent === 'stopped en' || a.textContent === text('onlineStartError'),
        ),
    ).toHaveLength(0);
  });
  it("Club's sentence appears once in the whole screen, in the start alert", async () => {
    const controller = await refusedStart('club-stopped');
    act(() => controller.notify());
    // A pattern, not the exact string: a copy appended to another line counts too.
    const found = screen.getAllByText(/stopped en/);
    expect(found).toHaveLength(1);
    expect(found[0]).toHaveAttribute('role', 'alert');
  });
  it('any other start failure still shows onlineStartError', async () => {
    const controller = await refusedStart(null);
    act(() => controller.notify());
    expect(
      screen.getAllByRole('alert').filter((a) => a.textContent === text('onlineStartError')),
    ).toHaveLength(1);
    expect(screen.queryByText(/^stopped /)).toBeNull();
  });
  it('the start alert follows the device language', async () => {
    const controller = await refusedStart('club-stopped', true, 'ja');
    act(() => controller.notify());
    const found = screen.getAllByText(/stopped ja/);
    expect(found).toHaveLength(1);
    expect(found[0]).toHaveAttribute('role', 'alert');
    expect(screen.queryByText(/stopped en/)).toBeNull();
    expect(screen.queryByText(nearbyText('ja', 'onlineStartError'))).toBeNull();
  });
  it('the Root draws one start alert while RemotePanel is on the same screen', async () => {
    const controller = await refusedStart('club-stopped');
    const session = controller.hostSession!;
    // A finished round: the roll limit (10000) reached with no seat home.
    const finished = {
      ...createLudo(() => 0),
      rollIndex: 10_000,
      result: { kind: 'noContest' as const },
      lastRoll: { seat: 0 as const, die: 1, kind: 'noContest' as const },
    };
    expect(isLudoState(finished) && ludoResult(finished)).toBeTruthy();
    session.state = finished;
    fixture.remotePanel.mockClear();
    act(() => controller.notify());
    expect(controller.snapshot?.state).toEqual(finished);
    expect(screen.getAllByRole('alert').filter((a) => a.textContent === 'stopped en')).toHaveLength(
      1,
    );
    expect(screen.queryByText(text('onlineStartError'))).toBeNull();
    expect(fixture.remotePanel).toHaveBeenCalled();
    expect(fixture.remotePanel.mock.calls.at(-1)![0].plugin).toBe(
      await fixture.createRemote.mock.results[0]!.value,
    );
  });
});
