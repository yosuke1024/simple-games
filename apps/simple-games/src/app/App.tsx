import type { OnlineLaunchContext, OnlineStatusSnapshot } from '../ui/clubOnlineBridge';
import { OnlinePlayContext } from '../ui/onlinePlayBridge';
import { OnlineSessionReturn } from './OnlineSessionReturn';
import { MatchBoardHints } from './MatchBoardHints';
/**
 * The collection shell: which surface is on screen — the game list, the
 * shared settings, or one game. Games mount exclusively (battery: an
 * off-screen game does no work) and own their internal navigation; the shell
 * hears "exit" and an optional "play together" request. A user-started
 * nearby peer session is retained separately until explicitly ended.
 *
 * In the browser the screen is also an address. The shell opens on whatever
 * `?game=` asks for, writes each move into history, and follows Back and
 * Forward back out again (app/webRoute.ts, issue #83). None of that runs in
 * the app, which has no address bar and whose hardware back button already
 * owns the same gesture.
 *
 * The app has one door of its own: a home-screen shortcut to a game — on
 * Android an icon pinned to the launcher (issue #110), on iOS a quick action
 * in the app icon's menu, mirrored from the favourites (issue #114). Either
 * carries the same `?game=` address, arrives through the App plugin instead
 * of the address bar — at boot for a cold start, as `appUrlOpen` for a warm
 * one (app/shortcutLaunch.ts) — and touches no history, because there is none.
 *
 * Which door was used is the one thing the shell tells a game about itself
 * (`entry`, app/registry.ts, issue #113). It is a fact, not an instruction:
 * a game that keeps a suspended game of its own may open straight onto it
 * for a shortcut, and the shell never learns how it decided — or that it
 * decided anything.
 *
 * The Club House (docs/architecture/club.md) reaches the shell through three
 * doors — Settings › Advanced, the home's one Club slot, and on the web an
 * invite link — and through nothing else. The layer itself is a chunk the
 * shell asks app/clubGate.ts for only on one of those doors, or at boot when
 * this device has already joined; what it hands back is put on screen as one
 * more view and, for the result screens, behind `ClubBridgeContext`. A game
 * opened from a Club challenge remembers that it was (`from: 'club'`), so
 * leaving it returns to that challenge rather than to the collection.
 */
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import {
  Suspense,
  useCallback,
  useEffect,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { isManagedOwnerAdRemovalActive } from '../monetization/adRemoval';
import { markReviewPromptShown, shouldPromptReview } from '../services/review';
import { releaseSound } from '../services/sound';
import {
  ClubBridgeContext,
  type ClubBridge,
  type ClubConnectionSummary,
  type ClubEntry,
  type ClubFocus,
  type ClubInvite,
  type ClubModule,
  type ClubPlayRequest,
} from '../ui/clubBridge';
import { GameErrorBoundary } from '../ui/components/GameErrorBoundary';
import { GameLoadingFallback } from '../ui/components/GameLoadingFallback';
import { ReviewPrompt } from '../ui/components/ReviewPrompt';
import { consumeManagedOwnerReturn } from '../ui/managedOwnerReturn';
import { CollectionHomeScreen } from '../ui/screens/CollectionHomeScreen';
import { placeAtDoor, type CollectionPlace } from '../ui/screens/collectionPlace';
import { SettingsScreen } from '../ui/screens/SettingsScreen';
import {
  clubConnections,
  initClubGate,
  inviteFromAppLink,
  isConnected,
  loadClubAtBoot,
  loadClubForEntry,
  loadClubForInvite,
  noteClubConnections,
  takeInviteFromLocation,
} from './clubGate';
import { findAvailableGame, isAvailableGameId } from './gameChannel';
import { applyGameOrientation } from './gameOrientation';
import { getLazyRoot, resetLazyRoot } from './lazyRoots';
import {
  clearNearbyLocalData,
  getNearbyRoot,
  nearbyAvailable,
  nearbyDiscoveryAvailable,
  listenForMatchReturn,
  resetNearbyRoot,
  type NearbyGameId,
} from './nearbyGate';
import { recordGameOpened } from './recentGames';
import { type GameEntry, type GameId } from './registry';
import { shortcutLaunchGame, shortcutLaunchUrl } from './shortcutLaunch';
import { nativeGameTarget } from './nativeGameLink';
import { remoteGameTarget } from './remoteGameLink';
import {
  currentRouteGame,
  popRoute,
  pushRoute,
  settleStaleRoute,
  startRoute,
  webRoutingEnabled,
} from './webRoute';

type View =
  | { kind: 'collection' }
  | { kind: 'nearby' }
  | { kind: 'settings'; clubTop?: number }
  | {
      kind: 'game';
      gameId: GameId;
      entry: GameEntry;
      /** Opened from a Club challenge: leaving goes back to the Club, not the collection. */
      from?: 'club';
    }
  | {
      kind: 'club';
      settingsTop?: number;
      clubEndpoint?: string;
      clubTab?: 'records' | 'play';
      onlineGame?: NearbyGameId;
      onlineEndpoint?: string;
      entry: ClubEntry;
      invite?: ClubInvite | null;
      focus?: ClubFocus | null;
      /** Bumped by each open of an invite link, so the same link opened again is a new door. */
      opened?: number;
    };

// Measurement must never disturb a player, so a chunk that never arrives is
// swallowed — but not silently: an unheard failure is how the browser build
// shipped while sending nothing at all (issue #84). `import.meta.env.DEV` is
// false in every released build, so this folds away with its message.
function reportAnalyticsLoadFailure(error: unknown): void {
  if (import.meta.env.DEV) console.warn('web analytics did not load', error);
}

function trackWebGameOpened(gameId: GameId): void {
  if (import.meta.env.MODE !== 'web') return;
  const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim();
  if (!measurementId) return;

  void import('../services/analytics/web')
    .then((m) => m.trackGameOpened(gameId, measurementId))
    .catch(reportAnalyticsLoadFailure);
}

function trackWebGameClosed(gameId: GameId): void {
  if (import.meta.env.MODE !== 'web') return;
  const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID?.trim();
  if (!measurementId) return;

  void import('../services/analytics/web')
    .then((m) => m.trackGameClosed(gameId, measurementId))
    .catch(reportAnalyticsLoadFailure);
}

/**
 * The screen the shell opens on. In the browser that is whatever the address
 * asks for, decided before the first render so a direct link paints the game
 * rather than flashing the collection on the way to it. The app opens on the
 * collection — unless a home-screen shortcut asked for a game, which boot has
 * already read (app/shortcutLaunch.ts) so the same rule holds: the game
 * paints first, and the collection never flashes on the way.
 *
 * A `?game=` address is not a shortcut, however much the two share. The
 * browser has no home screen to pin to, and a link somebody followed is an
 * introduction to the game, not a way back into one already begun
 * (docs/WEB_VERSION.md「URL(ゲーム別の入口)」) — so it enters by the
 * ordinary door.
 */
function initialView(): View {
  // An invite link (club.md §7-1), browser only: the Join screen is the page
  // that was asked for. The token leaves the address here, before anything
  // else runs (app/clubGate.ts). Under StrictMode React calls this twice and
  // keeps the first answer, so the second call finding the fragment already
  // gone changes nothing.
  if (webRoutingEnabled()) {
    // The owner explicitly refreshed a benefit that stopped an already loaded
    // Web ad SDK. Its one-shot hint contains no key; only the locally verified
    // cache can reopen this screen. An invite still takes precedence.
    const returnToOwner = consumeManagedOwnerReturn();
    const invite = takeInviteFromLocation();
    if (invite) return { kind: 'club', entry: 'invite', invite };
    if (returnToOwner && isManagedOwnerAdRemovalActive()) {
      return { kind: 'club', entry: 'managed' };
    }
  }
  if (!webRoutingEnabled()) {
    // An invite link opened the app (App Links / Universal Links): its Join screen.
    const invite = inviteFromAppLink(shortcutLaunchUrl());
    if (invite) return { kind: 'club', entry: 'invite', invite };
    const shortcutGame = shortcutLaunchGame();
    return shortcutGame
      ? { kind: 'game', gameId: shortcutGame, entry: 'shortcut' }
      : { kind: 'collection' };
  }
  const gameId = currentRouteGame();
  if (!gameId) return { kind: 'collection' };
  return { kind: 'game', gameId, entry: 'collection' };
}

export function App() {
  const [onlineLaunch, setOnlineLaunch] = useState<OnlineLaunchContext | null>(null);
  const onlineLaunchRef = useRef<OnlineLaunchContext | null>(null);
  const [onlineStatus, setOnlineStatus] = useState<OnlineStatusSnapshot | null>(null);
  const [view, setView] = useState<View>(initialView);
  const [reviewPromptOpen, setReviewPromptOpen] = useState(false);
  // Bumped by the error screen's retry so the game subtree remounts and the
  // recreated lazy wrapper (lazyRoots.ts) gets a fresh chance to load.
  const [gameNonce, setGameNonce] = useState(0);
  // Mount this feature only after a supported game's explicit request. Keep
  // that one instance across navigation so Back does not end a peer session.
  const [remoteLink, setRemoteLink] = useState<string | null>(null);
  const remoteLaunchHandled = useRef(false);
  const remoteOffer = useRef<string | null>(null);
  const [nearbyGame, setNearbyGame] = useState<NearbyGameId | null>(null);
  const [nearbyBrowsing, setNearbyBrowsing] = useState(false);
  const [nearbyActive, setNearbyActive] = useState(false);
  const nearbyActiveRef = useRef(false);
  const nearbyStop = useRef<(() => Promise<void>) | null>(null);
  const nearbyReset = useRef<Promise<void> | null>(null);
  const [nearbyResetting, setNearbyResetting] = useState(false);
  const nearbyOrigin = useRef<Extract<View, { kind: 'game' | 'collection' | 'club' }> | null>(null);
  const [nearbyNonce, setNearbyNonce] = useState(0);

  const orientationGame =
    view.kind === 'game' ? view.gameId : view.kind === 'nearby' ? nearbyGame : null;
  useEffect(() => {
    void applyGameOrientation(orientationGame);
  }, [orientationGame]);
  useEffect(
    () => () => {
      void applyGameOrientation(null);
    },
    [],
  );

  /**
   * The Club House layer, once something asked for it (app/clubGate.ts) —
   * null on every device that has not joined and has not pressed a Club
   * door. `connections` starts from what boot read out of `sg.club`, so the
   * home's slot is right before the layer has loaded at all.
   */
  const [clubModule, setClubModule] = useState<ClubModule | null>(null);
  const [connections, setConnections] = useState<readonly ClubConnectionSummary[]>(clubConnections);
  /**
   * Where leaving a game opened from a Club's Today list returns to (club.md
   * §6-2): the challenge to show again. Only a way back — the game's result goes
   * out through the bridge like any other, to every Club. A ref, because
   * `exitGame` reads it from a callback that never changes.
   */
  const clubFocusRef = useRef<ClubFocus | null>(null);
  /**
   * The screen the shell has decided on, readable from a listener that
   * outlives a render — and updated at the decision rather than at the commit
   * that follows it. Every transition goes through `show`, so two of them in
   * one tick see each other: leaving a game twice in a row must not walk back
   * twice, which in the browser would be a step out of the site.
   *
   * It also lets the callbacks below close over nothing, so `exitGame` — the
   * `onExit` every game is handed — keeps one identity for the shell's life.
   */
  const viewRef = useRef(view);
  const collectionPlace = useRef<CollectionPlace | null>(null);
  const pendingClub = useRef<(() => void) | null>(null);
  useLayoutEffect(() => () => pendingClub.current?.(), []);
  const show = useCallback((next: View) => {
    pendingClub.current?.();
    if (viewRef.current.kind === 'collection' && next.kind !== 'collection') {
      // A tile carries its own anchor. Browser Forward and other exits can
      // leave the list without a click on a tile.
      collectionPlace.current ??= { kind: 'scroll', y: window.scrollY };
    }
    viewRef.current = next;
    setView(next);
  }, []);

  const returningToSettings = view.kind === 'settings' && view.clubTop !== undefined;
  useLayoutEffect(() => {
    if (view.kind !== 'collection' && !returningToSettings && window.scrollY !== 0)
      window.scrollTo(0, 0);
  }, [view.kind, returningToSettings]);

  useEffect(() => {
    if (!nearbyActive) return;
    let disposed = false;
    let remove: (() => void) | undefined;
    void listenForMatchReturn(() => {
      if (disposed || !nearbyActiveRef.current || nearbyReset.current) return;
      releaseSound();
      show({ kind: 'nearby' });
    })
      .then((stop) => {
        if (disposed) stop();
        else remove = stop;
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      remove?.();
    };
  }, [nearbyActive, show]);

  const goCollection = useCallback(() => show({ kind: 'collection' }), [show]);
  const backFromClub = useCallback(() => {
    const current = viewRef.current;
    if (current.kind !== 'club') return;
    if (current.settingsTop !== undefined) show({ kind: 'settings', clubTop: current.settingsTop });
    else goCollection();
  }, [goCollection, show]);
  const noteNearbyActive = useCallback((active: boolean) => {
    nearbyActiveRef.current = active;
    setNearbyActive(active);
  }, []);
  const noteOnlineStatus = useCallback((status: OnlineStatusSnapshot) => {
    if (status.clubId === onlineLaunchRef.current?.clubId) setOnlineStatus(status);
  }, []);
  const launchOnline = useCallback(
    (launch: OnlineLaunchContext) => {
      if (nearbyReset.current || !nearbyAvailable(launch.gameId)) return;
      if (nearbyActiveRef.current) {
        show({ kind: 'nearby' });
        return;
      }
      const current = viewRef.current;
      nearbyOrigin.current =
        current.kind === 'club'
          ? {
              ...current,
              ...(current.onlineGame ? { onlineGame: launch.gameId } : {}),
              clubEndpoint: launch.clubEndpoint ?? current.clubEndpoint,
              clubTab: 'play',
              onlineEndpoint: launch.clubEndpoint ?? current.onlineEndpoint,
            }
          : { kind: 'club', entry: 'home', onlineEndpoint: launch.clubEndpoint };
      onlineLaunchRef.current = launch;
      setOnlineLaunch(launch);
      setOnlineStatus(null);
      setRemoteLink(null);
      remoteOffer.current = null;
      setNearbyBrowsing(false);
      setNearbyGame(launch.gameId);
      setNearbyNonce((n) => n + 1);
      releaseSound();
      show({ kind: 'nearby' });
    },
    [show],
  );
  const registerNearbyStop = useCallback((stop: (() => Promise<void>) | null) => {
    nearbyStop.current = stop;
  }, []);
  const openPlayTogether = useCallback(() => {
    const current = viewRef.current;
    if (nearbyReset.current || current.kind !== 'game' || !nearbyAvailable(current.gameId)) return;
    // A gathering belongs to one selected game. Returning through another game's
    // home must never replace its adapter or silently abandon the existing peer.
    if (nearbyActiveRef.current) {
      releaseSound();
      show({ kind: 'nearby' });
      return;
    }
    onlineLaunchRef.current = null;
    setOnlineLaunch(null);
    setOnlineStatus(null);
    nearbyOrigin.current = { ...current, entry: 'collection' };
    setRemoteLink(null);
    remoteOffer.current = null;
    releaseSound();
    setNearbyBrowsing(false);
    setNearbyGame(current.gameId);
    show({ kind: 'nearby' });
  }, [show]);
  const findNearbyOpponent = useCallback(() => {
    if (nearbyReset.current || !nearbyDiscoveryAvailable()) return;
    collectionPlace.current = placeAtDoor('nearby');
    releaseSound();
    if (!nearbyActiveRef.current) {
      onlineLaunchRef.current = null;
      setOnlineLaunch(null);
      setOnlineStatus(null);
      nearbyOrigin.current = { kind: 'collection' };
      setRemoteLink(null);
      remoteOffer.current = null;
      setNearbyGame(null);
      setNearbyBrowsing(true);
      // A previously joined match may have ended while this view was hidden.
      // A new search must not reuse its ended game root or selected adapter.
      setNearbyNonce((n) => n + 1);
    }
    show({ kind: 'nearby' });
  }, [show]);
  const returnFromNearby = useCallback(() => {
    releaseSound();
    show(nearbyOrigin.current ?? { kind: 'collection' });
    if (!nearbyActiveRef.current) {
      onlineLaunchRef.current = null;
      setOnlineLaunch(null);
      setOnlineStatus(null);
      setRemoteLink(null);
      remoteOffer.current = null;
      setNearbyGame(null);
      setNearbyBrowsing(false);
    }
  }, [show]);
  const stopBeforeRestore = useCallback(async () => {
    const stop = nearbyStop.current;
    noteNearbyActive(false);
    onlineLaunchRef.current = null;
    setOnlineLaunch(null);
    setOnlineStatus(null);
    setRemoteLink(null);
    remoteOffer.current = null;
    setNearbyGame(null);
    setNearbyBrowsing(false);
    await stop?.();
  }, [noteNearbyActive]);
  const resetNearbyData = useCallback(() => {
    if (nearbyReset.current) return nearbyReset.current;
    // Stop before the history deletion barrier; no retained session may
    // recreate its transcript after Reset Local Data has completed. Remove
    // its UI immediately and disallow another start until deletion settles,
    // including when Settings is left during the bounded native stop.
    const stop = nearbyStop.current;
    noteNearbyActive(false);
    onlineLaunchRef.current = null;
    setOnlineLaunch(null);
    setOnlineStatus(null);
    setRemoteLink(null);
    remoteOffer.current = null;
    setNearbyGame(null);
    setNearbyBrowsing(false);
    setNearbyResetting(true);
    const task = (async () => {
      await stop?.();
      await clearNearbyLocalData();
    })().finally(() => {
      nearbyReset.current = null;
      setNearbyResetting(false);
    });
    nearbyReset.current = task;
    return task;
  }, [noteNearbyActive]);
  /**
   * Settings can change which Clubs this device holds — a restore brings them back,
   * Reset Local Data removes them — so the home reads `sg.club` again on the way back.
   * A local read, the same one boot makes (clubGate.ts).
   */
  const backFromSettings = useCallback(() => {
    void initClubGate()
      .catch(() => undefined)
      .then(() => {
        setConnections(clubConnections());
        // A restore can bring Clubs to a device that never loaded the layer: results
        // are sent (or queued) only through it, as after a boot that found them.
        void loadClubAtBoot()?.then((module) => {
          if (module) setClubModule(module);
        });
      });
    show({ kind: 'collection' });
  }, [show]);
  const openSettings = useCallback(() => show({ kind: 'settings' }), [show]);

  /**
   * Everything that happens when a game leaves the screen, wherever the
   * request came from — the game's own back control, the browser's, or a
   * home-screen shortcut to a different game. Teardown only: what the player
   * is shown next is the caller's decision, and so is whether this is a
   * moment to ask them anything (`offerReviewIfDue`).
   */
  const leaveGame = useCallback((gameId: GameId) => {
    trackWebGameClosed(gameId);
    // The game's audio must not outlive it: suspend the shared context now
    // instead of waiting out its idle timer (docs/GAME_LIFECYCLE.md).
    releaseSound();
    // The way back belongs to the board it was opened for; whichever way
    // that board left the screen, the next game starts without one.
    clubFocusRef.current = null;
  }, []);

  /**
   * The review question's only doorway (docs/REVIEW_PROMPT_POLICY.md):
   * leaving a game for the collection by the game's own back control — a
   * natural pause, never at launch and never mid-game. The showing is booked
   * immediately so a killed app cannot turn one ask into several. It never
   * fires in the browser, which has no installed app to rate.
   *
   * Not a doorway: a home-screen shortcut that swaps one game for another, or
   * a retired shortcut that lands on the collection (issue #110). The player
   * was on their way somewhere; a question in the doorway is not a pause.
   */
  const offerReviewIfDue = useCallback(() => {
    if (!shouldPromptReview()) return;
    markReviewPromptShown();
    setReviewPromptOpen(true);
  }, []);

  /**
   * Closing the question, by every route there is: the dialog's own "not
   * now", a tap outside it, and Android's hardware back — which reaches it
   * through the collection's listener rather than one of the shell's, because
   * back has exactly one owner per screen (see the effect below, issue #173).
   * None of them is an answer (docs/REVIEW_PROMPT_POLICY.md「あとで」): the
   * showing was booked when it opened, and the question retires only when the
   * player picks one of the two answers.
   */
  const closeReviewPrompt = useCallback(() => setReviewPromptOpen(false), []);

  // Opening a game is also what feeds the home's shortcut row: the shell
  // records what it mounted, so no game has to report anything (recentGames.ts).
  // Recorded at the tap, not after the chunk resolves: the row reflects what
  // the player chose, and a load failure is rare enough not to complicate it.
  const enterGame = useCallback(
    (gameId: GameId, entry: GameEntry, club?: { from: 'club' }) => {
      // Every door asks app/gameChannel.ts before it offers a game; this is
      // the one open point behind them, so a door that forgot to ask (a title
      // the iOS app leaves out, a beta title on the app) opens nothing and
      // records nothing.
      if (!isAvailableGameId(gameId)) {
        show({ kind: 'collection' });
        return;
      }
      recordGameOpened(gameId);
      trackWebGameOpened(gameId);
      show({ kind: 'game', gameId, entry, ...club });
    },
    [show],
  );

  const openGame = useCallback(
    (gameId: GameId) => {
      enterGame(gameId, 'collection');
      if (webRoutingEnabled()) pushRoute(gameId);
    },
    [enterGame],
  );

  const openGameFromNearby = useCallback(
    (gameId: NearbyGameId) => {
      if (viewRef.current.kind !== 'nearby' || nearbyReset.current || nearbyActiveRef.current)
        return;
      // The browser stops discovery before handing navigation back to the shell.
      releaseSound();
      setNearbyGame(null);
      setNearbyBrowsing(false);
      openGame(gameId);
    },
    [openGame],
  );

  // Only a game can be left, and only once: a second call from a subtree that
  // has not unmounted yet would otherwise close the same session twice and
  // take a second step back through the browser's history.
  //
  // A challenge game goes back where it came from — the Club, showing that
  // challenge again — and is not a doorway for the review question: the
  // player is in the middle of something with other people, not pausing. Nor
  // is there a route to pop, because playChallenge never pushed one.
  const exitGame = useCallback(() => {
    const current = viewRef.current;
    if (current.kind !== 'game') return;
    const focus = clubFocusRef.current;
    leaveGame(current.gameId);
    if (current.from === 'club') {
      show({
        kind: 'club',
        entry: 'home',
        focus,
      });
      return;
    }
    show({ kind: 'collection' });
    if (!nearbyActiveRef.current) offerReviewIfDue();
    if (webRoutingEnabled()) popRoute();
  }, [leaveGame, offerReviewIfDue, show]);

  /**
   * A Club door was pressed (club.md §2-1, §2-3). The layer is loaded on the
   * press and on nothing else; a load that fails changes nothing on screen
   * (club.md §12-2 (e)) — the player is still where they pressed. So is a
   * player who moved on while it loaded: the Club opens only over the screen
   * the press came from.
   */
  const openClub = useCallback(
    (
      entry: 'settings' | 'home' | 'join' | 'discover',
      clubEndpoint?: string,
      clubTab?: 'records' | 'play',
      settingsTop?: number,
    ) => {
      const next: View = { kind: 'club', entry, clubEndpoint, clubTab, settingsTop };
      // Capture the pressed row while mounted. Only commit it after a
      // successful entry, so a cancelled or failed import leaves no return.
      const place =
        entry === 'settings'
          ? null
          : placeAtDoor(clubTab ?? (entry === 'join' ? 'join' : 'club'), connections, clubEndpoint);
      // Listen only during the import. The site menu lives outside React's
      // root, and leaving the page should also supersede a pending entry.
      pendingClub.current?.();
      const events = [
        'pointerdown',
        'click',
        'keydown',
        'input',
        'change',
        'wheel',
        'pagehide',
        'visibilitychange',
      ];
      function cancel() {
        if (pendingClub.current !== cancel) return;
        pendingClub.current = null;
        for (const type of events) window.removeEventListener(type, cancel, true);
      }
      pendingClub.current = cancel;
      for (const type of events)
        window.addEventListener(type, cancel, { capture: true, passive: true });
      void loadClubForEntry().then((module) => {
        if (pendingClub.current !== cancel) return;
        cancel();
        if (!module) return;
        if (place) collectionPlace.current = place;
        setClubModule(module);
        show(next);
      });
    },
    [connections, show],
  );
  const openOnlineFromGame = useCallback(() => {
    const current = viewRef.current;
    if (current.kind !== 'game' || !nearbyAvailable(current.gameId)) return;
    if (onlineLaunchRef.current && nearbyActiveRef.current) {
      show({ kind: 'nearby' });
      return;
    }
    void loadClubForEntry().then((module) => {
      if (!module || viewRef.current !== current) return;
      setClubModule(module);
      show({ kind: 'club', entry: 'home', onlineGame: current.gameId as NearbyGameId });
    });
  }, [show]);
  const openClubFromSettings = useCallback(
    (top: number) => openClub('settings', undefined, undefined, top),
    [openClub],
  );

  /**
   * `Play` on a Club challenge. The game opens by the ordinary door, recorded
   * as opened like any other; the shell keeps the challenge to come back to (the
   * game is handed nothing).
   *
   * No `?game=` is pushed in the browser. Back from a challenge returns to
   * the Club, not the collection, so a history entry for the game would be a
   * step that leads somewhere the shell does not go — and the address bar
   * never pointed at the game in the first place: it stays the Club's page.
   */
  const playChallenge = useCallback(
    ({ gameId, focus }: ClubPlayRequest) => {
      clubFocusRef.current = focus;
      enterGame(gameId, 'collection', { from: 'club' });
    },
    [enterGame],
  );

  const onClubConnectionsChanged = useCallback(
    (next: readonly ClubConnectionSummary[]) => {
      noteClubConnections(next);
      setConnections(next);
      const active = onlineLaunchRef.current;
      if (
        active?.clubEndpoint &&
        !next.some((connection) => connection.endpoint === active.clubEndpoint)
      ) {
        const stop = nearbyStop.current;
        onlineLaunchRef.current = null;
        setOnlineLaunch(null);
        setOnlineStatus(null);
        noteNearbyActive(false);
        setNearbyGame(null);
        setNearbyBrowsing(false);
        void stop?.();
        if (viewRef.current.kind === 'nearby') show({ kind: 'club', entry: 'home' });
      }
    },
    [noteNearbyActive, show],
  );

  // The send function is the layer's, made once per module; it reads the
  // joined Clubs at call time, so a Club joined or left since needs no new one.
  const clubFunctions = useMemo(
    () => (clubModule ? clubModule.createBridge() : null),
    [clubModule],
  );
  const bridge = useMemo<ClubBridge | null>(
    () => (clubFunctions ? { connections, ...clubFunctions } : null),
    [clubFunctions, connections],
  );

  /**
   * Boot: count a direct arrival on a game as an open, so the shortcut row
   * and the shell's own measurement see it exactly the way they see a tap on
   * a tile. A direct arrival is the browser's `?game=` or, in the Android app,
   * a home-screen shortcut (app/shortcutLaunch.ts). The browser also settles
   * the address on the screen that was just opened — dropping an id the
   * registry no longer carries; the app has no address to settle.
   *
   * Guarded rather than left to an empty dependency list because React's
   * StrictMode runs mount effects twice in development, and `game_open` is
   * not an event to send twice for one arrival.
   */
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const arrived = viewRef.current;
    const gameId = arrived.kind === 'game' ? arrived.gameId : null;
    if (webRoutingEnabled()) startRoute(gameId);
    if (gameId) {
      recordGameOpened(gameId);
      trackWebGameOpened(gameId);
    }
    // The Club layer at boot, following an explicit Club action:
    // the page is an invite link (initialView already chose the Join screen),
    // or this device has joined a Club, whose home slot and result-screen
    // action need the layer. The owner-benefit reload resumes its prior entry.
    // An entry that cannot load its layer falls back
    // to the collection rather than leaving a loading screen up for good.
    if (arrived.kind === 'club') {
      const pendingModule = arrived.entry === 'managed' ? loadClubForEntry() : loadClubForInvite();
      void pendingModule.then((module) => {
        if (module) setClubModule(module);
        else if (viewRef.current === arrived) show({ kind: 'collection' });
      });
    } else if (isConnected()) {
      void loadClubAtBoot()?.then((module) => {
        if (module) setClubModule(module);
      });
    }
  }, [show]);

  /**
   * A home-screen shortcut tapped while the app is already running. On
   * Android the activity is `singleTask`, so the launcher's Intent arrives as
   * `onNewIntent` and the App plugin raises it here with the URI the shortcut
   * carries — the same `?game=` address the browser reads (issue #110). On
   * iOS AppDelegate.swift hands a tapped quick action to the same plugin as a
   * URL open, so it arrives here the same way (issue #114).
   *
   * The same comparison the browser's `popstate` makes: what the URI asks for
   * against what is showing. The same game already on screen — wherever
   * inside it the player is — is left exactly alone; a shortcut is a door,
   * not a reset. A different game closes this one and opens that one, without
   * the review question in between (`offerReviewIfDue`). An id this build no
   * longer carries lands on the collection: the fail-safe for a shortcut that
   * outlived its game.
   *
   * On a cold start the plugin may raise this once more for the launch
   * itself, retained until a listener exists (Android always does; iOS only
   * when its App plugin was already loaded when the item was handed over).
   * By then boot has already opened that game (`initialView`), so the
   * comparison finds nothing to do.
   */
  // Armed only while the Join screen the launch link opened is still the one showing:
  // a replay that never comes (iOS may not raise one) must not swallow a later tap.
  const launchInviteToken = useRef(inviteFromAppLink(shortcutLaunchUrl())?.token ?? null);
  useEffect(() => {
    const token = launchInviteToken.current;
    if (token !== null && !(view.kind === 'club' && view.invite?.token === token)) {
      launchInviteToken.current = null;
    }
  }, [view]);
  const openRemoteLink = useCallback(
    (url: string | null) => {
      const target = remoteGameTarget(url);
      if (!target || !url || !nearbyDiscoveryAvailable() || nearbyReset.current) return false;
      if (!onlineLaunchRef.current || !nearbyActiveRef.current) return true;
      if (target.kind === 'offer') remoteOffer.current = url;
      setRemoteLink(url);
      releaseSound();
      show({ kind: 'nearby' });
      return true;
    },
    [show],
  );
  useEffect(() => {
    if (remoteLaunchHandled.current) return;
    remoteLaunchHandled.current = true;
    openRemoteLink(shortcutLaunchUrl());
  }, [openRemoteLink]);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = CapacitorApp.addListener('appUrlOpen', ({ url }) => {
      if (openRemoteLink(url)) return;
      // An invite link while the app runs: its Join screen, over whatever was showing.
      // The cold-start replay of the same link finds that screen already up.
      const invite = inviteFromAppLink(url);
      if (invite) {
        // The launch link itself, raised once more on a cold start: boot already opened it.
        if (launchInviteToken.current === invite.token) {
          launchInviteToken.current = null;
          return;
        }
        launchInviteToken.current = null;
        const current = viewRef.current;
        if (current.kind === 'game') leaveGame(current.gameId);
        // Opened again later (after a request was approved, say), it opens afresh, so
        // the Club House asks about the request again.
        const opened = (current.kind === 'club' ? (current.opened ?? 0) : 0) + 1;
        void loadClubForInvite().then((module) => {
          if (!module) return;
          setClubModule(module);
          show({ kind: 'club', entry: 'invite', invite, opened });
        });
        return;
      }
      const gameLink = nativeGameTarget(url);
      if (!gameLink) return;
      launchInviteToken.current = null;
      const current = viewRef.current;
      const showing = current.kind === 'game' ? current.gameId : null;
      const target = gameLink.gameId;
      // Nothing to do only when that game, or the collection, is already showing:
      // from Settings, the Club House or Nearby a collection link still goes home.
      if (target !== null ? showing === target : current.kind === 'collection') return;
      if (showing !== null) leaveGame(showing);
      if (target !== null) enterGame(target, 'shortcut');
      else show({ kind: 'collection' });
    });
    return () => {
      void handle.then((h) => h.remove()).catch(() => undefined);
    };
  }, [enterGame, leaveGame, openRemoteLink, show]);

  /**
   * Back and Forward, browser only. The address is the truth here: whatever
   * entry the browser lands on decides the screen, and the difference between
   * that and what is showing decides what has to be closed and opened.
   *
   * A step this shell asked for itself (exitGame's `history.back()`) arrives
   * here too — by then the screen already agrees with the address, so the
   * comparison finds nothing to do and the close is not counted twice.
   *
   * Only games are in the address. The settings screen is not, so Back does
   * not close it — it leaves the site, which is what Back did on every screen
   * before any of this existed (docs/WEB_VERSION.md「URL(ゲーム別の入口)」).
   *
   * The one thing this handler writes back is a `?game=` this build cannot
   * open: `settleStaleRoute` drops it exactly as boot does, before the
   * comparison, so an entry made by a newer build — or by a typo somebody
   * opened once — leaves the collection on screen *and* an address that says
   * so, rather than one that is still bookmarkable as nothing (issue #172).
   * It fires ahead of the early return below because the address can be wrong
   * while the screen is already right.
   */
  useEffect(() => {
    if (!webRoutingEnabled()) return;
    // Browser restoration uses stale absolute pixels when a new recent row
    // moves the list. The collection restores its own anchor before paint.
    const restoration = window.history.scrollRestoration;
    if (restoration) window.history.scrollRestoration = 'manual';
    const onPopState = () => {
      settleStaleRoute();
      const showing = viewRef.current.kind === 'game' ? viewRef.current.gameId : null;
      const target = currentRouteGame();
      if (showing === target) return;
      if (showing !== null) leaveGame(showing);
      if (target !== null) {
        enterGame(target, 'collection');
      } else {
        show({ kind: 'collection' });
        // The browser's Back out of a game is the same pause as the game's
        // own back control — though in the browser the question is never
        // actually asked (services/review.ts is native-only).
        offerReviewIfDue();
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
      if (restoration) window.history.scrollRestoration = restoration;
    };
  }, [enterGame, leaveGame, offerReviewIfDue, show]);

  // This selector activates the title's styles, including compact headings.
  // Switch them before child layout effects measure a returning tile. A parent
  // layout effect is too late and can give the collection a taller header.
  const styledGame = view.kind === 'game' ? view.gameId : null;
  useInsertionEffect(() => {
    const root = document.documentElement;
    if (styledGame) root.dataset.game = styledGame;
    else delete root.dataset.game;
    return () => {
      delete root.dataset.game;
    };
  }, [styledGame]);

  const NearbyRoot = nearbyGame || nearbyBrowsing ? getNearbyRoot() : null;
  const nearbyVisible = view.kind === 'nearby';
  return (
    <ClubBridgeContext.Provider value={bridge}>
      <OnlinePlayContext.Provider
        value={
          view.kind === 'game' && nearbyAvailable(view.gameId)
            ? { open: openOnlineFromGame, active: !!onlineLaunch && nearbyActive }
            : null
        }
      >
        <div className="online-session-shell">
          {onlineLaunch &&
            onlineStatus &&
            onlineStatus.phase !== 'ended' &&
            !nearbyVisible &&
            nearbyActive && (
              <OnlineSessionReturn
                clubName={onlineLaunch.clubName}
                gameTitle={findAvailableGame(onlineLaunch.gameId)?.title ?? onlineLaunch.gameId}
                needsAttention={onlineStatus.needsAttention}
                onReturn={() => {
                  releaseSound();
                  show({ kind: 'nearby' });
                }}
              />
            )}
          <div className="online-session-main">
            {nearbyVisible ? null : renderView()}
            {NearbyRoot && (
              <div className="retained-peer-root" hidden={!nearbyVisible} inert={!nearbyVisible}>
                <GameErrorBoundary
                  key={nearbyNonce}
                  active={nearbyVisible}
                  onExit={returnFromNearby}
                  onRetry={() => {
                    noteNearbyActive(false);
                    if (nearbyBrowsing) setNearbyGame(null);
                    resetNearbyRoot();
                    setNearbyNonce((n) => n + 1);
                  }}
                >
                  <MatchBoardHints gameId={nearbyGame} visible={nearbyVisible}>
                    <Suspense
                      fallback={
                        <GameLoadingFallback onExit={returnFromNearby} active={nearbyVisible} />
                      }
                    >
                      <NearbyRoot
                        key={nearbyBrowsing ? 'browser' : nearbyGame}
                        gameId={nearbyGame}
                        onlineLaunch={onlineLaunch ?? undefined}
                        onOnlineStatusChange={noteOnlineStatus}
                        remoteLink={remoteLink}
                        onRemoteLinkConsumed={() => setRemoteLink(null)}
                        onGameSelected={setNearbyGame}
                        onOpenGame={openGameFromNearby}
                        visible={nearbyVisible}
                        onExit={returnFromNearby}
                        onActiveChange={noteNearbyActive}
                        onRegisterStop={registerNearbyStop}
                      />
                    </Suspense>
                  </MatchBoardHints>
                </GameErrorBoundary>
              </div>
            )}
          </div>
        </div>
      </OnlinePlayContext.Provider>
    </ClubBridgeContext.Provider>
  );

  function renderView() {
    if (view.kind === 'game') {
      const gameId = view.gameId;
      const from = view.from;
      const LazyRoot = getLazyRoot(gameId);
      if (LazyRoot) {
        return (
          <GameErrorBoundary
            key={`${gameId}:${gameNonce}`}
            onExit={exitGame}
            onRetry={() => {
              resetLazyRoot(gameId);
              // A second attempt goes in by the ordinary door. Whatever threw
              // is unknown from here, and one of the things it could have been
              // is the game opening straight onto a suspended board it could
              // not draw (issue #113) — a retry that repeats that lands on the
              // same screen twice. The way back is kept, though: a game opened
              // from the Club still returns to the Club.
              show({ kind: 'game', gameId, entry: 'collection', from });
              setGameNonce((n) => n + 1);
            }}
          >
            <LazyRoot
              onExit={exitGame}
              entry={view.entry}
              {...(!nearbyResetting && !(onlineLaunch && nearbyActive) && nearbyAvailable(gameId)
                ? {
                    onPlayTogether: openPlayTogether,
                    playTogetherActive: nearbyActive,
                  }
                : {})}
            />
          </GameErrorBoundary>
        );
      }
    }
    if (view.kind === 'settings') {
      return (
        <SettingsScreen
          onBack={backFromSettings}
          onOpenClub={openClubFromSettings}
          clubTop={view.clubTop}
          onResetNearby={resetNearbyData}
          onBeforeRestore={stopBeforeRestore}
        />
      );
    }
    // The Club view. Its hardware back is the Club screen's own (it registers
    // the listener while mounted), as in Settings. Until the layer arrives, the same quiet waiting
    // screen a game chunk gets, which owns back for that moment itself.
    if (view.kind === 'club') {
      if (!clubModule) return <GameLoadingFallback onExit={backFromClub} />;
      return (
        <clubModule.ClubRoot
          // A new invite is a new door: the Club decides its first screen once per mount.
          key={view.invite ? `invite:${view.invite.token}:${view.opened ?? 0}` : 'club'}
          entry={view.entry}
          clubEndpoint={view.clubEndpoint}
          clubTab={view.clubTab}
          onlineGame={view.onlineGame}
          onlineEndpoint={view.onlineEndpoint}
          onlineSessionActive={!!onlineLaunch && nearbyActive}
          onPlayOnline={launchOnline}
          invite={view.invite}
          focus={view.focus}
          onBack={backFromClub}
          onPlayChallenge={playChallenge}
          onConnectionsChanged={onClubConnectionsChanged}
        />
      );
    }
    return (
      <>
        <CollectionHomeScreen
          onOpenGame={openGame}
          returnPlace={collectionPlace}
          onOpenSettings={openSettings}
          onFindOpponent={
            !nearbyResetting && !(onlineLaunch && nearbyActive) && nearbyDiscoveryAvailable()
              ? findNearbyOpponent
              : undefined
          }
          nearbyActive={nearbyActive}
          dismissReviewPrompt={reviewPromptOpen ? closeReviewPrompt : null}
          onOpenClub={openClub}
          clubConnections={connections}
          clubPlayAvailable={Capacitor.isNativePlatform() && import.meta.env.MODE !== 'web'}
        />
        {reviewPromptOpen && <ReviewPrompt onClose={closeReviewPrompt} />}
      </>
    );
  }
}
