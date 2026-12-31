import { courses, HOLES } from '../game/round';
import type { SchemaDef } from '../../../storage/schemas';
import { isRecord, asInt, asDateString } from '../../../storage/validate';
import { LEVELS, dailyLevel, type Mode, validBall, start, type Session } from '../game';
import { MG_STORAGE_KEYS as keys } from './keys';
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
  courseBest: Record<number, number>;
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
    courseBest: {},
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
    const courseBest: Stats['courseBest'] = {};
    if (raw.courseBest !== undefined) {
      if (!isRecord(raw.courseBest)) return null;
      for (const [key, v] of Object.entries(raw.courseBest)) {
        const index = asInt(Number(key), 0, courses.length - 1);
        const strokes = asInt(v, HOLES, HOLES * 1e9);
        if (index === null || String(index) !== key || strokes === null) return null;
        courseBest[index] = strokes;
      }
      if (!Object.keys(courseBest).every((_, i) => courseBest[i] !== undefined)) return null;
    }
    return { schemaVersion: 1, completed, best, daily, totalPlaySeconds, courseBest };
  },
};
export function unlocked(stats: Stats) {
  return Math.min(Object.keys(stats.courseBest).length, courses.length - 1);
}
export function toPersisted(s: Session, savedAt: number) {
  return {
    schemaVersion: 1 as const,
    savedAt,
    elapsedSeconds: s.elapsedSeconds,
    mode: s.mode,
    ...(s.round ? { round: s.round } : {}),
    level: s.level,
    dailyDate: s.dailyDate,
    ball: s.ball,
    strokes: s.strokes,
    water: s.water,
  };
}
export type PersistedGame = ReturnType<typeof toPersisted>;

/** Restore only a resting ball on the recorded course. Each shot is atomic. */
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
  if (
    !isRecord(raw.ball) ||
    typeof raw.ball.x !== 'number' ||
    typeof raw.ball.y !== 'number' ||
    typeof raw.water !== 'boolean'
  )
    return null;
  const strokes = asInt(raw.strokes, 0, 1e9);
  if (strokes === null || (raw.water && strokes < 2)) return null;
  const initial = start(level, date);
  // V1 saves without round metadata are still resumable single holes.
  if (raw.round !== undefined) {
    if (raw.mode !== 'level' || !isRecord(raw.round)) return null;
    const index = asInt(raw.round.index, 0, courses.length - 1);
    const scores = raw.round.scores;
    if (
      index === null ||
      !Array.isArray(scores) ||
      scores.length >= HOLES ||
      courses[index]!.levels[scores.length] !== level ||
      !scores.every((n) => asInt(n, 1, 1e9) !== null)
    )
      return null;
    initial.round = { index, scores: [...scores] };
  }
  const ball = { x: raw.ball.x, y: raw.ball.y };
  if (strokes === 0 && (initial.ball.x !== ball.x || initial.ball.y !== ball.y)) return null;
  const s = { ...initial, strokes, ball, water: raw.water };
  if (!validBall(s)) return null;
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
