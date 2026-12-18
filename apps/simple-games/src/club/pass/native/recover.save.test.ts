/**
 * The save after a recover's 200 (docs/architecture/managed-clubs.md §9
 * 「鍵をなくしたとき」): the new owner key is written over the stored owner only
 * when nothing the owner did since the press changed it, through the real
 * connections.ts and storage queue. The device store, the store plugin and the
 * Club server are fakes; every value is made up (./__fixtures__/wire.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KVStore } from '@/storage/kv';

const { plugin, device, disk } = vi.hoisted(() => ({
  plugin: {
    getPurchases: vi.fn(),
    getProduct: vi.fn(),
    purchaseProduct: vi.fn(),
    acknowledgePurchase: vi.fn(),
    consumePurchase: vi.fn(),
    restorePurchases: vi.fn(),
  },
  device: { platform: 'android' },
  /** The device store every default store of the app reads and writes. */
  disk: {
    map: new Map<string, string>(),
    log: [] as Array<[op: 'get' | 'set' | 'remove', key: string, value?: string]>,
    /** A store that accepts a write and keeps nothing. */
    dropWrites: false,
    /** The next write of this key is accepted and not kept; later ones land. */
    dropNextWriteOf: null as string | null,
  },
}));
vi.mock('@capgo/native-purchases', () => ({
  NativePurchases: plugin,
  PURCHASE_TYPE: { INAPP: 'inapp', SUBS: 'subs' },
}));
vi.mock('@capacitor/core', async (original) => {
  const actual = await original<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      getPlatform: () => device.platform,
      isNativePlatform: () => device.platform !== 'web',
    },
  };
});
vi.mock('@/ui/clubFeatures', async () => {
  const wire = await import('./__fixtures__/wire');
  return { MANAGED_CLUB_ORIGIN: wire.ORIGIN, PRIVATE_CLUBS_ENABLED: false };
});
// recoverFromStore takes no store: its snapshot and save use the app's default
// ones, so both defaults are swapped for one in-memory device store.
vi.mock('@/storage/kv', async (original) => {
  const actual = await original<typeof import('@/storage/kv')>();
  const strict: KVStore = {
    get(key) {
      disk.log.push(['get', key]);
      return Promise.resolve(disk.map.get(key) ?? null);
    },
    set(key, value) {
      disk.log.push(['set', key, value]);
      if (disk.dropNextWriteOf === key) disk.dropNextWriteOf = null;
      else if (!disk.dropWrites) disk.map.set(key, value);
      return Promise.resolve();
    },
    remove(key) {
      disk.log.push(['remove', key]);
      disk.map.delete(key);
      return Promise.resolve();
    },
  };
  return { ...actual, preferencesKV: strict, preferencesKVWithReadStatus: strict };
});

import {
  initAdRemoval,
  isManagedOwnerAdRemovalActive,
  resetAdRemovalForTesting,
  subscribeAdRemoval,
} from '@/monetization/adRemoval';
import { createBackup } from '@/backup/export';
import { serializeBackup } from '@/backup/format';
import { applyBackup, readBackup } from '@/backup/restore';
import { resetStoreQueueForTesting } from '@/monetization/storeQueue';
import { createMemoryKV } from '@/storage/kv';
import { clearLocalData } from '@/storage/repo';
import {
  STORAGE_KEYS,
  type ClubConnection,
  type ManagedAdRemovalBenefit,
  type ManagedClubOwner,
} from '@/storage/schemas';
import {
  loadManagedOwner,
  saveManagedOwner,
  saveVerifiedManagedOwner,
} from '../../storage/connections';
import { lastRecoverOutcome, resetPassFlowForTesting } from './flow';
import { recoverFromStore, resetRecoverForTesting, type RecoverInput } from './recover';
import {
  ANDROID_TOKEN,
  BINDING,
  basicOwner,
  errorBody,
  ORIGIN,
  OWNER_TOKEN,
  PRODUCT,
  RECOVERED_TOKEN,
  recovered,
} from './__fixtures__/wire';

// ---- harness -------------------------------------------------------------

type Deferred<T> = { promise: Promise<T>; resolve(value: T): void; reject(reason: unknown): void };
function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

type Reply = { status: number; body: unknown; api?: string };
type Sent = { url: string; auth: string | undefined; body: Record<string, unknown> };

const CLUB = STORAGE_KEYS.club;
const X: ManagedClubOwner = { origin: ORIGIN, ownerToken: OWNER_TOKEN };
const Y: ManagedClubOwner = { origin: ORIGIN, ownerToken: 'c'.repeat(64) };
/** The key the 200 hands back, as the device should then hold it. */
const NEW: ManagedClubOwner = { origin: ORIGIN, ownerToken: RECOVERED_TOKEN };
const T2 = 'fake-purchase-token-2';

const R = {
  recovered: { status: 200, body: recovered } as Reply,
  notFound: { status: 404, body: errorBody('pass_not_found') } as Reply,
};

const conn = (n: number): ClubConnection => ({
  endpoint: `${ORIGIN}/clubs/c_${n}`,
  clubId: `c_${n}`,
  clubName: `Club ${n}`,
  memberId: `m_${n}`,
  memberToken: `member-token-${n}`,
  nickname: 'Ken',
  role: 'owner',
  joinedAt: '2026-10-02T00:00:00.000Z',
});
const benefit = (): ManagedAdRemovalBenefit => ({
  requiredMembers: 50,
  memberCount: 50,
  active: true,
  validUntil: '2999-01-01T00:00:00.000Z',
});

/** Puts a club record on the device, with the owner when given. */
function seed(managedOwner?: ManagedClubOwner, extra: Record<string, unknown> = {}): void {
  disk.map.set(
    CLUB,
    JSON.stringify({
      schemaVersion: 1,
      connections: [conn(1)],
      ...extra,
      ...(managedOwner ? { managedOwner } : {}),
    }),
  );
}
function storedRecord(): Record<string, unknown> | null {
  const raw = disk.map.get(CLUB);
  return raw === undefined ? null : (JSON.parse(raw) as Record<string, unknown>);
}
/** The club record the device would hold with this owner. */
const clubRecord = (managedOwner: ManagedClubOwner): string =>
  JSON.stringify({ schemaVersion: 1, connections: [conn(1)], managedOwner });
/** A backup file written by the app's own export from a device holding these records. */
async function backupText(records: Record<string, string>): Promise<string> {
  return serializeBackup(
    await createBackup(
      { appVersion: 'test', platform: 'android', now: new Date('2026-12-01T00:00:00Z') },
      createMemoryKV(records),
    ),
  );
}
/** Every payload ever handed to the store for the club record. */
const clubWrites = () =>
  disk.log.filter(([op, key]) => op === 'set' && key === CLUB).map(([, , value]) => value ?? '');

let list: unknown[] = [];
let sent: Sent[] = [];
let answer: (req: Sent) => Reply | Promise<Reply> = () => R.recovered;

const tx = (token: string, over: Record<string, unknown> = {}) => ({
  productIdentifier: PRODUCT,
  purchaseToken: token,
  purchaseState: '1',
  isAcknowledged: true,
  appAccountToken: BINDING,
  ...over,
});

async function router(url: string, init: RequestInit): Promise<Response> {
  const headers = init.headers as Record<string, string>;
  const req: Sent = {
    url,
    auth: headers.Authorization,
    body: JSON.parse(init.body as string) as Record<string, unknown>,
  };
  sent.push(req);
  const reply = await answer(req);
  return new Response(JSON.stringify(reply.body), {
    status: reply.status,
    headers: { 'X-Club-Api': reply.api ?? '1' },
  });
}

const press = (over: Partial<RecoverInput> = {}) =>
  recoverFromStore({
    origin: ORIGIN,
    excludeBinding: null,
    replaceConfirmed: true,
    resume: false,
    ...over,
  });

/** A press whose one recover request is held until the test answers it. */
async function heldPress(over: Partial<RecoverInput> = {}) {
  const held = deferred<Reply>();
  answer = () => held.promise;
  const done = press(over);
  expect(done).not.toBeNull();
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  return { held, done: done! };
}

beforeEach(() => {
  device.platform = 'android';
  disk.map.clear();
  disk.log = [];
  disk.dropWrites = false;
  disk.dropNextWriteOf = null;
  list = [tx(ANDROID_TOKEN)];
  sent = [];
  answer = () => R.recovered;
  for (const fn of Object.values(plugin)) fn.mockReset();
  plugin.getPurchases.mockImplementation(() => Promise.resolve({ purchases: list }));
  vi.stubGlobal('fetch', vi.fn(router));
});

afterEach(() => {
  resetStoreQueueForTesting();
  resetPassFlowForTesting();
  resetRecoverForTesting();
  resetAdRemovalForTesting();
  vi.unstubAllGlobals();
});

// ---- the save --------------------------------------------------------------

describe('the save after a 200', () => {
  it('saves the 200 key over the stored key when nothing changed, and reads it back', async () => {
    seed(X);
    expect(await press()).toEqual({ kind: 'recovered', ownerToken: RECOVERED_TOKEN });
    expect(await loadManagedOwner()).toEqual(NEW);
    expect(storedRecord()?.connections).toEqual([conn(1)]);
    // The write is read back before it counts.
    const writeAt = disk.log.findIndex(
      ([op, key, value]) => op === 'set' && key === CLUB && value?.includes(RECOVERED_TOKEN),
    );
    expect(writeAt).toBeGreaterThan(-1);
    expect(disk.log.slice(writeAt + 1)).toContainEqual(['get', CLUB]);
    expect(lastRecoverOutcome()?.stop).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
  });

  it('saves on a key-less device when nothing changed', async () => {
    for (const record of [true, false]) {
      disk.map.clear();
      sent = [];
      resetRecoverForTesting();
      if (record) seed();
      expect(await press({ replaceConfirmed: false }), `record ${record}`).toEqual({
        kind: 'recovered',
        ownerToken: RECOVERED_TOKEN,
      });
      expect(await loadManagedOwner(), `record ${record}`).toEqual(NEW);
      expect(sent, `record ${record}`).toHaveLength(1);
    }
  });

  it('a Reset during the request on a key-less device: the new key is never written, the record stays removed', async () => {
    seed();
    const { held, done } = await heldPress({ replaceConfirmed: false });
    await clearLocalData([CLUB]);
    expect(disk.map.has(CLUB)).toBe(false);
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'notSaved', reason: 'changed' });
    expect(disk.map.has(CLUB)).toBe(false);
    for (const payload of clubWrites()) expect(payload).not.toContain(RECOVERED_TOKEN);
    expect(lastRecoverOutcome()?.stop).toEqual({ kind: 'notSaved', reason: 'changed' });
  });

  it('a Reset during the request with a stored key: the new key is never written', async () => {
    seed(X);
    const { held, done } = await heldPress();
    const resetting = clearLocalData([CLUB]);
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'notSaved', reason: 'changed' });
    await resetting;
    expect(disk.map.has(CLUB)).toBe(false);
    expect(await loadManagedOwner()).toBeNull();
    for (const payload of clubWrites()) expect(payload).not.toContain(RECOVERED_TOKEN);
  });

  it('a key saved during the request (saveManagedOwner): not written, that key stays', async () => {
    for (const before of [undefined, X]) {
      const label = before ? 'stored key' : 'key-less';
      disk.map.clear();
      disk.log = [];
      sent = [];
      seed(before);
      const { held, done } = await heldPress({ replaceConfirmed: before !== undefined });
      await saveManagedOwner(Y);
      held.resolve(R.recovered);
      expect(await done, label).toEqual({ kind: 'notSaved', reason: 'changed' });
      expect(await loadManagedOwner(), label).toEqual(Y);
      for (const payload of clubWrites()) expect(payload, label).not.toContain(RECOVERED_TOKEN);
    }
  });

  it('a Trial signup started during the request (pendingTrial): not written', async () => {
    seed();
    const trial: ManagedClubOwner = {
      origin: ORIGIN,
      ownerToken: 'd'.repeat(64),
      pendingTrial: true,
    };
    const { held, done } = await heldPress({ replaceConfirmed: false });
    await saveManagedOwner(trial);
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'notSaved', reason: 'changed' });
    expect(await loadManagedOwner()).toEqual(trial);
    for (const payload of clubWrites()) expect(payload).not.toContain(RECOVERED_TOKEN);
  });

  it("the same key's ad-removal copy refreshed during the request does not stop the write", async () => {
    seed(X);
    const { held, done } = await heldPress();
    expect(await saveVerifiedManagedOwner(X, benefit())).toBe(true);
    expect(await loadManagedOwner()).toEqual({ ...X, adRemoval: benefit() });
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'recovered', ownerToken: RECOVERED_TOKEN });
    expect(await loadManagedOwner()).toEqual(NEW);
  });

  it("the old key's ad-removal copy is not carried over and its benefit is revoked at once", async () => {
    seed({ ...X, adRemoval: benefit() });
    await initAdRemoval();
    expect(isManagedOwnerAdRemovalActive()).toBe(true);
    const listener = vi.fn();
    subscribeAdRemoval(listener);
    expect(await press()).toEqual({ kind: 'recovered', ownerToken: RECOVERED_TOKEN });
    // No copy of the old key's benefit under the new key...
    expect(await loadManagedOwner()).toEqual(NEW);
    expect((storedRecord()?.managedOwner as Record<string, unknown>).adRemoval).toBeUndefined();
    // ...and the benefit is gone at the save, before any screen verifies the new key.
    expect(isManagedOwnerAdRemovalActive()).toBe(false);
    expect(listener).toHaveBeenCalled();
  });

  it('a write that does not read back: notSaved failed, Try again resends the same proof', async () => {
    seed();
    list = [tx(ANDROID_TOKEN), tx(T2)];
    answer = (req) => (req.body.purchaseToken === ANDROID_TOKEN ? R.notFound : R.recovered);
    disk.dropWrites = true;
    expect(await press({ replaceConfirmed: false })).toEqual({
      kind: 'notSaved',
      reason: 'failed',
    });
    expect(sent.map((s) => s.body.purchaseToken)).toEqual([ANDROID_TOKEN, T2]);
    expect(clubWrites().some((payload) => payload.includes(RECOVERED_TOKEN))).toBe(true);
    expect(await loadManagedOwner()).toBeNull();
    expect(lastRecoverOutcome()?.stop).toEqual({ kind: 'notSaved', reason: 'failed' });
    // Try again: the proof that earned the lost key first, the list not read again.
    disk.dropWrites = false;
    expect(await press({ replaceConfirmed: false, resume: true })).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
    expect(sent.map((s) => s.body.purchaseToken)).toEqual([ANDROID_TOKEN, T2, T2]);
    expect(plugin.getPurchases).toHaveBeenCalledTimes(1);
    expect(await loadManagedOwner()).toEqual(NEW);
  });

  it('a key not written because of a Reset leaves nothing to resume: a later Try again reads the list again', async () => {
    seed();
    list = [tx(ANDROID_TOKEN), tx(T2)];
    const held = deferred<Reply>();
    answer = (req) => (req.body.purchaseToken === ANDROID_TOKEN ? R.notFound : held.promise);
    const done = press({ replaceConfirmed: false });
    await vi.waitFor(() => expect(sent).toHaveLength(2));
    await clearLocalData([CLUB]);
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'notSaved', reason: 'changed' });
    // The owner's Reset won over that press: a Try again starts over from the
    // store's list instead of sending that press's last proof again.
    answer = () => R.recovered;
    expect(await press({ replaceConfirmed: false, resume: true })).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
    expect(plugin.getPurchases).toHaveBeenCalledTimes(2);
    expect(sent.map((s) => s.body.purchaseToken)).toEqual([ANDROID_TOKEN, T2, ANDROID_TOKEN]);
  });

  it('the owner body with unknown fields still saves the key', async () => {
    seed(X);
    answer = () => ({
      status: 200,
      body: {
        ...recovered,
        v: 2,
        applied: 'maybe',
        owner: { ...basicOwner, plan: 'unknown-plan', extra: true },
        clubs: 'not a list',
        somethingNew: { nested: [1, 2, 3] },
      },
    });
    expect(await press()).toEqual({ kind: 'recovered', ownerToken: RECOVERED_TOKEN });
    expect(await loadManagedOwner()).toEqual(NEW);
  });

  it('no connection, no outbox entry and no request other than recover is touched', async () => {
    const outbox = JSON.stringify({ schemaVersion: 1, entries: [{ endpoint: conn(1).endpoint }] });
    disk.map.set(STORAGE_KEYS.clubOutbox, outbox);
    seed(X, { departed: [conn(2)] });
    const before = storedRecord()!;
    expect(await press()).toEqual({ kind: 'recovered', ownerToken: RECOVERED_TOKEN });
    const after = storedRecord()!;
    expect(after.connections).toEqual(before.connections);
    expect(after.departed).toEqual(before.departed);
    expect(after.managedOwner).toEqual(NEW);
    expect(disk.map.get(STORAGE_KEYS.clubOutbox)).toBe(outbox);
    // Only the club record is ever written, and nothing is removed.
    expect(disk.log.filter(([op, key]) => op !== 'get' && key !== CLUB)).toEqual([]);
    expect(disk.log.some(([op]) => op === 'remove')).toBe(false);
    // One request, to the recover route, with the proof as its only credential.
    expect(sent).toHaveLength(1);
    expect(sent[0]!.url).toBe(`${ORIGIN}/api/v1/managed/passes/recover`);
    expect(sent[0]!.auth).toBeUndefined();
    expect(sent[0]!.body).toEqual({ platform: 'android', purchaseToken: ANDROID_TOKEN });
  });

  it('a backup holding Club data restored during the request: not written, the backup owner stays', async () => {
    // The backup's owner is the key stored at the press, then another one: the
    // restore stops the save even when it puts back the very same owner.
    for (const inBackup of [X, Y]) {
      const label = inBackup === X ? 'same owner' : 'another owner';
      disk.map.clear();
      disk.log = [];
      sent = [];
      const file = await backupText({ [CLUB]: clubRecord(inBackup) });
      seed(X);
      const { held, done } = await heldPress();
      const read = await readBackup(file);
      expect(read.ok, label).toBe(true);
      if (!read.ok) return;
      expect(await applyBackup(read.prepared), label).toBe('restored');
      held.resolve(R.recovered);
      expect(await done, label).toEqual({ kind: 'notSaved', reason: 'changed' });
      expect(await loadManagedOwner(), label).toEqual(inBackup);
      for (const payload of clubWrites()) expect(payload, label).not.toContain(RECOVERED_TOKEN);
    }
  });

  it('a backup holding Club data that fails to restore during the request and is rolled back: not written, the stored owner stays', async () => {
    const file = await backupText({ [CLUB]: clubRecord(Y) });
    seed(X);
    const before = disk.map.get(CLUB);
    const { held, done } = await heldPress();
    const read = await readBackup(file);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    // The restore's write of the club record does not land, so the restore
    // puts every key back as it was: the same text as before the press, but
    // written again, which the save must still see as a change.
    disk.dropNextWriteOf = CLUB;
    expect(await applyBackup(read.prepared)).toBe('failed');
    expect(clubWrites()).toEqual([clubRecord(Y), before]);
    expect(disk.map.get(CLUB)).toBe(before);
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'notSaved', reason: 'changed' });
    expect(await loadManagedOwner()).toEqual(X);
    for (const payload of clubWrites()) expect(payload).not.toContain(RECOVERED_TOKEN);
    expect(lastRecoverOutcome()?.stop).toEqual({ kind: 'notSaved', reason: 'changed' });
  });

  it('a backup without Club data restored during the request does not stop the save', async () => {
    const file = await backupText({});
    seed(X);
    const { held, done } = await heldPress();
    const read = await readBackup(file);
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(await applyBackup(read.prepared)).toBe('restored');
    held.resolve(R.recovered);
    expect(await done).toEqual({ kind: 'recovered', ownerToken: RECOVERED_TOKEN });
    expect(await loadManagedOwner()).toEqual(NEW);
  });

  it('the save finishes with no listener and no screen', async () => {
    seed(X);
    // Nobody keeps the promise or listens to the flight.
    void press();
    await vi.waitFor(() => expect(lastRecoverOutcome()).not.toBeNull());
    expect(lastRecoverOutcome()?.stop).toEqual({
      kind: 'recovered',
      ownerToken: RECOVERED_TOKEN,
    });
    expect(await loadManagedOwner()).toEqual(NEW);
  });
});
