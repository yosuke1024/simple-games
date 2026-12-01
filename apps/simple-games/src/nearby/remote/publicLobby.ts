import type { NearbyGameId } from '../gameTypes';
import type { PublicOptions, PublicStatus } from '../remoteGate';
import { randomId } from '../native';
import { INVITATION_MS, RESUME_MS, type Invitation } from './invitation';
import { createHostIdentity } from './signalCrypto';
import {
  createExchangeIdentity,
  createGuestIdentity,
  openPublicInvitation,
  sealPublicInvitation,
  type GuestIdentity,
} from './publicCrypto';
import type {
  PublicCandidate,
  PublicControl,
  PublicLobby,
  PublicReservation,
  GuestReservation,
  PublicSignaling,
} from './signaling';

interface Hooks {
  context(): {
    game: NearbyGameId;
    host: boolean;
    capacity: number;
    label: string;
    listing?: string;
    active: boolean;
  } | null;
  changed(): void;
  now?(): number;
  host(invite: Invitation, hostToken: string, privateKey: CryptoKey): void;
  guest(invite: Invitation, identity: GuestIdentity): void;
  remove(peer: string): void;
}
interface Hosted {
  reservation: PublicReservation;
  room?: string;
  joined: boolean;
  abort: AbortController;
}
interface Hosting {
  game: NearbyGameId;
  lobby: PublicLobby;
  identity: Awaited<ReturnType<typeof createHostIdentity>>;
  control?: PublicControl;
  seats: number[];
  humans: number;
  reservations: Map<string, Hosted>;
  timer?: ReturnType<typeof setInterval>;
}
interface Joining {
  game: NearbyGameId;
  lobby: string;
  reservation: GuestReservation;
  room?: string;
  joined: boolean;
}
/** Only waiting-room metadata/one encrypted invitation crosses the directory boundary. */
export class PublicLobbyClient {
  status: PublicStatus = 'idle';
  candidates: PublicCandidate[] = [];
  searchAvailableAt = 0;
  private hosting: Hosting | null = null;
  private closing: Hosting | null = null;
  private closeJob: Promise<void> | null = null;
  private joining: Joining | null = null;
  private abort: AbortController | null = null;
  private generation = 0;
  constructor(
    private readonly api: PublicSignaling | undefined,
    private readonly hooks: Hooks,
  ) {}
  private now() {
    return this.hooks.now?.() ?? Date.now();
  }
  private change(status: PublicStatus) {
    this.status = status;
    this.hooks.changed();
  }
  private context(host: boolean) {
    const context = this.hooks.context();
    if (!this.api || !context?.active || context.host !== host)
      throw new Error('public-unavailable');
    return context;
  }
  private seats(value: readonly number[], capacity: number) {
    if (
      !value.length ||
      value.length >= capacity ||
      new Set(value).size !== value.length ||
      value.some((seat) => !Number.isInteger(seat) || seat < 1 || seat >= capacity)
    )
      throw new Error('invalid-seats');
    return [...value].sort();
  }
  async publish(options: PublicOptions) {
    let context = this.context(true);
    if (this.hosting || this.abort || !context.listing) throw new Error('already-publishing');
    await this.close();
    context = this.context(true);
    if (this.hosting || this.abort) throw new Error('already-publishing');
    const seats = this.seats(options.seats, context.capacity);
    if (
      !Number.isInteger(options.humans) ||
      options.humans < 1 ||
      options.humans > context.capacity - seats.length
    )
      throw new Error('invalid-humans');
    const abort = new AbortController();
    this.abort = abort;
    const generation = ++this.generation;
    this.change('publishing');
    try {
      const identity = await createHostIdentity();
      if (abort.signal.aborted || !this.hooks.context()?.active) throw new Error('cancelled');
      const lobby = await this.api!.create(
        context.game,
        {
          capacity: context.capacity,
          chat: options.chatEnabled,
          hostKey: identity.publicKey,
          seats,
          humans: options.humans,
        },
        abort.signal,
      );
      if (generation !== this.generation || abort.signal.aborted || !this.hooks.context()?.active) {
        await this.api!.close(context.game, lobby, []).catch(() => undefined);
        throw new Error('cancelled');
      }
      const hosting: Hosting = {
        game: context.game,
        lobby,
        identity,
        seats,
        humans: options.humans,
        reservations: new Map(),
      };
      this.hosting = hosting;
      hosting.control = this.api!.open(
        context.game,
        lobby,
        (reservation) => {
          void this.reserved(hosting, reservation);
        },
        () => {
          if (this.hosting === hosting) {
            void this.close().catch(() => undefined);
            this.change('failed');
          }
        },
      );
      hosting.timer = setInterval(() => this.presence(hosting), 30000);
      this.change('waiting');
      this.presence(hosting);
    } catch (error) {
      if (generation === this.generation) this.change('failed');
      throw error;
    } finally {
      if (this.abort === abort) this.abort = null;
    }
  }
  private keep(hosting: Hosting) {
    return [...hosting.reservations.values()].filter((r) => r.joined && r.room).map((r) => r.room!);
  }
  private presence(hosting: Hosting) {
    if (this.hosting !== hosting || !this.hooks.context()?.active) return;
    try {
      hosting.control?.presence({
        seats: hosting.seats,
        humans: hosting.humans,
        keepRooms: this.keep(hosting),
      });
    } catch {
      void this.close().catch(() => undefined);
      this.change('failed');
    }
  }
  update(seats: readonly number[], humans: number) {
    const hosting = this.hosting;
    if (!hosting) return;
    const context = this.hooks.context();
    if (
      !context ||
      seats.some((seat) => !Number.isInteger(seat) || seat < 1 || seat >= context.capacity) ||
      !Number.isInteger(humans) ||
      humans < 1 ||
      humans > context.capacity - seats.length
    )
      return;
    const next = [...new Set(seats)].sort();
    if (next.join(',') === hosting.seats.join(',') && humans === hosting.humans) return;
    hosting.seats = next;
    hosting.humans = humans;
    for (const [id, reservation] of hosting.reservations) {
      if (reservation.joined || next.includes(reservation.reservation.seat)) continue;
      hosting.reservations.delete(id);
      reservation.abort.abort();
      if (reservation.room) this.hooks.remove(reservation.room);
      void this.api!.release(hosting.game, hosting.lobby.id, id, hosting.lobby.hostToken).catch(
        () => undefined,
      );
    }
    this.presence(hosting);
  }
  private async reserved(hosting: Hosting, reservation: PublicReservation) {
    if (
      this.hosting !== hosting ||
      !hosting.seats.includes(reservation.seat) ||
      hosting.reservations.has(reservation.id)
    )
      return;
    const held: Hosted = { reservation, joined: false, abort: new AbortController() };
    hosting.reservations.set(reservation.id, held);
    const current = () =>
      this.hosting === hosting &&
      hosting.reservations.get(reservation.id) === held &&
      !held.abort.signal.aborted &&
      hosting.seats.includes(reservation.seat) &&
      !!this.hooks.context()?.active;
    const timer = setTimeout(
      () => held.abort.abort(),
      Math.max(1, Math.min(60000, reservation.expires - this.now())),
    );
    try {
      const room = await this.api!.room(
        hosting.game,
        hosting.lobby,
        reservation.id,
        held.abort.signal,
      );
      held.room = room.id;
      if (!current()) throw new Error('cancelled');
      const context = this.context(true);
      const invite: Invitation = {
        v: 2,
        kind: 'offer',
        id: room.id,
        secret: randomId() + randomId(),
        hostKey: hosting.identity.publicKey,
        guestToken: room.guestToken,
        expires: Math.min(room.inviteExpires, reservation.expires, this.now() + INVITATION_MS),
        resumeExpires: Math.min(room.expires, this.now() + RESUME_MS),
        label: context.label,
        listing: context.listing!,
        seat: reservation.seat,
      };
      const exchange = await createExchangeIdentity();
      const envelope = await sealPublicInvitation(invite, exchange, {
        lobbyId: hosting.lobby.id,
        reservationId: reservation.id,
        seat: reservation.seat,
        guestKey: reservation.guestKey,
        guestExchangeKey: reservation.exchangeKey,
        hostKey: hosting.identity.publicKey,
      });
      if (!current()) throw new Error('cancelled');
      this.hooks.host(invite, room.hostToken, hosting.identity.privateKey);
      await this.api!.fulfill(
        hosting.game,
        hosting.lobby,
        reservation.id,
        envelope,
        exchange.publicKey,
        held.abort.signal,
      );
      if (!current()) throw new Error('cancelled');
    } catch {
      if (!held.joined) {
        hosting.reservations.delete(reservation.id);
        if (held.room) this.hooks.remove(held.room);
        void this.api!.release(
          hosting.game,
          hosting.lobby.id,
          reservation.id,
          hosting.lobby.hostToken,
        ).catch(() => undefined);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  async search(options?: { chatEnabled?: boolean }) {
    const context = this.context(false);
    if (this.abort || this.joining || Date.now() < this.searchAvailableAt)
      throw new Error('search-cooldown');
    const abort = new AbortController();
    this.abort = abort;
    const generation = ++this.generation;
    this.searchAvailableAt = Date.now() + 10000;
    this.change('searching');
    try {
      const candidates = await this.api!.search(
        context.game,
        options?.chatEnabled ?? null,
        abort.signal,
      );
      if (generation !== this.generation || abort.signal.aborted) throw new Error('cancelled');
      this.candidates = candidates;
      this.change('idle');
    } catch (error) {
      if (generation === this.generation) this.change('failed');
      throw error;
    } finally {
      if (this.abort === abort) this.abort = null;
    }
  }
  async join(id: string): Promise<{ peerId: string }> {
    const context = this.context(false);
    const candidate = this.candidates.find(
      (value) => value.id === id && value.expires > this.now(),
    );
    if (!candidate || this.abort || this.joining) throw new Error('public-unavailable');
    const abort = new AbortController();
    this.abort = abort;
    const generation = ++this.generation;
    const timer = setTimeout(() => abort.abort(), 60000);
    this.change('joining');
    let joining: Joining | null = null;
    try {
      const identity = await createGuestIdentity();
      if (abort.signal.aborted) throw new Error('cancelled');
      const reservation = await this.api!.reserve(
        context.game,
        id,
        identity.signing.publicKey,
        identity.exchange.publicKey,
        abort.signal,
      );
      joining = { game: context.game, lobby: id, reservation, joined: false };
      this.joining = joining;
      while (
        !abort.signal.aborted &&
        generation === this.generation &&
        reservation.expires > this.now()
      ) {
        const response = await this.api!.read(context.game, id, reservation, abort.signal);
        if (response.state === 'ready') {
          if (response.hostKey !== candidate.hostKey) throw new Error('host-key-changed');
          const invite = await openPublicInvitation(
            response.envelope,
            response.exchangeKey,
            identity,
            {
              lobbyId: id,
              reservationId: reservation.id,
              seat: reservation.seat,
              guestKey: identity.signing.publicKey,
              guestExchangeKey: identity.exchange.publicKey,
              hostKey: candidate.hostKey,
            },
            this.now(),
          );
          if (
            abort.signal.aborted ||
            generation !== this.generation ||
            invite.expires > reservation.expires
          )
            throw new Error('cancelled');
          joining.room = invite.id;
          this.hooks.guest(invite, identity);
          return { peerId: invite.id };
        }
        await new Promise<void>((resolve, reject) => {
          const cancel = () => {
            clearTimeout(wait);
            reject(new Error('cancelled'));
          };
          const wait = setTimeout(() => {
            abort.signal.removeEventListener('abort', cancel);
            resolve();
          }, 2000);
          abort.signal.addEventListener('abort', cancel, { once: true });
        });
      }
      throw new Error('reservation-expired');
    } catch (error) {
      if (joining) await this.releaseGuest(joining);
      if (generation === this.generation) this.change('failed');
      throw error;
    } finally {
      clearTimeout(timer);
      if (this.abort === abort) this.abort = null;
    }
  }
  private async releaseGuest(joining: Joining) {
    if (this.joining === joining) this.joining = null;
    if (!joining.joined)
      await this.api!.release(
        joining.game,
        joining.lobby,
        joining.reservation.id,
        joining.reservation.reservationToken,
      ).catch(() => undefined);
  }
  isPublic(peer: string) {
    return (
      this.joining?.room === peer ||
      [...((this.hosting ?? this.closing)?.reservations.values() ?? [])].some(
        (r) => r.room === peer,
      )
    );
  }
  joined(peer?: string) {
    if (this.joining && !this.joining.joined && (!peer || this.joining.room === peer)) {
      this.joining.joined = true;
      this.change('idle');
    }
    const hosting = this.hosting;
    if (!hosting) return;
    let changed = false;
    for (const held of hosting.reservations.values())
      if (!held.joined && held.room && (!peer || held.room === peer)) {
        held.joined = true;
        changed = true;
      }
    if (changed) this.presence(hosting);
  }
  async close() {
    ++this.generation;
    this.abort?.abort();
    this.abort = null;
    const hosting = this.hosting ?? this.closing;
    this.hosting = null;
    if (this.joining && !this.joining.joined) {
      const joining = this.joining;
      if (joining.room) this.hooks.remove(joining.room);
      await this.releaseGuest(joining);
    }
    if (!hosting) {
      this.change('idle');
      return;
    }
    this.closing = hosting;
    clearInterval(hosting.timer);
    // Invalidate local admission before any async request, including callbacks already queued.
    for (const held of hosting.reservations.values())
      if (!held.joined) {
        held.abort.abort();
        if (held.room) this.hooks.remove(held.room);
      }
    this.change('idle');
    if (!this.closeJob)
      this.closeJob = this.api!.close(hosting.game, hosting.lobby, this.keep(hosting))
        .then(() => {
          this.closing = null;
        })
        .finally(() => {
          hosting.control?.close();
          this.closeJob = null;
        });
    try {
      await this.closeJob;
    } catch (error) {
      this.change('failed');
      throw error;
    }
  }
  isJoined(peer: string) {
    if (this.joining?.room === peer) return this.joining.joined;
    return [...((this.hosting ?? this.closing)?.reservations.values() ?? [])].some(
      (held) => held.room === peer && held.joined,
    );
  }
  forgotten(peer: string) {
    const hosting = this.hosting ?? this.closing;
    if (hosting)
      for (const [id, held] of hosting.reservations) {
        if (held.room !== peer) continue;
        hosting.reservations.delete(id);
        held.abort.abort();
        void this.api!.release(hosting.game, hosting.lobby.id, id, hosting.lobby.hostToken).catch(
          () => undefined,
        );
      }
    const joining = this.joining;
    if (joining?.room === peer) {
      this.joining = null;
      void this.api!.release(
        joining.game,
        joining.lobby,
        joining.reservation.id,
        joining.reservation.reservationToken,
      ).catch(() => undefined);
    }
  }
  disconnected(peer: string) {
    const joining = this.joining;
    if (joining?.room === peer && !joining.joined) {
      void this.releaseGuest(joining);
      this.change('failed');
    }
  }
}
