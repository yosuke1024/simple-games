import { useRef, useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { GameMenuPlaceContext, type GameMenuPlace } from '../gameMenuPlace';
import { useLevelList } from '../useLevelList';
import { GameHomeMenu } from './GameHomeMenu';
import { GameHomeHeader } from './GameHomeHeader';
import { GameSectionHeader } from './GameSectionHeader';
import { ConfirmDialog } from './ConfirmDialog';
import { StatsBody } from './StatsBody';

it('starts on the game name, keeps the first action reachable and exits once on Escape', async () => {
  const onBack = vi.fn();
  const user = userEvent.setup();
  render(
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <GameHomeHeader gameId="sudoku" onBack={onBack} />
    </SettingsProvider>,
  );
  expect(screen.getByRole('banner', { name: 'Sudoku' })).toHaveFocus();
  await user.tab();
  expect(document.activeElement).toBe(screen.getAllByRole('button')[0]);
  await user.keyboard('{Escape}');
  expect(onBack).toHaveBeenCalledTimes(1);
});

function Levels() {
  const { listRef, gridKeys } = useLevelList();
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <div ref={listRef} className="level-grid-scroll">
        <div className="level-grid" {...gridKeys}>
          {Array.from({ length: 20 }, (_, i) => (
            <button
              key={i}
              type="button"
              disabled={i >= 18}
              tabIndex={i === 17 ? 0 : -1}
              aria-current={i === 17 ? 'step' : undefined}
              onClick={() => setConfirm(true)}
            >
              Level {i + 1}
            </button>
          ))}
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        title="Replace?"
        confirmLabel="Replace"
        cancelLabel="Cancel"
        onCancel={() => setConfirm(false)}
        onConfirm={() => setConfirm(false)}
      />
    </>
  );
}

function Visit() {
  const origin = useRef<GameMenuPlace | null>(null);
  const [section, open] = useState('');
  return (
    <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
      <GameMenuPlaceContext.Provider value={origin}>
        {section ? (
          <>
            <GameSectionHeader onBack={() => open('')}>{section}</GameSectionHeader>
            {section === 'Levels' ? (
              <Levels />
            ) : (
              <StatsBody>
                <p>One</p>
              </StatsBody>
            )}
          </>
        ) : (
          <GameHomeMenu>
            <button type="button">Play</button>
            <nav className="home-chips">
              <button className="home-chip" type="button" onClick={() => open('Levels')}>
                <span>Levels</span>
              </button>
              <button className="home-chip" type="button" onClick={() => open('Stats')}>
                Stats
              </button>
            </nav>
            <div className="home-links">
              <button type="button" onClick={() => open('Rules')}>
                Rules
              </button>
            </div>
          </GameHomeMenu>
        )}
      </GameMenuPlaceContext.Provider>
    </SettingsProvider>
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('inside one game visit', () => {
  it('starts on the current level and keeps a single stop through a grid resize and a dialog', async () => {
    const user = userEvent.setup();
    render(<Visit />);
    await user.click(screen.getByText('Levels'));
    expect(screen.getByRole('banner')).toHaveFocus();
    await user.tab();
    await user.tab();
    expect(screen.getByText('Level 18')).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByText('Level 18')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByText('Level 13')).toHaveFocus();
    const cell = screen.getByText('Level 13');
    cell.parentElement!.style.setProperty('--level-columns', '10');
    await user.keyboard('{ArrowUp}');
    expect(screen.getByText('Level 3')).toHaveFocus();
    await user.keyboard('{End}{Home}');
    expect(screen.getByText('Level 1')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.getByText('Level 1')).toHaveFocus();
    await user.tab({ shift: true });
    expect(screen.getByRole('banner').querySelector('button')).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Levels' })).toHaveFocus();
  });

  it('restores only secondary links, ignores modified keys, and forgets the link on exit', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Visit />);
    await user.click(screen.getByText('Stats'));
    expect(screen.getByRole('region').tabIndex).toBe(-1);
    fireEvent.keyDown(window, { key: 'Escape', altKey: true });
    fireEvent.keyDown(window, { key: 'Escape', repeat: true });
    expect(screen.getByRole('banner')).toHaveFocus();
    await user.click(screen.getByRole('button'));
    expect(screen.getByText('Stats')).toHaveFocus();
    await user.click(screen.getByText('Rules'));
    await user.keyboard('{Escape}');
    expect(screen.getByText('Rules')).toHaveFocus();
    await user.click(screen.getByText('Rules'));
    unmount();
    render(<Visit />);
    expect(screen.getByText('Rules')).not.toHaveFocus();
  });
});
