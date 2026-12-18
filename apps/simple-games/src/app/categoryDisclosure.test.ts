import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryKV, type KVStore } from '../storage/kv';
import { clearLocalData, loadRecord } from '../storage/repo';
import { categoryDisclosureSchema, STORAGE_KEYS } from '../storage/schemas';
import {
  getCollapsedCategories,
  CLUB_DISCLOSURE_ID,
  initCategoryDisclosure,
  resetCategoryDisclosureForTesting,
  setAllCategoriesCollapsed,
  toggleCategory,
  toggleClubDisclosure,
} from './categoryDisclosure';
import { GAME_CATEGORIES } from './registry';

beforeEach(resetCategoryDisclosureForTesting);

describe('category layout persistence', () => {
  it('remembers Club House independently and includes it in explicit home-wide folding', async () => {
    const kv = createMemoryKV();
    await initCategoryDisclosure(kv);
    toggleClubDisclosure();
    toggleCategory('cards');
    await initCategoryDisclosure(kv);
    expect(getCollapsedCategories()).toContainEqual({ id: CLUB_DISCLOSURE_ID, gameIds: [] });
    toggleClubDisclosure();
    expect(getCollapsedCategories().map((entry) => entry.id)).toEqual(['cards']);
    setAllCategoriesCollapsed(true, true);
    expect(getCollapsedCategories()).toHaveLength(GAME_CATEGORIES.length + 1);
    expect(getCollapsedCategories()).toContainEqual({ id: CLUB_DISCLOSURE_ID, gameIds: [] });
    setAllCategoriesCollapsed(false, true);
    await initCategoryDisclosure(kv);
    expect(getCollapsedCategories()).toEqual([]);
  });

  it('starts open and remembers independent choices after a fresh load', async () => {
    const kv = createMemoryKV();
    await initCategoryDisclosure(kv);
    expect(getCollapsedCategories()).toEqual([]);
    toggleCategory('logic');
    toggleCategory('cards');
    toggleCategory('logic');
    await initCategoryDisclosure(kv);
    expect(getCollapsedCategories().map((entry) => entry.id)).toEqual(['cards']);
    expect(getCollapsedCategories()[0]?.gameIds).toContain('solitaire');
  });

  it('serializes rapid changes and resets without resurrecting pending writes', async () => {
    const kv = createMemoryKV();
    await initCategoryDisclosure(kv);
    setAllCategoriesCollapsed(true);
    expect(getCollapsedCategories()).toHaveLength(GAME_CATEGORIES.length);
    setAllCategoriesCollapsed(false);
    toggleCategory('board');
    await initCategoryDisclosure(kv);
    expect(getCollapsedCategories().map((entry) => entry.id)).toEqual(['board']);
    toggleCategory('logic');
    await clearLocalData([STORAGE_KEYS.categoryDisclosure], kv);
    await initCategoryDisclosure(kv);
    expect(getCollapsedCategories()).toEqual([]);
  });

  it('keeps old shelf snapshots when closing all, so new arrivals stay marked', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.categoryDisclosure]: JSON.stringify({
        schemaVersion: 1,
        collapsed: [{ id: 'logic', gameIds: ['sudoku'] }],
      }),
    });
    await initCategoryDisclosure(kv);
    setAllCategoriesCollapsed(true);
    expect(getCollapsedCategories().find((entry) => entry.id === 'logic')?.gameIds).toEqual([
      'sudoku',
    ]);
    toggleCategory('logic');
    toggleCategory('logic');
    expect(getCollapsedCategories().find((entry) => entry.id === 'logic')?.gameIds).toContain(
      'minesweeper',
    );
  });

  it('preserves earlier folds and their snapshots after a temporary read failure', async () => {
    const original = { id: 'logic', gameIds: ['sudoku'] };
    const kv = createMemoryKV({
      [STORAGE_KEYS.categoryDisclosure]: JSON.stringify({
        schemaVersion: 1,
        collapsed: [original],
      }),
    });
    vi.spyOn(kv, 'get').mockRejectedValueOnce(new Error('locked'));
    await initCategoryDisclosure(kv);
    toggleClubDisclosure();
    toggleCategory('cards');
    setAllCategoriesCollapsed(true, true);
    const stored = await loadRecord(categoryDisclosureSchema, kv);
    expect(stored.collapsed).toHaveLength(GAME_CATEGORIES.length + 1);
    expect(stored.collapsed).toContainEqual(original);
    expect(getCollapsedCategories()).toEqual(stored.collapsed);
  });

  it('honors an explicit reopen during recovery and never overwrites a layout it cannot read', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.categoryDisclosure]: JSON.stringify({
        schemaVersion: 1,
        collapsed: [
          { id: CLUB_DISCLOSURE_ID, gameIds: [] },
          { id: 'logic', gameIds: ['sudoku'] },
          { id: 'cards', gameIds: ['hearts'] },
        ],
      }),
    });
    const read = vi.spyOn(kv, 'get').mockRejectedValue(new Error('locked'));
    const write = vi.spyOn(kv, 'set');
    await initCategoryDisclosure(kv);
    toggleCategory('logic');
    toggleCategory('logic');
    await loadRecord(categoryDisclosureSchema, kv);
    expect(write).not.toHaveBeenCalled();
    read.mockRestore();
    toggleCategory('puzzle');
    const stored = await loadRecord(categoryDisclosureSchema, kv);
    expect(stored.collapsed.map((row) => row.id)).toEqual([CLUB_DISCLOSURE_ID, 'cards', 'puzzle']);
    expect(getCollapsedCategories()).toEqual(stored.collapsed);
  });

  it('can expand all while an earlier merge is queued', async () => {
    const kv = createMemoryKV({
      [STORAGE_KEYS.categoryDisclosure]: JSON.stringify({
        schemaVersion: 1,
        collapsed: [{ id: 'logic', gameIds: ['sudoku'] }],
      }),
    });
    vi.spyOn(kv, 'get').mockRejectedValueOnce(new Error('locked'));
    await initCategoryDisclosure(kv);
    toggleClubDisclosure();
    setAllCategoriesCollapsed(false, true);
    expect((await loadRecord(categoryDisclosureSchema, kv)).collapsed).toEqual([]);
    expect(getCollapsedCategories()).toEqual([]);
  });

  it('falls back to open for corrupt data and keeps working when storage rejects', async () => {
    for (const value of [
      'bad json',
      '{"schemaVersion":2}',
      '{"schemaVersion":1,"collapsed":[{"id":"logic","gameIds":[7]}]}',
    ]) {
      await initCategoryDisclosure(createMemoryKV({ [STORAGE_KEYS.categoryDisclosure]: value }));
      expect(getCollapsedCategories()).toEqual([]);
    }
    const fail = async () => {
      throw new Error('unavailable');
    };
    const kv: KVStore = { get: fail, set: fail, remove: fail };
    await initCategoryDisclosure(kv);
    expect(toggleCategory('cards').map((entry) => entry.id)).toEqual(['cards']);
    await expect(loadRecord(categoryDisclosureSchema, kv)).resolves.toEqual({
      schemaVersion: 1,
      collapsed: [],
    });
  });
});
