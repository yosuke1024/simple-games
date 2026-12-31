/** Stable, game-owned storage keys. Registry imports this leaf synchronously. */
export const SH_STORAGE_KEYS = {
  game: 'sh.saveGame',
  prefs: 'sh.prefs',
  stats: 'sh.stats',
  flags: 'sh.flags',
} as const;
