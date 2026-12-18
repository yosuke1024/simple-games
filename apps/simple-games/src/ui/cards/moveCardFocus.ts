import type { KeyboardEvent } from 'react';

/**
 * Navigate the visible hand, including short final rows and holes left by
 * unplayable cards. Read layout only on a vertical arrow, never during deal,
 * drag or resize. offsetTop ignores a selected card's visual lift.
 */
export function moveCardFocus(event: KeyboardEvent<HTMLDivElement>) {
  const { currentTarget, key } = event;
  if (
    event.defaultPrevented ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.nativeEvent.isComposing ||
    !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)
  )
    return;

  const cards = Array.from(currentTarget.querySelectorAll<HTMLButtonElement>('button:enabled'));
  const current = cards.findIndex((card) => card === document.activeElement);
  if (current < 0) return;
  event.preventDefault();
  if (key === 'Home' || key === 'End') {
    cards[key === 'Home' ? 0 : cards.length - 1]?.focus();
    return;
  }
  const step = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    cards[(current + step + cards.length) % cards.length]?.focus();
    return;
  }

  const from = cards[current]!;
  const rows = [...new Set(cards.map((card) => card.offsetTop))].sort((a, b) => a - b);
  if (rows.length === 1) return;
  const row = rows[(rows.indexOf(from.offsetTop) + step + rows.length) % rows.length];
  const column = from.offsetLeft;
  let nearest: HTMLButtonElement | undefined;
  let distance = Infinity;
  for (const card of cards) {
    if (card.offsetTop !== row) continue;
    const delta = Math.abs(card.offsetLeft - column);
    if (delta < distance) {
      nearest = card;
      distance = delta;
    }
  }
  nearest?.focus();
}
