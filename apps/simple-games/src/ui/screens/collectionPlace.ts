import { findAvailableGame } from '../../app/gameChannel';
import type { GameId } from '../../app/registry';
import { returnPosition } from '../returnPosition';

type Door = 'club' | 'join' | 'records' | 'play' | 'nearby';
type Joined = readonly { endpoint: string }[];

/**
 * A single return address for this mounted shell. Never store a DOM node,
 * a search string or anything in the URL or the player's records.
 */
export type CollectionPlace =
  | { kind: 'settings' | 'search' }
  | { kind: 'scroll'; y: number }
  | { kind: 'door'; door: Door; endpoint?: string; top: number; atStart: boolean }
  | {
      kind: 'tile';
      gameId: GameId;
      shelf: '.game-favorites' | '.game-recent' | '.game-sections';
      top: number;
      atStart: boolean;
    };

// Resolve the current row each time. Clubs can be joined, renamed, reordered
// or left while away. No endpoints in the DOM, selectors or storage.
function findDoor(door: Door, joined: Joined, endpoint?: string): HTMLElement | null {
  const index = endpoint ? joined.findIndex((club) => club.endpoint === endpoint) : 0;
  const rows = document.querySelectorAll<HTMLElement>(`[data-home-door="${door}"]`);
  return rows[index] ?? null;
}

export function placeAtDoor(
  door: Door,
  joined: Joined = [],
  endpoint?: string,
): CollectionPlace | null {
  const target = findDoor(door, joined, endpoint);
  if (!target) return null;
  return {
    kind: 'door',
    door,
    endpoint,
    top: target.getBoundingClientRect().top,
    atStart: window.scrollY <= 0,
  };
}

export function tilePlace(gameId: GameId, button: HTMLElement): CollectionPlace {
  const shelf = button.closest('.game-favorites')
    ? '.game-favorites'
    : button.closest('.game-recent')
      ? '.game-recent'
      : '.game-sections';
  return {
    kind: 'tile',
    gameId,
    shelf,
    top: button.getBoundingClientRect().top,
    atStart: window.scrollY <= 0,
  };
}

/** A visible copy wins. A folded shelf keeps its toggle, not 20 hidden illustrations. */
export function doorTo(gameId: GameId): HTMLElement | null {
  const button = document.querySelector<HTMLElement>(`[data-game-id="${gameId}"]`);
  if (button) return button;
  const game = findAvailableGame(gameId);
  if (!game) return null;
  return document.querySelector<HTMLElement>(`[aria-controls="category-${game.category}-games"]`);
}

export function restoreCollectionPlace(
  place: CollectionPlace,
  search: HTMLElement | null,
  settings: HTMLElement | null,
  joined: Joined = [],
): void {
  let target: HTMLElement | null = null;
  let y = 0;
  if (place.kind === 'tile') {
    // A new recent row or favourite can move the entire category grid. Reuse
    // the same copy, even when there is now another one closer to the top.
    target =
      document.querySelector<HTMLElement>(`${place.shelf} [data-game-id="${place.gameId}"]`) ??
      doorTo(place.gameId);
    if (target) y = returnPosition(target, place);
  } else if (place.kind === 'door') {
    target = findDoor(place.door, joined, place.endpoint);
    if (place.door !== 'nearby' && (!target || target.closest('[hidden]'))) {
      target =
        document.querySelector<HTMLElement>('[aria-controls="home-club-doors"]') ??
        findDoor('club', joined);
    }
    if (target) y = returnPosition(target, place);
  } else if (place.kind === 'scroll') {
    y = place.y;
  } else {
    target = place.kind === 'settings' ? settings : search;
  }
  target?.focus({ preventScroll: true });
  if (window.scrollY !== y) window.scrollTo(0, y);
}
