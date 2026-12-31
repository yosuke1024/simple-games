/** Stable, game-owned storage keys. Registry imports this leaf synchronously. */
export const MG_STORAGE_KEYS = {
  game: 'mg.saveGame',
  dailyGame: 'mg.saveDaily',
  stats: 'mg.stats',
  flags: 'mg.flags',
} as const;
