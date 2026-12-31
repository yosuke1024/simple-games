import type { SchemaDef } from '../../../storage/schemas';
import { isRecord, asInt, asDateString } from '../../../storage/validate';
import { LEVELS, dailyLevel, type Mode, removePair, start, type Session } from '../game';
import { SZ_STORAGE_KEYS as keys } from './keys';
export interface Flags {
  schemaVersion: 1;
  tutorialCompleted: boolean;
}
export const flagsSchema: SchemaDef<Flags> = {
  key: keys.flags,
  version: 1,
  defaultValue: () => ({ schemaVersion: 1, tutorialCompleted: false }),
  validate: (raw) =>
    isRecord(raw) && raw.schemaVersion === 1 && typeof raw.tutorialCompleted === 'boolean'
      ? { schemaVersion: 1, tutorialCompleted: raw.tutorialCompleted }
      : null,
};
export interface Stats {
  schemaVersion: 1;
  completed: number;
  best: Record<number, number>;
  daily: Record<string, number>;
  totalPlaySeconds: number;
}
export const statsSchema: SchemaDef<Stats> = {
  key: keys.stats,
  version: 1,
  defaultValue: () => ({
    schemaVersion: 1,
    completed: 0,
    best: {},
    daily: {},
    totalPlaySeconds: 0,
  }),
  validate: (raw) => {
    if (!isRecord(raw) || raw.schemaVersion !== 1 || !isRecord(raw.best) || !isRecord(raw.daily))
      return null;
    const completed = asInt(raw.completed, 0, 1e9),
      totalPlaySeconds = asInt(raw.totalPlaySeconds, 0, 1e12);
    if (completed === null || totalPlaySeconds === null) return null;
    const best: Stats['best'] = {},
      daily: Stats['daily'] = {};
    for (const [key, v] of Object.entries(raw.best)) {
      const n = asInt(Number(key), 1, LEVELS),
        value = asInt(v, 1, 1e9);
      if (n === null || String(n) !== key || value === null) return null;
      best[n] = value;
    }
    for (const [key, v] of Object.entries(raw.daily)) {
      const value = asInt(v, 1, 1e9);
      if (!asDateString(key) || value === null) return null;
      daily[key] = value;
    }
    return { schemaVersion: 1, completed, best, daily, totalPlaySeconds };
  },
};
export function unlocked(stats: Stats) {
  let level = 1;
  while (level < LEVELS && stats.best[level]) level++;
  return level;
}
export function toPersisted(s: Session, savedAt: number) {
  return {
    schemaVersion: 1 as const,
    savedAt,
    elapsedSeconds: s.elapsedSeconds,
    mode: s.mode,
    level: s.level,
    dailyDate: s.dailyDate,
    history: s.history,
    hintsUsed: s.hintsUsed,
  };
}
export type PersistedGame = ReturnType<typeof toPersisted>;

/** Recover the original layout from its key and verify every removal. */
export function restore(raw: unknown): Session | null {
  if (
    !isRecord(raw) ||
    raw.schemaVersion !== 1 ||
    asInt(raw.savedAt, 0, Number.MAX_SAFE_INTEGER) === null
  )
    return null;
  const elapsedSeconds = asInt(raw.elapsedSeconds, 0, 1e9);
  if (elapsedSeconds === null) return null;
  const level = asInt(raw.level, 1, LEVELS);
  if (level === null || (raw.mode !== 'level' && raw.mode !== 'daily')) return null;
  const date = asDateString(raw.dailyDate);
  if (raw.mode === 'daily' ? !date || dailyLevel(date) !== level : raw.dailyDate !== null)
    return null;
  const hintsUsed = asInt(raw.hintsUsed, 0, 1e9);
  if (!Array.isArray(raw.history) || raw.history.length >= 32 || hintsUsed === null) return null;
  let s = start(level, date);
  for (const pair of raw.history) {
    if (!Array.isArray(pair) || pair.length !== 2 || pair.some((i) => asInt(i, 0, 63) === null))
      return null;
    const next = removePair(s, pair[0], pair[1]);
    if (next === s || next.status !== 'playing') return null;
    s = next;
  }
  s = { ...s, hintsUsed };
  return { ...s, elapsedSeconds };
}
function gameSlotSchema(key: string, expectedMode: Mode): SchemaDef<PersistedGame | null> {
  return {
    key,
    version: 1,
    defaultValue: () => null,
    validate: (raw) => {
      const parsed = restore(raw);
      return parsed && parsed.mode === expectedMode
        ? toPersisted(parsed, (raw as PersistedGame).savedAt)
        : null;
    },
  };
}
export const gameSchema = gameSlotSchema(keys.game, 'level');
export const dailyGameSchema = gameSlotSchema(keys.dailyGame, 'daily');
