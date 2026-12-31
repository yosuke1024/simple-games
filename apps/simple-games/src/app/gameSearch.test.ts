/**
 * The filter behind the collection home's search (issue #122). What is worth
 * pinning here is not that `includes` works — it is the four decisions the
 * function makes on top of it: which strings it looks at, how it folds case,
 * what an empty query means, and what order the survivors come back in.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Capacitor } from '@capacitor/core';
import { INTERNAL_BUILD } from './internalGames';
import { GAME_TAGS, hasGameTag } from './gameTags';
import { isNearbyGameId } from './nearbyGameIds';
import { GAMES, GAME_CATEGORIES } from './registry';
import { filterGames, JAPANESE_GAME_NAMES, searchChoice, searchGames } from './gameSearch';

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

describe('searching by the name on the Japanese game home', () => {
  const matches = (query: string) => searchGames(query, [], 'ja');

  it('opens each game by its Japanese heading and keeps its original tile', () => {
    for (const [id, name] of Object.entries(JAPANESE_GAME_NAMES)) {
      const results = matches(name);
      expect(
        results.filter((game) => game.id === id),
        name,
      ).toHaveLength(1);
      expect(searchChoice(name, results, 'ja'), name).toBe(offered.find((g) => g.id === id));
    }
  });

  it('finds the Japanese heading or part of it and still accepts the title on the tile', () => {
    expect(matches('　ﾅﾝﾌﾟﾚ　').map((g) => g.id)).toEqual(['sudoku']);
    expect(matches('ＳＵＤＯＫＵ').map((g) => g.id)).toEqual(['sudoku', 'sudoku-6x6']);
    expect(matches('富豪').map((g) => g.title)).toEqual(['Daifugo']);
    expect(matches('ﾊﾞﾊﾞ抜き').map((g) => g.title)).toEqual(['Old Maid']);
    expect(matches('ド').map((g) => g.title)).toEqual(['Spades', 'Sliding Puzzle']);
    expect(searchChoice('ド', matches('ド'), 'ja')).toBeUndefined();
    expect(searchGames('ナンプレ', [], 'en')).toEqual([]);
    expect(matches('数独')).toEqual([]);
  });

  it('narrows the supplied list and the selected tags without adding games or changing order', () => {
    const subset = [...matches('ド')].reverse();
    expect(filterGames(subset, 'ド', 'ja')).toEqual(subset);
    expect(filterGames(subset, '七並べ', 'ja')).toEqual([]);
    expect(searchGames('ババ抜き', ['oneHand', 'twoPlayers'], 'ja').map((g) => g.id)).toEqual([
      'old-maid',
    ]);
    expect(searchGames('ババ抜き', ['daily'], 'ja')).toEqual([]);
    expect(matches('　')).toEqual(searchGames(''));
  });

  it('keeps both withheld games out of Japanese searches in the iOS app', () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('ios');
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    try {
      expect(matches('ブラックジャック')).toEqual([]);
      expect(matches('ホールデム')).toEqual([]);
      expect(matches('七並べ').map((g) => g.id)).toEqual(['sevens']);
    } finally {
      vi.restoreAllMocks();
    }
  });
});

describe('filtering the collection by multiple tags', () => {
  it('gives every available title at least one tag, without reordering or duplicating it', () => {
    const all = searchGames('');
    const covered = new Set<string>();
    for (const tag of GAME_TAGS) {
      const matches = searchGames('', [tag]);
      expect(matches.length).toBeGreaterThan(0);
      expect(matches.length).toBeLessThan(all.length);
      expect(matches).toEqual(all.filter(({ id }) => hasGameTag(id, tag)));
      matches.forEach(({ id }) => covered.add(id));
    }
    expect(covered).toEqual(new Set(all.map(({ id }) => id)));
  });

  it('intersects the chosen tags and the folded title, including when the title is empty', () => {
    const tags = ['quick', 'oneHand'] as const;
    const results = searchGames('', tags);
    expect(results).toEqual(searchGames('  ', ['oneHand', 'quick', 'quick']));
    expect(results).toEqual(
      searchGames('', ['oneHand']).filter((game) => hasGameTag(game.id, 'quick')),
    );
    expect(searchGames('ｍｅｍｏｒｙ', tags).map((g) => g.id)).toEqual(['memory-match']);
    expect(searchGames('chess', tags)).toEqual([]);
    expect(
      searchGames('Four', ['quick', 'thinking', 'oneHand', 'twoPlayers', 'intuitive']).map(
        (g) => g.id,
      ),
    ).toEqual(['connect-four']);
    expect(searchChoice('', results)).toBeUndefined();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    ['web', 85, 32, ['blackjack', 'connect-four', 'mini-golf', 'nim']],
    [
      'android',
      INTERNAL_BUILD ? 85 : 80,
      INTERNAL_BUILD ? 32 : 28,
      INTERNAL_BUILD
        ? ['blackjack', 'connect-four', 'mini-golf', 'nim']
        : ['blackjack', 'connect-four', 'nim'],
    ],
    [
      'ios',
      INTERNAL_BUILD ? 83 : 78,
      INTERNAL_BUILD ? 30 : 26,
      INTERNAL_BUILD ? ['connect-four', 'mini-golf', 'nim'] : ['connect-four', 'nim'],
    ],
  ] as const)(
    'intersects every tag combination within the %s catalogue',
    (platform, all, paired, ids) => {
      vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);
      vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(platform !== 'web');
      const catalogue = searchGames('');
      expect(catalogue).toHaveLength(all);
      expect(searchGames('', ['twoPlayers'])).toHaveLength(paired);
      expect(
        searchGames('', ['quick', 'oneHand', 'twoPlayers'])
          .map((g) => g.id)
          .sort(),
      ).toEqual(ids);
      const singles = GAME_TAGS.map((tag) => new Set(searchGames('', [tag]).map((g) => g.id)));
      for (let mask = 0; mask < 2 ** GAME_TAGS.length; mask++) {
        const selected = GAME_TAGS.filter((_, index) => mask & (1 << index));
        const common = singles.filter((_, index) => mask & (1 << index));
        const expected = catalogue.filter(({ id }) => common.every((set) => set.has(id)));
        expect(searchGames('', selected), selected.join(', ')).toEqual(expected);
      }
    },
  );

  it('checks two-player tags on Chromium 88 without matching inherited object keys', () => {
    // Object.hasOwn was only added in Chromium 93.
    const guard = vi.spyOn(Object, 'hasOwn').mockImplementation(() => {
      throw new Error('Object.hasOwn is unavailable');
    });
    const checks = ['chess', 'shogi', 'shisen-sho', 'constructor', '__proto__'].map(isNearbyGameId);
    guard.mockRestore();
    expect(checks).toEqual([true, true, false, false, false]);
  });

  it('uses nearby support for two players and includes individual-only dailies', () => {
    expect(searchGames('', ['twoPlayers'])).toEqual(
      searchGames('').filter(({ id }) => isNearbyGameId(id)),
    );
    const daily = searchGames('', ['daily']).map(({ id }) => id);
    expect(daily).toEqual(
      expect.arrayContaining(['sudoku', 'echo-pads', 'number-recall', 'minesweeper']),
    );
    expect(daily).not.toContain('connect-four');
  });
});

describe('early access games', () => {
  afterEach(() => vi.restoreAllMocks());
  it.each([
    ['ミニゴルフ', 'mini-golf'],
    ['四川省', 'shisen-sho'],
    ['二角取り', 'shisen-sho'],
    ['囲碁', 'go-9x9'],
    ['九路盤', 'go-9x9'],
    ['将棋', 'shogi'],
    ['花札', 'koi-koi'],
    ['こいこい', 'koi-koi'],
  ] as const)('searches %s on the web and the internal app', (name, id) => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(false);
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('web');
    expect(searchGames(name, [], 'ja').map((game) => game.id)).toEqual([id]);
    expect(searchGames(name, [id === 'mini-golf' ? 'daily' : 'thinking'], 'ja')).toHaveLength(1);
    expect(searchGames(name, ['twoPlayers'], 'ja')).toHaveLength(id === 'shisen-sho' ? 0 : 1);
    vi.mocked(Capacitor.isNativePlatform).mockReturnValue(true);
    vi.mocked(Capacitor.getPlatform).mockReturnValue('android');
    expect(searchGames(name, [], 'ja').map((g) => g.id)).toEqual(INTERNAL_BUILD ? [id] : []);
  });
});
