import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from 'react';
import { isUndoKey } from '../useGameKeys';
import { useBoardReveal } from '../useBoardReveal';

/** Reveal the start of a hinted run, even if its destination occurs
 * first in document order. Keep both ends visible when they fit. */
export function usePileHint(
  hint: { readonly from?: { readonly pile: number }; readonly to?: number } | null,
  mark: string,
) {
  const spot = (pile?: number) =>
    (pile === undefined ? '[data-top-row]' : `[data-pile="${pile}"]`) + ' ' + mark;
  return useBoardReveal(hint, spot(hint?.from?.pile), spot(hint?.to));
}

const buttons = (column: Element) =>
  Array.from(column.querySelectorAll<HTMLButtonElement>('button:enabled'));
const isButton = (item: Element): item is HTMLButtonElement =>
  item instanceof HTMLButtonElement && !item.disabled;

function nearest(top: Element[], index: number) {
  // Gaps in the top row (waste, finished runs) have no activation.
  for (let distance = 0; distance <= Math.max(index, top.length); distance++) {
    const left = top[index - distance];
    if (left && isButton(left)) return left;
    const right = top[index + distance];
    if (right && isButton(right)) return right;
  }
  return undefined;
}

/**
 * Read only buttons already on the table. Left/right keep the distance from
 * the exposed end so a one-card move across uneven piles takes one key per
 * column. Down from the top row lands on that end. Home/End reach both ends.
 * Tab and native button activation keep working, including switch access.
 */
export function usePileKeys(ref: RefObject<HTMLDivElement | null>, board: object) {
  const intent = useRef<{
    board: object;
    from: HTMLButtonElement;
    pile: Element | null;
    slot: number;
  } | null>(null);

  // Enter/Space can replace the focused slot or cover it with a new card.
  // Keep the cursor on that spot, never taking focus from a dialog or tap.
  useLayoutEffect(() => {
    const move = intent.current;
    intent.current = null;
    const root = ref.current;
    if (!move || move.board === board || !root || root.closest('[inert]')) return;
    if (
      document.activeElement !== move.from &&
      (move.from.isConnected || document.activeElement !== document.body)
    )
      return;
    if (move.pile) {
      const column = buttons(move.pile);
      column[column.length - 1]?.focus();
    } else {
      const row = root.querySelector('[data-top-row]');
      if (row) nearest(Array.from(row.children), move.slot)?.focus();
    }
  });

  return (event: KeyboardEvent<HTMLDivElement>) => {
    const { key, currentTarget, target } = event;
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      !(target instanceof HTMLButtonElement) ||
      target !== document.activeElement ||
      currentTarget.closest('[inert]')
    )
      return;
    const undo = isUndoKey(event.nativeEvent);
    if (!undo && (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)) return;
    const activate = undo || key === 'Enter' || key === ' ';
    if (
      !activate &&
      !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)
    )
      return;

    const top = currentTarget.querySelector('[data-top-row]');
    if (!top) return;
    const row = Array.from(top.children);
    const pile = target.closest('[data-pile]');
    const slot = row.indexOf(target);
    if (!pile && slot < 0) return;
    if (activate) {
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      intent.current = { board, from: target, pile, slot };
      return;
    }
    event.preventDefault();
    const piles = Array.from(currentTarget.querySelectorAll('[data-pile]'));
    const column = pile ? buttons(pile) : row.filter(isButton);
    const index = column.indexOf(target);
    if (key === 'Home' || key === 'End') {
      column[key === 'Home' ? 0 : column.length - 1]?.focus();
    } else if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const step = key === 'ArrowLeft' ? -1 : 1;
      if (pile) {
        const adjacent = piles[(piles.indexOf(pile) + step + piles.length) % piles.length]!;
        const cards = buttons(adjacent);
        cards[Math.max(0, cards.length - (column.length - index))]?.focus();
      } else {
        column[(index + step + column.length) % column.length]?.focus();
      }
    } else if (pile) {
      if (key === 'ArrowUp' && index === 0) nearest(row, piles.indexOf(pile))?.focus();
      else column[index + (key === 'ArrowUp' ? -1 : 1)]?.focus();
    } else if (key === 'ArrowDown' && piles[slot]) {
      const cards = buttons(piles[slot]);
      cards[cards.length - 1]?.focus();
    }
  };
}
