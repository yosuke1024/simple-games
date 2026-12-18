/** Club credentials in sg.club. Backup and Reset use their own explicit boundaries. */
import { checkedRecord, loadRecord, RecordAccessError, recordRemovalVersion } from '@/storage/repo';
import { noteManagedOwnerAdRemoval, revokeManagedOwnerAdRemoval } from '@/monetization/adRemoval';
import {
  asManagedAdRemovalBenefit,
  CLUB_CONNECTIONS_MAX,
  CLUB_DEPARTED_MAX,
  clubConnectionsSchema,
  type ClubConnection,
  type ClubConnections,
  type ManagedClubOwner,
  type ManagedAdRemovalBenefit,
  type PendingClubJoin,
} from '@/storage/schemas';
import { preferencesKVWithReadStatus, type KVStore } from '@/storage/kv';
import type { ClubConnectionSummary } from '@/ui/clubBridge';
import { MANAGED_CLUB_ORIGIN } from '@/ui/clubFeatures';

// The whole read/modify/write shares the repo's queue with Reset Local Data.
// A separate queue would let a delayed credential write outlive that reset.
function change(
  update: (record: ClubConnections) => ClubConnections,
  kv?: KVStore,
): Promise<ClubConnections> {
  return checkedRecord(
    clubConnectionsSchema,
    (record) => {
      const updated = update(record);
      if (updated === record) return record;
      return clubConnectionsSchema.validate(updated) ?? updated;
    },
    kv,
  );
}

/** The entrance uses one snapshot, so its rows, pending count and term
 * notice agree even if a separate membership update is queued next.
 * Only an explicit game entry needs the last Club, never the online key. */
export async function readClubOverview(withLastClub: boolean, kv?: KVStore) {
  const record = await checkedRecord(clubConnectionsSchema, null, kv);
  return {
    connections: record.connections,
    pending: record.pending ?? [],
    owner: record.managedOwner ?? null,
    lastClub: withLastClub ? record.online?.lastClubEndpoint : undefined,
  };
}

/** One snapshot for the pre-join check. Never expose
 * the stored owner's key or the online identity to these readers. */
export async function readMemberships(kv?: KVStore) {
  const {
    connections,
    pending = [],
    departed = [],
  } = await checkedRecord(clubConnectionsSchema, null, kv);
  return { connections, pending, departed };
}

export async function loadClubConnections(kv?: KVStore): Promise<ClubConnection[]> {
  return (await loadRecord(clubConnectionsSchema, kv)).connections;
}

function withConnection(record: ClubConnections, connection: ClubConnection): ClubConnections {
  const connections = record.connections.slice();
  const index = connections.findIndex((c) => c.endpoint === connection.endpoint);
  if (index >= 0) connections[index] = connection;
  else {
    if (connections.length >= CLUB_CONNECTIONS_MAX) throw new Error('too_many_connections');
    connections.push(connection);
  }
  return {
    ...record,
    connections,
    ...(record.departed
      ? { departed: record.departed.filter((c) => c.endpoint !== connection.endpoint) }
      : {}),
    ...(record.pending
      ? { pending: record.pending.filter((p) => p.endpoint !== connection.endpoint) }
      : {}),
  };
}

/** One membership per endpoint; returning removes the departed and pending entries. */
export async function addClubConnection(
  connection: ClubConnection,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return (await change((record) => withConnection(record, connection), kv)).connections;
}

function sameRequest(a: PendingClubJoin, b: PendingClubJoin) {
  return (
    a.endpoint === b.endpoint && a.requestId === b.requestId && a.requestToken === b.requestToken
  );
}

/**
 * The membership an approved request became, stored only while this device still
 * holds that request: a Reset or a Cancel since the check means the person let it go,
 * and a late answer must not bring it back. Null when it was not stored.
 */
export async function admitPendingJoin(
  connection: ClubConnection,
  request: PendingClubJoin,
  kv?: KVStore,
): Promise<ClubConnection[] | null> {
  // Compare inside the same operation as the update. An expired request
  // may already have been replaced by another one at this very endpoint.
  let admitted = false;
  const next = await change((record) => {
    if (
      connection.endpoint !== request.endpoint ||
      !record.pending?.some((p) => sameRequest(p, request))
    )
      return record;
    admitted = true;
    return withConnection(record, connection);
  }, kv);
  return admitted ? next.connections : null;
}

export async function removeClubConnection(
  endpoint: string,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return (
    await change(
      (r) => ({ ...r, connections: r.connections.filter((c) => c.endpoint !== endpoint) }),
      kv,
    )
  ).connections;
}

/** Disconnect keeps the credential for returning as the same member; departed entries never send. */
export async function departClubConnection(
  endpoint: string,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return (
    await change((record) => {
      const leaving = record.connections.find((c) => c.endpoint === endpoint);
      if (!leaving) return record;
      return {
        ...record,
        connections: record.connections.filter((c) => c.endpoint !== endpoint),
        departed: [
          ...(record.departed ?? []).filter((c) => c.endpoint !== endpoint),
          leaving,
        ].slice(-CLUB_DEPARTED_MAX),
      };
    }, kv)
  ).connections;
}

export async function findDeparted(endpoint: string, kv?: KVStore): Promise<ClubConnection | null> {
  return (
    (await loadRecord(clubConnectionsSchema, kv)).departed?.find((c) => c.endpoint === endpoint) ??
    null
  );
}

export async function forgetDeparted(endpoint: string, kv?: KVStore): Promise<void> {
  await change(
    (r) => ({
      ...r,
      ...(r.departed ? { departed: r.departed.filter((c) => c.endpoint !== endpoint) } : {}),
    }),
    kv,
  );
}

async function updateConnection(
  endpoint: string,
  update: (c: ClubConnection) => ClubConnection,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return (
    await change(
      (r) => ({
        ...r,
        connections: r.connections.map((c) => (c.endpoint === endpoint ? update(c) : c)),
      }),
      kv,
    )
  ).connections;
}

export function updateClubName(
  endpoint: string,
  clubName: string,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return updateConnection(endpoint, (c) => ({ ...c, clubName }), kv);
}

export function updateNickname(
  endpoint: string,
  nickname: string,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return updateConnection(endpoint, (c) => ({ ...c, nickname }), kv);
}

export function updateClubGames(
  endpoint: string,
  allowedGameIds: string[] | null,
  kv?: KVStore,
): Promise<ClubConnection[]> {
  return updateConnection(endpoint, (c) => ({ ...c, allowedGameIds }), kv);
}

/** Only the explicit automatic-send disclosure can grant this consent. */
export function acceptAutoSend(endpoint: string, kv?: KVStore): Promise<ClubConnection[]> {
  return updateConnection(endpoint, (c) => ({ ...c, autoSend: true as const }), kv);
}

export async function loadPendingJoins(kv?: KVStore): Promise<PendingClubJoin[]> {
  return (await loadRecord(clubConnectionsSchema, kv)).pending ?? [];
}

export async function savePendingJoin(pending: PendingClubJoin, kv?: KVStore): Promise<void> {
  await change((record) => {
    const others = (record.pending ?? []).filter((p) => p.endpoint !== pending.endpoint);
    // Recheck the reserved space inside the queue, even if two replies
    // arrived after the same successful preflight.
    if (others.length + record.connections.length >= CLUB_CONNECTIONS_MAX)
      throw new Error('too_many_connections');
    return { ...record, pending: [...others, pending] };
  }, kv);
}

export async function forgetPendingJoin(request: PendingClubJoin, kv?: KVStore): Promise<void> {
  await change((record) => {
    if (!record.pending?.some((p) => sameRequest(p, request))) return record;
    return { ...record, pending: record.pending.filter((p) => !sameRequest(p, request)) };
  }, kv);
}

export async function loadManagedOwner(kv?: KVStore): Promise<ManagedClubOwner | null> {
  return (await loadRecord(clubConnectionsSchema, kv)).managedOwner ?? null;
}

export async function saveManagedOwner(
  owner: Omit<ManagedClubOwner, 'adRemoval'> | null,
  kv?: KVStore,
): Promise<void> {
  const saved = await changeManagedOwner((r) => {
    // Never accept an entitlement on an unverified key installation, even
    // when a structurally wider object was passed by a caller.
    if (owner !== null)
      return {
        ...r,
        managedOwner: {
          origin: owner.origin,
          ownerToken: owner.ownerToken,
          ...(owner.pendingTrial ? { pendingTrial: true } : {}),
        },
      };
    const { managedOwner: _removed, ...rest } = r;
    return rest;
  }, kv);
  // Trial must not POST a new credential that this device failed to retain.
  if (!saved) throw new Error('owner_key_not_saved');
}

const ownerListeners = new Set<() => void>();

/**
 * Calls `listener` each time a write of the owner part of the Club record has
 * been read back: a key saved or cleared, a Trial's pending key, the verified
 * save with its ad-removal copy, that copy cleared, and a key replaced. A
 * screen that shows something dated by the stored owner reads it again, also
 * when the write was started by a screen that has since gone. Reading the
 * owner never calls it. Returns the function that stops the calls.
 */
export function subscribeManagedOwner(listener: () => void): () => void {
  // A wrapper per call, so the same function subscribed twice is removed once each.
  const entry = () => listener();
  ownerListeners.add(entry);
  return () => {
    ownerListeners.delete(entry);
  };
}

function tellOwnerListeners(): void {
  // A copy: a listener that unsubscribes while being told does not skip the next one.
  Array.from(ownerListeners).forEach((listener) => {
    // The write is already kept; a listener that fails must not undo its answer
    // or keep the others from hearing of it.
    try {
      listener();
    } catch {
      // ignored
    }
  });
}

/**
 * Read-back and publication stay INSIDE the repo operation: Reset cannot
 * remove the record between the write and a stale entitlement notification.
 * A silent Preferences write failure is detected before claiming a durable
 * benefit (the web ad SDK must only be restarted after this cache is saved).
 */
async function changeManagedOwner(
  update: (record: ClubConnections) => ClubConnections,
  kv: KVStore = preferencesKVWithReadStatus,
  revokedCredential?: OwnerCredential,
): Promise<boolean> {
  let saved = false;
  const removalVersion = recordRemovalVersion(clubConnectionsSchema.key);
  const current = () => removalVersion === recordRemovalVersion(clubConnectionsSchema.key);
  try {
    await checkedRecord(
      clubConnectionsSchema,
      (record) => {
        if (!current()) return record;
        const next = update(record);
        if (next === record) return record;
        // Revocation/replacement takes effect even when writes fail.
        if (!next.managedOwner?.adRemoval?.active || next.managedOwner.pendingTrial)
          noteManagedOwnerAdRemoval(next.managedOwner ?? null);
        return clubConnectionsSchema.validate(next) ?? next;
      },
      kv,
      {
        beforeRead() {
          // A 401 or verified inactive answer is authoritative for this key even
          // on unreadable storage. A stale refusal must not affect a new owner.
          if (current() && revokedCredential) revokeManagedOwnerAdRemoval(revokedCredential);
        },
        afterWrite(next) {
          if (!current()) return;
          saved = true;
          noteManagedOwnerAdRemoval(next.managedOwner ?? null);
          tellOwnerListeners();
        },
      },
    );
  } catch (error) {
    if (!(error instanceof RecordAccessError)) throw error;
  }
  return saved;
}

type OwnerCredential = Pick<ManagedClubOwner, 'origin' | 'ownerToken'>;

function sameOwner(owner: ManagedClubOwner | undefined, credential: OwnerCredential): boolean {
  return owner?.origin === credential.origin && owner.ownerToken === credential.ownerToken;
}

/** A late response cannot recreate a forgotten/reset owner or overwrite a replacement key. */
export async function saveVerifiedManagedOwner(
  credential: OwnerCredential,
  benefit: ManagedAdRemovalBenefit,
  kv?: KVStore,
): Promise<boolean> {
  let matched = false;
  const adRemoval =
    credential.origin === MANAGED_CLUB_ORIGIN ? asManagedAdRemovalBenefit(benefit) : null;
  const saved = await changeManagedOwner(
    (record) => {
      if (!sameOwner(record.managedOwner, credential)) return record;
      matched = true;
      return {
        ...record,
        managedOwner: {
          origin: credential.origin,
          ownerToken: credential.ownerToken,
          ...(adRemoval === null ? {} : { adRemoval }),
        },
      };
    },
    kv,
    adRemoval?.active === false ? credential : undefined,
  );
  return matched && saved;
}

/** Authenticated 401 invalidates only the key whose request failed. */
export async function clearManagedOwnerAdRemoval(
  credential: OwnerCredential,
  kv?: KVStore,
): Promise<boolean> {
  let matched = false;
  const saved = await changeManagedOwner(
    (record) => {
      if (!sameOwner(record.managedOwner, credential)) return record;
      matched = true;
      const { adRemoval: _removed, ...owner } = record.managedOwner!;
      return { ...record, managedOwner: owner };
    },
    kv,
    credential,
  );
  return matched && saved;
}

export type ManagedOwnerSnapshot = {
  /** The stored owner (any origin), or null when none is stored. */
  owner: ManagedClubOwner | null;
  /** The Reset generation of the record, taken synchronously at the call. */
  removalVersion: number;
};

/**
 * The stored owner and the Reset generation, read before a request that may
 * replace the owner key. The generation is taken before the read joins the
 * queue; null when the record cannot be read (an unreadable record is never
 * taken for "no key").
 */
export async function snapshotManagedOwner(
  kv: KVStore = preferencesKVWithReadStatus,
): Promise<ManagedOwnerSnapshot | null> {
  // Both happen before the first await: a Reset requested after this call
  // moves the generation, and the read is queued behind every earlier write.
  const removalVersion = recordRemovalVersion(clubConnectionsSchema.key);
  const record = await checkedRecord(clubConnectionsSchema, null, kv).catch(() => null);
  return record ? { owner: record.managedOwner ?? null, removalVersion } : null;
}

/** The stored owner is not the one the request was sent for: nothing is written. */
class OwnerNotReplaced extends Error {}

/** The stored shape would not keep the new key: nothing is written. */
class OwnerNotKept extends Error {}

/** null and undefined are the same; adRemoval is not compared. */
function sameStoredOwner(
  a: ManagedClubOwner | null | undefined,
  b: ManagedClubOwner | null,
): boolean {
  if (!a || !b) return !a && !b;
  return (
    a.origin === b.origin &&
    a.ownerToken === b.ownerToken &&
    (a.pendingTrial === true) === (b.pendingTrial === true)
  );
}

/**
 * Writes `next` as the owner key only when the stored owner is still
 * `expected` (origin, ownerToken and pendingTrial; adRemoval is not compared)
 * and the Reset generation is still `removalVersion`; the old key's
 * ad-removal copy is not carried over. Reads the write back.
 *
 * A key saved, a Trial started or a Reset asked for while the request was in
 * the air is the owner's later choice, and wins over the answer: writing over
 * it would silently replace a key the owner chose, or bring back data they
 * deleted. The same key's ad-removal copy may be refreshed meanwhile without
 * stopping the write, since it names the same key.
 *
 * 'failed' with the generation unchanged means the device does not hold the
 * new key: the record could not be read, the write did not read back, or the
 * new key is one the stored shape would not keep (an origin that is not a
 * Club origin, or a token outside 16..128 characters), in which case nothing
 * is written and the old key stays.
 */
export async function replaceManagedOwnerIfUnchanged(
  expected: ManagedClubOwner | null,
  removalVersion: number,
  next: { origin: string; ownerToken: string },
  kv: KVStore = preferencesKVWithReadStatus,
): Promise<'written' | 'changed' | 'failed'> {
  const current = () => removalVersion === recordRemovalVersion(clubConnectionsSchema.key);
  // A Reset since the snapshot: do not even queue, there is nothing to write into.
  if (!current()) return 'changed';
  try {
    // Called before any await, so the change takes this same generation and
    // a Reset asked for from here on is caught inside the queue.
    const saved = await changeManagedOwner((record) => {
      if (!sameStoredOwner(record.managedOwner, expected)) throw new OwnerNotReplaced();
      // A fresh owner: no pendingTrial, and no benefit until the new key is verified.
      const replaced = {
        ...record,
        managedOwner: { origin: next.origin, ownerToken: next.ownerToken },
      };
      // The stored shape drops an owner it would not keep, which would erase
      // the old key and still read back as saved: write nothing instead.
      const kept = clubConnectionsSchema.validate(replaced)?.managedOwner;
      if (kept?.origin !== next.origin || kept.ownerToken !== next.ownerToken)
        throw new OwnerNotKept();
      return replaced;
    }, kv);
    if (saved) return 'written';
  } catch (error) {
    if (error instanceof OwnerNotReplaced) return 'changed';
  }
  // Unreadable, unwritten or not read back: a Reset in between explains it,
  // otherwise the device failed to keep the key.
  return current() ? 'failed' : 'changed';
}

export function summarize(connection: ClubConnection): ClubConnectionSummary {
  return {
    endpoint: connection.endpoint,
    clubId: connection.clubId,
    clubName: connection.clubName,
    nickname: connection.nickname,
    role: connection.role,
  };
}
