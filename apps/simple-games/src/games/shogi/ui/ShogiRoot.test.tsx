import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { saveRecord } from '@/storage/repo';
import { flagsSchema } from '../storage/schemas';
import { saveGame, loadSavedGame } from '../storage/gamePersistence';
import { start, type Session } from '../game';
import { ShogiRoot } from './ShogiRoot';
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
async function launch(session: Session) {
  const kv = createMemoryKV();
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
  await saveGame(session, kv);
  vi.useFakeTimers();
  const view = render(
    <SettingsProvider
      initialSettings={{
        ...settingsSchema.defaultValue(),
        language: 'en',
        reducedMotion: true,
        sound: false,
        vibration: false,
      }}
    >
      <ShogiRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
  return { view, kv };
}

it('takes the shortcut straight into play without losing or double-booking time', async () => {
  const session = { ...start({ side: 1, difficulty: 'normal' }, 12), elapsedSeconds: 47 };
  const { view, kv } = await launch(session);
  act(() => {
    vi.advanceTimersByTime(2100);
  });
  view.unmount();
  const after = await loadSavedGame(kv);
  expect(after?.elapsedSeconds).toBe(49);
});

it('plays an opening and a CPU response, unrolls both, and reviews the final game', async () => {
  const { view, kv } = await launch(start({ side: 1, difficulty: 'normal' }, 56));
  const move = () => {
    const squares = view.container.querySelectorAll('.sh-cell');
    fireEvent.click(squares[56]!);
    expect(squares[47]!).toHaveClass('sh-target');
    fireEvent.click(squares[47]!);
  };
  move();
  expect((await loadSavedGame(kv))?.moves).toHaveLength(1);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600);
  });
  expect((await loadSavedGame(kv))?.moves).toHaveLength(2);
  fireEvent.click(view.container.querySelector('.tt-tools button')!);
  expect((await loadSavedGame(kv))?.moves).toHaveLength(0);
  move();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600);
  });
  fireEvent.click(view.container.querySelector('.sh-resign')!);
  fireEvent.click(view.container.querySelector('.dialog-actions button:last-child')!);
  expect(await loadSavedGame(kv)).toBeNull();
  fireEvent.click(view.container.querySelector('.match-review-action')!);
  const slider = view.getByRole('slider');
  expect(slider).toHaveAttribute('max', '2');
  fireEvent.change(slider, { target: { value: '0' } });
  expect(view.container.querySelectorAll('.match-review .sh-piece')).toHaveLength(40);
  expect(view.container.querySelector('.match-review button.sh-cell')).toBeNull();
  expect(await loadSavedGame(kv)).toBeNull();
});
it('cancels a pending reply when the player undoes before the CPU moves', async () => {
  const { view, kv } = await launch(start({ side: 1, difficulty: 'hard' }));
  const squares = view.container.querySelectorAll('.sh-cell');
  fireEvent.click(squares[56]!);
  fireEvent.click(squares[47]!);
  fireEvent.click(view.container.querySelector('.tt-tools button')!);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(700);
  });
  expect((await loadSavedGame(kv))?.moves).toEqual([]);
});

it('opens a move diagram for the selected piece, preserves it, and pauses a CPU reply', async () => {
  const { view, kv } = await launch(start({ side: 1, difficulty: 'normal' }, 56));
  const cells = view.container.querySelectorAll('.sh-cell');
  const open = () => fireEvent.click(view.container.querySelector('.sh-guide-open')!);
  fireEvent.click(cells[56]!);
  open();
  const guide = view.getByRole('dialog');
  expect(guide.querySelectorAll('.sh-pattern')).toHaveLength(14);
  expect(guide.querySelector('.sh-guide-entry')).toHaveTextContent('Pawn');
  expect(guide.querySelectorAll('.sh-active circle')).toHaveLength(1);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(cells[47]!).toHaveClass('sh-target');
  fireEvent.click(cells[47]!);
  open();
  await act(async () => vi.advanceTimersByTimeAsync(1400));
  expect((await loadSavedGame(kv))?.moves).toHaveLength(1);
  fireEvent.click(view.getByRole('dialog').querySelector('button')!);
  await act(async () => vi.advanceTimersByTimeAsync(600));
  expect((await loadSavedGame(kv))?.moves).toHaveLength(2);
});
