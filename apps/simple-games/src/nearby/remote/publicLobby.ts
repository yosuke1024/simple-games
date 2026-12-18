import type { NearbyGameId } from '../gameTypes';
import type { PublicOptions, PublicStatus } from '../remoteGate';
import type { OnlineRefusal } from '../online';
import { randomId } from '../native';
import { matchNotifications } from '../notifications';
import { INVITATION_MS, RESUME_MS, type Invitation } from './invitation';
import { createHostIdentity } from './signalCrypto';
import { ClubStoppedError, PublicRequestError } from './signaling';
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
    online?: boolean;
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
  notifications?: PublicOptions['notifications'];
  parkable: boolean;
  parked?: boolean;
  parkUntil?: number;
  parkJob?: Promise<void>;
  resumeJob?: Promise<void>;
  resumeAttempts?: number;
  resumeTimer?: ReturnType<typeof setTimeout>;
  expiryTimer?: ReturnType<typeof setTimeout>;
  deferred: Map<string, PublicReservation>;
}
interface Joining {
  game: NearbyGameId;
  lobby: string;
  reservation: GuestReservation;
  room?: string;
  joined: boolean;
  released?: boolean;
}
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new Error('cancelled'));
    };
    const timer = setTimeout(
      () => {
        signal.removeEventListener('abort', cancel);
        resolve();
      },
      Math.min(ms, 60000),
    );
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel, { once: true });
  });
}
async function retry<T>(action: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    if (signal.aborted) throw new Error('cancelled');
    try {
      return await action();
    } catch (error) {
      if (signal.aborted || !(error instanceof PublicRequestError) || attempt >= 2) throw error;
      await wait(Math.max(1000 * 2 ** attempt, error.retryAfterMs), signal);
    }
  }
}
let notificationTarget: {
  source: 'online';
  lobbyId: string;
  game: NearbyGameId;
  expires: number;
} | null = null;
let notificationQueue = Promise.resolve();
let notificationClock = () => Date.now();
function queueNotification(operation: () => Promise<void>) {
  const job = notificationQueue.then(operation);
  notificationQueue = job.catch(() => undefined);
  return job;
}
export function currentOnlineNotificationTarget() {
  return notificationTarget && notificationTarget.expires > notificationClock()
    ? { ...notificationTarget }
    : null;
}
/** Only waiting-room metadata/one encrypted invitation crosses the directory boundary. */
export class PublicLobbyClient {
  status: PublicStatus = 'idle';
  /** Set by the failed status of a ClubStoppedError attempt; kept through the idle of a later close(). */
  refusal: OnlineRefusal | null = null;
  candidates: PublicCandidate[] = [];
  searchAvailableAt = 0;
  private hosting: Hosting | null = null;
  private closing: Hosting | null = null;
  private closeJob: Promise<void> | null = null;
  private joining: Joining | null = null;
  private abort: AbortController | null = null;
  private generation = 0;
  private foregroundWaiters = new Set<() => void>();
  get pendingCount() {
    return [...(this.hosting?.reservations.values() ?? [])].filter((held) => !held.joined).length;
  }
  constructor(
    private readonly api: PublicSignaling | undefined,
    private readonly hooks: Hooks,
  ) {}
  private now() {
    return this.hooks.now?.() ?? Date.now();
  }
  private change(status: PublicStatus, refusal: OnlineRefusal | null = null) {
    this.status = status;
    // idle keeps the reason. While a reason is held, idle comes only from close() (the background,
    // the host's Ready or Start, a pause, the away timer), which is no new attempt. A successful
    // search() and joined() also go to idle, but search/join cleared the reason as their first
    // statement, and a refused join never leaves a reservation for joined() to finish.
    if (status !== 'idle') this.refusal = status === 'failed' ? refusal : null;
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
    this.refusal = null;
    let context = this.context(true);
    if (this.hosting?.parked && this.hosting.parkable) {
      this.hosting.resumeAttempts = 0;
      return this.resume();
    }
    if (options.notifications && !this.api?.park) throw new Error('notifications-unavailable');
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
          ...(options.notifications
            ? { notificationDeviceId: options.notifications.deviceId }
            : {}),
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
        deferred: new Map(),
        notifications: options.notifications,
        parkable: !!this.api?.park && (!!context.online || !!options.notifications),
      };
      this.hosting = hosting;
      if (hosting.notifications) {
        const { title, body } = hosting.notifications;
        notificationTarget = {
          source: 'online',
          lobbyId: lobby.id,
          game: context.game,
          expires: lobby.expires,
        };
        notificationClock = () => this.now();
        await queueNotification(() =>
          matchNotifications.configureOnline({
            lobbyId: lobby.id,
            game: context.game,
            expires: lobby.expires,
            serverNow: this.now(),
            title,
            body,
          }),
        );
        if (this.hosting !== hosting || abort.signal.aborted || !this.hooks.context()?.active)
          throw new Error('cancelled');
      }
      this.openControl(hosting);
      this.presence(hosting);
      await hosting.control!.ready;
      if (this.hosting !== hosting || abort.signal.aborted || !this.hooks.context()?.active)
        throw new Error('cancelled');
      hosting.timer = setInterval(() => this.presence(hosting), 30000);
      this.change('waiting');
    } catch (error) {
      if (generation === this.generation) {
        await this.close().catch(() => undefined);
        this.change('failed', error instanceof ClubStoppedError ? error.code : null);
      }
      throw error;
    } finally {
      if (this.abort === abort) this.abort = null;
    }
  }
  private keep(hosting: Hosting) {
    return [...hosting.reservations.values()].filter((r) => r.joined && r.room).map((r) => r.room!);
  }
  private openControl(hosting: Hosting) {
    const control = this.api!.open(
      hosting.game,
      hosting.lobby,
      (reservation) => {
        if (this.hosting !== hosting) return;
        if (hosting.parked || !this.hooks.context()?.active)
          hosting.deferred.set(reservation.id, reservation);
        else void this.reserved(hosting, reservation);
      },
      () => {
        if (this.hosting !== hosting || hosting.control !== control || hosting.parked) return;
        if (hosting.parkable) {
          this.retainControl(hosting);
        } else void this.close().catch(() => undefined);
        this.change('failed');
      },
    );
    hosting.control = control;
  }
  private parkDeadline(hosting: Hosting, expires: number) {
    expires = Math.min(expires, hosting.parkUntil ?? Infinity, hosting.lobby.expires);
    hosting.parkUntil = expires;
    clearTimeout(hosting.expiryTimer);
    hosting.expiryTimer = setTimeout(
      () => {
        if (this.hosting === hosting && hosting.parkUntil) void this.close().catch(() => undefined);
      },
      Math.max(1, expires - this.now()),
    );
    if (notificationTarget?.lobbyId === hosting.lobby.id) notificationTarget.expires = expires;
  }
  async background() {
    // A guest waiting for the host has a reservation but no Pair yet. Leaving the
    // app pauses its polling; only cancellation or the original deadline releases it.
    const context = this.hooks.context();
    if (context?.online && !context.host && (this.joining || this.status === 'joining')) return;
    const hosting = this.hosting;
    if (!hosting?.parkable || this.abort || !this.api?.park) return this.close();
    clearTimeout(hosting.resumeTimer);
    hosting.resumeTimer = undefined;
    if (hosting.parkJob) return hosting.parkJob;
    if (hosting.parked && hosting.parkUntil) return;
    hosting.parked = true;
    clearInterval(hosting.timer);
    this.parkDeadline(hosting, this.now() + 300000);
    this.change('parked');
    hosting.parkJob = this.api
      .park(hosting.game, hosting.lobby, {
        seats: hosting.seats,
        humans: hosting.humans,
        keepRooms: this.keep(hosting),
      })
      .then((expires) => {
        if (this.hosting === hosting && hosting.parked) this.parkDeadline(hosting, expires);
      })
      .catch(() => {
        // A suspended request may have reached the server. Closing here would
        // turn an uncertain acknowledgement into an explicit recruitment cancel.
        // Closing the old control lets the server apply its own bounded park;
        // a later control handshake must still validate the original host token.
      })
      .finally(() => {
        hosting.control?.close();
        hosting.parkJob = undefined;
      });
    return hosting.parkJob;
  }
  async resume() {
    for (const resume of this.foregroundWaiters) resume();
    const hosting = this.hosting;
    if (!hosting?.parked || !this.hooks.context()?.active) return;
    await hosting.parkJob;
    if (this.hosting !== hosting || !hosting.parked || !this.hooks.context()?.active) return;
    if (hosting.resumeJob) return hosting.resumeJob;
    hosting.resumeJob = this.resumeHost(hosting).finally(() => {
      hosting.resumeJob = undefined;
    });
    return hosting.resumeJob;
  }
  private retryControl(hosting: Hosting) {
    if (
      this.hosting !== hosting ||
      !hosting.parked ||
      !this.hooks.context()?.active ||
      hosting.resumeTimer ||
      (hosting.resumeAttempts ?? 0) >= 4
    )
      return;
    const delay =
      [3000, 6000, 12000][Math.min(Math.max(0, (hosting.resumeAttempts ?? 0) - 1), 2)] ?? 12000;
    hosting.resumeTimer = setTimeout(
      () => {
        hosting.resumeTimer = undefined;
        void this.resume().catch(() => undefined);
      },
      Math.min(delay, Math.max(1, (hosting.parkUntil ?? this.now()) - this.now())),
    );
  }
  private retainControl(hosting: Hosting) {
    hosting.parked = true;
    clearInterval(hosting.timer);
    this.parkDeadline(hosting, this.now() + 300000);
    this.retryControl(hosting);
  }
  private async resumeHost(hosting: Hosting) {
    if (!hosting.parkUntil || hosting.parkUntil <= this.now()) {
      await this.close();
      this.change('failed');
      return;
    }
    if ((hosting.resumeAttempts ?? 0) >= 4) return;
    hosting.resumeAttempts = (hosting.resumeAttempts ?? 0) + 1;
    clearTimeout(hosting.resumeTimer);
    hosting.resumeTimer = undefined;
    hosting.parked = false;
    this.change('publishing');
    let control: PublicControl | undefined;
    try {
      this.openControl(hosting);
      control = hosting.control!;
      this.presence(hosting);
      await control.ready;
      if (
        this.hosting !== hosting ||
        hosting.parked ||
        !this.hooks.context()?.active ||
        hosting.control !== control
      )
        return;
      hosting.parkUntil = undefined;
      clearTimeout(hosting.expiryTimer);
      hosting.resumeAttempts = 0;
      if (notificationTarget?.lobbyId === hosting.lobby.id)
        notificationTarget.expires = hosting.lobby.expires;
      hosting.timer = setInterval(() => this.presence(hosting), 30000);
      this.change('waiting');
      for (const r of hosting.deferred.values())
        if (r.expires > this.now()) void this.reserved(hosting, r);
      hosting.deferred.clear();
    } catch (error) {
      if (this.hosting === hosting && (!control || hosting.control === control)) {
        control?.close();
        this.retainControl(hosting);
        this.change('failed');
      }
      throw error;
    }
  }
  private presence(hosting: Hosting) {
    if (this.hosting !== hosting || hosting.parked || !this.hooks.context()?.active) return;
    try {
      hosting.control?.presence({
        seats: hosting.seats,
        humans: hosting.humans,
        keepRooms: this.keep(hosting),
      });
    } catch {
      if (hosting.parkable) {
        hosting.control?.close();
        this.retainControl(hosting);
      } else void this.close().catch(() => undefined);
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
    const context = this.hooks.context();
    if (
      this.hosting !== hosting ||
      !context ||
      !context.host ||
      !hosting.seats.includes(reservation.seat) ||
      hosting.reservations.has(reservation.id)
    )
      return;
    const held: Hosted = { reservation, joined: false, abort: new AbortController() };
    hosting.reservations.set(reservation.id, held);
    this.hooks.changed();
    const current = () =>
      this.hosting === hosting &&
      hosting.reservations.get(reservation.id) === held &&
      !held.abort.signal.aborted &&
      hosting.seats.includes(reservation.seat) &&
      reservation.expires > this.now();
    const timer = setTimeout(
      () => held.abort.abort(),
      Math.max(1, Math.min(context.online ? 120000 : 60000, reservation.expires - this.now())),
    );
    try {
      const room = await retry(
        () => this.api!.room(hosting.game, hosting.lobby, reservation.id, held.abort.signal),
        held.abort.signal,
      );
      held.room = room.id;
      if (!current()) throw new Error('cancelled');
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
      await retry(
        () =>
          this.api!.fulfill(
            hosting.game,
            hosting.lobby,
            reservation.id,
            envelope,
            exchange.publicKey,
            held.abort.signal,
          ),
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
      this.hooks.changed();
    }
  }
  async search(options?: { chatEnabled?: boolean }) {
    this.refusal = null;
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
    this.refusal = null;
    const context = this.context(false);
    // A search snapshot can expire while its host keeps recruiting. The atomic reserve
    // revalidates this exact lobby's membership, presence and seats; never switch hosts.
    const candidate = this.candidates.find((value) => value.id === id);
    if (!candidate || this.abort || this.joining) throw new Error('public-unavailable');
    const abort = new AbortController();
    this.abort = abort;
    const generation = ++this.generation;
    const waitMs = context.online ? 120000 : 60000;
    const deadline = this.now() + waitMs;
    const timer = setTimeout(() => abort.abort(), waitMs);
    const foreground = async () => {
      if (context.online && !this.hooks.context()?.active) {
        await new Promise<void>((resolve, reject) => {
          const finish = () => {
            this.foregroundWaiters.delete(resume);
            abort.signal.removeEventListener('abort', cancel);
          };
          const resume = () => {
            if (!this.hooks.context()?.active) return;
            finish();
            resolve();
          };
          const cancel = () => {
            finish();
            reject(new Error('cancelled'));
          };
          this.foregroundWaiters.add(resume);
          if (abort.signal.aborted) cancel();
          else abort.signal.addEventListener('abort', cancel, { once: true });
        });
      }
      if (abort.signal.aborted || this.now() >= deadline) throw new Error('cancelled');
    };
    this.change('joining');
    let joining: Joining | null = null;
    try {
      const identity = await createGuestIdentity();
      await foreground();
      if (abort.signal.aborted) throw new Error('cancelled');
      const reservation = await retry(async () => {
        await foreground();
        return this.api!.reserve(
          context.game,
          id,
          identity.signing.publicKey,
          identity.exchange.publicKey,
          abort.signal,
        );
      }, abort.signal);
      joining = { game: context.game, lobby: id, reservation, joined: false };
      this.joining = joining;
      while (
        !abort.signal.aborted &&
        generation === this.generation &&
        reservation.expires > this.now()
      ) {
        await foreground();
        if (reservation.expires <= this.now()) throw new Error('reservation-expired');
        const response = await retry(async () => {
          await foreground();
          return this.api!.read(context.game, id, reservation, abort.signal);
        }, abort.signal);
        if (response.state === 'ready') {
          await foreground();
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
          await foreground();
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
        await wait(2000, abort.signal);
      }
      throw new Error('reservation-expired');
    } catch (error) {
      if (joining) await this.releaseGuest(joining);
      if (generation === this.generation)
        this.change('failed', error instanceof ClubStoppedError ? error.code : null);
      throw error;
    } finally {
      clearTimeout(timer);
      if (this.abort === abort) this.abort = null;
    }
  }
  private async releaseGuest(joining: Joining) {
    if (this.joining === joining) this.joining = null;
    if (!joining.joined && !joining.released) {
      joining.released = true;
      await this.api!.release(
        joining.game,
        joining.lobby,
        joining.reservation.id,
        joining.reservation.reservationToken,
      ).catch(() => undefined);
    }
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
    if (changed) {
      this.presence(hosting);
      this.hooks.changed();
    }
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
    clearTimeout(hosting.resumeTimer);
    clearTimeout(hosting.expiryTimer);
    if (notificationTarget?.lobbyId === hosting.lobby.id) {
      notificationTarget = null;
      void queueNotification(() =>
        matchNotifications.clearOnline({ lobbyId: hosting.lobby.id }),
      ).catch(() => undefined);
    }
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
    this.hooks.changed();
  }
  disconnected(peer: string) {
    const joining = this.joining;
    if (joining?.room === peer && !joining.joined) {
      void this.releaseGuest(joining);
      this.change('failed');
    }
  }
}
