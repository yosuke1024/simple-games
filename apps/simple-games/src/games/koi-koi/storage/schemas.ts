import type { SchemaDef } from '../../../storage/schemas';
import { isRecord, asInt } from '../../../storage/validate';
import { play, type Config, start, type Session } from '../game';
import { KO_STORAGE_KEYS as keys } from './keys';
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
export const defaultConfig: Config = { rounds: 3 };
function configFrom(v: unknown): Config | null {
  if (!isRecord(v)) return null;
  const { rounds } = v;
  return rounds === 3 || rounds === 6 || rounds === 12 ? { rounds } : null;
}
export interface Prefs {
  schemaVersion: 1;
  config: Config;
}
export const prefsSchema: SchemaDef<Prefs> = {
  key: keys.prefs,
  version: 1,
  defaultValue: () => ({ schemaVersion: 1, config: defaultConfig }),
  validate: (raw) => {
    if (!isRecord(raw) || raw.schemaVersion !== 1) return null;
    const config = configFrom(raw.config);
    return config ? { schemaVersion: 1, config } : null;
  },
};
export interface Stats {
  schemaVersion: 1;
  won: number;
  lost: number;
  draw: number;
  totalPlaySeconds: number;
}
export const statsSchema: SchemaDef<Stats> = {
  key: keys.stats,
  version: 1,
  defaultValue: () => ({ schemaVersion: 1, won: 0, lost: 0, draw: 0, totalPlaySeconds: 0 }),
  validate: (raw) => {
    if (!isRecord(raw) || raw.schemaVersion !== 1) return null;
    const won = asInt(raw.won, 0, 1e9),
      lost = asInt(raw.lost, 0, 1e9),
      draw = asInt(raw.draw, 0, 1e9);
    const totalPlaySeconds = asInt(raw.totalPlaySeconds, 0, 1e12);
    if (won === null || lost === null || draw === null || totalPlaySeconds === null) return null;
    return { schemaVersion: 1, won, lost, draw, totalPlaySeconds };
  },
};
export function toPersisted(s: Session, savedAt: number) {
  return {
    schemaVersion: 1 as const,
    savedAt,
    elapsedSeconds: s.elapsedSeconds,
    config: s.config,
    seed: s.seed,
    actions: s.actions,
  };
}
export type PersistedGame = ReturnType<typeof toPersisted>;

/** Recreate from the initial deal or position, never trusting cached board
 * contents or the outcome. No CPU decision is recomputed on restore. */
export function restore(raw: unknown): Session | null {
  if (
    !isRecord(raw) ||
    raw.schemaVersion !== 1 ||
    asInt(raw.savedAt, 0, Number.MAX_SAFE_INTEGER) === null
  )
    return null;
  const elapsedSeconds = asInt(raw.elapsedSeconds, 0, 1e9);
  if (elapsedSeconds === null) return null;
  const seed = asInt(raw.seed, 0, 0xffffffff),
    config = configFrom(raw.config);
  if (!config || seed === null) return null;
  let s = start(config, seed);
  if (!Array.isArray(raw.actions) || raw.actions.length > config.rounds * 81) return null;
  for (const action of raw.actions) {
    if (asInt(action, -4, 47) === null) return null;
    const next = play(s, action);
    if (next === s || next.status !== 'playing') return null;
    s = next;
  }
  return { ...s, elapsedSeconds };
}
export const gameSchema: SchemaDef<PersistedGame | null> = {
  key: keys.game,
  version: 1,
  defaultValue: () => null,
  validate: (raw) => {
    const s = restore(raw);
    return s ? toPersisted(s, (raw as PersistedGame).savedAt) : null;
  },
};
