/**
 * The home's shortcut row. It is only ever a shortcut, so the rules worth
 * pinning are the ones that keep it from becoming something else: it never
 * grows past its limit, never lists the same game twice, and never offers a
 * door to a game this build does not have.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

// jsdom is the browser; a test that needs an app says which one.
const { capacitorMock } = vi.hoisted(() => ({ capacitorMock: { platform: 'web' } }));
vi.mock('@capacitor/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@capacitor/core')>();
  return {
    ...actual,
    Capacitor: {
      ...actual.Capacitor,
      isNativePlatform: () => capacitorMock.platform !== 'web',
      getPlatform: () => capacitorMock.platform,
    },
  };
});

import { loadRecord } from '../storage/repo';
import type { KVStore } from '../storage/kv';
import { createMemoryKV } from '../storage/kv';
import { RECENT_GAMES_LIMIT, STORAGE_KEYS, recentGamesSchema } from '../storage/schemas';
import {
  getRecentGames,
  initRecentGames,
  recordGameOpened,
  resetRecentGamesForTesting,
} from './recentGames';
import { GAMES } from './registry';

beforeEach(() => {
  capacitorMock.platform = 'web';
  resetRecentGamesForTesting();
});

describe('the shortcut row', () => {
  it('is empty on a fresh install, so the home shows no section at all', async () => {
    await initRecentGames(createMemoryKV());
    expect(getRecentGames()).toEqual([]);
  });

  it('puts the game just opened first', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    recordGameOpened('nonogram');
    expect(getRecentGames()).toEqual(['nonogram', 'sudoku']);
  });

  it('moves a re-opened game to the front instead of listing it twice', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    recordGameOpened('nonogram');
    recordGameOpened('sudoku');
    expect(getRecentGames()).toEqual(['sudoku', 'nonogram']);
  });

  it('never grows past the limit', async () => {
    await initRecentGames(createMemoryKV());
    // Every title this build can open (app/gameChannel.ts; jsdom is the
    // browser): one in development has no door to be opened through.
    for (const game of GAMES) {
      if (game.channel !== 'in-development') recordGameOpened(game.id);
    }
    expect(getRecentGames()).toHaveLength(RECENT_GAMES_LIMIT);
  });

  it('survives a restart', async () => {
    const kv = createMemoryKV();
    await initRecentGames(kv);
    recordGameOpened('water-sort');
    // Wait for the fire-and-forget save before booting again.
    await Promise.resolve();

    resetRecentGamesForTesting();
    await initRecentGames(kv);
    expect(getRecentGames()).toEqual(['water-sort']);
  });

  it('drops ids this build has no game for, rather than showing a dead row', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.recent]: JSON.stringify({ schemaVersion: 1, ids: ['retired-game', 'sudoku'] }),
    });
    await initRecentGames(kv);
    expect(getRecentGames()).toEqual(['sudoku']);
  });
});

/**
 * A record restored from an Android backup can name a title the iOS app
 * leaves out (app/iosWithheldGames.ts). The iOS row drops it on read — it
 * offers no door to a game this app does not have — and the record keeps it,
 * so the Android app reading the same record still shows it.
 */
describe('a title the iOS app leaves out', () => {
  const restored = () =>
    createMemoryKV({
      [STORAGE_KEYS.recent]: JSON.stringify({ schemaVersion: 1, ids: ['blackjack', 'sudoku'] }),
    });

  it('is dropped from the iOS row and kept in the record', async () => {
    capacitorMock.platform = 'ios';
    const kv = restored();
    await initRecentGames(kv);
    expect(getRecentGames()).toEqual(['sudoku']);
    const stored: unknown = JSON.parse((await kv.get(STORAGE_KEYS.recent)) ?? 'null');
    expect(stored).toEqual({ schemaVersion: 1, ids: ['blackjack', 'sudoku'] });

    capacitorMock.platform = 'android';
    expect(getRecentGames()).toEqual(['blackjack', 'sudoku']);
  });

  it('stays in the Android row', async () => {
    capacitorMock.platform = 'android';
    await initRecentGames(restored());
    expect(getRecentGames()).toEqual(['blackjack', 'sudoku']);
    recordGameOpened('texas-holdem');
    expect(getRecentGames()).toEqual(['texas-holdem', 'blackjack']);
  });
});

describe('the stored record', () => {
  it('falls back to empty for a corrupt list instead of throwing', () => {
    expect(recentGamesSchema.validate({ schemaVersion: 1, ids: [7] })).toBeNull();
    expect(recentGamesSchema.validate({ schemaVersion: 1, ids: 'sudoku' })).toBeNull();
    expect(recentGamesSchema.validate({ schemaVersion: 2, ids: [] })).toBeNull();
  });

  it('trims an over-long stored list to the limit', () => {
    const ids = GAMES.map((game) => game.id);
    expect(recentGamesSchema.validate({ schemaVersion: 1, ids })?.ids).toHaveLength(
      RECENT_GAMES_LIMIT,
    );
  });
});

/**
 * Boot must not stop for this file's read (issue #120: a local read failing
 * during boot must not take the whole app down with it). `initRecentGames`
 * sits behind `loadRecordWithStatus`, which already turns a rejected read, a string
 * that is not JSON, and JSON of the wrong shape into the same schema
 * default — so all three land here as "resolves, list is empty", and the
 * module is left in a state where recording a game afterwards still works,
 * the same as any other post-boot open.
 */
describe('surviving a bad read at boot (issue #120)', () => {
  const rejectingKV = (): KVStore => ({
    get: () => Promise.reject(new Error('storage unavailable')),
    set: () => Promise.resolve(),
    remove: () => Promise.resolve(),
  });

  it('keeps the previous shortcut when a single new selection follows an unreadable start', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.recent]: JSON.stringify({ schemaVersion: 1, ids: ['hearts', 'solitaire'] }),
    });
    vi.spyOn(kv, 'get').mockRejectedValueOnce(new Error('locked'));
    await initRecentGames(kv);
    recordGameOpened('sudoku');
    expect((await loadRecord(recentGamesSchema, kv)).ids).toEqual(['sudoku', 'hearts']);
    expect(getRecentGames()).toEqual(['sudoku', 'hearts']);
  });

  it('keeps the newest order through a retry without duplicates or stale writes', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.recent]: JSON.stringify({ schemaVersion: 1, ids: ['hearts', 'solitaire'] }),
    });
    const read = vi.spyOn(kv, 'get').mockRejectedValue(new Error('locked'));
    const write = vi.spyOn(kv, 'set');
    await initRecentGames(kv);
    recordGameOpened('sudoku');
    await loadRecord(recentGamesSchema, kv);
    expect(write).not.toHaveBeenCalled();
    read.mockRestore();
    recordGameOpened('hearts');
    recordGameOpened('sudoku');
    expect((await loadRecord(recentGamesSchema, kv)).ids).toEqual(['sudoku', 'hearts']);
    expect(getRecentGames()).toEqual(['sudoku', 'hearts']);
  });

  it('resolves instead of throwing when the store rejects, and keeps recording afterwards', async () => {
    await expect(initRecentGames(rejectingKV())).resolves.toBeUndefined();
    expect(getRecentGames()).toEqual([]);

    recordGameOpened('sudoku');
    expect(getRecentGames()).toEqual(['sudoku']);
  });

  it('falls back to empty for a string that is not JSON, and keeps recording afterwards', async () => {
    const kv = createMemoryKV({ [STORAGE_KEYS.recent]: 'not valid json{' });
    await initRecentGames(kv);
    expect(getRecentGames()).toEqual([]);

    recordGameOpened('sudoku');
    expect(getRecentGames()).toEqual(['sudoku']);
  });

  it('falls back to empty for valid JSON of the wrong shape, and keeps recording afterwards', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.recent]: JSON.stringify({ schemaVersion: 1, ids: [7] }),
    });
    await initRecentGames(kv);
    expect(getRecentGames()).toEqual([]);

    recordGameOpened('sudoku');
    expect(getRecentGames()).toEqual(['sudoku']);
  });
});
