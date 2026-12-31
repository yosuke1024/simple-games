/** Stable, game-owned storage keys. Registry imports this leaf synchronously. */
export const KO_STORAGE_KEYS = {
  game: 'ko.saveGame',
  prefs: 'ko.prefs',
  stats: 'ko.stats',
  flags: 'ko.flags',
} as const;
