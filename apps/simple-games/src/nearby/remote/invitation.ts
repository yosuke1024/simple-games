import { REMOTE_INVITE_PREFIX, remoteFragment } from '../../app/remoteLinkFormat';
import { parseListing } from '../discovery';
import { isWithheldHere } from '../../app/iosWithheldGames';

export const INVITATION_MS = 10 * 60 * 1000;
export const RESUME_MS = 2 * 60 * 60 * 1000;
export const LINK_PREFIX = REMOTE_INVITE_PREFIX;
/** Version 1 was the unreleased manual offer/answer prototype; it is not accepted. */
export interface Invitation {
  v: 2;
  kind: 'offer';
  id: string;
  secret: string;
  hostKey: string;
  guestToken: string;
  expires: number;
  resumeExpires: number;
  label: string;
  listing: string;
  seat: number;
}
export const hex = (value: unknown, length: number): value is string =>
  typeof value === 'string' && new RegExp(`^[a-f0-9]{${length}}$`).test(value);
export const validToken = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_.-]{40,2048}$/.test(value);
export function encodeBytes(value: Uint8Array): string {
  return btoa(String.fromCharCode(...value))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '');
}
export function decodeBytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('invalid-link');
  return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
    c.charCodeAt(0),
  );
}
export function encodeLink(value: Invitation): string {
  const json = new TextEncoder().encode(JSON.stringify(value));
  if (json.length > 6000) throw new Error('invalid-link');
  return LINK_PREFIX + encodeBytes(json);
}
export function decodeLink(raw: string, now = Date.now()): Invitation {
  const fragment = remoteFragment(raw);
  if (!fragment) throw new Error('invalid-link');
  let v: unknown;
  try {
    v = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(decodeBytes(fragment)));
  } catch {
    throw new Error('invalid-link');
  }
  if (!v || typeof v !== 'object' || Array.isArray(v)) throw new Error('invalid-link');
  const value = v as Record<string, unknown>;
  if (value.v === 1) throw new Error('legacy-link');
  if (
    value.v !== 2 ||
    value.kind !== 'offer' ||
    !hex(value.id, 32) ||
    !hex(value.secret, 64) ||
    !validToken(value.guestToken) ||
    typeof value.hostKey !== 'string' ||
    !/^[A-Za-z0-9_-]{87}$/.test(value.hostKey) ||
    decodeBytes(value.hostKey)[0] !== 4 ||
    typeof value.expires !== 'number' ||
    !Number.isSafeInteger(value.expires) ||
    value.expires <= now ||
    value.expires > now + INVITATION_MS ||
    typeof value.resumeExpires !== 'number' ||
    !Number.isSafeInteger(value.resumeExpires) ||
    value.resumeExpires < value.expires ||
    value.resumeExpires > now + RESUME_MS ||
    typeof value.label !== 'string' ||
    typeof value.listing !== 'string' ||
    value.listing.length > 512 ||
    !Number.isInteger(value.seat) ||
    Number(value.seat) < 1 ||
    Number(value.seat) > 3
  )
    throw new Error('invalid-link');
  const listing = parseListing(value.listing, value.label);
  if (!listing || isWithheldHere(listing.gameId)) throw new Error('invalid-link');
  return {
    v: 2,
    kind: 'offer',
    id: value.id,
    secret: value.secret,
    hostKey: value.hostKey,
    guestToken: value.guestToken,
    expires: value.expires,
    resumeExpires: value.resumeExpires,
    label: value.label,
    listing: value.listing,
    seat: Number(value.seat),
  };
}
