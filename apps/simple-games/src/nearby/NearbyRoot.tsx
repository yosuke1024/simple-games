import type { OnlineLaunchContext, OnlineStatusSnapshot } from './online';
import { BannerSlot } from '../ui/components/BannerSlot';
import { useWaitingViewport } from './useWaitingViewport';
import { isWithheldHere } from '../app/iosWithheldGames';
import { isGroupGameId } from '../app/nearbyGameIds';
import { loadGroupGame } from './groupGames';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '../state/SettingsContext';
import { ConfirmDialog } from '../ui/components/ConfirmDialog';
import { IconBack, IconClose } from '../ui/components/icons';
import { NearbyController, type Setup } from './controller';
import {
  blockIdentity,
  clearHistory,
  deleteGathering,
  readLocalHistory,
  savedGameId,
  savedGameResult,
  type Gathering,
} from './history';
import { useNearbyText } from './i18n';
import { OnlineRatingNotice } from './OnlineRatingNotice';
import { useNearbyNotifications } from './useNearbyNotifications';
import { MAX_CHAT_MESSAGES, isPlayerName } from './session';
import { ChatBubble, ChatComposer, LiveMessages } from './NearbyChat';
import { GAME_NAME_KEYS, GAME_TITLES, loadNearbyGame, type NearbyGame } from './games';
import type { NearbyGameId } from './gameTypes';
import { NearbyBrowser } from './NearbyBrowser';
import { filteredNearbyText } from './contentFilter';
import { ReportDialog } from './ReportDialog';
import type { ReportTarget } from './report';
import { DiscoveryControls, NearbyListings } from './NearbyListings';
import {
  ChatOption,
  ConductAgreement,
  ConnectionOptions,
  NearbyNameField,
  NearbyRole,
} from './SetupFields';
import { useNearbyBack } from './useNearbyBack';
import { HistoryList, HistoryTarget, RecentEntries, useLocalDate } from './HistoryList';
import {
  HistoryButton,
  HistoryNotice,
  HistoryWriteError,
  lobbyPage,
  useLocalPages,
  type ReadState,
} from './localPages';

import './nearby.css';
import type { GroupSelection } from './GroupRoot';
import { createRemotePlugin, RemotePanel, type RemoteConnection } from './remoteGate';
const GroupRoot = lazy(() => import('./GroupRoot'));

type Screen = 'setup' | 'active' | 'history' | 'detail';
type Question = 'leave' | 'delete' | 'clear' | 'block' | 'blockHistory' | null;

const pageIsForeground = () => document.visibilityState !== 'hidden';

export interface NearbyRootProps {
  gameId: NearbyGameId | null;
  onlineLaunch?: OnlineLaunchContext;
  onOnlineStatusChange?: (status: OnlineStatusSnapshot) => void;
  remoteLink?: string | null;
  onRemoteLinkConsumed?: () => void;
  onGameSelected?: (gameId: NearbyGameId | null) => void;
  onOpenGame?: (gameId: NearbyGameId) => void;
  onExit: () => void;
  /** Kept mounted by the app while a connection is active on another screen. */
  visible?: boolean;
  onActiveChange?: (active: boolean) => void;
  onRegisterStop?: (stop: (() => Promise<void>) | null) => void;
}

export function NearbyRoot(props: NearbyRootProps) {
  const [groupJoined, setGroupJoined] = useState<GroupSelection | null>(null);
  const fromBrowser = useRef(props.gameId === null).current;
  const [joined, setJoined] = useState<{
    controller: NearbyController;
    gameId: NearbyGameId;
    game: NearbyGame;
  } | null>(null);
  const [, render] = useState(0);
  const handedOffController = useRef<NearbyController | null>(null);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      void handedOffController.current?.stop();
    };
  }, []);
  const changed = useCallback(() => {
    if (live.current) render((value) => value + 1);
  }, []);
  const requested = fromBrowser
    ? groupJoined
      ? (groupJoined.gameId ?? 'ludo')
      : (joined?.gameId ?? null)
    : props.gameId;
  // Discovery and the shell's gate already keep a title the iOS app leaves out
  // from reaching here (app/iosWithheldGames.ts); this keeps any other door
  // from mounting its table — the browser shows instead.
  const gameId = requested !== null && isWithheldHere(requested) ? null : requested;
  const Loaded = useMemo(
    () =>
      lazy(async () => {
        if (!gameId) throw new Error('Select a game before loading its board');
        if (isGroupGameId(gameId)) {
          const loadedGame = await loadGroupGame(gameId);
          return {
            default: (inner: NearbyRootProps & { initial?: GroupSelection }) => (
              <GroupRoot {...inner} loadedGame={loadedGame} />
            ),
          };
        }
        const game = await loadNearbyGame(gameId);
        return { default: (inner: GameRootProps) => <NearbyGameRoot {...inner} game={game} /> };
      }),
    [gameId],
  );
  if (gameId === 'ludo')
    return (
      <Suspense fallback={<div className="screen" aria-busy="true" />}>
        <GroupRoot {...props} gameId="ludo" initial={groupJoined ?? undefined} />
      </Suspense>
    );
  if (gameId && isGroupGameId(gameId))
    return (
      <Suspense fallback={<div className="screen" aria-busy="true" />}>
        <Loaded {...props} gameId={gameId} initial={groupJoined ?? undefined} />
      </Suspense>
    );
  if (!gameId)
    return (
      <NearbyBrowser
        visible={props.visible}
        onExit={props.onExit}
        onOpenGame={props.onOpenGame}
        onRegisterStop={props.onRegisterStop}
        onChanged={changed}
        onJoinGroup={(selection) => {
          setGroupJoined(selection);
          props.onGameSelected?.(selection.gameId ?? 'ludo');
        }}
        onJoin={(controller, selectedId, game) => {
          handedOffController.current = controller;
          setJoined({ controller, gameId: selectedId, game });
          props.onGameSelected?.(selectedId);
        }}
      />
    );
  const innerProps: GameRootProps = {
    ...props,
    gameId,
    initialController: joined?.controller,
    onReturnToBrowser: fromBrowser
      ? () => {
          setJoined(null);
          props.onGameSelected?.(null);
        }
      : undefined,
  };
  // The browser already loaded the selected board before handing off. Avoid
  // suspending/unmounting the connection while its encrypted handshake runs.
  if (joined) return <NearbyGameRoot {...innerProps} game={joined.game} />;
  return (
    <Suspense fallback={<div className="screen" aria-busy="true" />}>
      <Loaded {...innerProps} />
    </Suspense>
  );
}

interface GameRootProps extends Omit<NearbyRootProps, 'gameId'> {
  gameId: NearbyGameId;
  initial?: GroupSelection;
  initialController?: NearbyController;
  onReturnToBrowser?: () => void;
}

function NearbyGameRoot({
  gameId,
  game,
  onExit,
  visible = true,
  onActiveChange,
  onRegisterStop,
  initialController,
  onReturnToBrowser,
  remoteLink,
  onRemoteLinkConsumed,
  onlineLaunch,
  onOnlineStatusChange,
}: GameRootProps & { game: NearbyGame }) {
  const n = useNearbyText();
  const { locale, t } = useSettings();
  const gameTitle = t(GAME_NAME_KEYS[gameId]);
  const alerts = useNearbyNotifications(gameId, gameTitle);
  const [boardSize, setBoardSize] = useState<3 | 4 | 5>(onlineLaunch?.hostSetup?.boardSize ?? 3);
  const [screen, setScreen] = useState<Screen>(initialController ? 'active' : 'setup');
  const [setup, setSetup] = useState<Setup>(() =>
    initialController?.setup.gameId
      ? {
          ...initialController.setup,
          gameId: initialController.setup.gameId,
        }
      : {
          gameId,
          host: !remoteLink && !onlineLaunch?.initialListing,
          name: onlineLaunch?.displayName ?? '',
          // A public, editable title, not a connection secret or identity.
          roomName: `${[...gameTitle].slice(0, 19).join('')} ${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`,
          transport: onlineLaunch || remoteLink ? 'remote' : 'ble',
          chatEnabled: false,
        },
  );
  const nameEdited = useRef(!!initialController || !!onlineLaunch);
  const trustedOnline = onlineLaunch?.onlineDisclosureAccepted === true;
  const automaticOnlineLaunch =
    trustedOnline && !!(onlineLaunch.initialListing || onlineLaunch.hostSetup);
  const [accepted, setAccepted] = useState(trustedOnline);
  // Stop can finish before native permission/start replies. Only the
  // current attempt may clear the next search's pending state.
  const starting = useRef(0);
  const startAttempt = useRef(0);
  const nativeForeground = useRef(true);
  const shown = useRef(visible);
  shown.current = visible;
  const [controller, setController] = useState<NearbyController | null>(initialController ?? null);
  const controllerRef = useRef<NearbyController | null>(initialController ?? null);
  const [, render] = useState(0);
  const [panel, setPanel] = useState<'chat' | 'game'>('game');
  const [hidden, setHidden] = useState(false);
  const [draft, setDraft] = useState('');
  const [readMessages, setReadMessages] = useState(0);
  const [foreground, setForeground] = useState(pageIsForeground());
  const [question, setQuestion] = useState<Question>(null);
  const [history, setHistory] = useState<Gathering[]>([]);
  const [reading, setReading] = useState<ReadState>('ready');
  const historyRequest = useRef(0);
  const [detail, setDetail] = useState<Gathering | null>(null);
  const [storageError, setStorageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remoteFailure, setRemoteFailure] = useState<'remoteUnavailable' | 'remoteError' | null>(
    null,
  );
  const [remote, setRemote] = useState<RemoteConnection | null>(null);
  useEffect(() => remote?.subscribe?.(() => render((v) => v + 1)), [remote]);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [blocked, setBlocked] = useState<string[]>([]);
  const [hiddenListings, setHiddenListings] = useState<Set<string>>(new Set());
  const safeText = (text: string) => filteredNearbyText(text, n('contentHidden'));
  const live = useRef(true);
  const activeChangeRef = useRef(onActiveChange);
  const containerRef = useRef<HTMLDivElement>(null);
  const chatHeadingRef = useRef<HTMLHeadingElement>(null);
  const chatButtonRef = useRef<HTMLButtonElement>(null);
  const date = useLocalDate();

  useEffect(() => {
    if (screen !== 'setup' || nameEdited.current) return;
    let current = true;
    void readLocalHistory()
      .then((data) => {
        if (current && !nameEdited.current && data.displayName)
          setSetup((value) => ({ ...value, name: data.displayName! }));
      })
      .catch(() => {
        if (current) setStorageError(true);
      });
    return () => {
      current = false;
    };
  }, [screen]);

  const stopping = useRef(false);
  const stopSearch = async (exit: boolean) => {
    if (stopping.current || !controller || controller.session?.paired) return;
    stopping.current = true;
    const attempt = ++startAttempt.current;
    try {
      await controller.stop();
      if (
        !live.current ||
        !shown.current ||
        attempt !== startAttempt.current ||
        controllerRef.current !== controller
      )
        return;
      starting.current = 0;
      setBusy(false);
      if (exit) onExit();
      else if (onReturnToBrowser) onReturnToBrowser();
      else {
        controllerRef.current = null;
        setController(null);
        setScreen('setup');
      }
    } finally {
      stopping.current = false;
    }
  };
  const back = () => {
    if (!visible || stopping.current || (busy && screen !== 'active')) return;
    if (report) {
      setReport(null);
      return;
    }
    if (question) {
      setQuestion(null);
      return;
    }
    if (
      screen === 'active' &&
      controller?.session?.paired &&
      controller.session.chatEnabled &&
      panel === 'chat'
    ) {
      closeChat();
      return;
    }
    if (screen === 'active' && controller?.state !== 'ended') {
      if (unapprovedGuest) void stopSearch(true);
      else onExit();
      return;
    }
    if (screen === 'active') {
      if (onlineLaunch) {
        onExit();
        return;
      }
      if (onReturnToBrowser) {
        onReturnToBrowser();
        return;
      }
      setScreen('setup');
      return;
    }
    if (screen === 'detail') {
      pages.setFailure(null);
      setDetail(null);
      setScreen('history');
      return;
    }
    if (screen === 'history' && pages.clearQuery()) return;
    if (screen === 'setup') onExit();
    else {
      historyRequest.current++;
      setHistory([]);
      setDetail(null);
      setScreen('setup');
    }
  };
  useNearbyBack(back, visible);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      // Cancel the current async launch, not the generation captured at mount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      startAttempt.current++;
      activeChangeRef.current?.(false);
      void controllerRef.current?.stop();
    };
  }, []);
  useEffect(() => {
    onRegisterStop?.(async () => {
      await controllerRef.current?.stop();
    });
    return () => onRegisterStop?.(null);
  }, [onRegisterStop]);
  useEffect(() => {
    if (!visible) {
      startAttempt.current++;
      if (starting.current) setRemoteFailure('remoteError');
    }
    if (!visible && containerRef.current?.contains(document.activeElement))
      (document.activeElement as HTMLElement).blur();
  }, [visible]);

  useEffect(() => {
    let listening = true;
    const updateForeground = () => {
      const foreground = pageIsForeground() && nativeForeground.current;
      setForeground(foreground);
      if (!foreground && starting.current) {
        startAttempt.current++;
        setRemoteFailure('remoteError');
      }
    };
    const listener = Capacitor.isNativePlatform()
      ? CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (!listening) return;
          nativeForeground.current = isActive;
          updateForeground();
        })
      : null;
    document.addEventListener('visibilitychange', updateForeground);
    return () => {
      listening = false;
      document.removeEventListener('visibilitychange', updateForeground);
      void listener?.then((handle) => handle.remove()).catch(() => undefined);
    };
  }, []);

  const session = controller?.session;
  const clearArrivalNotifications = alerts.clear;
  const localNotificationEnded = controller?.state === 'ended' || !!session?.match;
  useEffect(() => {
    if (localNotificationEnded) void clearArrivalNotifications();
  }, [localNotificationEnded, clearArrivalNotifications]);
  const gameStatus = !session?.match
    ? ''
    : session.suspended
      ? n('reconnecting')
      : session.pending
        ? n('pending')
        : session.matchComplete
          ? session.result!.winner === 'draw'
            ? n('draw')
            : n('won', { name: session.names[session.result!.winner as 0 | 1]! })
          : n('playerTurn', { name: session.names[session.adapter.turn(session.match.state)]! });
  const active = controller !== null && controller.state !== 'ended';
  const local = setup.transport !== 'remote';
  // Only a host or an admitted guest has a local room to return to.
  const unapprovedGuest =
    local && active && !setup.host && !session?.paired && controller.state !== 'reconnecting';
  const retainedRoom = active && !unapprovedGuest;
  const searching = unapprovedGuest && controller.state === 'discovering';
  const inRoom = screen === 'active' && active && !!session?.paired;
  const chatEnabled = setup.transport !== 'remote' && session?.chatEnabled === true;
  const chatOpen = chatEnabled && panel === 'chat';
  const showingBoard = inRoom && !!session?.match && !chatOpen;
  const tabletop = showingBoard && ['koi-koi', 'shogi', 'go-9x9', 'mini-golf'].includes(gameId);
  const showOutcome = tabletop && session.matchComplete && !session.gameProposed;
  const rematch = controller && session?.matchComplete && (
    <button
      className="btn btn-secondary"
      disabled={!visible || session.pending || session.suspended}
      onClick={() => controller.requestRematch()}
    >
      {n('rematch')}
    </button>
  );
  const scoreboard = controller && session?.match && (
    <>
      <p className="nearby-game-status" role="status">
        {gameStatus}
      </p>
      {session.matchComplete && (
        <OnlineRatingNotice online={controller.onlineRound} round={session.match.round} />
      )}
    </>
  );
  const adWaiting =
    setup.transport === 'remote' &&
    (screen === 'setup' || (screen === 'active' && (!session?.match || session.matchComplete)));
  const lobby = local && screen === 'active' && (!session?.match || chatOpen);
  const localPage = lobby
    ? lobbyPage(active, searching, inRoom)
    : screen === 'active' || adWaiting
      ? null
      : screen;
  const pages = useLocalPages(containerRef, localPage, visible, busy);
  const waitingHeight = useWaitingViewport(visible && (adWaiting || localPage !== null));
  const needsInitialProposal =
    inRoom && !session?.match && !session?.gameProposed && !session?.suspended && !session?.pending;
  useEffect(() => {
    if (needsInitialProposal) session?.proposeGame();
  }, [needsInitialProposal, session]);
  useEffect(() => {
    activeChangeRef.current = onActiveChange;
  }, [onActiveChange]);
  useEffect(() => {
    activeChangeRef.current?.(retainedRoom);
  }, [retainedRoom]);

  useEffect(() => {
    controller?.setScreenVisible?.(visible);
    if (!visible && unapprovedGuest && !stopping.current) void controller.stop();
  }, [controller, visible, unapprovedGuest]);
  const onlineStatus = onlineLaunch
    ? JSON.stringify({
        clubId: onlineLaunch.clubId,
        gameId,
        phase:
          controller?.state === 'ended'
            ? 'ended'
            : session?.match && !session.matchComplete
              ? 'playing'
              : controller?.onlineRound?.paused
                ? 'paused'
                : remote?.publicStatus === 'waiting'
                  ? 'recruiting'
                  : session?.paired
                    ? 'waiting'
                    : controller
                      ? 'paused'
                      : 'setup',
        arrived: session?.paired ? 1 : 0,
        needsAttention: !visible && !!session?.paired && (!session.match || session.matchComplete),
      } satisfies OnlineStatusSnapshot)
    : '';
  useEffect(() => {
    if (onlineStatus) onOnlineStatusChange?.(JSON.parse(onlineStatus) as OnlineStatusSnapshot);
  }, [onlineStatus, onOnlineStatusChange]);
  const receivedMessages =
    session?.messages.reduce((count, m) => count + (m.sender === 'peer' ? 1 : 0), 0) ?? 0;
  const unread = chatEnabled && !hidden && receivedMessages > readMessages;
  useEffect(() => {
    if (visible && inRoom && chatOpen) {
      const heading = chatHeadingRef.current;
      const main = heading?.closest('.nearby-scroll');
      if (main) main.scrollTop = 0;
      heading?.focus({ preventScroll: true });
    }
  }, [visible, inRoom, chatOpen]);
  const closeChat = () => {
    setPanel('game');
    chatButtonRef.current?.focus();
  };

  const begin = async () => {
    if (!shown.current || !pageIsForeground() || !nativeForeground.current) {
      if (automaticOnlineLaunch) setRemoteFailure('remoteError');
      return;
    }
    if (
      starting.current ||
      active ||
      !isPlayerName(setup.name.trim()) ||
      (setup.host && !isPlayerName(setup.roomName.trim())) ||
      !accepted ||
      busy ||
      alerts.busy
    )
      return;
    const attempt = ++startAttempt.current;
    starting.current = attempt;
    setBusy(true);
    setRemoteFailure(null);
    let remotePlugin: RemoteConnection | undefined;
    try {
      if (setup.transport === 'remote') remotePlugin = await createRemotePlugin(onlineLaunch);
      else if (setup.host && alerts.enabled) await alerts.arm();
    } catch (error) {
      starting.current = 0;
      if (live.current) {
        setBusy(false);
        if (attempt === startAttempt.current)
          setRemoteFailure(
            error instanceof Error && error.message === 'unsupported'
              ? 'remoteUnavailable'
              : 'remoteError',
          );
      }
      return;
    }
    if (
      !live.current ||
      !shown.current ||
      attempt !== startAttempt.current ||
      !nativeForeground.current ||
      !pageIsForeground()
    ) {
      starting.current = 0;
      if (live.current) setBusy(false);
      await alerts.clear();
      return;
    }
    setRemote(remotePlugin ?? null);
    const adapter = game.makeAdapter ? game.makeAdapter(boardSize) : game.adapter;
    const next = new NearbyController(
      { ...setup, name: setup.name.trim(), roomName: setup.host ? setup.roomName.trim() : '' },
      () => {
        if (live.current) render((v) => v + 1);
      },
      remotePlugin,
      adapter,
    );
    controllerRef.current = next;
    setController(next);
    setHidden(false);
    setDraft('');
    setHiddenListings(new Set());
    setReadMessages(0);
    setPanel('game');
    setScreen('active');
    try {
      await next.start();
      if (
        trustedOnline &&
        setup.host &&
        remotePlugin &&
        next.state !== 'ended' &&
        live.current &&
        shown.current &&
        attempt === startAttempt.current &&
        nativeForeground.current &&
        pageIsForeground()
      )
        await remotePlugin.publishPublic({
          language: locale,
          chatEnabled: setup.chatEnabled,
          seats: [1],
          humans: 1,
        });
    } catch {
      if (starting.current !== attempt) return;
      if (setup.transport !== 'remote') await alerts.clear();
      if (live.current && attempt === startAttempt.current) setRemoteFailure('remoteError');
    } finally {
      if (starting.current === attempt) {
        starting.current = 0;
        if (live.current) setBusy(false);
      }
    }
  };
  useEffect(() => {
    if (!automaticOnlineLaunch) return;
    let current = true;
    void Promise.resolve().then(() => {
      if (current) void begin();
    });
    return () => {
      current = false;
    };
    // A launch owns one submitted setup or selected room. Failure retries remain explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const readHistory = async () => {
    const request = ++historyRequest.current;
    setReading('reading');
    pages.setFailure(null);
    setStorageError(false);
    try {
      const data = await readLocalHistory();
      if (!live.current || request !== historyRequest.current) return;
      setHistory(data.gatherings);
      setBlocked(data.blocked);
      setReading('ready');
    } catch {
      if (live.current && request === historyRequest.current) setReading('failed');
    }
  };
  const confirm = async () => {
    const action = question;
    setQuestion(null);
    if (action === 'leave') {
      await controller?.stop();
      return;
    }
    if (action === 'block') {
      setBusy(true);
      try {
        await controller?.block();
      } finally {
        setBusy(false);
      }
      return;
    }
    setBusy(true);
    pages.setFailure(null);
    try {
      if (action === 'blockHistory' && detail?.peerIdentity) {
        await blockIdentity(detail.peerIdentity);
        setBlocked((old) => [...old, detail.peerIdentity!]);
        return;
      }
      if (action === 'delete' && detail) {
        await deleteGathering(detail.id);
        setHistory((old) => old.filter((item) => item.id !== detail.id));
      }
      if (action === 'clear') {
        await clearHistory();
        pages.afterRemoval('all');
        setBlocked([]);
        setHistory([]);
        setReading('ready');
        nameEdited.current = false;
        setSetup((value) => ({ ...value, name: '' }));
      }
      setDetail(null);
      setScreen('history');
    } catch {
      pages.setFailure(action);
    } finally {
      setBusy(false);
    }
  };
  const questionTitle =
    question === 'delete'
      ? n('deleteTitle')
      : question === 'clear'
        ? n('clear')
        : question === 'blockHistory'
          ? n('blockPlayer')
          : question === 'block'
            ? n('block')
            : n('leaveTitle');
  const questionBody =
    question === 'delete'
      ? n('deleteBody')
      : question === 'clear'
        ? n('clearBody')
        : question === 'blockHistory'
          ? n('blockHistoryBody')
          : question === 'block'
            ? n('blockBody')
            : n('leaveBody');
  const questionAction =
    question === 'delete'
      ? n('delete')
      : question === 'clear'
        ? n('clear')
        : question === 'blockHistory'
          ? n('blockPlayer')
          : question === 'block'
            ? n('block')
            : n('leave');

  return (
    <div
      ref={containerRef}
      className={`screen nearby-screen accent-${gameId}${tabletop ? ' nearby-tabletop' : ''}${adWaiting ? ' nearby-ad-waiting' : localPage ? ' nearby-local nearby-pair' : ''}`}
      style={{ maxHeight: waitingHeight }}
      hidden={!visible}
      inert={!visible}
      data-game={gameId}
      data-tabletop-result={showOutcome || undefined}
    >
      <div
        className="nearby-content"
        inert={question !== null || report !== null || (busy && screen !== 'active')}
        aria-busy={busy}
      >
        <header className="screen-header">
          <button
            className="icon-btn"
            aria-label={n('back')}
            disabled={busy && screen !== 'active'}
            onClick={back}
          >
            <IconBack />
          </button>
          <h1 className="nearby-title" tabIndex={-1}>
            {screen === 'history' || screen === 'detail' ? n('history') : gameTitle}
          </h1>
          {screen === 'setup' && !onlineLaunch ? (
            <HistoryButton
              disabled={busy}
              open={() => {
                pages.openHistory();
                setScreen('history');
                void readHistory();
              }}
            />
          ) : inRoom && chatEnabled ? (
            <button
              ref={chatButtonRef}
              className="icon-btn nearby-chat-toggle"
              aria-label={panel === 'chat' ? n('closeChat') : n(unread ? 'unreadChat' : 'chat')}
              aria-expanded={panel === 'chat'}
              data-unread={unread}
              aria-controls={chatOpen ? 'nearby-chat-panel' : undefined}
              onClick={() => (panel === 'chat' ? closeChat() : setPanel('chat'))}
            >
              {panel === 'chat' ? <IconClose /> : <ConversationIcon />}
              {unread && panel !== 'chat' && <span className="nearby-unread" aria-hidden="true" />}
            </button>
          ) : (
            <span className="icon-btn-placeholder" />
          )}
        </header>
        {searching && (
          <DiscoveryControls
            method={n(setup.transport === 'ble' ? 'bluetooth' : 'wifi')}
            onStop={() => void stopSearch(false)}
          />
        )}
        {screen === 'setup' && automaticOnlineLaunch ? (
          <main className="nearby-stack">
            <p>{onlineLaunch.clubName}</p>
            {remoteFailure ? (
              <>
                <p role="alert">{n(remoteFailure)}</p>
                <button className="btn btn-primary" disabled={busy} onClick={() => void begin()}>
                  {n('remoteRetry')}
                </button>
              </>
            ) : (
              <p role="status">{n('connecting')}</p>
            )}
          </main>
        ) : (
          screen === 'setup' && (
            <form
              className="nearby-stack nearby-setup nearby-scroll"
              onSubmit={(e) => {
                e.preventDefault();
                begin();
              }}
            >
              {onlineLaunch ? (
                <h2>{n(setup.host ? 'create' : 'join')}</h2>
              ) : remoteLink ? (
                <h2>{n('playTogether')}</h2>
              ) : (
                <NearbyRole
                  host={setup.host}
                  onChange={(host) => setSetup((s) => ({ ...s, host }))}
                />
              )}
              {storageError && (
                <p className="nearby-warning" role="alert">
                  {n('storageError')}
                </p>
              )}
              {setup.host && !onlineLaunch && (
                <NearbyNameField
                  room
                  value={setup.roomName}
                  onChange={(roomName) => setSetup((s) => ({ ...s, roomName }))}
                />
              )}
              {setup.host && game.makeAdapter && (
                <label className="nearby-field">
                  {t('dotsAndBoxesChooseBoard')}
                  <select
                    value={boardSize}
                    onChange={(e) => setBoardSize(Number(e.target.value) as 3 | 4 | 5)}
                  >
                    <option value={3}>3 × 3</option>
                    <option value={4}>4 × 4</option>
                    <option value={5}>5 × 5</option>
                  </select>
                </label>
              )}
              {!onlineLaunch && (
                <NearbyNameField
                  value={setup.name}
                  onChange={(name) => {
                    nameEdited.current = true;
                    setSetup((s) => ({ ...s, name }));
                  }}
                />
              )}
              {!onlineLaunch && (
                <ConnectionOptions
                  transport={setup.transport}
                  onChange={(transport) => setSetup((s) => ({ ...s, transport }))}
                />
              )}
              {setup.host && setup.transport !== 'remote' && (
                <ChatOption
                  enabled={!!setup.chatEnabled}
                  onChange={(chatEnabled) => setSetup((s) => ({ ...s, chatEnabled }))}
                />
              )}
              {setup.host && setup.transport !== 'remote' ? alerts.control : null}
              {onlineLaunch && <p className="nearby-note">{onlineLaunch.clubName}</p>}
              {remoteFailure && <p role="alert">{n(remoteFailure)}</p>}
              {!trustedOnline && setup.transport === 'remote' && (
                <>
                  <p className="nearby-note">{n('remoteBetaNotice')}</p>
                  <p className="nearby-note">{n('remoteDisclosure')}</p>
                  <p className="nearby-note">{n('remotePublicNote')}</p>
                </>
              )}
              {!trustedOnline && <ConductAgreement accepted={accepted} onChange={setAccepted} />}
              <button
                className="btn btn-primary"
                disabled={
                  !isPlayerName(setup.name.trim()) ||
                  alerts.busy ||
                  (setup.host && !isPlayerName(setup.roomName.trim())) ||
                  !accepted ||
                  busy
                }
              >
                {n(
                  setup.host
                    ? trustedOnline
                      ? 'remotePublicStart'
                      : 'start'
                    : setup.transport === 'remote'
                      ? remoteLink
                        ? 'remoteOpen'
                        : 'remotePublicSearch'
                      : 'search',
                )}
              </button>
            </form>
          )
        )}
        {screen === 'active' && controller && (
          <main
            className={`nearby-stack ${showingBoard ? 'nearby-playing' : lobby ? 'nearby-scroll nearby-lobby' : ''}`}
          >
            {onlineLaunch && !showOutcome && <p className="nearby-note">{n('onlineRated')}</p>}
            {controller.onlineRound?.error && (
              <p role="alert">
                {controller.onlineRound.refusalText(locale) ?? n('onlineStartError')}
              </p>
            )}
            {controller.onlineRound?.resultError && (
              <div role="alert">
                <p>{n('onlineResultError')}</p>
                <button
                  className="btn btn-secondary"
                  disabled={controller.onlineRound.resultsBusy}
                  onClick={() => {
                    void controller.onlineRound?.retryResults();
                  }}
                >
                  {n('onlineResultRetry')}
                </button>
              </div>
            )}
            {remote && controller.state !== 'ended' && (!session?.paired || session.suspended) && (
              <Suspense fallback={null}>
                <RemotePanel
                  plugin={remote}
                  launching={busy}
                  host={setup.host}
                  language={locale}
                  chatEnabled={setup.chatEnabled}
                  onHostRequested={async () => {
                    await controller.stop();
                    controllerRef.current = null;
                    setController(null);
                    setRemote(null);
                    setSetup((value) => ({ ...value, host: true }));
                    setAccepted(trustedOnline);
                    setScreen('setup');
                  }}
                  incomingLink={remoteLink}
                  onLinkConsumed={onRemoteLinkConsumed}
                  onJoin={(id) => controller.connect(id)}
                  reconnecting={controller.state === 'reconnecting'}
                  onReconnect={() => controller.retryRemote()}
                />
              </Suspense>
            )}
            {remote &&
              setup.host &&
              session?.paired &&
              !session.suspended &&
              remote.publicStatus === 'failed' && <p role="alert">{n('remotePublicHostError')}</p>}
            {(controller.storageFailed || storageError) && (
              <p className="nearby-warning" role="alert">
                {n('storageError')}
              </p>
            )}
            {setup.transport !== 'remote' &&
              controller.state !== 'ended' &&
              session?.peerName &&
              !chatOpen &&
              !showingBoard && (
                <p className="nearby-note">{n(chatEnabled ? 'chatOn' : 'chatOff')}</p>
              )}
            {controller.state === 'ended' ? (
              <>
                <h2>{n('ended')}</h2>
                {controller.reason !== 'ended' && <p role="status">{n(controller.reason)}</p>}
                {controller.gathering && <p className="nearby-note">{n('localNote')}</p>}
                <button
                  className="btn btn-primary"
                  onClick={() =>
                    onlineLaunch
                      ? void begin()
                      : onReturnToBrowser
                        ? onReturnToBrowser()
                        : setScreen('setup')
                  }
                >
                  {onReturnToBrowser ? n('search') : n('retry', { game: gameTitle })}
                </button>
              </>
            ) : session && (session.paired || controller.state === 'reconnecting') ? (
              <>
                {!showingBoard && !chatOpen && (
                  <div className="nearby-room-heading">
                    <h2>{session.roomName}</h2>
                    <span>{session.names.join(' · ')}</span>
                  </div>
                )}
                {(controller.state === 'reconnecting' || session.suspended) && (
                  <p className="nearby-warning" role="status">
                    {n('reconnecting')}
                  </p>
                )}
                {!chatOpen &&
                  !showOutcome &&
                  (session.gameProposed || !session.match || session.matchComplete) && (
                    <section className="nearby-card">
                      {session.gameProposed || !session.match ? (
                        <>
                          <h3>{n('proposed', { game: gameTitle })}</h3>
                          <button
                            className="btn btn-primary"
                            disabled={
                              !visible ||
                              !session.gameProposed ||
                              session.localReady ||
                              session.pending ||
                              session.suspended
                            }
                            onClick={() => {
                              void controller.ready();
                              setPanel('game');
                            }}
                          >
                            {n(session.localReady ? 'waitingReady' : 'ready')}
                          </button>
                        </>
                      ) : (
                        rematch
                      )}
                    </section>
                  )}
                {!chatOpen && session.match && (
                  <section className="nearby-board" aria-label={gameTitle}>
                    {showOutcome ? (
                      <div className="nearby-tabletop-result">
                        <div>{scoreboard}</div>
                        {rematch}
                      </div>
                    ) : (
                      scoreboard
                    )}
                    <game.Board
                      key={`${gameId}:${session.match.round}`}
                      visible={visible && foreground && question === null && report === null}
                      match={session.match}
                      seat={session.host ? 0 : 1}
                      names={session.names}
                      statusLabel={gameStatus}
                      canAct={
                        visible &&
                        foreground &&
                        question === null &&
                        report === null &&
                        session.canAct
                      }
                      act={(action) => session.act(action)}
                    />
                    {session.result &&
                      ![
                        'chess',
                        'nim',
                        'yacht',
                        'gin-rummy',
                        'scopa',
                        'koi-koi',
                        'go-9x9',
                        'shogi',
                        'mini-golf',
                      ].includes(gameId) && (
                        <p className="nearby-game-score">
                          {session.names[0]} {session.result.scores[0]} · {session.names[1]}{' '}
                          {session.result.scores[1]}
                        </p>
                      )}
                  </section>
                )}
                {chatOpen && (
                  <section
                    id="nearby-chat-panel"
                    className="nearby-chat-panel"
                    aria-labelledby="nearby-chat-heading"
                  >
                    <div className="nearby-chat-heading">
                      <h2 id="nearby-chat-heading" ref={chatHeadingRef} tabIndex={-1}>
                        {n('chat')}
                      </h2>
                      <button className="btn btn-ghost" onClick={() => setHidden(!hidden)}>
                        {n(hidden ? 'showChat' : 'hideChat')}
                      </button>
                    </div>
                    {session.gameProposed && (
                      <button className="btn btn-secondary" onClick={closeChat}>
                        {n('proposed', { game: gameTitle })} · {n('openGame')}
                      </button>
                    )}
                    <LiveMessages
                      key={hidden ? 'mine' : 'all'}
                      messages={session.messages}
                      own={(m) => m.sender === 'self'}
                      active={visible && foreground && inRoom && !question && !report}
                      hidden={hidden}
                      read={setReadMessages}
                      systemMessages={<OnlineRatingNotice online={controller.onlineRound} chat />}
                    >
                      {(m, self) => (
                        <ChatBubble
                          key={m.id}
                          name={self ? session.name : session.peerName}
                          text={m.text}
                          status={self ? n(m.status) : undefined}
                          report={
                            self
                              ? undefined
                              : () =>
                                  setReport({
                                    title: `${gameTitle} · ${session.peerName}`,
                                    content: m.text,
                                  })
                          }
                        />
                      )}
                    </LiveMessages>
                    <ChatComposer
                      draft={draft}
                      change={setDraft}
                      suspended={session.suspended}
                      canSend={
                        visible &&
                        foreground &&
                        inRoom &&
                        !report &&
                        !question &&
                        !session.chatPending &&
                        !session.pending
                      }
                      full={session.messages.length >= MAX_CHAT_MESSAGES}
                      onSend={(text) =>
                        session.messages.length < MAX_CHAT_MESSAGES && session.sendChat(text)
                      }
                    />
                  </section>
                )}
                <details className="nearby-safety">
                  <summary>{n('room')}</summary>
                  <p>{session.roomName}</p>
                  <p>{session.names.join(' · ')}</p>
                  <p>{n('confirmation', { code: controller.code })}</p>
                  {chatEnabled && !chatOpen && (
                    <button className="btn btn-ghost" onClick={() => setHidden(!hidden)}>
                      {n(hidden ? 'showChat' : 'hideChat')}
                    </button>
                  )}
                  <button className="btn btn-ghost" onClick={() => setQuestion('block')}>
                    {n('block')}
                  </button>
                  <button
                    className="btn btn-ghost"
                    onClick={() =>
                      setReport({
                        title: gameTitle,
                        content: `${session.roomName}\n${session.peerName}`,
                      })
                    }
                  >
                    {n('report')}
                  </button>
                  <p className="nearby-note">{n('reportHint')}</p>
                </details>
              </>
            ) : (
              <>
                {!searching && (
                  <h2>
                    {setup.transport === 'remote' && !session?.peerName
                      ? n(
                          onlineLaunch
                            ? setup.host
                              ? 'groupOpen'
                              : 'connecting'
                            : 'remoteWaiting',
                        )
                      : session?.peerName
                        ? setup.host
                          ? n('request', { name: session.peerName })
                          : n('awaiting')
                        : n(
                            controller.state === 'discovering'
                              ? setup.host
                                ? 'hosting'
                                : 'searching'
                              : 'connecting',
                          )}
                  </h2>
                )}
                {setup.host && (
                  <section className="nearby-card">
                    <h3>{setup.roomName}</h3>
                    <p>
                      {gameTitle} · {n('participants', { count: 1, capacity: 2 })}
                    </p>
                  </section>
                )}
                {!setup.host && session?.roomName && <p>{session.roomName}</p>}
                {session?.peerName && (
                  <section className="nearby-card">
                    <p>{session.peerName}</p>
                    <p className="nearby-code">{n('confirmation', { code: controller.code })}</p>
                    <p className="nearby-note">{n('compare')}</p>
                    <div className="nearby-actions">
                      <button
                        className="btn btn-ghost"
                        disabled={!session.peerIdentity}
                        onClick={() => setQuestion('block')}
                      >
                        {n('block')}
                      </button>
                      <button
                        className="btn btn-ghost"
                        onClick={() =>
                          setReport({
                            title: gameTitle,
                            content: `${session.roomName}\n${session.peerName}`,
                          })
                        }
                      >
                        {n('report')}
                      </button>
                    </div>
                    {setup.host && (
                      <div className="nearby-actions">
                        <button
                          className="btn btn-primary"
                          disabled={session.approvalPending}
                          onClick={() => session.approve()}
                        >
                          {n('approve')}
                        </button>
                        <button
                          className="btn btn-ghost"
                          disabled={session.approvalPending}
                          onClick={() => session.reject()}
                        >
                          {n('reject')}
                        </button>
                      </div>
                    )}
                  </section>
                )}
                {!setup.host && controller.state === 'discovering' && (
                  <NearbyListings
                    peers={controller.peers}
                    hidden={hiddenListings}
                    setHidden={setHiddenListings}
                    busy={!visible}
                    onChoose={(peer) => void controller.connect(peer.id)}
                    onReport={setReport}
                  />
                )}
              </>
            )}
            {controller.state !== 'ended' && !searching && (
              <button className="btn btn-ghost nearby-leave" onClick={() => setQuestion('leave')}>
                {n(setup.host ? 'dissolve' : 'leave')}
              </button>
            )}
          </main>
        )}
        {screen === 'history' && (
          <main className="nearby-stack nearby-scroll nearby-history">
            <p className="nearby-note">{n('historyReadOnly')}</p>
            <HistoryNotice state={reading} retry={() => void readHistory()} />
            {!busy && reading === 'ready' && history.length === 0 && <p>{n('historyEmpty')}</p>}
            <HistoryList items={history} {...pages.listing}>
              {(g, index, games, when) => (
                <button
                  className="nearby-peer"
                  key={g.id}
                  aria-label={[
                    g.roomName && safeText(g.roomName),
                    safeText(g.names.join(' · ')),
                    games,
                    when,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  onClick={() => {
                    pages.openEntry(index);
                    setDetail(g);
                    setScreen('detail');
                  }}
                >
                  <strong>{safeText(g.roomName ?? g.names.join(' · '))}</strong>
                  {g.roomName && <span>{safeText(g.names.join(' · '))}</span>}
                  <span className="nearby-history-meta">
                    {games && <span>{games}</span>}
                    <span>{when}</span>
                  </span>
                </button>
              )}
            </HistoryList>
            {pages.failure === 'clear' && <HistoryWriteError />}
            {reading !== 'reading' && !pages.query && (
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => setQuestion('clear')}
              >
                {n('clear')}
              </button>
            )}
          </main>
        )}
        {screen === 'detail' && detail && (
          <main className="nearby-stack nearby-scroll nearby-history">
            <h2>{safeText(detail.roomName ?? detail.names.join(' · '))}</h2>
            {detail.roomName && <p>{safeText(detail.names.join(' · '))}</p>}
            <p>{date(detail.at)}</p>
            <p className="nearby-note">{n('historyReadOnly')}</p>
            <RecentEntries items={detail.games}>
              {(game) => (
                <section className="nearby-card" key={game.round}>
                  <h3>
                    {GAME_TITLES[savedGameId(game)]} · {game.round}
                  </h3>
                  <p>
                    {!game.finished
                      ? n('interrupted')
                      : savedGameResult(game).winner === 'draw'
                        ? n('draw')
                        : n('won', {
                            name: safeText(detail.names[savedGameResult(game).winner as 0 | 1]!),
                          })}
                  </p>
                  {!['chess', 'nim', 'go-9x9', 'shogi'].includes(savedGameId(game)) && (
                    <p>
                      {safeText(detail.names[0])} {game.scores[0]} · {safeText(detail.names[1])}{' '}
                      {game.scores[1]}
                    </p>
                  )}
                </section>
              )}
            </RecentEntries>
            <RecentEntries items={detail.messages} messages>
              {(m) => (
                <article className={`nearby-message nearby-message-${m.sender}`} key={m.id}>
                  <strong>
                    {safeText(detail.names[(m.sender === 'self') === detail.host ? 0 : 1])}
                  </strong>
                  <p>{safeText(m.text)}</p>
                  <small>
                    {date(m.at)}
                    {m.sender === 'self'
                      ? ` · ${n(m.status === 'sending' ? 'failed' : m.status)}`
                      : ''}
                  </small>
                  {m.sender === 'peer' && (
                    <button
                      className="btn btn-ghost nearby-message-report"
                      onClick={() =>
                        setReport({
                          title: `${n('history')} · ${detail.names[detail.host ? 1 : 0]}`,
                          content: m.text,
                        })
                      }
                    >
                      {n('report')}
                    </button>
                  )}
                </article>
              )}
            </RecentEntries>
            <button
              className="btn btn-ghost"
              onClick={() =>
                setReport({
                  title: n('history'),
                  content: `${detail.roomName ?? ''}\n${detail.names[detail.host ? 1 : 0]}`,
                })
              }
            >
              {n('report')}
            </button>
            {pages.failure === 'blockHistory' && <HistoryWriteError />}
            {detail.peerIdentity &&
              (blocked.includes(detail.peerIdentity) ? (
                <p role="status">{n('blocked')}</p>
              ) : (
                <button className="btn btn-ghost" onClick={() => setQuestion('blockHistory')}>
                  {n('blockPlayer')}
                </button>
              ))}
            {pages.failure === 'delete' && <HistoryWriteError />}
            <button className="btn btn-ghost" onClick={() => setQuestion('delete')}>
              {n('delete')}
            </button>
          </main>
        )}
      </div>
      {visible && adWaiting && <BannerSlot />}
      {visible && report && <ReportDialog target={report} onClose={() => setReport(null)} />}
      <ConfirmDialog
        open={visible && question !== null}
        title={questionTitle}
        body={
          question === 'delete' && detail ? (
            <HistoryTarget entry={detail}>{questionBody}</HistoryTarget>
          ) : (
            questionBody
          )
        }
        confirmLabel={questionAction}
        cancelLabel={n('cancel')}
        danger
        onCancel={() => setQuestion(null)}
        onConfirm={() => {
          void confirm();
        }}
      />
    </div>
  );
}

function ConversationIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M20 4H4a1 1 0 0 0-1 1v15l4-4h13a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1Z" />
      <path d="M7 8h10M7 12h6" />
    </svg>
  );
}
