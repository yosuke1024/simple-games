import { Preferences } from '@capacitor/preferences';
import { clubConnectionsSchema, type ClubOnlineIdentity } from '@/storage/schemas';
import { loadRecordWithStatus, recordRemovalVersion, updateRecord } from '@/storage/repo';
import type { KVStore } from '@/storage/kv';

// Credentials must fail closed on unreadable storage, unlike game preferences.
const strictKV: KVStore = {
  get: async (key) => (await Preferences.get({ key })).value,
  set: async (key, value) => {
    await Preferences.set({ key, value });
  },
  remove: async (key) => {
    await Preferences.remove({ key });
  },
};
export const onlineGeneration = () => recordRemovalVersion(clubConnectionsSchema.key);
/** Local UI consent includes the existing connection and conduct disclosures. Wire API stays v1. */
export const ONLINE_DISCLOSURE_VERSION = 2;

export async function readOnlineIdentity(
  kv: KVStore = strictKV,
): Promise<ClubOnlineIdentity | undefined> {
  const record = await loadRecordWithStatus(clubConnectionsSchema, kv);
  if (!record.readable) throw new Error('online-storage');
  return record.value.online;
}

export async function changeOnlineIdentity(
  change: (identity: ClubOnlineIdentity | undefined) => ClubOnlineIdentity,
  generation = onlineGeneration(),
  kv: KVStore = strictKV,
): Promise<ClubOnlineIdentity> {
  let readable = true;
  let saved = false;
  const verified: KVStore = {
    ...kv,
    get: async (key) => {
      try {
        return await kv.get(key);
      } catch (error) {
        readable = false;
        throw error;
      }
    },
    set: async (key, value) => {
      if (!readable || generation !== onlineGeneration()) return;
      await kv.set(key, value);
      saved = (await kv.get(key)) === value && generation === onlineGeneration();
    },
  };
  const result = await updateRecord(
    clubConnectionsSchema,
    (record) => {
      if (!readable || generation !== onlineGeneration()) throw new Error('online-storage');
      return { ...record, online: change(record.online) };
    },
    verified,
  );
  if (!saved || !result.online) throw new Error('online-storage');
  return result.online;
}

export async function ensureOnlineIdentity(kv?: KVStore): Promise<ClubOnlineIdentity> {
  const generation = onlineGeneration();
  const existing = await readOnlineIdentity(kv);
  if (generation !== onlineGeneration()) throw new Error('online-storage');
  if (existing) return existing;
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const installationKey = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return changeOnlineIdentity((current) => current ?? { installationKey }, generation, kv);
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
