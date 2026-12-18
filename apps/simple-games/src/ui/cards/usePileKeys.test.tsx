import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { usePileHint } from './usePileKeys';

function Table({ hint }: { hint: Parameters<typeof usePileHint>[0] }) {
  const felt = usePileHint(hint, '.marked');
  return (
    <>
      <div ref={felt} data-testid="felt">
        <div data-top-row="">
          <button className="marked">Stock</button>
        </div>
        <div data-pile="0">
          <button className="marked">Target</button>
        </div>
        <div data-pile="4">
          <button className="marked">Source</button>
        </div>
      </div>
      <button>Hint</button>
    </>
  );
}

afterEach(cleanup);
describe('hinted cards in a scrollable pile table', () => {
  it('reveals a later source before an earlier destination, preserving focus', () => {
    const { rerender } = render(<Table hint={null} />);
    const felt = screen.getByTestId('felt');
    Object.defineProperties(felt, { clientHeight: { value: 200 }, scrollHeight: { value: 620 } });
    felt.getBoundingClientRect = () => new DOMRect(0, 0, 320, 200);
    screen.getByText('Source').getBoundingClientRect = () => new DOMRect(160, 300, 40, 56);
    screen.getByText('Target').getBoundingClientRect = () => new DOMRect(0, 88, 40, 56);
    screen.getByText('Hint').focus();
    const hint = { from: { pile: 4 }, to: 0 };
    rerender(<Table hint={hint} />);
    expect(felt.scrollTop).toBe(212);
    felt.scrollTop = 180;
    rerender(<Table hint={hint} />);
    expect(felt.scrollTop).toBe(180);
    screen.getByText('Stock').getBoundingClientRect = () => new DOMRect(0, -124, 40, 56);
    rerender(<Table hint={{}} />);
    expect(felt.scrollTop).toBe(0);
    expect(screen.getByText('Hint')).toHaveFocus();
  });
  it('keeps both cards in view when the run and its target fit', () => {
    const { rerender } = render(<Table hint={null} />);
    const felt = screen.getByTestId('felt');
    Object.defineProperties(felt, { clientHeight: { value: 200 }, scrollHeight: { value: 410 } });
    felt.getBoundingClientRect = () => new DOMRect(0, 0, 320, 200);
    screen.getByText('Source').getBoundingClientRect = () => new DOMRect(160, 100, 40, 56);
    screen.getByText('Target').getBoundingClientRect = () => new DOMRect(0, 240, 40, 56);
    rerender(<Table hint={{ from: { pile: 4 }, to: 0 }} />);
    expect(felt.scrollTop).toBe(100);
  });
});
