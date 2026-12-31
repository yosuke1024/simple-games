import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { saveRecord } from '@/storage/repo';
import { flagsSchema } from '../storage/schemas';
import { saveGame, loadSavedGame } from '../storage/gamePersistence';
import { start, type Session, play } from '../game';
import { Go9x9Root } from './Go9x9Root';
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
      <Go9x9Root onExit={vi.fn()} entry="shortcut" kv={kv} />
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

it('previews and retargets before committing, then undoes the move and the reply', async () => {
  const { view, kv } = await launch(start({ side: 1, difficulty: 'normal' }, 80));
  const board = view.container.querySelectorAll('.g9-point');
  fireEvent.click(board[20]!);
  fireEvent.click(board[40]!);
  expect((await loadSavedGame(kv))?.moves).toEqual([]);
  fireEvent.click(board[40]!);
  expect((await loadSavedGame(kv))?.moves).toEqual([40]);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(600);
  });
  expect((await loadSavedGame(kv))?.moves).toHaveLength(2);
  fireEvent.click(view.container.querySelector('.tt-tools button:first-child')!);
  expect((await loadSavedGame(kv))?.moves).toEqual([]);
});
it('resumes scoring with a complete group, clears the marks and reviews both passes', async () => {
  const position = [1, 79, 9, 71, 10, 70, -1, -1].reduce(
    play,
    start({ side: 1, difficulty: 'easy' }),
  );
  const { view, kv } = await launch(position);
  const mark = view.container.querySelectorAll('.g9-point')[70]!;
  fireEvent.click(mark);
  expect((await loadSavedGame(kv))?.dead).toHaveLength(3);
  fireEvent.click(mark);
  expect((await loadSavedGame(kv))?.dead).toEqual([]);
  fireEvent.click(view.container.querySelector('.tt-tools .btn-primary')!);
  expect(await loadSavedGame(kv)).toBeNull();
  fireEvent.click(view.container.querySelector('.match-review-action')!);
  const slider = view.getByRole('slider');
  expect(slider).toHaveAttribute('max', '8');
  fireEvent.change(slider, { target: { value: '0' } });
  expect(view.container.querySelectorAll('.match-review .g9-stone')).toHaveLength(0);
  expect(await loadSavedGame(kv)).toBeNull();
});

it('shows a group’s last liberty and previews a capture before committing it', async () => {
  const s = [1, 0].reduce(play, start({ side: 1, difficulty: 'normal' }));
  const { view, kv } = await launch(s);
  const cells = view.container.querySelectorAll('.g9-point');
  fireEvent.click(cells[0]!);
  expect(cells[9]!.querySelector('.g9-liberty')).toBeInTheDocument();
  expect(view.container.querySelector('.tt-tools')).toHaveTextContent('Atari');
  fireEvent.click(cells[9]!);
  expect(view.container.querySelector('.g9-liberty')).toBeNull();
  expect(cells[0]!.querySelector('.g9-taking')).toBeInTheDocument();
  expect((await loadSavedGame(kv))?.moves).toEqual([1, 0]);
  fireEvent.keyDown(window, { key: 'Escape' });
  expect(view.container.querySelector('.g9-taking')).toBeNull();
  fireEvent.click(cells[9]!);
  fireEvent.click(cells[9]!);
  expect((await loadSavedGame(kv))?.moves).toEqual([1, 0, 9]);
  expect(cells[0]!.querySelector('.g9-stone')).toBeNull();
});
