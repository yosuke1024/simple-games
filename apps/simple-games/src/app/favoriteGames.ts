/**
 * Which games somebody pinned to the top of the collection home — the shell's
 * own memory, beside `app/recentGames.ts` and shaped the same way.
 *
 * The difference between the two is the whole reason this one exists: the
 * recent row is a history the shell writes as it mounts games, and this is a
 * choice the player makes and unmakes.
 *
 * Unlike `recentGames.ts`, a game's own screen does reach this — its home
 * header carries the star (`ui/components/FavoriteAction.tsx`). The boundary
 * still holds, because the direction is the one the layer rules already allow:
 * the game reaches out to a shared control and names itself, and nothing here
 * reaches into a game. What no game may do is read this to change how it
 * plays; being pinned means one thing, which is where the door is.
 *
 * Local choices are immediate. The home and Settings subscribe to the same
 * shelf, so an unconfirmed save can be retried from either one. Only an
 * actual shelf change needs to reach the iOS quick actions (issue #114).
 */
import type { KVStore } from '../storage/kv';
import { preferencesKVWithReadStatus } from '../storage/kv';
import { checkedRecord, loadRecordWithStatus, savePreference } from '../storage/repo';
import { FAVORITE_GAMES_MAX, favoriteGamesSchema, type FavoriteGames } from '../storage/schemas';
import { isAvailableGameId } from './gameChannel';
import type { GameId } from './registry';

let state: FavoriteGames = favoriteGamesSchema.defaultValue();
let kvStore: KVStore = preferencesKVWithReadStatus;

interface FavoriteShelf {
  favoriteIds: readonly GameId[];
  retryFavorites?: () => void;
  retryFavoritesLoad?: () => Promise<void>;
}

let shelf: FavoriteShelf = { favoriteIds: [] };
let saving: FavoriteGames | null = null;
// Only after a failed read. The visible pins contain additions already,
// but an explicit unpin must also survive until we see the old shelf.
let removed: Set<string> | null = null;
const listeners = new Set<() => void>();

export function getFavoriteShelf(): FavoriteShelf {
  return shelf;
}

export function subscribeFavoriteShelf(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function notify(next: FavoriteShelf): void {
  shelf = next;
  for (const listener of listeners) listener();
}

/**
 * Loads the shelf at boot. Local read only; never blocks the app. Also what
 * "Reset Local Data" calls to reload the emptied record, so subscribers hear
 * about that too.
 */
export async function initFavoriteGames(kv: KVStore = preferencesKVWithReadStatus): Promise<void> {
  const loaded = await loadRecordWithStatus(favoriteGamesSchema, kv);
  kvStore = kv;
  state = loaded.value;
  removed = loaded.readable ? null : new Set();
  saving = null;
  notify({
    favoriteIds: getFavoriteGames(),
    retryFavoritesLoad: loaded.readable ? undefined : retryLoad,
  });
}

// Only before the first edit. A new pin, reset or restore owns its own
// snapshot and must not be replaced by an earlier read finishing late.
async function retryLoad() {
  if (saving || !shelf.retryFavoritesLoad) return;
  const snapshot = state;
  saving = snapshot;
  const stored = await checkedRecord(favoriteGamesSchema, null, kvStore).catch(() => null);
  if (state !== snapshot) return;
  saving = null;
  if (!stored) return;
  removed = null;
  state = stored;
  notify({ favoriteIds: getFavoriteGames() });
}

// Known to this build, not merely to the registry: a web-beta title pinned in
// the browser stays in the record, and stays off the app's shelf, the same way
// a title a future build withdraws does (app/gameChannel.ts).
const isKnownGame = (id: string): id is GameId => isAvailableGameId(id);

/**
 * The pinned games, in the order they were pinned. Ids the registry no longer
 * carries are dropped here rather than at load, so withdrawing a game from a
 * future build quietly shortens the shelf instead of offering a door to
 * nowhere — and the stored record still names it, so a game that returns
 * returns pinned.
 */
export function getFavoriteGames(): readonly GameId[] {
  return state.ids.filter(isKnownGame);
}

/**
 * Pins or unpins one game, and hands back the shelf as it now stands so the
 * caller can put it on screen without reading this module back.
 *
 * A new pin goes to the END. Pinning one game must not move the others: this
 * shelf was arranged by the player, and one that reshuffled itself on every
 * addition would be a ranking rather than a shelf.
 */
export function toggleFavoriteGame(gameId: GameId): readonly GameId[] {
  const pinned = state.ids.includes(gameId);
  if (pinned) removed?.add(gameId);
  const ids = pinned
    ? state.ids.filter((id) => id !== gameId)
    : [...state.ids, gameId].slice(-FAVORITE_GAMES_MAX);
  state = { ...state, ids };
  saveFavoriteGames();
  notify({ favoriteIds: getFavoriteGames() });
  return shelf.favoriteIds;
}

/** Retry the current choice without toggling it again. */
function saveFavoriteGames(): void {
  const snapshot = state;
  if (saving === snapshot) return;
  saving = snapshot;
  const unpinned = removed && new Set(removed);
  const merge = unpinned
    ? (stored: FavoriteGames) => {
        // A previous attempt may have written but failed verification. Keep
        // earlier pins (including unavailable games) and never add duplicates.
        const ids = new Set(stored.ids.filter((id) => !unpinned.has(id)));
        for (const id of snapshot.ids) ids.add(id);
        return { ...stored, ids: [...ids].slice(-FAVORITE_GAMES_MAX) };
      }
    : undefined;

  void savePreference(favoriteGamesSchema, snapshot, merge, kvStore).then((saved) => {
    if (snapshot !== state) return;
    saving = null;
    if (!saved) notify({ ...shelf, retryFavorites: saveFavoriteGames });
    else if (saved !== snapshot) {
      removed = null;
      state = saved;
      notify({ favoriteIds: getFavoriteGames() });
    } else if (shelf.retryFavorites) notify({ favoriteIds: shelf.favoriteIds });
  });
}

/** The app icon follows pins and reloads. Retry status alone changes no shortcuts. */
export function subscribeFavoriteGames(
  listener: (favorites: readonly GameId[]) => void,
): () => void {
  let last = shelf.favoriteIds;
  return subscribeFavoriteShelf(() => {
    if (last === shelf.favoriteIds) return;
    last = shelf.favoriteIds;
    listener(last);
  });
}

/** Test hook. */
export function resetFavoriteGamesForTesting(): void {
  state = favoriteGamesSchema.defaultValue();
  kvStore = preferencesKVWithReadStatus;
  removed = null;
  saving = null;
  shelf = { favoriteIds: [] };
  listeners.clear();
}
