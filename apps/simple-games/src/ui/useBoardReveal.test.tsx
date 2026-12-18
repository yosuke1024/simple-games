import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { revealWithin, useBoardReveal } from './useBoardReveal';

function Board({ marker }: { marker: number | null }) {
  const view = useBoardReveal(marker, '.marked');
  return (
    <>
      <div ref={view} data-testid="view">
        <button className="marked">Square</button>
      </div>
      <button>Hint</button>
    </>
  );
}

afterEach(cleanup);

function setup() {
  const { rerender } = render(<Board marker={null} />);
  const view = screen.getByTestId('view');
  const square = screen.getByText('Square');
  Object.defineProperties(view, {
    clientWidth: { value: 200 },
    scrollWidth: { value: 340 },
    clientHeight: { value: 300 },
    scrollHeight: { value: 480 },
  });
  view.getBoundingClientRect = () => new DOMRect(10, 50, 200, 300);
  screen.getByText('Hint').focus();
  return { view, square, mark: (marker: number | null) => rerender(<Board marker={marker} />) };
}

describe('revealing marks inside a scrollable board', () => {
  it('fits both ends of a pair, or favours the requested end of a long connection', () => {
    const { view, square } = setup();
    const second = document.createElement('button');
    square.getBoundingClientRect = () => new DOMRect(35, 110, 30, 30);
    second.getBoundingClientRect = () => new DOMRect(195, 372, 30, 30);
    revealWithin(view, square, second);
    expect(view.scrollTop).toBe(60);
    expect(view.scrollLeft).toBe(25);
    view.scrollTop = 0;
    second.getBoundingClientRect = () => new DOMRect(195, 450, 30, 30);
    revealWithin(view, square, second);
    expect(view.scrollTop).toBe(0);
    revealWithin(view, second, square);
    expect(view.scrollTop).toBe(160);
    expect(screen.getByText('Hint')).toHaveFocus();
  });

  it('shows a cut off square with a row of context and leaves focus on Hint', () => {
    const { view, square, mark } = setup();
    square.getBoundingClientRect = () => new DOMRect(205, 400, 20, 20);
    mark(0);
    expect(view.scrollLeft).toBe(35);
    expect(view.scrollTop).toBe(90);
    expect(screen.getByText('Hint')).toHaveFocus();
    square.getBoundingClientRect = () => new DOMRect(-2, 40, 20, 20);
    mark(1);
    expect(view.scrollLeft).toBe(3);
    expect(view.scrollTop).toBe(60);
  });

  it('does not move for visible marks or undo manual scrolling on rerender', () => {
    const { view, square, mark } = setup();
    const measure = vi.fn(() => new DOMRect(130, 300, 20, 20));
    square.getBoundingClientRect = measure;
    mark(0);
    expect(view.scrollTop).toBe(0);
    view.scrollTop = 150;
    mark(0);
    mark(null);
    expect(measure).toHaveBeenCalledOnce();
    expect(view.scrollTop).toBe(150);
  });

  it('keeps a large cell clear of the opposite edge when showing a neighbour', () => {
    const { view, square, mark } = setup();
    square.getBoundingClientRect = () => new DOMRect(225, 420, 150, 200);
    mark(0);
    expect(view.scrollLeft).toBe(215);
    expect(view.scrollTop).toBe(370);
  });
});
