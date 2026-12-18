import { createContext, type RefObject } from 'react';

/** Kept by the mounted game, never by the cached import or a saved record. */
export interface GameMenuPlace {
  link: number;
  top: number;
  atStart: boolean;
}

export const GameMenuPlaceContext = createContext<RefObject<GameMenuPlace | null> | null>(null);
