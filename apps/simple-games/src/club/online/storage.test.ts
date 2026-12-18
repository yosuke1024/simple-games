import { describe, expect, it } from 'vitest';
import { createMemoryKV } from '@/storage/kv';
import { clubConnectionsSchema } from '@/storage/schemas';
import { loadRecord, removeRecord } from '@/storage/repo';
import {
  changeOnlineIdentity,
  ensureOnlineIdentity,
  onlineGeneration,
  readOnlineIdentity,
} from './storage';

describe('online identity durability and reset boundary', () => {
  it.each(['{"schemaVersion":1,', '{"schemaVersion":2,"connections":[]}'])(
    'leaves an unknown Club record alone on entry: %s',
    async (stored) => {
      const kv = createMemoryKV({ [clubConnectionsSchema.key]: stored });
      await expect(ensureOnlineIdentity(kv)).rejects.toThrow('online-storage');
      expect(await kv.get(clubConnectionsSchema.key)).toBe(stored);
      await expect(readOnlineIdentity(kv)).rejects.toThrow('online-storage');
    },
  );
  it('uses one queued read and one verification for a first online identity', async () => {
    const memory = createMemoryKV();
    let reads = 0;
    const kv = {
      ...memory,
      get: (key: string) => {
        reads++;
        return memory.get(key);
      },
    };
    const identity = await ensureOnlineIdentity(kv);
    expect(reads).toBe(2);
    expect(await ensureOnlineIdentity(kv)).toEqual(identity);
    expect(reads).toBe(3);
  });
  it('concurrent first entries use one persisted installation key', async () => {
    const kv = createMemoryKV();
    const [a, b] = await Promise.all([ensureOnlineIdentity(kv), ensureOnlineIdentity(kv)]);
    expect(a.installationKey).toMatch(/^[a-f0-9]{64}$/);
    expect(b).toEqual(a);
    expect(await readOnlineIdentity(kv)).toEqual(a);
  });
  it('does not invent an identity when storage cannot be read or saved', async () => {
    const kv = createMemoryKV();
    await expect(
      ensureOnlineIdentity({
        ...kv,
        get: async () => {
          throw new Error('unreadable');
        },
      }),
    ).rejects.toThrow('online-storage');
    await expect(ensureOnlineIdentity({ ...kv, set: async () => {} })).rejects.toThrow(
      'online-storage',
    );
    expect(await readOnlineIdentity(kv)).toBeUndefined();
  });
  it('a delayed consent or reward write cannot revive credentials after reset', async () => {
    const kv = createMemoryKV();
    const identity = await ensureOnlineIdentity(kv);
    const generation = onlineGeneration();
    await removeRecord(clubConnectionsSchema.key, kv);
    await expect(
      changeOnlineIdentity(() => ({ ...identity, consentVersion: 1 }), generation, kv),
    ).rejects.toThrow('online-storage');
    expect(await kv.get(clubConnectionsSchema.key)).toBeNull();
  });
  it('round trips alongside memberships and validates only explicit consent', async () => {
    const kv = createMemoryKV();
    const identity = await ensureOnlineIdentity(kv);
    await changeOnlineIdentity(
      (current) => ({
        ...current!,
        consentVersion: 1,
        pendingRewards: [{ id: 'reward_1', expires: 123 }],
      }),
      onlineGeneration(),
      kv,
    );
    const record = await loadRecord(clubConnectionsSchema, kv);
    expect(record.online).toEqual({
      ...identity,
      consentVersion: 1,
      pendingRewards: [{ id: 'reward_1', expires: 123 }],
    });
    expect(record.connections).toEqual([]);
    expect(
      clubConnectionsSchema.validate({
        schemaVersion: 1,
        connections: [],
        online: { ...identity, consentVersion: '1' },
      })?.online?.consentVersion,
    ).toBeUndefined();
  });
});
