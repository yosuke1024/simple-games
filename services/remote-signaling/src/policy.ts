import { actorValid, type OnlineActor } from './onlineIdentity';
export const LIMITS = {
  roomMs: 2 * 60 * 60_000,
  inviteMs: 10 * 60_000,
  recoveryWaitMs: 120_000,
  attemptMs: 60_000,
  attempts: 6,
  sockets: 18,
  payloadChars: 24_576,
  frameBytes: 25_000,
  createBodyBytes: 128,
  ipRoomsHour: 12,
  roomsHour: 200,
  roomsDay: 1_000,
} as const;
export const PROTOCOL = 'sg-signal.v2';
export const ORIGINS = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);
export type Role = 'host' | 'guest';
export interface Credential {
  v: 2 | 3;
  room: string;
  role: Role;
  seat: number;
  created: number;
  expires: number;
  guestKey?: string;
  online?: OnlineActor;
}
export interface Pair {
  id: string;
  deadline: number;
  sent: Record<Role, boolean>;
  done: Record<Role, boolean>;
}
export interface Room {
  v: 2;
  id: string;
  seat: number;
  created: number;
  expires: number;
  inviteExpires: number;
  connected: boolean;
  revoked: boolean;
  attempts: number;
  sockets: number;
  live: Partial<Record<Role, number>>;
  waitDeadline?: number;
  pair?: Pair;
  publicKey?: string;
}
export function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
export function exactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => key in value);
}
export function validCredential(value: unknown, now: number): value is Credential {
  if (
    !object(value) ||
    !exactKeys(value, [
      'v',
      'room',
      'role',
      'seat',
      'created',
      'expires',
      ...(value.v === 3 ? ['guestKey'] : []),
      ...(value.online === undefined ? [] : ['online']),
    ])
  )
    return false;
  return (
    (value.online === undefined || actorValid(value.online)) &&
    (value.v === 2 ||
      (value.v === 3 &&
        value.role === 'guest' &&
        typeof value.guestKey === 'string' &&
        /^[A-Za-z0-9_-]{87}$/.test(value.guestKey))) &&
    typeof value.room === 'string' &&
    /^[a-f0-9]{32}$/.test(value.room) &&
    (value.role === 'host' || value.role === 'guest') &&
    Number.isInteger(value.seat) &&
    Number(value.seat) >= 1 &&
    Number(value.seat) <= 3 &&
    Number.isSafeInteger(value.created) &&
    Number(value.created) <= now + 5_000 &&
    Number.isSafeInteger(value.expires) &&
    Number(value.expires) > now &&
    Number(value.expires) === Number(value.created) + LIMITS.roomMs
  );
}
export function makeRoom(id: string, seat: number, now: number): Room {
  return {
    v: 2,
    id,
    seat,
    created: now,
    expires: now + LIMITS.roomMs,
    inviteExpires: now + LIMITS.inviteMs,
    connected: false,
    revoked: false,
    attempts: 0,
    sockets: 0,
    live: {},
  };
}
export function roomDeadline(room: Room): number {
  return room.connected ? room.expires : room.inviteExpires;
}
export type Frame = { type: 'signal'; payload: string } | { type: 'done' };
export function parseFrame(data: string | ArrayBuffer): Frame | null {
  if (
    typeof data !== 'string' ||
    data.length > LIMITS.frameBytes ||
    new TextEncoder().encode(data).byteLength > LIMITS.frameBytes
  )
    return null;
  try {
    const frame: unknown = JSON.parse(data);
    if (!object(frame)) return null;
    if (frame.type === 'done' && exactKeys(frame, ['type'])) return { type: 'done' };
    if (
      frame.type === 'signal' &&
      exactKeys(frame, ['type', 'payload']) &&
      typeof frame.payload === 'string' &&
      frame.payload.length >= 38 &&
      frame.payload.length <= LIMITS.payloadChars &&
      /^[A-Za-z0-9_-]+$/.test(frame.payload)
    ) {
      return { type: 'signal', payload: frame.payload };
    }
  } catch {
    /* Untrusted frames have no diagnostic logging. */
  }
  return null;
}
export function frameAllowed(pair: Pair, role: Role, frame: Frame): boolean {
  if (pair.done[role]) return false;
  if (frame.type === 'done') return pair.sent.host && pair.sent.guest;
  return !pair.sent[role] && (role === 'host' || pair.sent.host);
}
