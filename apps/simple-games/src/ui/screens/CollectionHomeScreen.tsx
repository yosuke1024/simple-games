/**
 * The collection home: the games, nothing else competing for attention. One
 * tap opens a game; the gear opens the shared settings. No badges, no events,
 * no urgency — the quiet front door the brand promises.
 *
 * The layout answers one question: how does this stay usable at twenty games?
 * A one-per-row list with a description under each title was right at one game
 * and would be several screens at twenty, with the last title always a scroll
 * away. So:
 *
 * - The full list is a two-column grid of title cards, cut into category
 *   sections (registry.ts GAME_CATEGORIES). One unbroken grid was fine at
 *   sixteen games; at twenty, finding a title meant reading it. A category
 *   heading lets a reader skip whole shelves — someone after Solitaire never
 *   scans the drills — and gives a new game an obvious place to appear.
 *   Titles are proper nouns, identical in every language (registry.ts), so
 *   they fit a grid cell in all fourteen locales in a way a sentence never
 *   could; the category names are ordinary nouns and come from the catalog.
 * - Each tile wears its own title's accent (packages/brand titleAccents) rather
 *   than one shared colour, so a game can be found by colour and position
 *   instead of by reading every label.
 * - Above it all, two short blocks that keep the games somebody actually plays
 *   at zero scroll however long the grid grows, so no category has to double
 *   as "favourites" to keep up: the games they pinned themselves
 *   (app/favoriteGames.ts), then the games opened most recently
 *   (app/recentGames.ts).
 *
 * Why both, and in that order (issue #109): the recent row is written by the
 * shell and answers "where was I", which is the wrong question for a game
 * somebody returns to every day and a poor one for a game they play twice a
 * week. Pinning answers "keep this here" and nothing else can. A pinned game
 * is dropped from the recent row rather than shown twice — the row's two
 * slots are for doors that are not already open, and the games most likely to
 * be pinned are exactly the ones most likely to be recent, so without this the
 * common case is the broken-looking one.
 *
 * What neither block is: they carry no timestamp, no progress, no "continue
 * where you left off", and each is absent entirely rather than showing an
 * empty state. They are doors that remember, not a status board.
 *
 * The long press on a tile opens `GameActionSheet` (issue #109), which on
 * Android also offers pinning that one game to the OS home screen
 * (issue #110) — a second, independent decision from favouriting, gated by
 * `homeShortcutsAvailable()` so the action is simply absent everywhere the
 * launcher cannot honour it.
 *
 * Searching by name is the third answer to the same growth problem, for the
 * case the other two cannot reach: a title somebody knows by name but has not
 * pinned and did not play recently (issue #122). It is a mode, not a box —
 * a small action in the header, and only once it is pressed does the header
 * become a field and the sections collapse to one flat list of what matches
 * (app/gameSearch.ts owns what "matches" means). A permanent search box at
 * the top of a screen whose whole content is thirty labelled doors would be
 * the loudest thing on it, for a question most arrivals are not asking.
 */
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SERIES_NAME } from '@simple-games/brand';
import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from 'react';
import {
  getCollapsedCategories,
  subscribeCategories,
  toggleCategory,
  setAllCategoriesCollapsed,
  CLUB_DISCLOSURE_ID,
  toggleClubDisclosure,
} from '../../app/categoryDisclosure';
import {
  getFavoriteShelf,
  subscribeFavoriteShelf,
  toggleFavoriteGame,
} from '../../app/favoriteGames';
import { availableGames, findAvailableGame } from '../../app/gameChannel';
import { searchChoice, searchGames } from '../../app/gameSearch';
import { getRecentGames } from '../../app/recentGames';
import {
  GAME_CATEGORIES,
  type GameId,
  type GameDefinition,
  type GameCategoryId,
} from '../../app/registry';
import {
  homeShortcutsAvailable,
  requestHomeShortcut,
} from '../../services/homeShortcut/homeShortcut';
import { useSettings } from '../../state/SettingsContext';
import { preventRepeatActivation } from '../keyboard';
import { focusTitle, navigateTitles } from '../titleNavigation';
import { BrandFooter } from '../components/BrandFooter';
import { GameActionSheet } from '../components/GameActionSheet';
import { SaveFailure } from '../components/SettingsFeedback';
import { ListSearchInput } from '../components/ListSearchInput';
import { GameTile } from '../components/GameTile';
import { useTileArtwork, type WatchTile } from './useTileArtwork';
import { useTilePress } from './useTilePress';
import { FindOpponentButton } from '../components/FindOpponentButton';
import {
  IconBack,
  IconChevronRight,
  IconGear,
  IconPeople,
  IconSearch,
  IconLogic,
  IconCards,
  IconPuzzle,
  IconBoard,
  IconGamepad,
  IconPencil,
  IconHistory,
  IconIndex,
  IconTop,
  IconClose,
} from '../components/icons';
import { GameBetaBadge } from '../components/GameBetaBadge';
import { OnlineBetaMark, ONLINE_BETA_LABEL } from '../components/OnlineBetaMark';
import { MoreFromPixApps } from '../components/MoreFromPixApps';
import { WebAdSlot } from '../components/WebAdSlot';
import { WebAppStoreCard } from '../components/WebAppStoreCard';
import { WebChromeSlot } from '../components/WebChromeSlot';

import { doorTo, restoreCollectionPlace, tilePlace, type CollectionPlace } from './collectionPlace';

const CATEGORY_ICONS = {
  logic: IconLogic,
  cards: IconCards,
  puzzle: IconPuzzle,
  board: IconBoard,
  arcade: IconGamepad,
  drills: IconPencil,
} satisfies Record<GameCategoryId, typeof IconLogic>;

export { GAME_MENU_PRESS_MS, GAME_MENU_MOVE_PX, GAME_MENU_SCROLL_PX } from './useTilePress';

interface GameButtonProps {
  game: GameDefinition;
  watch?: WatchTile;
  className: 'game-cell' | 'game-row';
  onOpen: (gameId: GameId, button: HTMLButtonElement) => void;
  press: ReturnType<typeof useTilePress>;
}

/** A tap opens the title. The same long-press and context menu behaviour
 * applies to every shelf, including search results. */
const GameButton = memo(function GameButton({
  game,
  className,
  onOpen,
  press,
  watch,
}: GameButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(!watch);
  useLayoutEffect(() => {
    if (!ready && watch && buttonRef.current) return watch(buttonRef.current, () => setReady(true));
  }, [ready, watch]);

  return (
    <button
      ref={buttonRef}
      type="button"
      className={className}
      data-game-id={game.id}
      {...press.events}
      onClick={(event) => {
        press.cancel();
        onOpen(game.id, event.currentTarget);
      }}
    >
      <GameTile game={game} draw={ready || !watch} />
      <span className={`${className}-title`}>{game.title}</span>
      <GameBetaBadge game={game} />
      {className === 'game-row' && (
        <span className="game-row-chevron" aria-hidden="true">
          <IconChevronRight />
        </span>
      )}
    </button>
  );
});

export interface CollectionHomeScreenProps {
  onOpenGame: (gameId: GameId) => void;
  returnPlace?: RefObject<CollectionPlace | null>;
  onOpenSettings: () => void;
  onFindOpponent?: () => void;
  nearbyActive?: boolean;
  /**
   * How to close the review question, for as long as the shell has one on
   * screen over this home (app/App.tsx, docs/REVIEW_PROMPT_POLICY.md); `null`
   * the rest of the time. The dialog is not this screen's to draw — but back
   * is this screen's to answer, and only one listener may be registered at a
   * time, so the owner has to be told what is sitting on top of it. Without
   * this the question stays open and the app minimizes underneath it
   * (issue #173).
   */
  dismissReviewPrompt?: (() => void) | null;
  /**
   * The Club House's one place on the home (docs/architecture/club.md §2-2,
   * §2-3): `'home'` from the connected row, `'join'` from the line under it,
   * `'discover'` from `Play together`.
   * The shell loads the Club layer on the press, never on the paint.
   */
  onOpenClub: (
    entry: 'home' | 'join' | 'discover',
    endpoint?: string,
    tab?: 'records' | 'play',
  ) => void;
  /** Cached joined clubs. Rendering their doors never starts a request. */
  clubConnections: readonly { endpoint: string; clubName: string }[];
  clubPlayAvailable?: boolean;
}

export function CollectionHomeScreen({
  onOpenGame,
  returnPlace,
  onOpenSettings,
  onFindOpponent,
  nearbyActive = false,
  dismissReviewPrompt,
  onOpenClub,
  clubConnections,
  clubPlayAvailable = false,
}: CollectionHomeScreenProps) {
  const { t } = useSettings();

  /**
   * The pinned shelf. State rather than a read per render, because unlike the
   * recent row this one changes while the screen is open: the sheet below
   * pins and unpins, and the shelf has to move under it.
   */
  const collapsedCategories = useSyncExternalStore(subscribeCategories, getCollapsedCategories);
  const [indexOpen, setIndexOpen] = useState(false);
  const indexButton = useRef<HTMLButtonElement>(null);
  const destination = useRef<GameCategoryId | null>(null);
  const clubCollapsed = collapsedCategories.some((entry) => entry.id === CLUB_DISCLOSURE_ID);
  const { favoriteIds, retryFavorites } = useSyncExternalStore(
    subscribeFavoriteShelf,
    getFavoriteShelf,
  );
  const [pinTarget, setPinTarget] = useState<GameDefinition | null>(null);
  const [menuGame, setMenuGame] = useState<GameDefinition | null>(null);
  /** Where the sheet was opened from, so closing it hands focus back. */
  const menuTriggerRef = useRef<{ element: HTMLElement | null; gameId: GameId } | null>(null);

  const [menuMidPress, setMenuMidPress] = useState(false);

  /**
   * The search mode (issue #122): `null` while the home is the home, a string
   * — possibly empty — while the header is a field. One piece of state for
   * both the mode and the text, so leaving search always leaves an empty
   * field behind. Re-entering starts from nothing, which is the only shape a
   * feature that keeps no search history can have.
   */
  const [query, setQuery] = useState<string | null>(null);
  const searching = query !== null;
  const openSearch = useCallback(() => {
    setIndexOpen(false);
    setQuery('');
  }, []);
  const closeSearch = useCallback(() => setQuery(null), []);

  const searchButtonRef = useRef<HTMLButtonElement>(null);
  const searchFieldRef = useRef<HTMLInputElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);
  const allToggleRef = useRef<HTMLButtonElement>(null);

  const artwork = useTileArtwork();
  const dismissIndex = useCallback(() => {
    if (indexButton.current?.getAttribute('aria-expanded') !== 'true') return false;
    setIndexOpen(false);
    indexButton.current.focus();
    return true;
  }, []);

  // Measure only when the index itself changes. Both closing the index
  // and opening a folded row can move the destination before paint.
  useLayoutEffect(() => {
    if (indexOpen) {
      document.getElementById('category-index')?.scrollIntoView?.({ block: 'nearest' });
    } else if (destination.current) {
      const heading = document.querySelector<HTMLElement>(
        `[aria-controls="category-${destination.current}-games"]`,
      );
      destination.current = null;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({ block: 'start' });
      artwork.reveal();
    }
  }, [indexOpen, artwork]);

  // Restore before paint. Taking this place once also keeps unrelated visits
  // (a launch URL, for instance) from jumping to an old tile.
  useLayoutEffect(() => {
    if (!returnPlace?.current) return;
    const place = returnPlace.current;
    if (!dismissReviewPrompt) returnPlace.current = null;
    restoreCollectionPlace(
      place,
      searchButtonRef.current,
      settingsButtonRef.current,
      clubConnections,
    );
    if (window.scrollY > 0) artwork.reveal();
  }, [returnPlace, dismissReviewPrompt, artwork, clubConnections]);

  const openTile = useCallback(
    (gameId: GameId, button: HTMLButtonElement) => {
      if (returnPlace) {
        returnPlace.current = searching ? { kind: 'search' } : tilePlace(gameId, button);
      }
      onOpenGame(gameId);
    },
    [onOpenGame, returnPlace, searching],
  );

  /**
   * Readable from the hardware-back listener below, which is registered once
   * and outlives every render that changes the query. Written during render
   * rather than in an effect, so the listener never answers with a mode the
   * screen has already left.
   */
  const searchingRef = useRef(searching);
  searchingRef.current = searching;
  /** The same, for the tile sheet: back closes it before it does anything else. */
  const menuOpenRef = useRef(menuGame !== null);
  menuOpenRef.current = menuGame !== null;
  /**
   * And for the shell's review question, which is drawn above everything this
   * screen owns — so back closes that one first of all (issue #173).
   */
  const dismissReviewRef = useRef(dismissReviewPrompt);
  dismissReviewRef.current = dismissReviewPrompt;

  /**
   * Focus follows the mode: into the field when it appears (which is also
   * what raises the on-screen keyboard for the tap that asked for it), and
   * back to the action that opened it when it goes. `returnFocus` is what
   * keeps the second half from firing on the first render, when nobody has
   * been anywhere yet and the focus belongs to the document.
   */
  const returnFocus = useRef(false);
  const searchOrigin = useRef<CollectionPlace | null>(null);
  useLayoutEffect(() => {
    if (searching) {
      returnFocus.current = true;
      const input = searchFieldRef.current;
      input?.focus();
      if (
        import.meta.env.MODE === 'web' &&
        input &&
        document.documentElement.hasAttribute('data-sg-web-ads')
      ) {
        // A landscape keyboard can leave only one row above the anchor.
        // Scroll the site header away if it is still hiding that row.
        const reveal = () => {
          if (
            document.activeElement !== input ||
            window.innerHeight > 284 ||
            (window.visualViewport?.scale ?? 1) !== 1
          )
            return;
          const bar = input.closest('header');
          if (bar && bar.getBoundingClientRect().top > 0) bar.scrollIntoView({ block: 'start' });
        };
        reveal();
        window.addEventListener('resize', reveal);
        return () => window.removeEventListener('resize', reveal);
      }
    } else if (returnFocus.current) {
      returnFocus.current = false;
      if (searchOrigin.current) {
        restoreCollectionPlace(
          searchOrigin.current,
          searchButtonRef.current,
          settingsButtonRef.current,
        );
        searchOrigin.current = null;
      } else searchButtonRef.current?.focus();
    }
  }, [searching]);

  // Return to the first match without dropping a sticky field away from
  // the keyboard when the site menu is already scrolled out of sight.
  useLayoutEffect(() => {
    if (query === null || window.scrollY <= 0) return;
    const host =
      import.meta.env.MODE === 'web'
        ? searchFieldRef.current?.closest('.screen')?.querySelector<HTMLElement>('.sg-web-chrome')
        : null;
    const top = host?.offsetHeight ?? 0;
    if (window.scrollY > top) window.scrollTo(0, top);
  }, [query]);

  /**
   * Android's hardware back, for the collection itself. It lives here rather
   * than in the shell (App.tsx keeps exactly one owner per screen, and hands
   * this one over) because the answer depends on state only this screen has:
   * an open tile sheet closes (a dialog is what back closes first, on every
   * screen), searching closes the search, and the home — the root of the app
   * — is where back leaves it, exactly as it always has. The shell's review
   * question sits above all of it, so it goes at the head of the same chain:
   * it is the shell that draws it, but a second listener up there would fire
   * alongside this one and minimize the app under the dialog it just closed
   * (issue #173).
   *
   * The listener is registered once. It reads the mode through a ref instead
   * of closing over it, so a keystroke does not cost a deregister and a
   * re-register of an Android plugin listener.
   *
   * Not a doorway out of search: the browser's Back. Search is not in the
   * address (app/webRoute.ts carries games and nothing else), the same way
   * the settings screen is not — there, Back leaves the site, which is what
   * Back has always done on every screen that is not a game
   * (docs/WEB_VERSION.md「URL(ゲーム別の入口)」). Escape and the field's own
   * back arrow are the browser's ways out.
   */
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener('backButton', () => {
      const dismissReview = dismissReviewRef.current;
      if (dismissReview) dismissReview();
      else if (menuOpenRef.current) setMenuGame(null);
      else if (searchingRef.current) closeSearch();
      else if (!dismissIndex()) void CapacitorApp.minimizeApp().catch(() => CapacitorApp.exitApp());
    });
    return () => {
      void handle.then((h) => h.remove()).catch(() => undefined);
    };
  }, [closeSearch, dismissIndex]);

  const openMenu = useCallback(
    (game: GameDefinition, trigger: HTMLElement | null, midPress: boolean) => {
      menuTriggerRef.current = { element: trigger, gameId: game.id };
      setMenuMidPress(midPress);
      setMenuGame(game);
    },
    [],
  );

  const tilePress = useTilePress(openMenu);
  const closeMenu = useCallback(() => setMenuGame(null), []);

  /**
   * Focus goes back where the sheet was opened from — after the commit that
   * closed it, not during. The tile that opened it may be gone by then:
   * unpinning removes the shelf tile the sheet was opened from, and a check
   * made before React has updated the DOM would say it is still there, focus
   * it, and watch the browser drop focus to `<body>` a moment later. That
   * leaves a keyboard user at the top of the document with no way back to
   * where they were, in the one flow this sheet exists to support.
   *
   * When the tile really is gone, the game still has its tile in its own
   * category — the same door, one section down — so focus lands there, or on
   * that category's heading while the category is closed (`doorTo`).
   */
  useEffect(() => {
    if (menuGame !== null) return;
    const from = menuTriggerRef.current;
    if (from === null) return;
    menuTriggerRef.current = null;
    const trigger = from.element;
    const target =
      trigger?.isConnected && trigger.closest('[hidden]') === null ? trigger : doorTo(from.gameId);
    target?.focus();
  }, [menuGame]);

  // Only what this build offers (app/gameChannel.ts): a web-beta title is on
  // the browser's shelves and nowhere on the app's, however it got into a
  // record — the ids in those records are already filtered the same way.
  const games = availableGames();
  const shelves = searching
    ? []
    : GAME_CATEGORIES.map((category) => ({
        category,
        shelf: games.filter((game) => game.category === category.id),
        collapsed: collapsedCategories.find((entry) => entry.id === category.id),
      })).filter(({ shelf }) => shelf.length > 0);
  const withClubs = clubConnections.length > 0;
  const canExpand = (withClubs && clubCollapsed) || shelves.some(({ collapsed }) => collapsed);
  const canCollapse = (withClubs && !clubCollapsed) || shelves.some(({ collapsed }) => !collapsed);
  const visibleTitles = shelves.reduce(
    (n, item) => n + (item.collapsed ? 0 : item.shelf.length),
    0,
  );
  function foldAll(collapse: boolean) {
    setIndexOpen(false);
    setAllCategoriesCollapsed(collapse, withClubs);
  }
  const byId = (id: GameId) => findAvailableGame(id);
  const isDefined = (game: GameDefinition | undefined): game is GameDefinition =>
    game !== undefined;

  const pinFailure = retryFavorites ? (
    <div key="pin-failure" className="home-pin-failure">
      <SaveFailure retry={retryFavorites} label={t('favoritesHeading')} />
    </div>
  ) : null;
  const favorites = favoriteIds.map(byId).filter(isDefined);
  const pinned = new Set(favoriteIds);
  // Read once per mount, not live: the shell remounts this screen on the way
  // back from a game, so the row is current without the home ever watching
  // anything (and it never reorders under a finger that is mid-tap).
  const recent = getRecentGames()
    .filter((id) => !pinned.has(id))
    .map(byId)
    .filter(isDefined);

  /**
   * The tagline promises offline play, which is the app's promise and not the
   * web build's: the browser has to download the assets on a first visit, and
   * docs/WEB_VERSION.md forbids wording that blurs that difference. So the line
   * is gated rather than reworded — a web-only tagline would be a new string in
   * fourteen locales, and the settings screen already answers this the same way
   * (SettingsScreen.tsx, docs/I18N_POLICY.md). It comes back here unchanged the
   * day the web build is offline on a first visit.
   *
   * This is the same `tagline` the game home screens show. The collection
   * carried its own line until it was found claiming the app cost nothing at
   * all, which docs/BRAND.md forbids while the remove-ads purchase exists.
   * Sharing the key leaves one wording to keep honest rather than two, and
   * spends no new high-risk strings (docs/I18N_POLICY.md) to say it.
   */
  const taglineIsTrue = Capacitor.isNativePlatform();

  /** The list the search mode shows: every game until something is typed. */
  const results = query === null ? null : searchGames(query);
  // Keep the retry next to the affected tile, even at the end of a long
  // grid. When the tile is hidden or this is a new visit, put it by the shelf.
  const inlineRetry =
    pinFailure &&
    pinTarget &&
    (results
      ? results.some((game) => game.id === pinTarget.id)
      : shelves.some((row) => !row.collapsed && row.category.id === pinTarget.category));

  function renderGrid(list: readonly GameDefinition[]) {
    const cells = list.map((game) => renderButton(game));
    if (inlineRetry && pinFailure) {
      const index = list.findIndex((game) => game.id === pinTarget.id);
      if (index !== -1) cells.splice(index + 1, 0, pinFailure);
    }
    return cells;
  }

  // Even the shortest row is over 128px tall. At most two columns on
  // phones, five on larger screens. Draw at least one full viewport now,
  // including a result promoted to the first row as the query changes.
  let eager = Math.ceil(window.innerHeight / 128) * (window.innerWidth < 600 ? 2 : 5);
  function renderButton(
    game: GameDefinition,
    className: GameButtonProps['className'] = 'game-cell',
  ) {
    return (
      <GameButton
        key={game.id}
        game={game}
        className={className}
        onOpen={openTile}
        watch={eager-- > 0 ? undefined : artwork.watch}
        press={tilePress}
      />
    );
  }

  return (
    <>
      <div
        className="screen home-screen collection-screen"
        onKeyDownCapture={preventRepeatActivation}
        onFocus={(event) => artwork.reveal(event.target)}
        inert={menuGame !== null || !!dismissReviewPrompt}
        onKeyDown={(event) => {
          if (menuGame || dismissReviewPrompt) return;
          navigateTitles(event, (button) => {
            const game = findAvailableGame(button.dataset.gameId ?? '');
            if (game) {
              searchOrigin.current = tilePlace(game.id, button);
              openSearch();
            }
          });
          if (
            event.key === 'Escape' &&
            (searching || indexOpen) &&
            !event.defaultPrevented &&
            !event.nativeEvent.isComposing &&
            event.keyCode !== 229
          ) {
            event.preventDefault();
            event.stopPropagation();
            if (searching) closeSearch();
            else dismissIndex();
          }
        }}
      >
        {/* Web build only — the shared PixApps header (docs/WEB_VERSION.md
          「サイトクローム」). Renders nothing on the native app, which has no
          site to return to. */}
        <WebChromeSlot />

        {query !== null && results !== null ? (
          <div className="game-search-pane">
            <header className="screen-header game-search-header" role="search">
              <button
                type="button"
                className="icon-btn"
                aria-label={t('back')}
                onClick={closeSearch}
              >
                <IconBack />
              </button>
              <ListSearchInput
                label={t('searchGames')}
                resultLabel={t('gamesHeading')}
                fieldRef={searchFieldRef}
                controls="game-search-results"
                query={query}
                count={results.length}
                onChange={setQuery}
                onSubmit={() => {
                  if (!results.length || menuGame || dismissReviewPrompt) return;
                  const match = searchChoice(query, results);
                  if (match) {
                    if (returnPlace) returnPlace.current = { kind: 'search' };
                    onOpenGame(match.id);
                  } else {
                    // Let the player choose between several partial matches.
                    focusTitle(
                      document.querySelector<HTMLElement>('#game-search-results .game-cell'),
                    );
                  }
                }}
              />
            </header>

            {!inlineRetry && pinFailure}
            {/* Searching replaces the body outright — hero, both shelves and the
          six sections — with one flat list of what matches. That is the
          "simplified categories" the mode is for: the same games in the same
          order, with the headings and the shortcuts taken away, because
          somebody who typed a name is not browsing shelves. The landmark
          keeps its name, so this is still the games list, filtered.

          With nothing typed it is every game, which is why opening search
          never shows an empty screen and clearing the field goes back to all
          titles instead of the empty state below. */}
            <nav id="game-search-results" className="game-sections" aria-label={t('gamesHeading')}>
              {results.length > 0 ? (
                <div className="game-grid">{renderGrid(results)}</div>
              ) : (
                /* One quiet line, and no suggestions, no "did you mean", no
               offer of something else to play. `role="status"` is what makes
               it reach a screen reader at all: nothing else about the page
               changes when the last match disappears. */
                <p className="game-search-empty" role="status">
                  {t('searchNoResults')}
                </p>
              )}
            </nav>
          </div>
        ) : (
          <>
            <div className="collection-intro">
              <header className="home-hero screen-header">
                {/*
              The collection mark, drawn to match assets/icon.svg (the launcher
              icon), public/favicon.svg and the hero on the PixApps page — same
              geometry, same colours, so the app opens on the icon that was
              tapped. It carries its own ink rather than the theme accent for the
              same reason an app icon does not repaint per theme. Keep the four in
              step if the mark ever changes.

              It replaced a ▦ glyph, which registry.ts also hands to Nonogram: the
              collection and one of the games were wearing the same face.
            */}
                <svg className="home-mark" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
                  <rect width="64" height="64" rx="14" fill="#232a33" />
                  <rect x="13" y="13" width="17" height="17" rx="4" fill="#fffdf8" />
                  <rect x="34" y="13" width="17" height="17" rx="4" fill="#fffdf8" />
                  <rect x="13" y="34" width="17" height="17" rx="4" fill="#fffdf8" />
                  <rect x="34" y="34" width="17" height="17" rx="4" fill="#8b95a3" />
                </svg>
                <h1 className="home-title">{SERIES_NAME}</h1>
                <div className="home-header-actions">
                  <button
                    ref={searchButtonRef}
                    type="button"
                    className="icon-btn"
                    aria-label={t('searchGames')}
                    onClick={openSearch}
                  >
                    <IconSearch />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={t('settings')}
                    ref={settingsButtonRef}
                    onClick={() => {
                      if (returnPlace) returnPlace.current = { kind: 'settings' };
                      onOpenSettings();
                    }}
                  >
                    <IconGear />
                  </button>
                </div>
                {taglineIsTrue ? <p className="home-tagline">{t('tagline')}</p> : null}
              </header>

              {/* Browser only, and only while there is a store to reach — the card
              answers both for itself, and renders nothing at all otherwise, so
              the app build has no gap where it would have been
              (WebAppStoreCard.tsx).

              Directly under the hero rather than below the shelves, where it
              used to sit (issue #192): the shelves grow with use, so on a
              browser that has played a few games the card was most of a screen
              down — and the arrivals it exists for are the ones who have never
              been here before. Above them it is at a fixed place on every
              visit, which is also what lets it stay small: nothing has to
              compete for a first glance it already has. */}
              <WebAppStoreCard />
            </div>

            {!inlineRetry && pinFailure}
            {/* The shelf the player arranged, above the one the shell keeps. Same
              grid as the category sections, because it is the same kind of thing:
              a shelf of titles, in an order somebody chose. */}
            {favorites.length > 0 ? (
              <nav className="game-favorites" aria-labelledby="home-favorites-heading">
                <h2 className="home-section-label" id="home-favorites-heading">
                  {t('favoritesHeading')}
                </h2>
                <div className="game-grid">{favorites.map((game) => renderButton(game))}</div>
              </nav>
            ) : null}

            {recent.length > 0 ? (
              <nav className="game-recent" aria-labelledby="home-recent-heading">
                <h2 className="home-section-label home-heading-with-icon" id="home-recent-heading">
                  <IconHistory className="home-heading-icon" />
                  {t('recentHeading')}
                </h2>
                {recent.map((game) => renderButton(game, 'game-row'))}
              </nav>
            ) : null}

            {/* Each cached club has a direct door in the existing Club House slot.
              Folding keeps a long membership list out of the game shelves;
              it uses the same local layout record as the category headings.
              Nothing about displaying or folding these doors starts a request. */}
            <div className="home-multiplayer">
              {clubConnections.length > 0 ? (
                <section className="home-club" aria-labelledby="home-club-heading">
                  <h2 className="home-section-label category-heading" id="home-club-heading">
                    <button
                      type="button"
                      className="category-toggle"
                      aria-expanded={!clubCollapsed}
                      aria-controls="home-club-doors"
                      onClick={toggleClubDisclosure}
                    >
                      <IconPeople className="home-entry-icon" />
                      <span className="category-name">{t('clubEntry')}</span>
                      <span className="category-rule" aria-hidden="true" />
                      <IconChevronRight className="category-chevron" />
                    </button>
                  </h2>
                  <div id="home-club-doors" hidden={clubCollapsed}>
                    {clubConnections.map((club) => (
                      <div className="home-club-row" key={club.endpoint}>
                        <button
                          type="button"
                          className="home-club-open"
                          data-home-door="records"
                          onClick={() => onOpenClub('home', club.endpoint, 'records')}
                        >
                          <span className="home-club-names">{club.clubName}</span>
                          <span className="game-row-chevron" aria-hidden="true">
                            <IconChevronRight />
                          </span>
                        </button>
                        {clubPlayAvailable && (
                          <button
                            type="button"
                            className="home-club-play"
                            data-home-door="play"
                            aria-label={`${t('clubPlayShortcut')} ${ONLINE_BETA_LABEL} · ${club.clubName}`}
                            onClick={() => onOpenClub('home', club.endpoint, 'play')}
                          >
                            {t('clubPlayShortcut')}
                            <OnlineBetaMark />
                          </button>
                        )}
                      </div>
                    ))}
                    <div className="home-club-links">
                      <button
                        type="button"
                        className="home-club-join"
                        data-home-door="club"
                        onClick={() => onOpenClub('home')}
                      >
                        {t('clubOverview')}
                      </button>
                      <button
                        type="button"
                        className="home-club-join"
                        data-home-door="join"
                        onClick={() => onOpenClub('join')}
                      >
                        {t('clubJoinNew')}
                      </button>
                    </div>
                  </div>
                </section>
              ) : (
                <button
                  type="button"
                  className="home-play-together"
                  data-home-door="club"
                  onClick={() => onOpenClub('discover')}
                >
                  <span className="home-play-together-title home-entry-title">
                    <IconPeople className="home-entry-icon" />
                    {t('clubEntry')}
                  </span>
                  <span className="home-play-together-body">{t('playTogetherBody')}</span>
                </button>
              )}

              <FindOpponentButton onFindOpponent={onFindOpponent} active={nearbyActive} />
            </div>

            {/* One landmark for the whole list, headed sections inside: six category
              navs would drown the landmark list, while the headings still let a
              reader (or a screen-reader's heading jump) skip a shelf at a time.
              Sections come from GAME_CATEGORIES; a game is listed under the one
              category it names in the registry, in registry order. */}
            <nav className="game-sections" aria-label={t('gamesHeading')}>
              {shelves.map(({ category, shelf, collapsed }, index) => {
                const hasNewGames =
                  collapsed && shelf.some((game) => !collapsed.gameIds.includes(game.id));
                const gridId = `category-${category.id}-games`;
                const CategoryIcon = CATEGORY_ICONS[category.id];
                return (
                  <div
                    key={category.id}
                    className={`game-category${collapsed ? ' is-collapsed' : ''}`}
                  >
                    <div className="category-heading-row">
                      <h2 className="home-section-label category-heading">
                        <button
                          type="button"
                          className="category-toggle"
                          aria-label={`${t(category.headingKey)} ${shelf.length}${hasNewGames ? ` ${t('categoryNewGames')}` : ''}`}
                          aria-expanded={!collapsed}
                          aria-controls={gridId}
                          onClick={() => {
                            setIndexOpen(false);
                            toggleCategory(category.id);
                          }}
                        >
                          <CategoryIcon className="home-heading-icon" />
                          <span className="category-name">{t(category.headingKey)}</span>
                          <span className="category-count">{shelf.length}</span>
                          {hasNewGames && (
                            <span className="category-new">{t('categoryNewGames')}</span>
                          )}
                          <span className="category-rule" aria-hidden="true" />
                          <IconChevronRight className="category-chevron" />
                        </button>
                      </h2>
                      {index === 0 && (
                        <div className="category-actions">
                          {canExpand && canCollapse && (
                            <button
                              type="button"
                              onClick={(event) => {
                                // This button goes away when everything is open.
                                if (document.activeElement === event.currentTarget) {
                                  allToggleRef.current?.focus({ preventScroll: true });
                                }
                                foldAll(false);
                              }}
                            >
                              {t('expandAllCategories')}
                            </button>
                          )}
                          <button
                            ref={allToggleRef}
                            type="button"
                            onClick={() => foldAll(canCollapse)}
                          >
                            {t(canCollapse ? 'collapseAllCategories' : 'expandAllCategories')}
                          </button>
                          {visibleTitles > 10 && (
                            <button
                              type="button"
                              ref={indexButton}
                              className="category-index-toggle"
                              title={t('openCategory')}
                              aria-label={t('openCategory')}
                              aria-controls="category-index"
                              aria-expanded={indexOpen}
                              onClick={() => setIndexOpen(!indexOpen)}
                            >
                              {indexOpen ? <IconClose /> : <IconIndex />}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                    {index === 0 && (
                      <div
                        id="category-index"
                        role="group"
                        aria-label={t('openCategory')}
                        hidden={!indexOpen}
                      >
                        {indexOpen &&
                          shelves.map((row) => {
                            const JumpIcon = CATEGORY_ICONS[row.category.id];
                            return (
                              <button
                                key={row.category.id}
                                type="button"
                                onClick={() => {
                                  destination.current = row.category.id;
                                  if (row.collapsed) toggleCategory(row.category.id);
                                  setIndexOpen(false);
                                }}
                              >
                                <JumpIcon className="home-heading-icon" />
                                {t(row.category.headingKey)}
                              </button>
                            );
                          })}
                      </div>
                    )}
                    <div id={gridId} className="game-grid" hidden={!!collapsed}>
                      {!collapsed && renderGrid(shelf)}
                    </div>
                  </div>
                );
              })}
            </nav>

            {visibleTitles + favorites.length > 10 && (
              <button
                type="button"
                className="collection-top"
                onClick={() => {
                  setIndexOpen(false);
                  searchButtonRef.current?.focus({ preventScroll: true });
                  if (window.scrollY > 0) window.scrollTo(0, 0);
                }}
              >
                <IconTop />
                {t('backToTop')}
              </button>
            )}

            {/* PixApps' other apps (issue #276): after the last shelf, so a
              player meets them only after every game, and inside this branch,
              so a search never shows them. A section and not a nav: it is not
              a way around this screen, so the navigation landmarks stay the
              three game lists. It renders nothing offline
              (MoreFromPixApps.tsx). */}
            <MoreFromPixApps />
          </>
        )}

        {/* Web build only — the home display unit (docs/ADS_POLICY.md「Web 版」).
          Renders nothing on the native app, whose only ad surface stays the
          anchored banner inside each game (BannerSlot). Kept outside the game
          list and far from anything tappable toward a game.

          Outside the search branch as well, and deliberately: unmounting the
          slot to open the search and mounting it again to close it would ask
          AdSense for a fresh impression every time somebody looked something
          up. The slot stays put and the results appear above it. */}
        <WebAdSlot />

        <BrandFooter />
      </div>

      <GameActionSheet
        game={menuGame}
        isFavorite={menuGame !== null && pinned.has(menuGame.id)}
        openedMidPress={menuMidPress}
        onToggleFavorite={() => {
          if (menuGame) {
            // A pinned Recent row moves to Favorites. An unpinned tile may
            // return to Recent. Both are next to the shelf.
            const from = menuTriggerRef.current?.element;
            const atTop =
              from?.closest('.game-recent') ||
              (from?.closest('.game-favorites') && getRecentGames().includes(menuGame.id));
            setPinTarget(atTop ? null : menuGame);
            toggleFavoriteGame(menuGame.id);
          }
          closeMenu();
        }}
        // Android only, and only when the launcher already answered "yes" at
        // boot (`homeShortcutsAvailable`, a runtime guard read once) — every
        // other build passes no prop at all, so the sheet draws no action for
        // a door that would not open. The sheet closes immediately: the
        // launcher raises its own confirmation on top of the app, and there
        // is nothing to await, since `requestHomeShortcut` never reports
        // whether a shortcut was actually created (issue #110). Favouriting
        // is a separate state above and is left untouched either way.
        onAddToHomeScreen={
          homeShortcutsAvailable()
            ? () => {
                if (menuGame) void requestHomeShortcut(menuGame);
                closeMenu();
              }
            : undefined
        }
        onClose={closeMenu}
      />
    </>
  );
}
