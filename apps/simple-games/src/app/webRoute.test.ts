/**
 * The URL contract the per-game guides link at (issue #83). These pages are
 * published — `https://pixapps.ai/simple-games/games/<id>/<locale>/` links to
 * `…/play/?game=<id>` in ten languages — so the parameter name and the set of
 * ids it accepts are not free to drift. The last case below is the one that
 * matters: it walks the registry, so a game added without a working address
 * fails here rather than in production.
 *
 * How the shell follows these addresses is App.route.test.tsx's subject.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INTERNAL_BUILD } from './internalGames';
import { GAMES, type GameDefinition } from './registry';
import {
  GAME_PARAM,
  currentRouteGame,
  gameIdFromHref,
  hrefWithGame,
  popRoute,
  pushRoute,
  settleStaleRoute,
  startRoute,
  webRoutingEnabled,
} from './webRoute';

const PLAY = 'https://pixapps.ai/simple-games/play/';

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
  window.history.replaceState(null, '', '/');
});

/**
 * A reload is a fresh JS context over the same session history, which is what
 * `vi.resetModules()` gives: the module registry is rebuilt while
 * `window.history` and the state on each entry survive. That is the whole
 * reason the depth is kept in `history.state` — a module variable passes every
 * other test in this file and fails here, because refreshing a game would
 * forget that the collection is a step behind it and start rewriting the
 * address instead of walking back.
 */
async function reload() {
  vi.resetModules();
  return import('./webRoute');
}

describe('the game a URL asks for', () => {
  it('is the id in the game parameter', () => {
    expect(gameIdFromHref(`${PLAY}?game=sudoku`)).toBe('sudoku');
  });

  it('is null when there is no parameter, so the address is the collection', () => {
    expect(gameIdFromHref(PLAY)).toBeNull();
  });

  it.each([
    ['an id no build ever carried', `${PLAY}?game=not-a-game`],
    ['an empty value', `${PLAY}?game=`],
    ['a different case — ids are the lowercase slugs, exactly', `${PLAY}?game=Sudoku`],
    ['a path that looks like one', `${PLAY}sudoku/`],
  ])('is null for %s, and never an error', (_case, href) => {
    expect(gameIdFromHref(href)).toBeNull();
  });

  it('reads past whatever else the link carried', () => {
    expect(gameIdFromHref(`${PLAY}?utm_source=guide&game=solitaire#top`)).toBe('solitaire');
  });

  it('accepts the all-numeric id like any other', () => {
    expect(gameIdFromHref(`${PLAY}?game=2048`)).toBe('2048');
  });

  // Not a list to keep in step by hand: every title in the collection has to
  // survive the round trip, including whichever one is added next. A title in
  // development is not in the collection yet — the browser reads its address
  // as the collection (the tests further down).
  it('round-trips every game in the registry that this build offers', () => {
    expect(GAMES.length).toBeGreaterThan(20);
    for (const game of GAMES) {
      if (game.channel === 'in-development') continue;
      expect(gameIdFromHref(`https://pixapps.ai${hrefWithGame(PLAY, game.id)}`)).toBe(game.id);
    }
  });
});

/**
 * The one place the two builds read the same address differently
 * (docs/WEB_VERSION.md「先行公開」, app/gameChannel.ts): a web-beta title is a
 * working address in the browser and, on the app, the collection — exactly what
 * a retired id is — because the parser asks what this build offers, not what
 * the registry carries. The shortcut path shares this parser (issue #110), so
 * this is also what keeps a beta title out of a pinned shortcut on the app.
 *
 * Exercised twice: with the real beta titles the registry declares today (the
 * five of docs/plans/2026-10-17-unblock-snake-loop-bridges-peg.md, the five of
 * docs/plans/2026-10-19-chess-gem-swap-pipe-link-bounce-up-echo-pads.md and
 * the five of
 * docs/plans/2026-10-20-overtake-make-the-target-nested-tic-tac-toe-scopa-tangram.md;
 * no real title is in development today, since Nos. 47–51 became playable on
 * 2026-10-22, so the real in-development loop below has nothing to walk until
 * the next scaffold), and with a synthetic beta entry and a synthetic
 * in-development entry spliced into the registry, which keep the mechanism
 * tested on any day no registry title is on a channel (as from 2026-10-02
 * until the 2026-10-17 five arrived, and for the in-development channel from
 * 2026-10-22).
 */
describe('a web-beta title in the address', () => {
  const realBeta = GAMES.filter((game) => game.channel === 'web-beta');
  // And the titles still in development (`channel: 'in-development'`): a
  // scaffold with no game behind it is offered nowhere, so its address is the
  // collection on both builds (app/gameChannel.ts).
  const realInDevelopment = GAMES.filter((game) => game.channel === 'in-development');

  const beta = {
    ...GAMES.find((game) => game.id === 'sudoku')!,
    id: 'synthetic-beta' as GameDefinition['id'],
    title: 'Synthetic Beta',
    channel: 'web-beta' as const,
  } satisfies GameDefinition;
  const inDevelopment = {
    ...GAMES.find((game) => game.id === 'sudoku')!,
    id: 'synthetic-in-development' as GameDefinition['id'],
    title: 'Synthetic In Development',
    channel: 'in-development' as const,
  } satisfies GameDefinition;

  async function loadWithBeta(native: boolean) {
    vi.resetModules();
    vi.doMock('@capacitor/core', async (importOriginal) => {
      const actual = await importOriginal<typeof import('@capacitor/core')>();
      return {
        ...actual,
        Capacitor: {
          ...actual.Capacitor,
          isNativePlatform: () => native,
          getPlatform: () => (native ? 'android' : 'web'),
        },
      };
    });
    vi.doMock('./registry', async (importOriginal) => {
      const actual = await importOriginal<typeof import('./registry')>();
      return { ...actual, GAMES: [...actual.GAMES, beta, inDevelopment] };
    });
    return import('./webRoute');
  }

  afterEach(() => {
    vi.doUnmock('@capacitor/core');
    vi.doUnmock('./registry');
  });

  it('opens in the browser like any other — every real beta title', () => {
    // None since 2026-10-29 (all twenty graduated, v1.7.0); the synthetic
    // entry below keeps the mechanism tested.
    for (const game of realBeta) expect(gameIdFromHref(`${PLAY}?game=${game.id}`)).toBe(game.id);
  });

  it('opens each selected beta in the internal app, while released titles still resolve', async () => {
    const native = await loadWithBeta(true);
    for (const game of realBeta) {
      expect(native.gameIdFromHref(`${PLAY}?game=${game.id}`), game.id).toBe(
        INTERNAL_BUILD ? game.id : null,
      );
    }
    expect(native.gameIdFromHref(`${PLAY}?game=sudoku`)).toBe('sudoku');
  });

  it('is the collection on both builds for every real in-development title', async () => {
    for (const game of realInDevelopment) {
      expect(gameIdFromHref(`${PLAY}?game=${game.id}`), game.id).toBeNull();
    }
    const native = await loadWithBeta(true);
    for (const game of realInDevelopment) {
      expect(native.gameIdFromHref(`${PLAY}?game=${game.id}`), game.id).toBeNull();
    }
  });

  it('opens in the browser like any other', async () => {
    const web = await loadWithBeta(false);
    expect(web.gameIdFromHref(`${PLAY}?game=${beta.id}`)).toBe(beta.id);
  });

  it('is the collection on the app build, while released titles still resolve', async () => {
    const native = await loadWithBeta(true);
    expect(native.gameIdFromHref(`${PLAY}?game=${beta.id}`)).toBeNull();
    expect(native.gameIdFromHref(`${PLAY}?game=sudoku`)).toBe('sudoku');
  });

  it('is the collection on both builds for a synthetic in-development title', async () => {
    const web = await loadWithBeta(false);
    expect(web.gameIdFromHref(`${PLAY}?game=${inDevelopment.id}`)).toBeNull();
    expect(web.gameIdFromHref(`${PLAY}?game=${beta.id}`)).toBe(beta.id);
    const native = await loadWithBeta(true);
    expect(native.gameIdFromHref(`${PLAY}?game=${inDevelopment.id}`)).toBeNull();
    expect(native.gameIdFromHref(`${PLAY}?game=sudoku`)).toBe('sudoku');
  });

  it('is the collection when the id is simply unknown to the registry', () => {
    // Without the splice the synthetic id names no title at all, beta or not.
    expect(GAMES.some((game) => game.id === beta.id)).toBe(false);
    expect(gameIdFromHref(`${PLAY}?game=${beta.id}`)).toBeNull();
  });
});

describe('writing the game into an address', () => {
  it('adds the parameter to a bare address', () => {
    expect(hrefWithGame(PLAY, 'sudoku')).toBe(`/simple-games/play/?${GAME_PARAM}=sudoku`);
  });

  it('replaces the game already there rather than repeating the parameter', () => {
    expect(hrefWithGame(`${PLAY}?game=sudoku`, 'solitaire')).toBe(
      '/simple-games/play/?game=solitaire',
    );
  });

  it('removes it for the collection', () => {
    expect(hrefWithGame(`${PLAY}?game=sudoku`, null)).toBe('/simple-games/play/');
  });

  // A campaign parameter belongs to the link the visitor followed. Dropping it
  // on the way into a game would quietly break whoever is reading it.
  it('leaves every other parameter and the fragment alone', () => {
    expect(hrefWithGame(`${PLAY}?utm_source=guide&game=sudoku#rules`, null)).toBe(
      '/simple-games/play/?utm_source=guide#rules',
    );
    expect(hrefWithGame(`${PLAY}?utm_source=guide#rules`, 'kakuro')).toBe(
      '/simple-games/play/?utm_source=guide&game=kakuro#rules',
    );
  });

  it('hands back anything it cannot parse untouched', () => {
    expect(hrefWithGame('not an address', 'sudoku')).toBe('not an address');
  });
});

describe('the history the shell keeps', () => {
  it('is on in the browser', () => {
    expect(webRoutingEnabled()).toBe(true);
  });

  it('settles an unknown id into the plain collection address without an entry', () => {
    window.history.replaceState(null, '', '/simple-games/play/?game=not-a-game');
    const before = window.history.length;
    startRoute(null);
    expect(window.location.search).toBe('');
    expect(currentRouteGame()).toBeNull();
    expect(window.history.length).toBe(before);
  });

  it('adds one entry per game opened from the collection', () => {
    window.history.replaceState(null, '', '/simple-games/play/');
    startRoute(null);
    const before = window.history.length;
    pushRoute('sudoku');
    expect(window.location.search).toBe('?game=sudoku');
    expect(window.history.length).toBe(before + 1);
  });

  // Arriving from a guide page: the entry behind belongs to that page, so
  // leaving the game must not consume it — the address is rewritten instead.
  it('rewrites in place when the shell pushed nothing to go back to', () => {
    window.history.replaceState(null, '', '/simple-games/play/?game=sudoku');
    startRoute('sudoku');
    const before = window.history.length;
    popRoute();
    expect(window.location.search).toBe('');
    expect(window.history.length).toBe(before);
  });

  it('still knows the collection is behind a game that was reloaded', async () => {
    window.history.replaceState(null, '', '/simple-games/play/');
    startRoute(null);
    pushRoute('sudoku');

    const reloaded = await reload();
    reloaded.startRoute('sudoku');
    const back = vi.spyOn(window.history, 'back');
    reloaded.popRoute();

    expect(back).toHaveBeenCalledTimes(1);
  });

  it('still knows nothing is behind an address that was arrived at and reloaded', async () => {
    window.history.replaceState(null, '', '/simple-games/play/?game=sudoku');
    startRoute('sudoku');

    const reloaded = await reload();
    reloaded.startRoute('sudoku');
    const back = vi.spyOn(window.history, 'back');
    reloaded.popRoute();

    expect(back).not.toHaveBeenCalled();
    expect(window.location.search).toBe('');
  });
});

/**
 * Boot is not the only way to end up standing on an id this build cannot
 * open: Back and Forward reach entries written by an older or a newer build,
 * and a typo that was opened once stays in the stack (issue #172). The shell
 * calls this from `popstate`, and what it does there has to be the same
 * tidying `startRoute` does on arrival — otherwise the collection is showing
 * under an address that opens nothing, and that address is what gets
 * bookmarked and passed on.
 */
describe('settling an entry this build cannot honour', () => {
  it('drops the id, in place, without adding an entry', () => {
    window.history.replaceState(null, '', '/simple-games/play/?game=not-a-game');
    const before = window.history.length;
    settleStaleRoute();
    expect(window.location.search).toBe('');
    expect(currentRouteGame()).toBeNull();
    expect(window.history.length).toBe(before);
  });

  it('keeps whatever else that entry carried', () => {
    window.history.replaceState(null, '', '/simple-games/play/?utm_source=guide&game=#rules');
    settleStaleRoute();
    expect(window.location.search).toBe('?utm_source=guide');
    expect(window.location.hash).toBe('#rules');
  });

  it.each([
    ['a game this build carries', '/simple-games/play/?game=sudoku'],
    ['the collection itself', '/simple-games/play/'],
  ])('leaves %s untouched — history is walked, not rewritten', (_case, href) => {
    window.history.replaceState(null, '', href);
    const replace = vi.spyOn(window.history, 'replaceState');
    settleStaleRoute();
    expect(replace).not.toHaveBeenCalled();
  });

  /**
   * The depth belongs to the position in the stack, not to the address
   * written at it. A collection that was one step behind is still one step
   * behind after the parameter goes, so leaving still walks back rather than
   * rewriting in place and stranding Forward.
   */
  it('keeps the depth stamped on the entry it repairs', () => {
    window.history.replaceState(null, '', '/simple-games/play/');
    startRoute(null);
    pushRoute('sudoku');
    window.history.replaceState(window.history.state, '', '/simple-games/play/?game=not-a-game');

    settleStaleRoute();
    const back = vi.spyOn(window.history, 'back');
    popRoute();

    expect(back).toHaveBeenCalledTimes(1);
  });
});
