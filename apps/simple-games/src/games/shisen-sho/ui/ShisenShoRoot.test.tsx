import { renderWithClub } from '@/test/renderWithClub';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { saveRecord } from '@/storage/repo';
import { flagsSchema } from '../storage/schemas';
import { saveGame, loadSavedGames } from '../storage/gamePersistence';
import { hint, pathFor, start, dailyLevel, removePair, type Session } from '../game';
import { ShisenShoRoot } from './ShisenShoRoot';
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
      <ShisenShoRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
  return { view, kv };
}

it('takes the shortcut straight into play without losing or double-booking time', async () => {
  const session = { ...start(1), elapsedSeconds: 47 };
  const { view, kv } = await launch(session);
  act(() => {
    vi.advanceTimersByTime(2100);
  });
  view.unmount();
  const after = (await loadSavedGames(kv)).sessions.level;
  expect(after?.elapsedSeconds).toBe(49);
});

it('lets the player undo a hinted pair, clear the board and start another puzzle', async () => {
  const initial = start(1);
  const { view, kv } = await launch(initial);
  const remove = () => {
    fireEvent.click(view.container.querySelector('.tt-tools button:last-child')!);
    const pair = view.container.querySelectorAll('.sz-tile.is-hint');
    expect(pair).toHaveLength(2);
    expect(pair[0]!.getAttribute('aria-label')).toBe(pair[1]!.getAttribute('aria-label'));
    fireEvent.click(pair[0]!);
    fireEvent.click(pair[1]!);
  };
  remove();
  expect((await loadSavedGames(kv)).sessions.level?.history).toHaveLength(1);
  fireEvent.click(view.container.querySelector('.tt-tools button:first-child')!);
  expect((await loadSavedGames(kv)).sessions.level?.tiles).toEqual(initial.tiles);
  for (let i = 0; i < initial.tiles.length / 2; i++) remove();
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  expect((await loadSavedGames(kv)).sessions.level).toBeNull();
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  expect((await loadSavedGames(kv)).sessions.level?.level).toBe(2);
});

it('enlarges the selected face, hints its own mate only once and keeps it selected', async () => {
  const s = start(100);
  const [a, b] = hint(s)!;
  const { view, kv } = await launch(s);
  const cells = view.container.querySelectorAll<HTMLButtonElement>('.sz-grid button');
  fireEvent.click(cells[b]!);
  expect(view.container.querySelector('.sz-preview svg')?.innerHTML).toEqual(
    cells[b]!.querySelector('svg')!.innerHTML,
  );
  expect(view.container.querySelector('.sz-caption')).toHaveTextContent(
    cells[b]!.getAttribute('aria-label')!,
  );
  expect(view.container.querySelector('.sz-route')).toBeNull();
  for (let i = 0; i < 2; i++) fireEvent.keyDown(window, { key: 'h' });
  expect(cells[b]).toHaveAttribute('aria-pressed', 'true');
  expect(cells[a]).toHaveFocus();
  expect(view.container.querySelectorAll('.sz-route circle')).toHaveLength(
    pathFor(s, b, a)!.length - 2,
  );
  expect((await loadSavedGames(kv)).sessions.level?.hintsUsed).toBe(1);
  fireEvent.click(cells[a]!);
  expect((await loadSavedGames(kv)).sessions.level?.history).toEqual([[b, a]]);
  expect(view.container.querySelector('.sz-preview')).toBeNull();
});

it.each([null, '2026-12-31'])(
  'sends Shisen-Sho time and hints with the starting size and daily identity (%s)',
  async (date) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 31, 12));
    const kv = createMemoryKV();
    await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
    let s = start(date ? dailyLevel(date) : 1, date);
    for (let i = 1; i < s.tiles.length / 2; i++) s = removePair(s, ...hint(s)!);
    await saveGame({ ...s, elapsedSeconds: 77 }, kv);
    const { view, sendResult } = await renderWithClub(
      <ShisenShoRoot onExit={vi.fn()} entry="shortcut" kv={kv} />,
    );
    fireEvent.click(view.container.querySelector('.tt-tools button:last-child')!);
    const pair = view.container.querySelectorAll('.sz-tile.is-hint');
    fireEvent.click(pair[0]!);
    fireEvent.click(pair[1]!);
    await act(async () => undefined);
    expect(view.getByRole('alertdialog')).toBeInTheDocument();
    expect(sendResult).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        gameId: 'shisen-sho',
        outcome: 'completed',
        params: { size: s.cols + 'x' + s.rows },
        daily: date,
        facts: { elapsedSeconds: 77, hints: 1 },
        boardDigest: date ? 'sz1:09c48987' : null,
      }),
    );
  },
);
