import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  initAdRemoval,
  isAdRemovalActive,
  resetAdRemovalForTesting,
  revokeManagedOwnerAdRemoval,
  subscribeAdRemoval,
} from '@/monetization/adRemoval';
import { createMemoryKV, type KVStore } from '@/storage/kv';
import { clearLocalData, recordRemovalVersion, saveRecord } from '@/storage/repo';
import {
  CLUB_CONNECTIONS_MAX,
  CLUB_DEPARTED_MAX,
  clubConnectionsSchema,
  STORAGE_KEYS,
  type ClubConnection,
  type ManagedAdRemovalBenefit,
  type ManagedClubOwner,
} from '@/storage/schemas';
import {
  acceptAutoSend,
  addClubConnection,
  departClubConnection,
  findDeparted,
  forgetDeparted,
  loadClubConnections,
  loadManagedOwner,
  removeClubConnection,
  replaceManagedOwnerIfUnchanged,
  saveManagedOwner,
  saveVerifiedManagedOwner,
  snapshotManagedOwner,
  subscribeManagedOwner,
  summarize,
  updateClubName,
  updateNickname,
} from './connections';

// The ad-removal benefit is only ever granted for the managed origin.
vi.mock('@/ui/clubFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/ui/clubFeatures')>()),
  MANAGED_CLUB_ORIGIN: 'https://managed.example',
}));

const conn = (n: number, extra: Partial<ClubConnection> = {}): ClubConnection => ({
  endpoint: `https://club${n}.example.com`,
  clubId: `c_${n}`,
  clubName: `Club ${n}`,
  memberId: `m_${n}`,
  memberToken: `token-${n}`,
  nickname: 'Ken',
  role: 'member',
  joinedAt: '2026-10-02T00:00:00.000Z',
  ...extra,
});

describe('connections', () => {
  it('never overwrites unreadable membership data with an empty starting point', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    const set = vi.spyOn(kv, 'set');
    const failed = {
      ...kv,
      get: async () => {
        throw new Error('temporary');
      },
    };
    await expect(addClubConnection(conn(2), failed)).rejects.toMatchObject({ operation: 'read' });
    await expect(acceptAutoSend(conn(1).endpoint, failed)).rejects.toMatchObject({
      operation: 'read',
    });
    await expect(departClubConnection(conn(1).endpoint, failed)).rejects.toMatchObject({
      operation: 'read',
    });
    expect(set).not.toHaveBeenCalled();
    expect(await loadClubConnections(kv)).toEqual([conn(1)]);
  });

  it('refuses to claim a join, consent or disconnect when a write is ignored', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    const readOnly = { ...kv, set: async () => undefined };
    await expect(addClubConnection(conn(2), readOnly)).rejects.toMatchObject({ operation: 'save' });
    await expect(acceptAutoSend(conn(1).endpoint, readOnly)).rejects.toMatchObject({
      operation: 'save',
    });
    await expect(departClubConnection(conn(1).endpoint, readOnly)).rejects.toMatchObject({
      operation: 'save',
    });
    expect(await loadClubConnections(kv)).toEqual([conn(1)]);
    await addClubConnection(conn(2), kv);
    expect(await loadClubConnections(kv)).toEqual([conn(1), conn(2)]);
  });

  it('adds, replaces by endpoint, renames and removes', async () => {
    const kv = createMemoryKV();
    expect(await loadClubConnections(kv)).toEqual([]);
    await addClubConnection(conn(1), kv);
    await addClubConnection(conn(2), kv);
    const replaced = await addClubConnection(conn(1, { nickname: 'Yo' }), kv);
    expect(replaced.map((c) => c.nickname)).toEqual(['Yo', 'Ken']);
    expect((await updateClubName(conn(2).endpoint, 'Renamed', kv))[1]!.clubName).toBe('Renamed');
    expect(await removeClubConnection(conn(1).endpoint, kv)).toHaveLength(1);
    expect(await loadClubConnections(kv)).toHaveLength(1);
  });

  it('updates the nickname of one connection only', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await addClubConnection(conn(2), kv);
    const next = await updateNickname(conn(2).endpoint, 'Kenji', kv);
    expect(next.map((c) => c.nickname)).toEqual(['Ken', 'Kenji']);
    expect((await loadClubConnections(kv))[1]!.nickname).toBe('Kenji');
  });

  it('acceptAutoSend marks one connection, keeps it through renames, and touches no other', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await addClubConnection(conn(2), kv);
    // A connection from before automatic sending has no autoSend.
    expect((await loadClubConnections(kv)).map((c) => c.autoSend)).toEqual([undefined, undefined]);

    const next = await acceptAutoSend(conn(2).endpoint, kv);
    expect(next.map((c) => c.autoSend)).toEqual([undefined, true]);
    expect((await loadClubConnections(kv)).map((c) => c.autoSend)).toEqual([undefined, true]);

    // The consent survives the other writers of the record.
    await updateClubName(conn(2).endpoint, 'Renamed', kv);
    await updateNickname(conn(2).endpoint, 'Kenji', kv);
    const after = (await loadClubConnections(kv))[1]!;
    expect(after).toMatchObject({ clubName: 'Renamed', nickname: 'Kenji', autoSend: true });

    // Idempotent, and an endpoint that is not connected changes nothing.
    await acceptAutoSend(conn(2).endpoint, kv);
    await acceptAutoSend('https://nobody.example.com', kv);
    expect((await loadClubConnections(kv)).map((c) => c.autoSend)).toEqual([undefined, true]);
  });

  it('summarize does not carry the consent flag: the shell needs only names', () => {
    expect(Object.keys(summarize(conn(1, { autoSend: true }))).sort()).toEqual([
      'clubId',
      'clubName',
      'endpoint',
      'nickname',
      'role',
    ]);
  });

  it('refuses an eleventh connection but still replaces an existing one', async () => {
    const kv = createMemoryKV();
    for (let i = 0; i < CLUB_CONNECTIONS_MAX; i++) await addClubConnection(conn(i), kv);
    await expect(addClubConnection(conn(99), kv)).rejects.toThrow('too_many_connections');
    await expect(addClubConnection(conn(3, { nickname: 'New' }), kv)).resolves.toHaveLength(
      CLUB_CONNECTIONS_MAX,
    );
  });

  it('summarize never includes the token', () => {
    const s = summarize(conn(1));
    expect(Object.keys(s).sort()).toEqual(['clubId', 'clubName', 'endpoint', 'nickname', 'role']);
    expect(JSON.stringify(s)).not.toContain('token-1');
  });
});

describe('departed Clubs (decision 43)', () => {
  it('Disconnect moves the credentials out of the active list and keeps them', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1, { autoSend: true, role: 'owner' }), kv);
    await addClubConnection(conn(2), kv);
    const next = await departClubConnection(conn(1).endpoint, kv);
    expect(next.map((c) => c.endpoint)).toEqual([conn(2).endpoint]);
    expect(await findDeparted(conn(1).endpoint, kv)).toEqual(
      conn(1, { autoSend: true, role: 'owner' }),
    );
    expect(await findDeparted(conn(2).endpoint, kv)).toBeNull();
  });

  it('every other writer carries the departed list along', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await addClubConnection(conn(2), kv);
    await departClubConnection(conn(1).endpoint, kv);
    await updateClubName(conn(2).endpoint, 'Renamed', kv);
    await updateNickname(conn(2).endpoint, 'Kenji', kv);
    await acceptAutoSend(conn(2).endpoint, kv);
    await removeClubConnection(conn(2).endpoint, kv);
    expect(await findDeparted(conn(1).endpoint, kv)).not.toBeNull();
  });

  it('adding a connection to a departed Club forgets the departed entry', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await departClubConnection(conn(1).endpoint, kv);
    await addClubConnection(conn(1, { memberToken: 'fresh' }), kv);
    expect(await findDeparted(conn(1).endpoint, kv)).toBeNull();
    expect((await loadClubConnections(kv))[0]!.memberToken).toBe('fresh');
    // Nothing is left behind: the record is as it was before anyone left.
    expect(JSON.parse((await kv.get(STORAGE_KEYS.club))!)).not.toHaveProperty('departed');
  });

  it('leaving twice keeps one entry for the Club, the latest', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await departClubConnection(conn(1).endpoint, kv);
    await addClubConnection(conn(1, { memberToken: 'second' }), kv);
    await departClubConnection(conn(1).endpoint, kv);
    expect((await findDeparted(conn(1).endpoint, kv))!.memberToken).toBe('second');
  });

  it('keeps at most ten, the newest', async () => {
    const kv = createMemoryKV();
    for (let n = 1; n <= CLUB_DEPARTED_MAX + 2; n++) {
      await addClubConnection(conn(n), kv);
      await departClubConnection(conn(n).endpoint, kv);
    }
    expect(await findDeparted(conn(1).endpoint, kv)).toBeNull();
    expect(await findDeparted(conn(2).endpoint, kv)).toBeNull();
    expect(await findDeparted(conn(CLUB_DEPARTED_MAX + 2).endpoint, kv)).not.toBeNull();
    expect(await findDeparted(conn(3).endpoint, kv)).not.toBeNull();
  });

  it('forgetDeparted removes one entry and nothing else', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await addClubConnection(conn(2), kv);
    await departClubConnection(conn(1).endpoint, kv);
    await departClubConnection(conn(2).endpoint, kv);
    await forgetDeparted(conn(1).endpoint, kv);
    expect(await findDeparted(conn(1).endpoint, kv)).toBeNull();
    expect(await findDeparted(conn(2).endpoint, kv)).not.toBeNull();
    // Nothing to forget is not an error.
    await expect(forgetDeparted('https://never.example.com', kv)).resolves.toBeUndefined();
  });

  it('a departed entry is not a connection: it is not in the list the shell reads', async () => {
    const kv = createMemoryKV();
    await addClubConnection(conn(1), kv);
    await departClubConnection(conn(1).endpoint, kv);
    expect(await loadClubConnections(kv)).toEqual([]);
  });
});

const owner: ManagedClubOwner = {
  origin: 'https://managed.example',
  ownerToken: 'owner-key-0123456789',
};
const next = { origin: 'https://managed.example', ownerToken: 'recovered-key-0123456789' };
const benefit = (extra: Partial<ManagedAdRemovalBenefit> = {}): ManagedAdRemovalBenefit => ({
  requiredMembers: 50,
  memberCount: 50,
  active: true,
  validUntil: '2999-01-01T00:00:00.000Z',
  ...extra,
});
const stored = (managedOwner?: ManagedClubOwner) => ({
  [STORAGE_KEYS.club]: JSON.stringify({
    schemaVersion: 1,
    connections: [conn(1)],
    ...(managedOwner ? { managedOwner } : {}),
  }),
});
const clubVersion = () => recordRemovalVersion(STORAGE_KEYS.club);

/** A store whose reads and writes are counted. */
function spied(memory: KVStore) {
  const get = vi.fn(memory.get);
  const set = vi.fn(memory.set);
  const kv: KVStore = { ...memory, get, set };
  return { kv, get, set };
}

describe('replaceManagedOwnerIfUnchanged', () => {
  afterEach(() => {
    resetAdRemovalForTesting();
  });

  it("'changed' when the generation moved before the call, without joining the queue", async () => {
    const memory = createMemoryKV(stored(owner));
    const snapshot = (await snapshotManagedOwner(memory))!;
    await clearLocalData([STORAGE_KEYS.club], memory);
    const { kv, get, set } = spied(memory);
    expect(await replaceManagedOwnerIfUnchanged(owner, snapshot.removalVersion, next, kv)).toBe(
      'changed',
    );
    expect(get).not.toHaveBeenCalled();
    expect(set).not.toHaveBeenCalled();
    expect(await memory.get(STORAGE_KEYS.club)).toBeNull();
  });

  it("'changed' for a Reset requested after the call; the new key is never written and the record ends removed", async () => {
    for (const before of [owner, undefined]) {
      const memory = createMemoryKV(stored(before));
      const { kv, set } = spied(memory);
      const replacing = replaceManagedOwnerIfUnchanged(before ?? null, clubVersion(), next, kv);
      const resetting = clearLocalData([STORAGE_KEYS.club], kv);
      expect(await replacing).toBe('changed');
      await resetting;
      for (const [, payload] of set.mock.calls) expect(payload).not.toContain(next.ownerToken);
      expect(await memory.get(STORAGE_KEYS.club)).toBeNull();
    }
  });

  it("'changed' when a different key is stored; nothing is written", async () => {
    // Each case differs from the expected owner in exactly one field.
    for (const [field, other] of [
      ['origin', { ...owner, origin: 'https://another.example' }],
      ['ownerToken', { ...owner, ownerToken: 'another-key-0123456789' }],
      ['pendingTrial', { ...owner, pendingTrial: true as const }],
    ] as const) {
      const memory = createMemoryKV(stored({ ...other, adRemoval: benefit() }));
      await initAdRemoval(memory);
      const kept = await loadManagedOwner(memory);
      const active = isAdRemovalActive();
      const listener = vi.fn();
      subscribeAdRemoval(listener);
      const { kv, set } = spied(memory);
      expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, kv), field).toBe(
        'changed',
      );
      expect(set, field).not.toHaveBeenCalled();
      expect(await loadManagedOwner(memory), field).toEqual(kept);
      // The runtime copy of the stored key's benefit is untouched.
      expect(listener, field).not.toHaveBeenCalled();
      expect(isAdRemovalActive(), field).toBe(active);
      resetAdRemovalForTesting();
    }
  });

  it("'changed' when a key is stored on a device that had none, and the other way round", async () => {
    const keyed = spied(createMemoryKV(stored(owner)));
    expect(await replaceManagedOwnerIfUnchanged(null, clubVersion(), next, keyed.kv)).toBe(
      'changed',
    );
    expect(keyed.set).not.toHaveBeenCalled();
    const keyless = spied(createMemoryKV(stored()));
    expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, keyless.kv)).toBe(
      'changed',
    );
    expect(keyless.set).not.toHaveBeenCalled();
  });

  it('adRemoval is not compared', async () => {
    // The same key's benefit copy, refreshed while the request was out.
    const refreshed = createMemoryKV(stored({ ...owner, adRemoval: benefit() }));
    expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, refreshed)).toBe(
      'written',
    );
    expect(await loadManagedOwner(refreshed)).toEqual(next);
    // And the other way: the snapshot had a copy the stored key no longer carries.
    const dropped = createMemoryKV(stored(owner));
    expect(
      await replaceManagedOwnerIfUnchanged(
        { ...owner, adRemoval: benefit() },
        clubVersion(),
        next,
        dropped,
      ),
    ).toBe('written');
    expect(await loadManagedOwner(dropped)).toEqual(next);
  });

  it("'failed' when the record cannot be read; nothing is written", async () => {
    const memory = createMemoryKV(stored({ ...owner, adRemoval: benefit() }));
    await initAdRemoval(memory);
    expect(isAdRemovalActive()).toBe(true);
    const listener = vi.fn();
    subscribeAdRemoval(listener);
    const set = vi.fn(memory.set);
    const kv: KVStore = {
      ...memory,
      get: () => Promise.reject(new Error('storage unavailable')),
      set,
    };
    expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, kv)).toBe('failed');
    expect(set).not.toHaveBeenCalled();
    expect(await loadManagedOwner(memory)).toEqual({ ...owner, adRemoval: benefit() });
    // Nothing was compared, so the runtime copy of the stored key's benefit stays.
    expect(listener).not.toHaveBeenCalled();
    expect(isAdRemovalActive()).toBe(true);
  });

  it("'failed' when the write does not read back and the generation is unchanged", async () => {
    const memory = createMemoryKV(stored({ ...owner, adRemoval: benefit() }));
    await initAdRemoval(memory);
    expect(isAdRemovalActive()).toBe(true);
    // A store that accepts the write and keeps nothing.
    const kv: KVStore = { ...memory, set: () => Promise.resolve() };
    expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, kv)).toBe('failed');
    // The device still holds the old key...
    expect(await loadManagedOwner(memory)).toEqual({ ...owner, adRemoval: benefit() });
    // ...while the runtime copy already names the new key, without a benefit:
    // the old key no longer works on the server.
    expect(isAdRemovalActive()).toBe(false);
    const listener = vi.fn();
    subscribeAdRemoval(listener);
    revokeManagedOwnerAdRemoval(owner);
    expect(listener).not.toHaveBeenCalled();
    revokeManagedOwnerAdRemoval(next);
    expect(listener).toHaveBeenCalledOnce();
    expect(isAdRemovalActive()).toBe(false);
  });

  it("'failed' when the write itself throws and the generation is unchanged", async () => {
    const memory = createMemoryKV(stored(owner));
    const kv: KVStore = { ...memory, set: () => Promise.reject(new Error('disk full')) };
    expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, kv)).toBe('failed');
    expect(await loadManagedOwner(memory)).toEqual(owner);
  });

  it("'failed' for a key the stored shape would not keep; nothing is written and the old key stays", async () => {
    // An origin the stored shape refuses, and tokens one step outside 16..128.
    for (const [label, refused] of [
      ['origin', { origin: 'http://example.com', ownerToken: next.ownerToken }],
      ['short token', { origin: next.origin, ownerToken: 'a'.repeat(8) }],
      ['long token', { origin: next.origin, ownerToken: 'a'.repeat(129) }],
    ] as const) {
      const memory = createMemoryKV(stored({ ...owner, adRemoval: benefit() }));
      await initAdRemoval(memory);
      const listener = vi.fn();
      subscribeAdRemoval(listener);
      const { kv, set } = spied(memory);
      expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), refused, kv), label).toBe(
        'failed',
      );
      expect(set, label).not.toHaveBeenCalled();
      expect(await loadManagedOwner(memory), label).toEqual({ ...owner, adRemoval: benefit() });
      // The runtime copy of the stored key's benefit is untouched.
      expect(listener, label).not.toHaveBeenCalled();
      expect(isAdRemovalActive(), label).toBe(true);
      resetAdRemovalForTesting();
    }
  });

  it("'failed' for a refused key on a device with no owner; still no owner is stored", async () => {
    const memory = createMemoryKV(stored());
    const { kv, set } = spied(memory);
    expect(
      await replaceManagedOwnerIfUnchanged(
        null,
        clubVersion(),
        { origin: 'http://example.com', ownerToken: next.ownerToken },
        kv,
      ),
    ).toBe('failed');
    expect(set).not.toHaveBeenCalled();
    expect(await loadManagedOwner(memory)).toBeNull();
  });

  it("'written' with no pendingTrial and no adRemoval in the new owner", async () => {
    for (const before of [
      { ...owner, adRemoval: benefit() },
      { ...owner, pendingTrial: true as const },
      undefined,
    ]) {
      const memory = createMemoryKV(stored(before));
      await initAdRemoval(memory);
      // Only the stored key with an active copy starts with the benefit.
      expect(isAdRemovalActive()).toBe(before?.adRemoval !== undefined);
      expect(
        await replaceManagedOwnerIfUnchanged(before ?? null, clubVersion(), next, memory),
      ).toBe('written');
      const record = JSON.parse((await memory.get(STORAGE_KEYS.club))!) as Record<string, unknown>;
      expect(record.managedOwner).toEqual(next);
      // Nothing else in the record changes.
      expect(record.connections).toEqual([conn(1)]);
      // The old key's benefit is gone at once; the new key earns it once verified.
      expect(isAdRemovalActive()).toBe(false);
      expect(await saveVerifiedManagedOwner(next, benefit(), memory)).toBe(true);
      expect(isAdRemovalActive()).toBe(true);
      resetAdRemovalForTesting();
    }
  });

  it('changeManagedOwner and saveManagedOwner behave as before', async () => {
    const memory = createMemoryKV(stored());
    await saveManagedOwner({ ...owner, pendingTrial: true }, memory);
    expect(await loadManagedOwner(memory)).toEqual({ ...owner, pendingTrial: true });
    await saveManagedOwner(owner, memory);
    expect(await saveVerifiedManagedOwner(owner, benefit(), memory)).toBe(true);
    expect(await loadManagedOwner(memory)).toEqual({ ...owner, adRemoval: benefit() });
    await saveManagedOwner(null, memory);
    expect(await loadManagedOwner(memory)).toBeNull();

    // A Reset asked for while a key is being written still wins.
    let enter!: () => void;
    let release!: () => void;
    const entered = new Promise<void>((resolve) => (enter = resolve));
    const blocked = new Promise<void>((resolve) => (release = resolve));
    const kv: KVStore = {
      ...memory,
      set: async (key, value) => {
        enter();
        await blocked;
        await memory.set(key, value);
      },
    };
    const saving = saveManagedOwner(owner, kv);
    await entered;
    const resetting = clearLocalData([STORAGE_KEYS.club], kv);
    release();
    await expect(saving).rejects.toThrow('owner_key_not_saved');
    await resetting;
    expect(await memory.get(STORAGE_KEYS.club)).toBeNull();
  });
});

describe('snapshotManagedOwner', () => {
  it('takes the generation before its read joins the queue', async () => {
    const memory = createMemoryKV(stored());
    // A write asked for earlier is read; a Reset asked for later moves the generation.
    const saving = saveRecord(
      clubConnectionsSchema,
      { schemaVersion: 1, connections: [], managedOwner: owner },
      memory,
    );
    const before = clubVersion();
    const snapshotting = snapshotManagedOwner(memory);
    const resetting = clearLocalData([STORAGE_KEYS.club], memory);
    await saving;
    const snapshot = await snapshotting;
    await resetting;
    expect(snapshot).toEqual({ owner, removalVersion: before });
    expect(clubVersion()).not.toBe(before);
    expect(
      await replaceManagedOwnerIfUnchanged(snapshot!.owner, snapshot!.removalVersion, next, memory),
    ).toBe('changed');
  });

  it('null when the record cannot be read; never null-for-no-key', async () => {
    const memory = createMemoryKV(stored(owner));
    expect(
      await snapshotManagedOwner({
        ...memory,
        get: () => Promise.reject(new Error('storage unavailable')),
      }),
    ).toBeNull();
    for (const initial of [{}, stored()]) {
      expect(await snapshotManagedOwner(createMemoryKV(initial))).toEqual({
        owner: null,
        removalVersion: clubVersion(),
      });
    }
    expect(await snapshotManagedOwner(memory)).toEqual({
      owner,
      removalVersion: clubVersion(),
    });
  });

  it.each(['{not json', '{"v":999,"managedOwner":"future"}'])(
    'never replaces an undecodable owner with a new key (%s)',
    async (raw) => {
      const memory = createMemoryKV({ [STORAGE_KEYS.club]: raw });
      expect(await snapshotManagedOwner(memory)).toBeNull();
      expect(await replaceManagedOwnerIfUnchanged(null, clubVersion(), next, memory)).toBe(
        'failed',
      );
      expect(await memory.get(STORAGE_KEYS.club)).toBe(raw);
    },
  );
});

describe('subscribeManagedOwner', () => {
  afterEach(() => {
    resetAdRemovalForTesting();
  });

  it("is told once after a replace answered 'written', and once after a verified save", async () => {
    const memory = createMemoryKV(stored(owner));
    const listener = vi.fn();
    const unsubscribe = subscribeManagedOwner(listener);
    try {
      expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, memory)).toBe(
        'written',
      );
      expect(listener).toHaveBeenCalledOnce();
      // Called once the new key reads back: a read in the listener sees it.
      expect(await loadManagedOwner(memory)).toEqual(next);
      expect(await saveVerifiedManagedOwner(next, benefit(), memory)).toBe(true);
      expect(listener).toHaveBeenCalledTimes(2);
    } finally {
      unsubscribe();
    }
  });

  it('a read in the listener sees the key just written', async () => {
    const memory = createMemoryKV(stored(owner));
    const seen: Array<Promise<ManagedClubOwner | null>> = [];
    const unsubscribe = subscribeManagedOwner(() => seen.push(loadManagedOwner(memory)));
    try {
      await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, memory);
      expect(seen).toHaveLength(1);
      expect(await seen[0]).toEqual(next);
    } finally {
      unsubscribe();
    }
  });

  it("is not told when the replace answers 'changed' or 'failed'", async () => {
    const listener = vi.fn();
    const unsubscribe = subscribeManagedOwner(listener);
    try {
      // Another key stored meanwhile.
      const other = createMemoryKV(stored({ ...owner, ownerToken: 'another-key-0123456789' }));
      expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, other)).toBe(
        'changed',
      );
      // A Reset asked for after the call.
      const reset = createMemoryKV(stored(owner));
      const replacing = replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, reset);
      const resetting = clearLocalData([STORAGE_KEYS.club], reset);
      expect(await replacing).toBe('changed');
      await resetting;
      // A store that accepts the write and keeps nothing.
      const lost = createMemoryKV(stored(owner));
      expect(
        await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, {
          ...lost,
          set: () => Promise.resolve(),
        }),
      ).toBe('failed');
      // A record that cannot be read.
      expect(
        await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, {
          ...lost,
          get: () => Promise.reject(new Error('storage unavailable')),
        }),
      ).toBe('failed');
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });

  it('is not told after unsubscribing', async () => {
    const memory = createMemoryKV(stored(owner));
    const listener = vi.fn();
    subscribeManagedOwner(listener)();
    expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, memory)).toBe(
      'written',
    );
    await saveManagedOwner(null, memory);
    expect(listener).not.toHaveBeenCalled();
  });

  it("a listener that throws changes neither the write's answer nor the other listeners", async () => {
    const memory = createMemoryKV(stored(owner));
    const throwing = vi.fn(() => {
      throw new Error('listener failed');
    });
    const after = vi.fn();
    const unsubscribeThrowing = subscribeManagedOwner(throwing);
    const unsubscribeAfter = subscribeManagedOwner(after);
    try {
      expect(await replaceManagedOwnerIfUnchanged(owner, clubVersion(), next, memory)).toBe(
        'written',
      );
      expect(await loadManagedOwner(memory)).toEqual(next);
      expect(await saveVerifiedManagedOwner(next, benefit(), memory)).toBe(true);
      await expect(saveManagedOwner(owner, memory)).resolves.toBeUndefined();
      expect(throwing).toHaveBeenCalledTimes(3);
      expect(after).toHaveBeenCalledTimes(3);
    } finally {
      unsubscribeThrowing();
      unsubscribeAfter();
    }
  });

  it('reading the owner tells no one', async () => {
    const memory = createMemoryKV(stored(owner));
    const listener = vi.fn();
    const unsubscribe = subscribeManagedOwner(listener);
    try {
      await loadManagedOwner(memory);
      await snapshotManagedOwner(memory);
      expect(listener).not.toHaveBeenCalled();
    } finally {
      unsubscribe();
    }
  });
});
