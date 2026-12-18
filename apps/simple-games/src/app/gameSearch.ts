/**
 * What counts as a match when somebody is looking for a game by name
 * (issue #122). Match a title substring, regardless of case or of how
 * the keyboard spells the same punctuation and full-width characters.
 *
 * Deliberately no more than that: no fuzzy matching, no romaji/kana folding,
 * no tag or description index, no history, no ranking, and nothing asked of
 * the network. Somebody who types a name they already know should reach it;
 * that is the entire job, and every one of those additions would turn a
 * static filter over short strings into something that has to be kept
 * current — which is exactly what the collection home refuses to be.
 *
 * **Language does not enter into it.** Game titles are proper nouns, identical
 * in every locale (registry.ts), so "the localized title" and "the title" are
 * the same string and nothing here has to know which language is on screen.
 * That is also why the folding is `toLowerCase` and not `toLocaleLowerCase`:
 * under a Turkish locale the latter maps `I` to `ı`, and a player typing
 * "MINESWEEPER" would stop matching Minesweeper. The titles are Latin proper
 * nouns; the locale-invariant mapping is the correct one for them.
 */
import { availableGames } from './gameChannel';
import { searchText } from './searchText';
import { GAME_CATEGORIES, type GameDefinition } from './registry';

/**
 * Every game in the order the collection home lists them — categories in
 * GAME_CATEGORIES order, registry order within each. Results keep that order
 * rather than ranking by where the match landed, so searching narrows the
 * list the player was just looking at instead of rearranging it. Derived from
 * the same two constants the home renders from, so it cannot drift from them.
 *
 * A game whose `category` is missing from GAME_CATEGORIES would be absent
 * here, exactly as it would be absent from the home; `gameSearch.test.ts`
 * pins the count against GAMES so that vanishing is loud.
 */
const homeOrder = (): readonly GameDefinition[] => {
  // Read per call rather than once at load: which titles this build offers is
  // a runtime answer (app/gameChannel.ts).
  const games = availableGames();
  return GAME_CATEGORIES.flatMap((category) =>
    games.filter((game) => game.category === category.id),
  );
};

/**
 * The games whose titles contain `query`, in home order. An empty query (or
 * one that is all whitespace) matches everything: the search screen opens on
 * the full list and typing narrows it, so clearing the field goes back to
 * every game rather than to an empty state.
 */
export function searchGames(query: string): readonly GameDefinition[] {
  return filterGames(homeOrder(), query);
}

/** Settings shows the same names in registry order, even while filtering. */
export function filterGames(
  games: readonly GameDefinition[],
  query: string,
): readonly GameDefinition[] {
  const needle = searchText(query);
  if (needle === '') return games;
  const literal = query.trim().toLowerCase();
  return games.filter(
    (game) => game.title.toLowerCase().includes(literal) || searchText(game.title).includes(needle),
  );
}

/** Enter can choose "Sudoku" even with "Sudoku 6×6" still in the list. */
export function searchChoice(query: string, results: readonly GameDefinition[]) {
  const needle = searchText(query);
  if (!needle) return undefined;
  if (results.length === 1) return results[0];
  return results.find((game) => searchText(game.title) === needle);
}
