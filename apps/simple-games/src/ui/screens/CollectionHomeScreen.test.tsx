/**
 * The home screen's tagline claims offline play, which is true of the Android
 * app and not of the web build: the browser downloads the assets on a first
 * visit (docs/WEB_VERSION.md). One source ships both, so the claim is gated on
 * the platform, and this pins it in place.
 *
 * It also pins which tagline: the collection shares the `tagline` the games
 * show, rather than a line of its own that claimed the app cost nothing at all
 * (docs/BRAND.md,「表現ルール」).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { searchGames } from '../../app/gameSearch';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { capacitorMock, appMock } = vi.hoisted(() => {
  type Listener = (event: unknown) => void;
  const listeners = new Map<string, Set<Listener>>();
  return {
    // 'web' is jsdom's own answer; 'android' and 'ios' are the two apps.
    capacitorMock: { platform: 'web' as 'web' | 'android' | 'ios' },
    appMock: {
      listeners,
      /** Delivers one plugin event to every listener the screen registered. */
      fire(name: string, event: unknown) {
        for (const listener of listeners.get(name) ?? []) listener(event);
      },
      App: {
        addListener: vi.fn((name: string, listener: Listener) => {
          if (!listeners.has(name)) listeners.set(name, new Set());
          listeners.get(name)!.add(listener);
          return Promise.resolve({
            remove: () => {
              listeners.get(name)?.delete(listener);
            },
          });
        }),
        minimizeApp: vi.fn(() => Promise.resolve()),
        exitApp: vi.fn(() => Promise.resolve()),
      },
    },
  };
});

vi.mock('@capacitor/core', () => ({
  Capacitor: {
    isNativePlatform: () => capacitorMock.platform !== 'web',
    getPlatform: () => capacitorMock.platform,
  },
}));

// The screen owns Android's hardware back for the collection (issue #122):
// searching closes the search, and the home is where back leaves the app. The
// real plugin cannot load beside the `@capacitor/core` stub above, which
// provides no `registerPlugin` — and the point here is what the shell decides
// anyway, not what Android sends.
vi.mock('@capacitor/app', () => ({ App: appMock.App }));

// The real homeShortcut module (services/homeShortcut/homeShortcut.ts)
// transitively imports plugin.ts, which calls `registerPlugin` at module
// scope — a name the stub above does not provide. Stubbing the whole module
// sidesteps that entirely, and lets each test say what the shell decided at
// boot without touching Capacitor at all.
const { homeShortcutsAvailable, requestHomeShortcut } = vi.hoisted(() => ({
  homeShortcutsAvailable: vi.fn(),
  requestHomeShortcut: vi.fn(),
}));

vi.mock('../../services/homeShortcut/homeShortcut', () => ({
  homeShortcutsAvailable,
  requestHomeShortcut,
}));

// Besides the real web-beta titles (today the five of
// docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md, the five of
// docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md and
// the five of
// docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md;
// no real title is in development today, since Nos. 47–51 became playable on
// 2026-10-22), the registry this file sees carries one synthetic title on each
// channel: a released game's shape under an id and title of its own, appended
// last. They keep the tests below from going vacuous on any day no registry
// title is on a channel (as from 2026-10-02 until the 2026-10-17 five arrived,
// and for the in-development channel from 2026-10-22). Every importer here
// shares the list.
vi.mock('../../app/registry', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../app/registry')>();
  const synthetic = {
    ...actual.GAMES.find((game) => game.id === 'sudoku')!,
    id: 'synthetic-beta',
    title: 'Synthetic Beta',
    channel: 'web-beta',
  } as unknown as (typeof actual.GAMES)[number];
  const syntheticInDevelopment = {
    ...actual.GAMES.find((game) => game.id === 'sudoku')!,
    id: 'synthetic-in-development',
    title: 'Synthetic In Development',
    channel: 'in-development',
  } as unknown as (typeof actual.GAMES)[number];
  return { ...actual, GAMES: [...actual.GAMES, synthetic, syntheticInDevelopment] };
});

import {
  getFavoriteGames,
  initFavoriteGames,
  resetFavoriteGamesForTesting,
  toggleFavoriteGame,
} from '../../app/favoriteGames';
import {
  initRecentGames,
  recordGameOpened,
  resetRecentGamesForTesting,
} from '../../app/recentGames';
import {
  initCategoryDisclosure,
  resetCategoryDisclosureForTesting,
} from '../../app/categoryDisclosure';
import { GAMES, GAME_CATEGORIES, type GameId } from '../../app/registry';
import { en } from '../../i18n/locales/en';
import { SettingsProvider } from '../../state/SettingsContext';
import { createMemoryKV } from '../../storage/kv';
import { settingsSchema } from '../../storage/schemas';
import {
  CollectionHomeScreen,
  GAME_MENU_MOVE_PX,
  GAME_MENU_PRESS_MS,
  GAME_MENU_SCROLL_PX,
} from './CollectionHomeScreen';

function renderHome(
  onOpenGame: (gameId: GameId) => void = () => undefined,
  initialSettings = settingsSchema.defaultValue(),
) {
  return render(
    <SettingsProvider initialSettings={initialSettings}>
      <CollectionHomeScreen
        onOpenGame={onOpenGame}
        onOpenSettings={() => undefined}
        onOpenClub={() => undefined}
        clubConnections={[]}
      />
    </SettingsProvider>,
  );
}

beforeEach(() => {
  capacitorMock.platform = 'web';
  appMock.listeners.clear();
  appMock.App.addListener.mockClear();
  appMock.App.minimizeApp.mockClear();
  appMock.App.exitApp.mockClear();
  resetRecentGamesForTesting();
  resetFavoriteGamesForTesting();
  resetCategoryDisclosureForTesting();
  // Off by default, like every build the launcher cannot pin to.
  homeShortcutsAvailable.mockReset().mockReturnValue(false);
  requestHomeShortcut.mockReset().mockResolvedValue(true);
});

afterEach(() => {
  cleanup();
});

it('keeps every button, draws near the viewport once, and promotes new matches immediately', () => {
  const watching = new Set<Element>();
  let intersect!: (el: Element) => void;
  vi.stubGlobal('innerWidth', 360);
  vi.stubGlobal('innerHeight', 640);
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(onEntries: (entries: { target: Element; isIntersecting: boolean }[]) => void) {
        intersect = (target) => onEntries([{ target, isIntersecting: true }]);
      }
      observe(el: Element) {
        watching.add(el);
      }
      unobserve(el: Element) {
        watching.delete(el);
      }
    },
  );
  try {
    const { container, unmount } = renderHome();
    const all = container.querySelectorAll('.game-cell');
    const first = all[0]!;
    const last = all[all.length - 1]!;
    expect(all.length).toBeGreaterThan(20);
    expect(first.querySelector('svg')).not.toBeNull();
    expect(last.querySelector('.game-artwork')).toBeNull();
    expect(watching.has(last)).toBe(true);
    act(() => intersect(last));
    expect(last.querySelector('.game-artwork')).not.toBeNull();
    expect(watching.has(last)).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: en.searchGames }));
    expect(watching.has(all[all.length - 2]!)).toBe(false);
    const results = container.querySelectorAll<HTMLElement>('#game-search-results .game-cell');
    const pane = container.querySelector('.game-search-pane')!;
    expect(pane).toContainElement(screen.getByRole('search'));
    expect(pane).toContainElement(results[0]!);
    expect(pane).not.toContainElement(screen.getByRole('contentinfo'));
    const match = results[results.length - 1]!;
    expect(watching.has(match)).toBe(true);
    const value = match.querySelector('.game-cell-title')!.textContent;
    fireEvent.change(screen.getByRole('searchbox'), { target: { value } });
    expect(match).toBeInTheDocument();
    expect(match.querySelector('.game-artwork')).not.toBeNull();
    unmount();
    expect(watching.size).toBe(0);
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('collection tagline', () => {
  it('claims offline play on the app build, without claiming the app is free of charge', () => {
    capacitorMock.platform = 'android';
    renderHome();
    expect(screen.getByText('Works offline. No account. No paywalls.')).toBeInTheDocument();
  });

  /**
   * The gate is on the collection's claim about the thing being used right
   * now. The app card on the same screen also says "offline" — about the app
   * it points at, which really is offline from its first launch
   * (docs/WEB_VERSION.md「アプリへの送客」). So the broad match this test used
   * to make would now only ever find the card: the line is named directly,
   * and the broad match is kept as "no OTHER offline claim on this screen",
   * which is the part that was actually guarding anything.
   */
  it('is absent on the web build, which needs a download on a first visit', () => {
    renderHome();
    expect(screen.queryByText('Works offline. No account. No paywalls.')).not.toBeInTheDocument();
    const offlineClaims = screen.queryAllByText(/offline/i);
    expect(offlineClaims.filter((element) => !element.closest('.app-store-card'))).toEqual([]);
  });
});

/**
 * Every card is named by its title and optional beta mark. Decorative board
 * artwork may contain numbers, but must never enter the accessible name.
 */
/**
 * What the browser's home shows: every registry title but the ones in
 * development (`channel: 'in-development'`), which no build offers
 * (app/gameChannel.ts). jsdom is the browser, so this is the list the tests
 * below expect by default; the app's narrower list is spelt out where a test
 * sets `capacitorMock.platform`.
 */
const shown = GAMES.filter((game) => game.channel !== 'in-development');
const cardText = (element: Element) => {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('[aria-hidden="true"]').forEach((art) => art.remove());
  return copy.textContent;
};
const cardsIn = (region: HTMLElement) =>
  within(region)
    .getAllByRole('button')
    .filter((button) => button.matches('.game-cell, .game-row'))
    .map(cardText);
const cardFor = (game: (typeof GAMES)[number]) =>
  `${game.title}${game.channel === 'web-beta' ? ' BETA' : ''}`;
/** What the card is called: the title, plus the BETA mark a web-beta title wears. */
const nameOf = (game: (typeof GAMES)[number]) =>
  game.channel === 'web-beta' ? `${game.title} BETA` : game.title;

/**
 * The list as the categories lay it out: each section's heading, then that
 * section's games in registry order. Deriving it from the registry keeps the
 * expectation honest for any game count — what it pins is the shape.
 */
const sectionedList = GAME_CATEGORIES.flatMap((category) => [
  en[category.headingKey],
  ...shown.filter((game) => game.category === category.id).map(cardFor),
]);

describe('the game list', () => {
  it('shows every game exactly once on both builds', () => {
    renderHome();
    // Compare the whole multiset in one accessibility query, including duplicates.
    expect(cardsIn(screen.getByRole('navigation', { name: 'Games' })).sort()).toEqual(
      shown.map(cardFor).sort(),
    );
  });

  it('groups the grid by category, keeping registry order within each section', () => {
    renderHome();
    const list = screen.getByRole('navigation', { name: 'Games' });
    // Headings and cards in document order. A game whose category is missing
    // from GAME_CATEGORIES would be absent here; one listed under a duplicate
    // category id would appear twice — either way this comparison fails.
    const rendered = Array.from(list.querySelectorAll('.category-name, .game-cell')).map(cardText);
    expect(rendered).toEqual(sectionedList);
  });
});

/**
 * The browser version's early-release channel (docs/WEB_VERSION.md「先行公開
 * (ベータ)」, issue #194). A `channel: 'web-beta'` title is a real door in the
 * browser, marked as beta, and no door at all on the app — not on a shelf, not
 * in a section, not in the search, and not through a record that names it.
 * One build renders both; the platform decides (app/gameChannel.ts).
 */
describe('web-beta titles', () => {
  const beta = GAMES.filter((game) => game.channel === 'web-beta');
  const released = GAMES.filter((game) => !game.channel);

  it('exist in this registry (a synthetic one, and the real ones when there are any), so the tests below are not vacuous', () => {
    // Frost Route and River Cargo, the last real betas, graduated on 2026-11-07.
    // The synthetic title keeps the beta UI contract independent of that list.
    expect(beta.map((game) => game.id)).toEqual(['synthetic-beta']);
    expect(released.length).toBeGreaterThan(20);
  });

  it('are listed in the browser, wearing the BETA mark, beside the released titles', () => {
    renderHome();
    for (const game of beta) {
      const card = screen.getByRole('button', { name: `${game.title} BETA` });
      expect(cardText(card)).toBe(cardFor(game));
    }
    for (const game of released) {
      expect(screen.getByRole('button', { name: game.title }).textContent).not.toContain('BETA');
    }
  });

  it('are absent from the app build, whose sections hold exactly the released titles', () => {
    capacitorMock.platform = 'android';
    renderHome();
    for (const game of beta) {
      expect(screen.queryByRole('button', { name: nameOf(game) })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: game.title })).not.toBeInTheDocument();
    }
    const list = screen.getByRole('navigation', { name: 'Games' });
    expect(cardsIn(list)).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        released.filter((game) => game.category === category.id).map(cardFor),
      ),
    );
  });

  it('do not reach the app through a pinned or recent record either', async () => {
    // A browser backup restored onto a phone, or the same device store read by
    // both builds: the record names the beta title, the app's shelves do not.
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    const first = beta[0]!;
    capacitorMock.platform = 'web';
    toggleFavoriteGame(first.id);
    recordGameOpened(first.id);
    capacitorMock.platform = 'android';
    renderHome();
    expect(screen.queryByRole('navigation', { name: 'Favorites' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Recently played' })).not.toBeInTheDocument();
  });

  it('are searchable in the browser and not on the app', async () => {
    const first = beta[0]!;
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Search games' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search games' }), first.title);
    expect(screen.getByRole('button', { name: `${first.title} BETA` })).toBeInTheDocument();
    cleanup();

    capacitorMock.platform = 'android';
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Search games' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search games' }), first.title);
    expect(screen.getByRole('status')).toHaveTextContent('No games match.');
  });
});

/**
 * The titles the iOS app leaves out (`unavailableOn: 'ios'`,
 * app/iosWithheldGames.ts): released on Android and in the browser, and no
 * door at all in the iOS app — not on a shelf, not in a section or its count,
 * not in the search, and not through a pinned or recent record a backup from
 * Android brought along. One build renders both apps; the platform decides
 * (app/gameChannel.ts).
 */
describe('titles the iOS app leaves out', () => {
  const withheld = GAMES.filter((game) => game.unavailableOn === 'ios');
  const released = GAMES.filter((game) => !game.channel);
  const cards = released.filter((game) => game.category === 'cards');
  const cardsSection = () =>
    screen.getByRole('button', { name: new RegExp(`^${en.categoryCards} \\d+$`) });
  const cardsShelf = () => cardsIn(document.getElementById('category-cards-games')!);

  it('are Blackjack and Texas Hold’em, both card games, so the tests below are not vacuous', () => {
    expect(withheld.map((game) => game.id)).toEqual(['texas-holdem', 'blackjack']);
    expect(withheld.every((game) => game.category === 'cards')).toBe(true);
    expect(cards).toHaveLength(16);
  });

  it('have no card in the iOS app, whose Cards section lists the other fourteen', () => {
    capacitorMock.platform = 'ios';
    renderHome();
    for (const game of withheld) {
      expect(screen.queryByRole('button', { name: game.title })).not.toBeInTheDocument();
    }
    expect(cardsSection()).toHaveAccessibleName(`${en.categoryCards} 14`);
    expect(cardsShelf()).toEqual(
      cards.filter((game) => !game.unavailableOn).map((game) => game.title),
    );
    expect(cardsShelf()).toHaveLength(14);
    // Every section holds exactly the released titles less these two.
    const list = screen.getByRole('navigation', { name: 'Games' });
    expect(cardsIn(list)).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        released
          .filter((game) => game.category === category.id && !game.unavailableOn)
          .map(cardFor),
      ),
    );
  });

  it.each(['android', 'web'] as const)('are on the %s build’s Cards section', (platform) => {
    capacitorMock.platform = platform;
    renderHome();
    for (const game of withheld) {
      expect(screen.getByRole('button', { name: game.title })).toBeInTheDocument();
    }
    expect(cardsSection()).toHaveAccessibleName(`${en.categoryCards} 16`);
    expect(cardsShelf()).toEqual(cards.map((game) => game.title));
  });

  it('are not found by the iOS app’s search, by any part of their names', async () => {
    const user = userEvent.setup();
    capacitorMock.platform = 'ios';
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Search games' }));
    for (const query of ['Blackjack', 'Texas', 'Hold']) {
      const field = screen.getByRole('searchbox', { name: 'Search games' });
      await user.clear(field);
      await user.type(field, query);
      expect(screen.getByRole('status'), query).toHaveTextContent('No games match.');
      for (const game of withheld) {
        expect(screen.queryByRole('button', { name: game.title }), query).not.toBeInTheDocument();
      }
    }
  });

  it('are found by the Android app’s search', async () => {
    const user = userEvent.setup();
    capacitorMock.platform = 'android';
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Search games' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search games' }), 'Blackjack');
    expect(screen.getByRole('button', { name: 'Blackjack' })).toBeInTheDocument();
    await user.clear(screen.getByRole('searchbox', { name: 'Search games' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search games' }), 'Hold');
    expect(screen.getByRole('button', { name: 'Texas Hold’em' })).toBeInTheDocument();
  });

  it('do not reach the iOS app through a pinned or recent record either', async () => {
    // A backup from Android restored onto an iPhone: one title pinned, the
    // other recently played (the recent row leaves out what is pinned).
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    capacitorMock.platform = 'android';
    toggleFavoriteGame('blackjack');
    recordGameOpened('texas-holdem');
    capacitorMock.platform = 'ios';
    renderHome();
    expect(screen.queryByRole('navigation', { name: 'Favorites' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Recently played' })).not.toBeInTheDocument();
    for (const game of withheld) {
      expect(screen.queryByRole('button', { name: game.title })).not.toBeInTheDocument();
    }
    cleanup();

    // The same records on Android: both shelves show them.
    capacitorMock.platform = 'android';
    renderHome();
    expect(cardsIn(screen.getByRole('navigation', { name: 'Favorites' }))).toEqual(['Blackjack']);
    expect(cardsIn(screen.getByRole('navigation', { name: 'Recently played' }))).toEqual([
      'Texas Hold’em',
    ]);
  });
});

/**
 * A title still in development (`channel: 'in-development'`): a scaffold with
 * no game behind it, offered on no build at all (app/gameChannel.ts;
 * docs/WEB_VERSION.md「遊べるものだけを出す」). Not on a shelf, not in a section,
 * not a search result — on the browser's home no more than on the app's — and
 * never a BETA tile, which is what it would be on the beta channel.
 */
describe('in-development titles', () => {
  const building = GAMES.filter((game) => game.channel === 'in-development');

  it('exist in this registry (a synthetic one, and the real ones whenever there are any), so the tests below are not vacuous', () => {
    // The real list is app/gameChannel.test.ts's golden — Falling Blocks
    // since 2026-10-29 and Marble Weave since 2026-11-03 (Nos. 47–51
    // moved to the beta channel on 2026-10-22, Backgammon on 2026-11-03); the
    // synthetic title is appended by the mock above, and is what the tests
    // below exercise.
    expect(building.map((game) => game.id)).toEqual([
      'falling-blocks',
      'marble-weave',
      'synthetic-in-development',
    ]);
  });

  it.each([
    ['the browser', false],
    ['the app', true],
  ])('are on no shelf, in no section and in no search result on %s', async (_build, native) => {
    capacitorMock.platform = native ? 'android' : 'web';
    const user = userEvent.setup();
    renderHome();
    const list = screen.getByRole('navigation', { name: 'Games' });
    for (const game of building) {
      expect(screen.queryByRole('button', { name: game.title })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: `${game.title} BETA` })).not.toBeInTheDocument();
      expect(cardsIn(list)).not.toContain(cardFor(game));
    }
    await user.click(screen.getByRole('button', { name: 'Search games' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search games' }), building[0]!.title);
    expect(screen.getByRole('status')).toHaveTextContent('No games match.');
  });
});

/**
 * The shortcut row is what lets the list below stay in a fixed order as the
 * collection grows. It has to earn that by staying a shortcut: absent until
 * there is something to shortcut to, and never a second copy of the list.
 */
describe('recently played', () => {
  it('is absent on a fresh install rather than showing an empty section', async () => {
    await initRecentGames(createMemoryKV());
    renderHome();
    expect(screen.queryByRole('navigation', { name: 'Recently played' })).not.toBeInTheDocument();
  });

  it('shows the games last opened, newest first', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    recordGameOpened('water-sort');
    renderHome();

    const shortcuts = screen.getByRole('navigation', { name: 'Recently played' });
    expect(cardsIn(shortcuts)).toEqual(['Water Sort', 'Sudoku']);
  });

  it('leaves the full list complete and in section order', async () => {
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    renderHome();

    const all = screen.getByRole('navigation', { name: 'Games' });
    expect(cardsIn(all)).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        shown.filter((game) => game.category === category.id).map(cardFor),
      ),
    );
  });
});

/**
 * The pinned shelf (issue #109). The recent row above answers "where was I";
 * this one answers "keep this here", which nothing else on the home can. What
 * these pin down is that it stays a shelf and not a second status board: it is
 * absent until somebody puts something on it, it never reorders itself, and
 * the full list below is unchanged by any of it.
 */
const tileFor = (title: string) => screen.getAllByRole('button', { name: title })[0]!;

/** A long press: the press, the threshold passing, and the finger coming up. */
function longPress(target: HTMLElement) {
  vi.useFakeTimers();
  try {
    fireEvent.pointerDown(target);
    act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
    fireEvent.pointerUp(target);
    // The click the release generates. It arrives with the sheet already on
    // screen, which is the whole reason GameActionSheet swallows it.
    fireEvent.click(target);
  } finally {
    vi.useRealTimers();
  }
}

describe('favorites', () => {
  it('keeps a failed pin, search and focus while retrying the save', async () => {
    const kv = createMemoryKV();
    await initFavoriteGames(kv);
    const write = vi.spyOn(kv, 'set').mockRejectedValueOnce(new Error('full'));
    const user = userEvent.setup();
    renderHome();
    await openSearch(user);
    await user.type(searchField(), 'sudo');
    const tile = tileFor('Sudoku');
    await act(async () => {
      fireEvent.contextMenu(tile);
    });
    await user.click(screen.getByRole('button', { name: 'Add to Favorites' }));
    const retry = await screen.findByRole('button', { name: 'Try again' });
    expect(tile).toHaveFocus();
    expect(tile.nextElementSibling).toContainElement(retry);
    expect(searchField()).toHaveValue('sudo');
    await user.click(retry);
    await waitFor(() => expect(retry).not.toBeInTheDocument());
    expect(tile).toHaveFocus();
    expect(write).toHaveBeenCalledTimes(2);
    expect(write.mock.calls[0]).toEqual(write.mock.calls[1]);
    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  it('offers the last retry on returning home and updates the shelf when older pins return', async () => {
    const kv = createMemoryKV({
      'sg.favorites': JSON.stringify({ schemaVersion: 1, ids: ['sudoku'] }),
    });
    const read = vi.spyOn(kv, 'get').mockRejectedValue(new Error('locked'));
    await initFavoriteGames(kv);
    toggleFavoriteGame('hearts');
    const user = userEvent.setup();
    const { unmount } = renderHome();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    unmount();
    read.mockRestore();
    renderHome();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    const shelf = screen.getByRole('navigation', { name: 'Favorites' });
    await waitFor(() => expect(cardsIn(shelf)).toEqual(['Sudoku', 'Hearts']));
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('is absent until something is pinned, rather than showing an empty section', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();
    expect(screen.queryByRole('navigation', { name: 'Favorites' })).not.toBeInTheDocument();
    expect(screen.queryByText('Favorites')).not.toBeInTheDocument();
  });

  it('shows the pinned games in the order they were pinned', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('water-sort');
    toggleFavoriteGame('sudoku');
    renderHome();

    const shelf = screen.getByRole('navigation', { name: 'Favorites' });
    expect(cardsIn(shelf)).toEqual(['Water Sort', 'Sudoku']);
  });

  it('comes first: favorites, then recently played, then the categories', async () => {
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    recordGameOpened('hearts');
    renderHome();

    const landmarks = screen
      .getAllByRole('navigation')
      .map((nav) => nav.getAttribute('aria-label') ?? nav.querySelector('h2')?.textContent);
    expect(landmarks).toEqual(['Favorites', 'Recently played', 'Games']);
  });

  it('leaves the full list complete: a pinned game keeps its place in its category', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    renderHome();

    const all = screen.getByRole('navigation', { name: 'Games' });
    expect(cardsIn(all)).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        shown.filter((game) => game.category === category.id).map(cardFor),
      ),
    );
  });

  /**
   * The two blocks would otherwise duplicate each other in exactly the common
   * case — the game somebody pins is the game they last played — and spend the
   * recent row's two slots on doors that are already open one line above.
   */
  it('drops a pinned game from the recent row instead of listing it twice', async () => {
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    recordGameOpened('hearts');
    toggleFavoriteGame('hearts');
    renderHome();

    expect(cardsIn(screen.getByRole('navigation', { name: 'Favorites' }))).toEqual(['Hearts']);
    expect(cardsIn(screen.getByRole('navigation', { name: 'Recently played' }))).toEqual([
      'Sudoku',
    ]);
  });

  it('hides the recent row entirely when every game in it is pinned', async () => {
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    recordGameOpened('sudoku');
    toggleFavoriteGame('sudoku');
    renderHome();

    expect(screen.queryByRole('navigation', { name: 'Recently played' })).not.toBeInTheDocument();
  });

  it('ignores a stored id this build has no game for', async () => {
    await initFavoriteGames(
      createMemoryKV({
        'sg.favorites': JSON.stringify({ schemaVersion: 1, ids: ['retired-game', 'sudoku'] }),
      }),
    );
    renderHome();
    expect(cardsIn(screen.getByRole('navigation', { name: 'Favorites' }))).toEqual(['Sudoku']);
  });
});

/**
 * How a game gets pinned from the home. Three doorways raise the same sheet —
 * a long press, a right-click, and the keyboard's own menu key (which the
 * browser delivers as the same `contextmenu` event) — and none of them may
 * cost a plain tap its meaning.
 */
describe('the tile action sheet', () => {
  it.each([
    'second finger',
    'pinch outside the tile',
    'blur',
    'pagehide',
    'release outside',
    'delayed scroll',
  ])('cancels a pending hold on %s and still accepts a fresh press', (reason) => {
    renderHome();
    const tile = tileFor('Sudoku');
    const point = { clientX: 70, clientY: 120 };
    const second = { clientX: 190, clientY: 240 };
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'touch', ...point });
      fireEvent.touchStart(tile, { touches: [point] });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS - 60));
      if (reason === 'second finger') {
        fireEvent.pointerDown(tile, { pointerType: 'touch', ...second });
        fireEvent.touchStart(tile, { touches: [point, second] });
      } else if (reason === 'pinch outside the tile') {
        fireEvent.touchStart(document.body, { touches: [point, second] });
      } else if (reason === 'release outside') {
        fireEvent.pointerUp(document.body, { pointerType: 'touch' });
      } else if (reason === 'delayed scroll') {
        vi.stubGlobal('scrollY', window.scrollY + GAME_MENU_SCROLL_PX + 2);
      } else {
        window.dispatchEvent(new Event(reason));
      }
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
      expect(screen.queryByRole('dialog')).toBeNull();
      fireEvent.pointerDown(tile, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
      expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeVisible();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });

  it('only offers the last deliberate action when a different menu opens during a hold', () => {
    renderHome();
    const first = tileFor('Sudoku');
    const other = tileFor('Hearts');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(first, { pointerType: 'touch' });
      fireEvent.contextMenu(other);
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
      expect(screen.getByRole('dialog', { name: 'Hearts' })).toBeVisible();
      expect(screen.queryByRole('dialog', { name: 'Sudoku' })).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('opens on a long press, and that press does not also open the game', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    longPress(tileFor('Sudoku'));

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();
    expect(onOpenGame).not.toHaveBeenCalled();
  });

  it('opens on a right-click — the same event the keyboard menu key raises', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    fireEvent.contextMenu(tileFor('Hearts'));

    expect(screen.getByRole('dialog', { name: 'Hearts' })).toBeInTheDocument();
    expect(onOpenGame).not.toHaveBeenCalled();
  });

  it('leaves a plain tap alone: it opens the game and no sheet', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    await user.click(tileFor('Sudoku'));

    expect(onOpenGame).toHaveBeenCalledWith('sudoku');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('pins the game, and the shelf appears without leaving the home', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    await user.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(cardsIn(screen.getByRole('navigation', { name: 'Favorites' }))).toEqual(['Sudoku']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('offers the other direction for a game already pinned, and unpins it', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    const user = userEvent.setup();
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    expect(screen.queryByRole('button', { name: 'Add to Favorites' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Remove from Favorites' }));

    expect(getFavoriteGames()).toEqual([]);
    expect(screen.queryByRole('navigation', { name: 'Favorites' })).not.toBeInTheDocument();
  });

  it('closes on Escape without pinning anything', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    fireEvent.keyDown(window, { key: 'Escape' });

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getFavoriteGames()).toEqual([]);
  });

  it('closes on Close, and hands focus back to the tile it was opened from', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderHome();

    const tile = tileFor('Sudoku');
    fireEvent.contextMenu(tile);
    await user.click(screen.getByRole('button', { name: 'Close' }));

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(tile);
  });

  /**
   * A screen reader's activation reaches the page as a bare click, with no
   * pointer event and no keydown in front of it — exactly the shape the stray
   * click has. It must still work, which is why the guard is armed for the
   * long press alone and never for the keyboard or right-click route.
   */
  it('acts on a bare click, the shape a screen reader sends', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  /**
   * The sheet's action has to be reachable by keyboard the moment it opens: a
   * keyboard user never generated the stray click the sheet guards against, so
   * the guard must not eat their first Enter.
   */
  it('acts on the first Enter when it was opened from the keyboard', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Add to Favorites' }));
    await user.keyboard('{Enter}');

    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  /**
   * issue #120 (UX contract regression tests): a mouse's pointercancel before
   * the threshold has to leave the press exactly where it found it. No sheet
   * later when the timer would have fired, and the tap that follows opens
   * the game as plainly as if the cancelled press had never happened.
   *
   * A *touch* cancel is a different animal and the three tests under it say
   * so: on iOS it arrives mid-hold, with the finger still down and still on
   * the tile, and obeying it there is what left the sheet unopenable.
   */
  it('opens nothing when a mouse press is cancelled before the timer, and a later tap still opens the game', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS - 50));
      fireEvent.pointerCancel(tile, { pointerType: 'mouse' });
      act(() => vi.advanceTimersByTime(200));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    fireEvent.click(tile);

    expect(onOpenGame).toHaveBeenCalledWith('sudoku');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  /**
   * The iOS shape, measured in the simulator: WebKit gives the touch to its
   * scroller once it has drifted about ten pixels and fires `pointercancel`
   * — around 380ms into a 450ms hold — while the finger is still down, still
   * on the tile, and the page has not moved. The hold has not ended, so the
   * sheet still opens; the drift is well inside GAME_MENU_MOVE_PX, and the
   * touchmoves that keep arriving after the cancel are what say so.
   */
  it('still opens on a hold that drifts a few pixels, though the browser cancels the pointer partway', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'touch', clientX: 100, clientY: 200 });
      fireEvent.touchMove(tile, { touches: [{ clientX: 104, clientY: 206 }] });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS - 80));
      fireEvent.pointerCancel(tile, { pointerType: 'touch' });
      fireEvent.touchMove(tile, { touches: [{ clientX: 106, clientY: 210 }] });
      act(() => vi.advanceTimersByTime(120));
    } finally {
      vi.useRealTimers();
    }

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();
    expect(onOpenGame).not.toHaveBeenCalled();
  });

  /**
   * The other half of the same rule: a finger that travels is scrolling the
   * grid, and a scroll may never leave a sheet behind it — including past the
   * cancel, which is exactly where a scroll's own touchmoves live.
   */
  it('opens nothing when the finger travels far enough to be scrolling', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'touch', clientX: 100, clientY: 200 });
      act(() => vi.advanceTimersByTime(60));
      fireEvent.pointerCancel(tile, { pointerType: 'touch' });
      fireEvent.touchMove(tile, {
        touches: [{ clientX: 100, clientY: 200 + GAME_MENU_MOVE_PX + 1 }],
      });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS));
    } finally {
      vi.useRealTimers();
    }

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  /**
   * The list moving under the finger is a scroll saying so outright — the
   * case a distance budget loose enough to survive iOS cannot catch on its
   * own, because a slow drag scrolls the page without ever leaving the tile.
   */
  it('opens nothing when the list scrolls under the press', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'touch', clientX: 100, clientY: 200 });
      act(() => vi.advanceTimersByTime(120));
      window.scrollY = GAME_MENU_SCROLL_PX + 4;
      fireEvent.scroll(document);
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS));
    } finally {
      window.scrollY = 0;
      vi.useRealTimers();
    }

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  /**
   * And a finger that leaves before the threshold takes the press with it.
   * After a cancel there is no `pointerup` to hear — `touchend` is the only
   * word the browser has left for "it is over", and a sheet appearing after
   * the finger is gone would be the fix's own version of the bug.
   */
  it('opens nothing when the finger lifts before the threshold', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'touch', clientX: 100, clientY: 200 });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS - 200));
      fireEvent.pointerCancel(tile, { pointerType: 'touch' });
      fireEvent.touchEnd(tile);
      act(() => vi.advanceTimersByTime(400));
    } finally {
      vi.useRealTimers();
    }

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  /**
   * iOS below the first screen (measured on iOS 26.6, see GameButton): the
   * touch events arrive and `pointerdown` never does. The touch has to be
   * enough to arm the press — and the click that ends it is still swallowed,
   * because a hold is a hold whichever event announced it.
   */
  it('arms the press from touchstart when no pointerdown ever arrives', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.touchStart(tile, { touches: [{ clientX: 100, clientY: 200 }] });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
      fireEvent.touchEnd(tile);
      fireEvent.click(tile);
    } finally {
      vi.useRealTimers();
    }

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();
    expect(onOpenGame).not.toHaveBeenCalled();
  });

  /**
   * When both arrive — the usual case, `pointerdown` a millisecond ahead —
   * the touch must not restart the clock: the sheet opens 450ms after the
   * first of them, not after the second.
   */
  it('does not re-arm the press when touchstart follows pointerdown', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerType: 'touch', clientX: 100, clientY: 200 });
      act(() => vi.advanceTimersByTime(30));
      fireEvent.touchStart(tile, { touches: [{ clientX: 100, clientY: 200 }] });
      // 450ms from the pointerdown has passed; 450ms from the touchstart has not.
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS - 30 + 5));
      expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  /**
   * The window listener that makes iOS deliver `pointerdown` past the first
   * screen (see the effect in CollectionHomeScreen). Passive, so scrolling
   * never waits on it; gone with the screen, so it is not left on the window
   * for the game screens, which do not need it.
   */
  it('keeps one passive touchstart listener on the window only while mounted', async () => {
    await initFavoriteGames(createMemoryKV());
    const added = vi.spyOn(window, 'addEventListener');
    const removed = vi.spyOn(window, 'removeEventListener');
    try {
      const { unmount } = renderHome();
      const registered = added.mock.calls.filter(([type]) => type === 'touchstart');
      expect(registered).toHaveLength(1);
      const [, listener, options] = registered[0]!;
      expect(options).toMatchObject({ passive: true, capture: true });

      unmount();
      const dropped = removed.mock.calls.filter(
        ([type, fn]) => type === 'touchstart' && fn === listener,
      );
      expect(dropped).toHaveLength(1);
    } finally {
      added.mockRestore();
      removed.mockRestore();
    }
  });

  /**
   * GameActionSheet's guard swallows exactly one click — the one the long
   * press itself produces — and stands itself down the moment it does
   * (`release` inside the effect). A second, deliberate click on the action
   * has to reach the button behind it rather than find the guard still armed.
   */
  it('lets a deliberate click through after swallowing the one the long press left behind', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    longPress(tileFor('Sudoku'));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  /**
   * The guard also stands down on any *new* interaction, not only on the
   * click it is waiting for: a fresh press or a keydown means that stray
   * click either already landed or is never coming. Without that release, the
   * click below would be mistaken for the one being waited on, and swallowed
   * instead of favouriting the game.
   */
  it('stands the guard down on a fresh key before the stray click arrives', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile);
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
      fireEvent.pointerUp(tile);
    } finally {
      vi.useRealTimers();
    }

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Tab' });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  /**
   * Leaving search mid-press rebuilds the grid the tile was sitting in —
   * pinning a game does the same to the shelf above it. GameButton's own
   * unmount cleanup clears the pending timer for exactly this reason: a timer
   * that fired after its tile is gone must not raise a sheet nobody can see.
   */
  it('opens nothing for a tile unmounted mid-press', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'sudoku');
    const tile = tileFor('Sudoku');

    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile);
      fireEvent.click(screen.getByRole('button', { name: 'Back' }));
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });

  /**
   * issue #120: macOS raises a right-click as ctrl+click on the primary
   * button, which arms GameButton's own long-press timer before `contextmenu`
   * fires — the shape MinesBoard already answers. The click the platform
   * sends after that (still ctrl-held) lands on the sheet's backdrop exactly
   * like a long press's own trailing click, and has to be swallowed the same
   * way rather than closing the sheet the instant it opens.
   */
  it('survives the click that follows a ctrl+click (macOS)', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    const tile = tileFor('Sudoku');
    fireEvent.pointerDown(tile, { button: 0, buttons: 1, ctrlKey: true, pointerId: 1 });
    fireEvent.contextMenu(tile, { button: 0, ctrlKey: true });

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    fireEvent.pointerUp(tile, { button: 0, buttons: 0, ctrlKey: true, pointerId: 1 });
    // The click macOS sends after a ctrl+click, still carrying detail: 1.
    fireEvent.click(tile, { detail: 1 });

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();
    expect(onOpenGame).not.toHaveBeenCalled();

    // The guard swallowed exactly that one click and stood itself down: a
    // deliberate second click reaches the action behind it.
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  /**
   * issue #120: a plain right-click arms no press at all (GameButton's
   * `onPointerDown` bails out for any button past the primary one), so the
   * sheet it opens must not carry a guard waiting for a click that was never
   * going to arrive.
   */
  it('arms no press for the right button', async () => {
    await initFavoriteGames(createMemoryKV());
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { button: 2, buttons: 2, pointerId: 1 });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }

    fireEvent.contextMenu(tile, { button: 2 });
    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    // No stray click to wait for, so the very first click acts.
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(onOpenGame).not.toHaveBeenCalled();
  });

  /**
   * The guard stands down on any *new* interaction, not only the keydown the
   * sibling test above already covers: a fresh press elsewhere means the
   * stray click either already landed or is never coming.
   */
  it('stands the guard down on a fresh press', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerId: 1 });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
      // The finger coming up, without the trailing click `longPress` fires —
      // the guard is still armed and waiting for it here.
      fireEvent.pointerUp(tile, { pointerId: 1 });
    } finally {
      vi.useRealTimers();
    }

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    // A fresh press on the backdrop, not the stray click the guard is
    // waiting for.
    fireEvent.pointerDown(document.body, { pointerId: 2 });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  /**
   * issue #120: a `pointercancel` is a promise that no click follows it — the
   * browser cancelling the press itself, not the finger lifting off the
   * button. A guard left armed past it would eat the next real click.
   */
  it('stands the guard down when the press is cancelled', async () => {
    await initFavoriteGames(createMemoryKV());
    renderHome();

    const tile = tileFor('Sudoku');
    vi.useFakeTimers();
    try {
      fireEvent.pointerDown(tile, { pointerId: 1 });
      act(() => vi.advanceTimersByTime(GAME_MENU_PRESS_MS + 20));
    } finally {
      vi.useRealTimers();
    }

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    // The finger is still down; the browser cancels the press instead of
    // ever delivering the click the guard was armed for.
    fireEvent.pointerCancel(tile, { pointerId: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
  });

  /**
   * The sheet works the same from a search result as from the full grid, and
   * leaving search is not its job: pinning a game from a result has to leave
   * the player exactly where they were, still searching.
   */
  it('opens from a search result and acts on it', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'sudo');
    await user.pointer({ target: tileFor('Sudoku'), keys: '[MouseRight]' });

    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(searchField()).toBeInTheDocument();
  });
});

/**
 * Where focus goes when the sheet closes. This is the whole keyboard route's
 * last step: land somewhere, or the reader is back at the top of the document
 * with the list they were reading behind them.
 */
describe('the sheet and the keyboard', () => {
  it('hands focus back to the tile after acting, not only after Close', async () => {
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderHome();

    const tile = tileFor('Sudoku');
    fireEvent.contextMenu(tile);
    await user.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(document.activeElement).toBe(tile);
  });

  /**
   * Unpinning deletes the very tile the sheet was opened from. The game still
   * has its tile in its own category, one section down — that is where focus
   * has to land, and it must not fall to `<body>`.
   */
  it('lands on the game rather than nowhere when its shelf tile is unpinned away', async () => {
    await initFavoriteGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    const user = userEvent.setup();
    renderHome();

    const shelf = screen.getByRole('navigation', { name: 'Favorites' });
    const shelfTile = within(shelf).getByRole('button', { name: 'Sudoku' });
    fireEvent.contextMenu(shelfTile);
    await user.click(screen.getByRole('button', { name: 'Remove from Favorites' }));

    expect(shelfTile.isConnected).toBe(false);
    expect(document.activeElement).not.toBe(document.body);
    const list = screen.getByRole('navigation', { name: 'Games' });
    expect(document.activeElement).toBe(within(list).getByRole('button', { name: 'Sudoku' }));
  });

  /**
   * The same unpin with the game's category closed. There is no visible tile
   * to focus, so the heading that hides it is where focus goes, still closed.
   */
  it("lands on the closed category's heading when the only tile left is behind it", async () => {
    await initFavoriteGames(createMemoryKV());
    await initCategoryDisclosure(createMemoryKV());
    toggleFavoriteGame('solitaire');
    const user = userEvent.setup();
    renderHome();

    const cards = screen.getByRole('button', { name: /^Cards \d+$/ });
    await user.click(cards);
    expect(cards).toHaveAttribute('aria-expanded', 'false');

    const shelf = screen.getByRole('navigation', { name: 'Favorites' });
    const shelfTile = within(shelf).getByRole('button', { name: 'Solitaire' });
    shelfTile.focus();
    fireEvent.contextMenu(shelfTile);
    await user.click(screen.getByRole('button', { name: 'Remove from Favorites' }));

    expect(shelfTile.isConnected).toBe(false);
    expect(screen.queryByRole('navigation', { name: 'Recently played' })).toBeNull();
    expect(document.activeElement).toBe(cards);
    expect(cards).toHaveAttribute('aria-expanded', 'false');
  });

  /** And a tile that is still drawn beats the closed heading, wherever it sits. */
  it('prefers the recent row to the closed category when the game is in both', async () => {
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    await initCategoryDisclosure(createMemoryKV());
    recordGameOpened('solitaire');
    toggleFavoriteGame('solitaire');
    const user = userEvent.setup();
    renderHome();

    await user.click(screen.getByRole('button', { name: /^Cards \d+$/ }));
    const shelf = screen.getByRole('navigation', { name: 'Favorites' });
    const shelfTile = within(shelf).getByRole('button', { name: 'Solitaire' });
    shelfTile.focus();
    fireEvent.contextMenu(shelfTile);
    await user.click(screen.getByRole('button', { name: 'Remove from Favorites' }));

    const recentRow = screen.getByRole('navigation', { name: 'Recently played' });
    expect(document.activeElement).toBe(
      within(recentRow).getByRole('button', { name: 'Solitaire' }),
    );
  });
});

/**
 * The Android-only second action in the same sheet (issue #110): a pinned OS
 * shortcut to one game, offered beside — and independent of — favouriting.
 * Whether it appears at all is `homeShortcutsAvailable()`'s call, decided once
 * at boot; this screen only reads that answer and draws accordingly.
 */
describe('add to home screen (issue #110)', () => {
  it('is absent from the sheet when the shell has no launcher to pin to (web, iOS, an Android launcher without pin support)', async () => {
    await initFavoriteGames(createMemoryKV());
    homeShortcutsAvailable.mockReturnValue(false);
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));

    expect(screen.queryByRole('button', { name: 'Add to Home Screen' })).not.toBeInTheDocument();
  });

  it('is present when the shell already confirmed the launcher takes pin requests', async () => {
    await initFavoriteGames(createMemoryKV());
    homeShortcutsAvailable.mockReturnValue(true);
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));

    expect(screen.getByRole('button', { name: 'Add to Home Screen' })).toBeInTheDocument();
  });

  it('requests a shortcut for the game, closes the sheet, hands focus back, and leaves favourites untouched', async () => {
    await initFavoriteGames(createMemoryKV());
    homeShortcutsAvailable.mockReturnValue(true);
    const user = userEvent.setup();
    renderHome();

    const tile = tileFor('Sudoku');
    fireEvent.contextMenu(tile);
    await user.click(screen.getByRole('button', { name: 'Add to Home Screen' }));

    expect(requestHomeShortcut).toHaveBeenCalledTimes(1);
    expect(requestHomeShortcut).toHaveBeenCalledWith(expect.objectContaining({ id: 'sudoku' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Favouriting and shortcuts are independent decisions (issue #110): this
    // press never touches the favourites shelf.
    expect(getFavoriteGames()).toEqual([]);
    expect(document.activeElement).toBe(tile);
  });

  /**
   * A screen reader's activation reaches the page as a bare click, exactly
   * like the favourite action's own test above — this action has to work the
   * same way.
   */
  it('acts on a bare click, the shape a screen reader sends', async () => {
    await initFavoriteGames(createMemoryKV());
    homeShortcutsAvailable.mockReturnValue(true);
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    fireEvent.click(screen.getByRole('button', { name: 'Add to Home Screen' }));

    expect(requestHomeShortcut).toHaveBeenCalledWith(expect.objectContaining({ id: 'sudoku' }));
  });

  it('never asks the launcher for a shortcut on Escape or Close', async () => {
    await initFavoriteGames(createMemoryKV());
    homeShortcutsAvailable.mockReturnValue(true);
    const user = userEvent.setup();
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(requestHomeShortcut).not.toHaveBeenCalled();

    fireEvent.contextMenu(tileFor('Sudoku'));
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(requestHomeShortcut).not.toHaveBeenCalled();
  });

  it('leaves the favourite action working on its own, and never asks for a shortcut', async () => {
    await initFavoriteGames(createMemoryKV());
    homeShortcutsAvailable.mockReturnValue(true);
    const user = userEvent.setup();
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    await user.click(screen.getByRole('button', { name: 'Add to Favorites' }));

    expect(getFavoriteGames()).toEqual(['sudoku']);
    expect(requestHomeShortcut).not.toHaveBeenCalled();
  });
});

/**
 * Searching by name (issue #122). It is a mode, so what these pin is the way
 * in and the way back out as much as the filtering itself: what the home
 * looks like before anybody asks for it, what it replaces while it is open,
 * and that everything it replaced is exactly as it was afterwards.
 */
const openSearch = async (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByRole('button', { name: 'Search games' }));

const searchField = () => screen.getByRole('searchbox', { name: 'Search games' });

/** The game titles on screen, in document order, whatever section they are in. */
const titlesOnScreen = () =>
  screen.getAllByRole('button').flatMap((button) => {
    // Reading a tile clones its SVG. Do that once per button, including
    // controls such as the tag filters that won't match any game.
    const label = cardText(button);
    const game = GAMES.find((candidate) => label === cardFor(candidate));
    return game ? [game.title] : [];
  });

describe('the search action', () => {
  it('finds the Japanese heading with a tag and waits for the IME to finish before opening', () => {
    const onOpen = vi.fn();
    renderHome(onOpen, { ...settingsSchema.defaultValue(), language: 'ja' });
    fireEvent.click(screen.getByRole('button', { name: 'ゲームを検索' }));
    fireEvent.click(screen.getByRole('button', { name: '片手で遊べる' }));
    const field = screen.getByRole('searchbox');
    fireEvent.change(field, { target: { value: 'ナンプレ' } });
    expect(titlesOnScreen()).toEqual([]);
    fireEvent.keyDown(field, { key: 'Enter' });
    fireEvent.change(field, { target: { value: 'ババ抜き' } });
    expect(titlesOnScreen()).toEqual(['Old Maid']);
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 });
    expect(onOpen).not.toHaveBeenCalled();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onOpen).toHaveBeenCalledExactlyOnceWith('old-maid');
  });

  it('lets the keyboard inspect results, return to the field and keep the query without launching', async () => {
    const onOpen = vi.fn();
    const { container } = renderHome(onOpen);
    await openSearch(userEvent.setup());
    const field = searchField();
    fireEvent.change(field, { target: { value: 'sud' } });
    expect(container.querySelector('.game-search-input [aria-live]')).toHaveTextContent('Games 2');
    for (const data of [
      { isComposing: true },
      { keyCode: 229 },
      { ctrlKey: true },
      { shiftKey: true },
      { metaKey: true },
      { altKey: true },
    ]) {
      expect(fireEvent.keyDown(field, { key: 'ArrowDown', ...data })).toBe(true);
      expect(field).toHaveFocus();
    }
    fireEvent.keyDown(field, { key: 'ArrowDown' });
    const [first, last] = Array.from(container.querySelectorAll<HTMLElement>('.game-cell'));
    expect(first).toHaveFocus();
    fireEvent.keyDown(first!, { key: 'ArrowRight' });
    expect(last).toHaveFocus();
    fireEvent.keyDown(last!, { key: 'ArrowUp' });
    expect(field).toHaveFocus();
    expect(field).toHaveValue('sud');
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('follows the displayed grid and category headings without changing the folded state', () => {
    const { container } = renderHome();
    const [first, next] = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.category-toggle'),
    );
    const group = Array.from(
      container.querySelectorAll<HTMLButtonElement>('.game-grid')[0]!.querySelectorAll('button'),
    );
    group.forEach((item, i) =>
      Object.defineProperty(item, 'offsetTop', { value: Math.floor(i / 3) * 160 }),
    );
    first!.focus();
    fireEvent.keyDown(first!, { key: 'ArrowDown' });
    expect(next).toHaveFocus();
    expect(first).toHaveAttribute('aria-expanded', 'true');
    group[1]!.focus();
    fireEvent.keyDown(group[1]!, { key: 'ArrowDown' });
    expect(group[4]).toHaveFocus();
    fireEvent.keyDown(group[4]!, { key: 'End' });
    expect(group[group.length - 1]).toHaveFocus();
    fireEvent.keyDown(group[group.length - 1]!, { key: 'Home' });
    expect(group[0]).toHaveFocus();
    fireEvent.keyDown(group[0]!, { key: 'ArrowUp' });
    expect(first).toHaveFocus();
    expect(group.every((tile) => tile.tabIndex === 0)).toBe(true);
  });

  it('lets a focused tile open search with slash and returns to the same shelf when cancelled', () => {
    const { container } = renderHome();
    const tile = container.querySelector<HTMLButtonElement>(
      '.game-sections [data-game-id="hearts"]',
    )!;
    tile.focus();
    expect(fireEvent.keyDown(tile, { key: '/', ctrlKey: true })).toBe(true);
    expect(fireEvent.keyDown(tile, { key: '/', isComposing: true })).toBe(true);
    expect(screen.queryByRole('searchbox')).toBeNull();
    fireEvent.keyDown(tile, { key: '/' });
    const field = searchField();
    expect(field).toHaveFocus();
    expect(field).toHaveValue('');
    expect(fireEvent.keyDown(field, { key: '/' })).toBe(true);
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(tileFor('Hearts')).toHaveFocus();
  });

  it('is one small action in the header, not a field on the home', () => {
    renderHome();
    expect(screen.getByRole('button', { name: 'Search games' })).toBeInTheDocument();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('leaves the settings gear where it was', () => {
    renderHome();
    expect(screen.getByRole('button', { name: 'Settings' })).toBeInTheDocument();
  });

  it('opens the field, focused, so the keyboard can start typing', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);

    expect(searchField()).toBeInTheDocument();
    expect(document.activeElement).toBe(searchField());
  });

  it('replaces the home with the full list while nothing is typed', async () => {
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    recordGameOpened('hearts');
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);

    // The shelves, the hero and the category headings are gone; the games are
    // all still there, in the order the home listed them.
    expect(screen.queryByRole('navigation', { name: 'Favorites' })).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Recently played' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Simple Games' })).not.toBeInTheDocument();
    expect(screen.queryByText('Logic')).not.toBeInTheDocument();
    expect(cardsIn(screen.getByRole('navigation', { name: 'Games' }))).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        shown.filter((game) => game.category === category.id).map(cardFor),
      ),
    );
  });
});

describe('search tags', () => {
  const options = () => within(screen.getByRole('group', { name: en.searchTags }));

  it('combines tags, announces matches, keeps a tag when clearing text, and resets tags independently', async () => {
    const user = userEvent.setup();
    const { container } = renderHome();
    expect(screen.queryByRole('button', { name: en.searchTags })).toBeNull();
    await openSearch(user);
    const quick = options().getByRole('button', { name: en.searchTagQuick });
    const daily = options().getByRole('button', { name: en.modeDaily });
    await user.click(quick);
    expect(quick).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(en.searchTagQuickNote)).toBeVisible();
    await user.click(daily);
    const matches = titlesOnScreen();
    expect(matches).toEqual(searchGames('', ['quick', 'daily']).map((g) => g.title));
    expect(screen.getByText(en.searchTagsAll)).toBeVisible();
    expect(container.querySelector('.game-search-input [aria-live]')).toHaveTextContent(
      'Games ' + matches.length,
    );
    const field = searchField();
    fireEvent.change(field, { target: { value: 'chess' } });
    expect(screen.getByRole('status')).toHaveTextContent(en.searchNoResults);
    expect(quick).not.toBeVisible();
    await user.click(screen.getByRole('button', { name: en.clearSearch }));
    expect(field).toHaveFocus();
    expect(quick).toBeVisible();
    expect(quick).toHaveAttribute('aria-pressed', 'true');
    await user.click(quick);
    expect(quick).toHaveAttribute('aria-pressed', 'false');
    expect(daily).toHaveAttribute('aria-pressed', 'true');
    fireEvent.change(field, { target: { value: 'chess' } });
    await user.click(screen.getByRole('button', { name: en.searchTagsReset }));
    expect(screen.getByRole('button', { name: en.searchTags })).toHaveFocus();
    expect(field).toHaveValue('chess');
    expect(titlesOnScreen()).toEqual(['Chess']);
  });
  it('never opens an excluded exact match and forgets the selection on leaving search', async () => {
    const onOpenGame = vi.fn();
    const user = userEvent.setup();
    renderHome(onOpenGame);
    await openSearch(user);
    const field = searchField();
    await user.click(options().getByRole('button', { name: en.searchTagQuick }));
    fireEvent.change(field, { target: { value: 'chess' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onOpenGame).not.toHaveBeenCalled();
    fireEvent.change(field, { target: { value: 'memory' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onOpenGame).toHaveBeenCalledWith('memory-match');
    const reveal = screen.getByRole('button', {
      name: [en.searchTags, en.searchTagQuick].join(' · '),
    });
    expect(reveal).toHaveAttribute('aria-expanded', 'false');
    await user.click(reveal);
    expect(options().getByRole('button', { name: en.searchTagQuick })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.click(screen.getByRole('button', { name: en.searchTags }));
    expect(screen.queryByRole('button', { name: en.searchTagQuick })).toBeNull();
    expect(titlesOnScreen()).toEqual(['Memory Match']);
    await user.keyboard('{Escape}');
    await openSearch(user);
    expect(options().getByRole('button', { name: en.searchTagQuick })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(searchField()).toHaveValue('');
    expect(titlesOnScreen()).toHaveLength(shown.length);
  });
  it('intersects two-player support with the actual iOS offering', async () => {
    capacitorMock.platform = 'ios';
    const user = userEvent.setup();
    renderHome();
    await openSearch(user);
    await user.click(options().getByRole('button', { name: en.searchTagTwo }));
    expect(screen.getByText(en.searchTagTwoNote)).toBeVisible();
    const matches = titlesOnScreen();
    expect(matches).toContain('Connect Four');
    expect(matches).not.toContain('Blackjack');
    expect(matches).not.toContain('Texas Hold’em');
    expect(matches).not.toContain('Sudoku');
  });
});

describe('what a search matches', () => {
  it('clears the text in place and keeps the field ready for the next name', async () => {
    const user = userEvent.setup();
    renderHome();
    await openSearch(user);
    expect(screen.queryByRole('button', { name: en.clearSearch })).toBeNull();
    await user.type(searchField(), 'zebra');
    await user.click(screen.getByRole('button', { name: en.clearSearch }));
    expect(searchField()).toHaveFocus();
    expect(searchField()).toHaveValue('');
    expect(titlesOnScreen()).toHaveLength(shown.length);
  });

  it('submits an exact title or a sole match without treating IME confirmation as a request to play', async () => {
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);
    await openSearch(userEvent.setup());
    const field = searchField();
    fireEvent.change(field, { target: { value: '６ｘ６' } });
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    fireEvent.keyDown(field, { key: 'Enter', keyCode: 229 });
    fireEvent.keyDown(field, { key: 'Enter', repeat: true });
    fireEvent.keyDown(field, { key: 'Enter', ctrlKey: true });
    fireEvent.keyDown(field, { key: 'Escape', isComposing: true });
    expect(onOpenGame).not.toHaveBeenCalled();
    expect(field).toHaveFocus();
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onOpenGame).toHaveBeenCalledWith('sudoku-6x6');
    fireEvent.change(field, { target: { value: 'Sudoku' } });
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onOpenGame).toHaveBeenCalledWith('sudoku');
    expect(onOpenGame).toHaveBeenCalledTimes(2);
  });

  it('moves to the first of several possible matches and lets Escape leave from the grid', async () => {
    const user = userEvent.setup();
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);
    await openSearch(user);
    await user.type(searchField(), 'sud{Enter}');
    expect(tileFor('Sudoku')).toHaveFocus();
    expect(onOpenGame).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(screen.getByRole('button', { name: en.searchGames })).toHaveFocus();
  });

  it('narrows the list as the name is typed', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'solitaire');

    // Home order: the two patiences on the cards shelf, then the puzzle
    // shelf's Mahjong Solitaire and — in the browser build — the early-release
    // Peg Solitaire (docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md).
    expect(titlesOnScreen()).toEqual([
      'Solitaire',
      'Spider Solitaire',
      'Mahjong Solitaire',
      'Peg Solitaire',
    ]);
  });

  it('ignores case', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'SUDO');

    // Both titles that carry the word, in registry order: the browser build
    // also lists the early-release Sudoku 6×6 (issue #210).
    expect(titlesOnScreen()).toEqual(['Sudoku', 'Sudoku 6×6']);
  });

  it('says so quietly when nothing matches, and offers nothing else', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'zebra');

    expect(screen.getByRole('status')).toHaveTextContent('No games match.');
    expect(titlesOnScreen()).toEqual([]);
  });

  it('comes back to every game when the field is cleared', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'zebra');
    await user.clear(searchField());

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(titlesOnScreen()).toHaveLength(shown.length);
  });

  it('opens the game a result is tapped on', async () => {
    const user = userEvent.setup();
    const onOpenGame = vi.fn();
    renderHome(onOpenGame);

    await openSearch(user);
    await user.type(searchField(), 'water');
    await user.click(screen.getByRole('button', { name: 'Water Sort' }));

    expect(onOpenGame).toHaveBeenCalledWith('water-sort');
  });
});

describe('leaving search', () => {
  /** Everything the mode replaced, back exactly as it was. */
  async function expectHomeIsBack() {
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Simple Games' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Favorites' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Recently played' })).toBeInTheDocument();
    expect(screen.getByText('Logic')).toBeInTheDocument();
    expect(cardsIn(screen.getByRole('navigation', { name: 'Games' }))).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        shown.filter((game) => game.category === category.id).map(cardFor),
      ),
    );
  }

  async function renderWithBothShelves() {
    await initFavoriteGames(createMemoryKV());
    await initRecentGames(createMemoryKV());
    toggleFavoriteGame('sudoku');
    recordGameOpened('hearts');
    renderHome();
  }

  it('restores the home on the back arrow, and hands focus back to the action', async () => {
    const user = userEvent.setup();
    await renderWithBothShelves();

    await openSearch(user);
    await user.type(searchField(), 'sudoku');
    await user.click(screen.getByRole('button', { name: 'Back' }));

    await expectHomeIsBack();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Search games' }));
  });

  it('restores the home on Escape', async () => {
    const user = userEvent.setup();
    await renderWithBothShelves();

    await openSearch(user);
    await user.type(searchField(), 'sudoku');
    await user.keyboard('{Escape}');

    await expectHomeIsBack();
  });

  /** No search history: the field that comes back is empty, not the last query. */
  it('forgets what was typed', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'sudoku');
    await user.keyboard('{Escape}');
    await openSearch(user);

    expect(searchField()).toHaveValue('');
    expect(titlesOnScreen()).toHaveLength(shown.length);
  });
});

/**
 * Android's back button. The collection owns it (App.tsx hands it over), so
 * these are the two answers it has to give — and the second is the one that
 * was already true before search existed.
 */
describe('the hardware back button on the collection', () => {
  const pressBack = () => act(() => appMock.fire('backButton', {}));

  it('closes the search instead of leaving the app', async () => {
    capacitorMock.platform = 'android';
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    pressBack();

    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
  });

  /**
   * issue #120: a dialog is what back closes first, on every screen — the
   * tile sheet is no exception, and it sits ahead of search and of leaving
   * the app in the same listener's priority.
   */
  it('closes an open tile sheet before anything else', async () => {
    capacitorMock.platform = 'android';
    await initFavoriteGames(createMemoryKV());
    renderHome();

    fireEvent.contextMenu(tileFor('Sudoku'));
    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    pressBack();

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: 'Simple Games' })).toBeInTheDocument();

    pressBack();

    expect(appMock.App.minimizeApp).toHaveBeenCalledTimes(1);
  });

  /**
   * issue #173: the review question is the shell's dialog, drawn over this
   * screen — and back reaches it through this listener, because on the
   * collection there is no other one (docs/ARCHITECTURE.md「ハードウェア戻る
   * ボタン」). So it goes at the head of the chain, ahead of the screen's own
   * dialogs, and closing it leaves everything underneath where it was.
   */
  it("closes the shell's review question ahead of everything of its own", async () => {
    capacitorMock.platform = 'android';
    await initFavoriteGames(createMemoryKV());
    const dismissReviewPrompt = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <CollectionHomeScreen
          onOpenGame={() => undefined}
          onOpenSettings={() => undefined}
          dismissReviewPrompt={dismissReviewPrompt}
          onOpenClub={() => undefined}
          clubConnections={[]}
        />
      </SettingsProvider>,
    );

    fireEvent.contextMenu(tileFor('Sudoku'));
    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    pressBack();

    expect(dismissReviewPrompt).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
  });

  it('closes the sheet, not the search, when both are open', async () => {
    capacitorMock.platform = 'android';
    await initFavoriteGames(createMemoryKV());
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'sudoku');
    await user.pointer({ target: tileFor('Sudoku'), keys: '[MouseRight]' });
    expect(screen.getByRole('dialog', { name: 'Sudoku' })).toBeInTheDocument();

    pressBack();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(searchField()).toBeInTheDocument();

    pressBack();
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();

    pressBack();
    expect(appMock.App.minimizeApp).toHaveBeenCalledTimes(1);
  });

  it('still leaves the app from the home itself', () => {
    capacitorMock.platform = 'android';
    renderHome();

    pressBack();

    expect(appMock.App.minimizeApp).toHaveBeenCalledTimes(1);
  });

  /**
   * `minimizeApp` is the polite exit — it leaves the task running so a swipe
   * back returns to it — but a WebView that cannot honour it must not leave
   * the player stuck on the last screen with a hardware button that does
   * nothing. The screen's own `.catch(() => exitApp())` is the fallback.
   */
  it('falls back to exiting the app when minimizing is rejected', async () => {
    capacitorMock.platform = 'android';
    appMock.App.minimizeApp.mockRejectedValueOnce(new Error('unavailable'));
    renderHome();

    pressBack();
    await act(async () => {
      await Promise.resolve();
    });

    expect(appMock.App.exitApp).toHaveBeenCalledTimes(1);
  });

  it('registers exactly one listener, whatever is typed into the field', async () => {
    capacitorMock.platform = 'android';
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    await user.type(searchField(), 'sudoku');

    // The listener reads the mode through a ref; a keystroke must not cost a
    // deregister and a re-register of an Android plugin listener.
    expect(appMock.listeners.get('backButton')?.size).toBe(1);
    expect(appMock.App.addListener).toHaveBeenCalledTimes(1);
  });

  it('registers nothing in the browser, which has no such button', () => {
    renderHome();
    expect(appMock.listeners.get('backButton')?.size ?? 0).toBe(0);
  });
});

describe('the Club House slot', () => {
  const family = { endpoint: 'https://club.example/family', clubName: 'Family' };
  const friends = { endpoint: 'https://club.example/friends', clubName: 'Friends' };
  const renderWith = (
    clubConnections: { endpoint: string; clubName: string }[],
    clubPlayAvailable = false,
  ) => {
    const onOpenClub = vi.fn();
    render(
      <SettingsProvider initialSettings={settingsSchema.defaultValue()}>
        <CollectionHomeScreen
          onOpenGame={() => undefined}
          onOpenSettings={() => undefined}
          onOpenClub={onOpenClub}
          clubConnections={clubConnections}
          clubPlayAvailable={clubPlayAvailable}
        />
      </SettingsProvider>,
    );
    return onOpenClub;
  };

  it('offers joining one more Club under the joined ones (2026-10-24)', () => {
    const onOpenClub = renderWith([family]);
    fireEvent.click(screen.getByRole('button', { name: 'Join a new Club House' }));
    expect(onOpenClub).toHaveBeenCalledWith('join');
    fireEvent.click(screen.getByRole('button', { name: /Family/ }));
    expect(onOpenClub).toHaveBeenLastCalledWith('home', family.endpoint, 'records');
    fireEvent.click(screen.getByRole('button', { name: en.clubOverview }));
    expect(onOpenClub).toHaveBeenLastCalledWith('home');
  });

  it('opens each club directly and gives each native club its own online shortcut', () => {
    const onOpenClub = renderWith([family, friends], true);
    for (const club of [family, friends]) {
      fireEvent.click(screen.getByRole('button', { name: club.clubName }));
      expect(onOpenClub).toHaveBeenLastCalledWith('home', club.endpoint, 'records');
      fireEvent.click(
        screen.getByRole('button', { name: `${en.clubPlayShortcut} BETA · ${club.clubName}` }),
      );
      expect(onOpenClub).toHaveBeenLastCalledWith('home', club.endpoint, 'play');
    }
  });

  it('keeps direct club access without offering online play when unavailable', () => {
    renderWith([family, friends]);
    expect(screen.getByRole('button', { name: 'Family' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: `${en.clubPlayShortcut} BETA · Family` }),
    ).toBeNull();
  });

  it('remembers the fold, removes hidden doors from navigation, and follows expand/collapse all', async () => {
    const kv = createMemoryKV();
    await initCategoryDisclosure(kv);
    const onOpenClub = renderWith([family, friends], true);
    const heading = screen.getByRole('button', { name: en.clubEntry });
    expect(heading).toHaveAttribute('aria-expanded', 'true');
    expect(heading).toHaveAttribute('aria-controls', 'home-club-doors');
    fireEvent.click(heading);
    expect(heading).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Family' })).toBeNull();
    expect(screen.queryByRole('button', { name: en.clubJoinNew })).toBeNull();
    expect(onOpenClub).not.toHaveBeenCalled();

    cleanup();
    await initCategoryDisclosure(kv);
    renderWith([family, friends], true);
    expect(screen.getByRole('button', { name: en.clubEntry })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: en.expandAllCategories }));
    expect(screen.getByRole('button', { name: 'Family' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: en.collapseAllCategories }));
    expect(screen.queryByRole('button', { name: 'Family' })).toBeNull();
    expect(screen.getByRole('button', { name: en.clubEntry })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('keeps the one quiet Play together row on a device that has joined nothing', () => {
    renderWith([]);
    expect(screen.queryByRole('button', { name: 'Join a new Club House' })).toBeNull();
    expect(screen.getByRole('button', { name: /Club House/ })).toBeInTheDocument();
  });
});

/**
 * PixApps' other apps (issue #276): after every game, never in a search, and
 * never counted as a game. What the section says, where a tap goes and the
 * offline rule are the component's own (MoreFromPixApps.test.tsx). These pin
 * where it sits on the home.
 */
describe("PixApps' other apps", () => {
  const section = () => screen.queryByRole('region', { name: en.moreFromPixAppsTitle });

  it('comes after the last category, outside the games list, on both builds', () => {
    for (const native of [false, true]) {
      capacitorMock.platform = native ? 'android' : 'web';
      renderHome();
      const games = screen.getByRole('navigation', { name: 'Games' });
      const apps = section();
      expect(apps).not.toBeNull();
      expect(games.contains(apps)).toBe(false);
      expect(games.compareDocumentPosition(apps!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      cleanup();
    }
  });

  it('is not a game: the game list, the count and the landmarks are what they were', () => {
    renderHome();
    expect(titlesOnScreen()).toEqual(
      GAME_CATEGORIES.flatMap((category) =>
        shown.filter((game) => game.category === category.id).map((game) => game.title),
      ),
    );
    expect(screen.getAllByRole('navigation').map((nav) => nav.getAttribute('aria-label'))).toEqual([
      'Games',
    ]);
    // Three rows, each named by its app, and none wears a game tile. PixTale
    // is a game, but not one of this collection's: it is a row here, and the
    // list above is exactly the registry's games (the first assertion).
    const apps = section()!;
    expect(
      within(apps)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([
      `PixMeal${en.pixMealTagline}`,
      `PixWork${en.pixWorkTagline}`,
      `PixTale${en.pixTaleTagline}`,
    ]);
    expect(apps.querySelector('.game-tile, .game-cell')).toBeNull();
  });

  it('is absent while searching, matches no search, and is back when the search closes', async () => {
    const user = userEvent.setup();
    renderHome();

    await openSearch(user);
    expect(section()).toBeNull();
    await user.type(searchField(), 'PixMeal');
    expect(screen.getByRole('status')).toHaveTextContent(en.searchNoResults);
    expect(section()).toBeNull();
    // The one listed app that is a game matches no search either.
    await user.clear(searchField());
    await user.type(searchField(), 'PixTale');
    expect(screen.getByRole('status')).toHaveTextContent(en.searchNoResults);
    expect(section()).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      await screen.findByRole('region', { name: en.moreFromPixAppsTitle }),
    ).toBeInTheDocument();
  });
});

describe('collapsible categories', () => {
  it('keeps list controls and destinations above and outside the first category', async () => {
    await initCategoryDisclosure(createMemoryKV());
    renderHome();
    const games = screen.getByRole('navigation', { name: en.gamesHeading });
    const logic = within(games).getByRole('button', { name: /^Logic \d+$/ });
    const jump = within(games).getByRole('button', { name: en.openCategory });
    fireEvent.click(logic);
    fireEvent.click(jump);
    const destinations = within(games).getByRole('group', { name: en.openCategory });
    for (const control of [
      jump,
      within(games).getByRole('button', { name: en.expandAllCategories }),
      within(games).getByRole('button', { name: en.collapseAllCategories }),
      destinations,
    ]) {
      expect(control.closest('.game-category')).toBeNull();
      expect(
        control.compareDocumentPosition(logic) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
    expect(logic).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(within(destinations).getByRole('button', { name: en.categoryLogic }));
    expect(logic).toHaveFocus();
    expect(logic).toHaveAttribute('aria-expanded', 'true');
  });

  it('opens a category from the index without losing the other choices', async () => {
    await initCategoryDisclosure(createMemoryKV());
    const onOpen = vi.fn();
    renderHome(onOpen);
    const jump = () => screen.getByRole('button', { name: en.openCategory });
    const heading = (prefix: RegExp) => screen.getByRole('button', { name: prefix });
    const logic = heading(/^Logic \d+/);
    const cards = heading(/^Cards \d+/);
    fireEvent.click(logic);
    fireEvent.click(cards);
    expect(jump()).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(jump());
    const list = screen.getByRole('group', { name: en.openCategory });
    expect(within(list).getAllByRole('button').map(cardText)).toEqual(
      GAME_CATEGORIES.map((category) => en[category.headingKey]),
    );
    fireEvent.click(within(list).getByRole('button', { name: en.categoryCards }));
    expect(jump()).toHaveAttribute('aria-expanded', 'false');
    expect(cards).toHaveFocus();
    expect(cards).toHaveAttribute('aria-expanded', 'true');
    expect(logic).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(screen.getByRole('button', { name: en.backToTop }));
    expect(screen.getByRole('button', { name: en.searchGames })).toHaveFocus();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('closes the index first on Escape or Android Back, and keeps category navigation available after collapsing all', async () => {
    capacitorMock.platform = 'android';
    await initCategoryDisclosure(createMemoryKV());
    renderHome();
    const jump = screen.getByRole('button', { name: en.openCategory });
    fireEvent.click(jump);
    fireEvent.keyDown(jump, { key: 'Escape', isComposing: true });
    expect(jump).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(jump, { key: 'Escape' });
    expect(jump).toHaveFocus();
    expect(jump).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(jump);
    act(() => appMock.fire('backButton', {}));
    expect(jump).toHaveAttribute('aria-expanded', 'false');
    expect(appMock.App.minimizeApp).not.toHaveBeenCalled();
    fireEvent.click(jump);
    fireEvent.click(screen.getByRole('button', { name: en.searchGames }));
    expect(screen.queryByRole('button', { name: en.openCategory })).toBeNull();
    fireEvent.keyDown(searchField(), { key: 'Escape' });
    expect(screen.getByRole('button', { name: en.openCategory })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    fireEvent.click(screen.getByRole('button', { name: en.collapseAllCategories }));
    const reopened = screen.getByRole('button', { name: en.openCategory });
    expect(reopened).toBeVisible();
    expect(reopened.closest('.category-actions')).toBeNull();
    expect(screen.queryByRole('button', { name: en.backToTop })).toBeNull();
    fireEvent.click(reopened);
    const index = screen.getByRole('group', { name: en.openCategory });
    fireEvent.click(within(index).getByRole('button', { name: en.categoryLogic }));
    expect(screen.getByRole('button', { name: /^Logic [0-9]+$/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(screen.getByRole('button', { name: /^Cards [0-9]+$/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
  });

  it('supports keyboard disclosure, keeps counts, and restores choices on remount', async () => {
    const kv = createMemoryKV();
    await initCategoryDisclosure(kv);
    const user = userEvent.setup();
    const view = renderHome();
    const toggle = screen.getByRole('button', { name: /^Logic \d+$/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    toggle.focus();
    await user.keyboard('{Enter}');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('button', { name: 'Sudoku' })).toBeNull();
    expect(toggle).toHaveFocus();
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)).toHaveAttribute(
      'hidden',
    );
    view.unmount();
    await initCategoryDisclosure(kv);
    renderHome();
    expect(screen.getByRole('button', { name: /^Logic \d+$/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('button', { name: /^Cards \d+$/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
  });

  it('searches closed shelves without changing their saved layout', async () => {
    await initCategoryDisclosure(createMemoryKV());
    const user = userEvent.setup();
    renderHome();
    await user.click(screen.getByRole('button', { name: en.collapseAllCategories }));
    expect(screen.queryByRole('button', { name: 'Sudoku' })).toBeNull();
    await user.click(screen.getByRole('button', { name: en.searchGames }));
    await user.type(screen.getByRole('searchbox'), 'Sudoku');
    expect(screen.getByRole('button', { name: 'Sudoku' })).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: /^Logic \d+$/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    await user.click(screen.getByRole('button', { name: en.expandAllCategories }));
    expect(cardsIn(screen.getByRole('navigation', { name: 'Games' })).sort()).toEqual(
      shown.map(cardFor).sort(),
    );
  });

  it('keeps both bulk controls visible and focuses the enabled one', async () => {
    await initCategoryDisclosure(createMemoryKV());
    renderHome();
    const expand = () => screen.queryByRole('button', { name: en.expandAllCategories });
    const collapse = () => screen.queryByRole('button', { name: en.collapseAllCategories });
    expect(expand()).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /^Logic \d+$/ }));
    expect(collapse()).toBeVisible();
    expand()!.focus();
    fireEvent.click(expand()!);
    expect(expand()).toBeDisabled();
    expect(collapse()).toHaveFocus();
    fireEvent.click(collapse()!);
    expect(collapse()).toBeDisabled();
    expect(expand()).toHaveFocus();
    fireEvent.click(expand()!);
    expect(collapse()).toHaveFocus();
  });

  it('marks additions to closed shelves until opened, without marking a fresh collapse', async () => {
    await initCategoryDisclosure(
      createMemoryKV({
        'sg.categoryDisclosure': JSON.stringify({
          schemaVersion: 1,
          collapsed: [{ id: 'logic', gameIds: ['sudoku'] }],
        }),
      }),
    );
    const user = userEvent.setup();
    renderHome();
    const toggle = screen.getByRole('button', { name: /^Logic \d+ New$/ });
    await user.click(screen.getByRole('button', { name: en.collapseAllCategories }));
    expect(toggle).toHaveTextContent('New');
    await user.click(toggle);
    expect(toggle).not.toHaveTextContent('New');
    await user.click(toggle);
    expect(toggle).not.toHaveTextContent('New');
  });
});
