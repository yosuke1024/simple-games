import { PROTOCOL_VERSION } from '../session';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { metadataGameCode, serializeListing } from '../discovery';
import type { NativeEvent } from '../native';
import { decodeLink, INVITATION_MS, RESUME_MS } from './invitation';
import { RemotePlugin } from './plugin';
import type {
  Signaling,
  SignalCallbacks,
  SignalRoom,
  PublicSignaling,
  PublicReservation,
  PublicCandidate,
} from './signaling';
import type { SignalRole } from './signalCrypto';
import { Channel } from '../channel';
import { NearbyController } from '../controller';
import { GroupController } from '../groupController';
const nativeState = vi.hoisted(() => ({
  enabled: false,
  active: true,
  listener: null as null | ((state: { isActive: boolean }) => void),
}));
vi.mock('@capacitor/core', async (original) => ({
  ...(await original<typeof import('@capacitor/core')>()),
  Capacitor: { isNativePlatform: () => nativeState.enabled, getPlatform: () => 'android' },
}));
vi.mock('@capacitor/app', () => ({
  App: {
    getState: async () => ({ isActive: nativeState.active }),
    addListener: async (_name: string, listener: (state: { isActive: boolean }) => void) => {
      nativeState.listener = listener;
      return {
        remove: async () => {
          nativeState.listener = null;
        },
      };
    },
  },
}));
const sdp = (setup = 'actpass', fingerprint = Array(32).fill('AB').join(':')) =>
  [
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'a=mid:0',
    'a=ice-ufrag:abcd',
    'a=ice-pwd:abcdefghijklmnopqrstuv',
    `a=fingerprint:sha-256 ${fingerprint}`,
    `a=setup:${setup}`,
    'a=sctp-port:5000',
    'a=candidate:1 1 udp 123 203.0.113.12 1234 typ srflx raddr 192.168.0.1 rport 1234',
    '',
  ].join('\r\n');
const label = (game: 'yacht' | 'chess' = 'yacht') => `P-${metadataGameCode(game)}ABCD`;
class FakeChannel {
  label = 'simple-games-v1';
  ordered = true;
  maxRetransmits = null;
  maxPacketLifeTime = null;
  readyState = 'connecting';
  bufferedAmount = 0;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: ((event: { data: unknown }) => void) | null = null;
  other: FakeChannel | null = null;
  send = vi.fn((data: string) => {
    queueMicrotask(() => this.other?.onmessage?.({ data }));
  });
  close = vi.fn(() => {
    this.readyState = 'closed';
  });
  open() {
    this.readyState = 'open';
    this.onopen?.();
  }
}
const allPeers: FakePeer[] = [];
class FakePeer {
  fingerprint = Array(32)
    .fill((allPeers.length + 1).toString(16).padStart(2, '0').toUpperCase())
    .join(':');
  constructor() {
    allPeers.push(this);
  }
  iceGatheringState = 'complete';
  iceConnectionState = 'new';
  localDescription: { sdp: string } | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  ondatachannel: ((event: { channel: RTCDataChannel }) => void) | null = null;
  readonly channel = new FakeChannel();
  readonly gathering = new Set<() => void>();
  createOffer = async () => ({ type: 'offer', sdp: sdp('actpass', this.fingerprint) });
  createAnswer = async () => ({ type: 'answer', sdp: sdp('active', this.fingerprint) });
  setLocalDescription = async (value: { sdp: string }) => {
    this.localDescription = value;
  };
  setRemoteDescription = vi.fn(async (value: { type: string; sdp: string }): Promise<void> => {
    const fingerprint = value.sdp.match(/a=fingerprint:sha-256 (.+)/)?.[1]?.trim();
    const other = allPeers.find((peer) => peer.fingerprint === fingerprint);
    if (!other) throw new Error('unknown-peer');
    this.channel.other = other.channel;
    other.channel.other = this.channel;
    if (value.type === 'offer')
      this.ondatachannel?.({ channel: this.channel as unknown as RTCDataChannel });
    else
      queueMicrotask(() => {
        this.channel.open();
        other.channel.open();
      });
  });
  createDataChannel = () => this.channel as unknown as RTCDataChannel;
  addEventListener = (_type: string, fn: () => void) => {
    this.gathering.add(fn);
  };
  removeEventListener = (_type: string, fn: () => void) => {
    this.gathering.delete(fn);
  };
  close = vi.fn();
}
function server() {
  let sequence = 0;
  const sockets: {
    id: string;
    role: SignalRole;
    callbacks: SignalCallbacks;
    closed: boolean;
    done: ReturnType<typeof vi.fn>;
    send: ReturnType<typeof vi.fn>;
    close: ReturnType<typeof vi.fn>;
  }[] = [];
  const signal: Signaling = {
    createRoom: vi.fn(async () => ({
      v: 2 as const,
      id: (++sequence).toString(16).padStart(32, '0'),
      hostToken: 'h'.repeat(80),
      guestToken: 'g'.repeat(80),
      expires: Date.now() + RESUME_MS,
      inviteExpires: Date.now() + INVITATION_MS,
    })),
    open: vi.fn((id, _token, role, _waitMs, callbacks) => {
      const socket = {
        id,
        role,
        callbacks,
        closed: false,
        done: vi.fn(() => {
          socket.closed = true;
        }),
        close: vi.fn(() => {
          socket.closed = true;
        }),
        send: vi.fn((payload: string) => {
          const other = [...sockets]
            .reverse()
            .find((s) => s.id === id && s.role !== role && !s.closed);
          if (!other) throw new Error('missing-peer');
          queueMicrotask(() => other.callbacks.signal(payload));
        }),
      };
      sockets.push(socket);
      const other = [...sockets].reverse().find((s) => s.id === id && s.role !== role && !s.closed);
      if (other)
        queueMicrotask(() => {
          const attempt = (++sequence).toString(16).padStart(32, '0');
          other.callbacks.ready(attempt);
          callbacks.ready(attempt);
        });
      return socket;
    }),
    revoke: vi.fn(async () => undefined),
  };
  return { signal, sockets };
}
function publicServer() {
  const bus = server();
  let notify!: (reservation: PublicReservation) => void;
  let candidate!: PublicCandidate;
  let seats = [1, 2, 3];
  let next = 50;
  const reservations = new Map<
    string,
    { reservation: PublicReservation; envelope?: string; exchangeKey?: string }
  >();
  const api: PublicSignaling = {
    create: vi.fn(async (game, value) => {
      candidate = {
        id: 'a'.repeat(32),
        game,
        protocol: PROTOCOL_VERSION,
        capacity: value.capacity,
        humans: value.humans,
        chatEnabled: value.chat,
        hostKey: value.hostKey,
        expires: Date.now() + 600000,
      };
      seats = [...value.seats];
      return { id: candidate.id, hostToken: 'h'.repeat(80), expires: candidate.expires };
    }),
    open: vi.fn((_game, _lobby, reserved) => {
      notify = reserved;
      return {
        presence: vi.fn((value) => {
          seats = [...value.seats];
          candidate.humans = value.humans;
        }),
        close: vi.fn(),
      };
    }),
    search: vi.fn(async () => [candidate]),
    reserve: vi.fn(async (_game, _lobby, guestKey, exchangeKey) => {
      const seat = seats.shift()!;
      const reservation = {
        id: (++next).toString(16).padStart(32, '0'),
        seat,
        expires: Date.now() + 90000,
        guestKey,
        exchangeKey,
      };
      reservations.set(reservation.id, { reservation });
      queueMicrotask(() => notify(reservation));
      return {
        id: reservation.id,
        seat,
        expires: reservation.expires,
        reservationToken: 'r'.repeat(80),
      };
    }),
    room: vi.fn(async (_game, _lobby, id, signal) => {
      const result = await bus.signal.createRoom(reservations.get(id)!.reservation.seat, signal);
      result.inviteExpires = reservations.get(id)!.reservation.expires;
      return result;
    }),
    fulfill: vi.fn(async (_game, _lobby, id, envelope, exchangeKey) => {
      Object.assign(reservations.get(id)!, { envelope, exchangeKey });
    }),
    read: vi.fn(async (_game, _lobby, held) => {
      // Let the in-memory host finish encryption; production polls with the explicit 2s bound.
      await vi.waitFor(() => expect(reservations.get(held.id)?.envelope).toBeTruthy());
      const value = reservations.get(held.id)!;
      return {
        state: 'ready' as const,
        seat: held.seat,
        expires: held.expires,
        envelope: value.envelope!,
        exchangeKey: value.exchangeKey!,
        hostKey: candidate.hostKey,
      };
    }),
    release: vi.fn(async () => undefined),
    close: vi.fn(async () => undefined),
  };
  bus.signal.public = api;
  return { ...bus, api, reservations };
}
const running: RemotePlugin[] = [];
const controllers: (NearbyController | GroupController)[] = [];
function harness(signal: Signaling) {
  const peers: FakePeer[] = [];
  const events: NativeEvent[] = [];
  let gather = true;
  const plugin = new RemotePlugin(
    {
      readHistory: async () => ({ data: null }),
      writeHistory: async () => undefined,
      clearHistory: async () => undefined,
    },
    () => {
      const peer = new FakePeer();
      if (!gather) peer.iceGatheringState = 'gathering';
      peers.push(peer);
      return peer as unknown as RTCPeerConnection;
    },
    signal,
  );
  running.push(plugin);
  void plugin.addListener('nearbyEvent', (event) => events.push(event));
  return {
    plugin,
    peers,
    events,
    pauseGathering: () => {
      gather = false;
    },
  };
}
const startHost = (plugin: RemotePlugin) =>
  plugin.start({
    transport: 'remote',
    role: 'advertise',
    label: label(),
    listing: serializeListing(label(), 'Table', 'yacht')!,
    maxPeers: 3,
  });
async function connected() {
  const bus = server(),
    host = harness(bus.signal),
    guest = harness(bus.signal);
  await startHost(host.plugin);
  const url = await host.plugin.createInvite();
  await guest.plugin.start({ transport: 'remote', role: 'browse', label: label() });
  const { peerId } = await guest.plugin.receiveLink(url);
  await guest.plugin.connect({ peerId: peerId! });
  await vi.waitFor(() => expect(host.peers[0]?.setRemoteDescription).toHaveBeenCalled());
  await vi.waitFor(() => expect(guest.plugin.authenticated()).toBe(true));
  return { bus, host, guest, peerId: peerId!, url };
}
beforeEach(() => {
  nativeState.enabled = false;
  nativeState.active = true;
  nativeState.listener = null;
  vi.stubGlobal('crypto', webcrypto);
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
});
afterEach(async () => {
  await Promise.all(controllers.splice(0).map((c) => c.stop()));
  await Promise.all(running.splice(0).map((p) => p.stop()));
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  allPeers.length = 0;
});
describe('remote signaling transport lifecycle', () => {
  it('honors native app background events even when document visibility stays visible', async () => {
    nativeState.enabled = true;
    const bus = server(),
      host = harness(bus.signal);
    await startHost(host.plugin);
    await host.plugin.createInvite();
    expect(bus.signal.open).toHaveBeenCalledOnce();
    nativeState.listener?.({ isActive: false });
    expect(bus.sockets[0]!.closed).toBe(true);
    await host.plugin.retryConnections();
    expect(bus.signal.open).toHaveBeenCalledOnce();
    nativeState.listener?.({ isActive: true });
    expect(bus.signal.open).toHaveBeenCalledTimes(2);
    await host.plugin.stop();
    expect(nativeState.listener).toBeNull();
  });

  it('joins from one invite, closes signaling and keeps gameplay off the service', async () => {
    const { bus, host, guest, peerId, url } = await connected();
    expect(decodeLink(url)).not.toHaveProperty('hostToken');
    expect(bus.sockets).toHaveLength(2);
    expect(
      bus.sockets.every(
        (s) => s.closed && s.done.mock.calls.length === 1 && s.send.mock.calls.length === 1,
      ),
    ).toBe(true);
    expect(host.plugin.authenticated(peerId)).toBe(true);
    expect(guest.plugin.outgoingLinks).toEqual([]);
    await host.plugin.send({ data: 'encrypted gameplay' });
    expect(host.peers[0]!.channel.send).toHaveBeenCalledWith('encrypted gameplay');
    expect(bus.sockets[0]!.send).toHaveBeenCalledTimes(1);
    expect(bus.signal.revoke).not.toHaveBeenCalled();
    expect(host.plugin.connectionStatus).toBe('connected');
  });
  it('rejects wrong-game links without claiming an invitation and gathers only after both participants arrive', async () => {
    const bus = server(),
      host = harness(bus.signal),
      guest = harness(bus.signal);
    await startHost(host.plugin);
    expect(host.peers).toHaveLength(0);
    const url = await host.plugin.createInvite();
    expect(host.peers).toHaveLength(0);
    await guest.plugin.start({ transport: 'remote', role: 'browse', label: label('chess') });
    await expect(guest.plugin.receiveLink(url)).rejects.toThrow();
    await guest.plugin.stop();
    await guest.plugin.start({ transport: 'remote', role: 'browse', label: label() });
    expect(await guest.plugin.receiveLink(url)).toEqual({ peerId: decodeLink(url).id });
  });
  it('cancels room creation and revokes a late result without opening a socket', async () => {
    const bus = server(),
      host = harness(bus.signal);
    let resolve!: (room: SignalRoom) => void;
    vi.mocked(bus.signal.createRoom).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    await startHost(host.plugin);
    const creating = host.plugin.createInvite();
    const rejected = expect(creating).rejects.toThrow('cancelled');
    await vi.waitFor(() => expect(resolve).toBeDefined());
    await host.plugin.stop();
    resolve({
      v: 2,
      id: 'a'.repeat(32),
      hostToken: 'h'.repeat(80),
      guestToken: 'g'.repeat(80),
      expires: Date.now() + RESUME_MS,
      inviteExpires: Date.now() + INVITATION_MS,
    });
    await rejected;
    expect(bus.signal.open).not.toHaveBeenCalled();
    expect(bus.signal.revoke).toHaveBeenCalledTimes(1);
  });
  it('cancels in-flight ICE gathering and ignores late callbacks after stop', async () => {
    const bus = server(),
      host = harness(bus.signal),
      guest = harness(bus.signal);
    host.pauseGathering();
    await startHost(host.plugin);
    const invite = await host.plugin.createInvite();
    await guest.plugin.start({ transport: 'remote', role: 'browse', label: label() });
    const { peerId } = await guest.plugin.receiveLink(invite);
    await guest.plugin.connect({ peerId: peerId! });
    await vi.waitFor(() => expect(host.peers[0]?.gathering.size).toBe(1));
    const lateOpen = host.peers[0]!.channel.onopen!;
    await host.plugin.stop();
    lateOpen();
    expect(host.peers[0]!.gathering.size).toBe(0);
    expect(bus.sockets[0]!.send).not.toHaveBeenCalled();
    expect(host.events.some((event) => event.type === 'connected')).toBe(false);
  });
  it('bounds UTF-8 frames and buffered sends independently of signaling', async () => {
    const { host } = await connected();
    await expect(host.plugin.send({ data: '界'.repeat(1366) })).rejects.toThrow();
    host.peers[0]!.channel.bufferedAmount = 65537;
    await expect(host.plugin.send({ data: 'small' })).rejects.toThrow();
    host.peers[0]!.channel.onmessage?.({ data: '界'.repeat(1366) });
    expect(host.plugin.authenticated()).toBe(false);
  });
  it('retains held-seat credentials, retries at most three times and stops while backgrounded', async () => {
    const { bus, host, peerId } = await connected();
    vi.useFakeTimers();
    host.peers[0]!.iceConnectionState = 'failed';
    host.peers[0]!.oniceconnectionstatechange?.();
    for (let n = 0; n < 3; n++) {
      await vi.advanceTimersByTimeAsync(3001);
      const latest = bus.sockets.at(-1)!;
      expect(latest.id).toBe(peerId);
      latest.callbacks.failed();
    }
    await vi.advanceTimersByTimeAsync(180000);
    expect(bus.signal.open).toHaveBeenCalledTimes(5);
    expect(host.plugin.connectionStatus).toBe('failed');
    expect(bus.signal.revoke).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await host.plugin.retryConnections();
    expect(bus.signal.open).toHaveBeenCalledTimes(5);
  });
  it('revokes unused seat invites on round start and keeps connected seats recoverable', async () => {
    const { bus, host, peerId } = await connected();
    const unused = decodeLink(await host.plugin.createInvite(2));
    await host.plugin.setListingVisible({ visible: false });
    expect(bus.signal.revoke).toHaveBeenCalledWith(unused.id, 'h'.repeat(80));
    expect(host.plugin.authenticated(peerId)).toBe(true);
    await expect(host.plugin.createInvite(2)).rejects.toThrow();
  });
});

describe('remote controllers over authenticated signaling', () => {
  it('resumes a two-player gathering with the original continuation key without a new invitation', async () => {
    const bus = server(),
      host = harness(bus.signal),
      guest = harness(bus.signal);
    const hc = new NearbyController(
      {
        host: true,
        name: 'Host',
        roomName: 'Table',
        gameId: 'yacht',
        chatEnabled: true,
        transport: 'remote',
      },
      () => {},
      host.plugin,
    );
    const gc = new NearbyController(
      {
        host: false,
        name: 'Guest',
        roomName: '',
        gameId: 'yacht',
        chatEnabled: false,
        transport: 'remote',
      },
      () => {},
      guest.plugin,
    );
    controllers.push(hc, gc);
    await hc.start();
    await gc.start();
    const invite = await host.plugin.createInvite();
    const { peerId } = await guest.plugin.receiveLink(invite);
    await gc.connect(peerId!);
    await vi.waitFor(() => expect(hc.session?.paired && gc.session?.paired).toBe(true));
    const sid = hc.session!.sid;
    let release!: () => void;
    const delayed = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = Channel.create;
    const prepare = vi.spyOn(Channel, 'create').mockImplementationOnce(async (...args) => {
      await delayed;
      return original(...args);
    });
    host.peers[0]!.iceConnectionState = 'failed';
    host.peers[0]!.oniceconnectionstatechange?.();
    guest.peers[0]!.iceConnectionState = 'failed';
    guest.peers[0]!.oniceconnectionstatechange?.();
    await vi.waitFor(() => expect(gc.state).toBe('reconnecting'));
    await hc.retryRemote();
    await gc.retryRemote();
    await vi.waitFor(() => expect(guest.peers[1]?.channel.send).toHaveBeenCalled());
    release();
    await vi.waitFor(() => expect(hc.state === 'room' && gc.state === 'room').toBe(true));
    prepare.mockRestore();
    expect(hc.session!.sid).toBe(sid);
    expect(gc.session!.sid).toBe(sid);
    expect(bus.signal.createRoom).toHaveBeenCalledTimes(1);
    expect(bus.sockets.every((socket) => socket.closed)).toBe(true);
  });
  it('keeps four seats and optional chat through one guest reconnect without disrupting other links', async () => {
    const bus = server();
    const nodes = Array.from({ length: 4 }, () => harness(bus.signal));
    const rooms = nodes.map(
      (node, i) =>
        new GroupController(
          {
            host: i === 0,
            name: `Player${i}`,
            roomName: i === 0 ? 'Table' : '',
            transport: 'remote',
            chatEnabled: true,
          },
          () => {},
          node.plugin,
        ),
    );
    controllers.push(...rooms);
    await Promise.all(rooms.map((room) => room.start()));
    for (let seat = 1; seat <= 3; seat++) {
      const invite = await nodes[0]!.plugin.createInvite(seat);
      const { peerId } = await nodes[seat]!.plugin.receiveLink(invite);
      await vi.waitFor(() =>
        expect(rooms[seat]!.peers.some((peer) => peer.id === peerId)).toBe(true),
      );
      await rooms[seat]!.join(peerId!);
      await vi.waitFor(() => expect(rooms[seat]!.status).toBe('room'));
    }
    await vi.waitFor(() =>
      expect(rooms[0]!.snapshot?.seats.every((seat) => seat.connected)).toBe(true),
    );
    rooms[1]!.sendChat('hello');
    await vi.waitFor(() =>
      expect(rooms.every((room) => room.messages.some((message) => message.text === 'hello'))).toBe(
        true,
      ),
    );
    const oldRoom = rooms[1]!.snapshot!.room;
    nodes[0]!.peers[0]!.iceConnectionState = 'failed';
    nodes[0]!.peers[0]!.oniceconnectionstatechange?.();
    nodes[1]!.peers[0]!.iceConnectionState = 'failed';
    nodes[1]!.peers[0]!.oniceconnectionstatechange?.();
    await vi.waitFor(() => expect(rooms[1]!.status).toBe('reconnecting'));
    await rooms[0]!.retryRemote();
    await rooms[1]!.retryRemote();
    await vi.waitFor(() => expect(rooms[1]!.status).toBe('room'));
    expect(rooms[1]!.snapshot!.room).toBe(oldRoom);
    expect(rooms[1]!.snapshot!.you).toBe(1);
    expect(nodes[0]!.peers).toHaveLength(4);
    expect(nodes[2]!.peers).toHaveLength(1);
    expect(nodes[3]!.peers).toHaveLength(1);
    expect(bus.signal.createRoom).toHaveBeenCalledTimes(3);
    rooms[1]!.sendChat('returned');
    await vi.waitFor(() =>
      expect(
        rooms.every((room) => room.messages.some((message) => message.text === 'returned')),
      ).toBe(true),
    );
  });
  it('joins public two-player play, closes before Ready and preserves guest-key recovery without search traffic', async () => {
    const bus = publicServer(),
      host = harness(bus.signal),
      guest = harness(bus.signal);
    const hc = new NearbyController(
      {
        host: true,
        name: 'Host',
        roomName: 'Hidden title',
        gameId: 'yacht',
        chatEnabled: true,
        transport: 'remote',
      },
      () => {},
      host.plugin,
    );
    const gc = new NearbyController(
      {
        host: false,
        name: 'Guest',
        roomName: '',
        gameId: 'yacht',
        chatEnabled: false,
        transport: 'remote',
      },
      () => {},
      guest.plugin,
    );
    controllers.push(hc, gc);
    await hc.start();
    await gc.start();
    await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: true });
    await guest.plugin.searchPublic();
    const { peerId } = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
    await gc.connect(peerId);
    await vi.waitFor(() => expect(hc.session?.paired && gc.session?.paired).toBe(true));
    hc.session!.proposeGame();
    await vi.waitFor(() => expect(gc.session!.gameProposed).toBe(true));
    let closed!: () => void;
    bus.api.close = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          closed = resolve;
        }),
    );
    const preparing = hc.ready();
    await gc.ready();
    expect(hc.session!.localReady).toBe(false);
    expect(hc.session!.match).toBeNull();
    closed();
    await preparing;
    await vi.waitFor(() => expect(hc.session!.match).not.toBeNull());
    expect(bus.api.close).toHaveBeenCalledWith('yacht', expect.anything(), [peerId]);
    const before = vi
      .mocked(bus.signal.open)
      .mock.calls.filter((call) => call[2] === 'guest')
      .at(-1)!;
    expect(before[5]).toBeTypeOf('function');
    expect(await before[5]!('b'.repeat(32))).toHaveLength(86);
    host.peers[0]!.iceConnectionState = 'failed';
    host.peers[0]!.oniceconnectionstatechange?.();
    guest.peers[0]!.iceConnectionState = 'failed';
    guest.peers[0]!.oniceconnectionstatechange?.();
    await vi.waitFor(() => expect(gc.state).toBe('reconnecting'));
    await hc.retryRemote();
    await gc.retryRemote();
    await vi.waitFor(() => expect(hc.state === 'room' && gc.state === 'room').toBe(true));
    const after = vi
      .mocked(bus.signal.open)
      .mock.calls.filter((call) => call[2] === 'guest')
      .at(-1)!;
    expect(after[5]).toBeTypeOf('function');
    expect(bus.api.search).toHaveBeenCalledOnce();
    expect(bus.api.reserve).toHaveBeenCalledOnce();
    // Restore immediate close for teardown.
    bus.api.close = vi.fn(async () => undefined);
  });
  it('admits a public group guest before withdrawing the seat and waits for close before filling CPUs', async () => {
    const bus = publicServer(),
      nodes = [harness(bus.signal), harness(bus.signal)];
    const rooms = nodes.map(
      (node, index) =>
        new GroupController(
          {
            host: index === 0,
            name: `Player${index}`,
            roomName: index === 0 ? 'Hidden title' : '',
            transport: 'remote',
            chatEnabled: true,
          },
          () => {},
          node.plugin,
        ),
    );
    controllers.push(...rooms);
    await Promise.all(rooms.map((room) => room.start()));
    const host = rooms[0]!,
      guest = rooms[1]!;
    host.preparePublic();
    await nodes[0]!.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: true });
    await nodes[1]!.plugin.searchPublic();
    const { peerId } = await nodes[1]!.plugin.joinPublic(nodes[1]!.plugin.publicListings[0]!.id);
    await vi.waitFor(() => expect(guest.peers.some((peer) => peer.id === peerId)).toBe(true));
    await guest.join(peerId);
    await vi.waitFor(() => expect(guest.status).toBe('room'));
    expect(host.hostSession!.seats[1]!.control).toBe('human');
    expect(bus.api.release).not.toHaveBeenCalled();
    host.ready();
    guest.ready();
    await vi.waitFor(() => expect(host.canStartRound).toBe(true));
    bus.api.close = vi.fn(async () => {
      throw new Error('network');
    });
    await host.startRound();
    expect(host.hostSession!.round).toBe(0);
    expect(host.hostSession!.seats[2]!.control).toBe('open');
    let closed!: () => void;
    bus.api.close = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          closed = resolve;
        }),
    );
    const starting = host.startRound();
    expect(host.canStartRound).toBe(false);
    expect(host.hostSession!.round).toBe(0);
    closed();
    await starting;
    expect(host.hostSession!.round).toBe(1);
    expect(host.hostSession!.seats.map((seat) => seat.control)).toEqual([
      'human',
      'human',
      'cpu',
      'cpu',
    ]);
    expect(bus.api.close).toHaveBeenCalledWith('ludo', expect.anything(), [peerId]);
    bus.api.close = vi.fn(async () => undefined);
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    await Promise.resolve();
    expect(bus.api.release).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
    nodes[0]!.peers[0]!.iceConnectionState = 'failed';
    nodes[0]!.peers[0]!.oniceconnectionstatechange?.();
    nodes[1]!.peers[0]!.iceConnectionState = 'failed';
    nodes[1]!.peers[0]!.oniceconnectionstatechange?.();
    await vi.waitFor(() => expect(guest.status).toBe('reconnecting'));
    await host.retryRemote();
    await guest.retryRemote();
    await vi.waitFor(() => expect(guest.status).toBe('room'));
    expect(guest.snapshot!.you).toBe(1);
    expect(bus.api.reserve).toHaveBeenCalledOnce();
    guest.sendChat('returned from public room');
    await vi.waitFor(() =>
      expect(host.messages.some((message) => message.text === 'returned from public room')).toBe(
        true,
      ),
    );
  });
  it('returns an unseated public group guest to search after direct connection failure', async () => {
    const bus = publicServer(),
      host = harness(bus.signal),
      guest = harness(bus.signal);
    const hc = new GroupController(
      { host: true, name: 'Host', roomName: 'Table', transport: 'remote' },
      () => {},
      host.plugin,
    );
    const gc = new GroupController(
      { host: false, name: 'Guest', roomName: '', transport: 'remote' },
      () => {},
      guest.plugin,
    );
    controllers.push(hc, gc);
    await hc.start();
    await gc.start();
    hc.preparePublic();
    await host.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
    guest.pauseGathering();
    await guest.plugin.searchPublic();
    const result = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
    await vi.waitFor(() => expect(gc.peers.some((peer) => peer.id === result.peerId)).toBe(true));
    await gc.join(result.peerId);
    await vi.waitFor(() => expect(guest.peers).toHaveLength(1));
    bus.sockets.find((socket) => socket.role === 'guest')!.callbacks.failed();
    await vi.waitFor(() => expect(gc.status).toBe('searching'));
    expect(guest.plugin.connectionStatus).toBe('idle');
    expect(guest.plugin.publicStatus).toBe('failed');
    expect(bus.api.release).toHaveBeenCalled();
    // The same search result can reserve a different free slot without closing the gathering screen.
    const retry = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
    expect(retry.peerId).not.toBe(result.peerId);
  });
  it('fills all four public seats and sends group chat directly without more directory requests', async () => {
    const bus = publicServer();
    const nodes = Array.from({ length: 4 }, () => harness(bus.signal));
    const rooms = nodes.map(
      (node, i) =>
        new GroupController(
          {
            host: i === 0,
            name: `Player${i}`,
            roomName: i === 0 ? 'Table' : '',
            transport: 'remote',
            chatEnabled: true,
          },
          () => {},
          node.plugin,
        ),
    );
    controllers.push(...rooms);
    await Promise.all(rooms.map((room) => room.start()));
    rooms[0]!.preparePublic();
    await nodes[0]!.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: true });
    for (let seat = 1; seat < 4; seat++) {
      const plugin = nodes[seat]!.plugin,
        controller = rooms[seat]!;
      await plugin.searchPublic();
      const { peerId } = await plugin.joinPublic(plugin.publicListings[0]!.id);
      await vi.waitFor(() =>
        expect(controller.peers.some((peer) => peer.id === peerId)).toBe(true),
      );
      await controller.join(peerId);
      await vi.waitFor(() => expect(controller.status).toBe('room'));
    }
    await vi.waitFor(() =>
      expect(rooms[0]!.snapshot!.seats.every((seat) => seat.connected)).toBe(true),
    );
    rooms[3]!.sendChat('four public players');
    await vi.waitFor(() =>
      expect(
        rooms.every((room) =>
          room.messages.some((message) => message.text === 'four public players'),
        ),
      ).toBe(true),
    );
    expect(bus.api.search).toHaveBeenCalledTimes(3);
    expect(bus.api.reserve).toHaveBeenCalledTimes(3);
    expect(bus.api.fulfill).toHaveBeenCalledTimes(3);
    expect(bus.sockets.every((socket) => socket.closed)).toBe(true);
    expect(bus.api.release).not.toHaveBeenCalled();
  });
});
