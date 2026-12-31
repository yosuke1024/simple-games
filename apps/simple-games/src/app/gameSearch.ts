/**
 * What counts as a match when somebody is looking for a game by name
 * (issue #122). Match a title substring, regardless of case or of how
 * the keyboard spells the same punctuation and full-width characters.
 *
 * Tags are separate, explicit choices. Never interpret a typed title as a tag
 * or rank by the number of matches. Nothing is persisted or sent off-device.
 *
 * Tiles have the same title in every locale. Some games use a different
 * heading once opened in Japanese. Let players use either in that locale.
 * Keep case folding independent of the locale so MINESWEEPER still works
 * on a Turkish device.
 */
import type { Locale } from '../i18n';
import { availableGames } from './gameChannel';
import { hasGameTag, type GameTag } from './gameTags';
import { searchText } from './searchText';
import { GAME_CATEGORIES, type GameDefinition, type GameId } from './registry';

// Only the differences belong in the shell. i18n.test.ts checks these names
// against the game catalogs, which stay in their lazy chunks in the app.
export const JAPANESE_GAME_NAMES: Readonly<Partial<Record<GameId, string>>> = {
  sudoku: 'ナンプレ',
  minesweeper: 'マインスイーパ',
  nonogram: 'ノノグラム',
  daifugo: '大富豪',
  sevens: '七並べ',
  'old-maid': 'ババ抜き',
  'crazy-eights': 'クレイジーエイト',
  durak: 'デュラック',
  spades: 'スペード',
  'texas-holdem': 'テキサスホールデム',
  blackjack: 'ブラックジャック',
  'indian-rummy': 'インディアンラミー',
  'sliding-puzzle': 'スライドパズル',
  'mini-golf': 'ミニゴルフ',
  'shisen-sho': '四川省・二角取り',
  'go-9x9': '囲碁・九路盤',
  shogi: '将棋',
  'koi-koi': '花札・こいこい',
};

function alternateName(id: GameId, locale: Locale) {
  const name = locale === 'ja' && JAPANESE_GAME_NAMES[id];
  return name ? searchText(name) : undefined;
}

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
 * the full list. Clearing just the text preserves the chosen tags.
 */
export function searchGames(
  query: string,
  tags: readonly GameTag[] = [],
  locale: Locale = 'en',
): readonly GameDefinition[] {
  const matches = filterGames(homeOrder(), query, locale);
  return tags.length
    ? matches.filter(({ id }) => tags.every((tag) => hasGameTag(id, tag)))
    : matches;
}

/** Preserve the caller's scope and order, including the Club owner's selected games. */
export function filterGames(
  games: readonly GameDefinition[],
  query: string,
  locale: Locale = 'en',
): readonly GameDefinition[] {
  const needle = searchText(query);
  if (needle === '') return games;
  const literal = query.trim().toLowerCase();
  return games.filter(
    ({ id, title }) =>
      title.toLowerCase().includes(literal) ||
      searchText(title).includes(needle) ||
      alternateName(id, locale)?.includes(needle),
  );
}

/** Enter can choose "Sudoku" even with "Sudoku 6×6" still in the list. */
export function searchChoice(
  query: string,
  results: readonly GameDefinition[],
  locale: Locale = 'en',
) {
  const needle = searchText(query);
  if (!needle) return undefined;
  if (results.length === 1) return results[0];
  const title = results.find((game) => searchText(game.title) === needle);
  if (title) return title;
  const exact = results.filter(({ id }) => alternateName(id, locale) === needle);
  return exact.length === 1 ? exact[0] : undefined;
}
