import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

/** A later .ht-card once overrode the trick's absolute positioning. The
 * third card could cover the only legal button, making a hand unplayable. */
it('keeps all four played cards in the trick and the lifted card below the following row', () => {
  const css = document.createElement('style');
  css.textContent = readFileSync(resolve('src/games/hearts/ui/hearts.css'), 'utf8');
  const table = document.createElement('div');
  table.className = 'ht-trick';
  const card = document.createElement('div');
  table.append(card);
  document.head.append(css);
  document.body.append(table);
  try {
    expect(getComputedStyle(table).position).toBe('relative');
    for (const side of ['west', 'north', 'east', 'south']) {
      card.className = 'ht-card ht-card-red ht-trick-card ht-at-' + side;
      expect(getComputedStyle(card).position).toBe('absolute');
      expect(getComputedStyle(card).pointerEvents).toBe('none');
    }
    card.className = 'ht-card ht-hand-card ht-lifted';
    expect(['auto', '', '0']).toContain(getComputedStyle(card).zIndex);
  } finally {
    css.remove();
    table.remove();
  }
});
