/** Stable, game-owned storage keys. Registry imports this leaf synchronously. */
export const SZ_STORAGE_KEYS = {
  game: 'sz.saveGame',
  dailyGame: 'sz.saveDaily',
  stats: 'sz.stats',
  flags: 'sz.flags',
} as const;
