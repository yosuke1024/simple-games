import { preferencesKV, type KVStore } from '../../../storage/kv';
import { loadRecord, removeRecord, saveRecord } from '../../../storage/repo';
import type { Session } from '../game';
import { gameSchema, restore, toPersisted } from './schemas';

export async function loadSavedGame(kv: KVStore = preferencesKV) {
  return restore(await loadRecord(gameSchema, kv));
}
export async function saveGame(s: Session, kv: KVStore = preferencesKV) {
  const schema = gameSchema;
  if (s.status !== 'playing') await removeRecord(schema.key, kv);
  else await saveRecord(schema, toPersisted(s, Date.now()), kv);
}
