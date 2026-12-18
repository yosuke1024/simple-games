import { clubConnectionsSchema, type ClubOnlineIdentity } from '@/storage/schemas';
import { checkedRecord, recordRemovalVersion, RecordAccessError } from '@/storage/repo';
import type { KVStore } from '@/storage/kv';

export const onlineGeneration = () => recordRemovalVersion(clubConnectionsSchema.key);
/** Local UI consent includes the existing connection and conduct disclosures. Wire API stays v1. */
export const ONLINE_DISCLOSURE_VERSION = 2;

function onlineStorageError(error: unknown): never {
  if (error instanceof RecordAccessError) throw new Error('online-storage');
  throw error;
}

export async function readOnlineIdentity(kv?: KVStore): Promise<ClubOnlineIdentity | undefined> {
  const record = await checkedRecord(clubConnectionsSchema, null, kv).catch(onlineStorageError);
  return record.online;
}

export async function changeOnlineIdentity(
  change: (identity: ClubOnlineIdentity | undefined) => ClubOnlineIdentity,
  generation = onlineGeneration(),
  kv?: KVStore,
): Promise<ClubOnlineIdentity> {
  const result = await checkedRecord(
    clubConnectionsSchema,
    (record) => {
      if (generation !== onlineGeneration()) throw new Error('online-storage');
      const online = change(record.online);
      return online === record.online ? record : { ...record, online };
    },
    kv,
  ).catch(onlineStorageError);
  if (!result.online || generation !== onlineGeneration()) throw new Error('online-storage');
  return result.online;
}

export function ensureOnlineIdentity(kv?: KVStore): Promise<ClubOnlineIdentity> {
  // Check and, only when absent, create in one queued operation. Unknown
  // schema versions must never be replaced with a new installation.
  return changeOnlineIdentity(
    (current) => {
      if (current) return current;
      const bytes = crypto.getRandomValues(new Uint8Array(32));
      return {
        installationKey: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''),
      };
    },
    onlineGeneration(),
    kv,
  );
}

export async function savePendingReward(
  id: string,
  expires: number,
  generation: number,
): Promise<void> {
  await changeOnlineIdentity((identity) => {
    if (!identity) throw new Error('online-storage');
    return {
      ...identity,
      pendingRewards: [
        ...(identity.pendingRewards ?? []).filter((r) => r.id !== id),
        { id, expires },
      ].slice(-8),
    };
  }, generation);
}

export async function forgetPendingReward(id: string, generation: number): Promise<void> {
  await changeOnlineIdentity((identity) => {
    if (!identity) throw new Error('online-storage');
    return { ...identity, pendingRewards: identity.pendingRewards?.filter((r) => r.id !== id) };
  }, generation);
}
