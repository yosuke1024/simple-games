import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SettingsProvider } from '../state/SettingsContext';
import { settingsSchema } from '../storage/schemas';
import { OnlineSessionReturn } from './OnlineSessionReturn';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('budgets the retained room once, keeps focus on arrival and releases the inset on return', () => {
  let height = 68.5;
  let resize: () => void = () => {};
  const observe = vi.fn();
  const disconnect = vi.fn();
  const onReturn = vi.fn();
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe = observe;
      disconnect = disconnect;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(
    () => new DOMRect(0, 0, 320, height),
  );
  const renderRoom = (status: 'waiting' | 'arrived' | 'closed') => (
    <SettingsProvider initialSettings={{ ...settingsSchema.defaultValue(), language: 'en' }}>
      <div data-testid="shell">
        {status !== 'closed' && (
          <OnlineSessionReturn
            clubName="Test Club"
            gameTitle="Yacht"
            needsAttention={status === 'arrived'}
            onReturn={onReturn}
          />
        )}
        <button>Next move</button>
      </div>
    </SettingsProvider>
  );
  const { rerender } = render(renderRoom('waiting'));
  const inset = () => screen.getByTestId('shell').style.getPropertyValue('--sg-play-top');
  const row = screen.getByRole('button', { name: /Test Club.*Yacht.*Return to the game room/ });
  expect(row).not.toHaveAccessibleName(/player joined/);
  expect(observe).toHaveBeenCalledWith(screen.getByRole('status'));
  expect(inset()).toBe('69px');
  const move = screen.getByRole('button', { name: 'Next move' });
  move.focus();
  rerender(renderRoom('arrived'));
  expect(screen.getByRole('button', { name: /A player joined/ })).toBe(row);
  expect(row).not.toHaveAccessibleName(/Return to the game room/);
  expect(move).toHaveFocus();
  expect(observe).toHaveBeenCalledTimes(1);
  height = 53;
  resize();
  expect(inset()).toBe('53px');
  fireEvent.click(row);
  expect(onReturn).toHaveBeenCalledTimes(1);
  rerender(renderRoom('closed'));
  expect(disconnect).toHaveBeenCalledTimes(1);
  expect(inset()).toBe('');
});
