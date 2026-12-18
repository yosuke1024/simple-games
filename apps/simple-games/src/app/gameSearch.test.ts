/**
 * The filter behind the collection home's search (issue #122). What is worth
 * pinning here is not that `includes` works — it is the four decisions the
 * function makes on top of it: which strings it looks at, how it folds case,
 * what an empty query means, and what order the survivors come back in.
 */
import { describe, expect, it } from 'vitest';
import { GAMES, GAME_CATEGORIES } from './registry';
import { searchChoice, searchGames } from './gameSearch';

const titles = (query: string) => searchGames(query).map((game) => game.title);

// The search is over what this build offers (app/gameChannel.ts), and jsdom is
// the browser: every title but the ones in development, which no build offers.
const offered = GAMES.filter((game) => game.channel !== 'in-development');

describe('searching the collection by name', () => {
  it('matches a whole title', () => {
    // Two titles carry the word since Sudoku 6×6 joined the browser early
    // release (issue #210): registry order, the full-size board first.
    expect(titles('Sudoku')).toEqual(['Sudoku', 'Sudoku 6×6']);
  });

  it('matches part of a title, anywhere in it', () => {
    // The three patiences are exactly why the match is not anchored at the
    // front: two of them wear the word somebody is looking for in second
    // place. A fourth has worn it since Peg Solitaire joined the browser
    // early release (docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md):
    // home order, so it follows Mahjong Solitaire on the puzzle shelf.
    expect(titles('Solitaire')).toEqual([
      'Solitaire',
      'Spider Solitaire',
      'Mahjong Solitaire',
      'Peg Solitaire',
    ]);
    expect(titles('sweep')).toEqual(['Minesweeper']);
  });

  it('ignores case in either direction', () => {
    expect(titles('SPIDER')).toEqual(['Spider Solitaire']);
    expect(titles('freecell')).toEqual(['FreeCell']);
    expect(titles('fReEcElL')).toEqual(['FreeCell']);
  });

  it('matches a title that is a number', () => {
    expect(titles('2048')).toEqual(['2048']);
  });

  it('accepts the same titles typed with ordinary or full-width keyboard characters', () => {
    expect(titles('２０４８')).toEqual(['2048']);
    expect(titles('ＳＵＤＯＫＵ　６ｘ６')).toEqual(['Sudoku 6×6']);
    expect(titles('6 X 6')).toEqual(['Sudoku 6×6']);
    expect(titles("knight's")).toEqual(['Knight’s Tour']);
    expect(titles('tic  tac toe')).toEqual(['Nested Tic-Tac-Toe']);
    expect(titles('hit&blow')).toEqual(['Hit & Blow']);
  });

  it('can submit a sole match or a full title, never a guess', () => {
    const choice = (query: string) => searchChoice(query, searchGames(query))?.title;
    expect(choice('ｓｕｄｏｋｕ')).toBe('Sudoku');
    expect(choice('6x6')).toBe('Sudoku 6×6');
    expect(choice('sud')).toBeUndefined();
    expect(choice('')).toBeUndefined();
    expect(choice('no title')).toBeUndefined();
  });

  it('still finds every title by the exact text displayed on its tile', () => {
    for (const game of offered) expect(searchGames(game.title)).toContain(game);
  });

  it('ignores the whitespace around the query, and the query that is only whitespace', () => {
    expect(titles('  hearts ')).toEqual(['Hearts']);
    expect(searchGames('   ')).toHaveLength(offered.length);
  });

  it('returns nothing for a name no game has', () => {
    expect(searchGames('zebra')).toEqual([]);
  });

  /**
   * The screen opens on this list and narrows it as somebody types, so an
   * empty query has to be every game rather than an empty state. It is also
   * the check that no game falls out of search entirely: a game whose
   * `category` is missing from GAME_CATEGORIES would be absent here, exactly
   * as it would be absent from the home.
   */
  it('returns every game, once, while nothing is typed', () => {
    const all = searchGames('');
    expect(all).toHaveLength(offered.length);
    expect(new Set(all.map((game) => game.id)).size).toBe(offered.length);
  });

  it('keeps the order the home lists them in: categories, then registry order', () => {
    const homeOrder = GAME_CATEGORIES.flatMap((category) =>
      offered.filter((game) => game.category === category.id).map((game) => game.title),
    );
    expect(titles('')).toEqual(homeOrder);
    // And a filtered list is that same order with the misses removed — never
    // re-ranked by where the match landed in the title.
    expect(titles('e')).toEqual(homeOrder.filter((title) => title.toLowerCase().includes('e')));
  });

  /**
   * Turkish is the one locale where case folding is not a detail: its own
   * rules map `I` to `ı`, which would leave somebody who typed in capitals
   * with no Minesweeper at all. Titles are Latin proper nouns, so the
   * locale-invariant fold is the correct one — and this is the test that
   * fails if `toLocaleLowerCase` is ever "fixed" back in.
   */
  it('folds case the same way whatever the device language is', () => {
    expect(titles('MINESWEEPER')).toEqual(['Minesweeper']);
    expect(titles('LUDO')).toEqual(['Ludo']);
  });
});
