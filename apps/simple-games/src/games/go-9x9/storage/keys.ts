/** Stable, game-owned storage keys. Registry imports this leaf synchronously. */
export const G9_STORAGE_KEYS = {
  game: 'g9.saveGame',
  prefs: 'g9.prefs',
  stats: 'g9.stats',
  flags: 'g9.flags',
} as const;
