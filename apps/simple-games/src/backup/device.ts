import { preferencesKV, preferencesKVWithReadStatus, type KVStore } from '../storage/kv';
import { loadRawOrThrow } from '../storage/repo';

/**
 * An unanswered read cannot stand in for an empty slot. A missing key in a
 * backup means "erase this slot" at restore time. This applies equally to
 * export, the pre-write snapshot, and checking the results of a write.
 * Join each key's ordinary queue so a pending save is included.
 */
export async function readDeviceRecords(keys: readonly string[], kv: KVStore) {
  const reader = kv === preferencesKV ? preferencesKVWithReadStatus : kv;
  const records = await Promise.all(
    keys.map(async (key) => [key, await loadRawOrThrow(key, reader)] as const),
  );
  return new Map(records);
}
