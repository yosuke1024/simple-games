import { cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { moveCardFocus } from './moveCardFocus';

afterEach(cleanup);

function hand(count: number, columns: number, disabled: number[] = []) {
  const { container } = render(
    <div onKeyDown={moveCardFocus}>
      {Array.from({ length: count }, (_, i) => (
        <button type="button" key={i} disabled={disabled.includes(i)}>
          {i + 1}
        </button>
      ))}
    </div>,
  );
  const cards = Array.from(container.querySelectorAll('button'));
  function layout(width: number) {
    cards.forEach((card, index) => {
      Object.defineProperties(card, {
        offsetLeft: { configurable: true, value: (index % width) * 50 },
        offsetTop: { configurable: true, value: Math.floor(index / width) * 70 },
      });
    });
  }
  layout(columns);
  return { cards, layout };
}

function press(key: string) {
  const active = document.activeElement!;
  expect(fireEvent.keyDown(active, { key })).toBe(false);
}

describe('arrow navigation follows the visible cards', () => {
  it('uses the current row width after rotation, with no resize listener', () => {
    const { cards, layout } = hand(14, 6);
    cards[1]!.focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(cards[7]);
    press('ArrowDown');
    expect(document.activeElement).toBe(cards[13]);
    press('ArrowDown');
    expect(document.activeElement).toBe(cards[1]);
    layout(7);
    press('ArrowDown');
    expect(document.activeElement).toBe(cards[8]);
    press('ArrowUp');
    expect(document.activeElement).toBe(cards[1]);
  });

  it('skips disabled rows and stops at the nearest playable column of a short row', () => {
    const { cards } = hand(15, 6, [0, 1, 6, 7, 8, 9, 10, 11, 13]);
    cards[5]!.focus();
    press('ArrowDown');
    expect(document.activeElement).toBe(cards[14]);
    press('ArrowUp');
    expect(document.activeElement).toBe(cards[2]);
    press('ArrowLeft');
    expect(document.activeElement).toBe(cards[14]);
    press('ArrowRight');
    expect(document.activeElement).toBe(cards[2]);
  });

  it('keeps the only row still and preserves modified keys and the ends', () => {
    const { cards } = hand(5, 5, [0, 4]);
    cards[2]!.focus();
    press('ArrowUp');
    expect(document.activeElement).toBe(cards[2]);
    expect(fireEvent.keyDown(cards[2]!, { key: 'End', ctrlKey: true })).toBe(true);
    expect(document.activeElement).toBe(cards[2]);
    press('End');
    expect(document.activeElement).toBe(cards[3]);
    press('Home');
    expect(document.activeElement).toBe(cards[1]);
  });
});
