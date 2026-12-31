import type { OnlineCredentials, OnlineRefusal } from '../online';
import { isNearbyGameId } from '../../app/nearbyGameIds';
import { supportedGames } from '../discovery';
import { PROTOCOL_VERSION } from '../session';
import { REMOTE_SIGNAL_ORIGIN } from '../../app/remoteLinkFormat';
import { hex, INVITATION_MS, RESUME_MS, validToken } from './invitation';
import type { NearbyGameId } from '../gameTypes';
import type { PublicListing } from '../remoteGate';
import { validPublicKey } from './publicCrypto';
import type { SignalRole } from './signalCrypto';

// Fixed service origin, never supplied by a link. No game/chat data enters this API.
export const SIGNAL_ORIGIN = REMOTE_SIGNAL_ORIGIN;
export interface SignalRoom {
  v: 2;
  id: string;
  hostToken: string;
  guestToken: string;
  expires: number;
  inviteExpires: number;
}
export interface SignalExchange {
  send(payload: string): void;
  done(): void;
  close(): void;
}
export interface SignalCallbacks {
  ready(attempt: string): void;
  signal(payload: string): void;
  failed(): void;
}
export interface Signaling {
  now?(): number;
  public?: PublicSignaling;
  createRoom(seat: number, signal: AbortSignal): Promise<SignalRoom>;
  open(
    id: string,
    token: string,
    role: SignalRole,
    waitMs: number,
    callbacks: SignalCallbacks,
    proof?: (challenge: string) => Promise<string>,
  ): SignalExchange;
  revoke(id: string, token: string): Promise<void>;
}
const roomPath = (id: string) => {
  if (!hex(id, 32)) throw new Error('invalid-room');
  return `/v1/rooms/${id}`;
};
export const signaling: Signaling = {
  get public() {
    return publicSignaling;
  },
  async createRoom(seat, signal) {
    const response = await fetch(`${SIGNAL_ORIGIN}/v1/rooms`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ v: 2, seat }),
      signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) throw new Error('signal-unavailable');
    const raw = await response.text();
    if (raw.length > 6000) throw new Error('invalid-room');
    const room = JSON.parse(raw) as SignalRoom;
    const now = Date.now();
    if (
      room.v !== 2 ||
      !hex(room.id, 32) ||
      !validToken(room.hostToken) ||
      !validToken(room.guestToken) ||
      room.hostToken === room.guestToken ||
      !Number.isSafeInteger(room.expires) ||
      !Number.isSafeInteger(room.inviteExpires) ||
      room.inviteExpires <= now ||
      room.inviteExpires > now + INVITATION_MS + 10000 ||
      room.expires < room.inviteExpires ||
      room.expires > now + RESUME_MS + 10000
    )
      throw new Error('invalid-room');
    return room;
  },
  open(id, token, role, waitMs, callbacks, proof) {
    const clock = () => this.now?.() ?? Date.now();
    if (!validToken(token)) throw new Error('invalid-token');
    const socket = new WebSocket(SIGNAL_ORIGIN.replace('https:', 'wss:') + roomPath(id), [
      'sg-signal.v2',
      `sg-token.${token}`,
    ]);
    let ended = false;
    let ready = false;
    let sent = false;
    let received = false;
    let challenged = false;
    let authenticated = !proof;
    const deadline = clock() + Math.min(Math.max(waitMs, 1), INVITATION_MS);
    const close = () => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close(1000);
    };
    const fail = () => {
      if (!ended) {
        close();
        callbacks.failed();
      }
    };
    let timer = setTimeout(fail, deadline - clock());
    socket.onmessage = (event) => {
      if (ended) return;
      try {
        if (typeof event.data !== 'string' || event.data.length > 9000)
          throw new Error('invalid-signal');
        const value = JSON.parse(event.data) as Record<string, unknown>;
        if (
          value.type === 'challenge' &&
          role === 'guest' &&
          proof &&
          !challenged &&
          !ready &&
          hex(value.challenge, 32)
        ) {
          challenged = true;
          void proof(value.challenge)
            .then((signature) => {
              if (ended) return;
              if (!/^[A-Za-z0-9_-]{86}$/.test(signature) || socket.readyState !== WebSocket.OPEN) {
                fail();
                return;
              }
              authenticated = true;
              socket.send(JSON.stringify({ type: 'auth', proof: signature }));
            })
            .catch(fail);
        } else if (
          value.type === 'ready' &&
          authenticated &&
          !ready &&
          hex(value.attempt, 32) &&
          typeof value.expires === 'number' &&
          value.expires > clock() &&
          value.expires <= clock() + 65000
        ) {
          ready = true;
          clearTimeout(timer);
          timer = setTimeout(
            fail,
            Math.max(0, Math.min(60000, value.expires - clock(), deadline - clock())),
          );
          callbacks.ready(value.attempt);
        } else if (
          value.type === 'signal' &&
          ready &&
          !received &&
          value.from === (role === 'host' ? 'guest' : 'host') &&
          typeof value.payload === 'string' &&
          /^[A-Za-z0-9_-]{1,8192}$/.test(value.payload)
        ) {
          received = true;
          callbacks.signal(value.payload);
        } else throw new Error('invalid-signal');
      } catch {
        fail();
      }
    };
    socket.onerror = socket.onclose = fail;
    return {
      send(payload) {
        if (
          ended ||
          !ready ||
          sent ||
          socket.readyState !== WebSocket.OPEN ||
          !/^[A-Za-z0-9_-]{1,8192}$/.test(payload)
        )
          throw new Error('invalid-signal');
        sent = true;
        socket.send(JSON.stringify({ type: 'signal', payload }));
      },
      done() {
        if (!ended && socket.readyState === WebSocket.OPEN)
          socket.send(JSON.stringify({ type: 'done' }));
        close();
      },
      close,
    };
  },
  async revoke(id, token) {
    if (!validToken(token)) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      await fetch(SIGNAL_ORIGIN + roomPath(id), {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
        signal: controller.signal,
        credentials: 'omit',
        redirect: 'error',
        cache: 'no-store',
      });
    } finally {
      clearTimeout(timer);
    }
  },
};

export interface PublicCandidate extends PublicListing {
  hostKey: string;
  expires: number;
}
export interface PublicLobby {
  id: string;
  hostToken: string;
  expires: number;
}
export interface PublicReservation {
  id: string;
  seat: number;
  expires: number;
  guestKey: string;
  exchangeKey: string;
}
export interface GuestReservation {
  id: string;
  seat: number;
  expires: number;
  reservationToken: string;
}
export interface PublicPresence {
  seats: readonly number[];
  humans: number;
  keepRooms: string[];
}
export interface PublicControl {
  /** Resolves only after the directory has acknowledged that recruiting is open. */
  ready: Promise<void>;
  presence(value: PublicPresence): void;
  close(): void;
}
export type ReservationResult =
  | { state: 'pending'; seat: number; expires: number }
  | {
      state: 'ready';
      seat: number;
      expires: number;
      envelope: string;
      exchangeKey: string;
      hostKey: string;
    };
export interface PublicSignaling {
  create(
    game: NearbyGameId,
    value: Omit<PublicPresence, 'keepRooms'> & {
      capacity: number;
      chat: boolean;
      hostKey: string;
      notificationDeviceId?: string;
    },
    signal: AbortSignal,
  ): Promise<PublicLobby>;
  search(
    game: NearbyGameId | null,
    chat: boolean | null,
    signal: AbortSignal,
    retainIds?: readonly string[],
  ): Promise<PublicCandidate[]>;
  open(
    game: NearbyGameId,
    lobby: PublicLobby,
    reserved: (reservation: PublicReservation) => void,
    failed: () => void,
  ): PublicControl;
  reserve(
    game: NearbyGameId,
    id: string,
    guestKey: string,
    exchangeKey: string,
    signal: AbortSignal,
  ): Promise<GuestReservation>;
  room(
    game: NearbyGameId,
    lobby: PublicLobby,
    reservation: string,
    signal: AbortSignal,
  ): Promise<SignalRoom>;
  fulfill(
    game: NearbyGameId,
    lobby: PublicLobby,
    reservation: string,
    envelope: string,
    exchangeKey: string,
    signal: AbortSignal,
  ): Promise<void>;
  read(
    game: NearbyGameId,
    lobby: string,
    reservation: GuestReservation,
    signal: AbortSignal,
  ): Promise<ReservationResult>;
  release(game: NearbyGameId, lobby: string, reservation: string, token: string): Promise<void>;
  close(game: NearbyGameId, lobby: PublicLobby, keepRooms: string[]): Promise<void>;
  park?(game: NearbyGameId, lobby: PublicLobby, presence: PublicPresence): Promise<number>;
}
/** Only transient transport/service failures may be retried within the existing deadline. */
export class PublicRequestError extends Error {
  constructor(readonly retryAfterMs = 0) {
    super('public-temporarily-unavailable');
  }
}
/** The Club lobby service refused because the Club is stopped (HTTP 403, error club-stopped).
 *  The message stays public-unavailable so every reader of the message is unchanged; it is not a
 *  PublicRequestError, so it is never retried. */
export class ClubStoppedError extends Error {
  constructor(readonly code: OnlineRefusal = 'club-stopped') {
    super('public-unavailable');
  }
}
async function clubStoppedBody(response: Response): Promise<boolean> {
  const raw = await response.text().catch(() => '');
  if (!raw || raw.length > 512) return false;
  try {
    const value: unknown = JSON.parse(raw);
    return (
      !!value &&
      typeof value === 'object' &&
      (value as { error?: unknown }).error === 'club-stopped'
    );
  } catch {
    return false;
  }
}
const lobbyPath = (game: string, id: string, reservation?: string) => {
  if (!isNearbyGameId(game) || !hex(id, 32) || (reservation && !hex(reservation, 32)))
    throw new Error('invalid-lobby');
  return `/v1/lobbies/${game}/${id}${reservation ? `/reservations/${reservation}` : ''}`;
};
async function publicRequest(
  path: string,
  method: string,
  body?: unknown,
  token?: string,
  signal?: AbortSignal,
  accessToken?: string,
): Promise<Record<string, unknown>> {
  const abort = new AbortController();
  const cancel = () => abort.abort();
  if (signal?.aborted) abort.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  const timer = setTimeout(cancel, 10000);
  let answered = false;
  try {
    const response = await fetch(SIGNAL_ORIGIN + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(accessToken
          ? { Authorization: `Bearer ${accessToken}`, ...(token ? { 'X-Lobby-Token': token } : {}) }
          : token
            ? { Authorization: `Bearer ${token}` }
            : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: abort.signal,
      credentials: 'omit',
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) {
      if ([408, 429, 500, 502, 503, 504].includes(response.status)) {
        const header = response.headers.get('Retry-After');
        const seconds = header === null ? NaN : Number(header);
        const retryAt = header === null ? NaN : Date.parse(header);
        const delay = Number.isFinite(seconds)
          ? seconds * 1000
          : Number.isFinite(retryAt)
            ? retryAt - Date.now()
            : 0;
        throw new PublicRequestError(Math.max(0, delay));
      }
      answered = true;
      if (accessToken && response.status === 403 && (await clubStoppedBody(response)))
        throw new ClubStoppedError();
      throw new Error('public-unavailable');
    }
    const raw = await response.text();
    if (raw.length > 18000) throw new Error('invalid-public-response');
    const value: unknown = raw ? JSON.parse(raw) : {};
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw new Error('invalid-public-response');
    return value as Record<string, unknown>;
  } catch (error) {
    if (
      !answered &&
      !signal?.aborted &&
      (abort.signal.aborted ||
        error instanceof TypeError ||
        (error instanceof DOMException && error.name === 'AbortError'))
    )
      throw new PublicRequestError();
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', cancel);
  }
}
const validSeat = (seat: unknown): seat is number =>
  Number.isInteger(seat) && Number(seat) >= 1 && Number(seat) <= 3;
function makePublicSignaling(credentials?: OnlineCredentials): PublicSignaling {
  const prefix = credentials ? '/v2/lobbies' : '/v1/lobbies';
  const reservationWindow = credentials ? 150000 : 90000;
  const path = (game: string, id: string, reservation?: string) =>
    lobbyPath(game, id, reservation).replace('/v1/lobbies', prefix);
  let current = credentials;
  const clock = () => current?.now?.() ?? credentials?.now?.() ?? Date.now();
  const validExpiry = (value: unknown, max: number) =>
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value > clock() &&
    value <= clock() + max + 10000;
  let refreshing: Promise<OnlineCredentials> | null = null;
  const request: typeof publicRequest = async (url, method, body, token, signal) => {
    if (current && current.expires <= clock() + 30000 && credentials?.refresh) {
      refreshing ??= credentials.refresh().finally(() => {
        refreshing = null;
      });
      const next = await refreshing;
      if (
        next.clubId !== credentials.clubId ||
        next.memberId !== credentials.memberId ||
        next.expires <= clock() ||
        !next.accessToken
      )
        throw new Error('club-session-expired');
      current = next;
    }
    if (current && (!current.accessToken || current.expires <= clock()))
      throw new Error('club-session-expired');
    return publicRequest(url, method, body, token, signal, current?.accessToken);
  };
  return {
    async create(game, value, signal) {
      const result = await request(
        prefix,
        'POST',
        {
          v: 1,
          game,
          protocol: PROTOCOL_VERSION,
          ...value,
          ...(credentials ? { hostReturnWaitMs: 120000 } : {}),
        },
        undefined,
        signal,
      );
      if (
        !hex(result.id, 32) ||
        !validToken(result.hostToken) ||
        !validExpiry(result.expires, INVITATION_MS)
      )
        throw new Error('invalid-lobby');
      return result as unknown as PublicLobby;
    },
    async search(game, chat, signal, retainIds) {
      const result = await request(
        prefix + '/search',
        'POST',
        {
          v: 1,
          game,
          protocol: PROTOCOL_VERSION,
          chat,
          ...(retainIds ? { retainIds } : {}),
          ...(credentials && game === null ? { supportedGames: supportedGames() } : {}),
        },
        undefined,
        signal,
      );
      if (!Array.isArray(result.candidates) || result.candidates.length > 3)
        throw new Error('invalid-lobbies');
      return result.candidates.map((item: Record<string, unknown>) => {
        if (
          !item ||
          !hex(item.id, 32) ||
          !isNearbyGameId(item.game) ||
          (game !== null && item.game !== game) ||
          item.protocol !== PROTOCOL_VERSION ||
          ![2, 4].includes(Number(item.capacity)) ||
          !Number.isInteger(item.occupied) ||
          Number(item.occupied) < 1 ||
          Number(item.occupied) >= Number(item.capacity) ||
          typeof item.chat !== 'boolean' ||
          (chat !== null && item.chat !== chat) ||
          !validPublicKey(item.hostKey) ||
          !validExpiry(item.expires, INVITATION_MS)
        )
          throw new Error('invalid-lobby');
        return {
          id: item.id,
          game: item.game as NearbyGameId,
          protocol: PROTOCOL_VERSION,
          capacity: Number(item.capacity),
          humans: Number(item.occupied),
          chatEnabled: item.chat,
          hostKey: item.hostKey,
          expires: Number(item.expires),
        };
      });
    },
    open(game, lobby, reserved, failed) {
      const socket = new WebSocket(SIGNAL_ORIGIN.replace('https:', 'wss:') + path(game, lobby.id), [
        'sg-lobby.v2',
        `sg-token.${lobby.hostToken}`,
      ]);
      let ended = false;
      let acknowledged = false;
      let resolveReady!: () => void;
      let rejectReady!: (error: Error) => void;
      const ready = new Promise<void>((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
      });
      // Closing before a caller awaits ready is still a handled cancellation.
      void ready.catch(() => undefined);
      const received = new Set<string>();
      let ackTimer: ReturnType<typeof setTimeout> | undefined;
      let pending: PublicPresence | null = null;
      const close = () => {
        if (ended) return;
        ended = true;
        clearTimeout(timer);
        clearTimeout(openTimer);
        clearTimeout(ackTimer);
        rejectReady(new Error('public-closed'));
        socket.onmessage = socket.onerror = socket.onclose = socket.onopen = null;
        socket.close(1000);
      };
      const fail = () => {
        if (!ended) {
          close();
          failed();
        }
      };
      const timer = setTimeout(fail, Math.max(1, lobby.expires - clock()));
      const openTimer = setTimeout(fail, 15000);
      const presence = (value: PublicPresence) => {
        if (ended) throw new Error('public-closed');
        pending = value;
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'presence', ...value }));
          pending = null;
          ackTimer ??= setTimeout(fail, 15000);
        }
      };
      socket.onopen = () => {
        if (pending) presence(pending);
      };
      socket.onmessage = (event) => {
        try {
          if (typeof event.data !== 'string' || event.data.length > 1024)
            throw new Error('invalid-reservation');
          const value = JSON.parse(event.data) as {
            type: string;
            expires?: number;
            presenceExpires?: number;
            reservation: PublicReservation;
          };
          if (value.type === 'ready' || value.type === 'presence') {
            if (
              value.expires !== lobby.expires ||
              !validExpiry(value.presenceExpires, 90000) ||
              value.presenceExpires! > lobby.expires ||
              (value.type === 'presence' && !acknowledged)
            )
              throw new Error('invalid-presence');
            if (value.type === 'ready') {
              if (acknowledged) throw new Error('duplicate-ready');
              acknowledged = true;
              clearTimeout(openTimer);
              resolveReady();
            } else {
              clearTimeout(ackTimer);
              ackTimer = undefined;
            }
            return;
          }
          const r = value.reservation;
          if (
            value.type !== 'reserved' ||
            !r ||
            !hex(r.id, 32) ||
            !validSeat(r.seat) ||
            !validPublicKey(r.guestKey) ||
            !validPublicKey(r.exchangeKey) ||
            !validExpiry(r.expires, reservationWindow)
          )
            throw new Error('invalid-reservation');
          if (!acknowledged) throw new Error('public-not-ready');
          socket.send(JSON.stringify({ type: 'ack', reservationId: r.id }));
          if (received.has(r.id)) return;
          received.add(r.id);
          reserved(r);
        } catch {
          fail();
        }
      };
      socket.onerror = socket.onclose = fail;
      return { ready, presence, close };
    },
    async reserve(game, id, guestKey, exchangeKey, signal) {
      const value = await request(
        path(game, id) + '/reservations',
        'POST',
        { guestKey, exchangeKey, ...(credentials ? { hostReturnWaitMs: 120000 } : {}) },
        undefined,
        signal,
      );
      if (
        !hex(value.id, 32) ||
        !validToken(value.reservationToken) ||
        !validSeat(value.seat) ||
        !validExpiry(value.expires, reservationWindow)
      )
        throw new Error('invalid-reservation');
      return value as unknown as GuestReservation;
    },
    async room(game, lobby, reservation, signal) {
      const room = await request(
        path(game, lobby.id, reservation) + '/room',
        'POST',
        {},
        lobby.hostToken,
        signal,
      );
      if (
        room.v !== 2 ||
        !hex(room.id, 32) ||
        !validToken(room.hostToken) ||
        !validToken(room.guestToken) ||
        room.hostToken === room.guestToken ||
        !validExpiry(room.inviteExpires, reservationWindow) ||
        !validExpiry(room.expires, RESUME_MS) ||
        Number(room.expires) < Number(room.inviteExpires)
      )
        throw new Error('invalid-room');
      return room as unknown as SignalRoom;
    },
    async fulfill(game, lobby, reservation, envelope, exchangeKey, signal) {
      await request(
        path(game, lobby.id, reservation) + '/fulfill',
        'POST',
        { envelope, exchangeKey },
        lobby.hostToken,
        signal,
      );
    },
    async read(game, lobby, reservation, signal) {
      const value = await request(
        path(game, lobby, reservation.id),
        'GET',
        undefined,
        reservation.reservationToken,
        signal,
      );
      if (
        value.seat !== reservation.seat ||
        !validExpiry(value.expires, reservationWindow) ||
        Number(value.expires) > reservation.expires ||
        (value.state !== 'pending' && value.state !== 'ready')
      )
        throw new Error('invalid-reservation');
      if (
        value.state === 'ready' &&
        (typeof value.envelope !== 'string' ||
          !/^[A-Za-z0-9_-]{1,8192}$/.test(value.envelope) ||
          !validPublicKey(value.exchangeKey) ||
          !validPublicKey(value.hostKey))
      )
        throw new Error('invalid-public-invite');
      return value as unknown as ReservationResult;
    },
    async release(game, lobby, reservation, token) {
      await request(path(game, lobby, reservation), 'DELETE', undefined, token);
    },
    async close(game, lobby, keepRooms) {
      const value = await request(
        path(game, lobby.id) + '/close',
        'POST',
        { keepRooms },
        lobby.hostToken,
      );
      const kept = value.kept;
      if (
        value.closed !== true ||
        !Array.isArray(kept) ||
        keepRooms.some((id) => !kept.includes(id))
      )
        throw new Error('public-close-failed');
    },
    async park(game, lobby, presence) {
      if (!credentials) throw new Error('online-required');
      const value = await request(
        path(game, lobby.id) + '/park',
        'POST',
        presence,
        lobby.hostToken,
      );
      if (
        value.parked !== true ||
        !validExpiry(value.expires, 300000) ||
        Number(value.expires) > lobby.expires
      )
        throw new Error('invalid-park');
      return Number(value.expires);
    },
  };
}
const publicSignaling = makePublicSignaling();
export function createOnlineSignaling(credentials: OnlineCredentials): Signaling {
  return {
    ...signaling,
    now: () => credentials.now?.() ?? Date.now(),
    public: makePublicSignaling(credentials),
    createRoom: async () => {
      throw new Error('club-invitation-required');
    },
  };
}
export async function searchOnlineListings(
  credentials: OnlineCredentials,
  game: NearbyGameId | null,
  retainIds?: readonly string[],
  signal?: AbortSignal,
) {
  return makePublicSignaling(credentials).search(
    game,
    null,
    signal ?? new AbortController().signal,
    retainIds,
  );
}
