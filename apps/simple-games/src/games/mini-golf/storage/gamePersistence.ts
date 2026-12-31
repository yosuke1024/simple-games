import { nextHole } from '../game/round';
import { preferencesKV, type KVStore } from '../../../storage/kv';
import { loadRecord, removeRecord, saveRecord } from '../../../storage/repo';
import type { Session } from '../game';
import { gameSchema, dailyGameSchema, restore, toPersisted } from './schemas';

export interface SavedGames {
  level: Session | null;
  daily: Session | null;
}
export function todayKey(date = new Date()) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}
export async function loadSavedGames(kv: KVStore = preferencesKV, today = todayKey()) {
  const [level, daily] = await Promise.all([
    loadRecord(gameSchema, kv),
    loadRecord(dailyGameSchema, kv),
  ]);
  if (daily && daily.dailyDate !== today) await removeRecord(dailyGameSchema.key, kv);
  const sessions: SavedGames = {
    level: restore(level),
    daily: daily?.dailyDate === today ? restore(daily) : null,
  };
  const latest: keyof SavedGames | null =
    sessions.daily && (!level || daily!.savedAt > level.savedAt)
      ? 'daily'
      : sessions.level
        ? 'level'
        : null;
  return { sessions, latest };
}

export async function saveGame(s: Session, kv: KVStore = preferencesKV) {
  if (s.mode === 'practice') return;
  // Persist the following tee at cup-in, even during the ball animation.
  s = nextHole(s) ?? s;
  const schema = s.mode === 'daily' ? dailyGameSchema : gameSchema;
  if (s.status !== 'playing') await removeRecord(schema.key, kv);
  else await saveRecord(schema, toPersisted(s, Date.now()), kv);
}
