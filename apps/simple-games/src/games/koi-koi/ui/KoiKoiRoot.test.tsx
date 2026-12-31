import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { saveRecord } from '@/storage/repo';
import { flagsSchema } from '../storage/schemas';
import { saveGame, loadSavedGame } from '../storage/gamePersistence';
import { start, type Session, matches, choose, play } from '../game';
import { KoiKoiRoot } from './KoiKoiRoot';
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
      <KoiKoiRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
    </SettingsProvider>,
  );
  await act(async () => undefined);
  expect(view.container.querySelector('.game-screen')).toBeInTheDocument();
  return { view, kv };
}

it('takes the shortcut straight into play without losing or double-booking time', async () => {
  const session = { ...start({ rounds: 3 }, 12), elapsedSeconds: 47 };
  const { view, kv } = await launch(session);
  act(() => {
    vi.advanceTimersByTime(2100);
  });
  view.unmount();
  const after = await loadSavedGame(kv);
  expect(after?.elapsedSeconds).toBe(49);
});

it('keeps a decision intact while the player inspects yaku and carries the score into the next round', async () => {
  let s = start({ rounds: 3 }, Math.floor(0.21 * 2 ** 32));
  for (let i = 0; i < 40 && !(s.phase === 'offer' && s.turn === 0); i++) s = play(s, choose(s));
  expect(s.phase).toBe('offer');
  expect(s.turn).toBe(0);
  const { view, kv } = await launch(s);
  fireEvent.click(view.container.querySelector('.ko-open')!);
  expect(view.getByRole('dialog')).toBeInTheDocument();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1200);
  });
  expect((await loadSavedGame(kv))?.actions).toEqual(s.actions);
  fireEvent.keyDown(window, { key: 'Escape' });
  fireEvent.click(view.container.querySelector('.ko-decision .btn-primary')!);
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  const end = await loadSavedGame(kv);
  expect(end?.phase).toBe('round');
  expect(end?.scores[0]).toBeGreaterThan(0);
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  const next = await loadSavedGame(kv);
  expect(next?.round).toBe(2);
  expect(next?.scores).toEqual(end?.scores);
  expect(next?.hands[0]).toHaveLength(8);
});
it('suspends the draw while the card list is open, then advances only one action', async () => {
  const s = start({ rounds: 3 }, 12);
  const { view, kv } = await launch(s);
  const at = s.hands[0].findIndex((c) => matches(s.table, c).length !== 2);
  fireEvent.click(view.container.querySelectorAll('.ko-hand button')[at]!);
  fireEvent.click(view.container.querySelector('.ko-open')!);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1600);
  });
  expect((await loadSavedGame(kv))?.phase).toBe('draw');
  fireEvent.click(view.container.querySelector('.ko-book-title button')!);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(500);
  });
  expect((await loadSavedGame(kv))?.actions).toHaveLength(2);
});
