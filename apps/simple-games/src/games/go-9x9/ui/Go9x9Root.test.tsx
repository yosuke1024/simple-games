import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { loadRecord, saveRecord } from '@/storage/repo';
import { flagsSchema, prefsSchema } from '../storage/schemas';
import { saveGame, loadSavedGame } from '../storage/gamePersistence';
import { start, type Session, play } from '../game';
import { Go9x9Root } from './Go9x9Root';
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
async function launch(session: Session, showTerritory?: boolean) {
  const kv = createMemoryKV();
  if (showTerritory !== undefined)
    await saveRecord(prefsSchema, { ...prefsSchema.defaultValue(), showTerritory }, kv);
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
it('updates the estimate on a move and undo, with priority for liberties and placement', async () => {
  const position = [1, 79, 9, 71].reduce(play, start({ side: 1, difficulty: 'easy' }));
  const { view, kv } = await launch(position);
  const cells = view.container.querySelectorAll('.g9-point');
  const marks = () => view.container.querySelectorAll('.g9-live');
  expect(marks()).toHaveLength(2);
  expect(cells[0]).toHaveAccessibleName(/Estimated territory · Black/);
  expect(cells[80]).toHaveAccessibleName(/Estimated territory · White/);
  expect(cells[40]).not.toHaveAccessibleName(/territory/);
  expect(cells[71]!.querySelector('.g9-last')).toBeInTheDocument();
  expect(view.container.querySelector('.g9-score')).toBeNull();
  fireEvent.click(cells[1]!);
  expect(cells[0]!.querySelector('.g9-liberty')).toBeInTheDocument();
  expect(marks()).toHaveLength(1);
  fireEvent.click(cells[0]!);
  expect(cells[0]!.querySelector('.g9-ghost')).toBeInTheDocument();
  expect(marks()).toHaveLength(1);
  expect((await loadSavedGame(kv))?.moves).toEqual(position.moves);
  fireEvent.click(cells[0]!);
  expect((await loadSavedGame(kv))?.moves).toEqual([...position.moves, 0]);
  expect(
    Array.from(view.container.querySelectorAll('.g9-estimate span'), (node) => node.textContent),
  ).toEqual(['0', '1']);
  fireEvent.click(view.container.querySelector('.tt-actions button')!);
  expect(marks()).toHaveLength(2);
  expect((await loadSavedGame(kv))?.moves).toEqual(position.moves);
});

it('keeps the final count when hints are off and hides it again on resuming play', async () => {
  const position = [1, 79, 9, 71, -1, -1].reduce(play, start({ side: 1, difficulty: 'easy' }));
  const { view } = await launch(position, false);
  expect(view.container.querySelector('.g9-score')).toBeInTheDocument();
  expect(view.container.querySelectorAll('.g9-owner')).toHaveLength(2);
  expect(view.container.querySelector('.g9-live,.g9-estimate')).toBeNull();
  fireEvent.click(view.container.querySelector('.tt-actions .btn-secondary')!);
  expect(view.container.querySelector('.g9-score,.g9-owner,.g9-estimate')).toBeNull();
  expect(view.container.querySelectorAll('.g9-stone')).toHaveLength(4);
});

it('resumes scoring with a complete group, clears the marks and reviews both passes', async () => {
  const position = [1, 79, 9, 71, 10, 70, -1, -1].reduce(
    play,
    start({ side: 1, difficulty: 'easy' }),
  );
  const { view, kv } = await launch(position, false);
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
  fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  expect(await loadRecord(prefsSchema, kv)).toEqual({
    schemaVersion: 1,
    config: position.config,
    showTerritory: false,
  });
  expect(view.container.querySelector('.g9-estimate')).toBeNull();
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
