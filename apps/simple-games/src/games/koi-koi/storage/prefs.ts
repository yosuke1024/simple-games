import { loadRecord } from '@/storage/repo';
import type { SchemaDef } from '@/storage/schemas';
import { isRecord } from '@/storage/validate';
import type { Config } from '../game/session';
import { KO_STORAGE_KEYS as keys } from './keys';

export const defaultConfig: Config = { rounds: 3 };
export function configFrom(v: unknown): Config | null {
  if (!isRecord(v)) return null;
  const { rounds } = v;
  return rounds === 3 || rounds === 6 || rounds === 12 ? { rounds } : null;
}
export interface Prefs {
  schemaVersion: 1;
  config: Config;
  showMonthNumbers: boolean;
}
export const prefsSchema: SchemaDef<Prefs> = {
  key: keys.prefs,
  version: 1,
  defaultValue: () => ({ schemaVersion: 1, config: defaultConfig, showMonthNumbers: true }),
  validate: (raw) => {
    if (!isRecord(raw) || raw.schemaVersion !== 1) return null;
    const config = configFrom(raw.config);
    // v1 records from before the display option keep their existing configuration.
    return config
      ? { schemaVersion: 1, config, showMonthNumbers: raw.showMonthNumbers !== false }
      : null;
  },
};

export async function loadBoardHints() {
  return (await loadRecord(prefsSchema)).showMonthNumbers;
}
