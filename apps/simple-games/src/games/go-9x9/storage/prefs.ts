import { loadRecord } from '@/storage/repo';
import type { SchemaDef } from '@/storage/schemas';
import { isRecord } from '@/storage/validate';
import type { Config } from '../game/session';
import { G9_STORAGE_KEYS as keys } from './keys';

export const defaultConfig: Config = { side: 1, difficulty: 'normal' };
export function configFrom(v: unknown): Config | null {
  if (!isRecord(v)) return null;
  const { side, difficulty } = v;
  if (
    (side !== 1 && side !== -1) ||
    (difficulty !== 'easy' && difficulty !== 'normal' && difficulty !== 'hard')
  )
    return null;
  return { side, difficulty };
}
export interface Prefs {
  schemaVersion: 1;
  config: Config;
  showTerritory: boolean;
}
export const prefsSchema: SchemaDef<Prefs> = {
  key: keys.prefs,
  version: 1,
  defaultValue: () => ({ schemaVersion: 1, config: defaultConfig, showTerritory: true }),
  validate: (raw) => {
    if (!isRecord(raw) || raw.schemaVersion !== 1) return null;
    const config = configFrom(raw.config);
    // v1 records from before the display option keep their existing configuration.
    return config ? { schemaVersion: 1, config, showTerritory: raw.showTerritory !== false } : null;
  },
};

export async function loadBoardHints() {
  return (await loadRecord(prefsSchema)).showTerritory;
}
