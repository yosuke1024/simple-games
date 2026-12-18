/** Local collection layout; never reads or changes a game's saved state. */
import { preferencesKVWithReadStatus, type KVStore } from '../storage/kv';
import { loadRecordWithStatus, saveRecord, savePreference } from '../storage/repo';
import { categoryDisclosureSchema, type CollapsedCategory } from '../storage/schemas';
import { availableGames } from './gameChannel';
import { GAME_CATEGORIES, type GameCategoryId } from './registry';

let state = categoryDisclosureSchema.defaultValue();
let kvStore: KVStore = preferencesKVWithReadStatus;
let touched: Set<string> | null = null;
const listeners = new Set<() => void>();

export function subscribeCategories(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function publish(collapsed: CollapsedCategory[]): void {
  state = { schemaVersion: 1, collapsed };
  for (const listener of listeners) listener();
}

/** A non-game section in the existing local layout record; no game snapshot is needed. */
export const CLUB_DISCLOSURE_ID = 'club-house';

export async function initCategoryDisclosure(
  kv: KVStore = preferencesKVWithReadStatus,
): Promise<void> {
  const loaded = await loadRecordWithStatus(categoryDisclosureSchema, kv);
  kvStore = kv;
  touched = loaded.readable ? null : new Set();
  publish(loaded.value.collapsed);
}

export function getCollapsedCategories(): readonly CollapsedCategory[] {
  return state.collapsed;
}

function snapshot(id: GameCategoryId): CollapsedCategory {
  return {
    id,
    gameIds: availableGames()
      .filter((game) => game.category === id)
      .map((game) => game.id),
  };
}

function save(collapsed: CollapsedCategory[]): readonly CollapsedCategory[] {
  publish(collapsed);
  if (!touched) {
    void saveRecord(categoryDisclosureSchema, state, kvStore);
    return collapsed;
  }
  // The previous layout was unavailable at boot. Keep its untouched
  // snapshots, even on bulk collapse, so new titles stay discoverable.
  const changed = new Set(touched);
  const latest = state;
  void savePreference(
    categoryDisclosureSchema,
    latest,
    (stored) => {
      const keep = stored.collapsed.filter((row) => !changed.has(row.id));
      for (const row of collapsed) {
        if (!keep.some((other) => other.id === row.id)) keep.push(row);
      }
      return { ...stored, collapsed: keep };
    },
    kvStore,
  ).then((saved) => {
    if (state !== latest || !saved) return;
    touched = null;
    publish(saved.collapsed);
  });
  return collapsed;
}

export function toggleCategory(
  id: GameCategoryId | typeof CLUB_DISCLOSURE_ID,
): readonly CollapsedCategory[] {
  touched?.add(id);
  if (state.collapsed.some((row) => row.id === id)) {
    return save(state.collapsed.filter((row) => row.id !== id));
  }
  return save([...state.collapsed, id === CLUB_DISCLOSURE_ID ? { id, gameIds: [] } : snapshot(id)]);
}

export function toggleClubDisclosure(): readonly CollapsedCategory[] {
  return toggleCategory(CLUB_DISCLOSURE_ID);
}

export function setAllCategoriesCollapsed(
  collapsed: boolean,
  includeClub = false,
): readonly CollapsedCategory[] {
  if (!collapsed) {
    // Expanding everything deliberately clears all previous folds.
    touched = null;
    return save([]);
  }
  // Keep snapshots of already closed shelves: closing all must not dismiss new games.
  return save([
    ...state.collapsed,
    ...GAME_CATEGORIES.filter(
      (category) => !state.collapsed.some((entry) => entry.id === category.id),
    ).map((category) => snapshot(category.id)),
    ...(includeClub && !state.collapsed.some((entry) => entry.id === CLUB_DISCLOSURE_ID)
      ? [{ id: CLUB_DISCLOSURE_ID, gameIds: [] }]
      : []),
  ]);
}

export function resetCategoryDisclosureForTesting(): void {
  state = categoryDisclosureSchema.defaultValue();
  kvStore = preferencesKVWithReadStatus;
  touched = null;
  listeners.clear();
}
