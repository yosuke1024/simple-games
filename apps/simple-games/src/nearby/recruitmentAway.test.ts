import { afterEach, describe, expect, it, vi } from 'vitest';
import { NearbyController } from './controller';
import { GroupController } from './groupController';
import type { NativeEvent, NearbyPlugin } from './native';
import type { OnlineLaunchContext } from './online';
import type { RemoteConnection } from './remoteGate';

// Crypto has its own integration coverage. Keep the real sessions, admissions,
// delivery acknowledgements and lifecycle events, with deterministic transport.
vi.mock('./channel', () => ({
  Channel: {
    create: async (
      _host: boolean,
      send: (raw: string) => Promise<void>,
      ready: () => void,
      receive: (raw: string) => void,
    ) => ({
      code: '123456',
      reconnectKey: {},
      resumeProof: async () => 'proof',
      verifyResume: async () => true,
      start: async () => ready(),
      send,
      receive: async (raw: string) => receive(raw),
      close: () => {},
    }),
  },
}));

type Controller = NearbyController | GroupController;
const controllers: Controller[] = [];
async function settle() {
  for (let i = 0; i < 100; i++) await Promise.resolve();
}

async function recruitment(group: boolean) {
  vi.useFakeTimers();
  const transport = { public: false, holdGuestAck: false, holdHostState: false };
  const nodes = new Map<string, ReturnType<typeof node>>();
  function node(id: string) {
    let listener: ((event: NativeEvent) => void) | undefined;
    let history: string | null = null;
    const frames: { data: string; peerId?: string }[] = [];
    const unexpectedLedgerCall = vi.fn(async (): Promise<never> => {
      throw new Error('No round can be prepared without a room ID');
    });
    const online: OnlineLaunchContext = {
      id,
      clubId: 'club',
      memberId: id,
      accessToken: 'token',
      expires: Date.now() + 600000,
      onlineDisclosureAccepted: true,
      clubName: 'Club',
      displayName: id,
      gameId: group ? 'ludo' : 'yacht',
      clubStoppedText: () => 'stopped',
      api: {
        propose: unexpectedLedgerCall,
        ready: unexpectedLedgerCall,
        commit: unexpectedLedgerCall,
        cancel: unexpectedLedgerCall,
        get: unexpectedLedgerCall,
        result: unexpectedLedgerCall,
      },
    };
    const emit = (event: NativeEvent) => listener?.(event);
    const plugin = {
      online,
      onlineRoomId: () => undefined,
      authenticated: () => true,
      publicPeer: () => transport.public,
      publicStatus: 'waiting' as const,
      invitationSeat: () => 1,
      closePublic: vi.fn(async () => {}),
      backgroundPublic: vi.fn(async () => {}),
      markPublicJoined: vi.fn(() => {}),
      updatePublicSeats: vi.fn(() => {}),
      retryConnections: async () => {},
      start: vi.fn<NearbyPlugin['start']>(async () => {}),
      connect: vi.fn<NearbyPlugin['connect']>(async () => {
        nodes.get('host')!.emit({ type: 'connected', peerId: id });
        emit({ type: 'connected', peerId: 'host' });
      }),
      send: vi.fn<NearbyPlugin['send']>(async (frame) => {
        frames.push(frame);
      }),
      stop: vi.fn(async () => {}),
      setListingVisible: async () => {},
      addListener: async (_name: string, callback: (event: NativeEvent) => void) => {
        listener = callback;
        return {
          remove: async () => {
            listener = undefined;
          },
        };
      },
      readHistory: async () => ({ data: history }),
      writeHistory: async ({ data }: { data: string }) => {
        history = data;
      },
      clearHistory: async () => {
        history = null;
      },
    } satisfies NearbyPlugin & Partial<RemoteConnection>;
    const result = { plugin, emit, frames };
    nodes.set(id, result);
    return result;
  }
  function make(host: boolean, id: string, plugin: NearbyPlugin) {
    const setup = {
      host,
      name: id,
      roomName: 'Room 1234',
      transport: 'remote' as const,
      chatEnabled: false,
    };
    const controller = group
      ? new GroupController(setup, () => {}, plugin)
      : new NearbyController({ ...setup, gameId: 'yacht' }, () => {}, plugin);
    controllers.push(controller);
    return controller;
  }
  const hostNative = node('host');
  const host = make(true, 'Host', hostNative.plugin);
  await host.start();
  async function pump() {
    for (let i = 0; i < 15; i++) {
      await settle();
      for (const [id, source] of nodes)
        while (source.frames.length) {
          const frame = source.frames.shift()!;
          if (group) {
            const message = JSON.parse(frame.data) as { type?: string };
            if (
              (transport.holdGuestAck && id !== 'host' && message.type === 'ack') ||
              (transport.holdHostState && id === 'host' && message.type === 'state')
            )
              continue;
          }
          const target = nodes.get(id === 'host' ? (frame.peerId ?? 'guest') : 'host');
          target?.emit({ type: 'data', peerId: id, data: frame.data });
        }
    }
    await settle();
  }
  async function arrive() {
    const guestNative = node('guest');
    const guest = make(false, 'Guest', guestNative.plugin);
    await guest.start();
    const options = hostNative.plugin.start.mock.calls[0]![0];
    guestNative.emit({ type: 'peer', id: 'host', name: options.label, listing: options.listing });
    await settle();
    if (guest instanceof GroupController) await guest.join('host');
    else await guest.connect('host');
    await pump();
    if (host instanceof GroupController) expect(host.hostSession?.members.size).toBe(1);
    else expect(host.session?.paired).toBe(true);
    return { guest, guestNative };
  }
  return { host, hostNative, arrive, pump, transport };
}

afterEach(async () => {
  const stopping = controllers.splice(0).map((controller) => controller.stop());
  await vi.advanceTimersByTimeAsync(1751);
  await Promise.all(stopping);
  vi.useRealTimers();
});

describe.each([false, true])('online host away response deadline (group=%s)', (group) => {
  it('keeps recruiting while another game is open and nobody has arrived', async () => {
    const { host, hostNative } = await recruitment(group);
    host.setScreenVisible(false);
    await vi.advanceTimersByTimeAsync(120001);
    expect(hostNative.plugin.closePublic).not.toHaveBeenCalled();
    expect(hostNative.plugin.stop).not.toHaveBeenCalled();
  });

  it('starts the 120 second response window at arrival, and pauses only once', async () => {
    const { host, hostNative, arrive, pump } = await recruitment(group);
    host.setScreenVisible(false);
    await vi.advanceTimersByTimeAsync(119000);
    await arrive();
    await vi.advanceTimersByTimeAsync(119999);
    expect(hostNative.plugin.closePublic).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(hostNative.plugin.closePublic).toHaveBeenCalledTimes(1);
    await pump();
    await vi.advanceTimersByTimeAsync(120000);
    expect(hostNative.plugin.closePublic).toHaveBeenCalledTimes(1);
  });

  it('cancels the deadline when the host returns and gives a fresh window on leaving again', async () => {
    const { host, hostNative, arrive, pump } = await recruitment(group);
    await arrive();
    host.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(119000);
    host.setScreenVisible(true);
    await pump();
    await vi.advanceTimersByTimeAsync(2000);
    expect(hostNative.plugin.closePublic).not.toHaveBeenCalled();
    host.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(120000);
    expect(hostNative.plugin.closePublic).toHaveBeenCalledTimes(1);
  });

  it('does not extend a waiting guest deadline on a repeated hidden-screen update', async () => {
    const { host, hostNative, arrive, pump } = await recruitment(group);
    await arrive();
    host.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(119000);
    host.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(1000);
    expect(hostNative.plugin.closePublic).toHaveBeenCalledTimes(1);
  });

  it('does not run the host recruitment timeout on a guest who leaves the screen', async () => {
    const { arrive, pump } = await recruitment(group);
    const { guest, guestNative } = await arrive();
    guest.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(120000);
    expect(guestNative.plugin.closePublic).not.toHaveBeenCalled();
  });

  it('lets the server park lease own background waiting instead of firing a stale screen timer', async () => {
    const { host, hostNative, arrive, pump } = await recruitment(group);
    await arrive();
    host.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(119000);
    hostNative.emit({ type: 'lifecycle', active: false });
    await vi.advanceTimersByTimeAsync(2000);
    expect(hostNative.plugin.closePublic).not.toHaveBeenCalled();
    expect(hostNative.plugin.backgroundPublic).not.toHaveBeenCalled();
    hostNative.emit({ type: 'lifecycle', active: true });
    await pump();
    await vi.advanceTimersByTimeAsync(119999);
    expect(hostNative.plugin.closePublic).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(hostNative.plugin.closePublic).toHaveBeenCalledTimes(1);
  });

  it('cancels the response deadline when the waiting participant leaves', async () => {
    const { host, hostNative, arrive, pump } = await recruitment(group);
    const { guest } = await arrive();
    host.setScreenVisible(false);
    await pump();
    await vi.advanceTimersByTimeAsync(119000);
    const stopping = guest.stop();
    await pump();
    await vi.advanceTimersByTimeAsync(1751);
    await stopping;
    await vi.advanceTimersByTimeAsync(120000);
    expect(hostNative.plugin.closePublic).not.toHaveBeenCalled();
  });
});

it('still bounds an empty two-player recruitment to ten minutes', async () => {
  const { host, hostNative } = await recruitment(false);
  host.setScreenVisible(false);
  await vi.advanceTimersByTimeAsync(599999);
  expect(hostNative.plugin.stop).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  expect(hostNative.plugin.stop).toHaveBeenCalledTimes(1);
});

describe('group provisional public seats', () => {
  it.each(['snapshot', 'ack'] as const)(
    'resumes the same seat after losing its first %s',
    async (lost) => {
      const { host, hostNative, arrive, pump, transport } = await recruitment(true);
      if (!(host instanceof GroupController)) throw new Error('group fixture');
      transport.public = true;
      transport.holdHostState = lost === 'snapshot';
      transport.holdGuestAck = lost === 'ack';
      host.preparePublic();
      const { guest, guestNative } = await arrive();
      if (!(guest instanceof GroupController)) throw new Error('group fixture');
      const room = host.snapshot!.room;
      expect(host.hostSession!.isHeld(1)).toBe(true);
      expect(hostNative.plugin.markPublicJoined).not.toHaveBeenCalled();
      expect(hostNative.plugin.updatePublicSeats).toHaveBeenLastCalledWith([1, 2, 3], 1);
      hostNative.emit({ type: 'disconnected', peerId: 'guest', reason: 'public-retrying' });
      guestNative.emit({
        type: 'disconnected',
        peerId: 'host',
        reason: lost === 'snapshot' ? 'public-retrying' : 'connection',
      });
      await pump();
      await vi.advanceTimersByTimeAsync(20000);
      expect(host.hostSession!.isHeld(1)).toBe(true);
      expect(host.hostSession!.seats[1]!.connected).toBe(false);
      transport.holdHostState = transport.holdGuestAck = false;
      hostNative.emit({ type: 'connected', peerId: 'guest' });
      guestNative.emit({ type: 'connected', peerId: 'host' });
      await pump();
      expect(guest.status).toBe('room');
      expect(guest.snapshot).toMatchObject({ room, you: 1, round: 0 });
      expect(host.hostSession!.members.get('guest')).toBe(1);
      expect(host.hostSession!.seats[1]).toMatchObject({
        name: 'Guest',
        ready: false,
        connected: true,
      });
      expect(hostNative.plugin.markPublicJoined).toHaveBeenCalledWith('guest');
      expect(hostNative.plugin.updatePublicSeats).toHaveBeenLastCalledWith([2, 3], 2);
    },
  );

  it.each([false, true])(
    'releases an expired provisional seat and preserves an explicit CPU choice (%s)',
    async (cpu) => {
      const { host, hostNative, arrive, pump, transport } = await recruitment(true);
      if (!(host instanceof GroupController)) throw new Error('group fixture');
      transport.public = true;
      transport.holdHostState = true;
      host.preparePublic();
      await arrive();
      hostNative.emit({ type: 'disconnected', peerId: 'guest', reason: 'public-retrying' });
      await pump();
      if (cpu) host.control(1, 'cpu');
      transport.public = false;
      hostNative.emit({ type: 'disconnected', peerId: 'guest', reason: 'public-failed' });
      await pump();
      expect(host.hostSession!.isHeld(1)).toBe(false);
      expect(host.hostSession!.seats[1]!.control).toBe(cpu ? 'cpu' : 'open');
      expect(host.hostSession!.round).toBe(0);
    },
  );
});
