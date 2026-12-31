import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../../state/SettingsContext';
import { settingsSchema } from '../../storage/schemas';
import { dismissActiveDialog } from '../useDialogDismiss';
import { useResultFocus } from '../useResultFocus';
import { MatchReviewAction } from './MatchReviewAction';

function Result({ first, total, rematch }: { first: number; total: number; rematch: () => void }) {
  const card = useResultFocus(true);
  return (
    <div className="overlay overlay-result">
      <div ref={card} role="alertdialog" aria-label="Result" aria-modal="true">
        <button type="button" data-result-focus onClick={rematch}>
          New game
        </button>
        <MatchReviewAction
          first={first}
          total={total}
          renderPosition={(ply) => ({
            board: (
              <button type="button" disabled>
                Board {ply}
              </button>
            ),
            description: 'Move ' + ply,
          })}
        />
      </div>
    </div>
  );
}

function setup(first = 0, total = 6) {
  const user = userEvent.setup();
  const rematch = vi.fn();
  const view = render(
    <StrictMode>
      <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
        <Result first={first} total={total} rematch={rematch} />
      </SettingsProvider>
    </StrictMode>,
  );
  return { user, rematch, view };
}

afterEach(cleanup);

describe('reviewing a finished CPU match', () => {
  it('seeks without moving the live game and returns to the same result and trigger', async () => {
    const { user, rematch } = setup();
    const result = screen.getByRole('alertdialog');
    const trigger = screen.getByRole('button', { name: 'Review game' });
    expect(screen.getByRole('button', { name: 'New game' })).toHaveFocus();
    await user.click(trigger);
    const dialog = screen.getByRole('dialog');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(result.closest('[inert]')).not.toBeNull();
    const range = within(dialog).getByRole('slider');
    expect(range).toHaveFocus();
    expect(range).toHaveValue('6');
    expect(within(dialog).getByText('Board 6')).toBeDisabled();
    await user.keyboard('{ArrowLeft}');
    expect(within(dialog).getByText('Board 5')).toBeInTheDocument();
    await user.keyboard('{Home}{ArrowLeft}');
    expect(range).toHaveValue('0');
    expect(screen.getByText('Starting position')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Next move' }));
    expect(range).toHaveValue('1');
    await user.click(screen.getByRole('button', { name: 'Final position' }));
    expect(range).toHaveValue('6');
    await user.keyboard('{ArrowRight}');
    expect(range).toHaveValue('6');
    await user.click(screen.getByRole('button', { name: 'Previous move' }));
    expect(range).toHaveValue('5');
    fireEvent.change(range, { target: { value: '3' } });
    expect(screen.getByText('Board 3')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('alertdialog')).toBe(result);
    expect(trigger).toHaveFocus();
    expect(rematch).not.toHaveBeenCalled();
    await user.click(trigger);
    expect(screen.getByRole('slider')).toHaveValue('6');
    await user.click(screen.getByRole('button', { name: 'Back to result' }));
    expect(trigger).toHaveFocus();
    await user.click(screen.getByRole('button', { name: 'New game' }));
    expect(rematch).toHaveBeenCalledTimes(1);
  });

  it('does not invent missing moves and lets Android Back close just the review', async () => {
    const { user, view } = setup(4);
    const trigger = screen.getByRole('button', { name: 'Review game' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'First position' }));
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('slider')).toHaveValue('4');
    expect(screen.getByText('Position at resume')).toBeInTheDocument();
    await user.tab({ shift: true });
    expect(screen.getByRole('slider')).toHaveFocus();
    await user.tab({ shift: true });
    await user.tab({ shift: true });
    // jsdom groups :enabled selector results by tag. Assert containment
    // here, while the browser exercise checks the exact wraparound order.
    expect(screen.getByRole('dialog')).toContainElement(document.activeElement as HTMLElement);
    act(() => {
      expect(dismissActiveDialog()).toBe(true);
    });
    expect(trigger).toHaveFocus();
    expect(dismissActiveDialog()).toBe(false);
    await user.click(trigger);
    view.unmount();
    expect(dismissActiveDialog()).toBe(false);
    expect(document.querySelector('.match-review')).toBeNull();
  });

  it('offers no review without a recorded move', () => {
    setup(0, 0);
    expect(screen.queryByRole('button', { name: 'Review game' })).toBeNull();
  });
});
