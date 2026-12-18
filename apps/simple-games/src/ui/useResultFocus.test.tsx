import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissActiveDialog } from './useDialogDismiss';
import { useResultFocus } from './useResultFocus';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function Card({
  onDismiss,
  inline,
  onNext,
}: {
  onDismiss?: () => void;
  inline?: boolean;
  onNext?: () => void;
}) {
  const card = useResultFocus(!inline, onDismiss);
  return (
    <div className="overlay overlay-result">
      <div
        className="dialog result"
        ref={card}
        aria-label="Round 2"
        role={inline ? 'region' : 'alertdialog'}
        aria-modal={inline ? undefined : true}
      >
        <h2 className="dialog-title">Round 2</h2>
        <p>32 to 18</p>
        <button disabled>Previous</button>
        <button data-result-focus onClick={onNext}>
          Continue
        </button>
        <button>Home</button>
      </div>
    </div>
  );
}

describe('useResultFocus', () => {
  it('keeps the preferred action and existing handlers, ignores a held Enter or Space', async () => {
    const user = userEvent.setup();
    const next = vi.fn();
    render(<Card onNext={next} />);
    const first = screen.getByRole('button', { name: 'Continue' });
    expect(screen.getByRole('alertdialog', { name: 'Round 2' })).toHaveAttribute(
      'aria-modal',
      'true',
    );
    expect(first).toHaveFocus();
    expect(fireEvent.keyDown(first, { key: 'Enter', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(first, { key: ' ', repeat: true })).toBe(false);
    expect(fireEvent.keyDown(first, { key: 'ArrowDown', repeat: true })).toBe(true);
    expect(next).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(next).toHaveBeenCalledTimes(1);
    expect(dismissActiveDialog()).toBe(false);
  });

  it('starts above an offscreen action and keeps Tab in the card without resetting on rerender', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return new DOMRect(0, 0, 300, this.tagName === 'BUTTON' ? 452 : 268);
    });
    const view = render(<Card />);
    expect(screen.getByRole('heading')).toHaveFocus();
    const first = screen.getByRole('button', { name: 'Continue' });
    const last = screen.getByRole('button', { name: 'Home' });
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
    await user.tab();
    expect(first).toHaveFocus();
    view.rerender(<Card />);
    expect(first).toHaveFocus();
    await user.tab();
    expect(last).toHaveFocus();
    await user.tab();
    expect(first).toHaveFocus();
    await user.tab({ shift: true });
    expect(last).toHaveFocus();
  });

  it('only handles dismissal when the game supplies one, including hardware Back', () => {
    const cancel = vi.fn();
    const view = render(<Card onDismiss={cancel} />);
    fireEvent.keyDown(window, { key: 'Escape', isComposing: true });
    expect(cancel).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(dismissActiveDialog()).toBe(true);
    expect(cancel).toHaveBeenCalledTimes(2);
    view.unmount();
    expect(dismissActiveDialog()).toBe(false);
  });

  it('leaves inline settlements in the normal reading and tab order', async () => {
    const user = userEvent.setup();
    const cancel = vi.fn();
    render(
      <>
        <button autoFocus>Room</button>
        <Card inline onDismiss={cancel} />
        <button>Leave</button>
      </>,
    );
    expect(screen.getByRole('region', { name: 'Round 2' })).not.toHaveAttribute('aria-modal');
    expect(screen.getByRole('button', { name: 'Room' })).toHaveFocus();
    expect(dismissActiveDialog()).toBe(false);
    await user.tab();
    expect(screen.getByRole('button', { name: 'Continue' })).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Leave' })).toHaveFocus();
  });
});
