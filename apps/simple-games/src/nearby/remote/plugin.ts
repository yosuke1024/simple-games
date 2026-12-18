import type { OnlineLaunchContext, OnlineListing } from '../online';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';
import { nearbyPlugin, randomId, type NativeEvent, type NearbyPlugin } from '../native';
import { NEARBY_CAPACITY } from '../../app/nearbyGameIds';
import type { PublicOptions, RemoteConnection } from '../remoteGate';
import { gameForLabel, parseListing } from '../discovery';
import { decodeLink, encodeLink, INVITATION_MS, RESUME_MS, type Invitation } from './invitation';
import { compactDescription, expandDescription } from './sdp';
import {
  createHostIdentity,
  createAnswer,
  openSignal,
  sealSignal,
  signOffer,
  verifyAnswer,
  verifyOffer,
  type Offer,
} from './signalCrypto';
import { PublicLobbyClient } from './publicLobby';
import { publicChallengeProof, type GuestIdentity } from './publicCrypto';
import { createOnlineSignaling, signaling, type Signaling, type SignalExchange } from './signaling';

interface Pair {
  public: boolean;
  joined?: boolean;
  guestIdentity?: GuestIdentity;
  invite: Invitation;
  hostToken?: string;
  privateKey?: CryptoKey;
  connectedOnce: boolean;
  exchange?: SignalExchange;
  link?: Link;
  output: string;
  attempt: string;
  generation: number;
  attempts: number;
  retryUntil: number;
  retryTimer?: ReturnType<typeof setTimeout>;
  initialTimer?: ReturnType<typeof setTimeout>;
  failed: boolean;
}
interface Link {
  pc: RTCPeerConnection;
  channel: RTCDataChannel | null;
  authorized: boolean;
  connected: boolean;
  offer?: Offer;
  cancelGather?: () => void;
  disconnectedTimer?: ReturnType<typeof setTimeout>;
}
type StartOptions = Parameters<NearbyPlugin['start']>[0];
const bytes = (value: string) => new TextEncoder().encode(value).length;
const RETRY_WINDOW = 120000;
const MAX_ATTEMPTS = 3;
const MAX_INITIAL_ATTEMPTS = 12;

/** Signaling carries one encrypted SDP per role. Gameplay only uses DataChannel. */
export class RemotePlugin implements RemoteConnection {
  private options: StartOptions | null = null;
  private pairs = new Map<string, Pair>();
  private invitation: Invitation | null = null;
  private publicIdentity: GuestIdentity | undefined;
  private readonly publicClient: PublicLobbyClient;
  private listeners = new Set<(event: NativeEvent) => void>();
  private observers = new Set<() => void>();
  private recruiting = true;
  private foreground = true;
  private nativeActive = true;
  private nativeListener: PluginListenerHandle | null = null;
  private creating = new Map<number, AbortController>();
  private visibility = () => {
    const active = this.nativeActive && document.visibilityState !== 'hidden';
    if (this.foreground === active) {
      // Native suspension can skip the inactive callback while the directory parks the lobby.
      if (active) void this.publicClient.resume().catch(() => undefined);
      return;
    }
    this.foreground = active;
    this.emit({ type: 'lifecycle', active: this.foreground });
    if (!this.foreground) {
      for (const abort of this.creating.values()) abort.abort();
      void this.publicClient.background().catch(() => undefined);
    } else void this.publicClient.resume().catch(() => undefined);
    for (const pair of this.pairs.values()) {
      if (pair.link?.connected) continue;
      if (!this.foreground) this.closeAttempt(pair);
      else {
        if (pair.connectedOnce && !this.pendingPublic(pair)) pair.attempts = 0;
        pair.retryUntil = this.now() + RETRY_WINDOW;
        this.begin(pair);
      }
    }
    this.changed();
  };
  private now() {
    return this.online?.now?.() ?? Date.now();
  }
  constructor(
    private readonly history: Pick<
      NearbyPlugin,
      'readHistory' | 'writeHistory' | 'clearHistory'
    > = nearbyPlugin,
    private readonly makePeer = () =>
      new RTCPeerConnection({
        iceServers: [{ urls: 'stun:stun.cloudflare.com:3478' }],
        iceCandidatePoolSize: 0,
      }),
    private readonly signal: Signaling = signaling,
    readonly online?: OnlineLaunchContext,
  ) {
    this.publicClient = new PublicLobbyClient(signal.public, {
      now: () => this.now(),
      context: () => {
        const options = this.options;
        const game = options && gameForLabel(options.label);
        return options && game
          ? {
              game,
              host: options.role === 'advertise',
              capacity: NEARBY_CAPACITY[game],
              label: options.label,
              listing: options.listing,
              active: this.foreground && (options.role !== 'advertise' || this.recruiting),
              online: !!this.online,
            }
          : null;
      },
      changed: () => this.changed(),
      host: (invite, token, key) => {
        if (!this.options || !this.recruiting) throw new Error('cancelled');
        for (const old of this.pairs.values())
          if (old.invite.seat === invite.seat) {
            if (old.connectedOnce) throw new Error('occupied');
            this.forget(old);
          }
        const pair = this.pair(invite, token, key);
        pair.public = true;
        this.begin(pair);
      },
      guest: (invite, identity) => {
        if (
          !this.options ||
          this.pairs.size ||
          this.invitation ||
          gameForLabel(invite.label) !== gameForLabel(this.options.label)
        )
          throw new Error('wrong-game');
        this.invitation = invite;
        this.publicIdentity = identity;
        this.emit({ type: 'peer', id: invite.id, name: invite.label, listing: invite.listing });
      },
      remove: (peer) => {
        if (this.invitation?.id === peer) {
          this.invitation = null;
          this.publicIdentity = undefined;
        }
        const pair = this.pairs.get(peer);
        if (pair) {
          this.forget(pair);
          this.emit({ type: 'disconnected', peerId: peer, reason: 'connection' });
        }
      },
    });
  }
  onlineRoomId(peerId?: string) {
    return peerId
      ? this.pairs.get(peerId)?.invite.id
      : [...this.pairs.values()].find((pair) => pair.joined)?.invite.id;
  }
  selectListing(listing: OnlineListing) {
    this.publicClient.candidates = [listing];
  }
  get publicStatus() {
    return this.publicClient.status;
  }
  get publicRefusal() {
    return this.publicClient.refusal;
  }
  get publicPendingCount() {
    return this.publicClient.pendingCount;
  }
  get publicListings() {
    return this.publicClient.candidates.filter((listing) => !listing.chatEnabled);
  }
  get publicSearchAvailableAt() {
    return this.publicClient.searchAvailableAt;
  }
  publishPublic(options: PublicOptions) {
    return this.publicClient.publish({
      ...options,
      chatEnabled: false,
      notifications: options.notifications ?? this.online?.hostSetup?.notifications,
    });
  }
  searchPublic(options?: { chatEnabled?: boolean; language?: string }) {
    return this.publicClient.search({ ...options, chatEnabled: false });
  }
  joinPublic(id: string) {
    return this.publicClient.join(id);
  }
  updatePublicSeats(seats: readonly number[], humans: number) {
    this.publicClient.update(seats, humans);
  }
  closePublic() {
    return this.publicClient.close();
  }
  backgroundPublic() {
    return this.publicClient.background();
  }
  markPublicJoined(peerId?: string) {
    this.publicClient.joined(peerId);
    for (const pair of this.pairs.values())
      if ((!peerId || pair.invite.id === peerId) && !pair.joined) {
        pair.joined = true;
        clearTimeout(pair.initialTimer);
        pair.initialTimer = undefined;
        pair.attempts = 0;
        pair.retryUntil = 0;
      }
  }
  publicPeer(peerId: string) {
    return this.pairs.get(peerId)?.public ?? this.publicClient.isPublic(peerId);
  }
  get connectionStatus(): 'idle' | 'connecting' | 'connected' | 'failed' {
    if (
      [...this.pairs.values()].some((pair) => pair.exchange || pair.retryTimer || pair.initialTimer)
    )
      return 'connecting';
    if ([...this.pairs.values()].some((pair) => pair.failed)) return 'failed';
    if ([...this.pairs.values()].some((pair) => pair.link?.connected)) return 'connected';
    return 'idle';
  }
  get outgoingLinks() {
    return [...this.pairs.values()]
      .filter((pair) => pair.output)
      .map((pair) => ({
        peerId: pair.invite.id,
        seat: pair.invite.seat,
        link: pair.output,
      }));
  }
  subscribe(changed: () => void) {
    this.observers.add(changed);
    return () => {
      this.observers.delete(changed);
    };
  }
  private changed() {
    for (const changed of this.observers) changed();
  }
  private emit(event: NativeEvent) {
    for (const listener of this.listeners) listener(event);
  }
  async addListener(
    _event: 'nearbyEvent',
    listener: (event: NativeEvent) => void,
  ): Promise<PluginListenerHandle> {
    this.listeners.add(listener);
    return {
      remove: async () => {
        this.listeners.delete(listener);
      },
    };
  }
  async start(options: StartOptions) {
    if (options.transport !== 'remote' || this.options) throw new Error('wrong-transport');
    this.options = options;
    this.recruiting = true;
    this.nativeActive = true;
    this.foreground = document.visibilityState !== 'hidden';
    document.addEventListener('visibilitychange', this.visibility);
    if (Capacitor.isNativePlatform()) {
      const listener = await CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (this.options !== options) return;
        this.nativeActive = isActive;
        this.visibility();
      });
      if (this.options !== options) {
        await listener.remove();
        return;
      }
      this.nativeListener = listener;
      const state = await CapacitorApp.getState();
      if (this.options !== options) return;
      this.nativeActive = state.isActive;
      this.visibility();
    }
    this.changed();
  }
  private current(pair: Pair, generation: number) {
    return (
      !!this.options && this.pairs.get(pair.invite.id) === pair && pair.generation === generation
    );
  }
  private pair(invite: Invitation, hostToken?: string, privateKey?: CryptoKey): Pair {
    const pair: Pair = {
      invite,
      public: false,
      hostToken,
      privateKey,
      connectedOnce: false,
      output: '',
      attempt: '',
      generation: 0,
      attempts: 0,
      retryUntil: 0,
      failed: false,
    };
    this.pairs.set(invite.id, pair);
    return pair;
  }
  async createInvite(seat = 1): Promise<string> {
    if (this.online) throw new Error('club-membership-required');
    const options = this.options;
    if (
      !options ||
      options.role !== 'advertise' ||
      !this.foreground ||
      !options.listing ||
      !this.recruiting ||
      !Number.isInteger(seat) ||
      seat < 1 ||
      seat > (options.maxPeers ?? 1) ||
      this.creating.has(seat)
    )
      throw new Error('not-available');
    for (const previous of this.pairs.values()) {
      if (previous.invite.seat !== seat) continue;
      if (previous.connectedOnce) throw new Error('occupied');
      this.forget(previous);
    }
    if (this.pairs.size + this.creating.size >= (options.maxPeers ?? 1)) throw new Error('full');
    const abort = new AbortController();
    this.creating.set(seat, abort);
    const timer = setTimeout(() => abort.abort(), 15000);
    try {
      const identity = await createHostIdentity();
      if (this.options !== options || abort.signal.aborted) throw new Error('cancelled');
      const room = await this.signal.createRoom(seat, abort.signal);
      if (this.options !== options || abort.signal.aborted || !this.recruiting) {
        void this.signal.revoke(room.id, room.hostToken).catch(() => undefined);
        throw new Error('cancelled');
      }
      const invite: Invitation = {
        v: 2,
        kind: 'offer',
        id: room.id,
        secret: randomId() + randomId(),
        hostKey: identity.publicKey,
        guestToken: room.guestToken,
        expires: Math.min(room.inviteExpires, this.now() + INVITATION_MS),
        resumeExpires: Math.min(room.expires, this.now() + RESUME_MS),
        label: options.label,
        listing: options.listing,
        seat,
      };
      const pair = this.pair(invite, room.hostToken, identity.privateKey);
      pair.output = encodeLink(invite);
      this.begin(pair);
      return pair.output;
    } finally {
      clearTimeout(timer);
      this.creating.delete(seat);
      this.changed();
    }
  }
  async receiveLink(raw: string): Promise<{ peerId?: string }> {
    if (this.online) throw new Error('club-membership-required');
    if (!this.options || this.options.role !== 'browse') throw new Error('not-available');
    const invite = decodeLink(raw.trim(), this.now());
    if (this.pairs.size || this.invitation) throw new Error('already-joined');
    const game = parseListing(invite.listing, invite.label);
    if (!game || gameForLabel(this.options.label) !== game.gameId) throw new Error('invalid-link');
    this.invitation = invite;
    this.emit({ type: 'peer', id: invite.id, name: invite.label, listing: invite.listing });
    return { peerId: invite.id };
  }
  async connect({ peerId }: { peerId: string }) {
    const invite = this.invitation;
    if (
      !this.options ||
      this.options.role !== 'browse' ||
      !invite ||
      invite.id !== peerId ||
      invite.expires <= this.now() ||
      this.pairs.size
    )
      throw new Error('invalid-link');
    this.invitation = null;
    const pair = this.pair(invite);
    pair.guestIdentity = this.publicIdentity;
    pair.public = !!this.publicIdentity;
    this.publicIdentity = undefined;
    this.begin(pair);
  }
  private begin(pair: Pair) {
    if (
      !this.options ||
      !this.foreground ||
      pair.exchange ||
      pair.link?.connected ||
      !this.pairs.has(pair.invite.id)
    )
      return;
    const now = this.now();
    const pendingPublic = this.pendingPublic(pair);
    const expiration =
      pair.connectedOnce && !pendingPublic ? pair.invite.resumeExpires : pair.invite.expires;
    if (pendingPublic) {
      if (expiration <= now) {
        this.failInitialPublic(pair);
        return;
      }
      pair.initialTimer ??= setTimeout(() => this.failInitialPublic(pair), expiration - now);
      if (pair.attempts >= MAX_INITIAL_ATTEMPTS) return;
    }
    if (
      expiration <= now ||
      (pair.connectedOnce &&
        !pendingPublic &&
        (pair.attempts >= MAX_ATTEMPTS || pair.retryUntil <= now))
    ) {
      pair.failed = true;
      this.changed();
      return;
    }
    clearTimeout(pair.retryTimer);
    pair.retryTimer = undefined;
    const generation = ++pair.generation;
    pair.failed = false;
    if (pair.connectedOnce || pair.public) pair.attempts++;
    const host = this.options.role === 'advertise';
    let incoming = Promise.resolve();
    const run = (action: () => Promise<void>) => {
      incoming = incoming
        .then(async () => {
          if (this.current(pair, generation)) await action();
        })
        .catch(() => {
          if (this.current(pair, generation)) this.failed(pair);
        });
    };
    try {
      pair.exchange = this.signal.open(
        pair.invite.id,
        host ? pair.hostToken! : pair.invite.guestToken,
        host ? 'host' : 'guest',
        Math.min(
          expiration - now,
          pair.connectedOnce && !pendingPublic
            ? Math.min(40000, pair.retryUntil - now)
            : INVITATION_MS,
        ),
        {
          ready: (attempt) =>
            run(async () => {
              pair.attempt = attempt;
              const link = this.newLink(pair, generation);
              if (!host) return;
              this.attach(
                pair,
                link,
                link.pc.createDataChannel('simple-games-v1', { ordered: true }),
                generation,
              );
              await link.pc.setLocalDescription(await link.pc.createOffer());
              const description = await this.gather(pair, link, generation);
              const offer = await signOffer(pair.invite, attempt, description, pair.privateKey!);
              const payload = await sealSignal(pair.invite, attempt, 'host', offer);
              if (!this.current(pair, generation)) return;
              link.offer = offer;
              pair.exchange!.send(payload);
            }),
          signal: (payload) =>
            run(async () => {
              const link = pair.link;
              if (!link || !pair.attempt) throw new Error('invalid-state');
              const frame = await openSignal(
                pair.invite,
                pair.attempt,
                host ? 'guest' : 'host',
                payload,
              );
              if (!this.current(pair, generation)) return;
              if (host) {
                if (
                  frame.kind !== 'answer' ||
                  !link.offer ||
                  !(await verifyAnswer(pair.invite, pair.attempt, link.offer, frame))
                )
                  throw new Error('invalid-answer');
                if (!this.current(pair, generation)) return;
                link.authorized = true;
                await link.pc.setRemoteDescription({
                  type: 'answer',
                  sdp: expandDescription(frame.description),
                });
              } else {
                if (
                  frame.kind !== 'offer' ||
                  !(await verifyOffer(pair.invite, pair.attempt, frame))
                )
                  throw new Error('invalid-offer');
                if (!this.current(pair, generation)) return;
                link.authorized = true;
                await link.pc.setRemoteDescription({
                  type: 'offer',
                  sdp: expandDescription(frame.description),
                });
                if (!this.current(pair, generation)) return;
                await link.pc.setLocalDescription(await link.pc.createAnswer());
                const description = await this.gather(pair, link, generation);
                const answer = await createAnswer(pair.invite, pair.attempt, frame, description);
                const reply = await sealSignal(pair.invite, pair.attempt, 'guest', answer);
                if (this.current(pair, generation)) pair.exchange!.send(reply);
              }
            }),
          failed: () => {
            if (this.current(pair, generation)) this.failed(pair);
          },
        },
        pair.guestIdentity
          ? (challenge) => publicChallengeProof(pair.invite.id, challenge, pair.guestIdentity!)
          : undefined,
      );
      this.changed();
    } catch {
      this.failed(pair);
    }
  }
  private newLink(pair: Pair, generation: number): Link {
    const pc = this.makePeer();
    const link: Link = { pc, channel: null, authorized: false, connected: false };
    pair.link = link;
    pc.oniceconnectionstatechange = () => {
      if (!this.current(pair, generation)) return;
      clearTimeout(link.disconnectedTimer);
      if (pc.iceConnectionState === 'disconnected')
        link.disconnectedTimer = setTimeout(() => {
          if (this.current(pair, generation)) this.failed(pair);
        }, 3000);
      else if (['failed', 'closed'].includes(pc.iceConnectionState)) this.failed(pair);
    };
    pc.ondatachannel = (event) => {
      if (!this.current(pair, generation) || link.channel || this.options?.role !== 'browse')
        event.channel.close();
      else this.attach(pair, link, event.channel, generation);
    };
    return link;
  }
  private attach(pair: Pair, link: Link, channel: RTCDataChannel, generation: number) {
    if (
      channel.label !== 'simple-games-v1' ||
      !channel.ordered ||
      channel.maxRetransmits != null ||
      channel.maxPacketLifeTime != null
    ) {
      channel.close();
      this.failed(pair);
      return;
    }
    link.channel = channel;
    channel.onopen = () => {
      if (!this.current(pair, generation)) return;
      if (!link.authorized) {
        this.failed(pair);
        return;
      }
      link.connected = true;
      pair.connectedOnce = true;
      pair.failed = false;
      pair.output = '';
      if (!this.pendingPublic(pair)) {
        clearTimeout(pair.initialTimer);
        pair.initialTimer = undefined;
        pair.retryUntil = 0;
        pair.attempts = 0;
      }
      pair.exchange?.done();
      pair.exchange = undefined;
      this.emit({ type: 'connected', peerId: pair.invite.id });
      this.changed();
    };
    channel.onmessage = (event) => {
      if (!this.current(pair, generation)) return;
      if (!link.connected || typeof event.data !== 'string' || bytes(event.data) > 4096) {
        this.failed(pair);
        return;
      }
      this.emit({ type: 'data', data: event.data, peerId: pair.invite.id });
    };
    channel.onclose = channel.onerror = () => {
      if (this.current(pair, generation)) this.failed(pair);
    };
  }
  private async gather(pair: Pair, link: Link, generation: number) {
    if (link.pc.iceGatheringState !== 'complete')
      await new Promise<void>((resolve, reject) => {
        const finish = (cancelled = false) => {
          clearTimeout(timer);
          link.pc.removeEventListener('icegatheringstatechange', changed);
          delete link.cancelGather;
          if (cancelled) reject(new Error('cancelled'));
          else resolve();
        };
        const changed = () => {
          if (link.pc.iceGatheringState === 'complete') finish();
        };
        const timer = setTimeout(finish, 8000);
        link.cancelGather = () => finish(true);
        link.pc.addEventListener('icegatheringstatechange', changed);
        changed();
      });
    if (!this.current(pair, generation)) throw new Error('cancelled');
    return compactDescription(link.pc.localDescription?.sdp ?? '');
  }
  private closeAttempt(pair: Pair) {
    pair.generation++;
    clearTimeout(pair.retryTimer);
    pair.retryTimer = undefined;
    pair.exchange?.close();
    pair.exchange = undefined;
    const link = pair.link;
    pair.link = undefined;
    if (!link) return;
    clearTimeout(link.disconnectedTimer);
    link.cancelGather?.();
    link.pc.oniceconnectionstatechange = link.pc.ondatachannel = null;
    if (link.channel) {
      link.channel.onopen =
        link.channel.onmessage =
        link.channel.onclose =
        link.channel.onerror =
          null;
      link.channel.close();
    }
    link.pc.close();
  }
  private failed(pair: Pair) {
    if (!this.pairs.has(pair.invite.id)) return;
    if (this.pendingPublic(pair)) {
      if (pair.invite.expires > this.now()) {
        // A parked host closes signaling while the guest still owns this reservation.
        // Keep its identity and wait for the same host, bounded by the invitation deadline.
        this.closeAttempt(pair);
        pair.failed = false;
        if (pair.connectedOnce)
          this.emit({ type: 'disconnected', peerId: pair.invite.id, reason: 'public-retrying' });
        if (this.options && this.foreground && pair.attempts < MAX_INITIAL_ATTEMPTS) {
          const delay = Math.min(3000 * 2 ** Math.max(0, pair.attempts - 1), 15000);
          if (this.now() + delay < pair.invite.expires)
            pair.retryTimer = setTimeout(() => {
              pair.retryTimer = undefined;
              this.begin(pair);
            }, delay);
        }
        this.changed();
      } else this.failInitialPublic(pair);
      return;
    }
    this.closeAttempt(pair);
    pair.failed = true;
    this.publicClient.disconnected(pair.invite.id);
    this.emit({ type: 'disconnected', peerId: pair.invite.id, reason: 'connection' });
    if (pair.connectedOnce && this.options && this.foreground && this.pairs.has(pair.invite.id)) {
      pair.retryUntil ||= this.now() + RETRY_WINDOW;
      if (
        pair.attempts < MAX_ATTEMPTS &&
        this.now() < Math.min(pair.retryUntil, pair.invite.resumeExpires)
      ) {
        pair.retryTimer = setTimeout(() => {
          pair.retryTimer = undefined;
          this.begin(pair);
        }, 3000);
      }
    }
    this.changed();
  }
  private pendingPublic(pair: Pair) {
    return pair.public && !pair.joined && !this.publicClient.isJoined(pair.invite.id);
  }
  private failInitialPublic(pair: Pair) {
    if (!this.pairs.has(pair.invite.id) || !this.pendingPublic(pair)) return;
    this.publicClient.disconnected(pair.invite.id);
    this.forget(pair);
    this.emit({ type: 'disconnected', peerId: pair.invite.id, reason: 'public-failed' });
    this.changed();
  }
  async retryConnections(peerId?: string, manual = true, restartConnected = false) {
    for (const pair of this.pairs.values()) {
      if (peerId && pair.invite.id !== peerId) continue;
      if (!restartConnected && pair.link?.connected) continue;
      if (manual) {
        if (pair.connectedOnce && !this.pendingPublic(pair)) pair.attempts = 0;
        pair.retryUntil = this.now() + RETRY_WINDOW;
      } else pair.retryUntil ||= this.now() + RETRY_WINDOW;
      if (pair.link?.connected) this.failed(pair);
      else if (!pair.exchange) this.begin(pair);
    }
  }
  authenticated(peerId?: string) {
    const pair = peerId ? this.pairs.get(peerId) : [...this.pairs.values()][0];
    return !!pair?.link?.connected && pair.link.authorized;
  }
  invitationSeat(peerId: string) {
    return this.pairs.get(peerId)?.invite.seat;
  }
  async send({ data, peerId }: { data: string; peerId?: string }) {
    const pair = peerId ? this.pairs.get(peerId) : [...this.pairs.values()][0];
    const link = pair?.link;
    if (
      !link?.connected ||
      !link.channel ||
      link.channel.readyState !== 'open' ||
      typeof data !== 'string' ||
      bytes(data) > 4096 ||
      link.channel.bufferedAmount > 65536
    )
      throw new Error('connection');
    link.channel.send(data);
  }
  private forget(pair: Pair) {
    this.pairs.delete(pair.invite.id);
    clearTimeout(pair.initialTimer);
    pair.initialTimer = undefined;
    this.publicClient.forgotten(pair.invite.id);
    this.closeAttempt(pair);
    if (pair.hostToken)
      void this.signal.revoke(pair.invite.id, pair.hostToken).catch(() => undefined);
    this.changed();
  }
  async disconnect({ peerId }: { peerId: string }) {
    const pair = this.pairs.get(peerId);
    if (pair) this.forget(pair);
  }
  async setListingVisible({ visible }: { visible: boolean }) {
    this.recruiting = visible;
    if (!visible) {
      await this.publicClient.close();
      for (const abort of this.creating.values()) abort.abort();
      for (const pair of this.pairs.values()) if (!pair.connectedOnce) this.forget(pair);
    }
  }
  async stop() {
    const closing = this.publicClient.close().catch(() => undefined);
    this.options = null;
    this.publicIdentity = undefined;
    this.invitation = null;
    for (const abort of this.creating.values()) abort.abort();
    this.creating.clear();
    for (const pair of this.pairs.values()) this.forget(pair);
    document.removeEventListener('visibilitychange', this.visibility);
    void this.nativeListener?.remove();
    this.nativeListener = null;
    this.changed();
    await closing;
  }
  readHistory() {
    return this.history.readHistory();
  }
  writeHistory(options: { data: string }) {
    return this.history.writeHistory(options);
  }
  clearHistory() {
    return this.history.clearHistory();
  }
}
export async function createRemotePlugin(online?: OnlineLaunchContext): Promise<RemoteConnection> {
  if (!online) throw new Error('club-membership-required');
  if (typeof RTCPeerConnection !== 'function' || !crypto.subtle) throw new Error('unsupported');
  // A retained ended screen can outlive the five-minute Club access token.
  // Renew only when the player explicitly starts/retries, keeping the same membership.
  if (online.expires <= (online.now?.() ?? Date.now()) + 30000 && online.refresh) {
    const renewed = await online.refresh();
    if (
      renewed.clubId !== online.clubId ||
      renewed.memberId !== online.memberId ||
      !Number.isFinite(renewed.expires) ||
      renewed.expires <= (renewed.now?.() ?? online.now?.() ?? Date.now()) ||
      !renewed.accessToken
    )
      throw new Error('club-membership-required');
    online = {
      ...online,
      accessToken: renewed.accessToken,
      expires: renewed.expires,
      now: renewed.now ?? online.now,
      refresh: renewed.refresh ?? online.refresh,
    };
  }
  if (
    !Number.isFinite(online.expires) ||
    online.expires <= (online.now?.() ?? Date.now()) ||
    !online.accessToken
  )
    throw new Error('club-membership-required');
  return new RemotePlugin(undefined, undefined, createOnlineSignaling(online), online);
}
