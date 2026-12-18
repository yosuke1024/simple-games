import type { OnlineLaunchContext, OnlineRoundStatus } from '../online';
import { PROTOCOL_VERSION } from '../session';
import { webcrypto } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { metadataGameCode, serializeListing } from '../discovery';
import type { NativeEvent } from '../native';
import { decodeLink, INVITATION_MS, RESUME_MS } from './invitation';
import { createRemotePlugin, RemotePlugin } from './plugin';
import type {
  Signaling,
  SignalCallbacks,
  SignalRoom,
  PublicSignaling,
  PublicReservation,
  PublicCandidate,
} from './signaling';
import { ClubStoppedError, PublicRequestError } from './signaling';
import type { SignalRole } from './signalCrypto';
import * as signalCrypto from './signalCrypto';
import { Channel } from '../channel';
import { NearbyController } from '../controller';
import { GroupController } from '../groupController';
import type { GroupGame } from '../groupSession';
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
vi.mock('../notifications', () => ({
  matchNotifications: {
    configureOnline: vi.fn(async () => undefined),
    clearOnline: vi.fn(async () => undefined),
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
function publicServer(reservationMs = 90000) {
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
        ready: Promise.resolve(),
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
        expires: Date.now() + reservationMs,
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
function harness(signal: Signaling, online?: OnlineLaunchContext) {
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
    online,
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
    resumeGathering: () => {
      gather = true;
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
describe('Club launch credential renewal', () => {
  beforeEach(() => vi.stubGlobal('RTCPeerConnection', FakePeer));

  it('reuses the same ended-screen launch after five minutes with renewed credentials', async () => {
    let now = 1000000;
    const context = clubLedger('yacht', 1).contexts[0]!;
    context.now = () => now;
    context.expires = now + 300000;
    context.hostSetup = { chatEnabled: true };
    context.refresh = vi.fn(async () => ({
      clubId: context.clubId,
      memberId: context.memberId,
      accessToken: 'renewed-token',
      expires: now + 300000,
      now: context.now,
    }));
    const first = await createRemotePlugin(context);
    running.push(first as RemotePlugin);
    expect(context.refresh).not.toHaveBeenCalled();
    now += 300001;
    const retry = await createRemotePlugin(context);
    running.push(retry as RemotePlugin);
    expect(context.refresh).toHaveBeenCalledOnce();
    expect(retry.online).toMatchObject({
      id: context.id,
      clubId: context.clubId,
      memberId: context.memberId,
      gameId: 'yacht',
      onlineDisclosureAccepted: true,
      accessToken: 'renewed-token',
      expires: now + 300000,
      hostSetup: { chatEnabled: true },
    });
    expect(retry.online?.api).toBe(context.api);
    expect(retry.online?.refresh).toBe(context.refresh);
    expect(context.accessToken).toBe('token');
    expect(allPeers).toHaveLength(0);
  });

  it.each(['club', 'member', 'expired', 'invalid-expiry', 'missing-token'] as const)(
    'does not renew into a different or invalid membership (%s)',
    async (invalid) => {
      const context = clubLedger('yacht', 1).contexts[0]!;
      const now = 1000000;
      context.now = () => now;
      context.expires = now - 1;
      context.refresh = vi.fn(async () => ({
        clubId: invalid === 'club' ? 'different-club' : context.clubId,
        memberId: invalid === 'member' ? 'different-member' : context.memberId,
        accessToken: invalid === 'missing-token' ? '' : 'renewed-token',
        expires: invalid === 'expired' ? now : invalid === 'invalid-expiry' ? NaN : now + 300000,
      }));
      await expect(createRemotePlugin(context)).rejects.toThrow('club-membership-required');
      expect(allPeers).toHaveLength(0);
    },
  );

  it('keeps a failed renewal retryable without using the expired credential', async () => {
    const context = clubLedger('yacht', 1).contexts[0]!;
    context.expires = Date.now() - 1;
    context.refresh = vi.fn().mockRejectedValue(new Error('offline'));
    await expect(createRemotePlugin(context)).rejects.toThrow('offline');
    expect(allPeers).toHaveLength(0);
    expect(context.accessToken).toBe('token');
  });

  it('rejects an expired launch without renewal and distinguishes missing device capability', async () => {
    const context = clubLedger('yacht', 1).contexts[0]!;
    context.expires = Date.now() - 1;
    await expect(createRemotePlugin(context)).rejects.toThrow('club-membership-required');
    context.refresh = vi.fn();
    vi.stubGlobal('RTCPeerConnection', undefined);
    await expect(createRemotePlugin(context)).rejects.toThrow('unsupported');
    expect(context.refresh).not.toHaveBeenCalled();
  });
});

describe('remote signaling transport lifecycle', () => {
  it('admits the same group guest after both apps leave before invitation delivery and a park acknowledgement is lost', async () => {
    const bus = publicServer(150000),
      contexts = clubLedger('ludo', 2).contexts;
    bus.api.park = vi.fn(async () => {
      throw new PublicRequestError();
    });
    const host = harness(bus.signal, contexts[0]),
      guest = harness(bus.signal, contexts[1]);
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
    nativeState.enabled = true;
    await hc.start();
    const hostActivity = nativeState.listener!;
    await gc.start();
    const guestActivity = nativeState.listener!;
    hc.preparePublic();
    await host.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
    const room = hc.hostSession!.options.room;
    hostActivity({ isActive: false });
    await vi.waitFor(() => expect(host.plugin.publicStatus).toBe('parked'));
    await guest.plugin.searchPublic();
    const joining = guest.plugin
      .joinPublic(guest.plugin.publicListings[0]!.id)
      .then(({ peerId }) => gc.join(peerId));
    const result = joining.catch((error) => error as Error);
    await vi.waitFor(() => expect(bus.api.read).toHaveBeenCalled());
    expect(bus.api.room).not.toHaveBeenCalled();
    guestActivity({ isActive: false });
    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(24000);
    expect(bus.api.release).not.toHaveBeenCalled();
    expect(bus.api.close).not.toHaveBeenCalled();
    guestActivity({ isActive: true });
    hostActivity({ isActive: true });
    vi.useRealTimers();
    await vi.waitFor(() => expect(bus.api.fulfill).toHaveBeenCalledOnce());
    await result;
    await vi.waitFor(() => expect(gc.status).toBe('room'));
    expect(gc.snapshot!.room).toBe(room);
    expect(gc.snapshot!.you).toBe(1);
    expect(hc.hostSession!.members.size).toBe(1);
    expect(bus.api.reserve).toHaveBeenCalledOnce();
    expect(bus.api.room).toHaveBeenCalledOnce();
    expect(bus.api.release).not.toHaveBeenCalled();
    expect(bus.api.create).toHaveBeenCalledOnce();
    expect(hc.status).toBe('room');
    expect(gc.status).toBe('room');
  });
  it('finishes the same provisional group seat when its first admitted snapshot is lost', async () => {
    const bus = publicServer(150000),
      contexts = clubLedger('ludo', 2).contexts;
    bus.api.park = vi.fn(async () => Date.now() + 300000);
    const host = harness(bus.signal, contexts[0]),
      guest = harness(bus.signal, contexts[1]);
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
    let dropState = true;
    const send = Channel.prototype.send;
    vi.spyOn(Channel.prototype, 'send').mockImplementation(function (this: Channel, plain: string) {
      const value = JSON.parse(plain);
      if (dropState && value.group === 1 && value.type === 'state') return Promise.resolve();
      return send.call(this, plain);
    });
    nativeState.enabled = true;
    await hc.start();
    nativeState.enabled = false;
    await gc.start();
    hc.preparePublic();
    await host.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
    await guest.plugin.searchPublic();
    const { peerId } = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
    await gc.join(peerId);
    await vi.waitFor(() => expect(hc.hostSession!.members.size).toBe(1));
    expect(gc.status).not.toBe('room');
    const room = hc.hostSession!.options.room;
    vi.useFakeTimers();
    nativeState.listener?.({ isActive: false });
    for (const node of [host, guest]) {
      node.peers[0]!.iceConnectionState = 'failed';
      node.peers[0]!.oniceconnectionstatechange?.();
    }
    await vi.advanceTimersByTimeAsync(20000);
    expect(bus.api.release).not.toHaveBeenCalled();
    dropState = false;
    nativeState.listener?.({ isActive: true });
    vi.useRealTimers();
    await vi.waitFor(() => expect(gc.status).toBe('room'));
    expect(hc.hostSession!.members.size).toBe(1);
    expect(hc.hostSession!.members.get(peerId)).toBe(1);
    expect(gc.snapshot!.room).toBe(room);
    expect(gc.snapshot!.you).toBe(1);
    expect(bus.api.reserve).toHaveBeenCalledOnce();
    expect(bus.api.room).toHaveBeenCalledOnce();
    expect(bus.api.release).not.toHaveBeenCalled();
  });
  it('preserves one-sided admission and its session when the admission receipt is lost before background', async () => {
    const bus = publicServer(150000),
      contexts = clubLedger('yacht', 2).contexts;
    bus.api.park = vi.fn(async () => Date.now() + 300000);
    const host = harness(bus.signal, contexts[0]),
      guest = harness(bus.signal, contexts[1]);
    const hc = new NearbyController(
      {
        host: true,
        name: 'Host',
        roomName: 'Table',
        gameId: 'yacht',
        chatEnabled: false,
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
    let dropAdmissionReceipt = true;
    const send = Channel.prototype.send;
    vi.spyOn(Channel.prototype, 'send').mockImplementation(function (this: Channel, plain: string) {
      if (dropAdmissionReceipt && JSON.parse(plain).message?.type === 'admission-ack')
        return Promise.resolve();
      return send.call(this, plain);
    });
    nativeState.enabled = true;
    await hc.start();
    nativeState.enabled = false;
    await gc.start();
    await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false });
    await guest.plugin.searchPublic();
    const { peerId } = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
    await gc.connect(peerId);
    await vi.waitFor(() => expect(gc.session?.paired).toBe(true));
    expect(hc.session?.paired).toBe(false);
    expect(hc.session?.approvalPending).toBe(true);
    const sid = hc.session!.sid;
    expect(gc.session!.sid).toBe(sid);
    vi.useFakeTimers();
    nativeState.listener?.({ isActive: false });
    for (const node of [host, guest]) {
      node.peers[0]!.iceConnectionState = 'failed';
      node.peers[0]!.oniceconnectionstatechange?.();
    }
    await vi.advanceTimersByTimeAsync(20000);
    expect(bus.api.release).not.toHaveBeenCalled();
    dropAdmissionReceipt = false;
    nativeState.listener?.({ isActive: true });
    vi.useRealTimers();
    await vi.waitFor(() => expect(hc.session?.paired && gc.session?.paired).toBe(true));
    expect(hc.session!.sid).toBe(sid);
    expect(gc.session!.sid).toBe(sid);
    expect(bus.api.reserve).toHaveBeenCalledOnce();
    expect(bus.api.room).toHaveBeenCalledOnce();
    expect(bus.api.release).not.toHaveBeenCalled();
  });
  it.each(['same-host', 'different-host'] as const)(
    'binds a pending public group admission to its original identity after background (%s)',
    async (identity) => {
      const bus = publicServer(150000),
        contexts = clubLedger('ludo', 2).contexts;
      bus.api.park = vi.fn(async () => Date.now() + 300000);
      const host = harness(bus.signal, contexts[0]),
        guest = harness(bus.signal, contexts[1]);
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
      nativeState.enabled = true;
      await hc.start();
      nativeState.enabled = false;
      await gc.start();
      hc.preparePublic();
      host.pauseGathering();
      await host.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: false });
      await guest.plugin.searchPublic();
      const { peerId } = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
      await gc.join(peerId);
      await vi.waitFor(() => expect(host.peers[0]?.gathering.size).toBe(1));
      host.peers[0]!.channel.send.mockImplementation(() => undefined);
      guest.peers[0]!.channel.send.mockImplementation(() => undefined);
      host.resumeGathering();
      host.peers[0]!.iceGatheringState = 'complete';
      for (const changed of host.peers[0]!.gathering) changed();
      await vi.waitFor(() =>
        expect(host.plugin.authenticated() && guest.plugin.authenticated()).toBe(true),
      );
      expect(gc.status).not.toBe('room');
      expect(hc.hostSession!.members.size).toBe(0);
      vi.useFakeTimers();
      nativeState.listener?.({ isActive: false });
      for (const node of [host, guest]) {
        node.peers[0]!.iceConnectionState = 'failed';
        node.peers[0]!.oniceconnectionstatechange?.();
      }
      expect(guest.events).toContainEqual({
        type: 'disconnected',
        peerId,
        reason: 'public-retrying',
      });
      await vi.advanceTimersByTimeAsync(20000);
      expect(bus.api.release).not.toHaveBeenCalled();
      const verified: boolean[] = [];
      if (identity === 'different-host') {
        const alternate = await signalCrypto.createHostIdentity();
        const signOffer = signalCrypto.signOffer,
          verifyOffer = signalCrypto.verifyOffer;
        vi.spyOn(signalCrypto, 'signOffer').mockImplementation((invite, attempt, description) =>
          signOffer(invite, attempt, description, alternate.privateKey),
        );
        vi.spyOn(signalCrypto, 'verifyOffer').mockImplementation(async (...args) => {
          const valid = await verifyOffer(...args);
          verified.push(valid);
          return valid;
        });
      }
      nativeState.listener?.({ isActive: true });
      vi.useRealTimers();
      if (identity === 'different-host') {
        await vi.waitFor(() => expect(verified).toContain(false));
        expect(guest.plugin.authenticated()).toBe(false);
        expect(gc.status).not.toBe('room');
        expect(hc.hostSession!.members.size).toBe(0);
        expect(bus.api.reserve).toHaveBeenCalledOnce();
        expect(bus.api.room).toHaveBeenCalledOnce();
        return;
      }
      await vi.waitFor(() => expect(gc.status).toBe('room'));
      expect(hc.hostSession!.members.size).toBe(1);
      expect(bus.api.reserve).toHaveBeenCalledOnce();
      expect(bus.api.room).toHaveBeenCalledOnce();
      expect(bus.api.release).not.toHaveBeenCalled();
    },
  );
  it.each(['both', 'host', 'guest'] as const)(
    'completes public controller admission after background with initial RTC open on %s',
    async (opened) => {
      const bus = publicServer(150000),
        contexts = clubLedger('yacht', 2).contexts;
      bus.api.park = vi.fn(async () => Date.now() + 300000);
      const host = harness(bus.signal, contexts[0]),
        guest = harness(bus.signal, contexts[1]);
      const hc = new NearbyController(
        {
          host: true,
          name: 'Host',
          roomName: 'Table',
          gameId: 'yacht',
          chatEnabled: false,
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
      nativeState.enabled = true;
      await hc.start();
      nativeState.enabled = false;
      await gc.start();
      host.pauseGathering();
      await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false });
      await guest.plugin.searchPublic();
      const { peerId } = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
      await gc.connect(peerId);
      await vi.waitFor(() => expect(host.peers[0]?.gathering.size).toBe(1));
      host.peers[0]!.channel.send.mockImplementation(() => undefined);
      guest.peers[0]!.channel.send.mockImplementation(() => undefined);
      if (opened === 'host')
        vi.spyOn(guest.peers[0]!.channel, 'open').mockImplementation(() => undefined);
      if (opened === 'guest')
        vi.spyOn(host.peers[0]!.channel, 'open').mockImplementation(() => undefined);
      host.resumeGathering();
      host.peers[0]!.iceGatheringState = 'complete';
      for (const changed of host.peers[0]!.gathering) changed();
      await vi.waitFor(() => {
        expect(host.plugin.authenticated()).toBe(opened !== 'guest');
        expect(guest.plugin.authenticated()).toBe(opened !== 'host');
      });
      expect(hc.session?.paired).toBe(false);
      expect(gc.session?.paired).toBe(false);
      vi.useFakeTimers();
      nativeState.listener?.({ isActive: false });
      for (const node of [host, guest]) {
        node.peers[0]!.iceConnectionState = 'failed';
        node.peers[0]!.oniceconnectionstatechange?.();
      }
      if (opened !== 'host')
        expect(guest.events).toContainEqual({
          type: 'disconnected',
          peerId,
          reason: 'public-retrying',
        });
      await vi.advanceTimersByTimeAsync(20000);
      expect(bus.api.release).not.toHaveBeenCalled();
      nativeState.listener?.({ isActive: true });
      vi.useRealTimers();
      await vi.waitFor(() => expect(hc.session?.paired && gc.session?.paired).toBe(true));
      expect(bus.api.reserve).toHaveBeenCalledOnce();
      expect(bus.api.room).toHaveBeenCalledOnce();
      expect(bus.api.release).not.toHaveBeenCalled();
    },
  );
  it('resumes parked recruitment on an active event even when the inactive event was missed', async () => {
    nativeState.enabled = true;
    const bus = publicServer(),
      host = harness(bus.signal, clubLedger('yacht', 1).contexts[0]);
    bus.api.park = vi.fn(async () => Date.now() + 300000);
    await startHost(host.plugin);
    await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false });
    vi.mocked(bus.api.open).mock.calls[0]![3]();
    expect(host.plugin.publicStatus).toBe('failed');
    nativeState.listener?.({ isActive: true });
    await vi.waitFor(() => expect(host.plugin.publicStatus).toBe('waiting'));
    expect(bus.api.create).toHaveBeenCalledOnce();
    expect(bus.api.open).toHaveBeenCalledTimes(2);
    nativeState.listener?.({ isActive: true });
    await Promise.resolve();
    expect(bus.api.open).toHaveBeenCalledTimes(2);
    expect(bus.signal.open).not.toHaveBeenCalled();
  });
  it.each(['return', 'cancel'] as const)(
    'retains an initial guest while the host is backgrounded, until %s',
    async (action) => {
      const bus = publicServer(150000),
        contexts = clubLedger('yacht', 2).contexts;
      bus.api.park = vi.fn(async () => Date.now() + 300000);
      const host = harness(bus.signal, contexts[0]),
        guest = harness(bus.signal, contexts[1]);
      nativeState.enabled = true;
      await startHost(host.plugin);
      nativeState.enabled = false;
      await guest.plugin.start({ transport: 'remote', role: 'browse', label: label() });
      host.pauseGathering();
      await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false });
      await guest.plugin.searchPublic();
      const { peerId } = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
      await guest.plugin.connect({ peerId });
      await vi.waitFor(() => expect(host.peers[0]?.gathering.size).toBe(1));
      vi.useFakeTimers();
      nativeState.listener?.({ isActive: false });
      // The signaling service closes the other pending socket when the host leaves.
      bus.sockets.find((socket) => socket.role === 'guest')!.callbacks.failed();
      expect(guest.events.some((event) => event.type === 'disconnected')).toBe(false);
      expect(bus.api.release).not.toHaveBeenCalled();
      if (action === 'cancel') {
        await guest.plugin.stop();
        const openings = vi.mocked(bus.signal.open).mock.calls.length;
        await vi.advanceTimersByTimeAsync(150001);
        expect(bus.signal.open).toHaveBeenCalledTimes(openings);
        expect(bus.api.release).toHaveBeenCalled();
        expect(guest.plugin.connectionStatus).toBe('idle');
        return;
      }
      await vi.advanceTimersByTimeAsync(20000);
      host.resumeGathering();
      nativeState.listener?.({ isActive: true });
      vi.useRealTimers();
      await vi.waitFor(() => expect(guest.plugin.authenticated()).toBe(true));
      expect(host.plugin.authenticated(peerId)).toBe(true);
      expect(bus.api.reserve).toHaveBeenCalledOnce();
      expect(bus.api.room).toHaveBeenCalledOnce();
      expect(bus.api.create).toHaveBeenCalledOnce();
      expect(bus.api.release).not.toHaveBeenCalled();
      expect(bus.signal.revoke).not.toHaveBeenCalled();
    },
  );
  it('uses the approved host notification setup for native background park and same-lobby resume', async () => {
    nativeState.enabled = true;
    const bus = publicServer(),
      context = clubLedger('yacht', 1).contexts[0]!;
    context.hostSetup = {
      chatEnabled: false,
      notifications: {
        deviceId: 'a'.repeat(32),
        title: 'Simple Games',
        body: 'Join request',
        locale: 'en',
      },
    };
    bus.api.park = vi.fn(async () => Date.now() + 300000);
    const host = harness(bus.signal, context);
    await startHost(host.plugin);
    await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false });
    expect(bus.api.create).toHaveBeenCalledWith(
      'yacht',
      expect.objectContaining({ notificationDeviceId: 'a'.repeat(32) }),
      expect.any(AbortSignal),
    );
    nativeState.listener?.({ isActive: false });
    await vi.waitFor(() => expect(host.plugin.publicStatus).toBe('parked'));
    expect(bus.api.park).toHaveBeenCalledOnce();
    expect(bus.api.close).not.toHaveBeenCalled();
    nativeState.listener?.({ isActive: true });
    await vi.waitFor(() => expect(host.plugin.publicStatus).toBe('waiting'));
    expect(bus.api.create).toHaveBeenCalledOnce();
    expect(bus.api.open).toHaveBeenCalledTimes(2);
    await host.plugin.stop();
    expect(bus.api.close).toHaveBeenCalledOnce();
  });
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
  it('keeps four seats and disables chat through one guest reconnect without disrupting other links', async () => {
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
    expect(rooms.every((room) => !room.chatEnabled)).toBe(true);
    expect(rooms[1]!.sendChat('hello')).toBe(false);
    expect(rooms.every((room) => room.messages.length === 0)).toBe(true);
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
    expect(rooms[1]!.sendChat('returned')).toBe(false);
    expect(rooms.every((room) => !room.chatEnabled && room.messages.length === 0)).toBe(true);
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
    expect(guest.sendChat('returned from public room')).toBe(false);
    expect(host.messages).toEqual([]);
  });
  it.each([90000, 150000])(
    'returns an unseated guest to search when its %i ms reservation expires',
    async (reservationMs) => {
      const bus = publicServer(reservationMs),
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
      vi.useFakeTimers();
      await gc.join(result.peerId);
      await vi.waitFor(() => expect(guest.peers).toHaveLength(1));
      const open = bus.signal.open;
      bus.signal.open = vi.fn((...args: Parameters<Signaling['open']>) => {
        const exchange = open(...args);
        if (args[2] === 'guest') queueMicrotask(() => args[4].failed());
        return exchange;
      });
      bus.sockets.find((socket) => socket.role === 'guest')!.callbacks.failed();
      expect(bus.api.release).not.toHaveBeenCalled();
      expect(guest.plugin.connectionStatus).toBe('connecting');
      await vi.advanceTimersByTimeAsync(reservationMs + 1);
      await vi.waitFor(() => expect(gc.status).toBe('searching'));
      expect(guest.plugin.connectionStatus).toBe('idle');
      expect(guest.plugin.publicStatus).toBe('failed');
      expect(bus.api.release).toHaveBeenCalled();
      expect(
        vi.mocked(bus.signal.open).mock.calls.filter((call) => call[2] === 'guest').length,
      ).toBeLessThanOrEqual(11);
      vi.useRealTimers();
      bus.signal.open = open;
      // The same search result can reserve a different free slot without closing the gathering screen.
      const retry = await guest.plugin.joinPublic(guest.plugin.publicListings[0]!.id);
      expect(retry.peerId).not.toBe(result.peerId);
    },
  );
  it('fills all four public seats with chat disabled and without more directory requests', async () => {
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
    expect(rooms[3]!.sendChat('four public players')).toBe(false);
    expect(rooms.every((room) => !room.chatEnabled && room.messages.length === 0)).toBe(true);
    expect(bus.api.search).toHaveBeenCalledTimes(3);
    expect(bus.api.reserve).toHaveBeenCalledTimes(3);
    expect(bus.api.fulfill).toHaveBeenCalledTimes(3);
    expect(bus.sockets.every((socket) => socket.closed)).toBe(true);
    expect(bus.api.release).not.toHaveBeenCalled();
  });
});

function clubLedger(game: 'yacht' | 'ludo', count: number) {
  let sequence = 0;
  const rounds = new Map<string, OnlineRoundStatus>();
  const balance = Array.from({ length: count }, () => 3);
  const results: unknown[] = [];
  const contexts: OnlineLaunchContext[] = Array.from({ length: count }, (_, member) => ({
    id: `launch${member}`,
    clubId: 'club',
    onlineDisclosureAccepted: true,
    clubName: 'Club',
    memberId: `member${member}`,
    displayName: `Player${member}`,
    accessToken: 'token',
    expires: Date.now() + 300000,
    gameId: game,
    clubStoppedText: () => 'stopped',
    api: {
      propose: async (value) => {
        const old = [...rounds.values()].find(
          (r) =>
            r.sessionId === value.sessionId && r.round === value.round && r.status !== 'cancelled',
        );
        if (old) return structuredClone(old);
        const next: OnlineRoundStatus = {
          matchId: (++sequence).toString(16).padStart(32, '0'),
          sessionId: value.sessionId,
          game: value.game,
          round: value.round,
          roster: value.participants.map((p) => ({ seat: p.seat, memberId: `member${p.seat}` })),
          cpuSeats: [...value.cpuSeats],
          status: 'pending',
          ready: [],
          expires: Date.now() + 120000,
          rated: value.cpuSeats.length === 0,
        };
        rounds.set(next.matchId, next);
        return structuredClone(next);
      },
      ready: async (id) => {
        const r = rounds.get(id)!;
        if (r.status !== 'pending') throw new Error('cancelled');
        if (!r.ready.includes(`member${member}`)) r.ready.push(`member${member}`);
        return structuredClone(r);
      },
      commit: async (id) => {
        const r = rounds.get(id)!;
        if (r.status === 'committed') return structuredClone(r);
        if (r.status !== 'pending' || r.roster.some((p) => !r.ready.includes(p.memberId)))
          throw new Error('not-ready');
        for (const p of r.roster) balance[Number(p.memberId.slice(6))]!--;
        r.status = 'committed';
        r.receipt = 'verified';
        return structuredClone(r);
      },
      get: async (id) => structuredClone(rounds.get(id)!),
      cancel: async (id) => {
        const r = rounds.get(id)!;
        if (r.status === 'pending') r.status = 'cancelled';
        return structuredClone(r);
      },
      result: async (id, value) => {
        results.push({ id, member, ...value });
        return structuredClone(rounds.get(id)!);
      },
    },
  }));
  return { contexts, balance, rounds, results };
}

describe('club member ledger with actual encrypted controllers', () => {
  it('charges the two members only after both Ready and keeps the committed round on recovery', async () => {
    const bus = publicServer(),
      ledger = clubLedger('yacht', 2);
    const nodes = ledger.contexts.map((context) => harness(bus.signal, context));
    const rooms = nodes.map(
      (node, index) =>
        new NearbyController(
          {
            host: index === 0,
            name: `Player${index}`,
            roomName: index === 0 ? 'Club game' : '',
            gameId: 'yacht',
            chatEnabled: true,
            transport: 'remote',
          },
          () => {},
          node.plugin,
        ),
    );
    controllers.push(...rooms);
    await Promise.all(rooms.map((r) => r.start()));
    await nodes[0]!.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: true });
    await nodes[1]!.plugin.searchPublic();
    const { peerId } = await nodes[1]!.plugin.joinPublic(nodes[1]!.plugin.publicListings[0]!.id);
    await rooms[1]!.connect(peerId);
    await vi.waitFor(() => expect(rooms.every((r) => r.session?.paired)).toBe(true));
    const host = rooms[0]!,
      guest = rooms[1]!;
    host.session!.proposeGame();
    await vi.waitFor(() => expect(guest.onlineRound?.status?.status).toBe('pending'));
    await host.ready();
    expect(ledger.balance).toEqual([3, 3]);
    host.setScreenVisible(false);
    await vi.waitFor(() => expect(guest.session!.peerReady).toBe(false));
    await guest.ready();
    expect(host.session!.match).toBeNull();
    expect(ledger.balance).toEqual([3, 3]);
    host.setScreenVisible(true);
    await host.ready();
    await vi.waitFor(() =>
      expect(guest.onlineRound?.status?.matchId).toBe(host.onlineRound?.status?.matchId),
    );
    await guest.ready();
    await vi.waitFor(() => expect(rooms.every((r) => r.session?.match?.round === 1)).toBe(true));
    expect(ledger.balance).toEqual([2, 2]);
    expect([...ledger.rounds.values()].filter((r) => r.status === 'committed')).toHaveLength(1);
    nodes[0]!.peers[0]!.iceConnectionState = 'failed';
    nodes[0]!.peers[0]!.oniceconnectionstatechange?.();
    nodes[1]!.peers[0]!.iceConnectionState = 'failed';
    nodes[1]!.peers[0]!.oniceconnectionstatechange?.();
    await vi.waitFor(() => expect(guest.state).toBe('reconnecting'));
    await host.retryRemote();
    await guest.retryRemote();
    await vi.waitFor(() => expect(host.state === 'room' && guest.state === 'room').toBe(true));
    expect(ledger.balance).toEqual([2, 2]);
  });
  it('starts four verified humans, reports matching summaries, and charges a rematch once', async () => {
    // A deterministic one-move fixture isolates the start/result protocol from Ludo dice.
    const game: GroupGame = {
      id: 'ludo',
      capacity: 4,
      create: () => ({ over: false }),
      valid: (s) => !!s && typeof s === 'object' && 'over' in s && typeof s.over === 'boolean',
      turn: () => 0,
      finished: (s) => (s as { over: boolean }).over,
      apply: () => ({ over: true }),
      cpu: () => null,
      result: (s) => ((s as { over: boolean }).over ? { scores: [4, 2, 1, 0], winner: 0 } : null),
    };
    const bus = publicServer(),
      ledger = clubLedger('ludo', 4);
    const nodes = ledger.contexts.map((context) => harness(bus.signal, context));
    const rooms = nodes.map(
      (node, index) =>
        new GroupController(
          {
            host: index === 0,
            name: `Player${index}`,
            roomName: index === 0 ? 'Club game' : '',
            transport: 'remote',
            chatEnabled: true,
          },
          () => {},
          node.plugin,
          game,
        ),
    );
    controllers.push(...rooms);
    await Promise.all(rooms.map((r) => r.start()));
    const host = rooms[0]!;
    host.preparePublic();
    await nodes[0]!.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: true });
    for (let i = 1; i < 4; i++) {
      await nodes[i]!.plugin.searchPublic();
      const { peerId } = await nodes[i]!.plugin.joinPublic(nodes[i]!.plugin.publicListings[0]!.id);
      await vi.waitFor(() => expect(rooms[i]!.peers.some((p) => p.id === peerId)).toBe(true));
      await rooms[i]!.join(peerId);
      await vi.waitFor(() => expect(rooms[i]!.status).toBe('room'));
    }
    await vi.waitFor(() =>
      expect(rooms.every((r) => r.onlineRound?.status?.roster.length === 4)).toBe(true),
    );
    await Promise.all(rooms.slice(1).map((r) => r.ready()));
    await vi.waitFor(() => expect(host.canReadyAndStart).toBe(true));
    expect(host.snapshot!.seats[0]!.ready).toBe(false);
    await host.readyAndStart();
    await vi.waitFor(() => expect(rooms.every((r) => r.snapshot?.round === 1)).toBe(true));
    expect(ledger.balance).toEqual([2, 2, 2, 2]);
    await vi.waitFor(() => expect(host.canAct).toBe(true));
    host.act({ finish: true });
    await vi.waitFor(() => expect(ledger.results).toHaveLength(4));
    const summaries = ledger.results as {
      outcomeDigest: string;
      ratedEligible: boolean;
      placements: { memberId: string; rank: number }[];
    }[];
    expect(new Set(summaries.map((r) => r.outcomeDigest)).size).toBe(1);
    expect(summaries.every((r) => r.ratedEligible)).toBe(true);
    expect(summaries[0]!.placements.map((p) => p.rank)).toEqual([1, 2, 2, 2]);
    await vi.waitFor(() =>
      expect(rooms.every((r) => r.onlineRound?.status?.round === 2)).toBe(true),
    );
    await Promise.all(rooms.slice(1).map((r) => r.ready()));
    await vi.waitFor(() => expect(host.canReadyAndStart).toBe(true));
    expect(host.snapshot!.seats[0]!.ready).toBe(false);
    await host.readyAndStart();
    await vi.waitFor(() => expect(rooms.every((r) => r.snapshot?.round === 2)).toBe(true));
    expect(ledger.balance).toEqual([1, 1, 1, 1]);
    expect(ledger.results).toHaveLength(4);
  });
  it('keeps a CPU-only table unlimited without creating a ledger round', async () => {
    const bus = publicServer(),
      ledger = clubLedger('ludo', 1),
      node = harness(bus.signal, ledger.contexts[0]);
    const host = new GroupController(
      { host: true, name: 'Player0', roomName: 'Club game', transport: 'remote' },
      () => {},
      node.plugin,
    );
    controllers.push(host);
    await host.start();
    await host.ready();
    await host.startRound();
    expect(host.hostSession!.round).toBe(1);
    expect(ledger.balance).toEqual([3]);
    expect(ledger.rounds.size).toBe(0);
  });
  it('starts a CPU-filled group after all members approve and blocks hidden host start', async () => {
    const bus = publicServer(),
      ledger = clubLedger('ludo', 2);
    const nodes = ledger.contexts.map((context) => harness(bus.signal, context));
    const rooms = nodes.map(
      (node, index) =>
        new GroupController(
          {
            host: index === 0,
            name: `Player${index}`,
            roomName: index === 0 ? 'Club game' : '',
            transport: 'remote',
            chatEnabled: true,
          },
          () => {},
          node.plugin,
        ),
    );
    controllers.push(...rooms);
    await Promise.all(rooms.map((r) => r.start()));
    const host = rooms[0]!,
      guest = rooms[1]!;
    host.preparePublic();
    await nodes[0]!.plugin.publishPublic({ seats: [1, 2, 3], humans: 1, chatEnabled: true });
    await nodes[1]!.plugin.searchPublic();
    const { peerId } = await nodes[1]!.plugin.joinPublic(nodes[1]!.plugin.publicListings[0]!.id);
    await vi.waitFor(() => expect(guest.peers.some((p) => p.id === peerId)).toBe(true));
    await guest.join(peerId);
    await vi.waitFor(() => expect(guest.onlineRound?.status?.status).toBe('pending'));
    await host.ready();
    await guest.ready();
    await vi.waitFor(() => expect(host.canStartRound).toBe(true));
    expect(ledger.balance).toEqual([3, 3]);
    host.setScreenVisible(false);
    await host.startRound();
    expect(host.hostSession!.round).toBe(0);
    host.setScreenVisible(true);
    await host.ready();
    await vi.waitFor(() =>
      expect(guest.onlineRound?.status?.matchId).toBe(host.onlineRound?.status?.matchId),
    );
    await guest.ready();
    await vi.waitFor(() => expect(host.canStartRound).toBe(true));
    await host.startRound();
    await vi.waitFor(() => expect(guest.snapshot?.round).toBe(1));
    expect(ledger.balance).toEqual([2, 2]);
    expect(host.onlineRound?.status?.rated).toBe(false);
    expect(host.hostSession!.seats.map((s) => s.control)).toEqual(['human', 'human', 'cpu', 'cpu']);
  });
});

describe('club-stopped lobby refusal through the plugin', () => {
  beforeEach(() => vi.stubGlobal('RTCPeerConnection', FakePeer));
  it('exposes the lobby client refusal and keeps it through the background close', async () => {
    nativeState.enabled = true;
    const bus = publicServer(),
      host = harness(bus.signal, clubLedger('yacht', 1).contexts[0]);
    vi.mocked(bus.api.create).mockRejectedValueOnce(new ClubStoppedError());
    await startHost(host.plugin);
    expect(host.plugin.publicRefusal).toBeNull();
    await expect(
      host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false }),
    ).rejects.toThrow('public-unavailable');
    expect(host.plugin.publicStatus).toBe('failed');
    expect(host.plugin.publicRefusal).toBe('club-stopped');
    nativeState.listener?.({ isActive: false });
    await vi.waitFor(() => expect(host.plugin.publicStatus).toBe('idle'));
    expect(host.plugin.publicRefusal).toBe('club-stopped');
    nativeState.listener?.({ isActive: true });
    await host.plugin.publishPublic({ seats: [1], humans: 1, chatEnabled: false });
    expect(host.plugin.publicStatus).toBe('waiting');
    expect(host.plugin.publicRefusal).toBeNull();
  });
});
