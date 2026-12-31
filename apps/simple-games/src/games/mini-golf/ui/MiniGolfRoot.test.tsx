import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { expect, it, vi, afterEach } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { settingsSchema } from '@/storage/schemas';
import { createMemoryKV } from '@/storage/kv';
import { saveRecord } from '@/storage/repo';
import { flagsSchema } from '../storage/schemas';
import { saveGame, loadSavedGames } from '../storage/gamePersistence';
import { start, type Session } from '../game';
import { MiniGolfRoot } from './MiniGolfRoot';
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
      <MiniGolfRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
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

it('leaves distance to the player, restarts cleanly and unlocks the next hole on sinking a putt', async () => {
  const { view, kv } = await launch(start(1));
  const swing = () => fireEvent.click(view.container.querySelector('.mg-controls .btn')!);
  swing();
  const after = (await loadSavedGames(kv)).sessions.level;
  expect(after?.strokes).toBe(1);
  expect(after?.ball).not.toEqual(start(1).ball);
  fireEvent.click(view.container.querySelector('.game-topbar button:last-child')!);
  fireEvent.click(view.container.querySelector('.dialog .btn-primary')!);
  expect((await loadSavedGames(kv)).sessions.level?.strokes).toBe(0);
  fireEvent.change(view.getByRole('slider'), { target: { value: '81' } });
  swing();
  expect(view.getByRole('alertdialog')).toBeInTheDocument();
  expect((await loadSavedGames(kv)).sessions.level).toBeNull();
  fireEvent.click(view.container.querySelector('[data-result-focus]')!);
  expect((await loadSavedGames(kv)).sessions.level?.level).toBe(2);
});
