import { remoteFragment } from './remoteLinkFormat';
import { isNearbyGameId } from './nearbyGameIds';
import type { NearbyGameId } from './nearbyGate';
import { isWithheldHere } from './iosWithheldGames';

/** Routing only: the transport validates/authenticates the complete envelope later. */
export function remoteGameTarget(
  raw: string | null | undefined,
): { kind: 'offer'; gameId: NearbyGameId } | { kind: 'answer'; gameId: null } | null {
  if (!raw) return null;
  const encoded = remoteFragment(raw);
  if (!encoded) return null;
  try {
    if (!/^[A-Za-z0-9_-]+$/.test(encoded)) return null;
    const bytes = Uint8Array.from(atob(encoded.replaceAll('-', '+').replaceAll('_', '/')), (c) =>
      c.charCodeAt(0),
    );
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)) as Record<
      string,
      unknown
    >;
    if (
      !value ||
      (value.v !== 1 && value.v !== 2) ||
      typeof value.id !== 'string' ||
      !/^[a-f0-9]{32}$/.test(value.id)
    )
      return null;
    // Old prototype links reach the transport's explicit unsupported-version error.
    if (value.v === 1 && value.kind === 'answer') return { kind: 'answer', gameId: null };
    if (value.kind !== 'offer' || typeof value.listing !== 'string' || value.listing.length > 255)
      return null;
    const listing = JSON.parse(value.listing) as Record<string, unknown>;
    return listing && isNearbyGameId(listing.gameId) && !isWithheldHere(listing.gameId)
      ? { kind: 'offer', gameId: listing.gameId }
      : null;
  } catch {
    return null;
  }
}
