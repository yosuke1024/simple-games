import { Capacitor, registerPlugin } from '@capacitor/core';
import type { GameId } from './registry';

/** Only games with a phone-landscape layout opt into native rotation. */
export const LANDSCAPE_GAME_IDS: readonly GameId[] = [
  'crazy-eights',
  'durak',
  'spades',
  'texas-holdem',
  'blackjack',
  'indian-rummy',
  'maze-escape',
];

export function supportsLandscape(gameId: GameId | null): boolean {
  return gameId !== null && LANDSCAPE_GAME_IDS.includes(gameId);
}

export const GameOrientation = registerPlugin<{
  setLandscapeAllowed(options: { allowed: boolean }): Promise<void>;
}>('GameOrientation');

// Preserve navigation order even if a native bridge call takes longer than a frame.
let pending = Promise.resolve();
export function applyGameOrientation(gameId: GameId | null): Promise<void> {
  if (!Capacitor.isNativePlatform()) return Promise.resolve();
  const allowed = supportsLandscape(gameId);
  pending = pending
    .then(() => GameOrientation.setLandscapeAllowed({ allowed }))
    .catch(() => undefined);
  return pending;
}
