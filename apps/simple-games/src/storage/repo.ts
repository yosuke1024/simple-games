/**
 * Load/save helpers on top of the KV store. Loads and saves never throw;
 * corrupt or missing data falls back to the schema default.
 */
import type { KVStore } from './kv';
import { preferencesKV } from './kv';
import type { SchemaDef } from './schemas';

/**
 * The last queued write or removal for each key.
 *
 * Saves are fire-and-forget everywhere in the app — a game must stay playable
 * whether or not storage is keeping up — so several operations on one key can
 * be outstanding at once, and without ordering the one that finishes last wins
 * regardless of the order it was asked for. The visible cost is "Reset Local
 * Data": a save still in flight when the player deletes their data lands
 * afterwards and puts the record back, so the delete has told them something
 * untrue. A game saves on every move, so its board is the likeliest write to
 * be in the air.
 *
 * Chaining each key's operations makes storage finish them in the order they
 * were asked for: the straggling save lands, the delete then removes it, and a
 * save made after the delete — the player changing a setting on the fresh
 * install — survives, because it was asked for last. Keys are independent, so
 * one slow record never holds up another.
 */
const lastOp = new Map<string, Promise<unknown>>();
const removalVersions = new Map<string, number>();

/**
 * A removal invalidates pending entitlement publications immediately, even
 * while its disk operation waits behind an older save. The older write still
 * finishes in order, but must not activate a benefit or reload the page while
 * Reset Local Data is waiting to remove it.
 */
export function recordRemovalVersion(key: string): number {
  return removalVersions.get(key) ?? 0;
}

function noteRemoval(key: string): void {
  removalVersions.set(key, recordRemovalVersion(key) + 1);
}

/**
 * Queues `op` behind whatever is already outstanding for `key`. Reads queue
 * too, so a caller always sees its own writes; a load that jumped the queue
 * could return the value a save was in the middle of replacing.
 */
function enqueue<T>(key: string, op: () => Promise<T>): Promise<T> {
  // `op` runs whether the previous operation resolved or rejected, so one
  // failed write cannot strand every later operation on the key.
  const run = (lastOp.get(key) ?? Promise.resolve()).then(op, op);
  lastOp.set(
    key,
    run.catch(() => undefined),
  );
  return run;
}

/**
 * A record read, together with whether the store answered at all.
 *
 * `loadRecord` cannot say: it returns the schema default for "nothing saved
 * yet", for "the saved data is corrupt" AND for "the store could not be
 * read". That is the right answer for a preference — a fresh install and an
 * unreadable store both leave the player with defaults — and the wrong one
 * for the ad-removal entitlement, where "could not read" taken as "has not
 * bought it" puts ads in front of someone who paid to remove them (issue
 * #96). Callers that must tell the two apart read this instead.
 */
export interface RecordLoad<T> {
  /** The stored record, or the schema default. */
  readonly value: T;
  /**
   * False for one reason only: the store itself failed. Missing or corrupt
   * data is `true` — the store answered, and the answer was "nothing usable
   * is saved here".
   */
  readonly readable: boolean;
}

export async function loadRecordWithStatus<T>(
  def: SchemaDef<T>,
  kv: KVStore = preferencesKV,
): Promise<RecordLoad<T>> {
  let raw: string | null;
  try {
    // Inside the guard. `preferencesKV` swallows its own failures, but the
    // parameter is a `KVStore` and the contract is this function's to keep:
    // a store that rejects has to land here, not in whichever `try` the
    // caller's caller happens to sit in (issue #96).
    raw = await enqueue(def.key, () => kv.get(def.key));
  } catch {
    return { value: def.defaultValue(), readable: false };
  }
  if (raw === null) return { value: def.defaultValue(), readable: true };
  try {
    const parsed: unknown = JSON.parse(raw);
    const validated = def.validate(parsed);
    return { value: validated ?? def.defaultValue(), readable: true };
  } catch {
    return { value: def.defaultValue(), readable: true };
  }
}

export async function loadRecord<T>(def: SchemaDef<T>, kv: KVStore = preferencesKV): Promise<T> {
  return (await loadRecordWithStatus(def, kv)).value;
}

export async function saveRecord<T>(
  def: SchemaDef<T>,
  value: T,
  kv: KVStore = preferencesKV,
): Promise<void> {
  // Serialised at the point of call, so the value written is the value the
  // caller had when it asked — not whatever the state became while it waited.
  // Inside the guard, because callers save with `void saveRecord(...)`: a
  // throw from here would surface as an unhandled rejection, not as a failed
  // save, and this function is relied on never to throw.
  let payload: string;
  try {
    payload = JSON.stringify(value);
  } catch {
    return;
  }
  await enqueue(def.key, async () => {
    try {
      await kv.set(def.key, payload);
    } catch {
      // Keep playing even when saving fails.
    }
  });
}

/**
 * Changes a record in one queued operation, including its read. Separate
 * `loadRecord` / `saveRecord` calls leave a gap where Reset Local Data can
 * delete the key before the stale value is written back, or another update
 * can be lost. The entire change takes its place in the same queue as reset,
 * restore, and ordinary saves at the moment it is requested.
 *
 * Storage failures use the same defaults / best effort as load and save.
 * An exception from `update` is deliberately returned to its caller (for
 * example, a limit being reached); it writes nothing and does not block the
 * next operation. `update` must be synchronous and must not call repo helpers.
 */
export function updateRecord<T>(
  def: SchemaDef<T>,
  update: (value: T) => T,
  kv: KVStore = preferencesKV,
): Promise<T> {
  return enqueue(def.key, async () => {
    let current = def.defaultValue();
    try {
      const raw = await kv.get(def.key);
      if (raw !== null) current = def.validate(JSON.parse(raw)) ?? def.defaultValue();
    } catch {
      // Missing, corrupt, or unreadable records have the same default as loadRecord.
    }
    const next = update(current);
    try {
      await kv.set(def.key, JSON.stringify(next));
    } catch {
      // The caller can still use the change when this device cannot save it.
    }
    return next;
  });
}

export async function removeRecord(key: string, kv: KVStore = preferencesKV): Promise<void> {
  noteRemoval(key);
  await enqueue(key, () => kv.remove(key));
}

/**
 * The stored text for one key, exactly as it sits in the store — or null when
 * nothing is saved, the store could not be read, or the key was removed.
 *
 * Every other reader here goes through a `SchemaDef`, which is what a game
 * wants: a typed record, or the default. Backup wants the opposite (issue
 * #160). Export copies what is on the device without the shell knowing any
 * game's shape, and restore has to put back the exact text a snapshot held —
 * a value re-serialised through some other schema would be a different
 * record. Both go through `enqueue`, so a save still in flight cannot land on
 * top of a restore the way it once landed on top of "Reset Local Data".
 */
/**
 * `loadRaw`, in the key's queue, but a failed read rejects instead of answering "nothing
 * stored": for a caller that must not mistake one for the other (backup/restore.ts).
 * Pass a store that reports its failures (`preferencesKVWithReadStatus`).
 */
export function loadRawOrThrow(key: string, kv: KVStore): Promise<string | null> {
  return enqueue(key, () => kv.get(key));
}

export async function loadRaw(key: string, kv: KVStore = preferencesKV): Promise<string | null> {
  try {
    return await enqueue(key, () => kv.get(key));
  } catch {
    return null;
  }
}

/**
 * Writes `value` verbatim, or removes the key when it is null.
 *
 * Never throws and never reports: `preferencesKV` swallows its own failures,
 * so "the write did not happen" is invisible from here. That is exactly why
 * restore reads every key back afterwards instead of trusting this
 * (backup/restore.ts) — a silent failure has to be caught by looking, not by
 * being told.
 */
export async function saveRaw(
  key: string,
  value: string | null,
  kv: KVStore = preferencesKV,
): Promise<void> {
  // A full replacement invalidates outstanding credential work too: restoring
  // another Club profile must not leave the previous online account active.
  noteRemoval(key);
  await enqueue(key, async () => {
    try {
      if (value === null) await kv.remove(key);
      else await kv.set(key, value);
    } catch {
      // See above: the caller verifies by reading, not by catching.
    }
  });
}

/**
 * Settings画面の「ローカルデータ削除」。The shell collects the shared keys and
 * every registered game's keys — storage itself does not know the games.
 *
 * Each removal joins its key's queue rather than jumping it, so a save already
 * in flight cannot outlive the delete (see `lastOp`).
 */
export async function clearLocalData(
  keys: readonly string[],
  kv: KVStore = preferencesKV,
): Promise<void> {
  for (const key of keys) noteRemoval(key);
  await Promise.all(keys.map((key) => enqueue(key, () => kv.remove(key))));
}
