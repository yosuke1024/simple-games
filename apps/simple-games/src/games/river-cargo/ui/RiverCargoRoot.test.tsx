import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SettingsProvider } from '@/state/SettingsContext';
import { createMemoryKV, type KVStore } from '@/storage/kv';
import { settingsSchema } from '@/storage/schemas';
import { loadRecord, saveRecord } from '@/storage/repo';
import { trackResources } from '@/test/lifecycle';
import { createSession } from '../game';
import { saveGame, loadSavedGame } from '../storage/gamePersistence';
import { flagsSchema, statsSchema } from '../storage/schemas';
import { RiverCargoRoot } from './RiverCargoRoot';
const settle = () =>
  act(async () => {
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
afterEach(async () => {
  cleanup();
  await settle();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'visibilityState');
});
function launch(kv: KVStore, entry?: 'collection' | 'shortcut') {
  return render(
    <SettingsProvider
      initialSettings={{
        ...settingsSchema.defaultValue(),
        language: 'en',
        sound: false,
        vibration: false,
      }}
    >
      {entry === 'shortcut' ? (
        <RiverCargoRoot onExit={vi.fn()} entry="shortcut" kv={kv} />
      ) : (
        <RiverCargoRoot onExit={vi.fn()} kv={kv} />
      )}
    </SettingsProvider>,
  );
}
async function taught(kv: KVStore) {
  await saveRecord(flagsSchema, { schemaVersion: 1, tutorialCompleted: true }, kv);
}
describe('RiverCargo UI', () => {
  it('moves between available cargo and cancels a hint or a load without crossing', async () => {
    const kv = createMemoryKV();
    await taught(kv);
    await saveGame(createSession('easy', 7), kv);
    launch(kv, 'shortcut');
    await settle();
    const wolf = screen.getByRole('button', { name: 'Wolf' });
    const goat = screen.getByRole('button', { name: 'Goat' });
    wolf.focus();
    fireEvent.keyDown(wolf, { key: 'ArrowRight' });
    expect(goat).toHaveFocus();
    fireEvent.click(goat);
    expect(goat).toHaveAttribute('aria-pressed', 'true');
    fireEvent.keyDown(goat, { key: 'Escape' });
    expect(goat).toHaveAttribute('aria-pressed', 'false');
    fireEvent.keyDown(goat, { key: 'h', repeat: true });
    expect(goat).not.toHaveClass('is-hint');
    fireEvent.keyDown(goat, { key: 'h' });
    expect(goat).toHaveClass('is-hint');
    fireEvent.keyDown(goat, { key: 'Escape' });
    expect(goat).not.toHaveClass('is-hint');
    expect((await loadSavedGame(kv))?.actions).toEqual([]);
  });
  it('teaches in three steps, then starts with restart cancellation preserving the save', async () => {
    const kv = createMemoryKV();
    launch(kv);
    await settle();
    expect(screen.getByRole('heading', { name: 'How to Play' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    fireEvent.click(screen.getByRole('button', { name: 'Start Playing' }));
    await settle();
    const before = await loadSavedGame(kv);
    expect(before).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Retry same board' }));
    expect(document.querySelector('.game-content')).toHaveAttribute('inert');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await settle();
    expect(await loadSavedGame(kv)).toEqual(before);
  });
  it('resumes a shortcut and retains restored time across home/unmount', async () => {
    const kv = createMemoryKV();
    await taught(kv);
    await saveGame({ ...createSession('easy', 42), elapsedSeconds: 18 }, kv);
    await saveRecord(statsSchema, { ...statsSchema.defaultValue(), totalPlaySeconds: 18 }, kv);
    const view = launch(kv, 'shortcut');
    await settle();
    expect(document.querySelector('.game-content')).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    await settle();
    expect(screen.getByRole('button', { name: /^Resume/ })).toBeInTheDocument();
    view.unmount();
    await settle();
    expect((await loadSavedGame(kv))?.elapsedSeconds).toBe(18);
    expect((await loadRecord(statsSchema, kv)).totalPlaySeconds).toBe(18);
  });
  it('does not replace a saved match without confirmation', async () => {
    const kv = createMemoryKV();
    await taught(kv);
    const saved = createSession('easy', 81);
    await saveGame(saved, kv);
    launch(kv);
    await settle();
    fireEvent.click(screen.getAllByRole('button', { name: /^Puzzle 1/ })[1]!);
    expect(screen.getByRole('alertdialog').closest('[inert]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(await loadSavedGame(kv)).toEqual(saved);
  });
  it('releases all game resources on unmount mid-game', async () => {
    const kv = createMemoryKV();
    await taught(kv);
    const session = createSession('easy', 22);
    await saveGame(session, kv);
    const warmup = launch(kv);
    await settle();
    warmup.unmount();
    await settle();
    const tracker = trackResources();
    try {
      const view = launch(kv, 'shortcut');
      await settle();
      view.unmount();
      tracker.assertReleased();
    } finally {
      tracker.restore();
    }
  });
});

it('explains unsafe moves, hints without moving, and completes the seven-crossing puzzle', async () => {
  const { solve, PUZZLES } = await import('../game');
  const kv = createMemoryKV();
  await taught(kv);
  const initial = createSession('easy', 7);
  await saveGame(initial, kv);
  const stats = statsSchema.defaultValue();
  stats.puzzles['easy-1'] = { played: 1, completed: 0, best: null };
  await saveRecord(statsSchema, stats, kv);
  launch(kv, 'shortcut');
  await settle();
  fireEvent.click(screen.getByRole('button', { name: 'Wolf' }));
  fireEvent.click(screen.getByRole('button', { name: /Cross river/ }));
  expect(screen.getByRole('status')).toHaveTextContent('Goat and Cabbage');
  expect((await loadSavedGame(kv))?.actions).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Wolf' }));
  fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
  expect(document.querySelector('.rg-cargo.is-hint')).toHaveAttribute('aria-label', 'Goat');
  expect((await loadSavedGame(kv))?.actions).toEqual([]);
  const names: Record<string, string> = { wolf: 'Wolf', goat: 'Goat', cabbage: 'Cabbage' };
  for (const action of solve('easy')!) {
    PUZZLES.easy.cargo.forEach((cargo, i) => {
      if (action & (1 << i)) fireEvent.click(screen.getByRole('button', { name: names[cargo] }));
    });
    fireEvent.click(screen.getByRole('button', { name: /Cross river/ }));
    await settle();
  }
  expect(screen.getByRole('alertdialog')).toHaveTextContent('Everyone across!');
  expect(screen.getByRole('button', { name: 'Share' })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'New Game' })).not.toBeInTheDocument();
  expect(await loadSavedGame(kv)).toBeNull();
  expect((await loadRecord(statsSchema, kv)).puzzles['easy-1']).toEqual({
    played: 1,
    completed: 1,
    best: 7,
  });
});
it.each([
  ['easy-4', ['Crate, weight 2', 'Fox, weight 3'], 'Weight limit: 3'],
  ['normal-2', [], 'Every crossing needs one of: Goat / Fox'],
  ['normal-3', ['Wolf', 'Fox'], 'Wolf and Fox cannot share the boat'],
] as const)('explains the special condition in %s without moving', async (id, cargo, message) => {
  const kv = createMemoryKV();
  await taught(kv);
  const { puzzleById } = await import('../game');
  await saveGame(createSession(puzzleById(id)!.mode, 0, id), kv);
  launch(kv, 'shortcut');
  await settle();
  for (const name of cargo) fireEvent.click(screen.getByRole('button', { name }));
  fireEvent.click(screen.getByRole('button', { name: /Cross river/ }));
  await settle();
  expect(screen.getByRole('status')).toHaveTextContent(message);
  expect((await loadSavedGame(kv))?.actions).toEqual([]);
  fireEvent.click(screen.getByRole('button', { name: 'Hint' }));
  await settle();
  expect(screen.getByRole('status')).toHaveTextContent('Take ');
  expect((await loadSavedGame(kv))?.actions).toEqual([]);
});
