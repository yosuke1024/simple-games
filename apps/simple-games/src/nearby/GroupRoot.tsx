import type { OnlineStatusSnapshot } from './online';
import { BannerSlot } from '../ui/components/BannerSlot';
import { useWaitingViewport } from './useWaitingViewport';
import { createRemotePlugin, RemotePanel, type RemoteConnection } from './remoteGate';
import { GAME_NAME_KEYS } from './games';
import type { NearbyGameId } from './gameTypes';
import type { NearbyGroupGame } from './groupGames';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { isWithheldHere } from '../app/iosWithheldGames';
import { useSettings } from '../state/SettingsContext';
import { ConfirmDialog } from '../ui/components/ConfirmDialog';
import { IconBack } from '../ui/components/icons';
import { GroupController, ludoGroupGame, type GroupSetup } from './groupController';
import type { Control, GroupSeat } from './groupSession';
import { useNearbyText } from './i18n';
import { isPlayerName, isRoomName } from './session';
import { isAllowedNearbyText, filteredNearbyText } from './contentFilter';
import { clearHistory, deleteGroup, readLocalHistory, type SavedGroup } from './history';
import LudoView from './games/ludoView';
import { isLudoState } from './games/ludo';
import type { NearbyRootProps } from './NearbyRoot';
import type { Transport } from './native';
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
import { HistoryList, HistoryTarget, RecentEntries, GroupHistoryEntry } from './HistoryList';
import {
  HistoryButton,
  HistoryNotice,
  HistoryWriteError,
  lobbyPage,
  useLocalPages,
  type ReadState,
} from './localPages';

import { GroupChatPanel } from './GroupChatPanel';
import { OnlineRatingNotice } from './OnlineRatingNotice';
import { useNearbyNotifications } from './useNearbyNotifications';

const pageIsForeground = () => document.visibilityState !== 'hidden';

export interface GroupSelection {
  gameId?: NearbyGameId;
  name: string;
  roomName: string;
  label: string;
  transport: Transport;
}
export default function GroupRoot({
  onExit,
  visible = true,
  onActiveChange,
  onRegisterStop,
  initial,
  loadedGame,
  remoteLink,
  onRemoteLinkConsumed,
  onlineLaunch,
  onOnlineStatusChange,
}: NearbyRootProps & { initial?: GroupSelection; loadedGame?: NearbyGroupGame }) {
  const n = useNearbyText();
  const game = loadedGame?.game ?? ludoGroupGame;
  const Board = loadedGame?.Board;
  const { locale, t } = useSettings();
  const title = t(GAME_NAME_KEYS[game.id]);
  const alerts = useNearbyNotifications(game.id, title);
  const [setup, setSetup] = useState<GroupSetup>(() => ({
    host: !initial && !remoteLink && !onlineLaunch?.initialListing,
    name: onlineLaunch?.displayName ?? initial?.name ?? '',
    roomName:
      initial?.roomName ??
      `${[...title].slice(0, 19).join('')} ${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`,
    transport: initial?.transport ?? (onlineLaunch || remoteLink ? 'remote' : 'ble'),
    chatEnabled: false,
  }));
  const [controller, setController] = useState<GroupController | null>(null);
  const current = useRef<GroupController | null>(null);
  const live = useRef(true);
  // Stop can finish before native permission/start replies. Only the
  // current attempt may clear the next search's pending state.
  const starting = useRef(0);
  const startAttempt = useRef(0);
  const nativeForeground = useRef(true);
  const [foreground, setForeground] = useState(pageIsForeground);
  const shown = useRef(visible);
  shown.current = visible;
  const historyRequest = useRef(0);
  const nameRevision = useRef(initial || onlineLaunch ? 1 : 0);
  const [, render] = useState(0);
  const trustedOnline = onlineLaunch?.onlineDisclosureAccepted === true;
  const automaticOnlineLaunch =
    trustedOnline && !!(onlineLaunch.initialListing || onlineLaunch.hostSetup);
  const [accepted, setAccepted] = useState(!!initial || trustedOnline);
  const [question, setQuestion] = useState<
    | { type: 'leave' }
    | { type: 'clear' }
    | { type: 'delete'; id: string; index: number }
    | { type: 'block'; peer: string }
    | null
  >(null);
  const [report, setReport] = useState<ReportTarget | null>(null);
  const [hiddenListings, setHiddenListings] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [remoteFailure, setRemoteFailure] = useState<'remoteUnavailable' | 'remoteError' | null>(
    null,
  );
  const [remote, setRemote] = useState<RemoteConnection | null>(null);
  useEffect(() => remote?.subscribe?.(() => render((v) => v + 1)), [remote]);
  const [history, setHistory] = useState<SavedGroup[] | null>(null);
  const [reading, setReading] = useState<ReadState>('ready');
  const [error, setError] = useState(false);
  const active = !!controller && controller.status !== 'ended';
  const snapshot = controller?.snapshot;
  const host = controller?.hostSession;
  const state = snapshot?.state;
  const clearArrivalNotifications = alerts.clear;
  const localNotificationEnded = controller?.status === 'ended' || state != null;
  useEffect(() => {
    if (localNotificationEnded) void clearArrivalNotifications();
  }, [localNotificationEnded, clearArrivalNotifications]);
  const adWaiting =
    setup.transport === 'remote' && !history && (state == null || game.finished(state));
  const containerRef = useRef<HTMLDivElement>(null);
  const lobby = setup.transport !== 'remote' && !!controller && state == null;
  const searching = lobby && controller.status === 'searching' && !setup.host;
  const localPage = history
    ? 'history'
    : lobby
      ? lobbyPage(active, searching, !!snapshot)
      : controller || adWaiting
        ? null
        : 'setup';
  const pages = useLocalPages(containerRef, localPage, visible, busy);
  const waitingHeight = useWaitingViewport(visible && (adWaiting || localPage !== null));
  const result = state != null ? (game.result?.(state) ?? null) : null;
  const safeName = (name: string) => filteredNearbyText(name, n('contentHidden'));
  const seatName = (seat: GroupSeat, i: number) =>
    seat.control === 'cpu' ? n('groupCpuName', { seat: i + 1 }) : safeName(seat.name);
  const names = snapshot?.seats.map(seatName) ?? [];
  // The result names the players as the round ended, even if one has left since.
  const finished = controller?.finishedSeats;
  const resultNames =
    result && finished && finished.round === snapshot?.round ? finished.seats.map(seatName) : names;
  const showHistory = async () => {
    const request = ++historyRequest.current;
    setHistory([]);
    pages.setFailure(null);
    setError(false);
    setReading('reading');
    try {
      const data = await readLocalHistory();
      // A gathering of a title the iOS app leaves out stays saved but unshown
      // there (app/iosWithheldGames.ts) — it is the player's, and Android keeps it.
      if (live.current && request === historyRequest.current) {
        setHistory((data.groups ?? []).filter((g) => !isWithheldHere(g.gameId ?? 'ludo')));
        setReading('ready');
      }
    } catch {
      if (live.current && request === historyRequest.current) setReading('failed');
    }
  };
  const begin = async (label?: string) => {
    if (!shown.current || !pageIsForeground() || !nativeForeground.current) {
      if (automaticOnlineLaunch) setRemoteFailure('remoteError');
      return;
    }
    if (
      starting.current ||
      alerts.busy ||
      !live.current ||
      !shown.current ||
      !pageIsForeground() ||
      !accepted
    )
      return;
    const attempt = ++startAttempt.current;
    starting.current = attempt;
    setBusy(true);
    historyRequest.current++;
    try {
      await current.current?.stop();
      if (
        !live.current ||
        attempt !== startAttempt.current ||
        !shown.current ||
        !nativeForeground.current ||
        !pageIsForeground()
      )
        return;
      setHistory(null);
      setHiddenListings(new Set());
      setError(false);
      setRemoteFailure(null);
      const remotePlugin =
        setup.transport === 'remote' ? await createRemotePlugin(onlineLaunch) : undefined;
      if (
        !live.current ||
        attempt !== startAttempt.current ||
        !shown.current ||
        !nativeForeground.current ||
        !pageIsForeground()
      )
        return;
      if (setup.host && setup.transport !== 'remote' && alerts.enabled) await alerts.arm();
      if (
        !live.current ||
        attempt !== startAttempt.current ||
        !shown.current ||
        !nativeForeground.current ||
        !pageIsForeground()
      ) {
        await alerts.clear();
        return;
      }
      setRemote(remotePlugin ?? null);
      const next = new GroupController(
        { ...setup, name: setup.name.trim(), roomName: setup.roomName.trim() },
        () => {
          if (live.current) render((v) => v + 1);
        },
        remotePlugin,
        game,
      );
      current.current = next;
      setController(next);
      await next.start(label);
      if (
        trustedOnline &&
        setup.host &&
        remotePlugin &&
        next.status !== 'ended' &&
        live.current &&
        shown.current &&
        attempt === startAttempt.current &&
        nativeForeground.current &&
        pageIsForeground()
      ) {
        next.preparePublic();
        const room = next.hostSession;
        if (room)
          await remotePlugin.publishPublic({
            language: locale,
            chatEnabled: setup.chatEnabled ?? false,
            humans: room.seats.filter((seat) => seat.control === 'human').length,
            seats: room.seats.flatMap((seat, index) =>
              index > 0 && seat.control === 'open' && !seat.connected && !room.isHeld(index)
                ? [index]
                : [],
            ),
          });
      }
    } catch (error) {
      if (starting.current !== attempt) return;
      if (setup.transport !== 'remote') await alerts.clear();
      if (live.current && attempt === startAttempt.current) {
        if (setup.transport === 'remote')
          setRemoteFailure(
            error instanceof Error && error.message === 'unsupported'
              ? 'remoteUnavailable'
              : 'remoteError',
          );
        else setError(true);
      }
    } finally {
      if (starting.current === attempt) {
        starting.current = 0;
        if (live.current) setBusy(false);
      }
    }
  };
  const exitHistory = () => {
    historyRequest.current++;
    setHistory(null);
  };
  const reportPerson = (name: string) =>
    setReport({ title, content: `${snapshot?.title ?? setup.roomName}\n${name}` });
  const personActions = (peer: string, name: string) => (
    <div className="nearby-actions">
      <button className="btn btn-ghost" disabled={busy} onClick={() => reportPerson(name)}>
        {n('report')}
      </button>
      <button
        className="btn btn-ghost"
        disabled={busy || !controller?.participants.get(peer)?.identity}
        onClick={() => setQuestion({ type: 'block', peer })}
      >
        {n('blockPlayer')}
      </button>
    </div>
  );
  const guestHostDetails = !host && controller && (
    <>
      {active &&
        [...controller.participants].map(([peer, person]) => (
          <section className="nearby-card" key={peer}>
            <p>{safeName(person.name)}</p>
            {personActions(peer, person.name)}
          </section>
        ))}
      {[...controller.codes.values()].map((code) => (
        <p key={code}>{n('confirmation', { code })}</p>
      ))}
    </>
  );
  const confirm = async () => {
    const action = question;
    if (!action || busy) return;
    const historyGeneration = historyRequest.current;
    const submittedName = nameRevision.current;
    pages.setFailure(null);
    setQuestion(null);
    setBusy(true);
    setError(false);
    try {
      if (action.type === 'leave') await controller?.stop();
      else if (action.type === 'block') await controller?.block(action.peer);
      else {
        if (action.type === 'clear') {
          await clearHistory();
          // Back may already have taken us to setup. Any more recent edit wins.
          if (live.current && submittedName === nameRevision.current) {
            nameRevision.current++;
            setSetup((s) => ({ ...s, name: '' }));
          }
          if (live.current && historyGeneration === historyRequest.current) {
            pages.afterRemoval('all');
            setHistory([]);
            setReading('ready');
          }
        } else {
          await deleteGroup(action.id);
          if (live.current && historyGeneration === historyRequest.current) {
            pages.afterRemoval(action.index);
            setHistory((old) => old?.filter((entry) => entry.id !== action.id) ?? null);
          }
        }
      }
    } catch {
      if (live.current && historyGeneration === historyRequest.current) {
        if (action.type === 'clear') pages.setFailure('clear');
        else if (action.type === 'delete') pages.setFailure(action.id);
        else setError(true);
      }
    } finally {
      if (live.current) setBusy(false);
    }
  };
  useEffect(() => {
    live.current = true;
    let currentLaunch = true;
    const initialRequest = historyRequest.current;
    if (initial || automaticOnlineLaunch) {
      void Promise.resolve().then(() => {
        if (currentLaunch) void begin(initial?.label);
      });
    } else
      void readLocalHistory()
        .then((data) => {
          if (currentLaunch && nameRevision.current === 0 && data.displayName)
            setSetup((s) => ({ ...s, name: data.displayName! }));
        })
        .catch(() => {
          if (currentLaunch && initialRequest === historyRequest.current) setError(true);
        });
    return () => {
      currentLaunch = false;
      live.current = false;
      // Cancel the current async launch, not the generation captured at mount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      startAttempt.current++;
      void current.current?.stop();
    };
    // A selected room starts once; later prop updates do not recreate its connections.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const retainedRoom = active && (!!controller?.setup.host || snapshot != null);
  useEffect(() => {
    onActiveChange?.(retainedRoom);
  }, [retainedRoom, onActiveChange]);
  useEffect(() => {
    controller?.setScreenVisible?.(visible);
  }, [controller, visible]);
  const onlineStatus = onlineLaunch
    ? JSON.stringify({
        clubId: onlineLaunch.clubId,
        gameId: game.id,
        phase:
          controller?.status === 'ended'
            ? 'ended'
            : state != null && !game.finished(state)
              ? 'playing'
              : controller?.onlineRound?.paused
                ? 'paused'
                : remote?.publicStatus === 'waiting'
                  ? 'recruiting'
                  : snapshot
                    ? 'waiting'
                    : controller
                      ? 'paused'
                      : 'setup',
        arrived: Math.max(
          0,
          (snapshot?.seats.filter((seat) => seat.control === 'human' && seat.connected).length ??
            1) - 1,
        ),
        needsAttention:
          !visible &&
          (state == null || game.finished(state)) &&
          (snapshot?.seats.filter((seat) => seat.control === 'human' && seat.connected).length ??
            1) > 1,
      } satisfies OnlineStatusSnapshot)
    : '';
  useEffect(() => {
    if (onlineStatus) onOnlineStatusChange?.(JSON.parse(onlineStatus) as OnlineStatusSnapshot);
  }, [onlineStatus, onOnlineStatusChange]);
  const stopping = useRef(false);
  const leaveView = useCallback(
    async (exit = true) => {
      if (stopping.current) return;
      const generation = ++historyRequest.current;
      startAttempt.current++;
      const room = current.current;
      if (room && !room.setup.host && room.snapshot === null && room.status !== 'ended') {
        stopping.current = true;
        try {
          await room.stop();
        } finally {
          stopping.current = false;
        }
      }
      if (
        !live.current ||
        !shown.current ||
        generation !== historyRequest.current ||
        current.current !== room
      )
        return;
      if (exit) onExit();
      else {
        starting.current = 0;
        setBusy(false);
        current.current = null;
        setController(null);
      }
    },
    [onExit],
  );
  useEffect(() => {
    if (visible) return;
    historyRequest.current++;
    startAttempt.current++;
    if (starting.current) setRemoteFailure('remoteError');
    const room = current.current;
    if (
      room &&
      !room.setup.host &&
      room.snapshot === null &&
      room.status !== 'ended' &&
      !stopping.current
    )
      void room.stop();
  }, [visible, controller]);
  useEffect(() => {
    onRegisterStop?.(async () => {
      await current.current?.stop();
    });
    return () => onRegisterStop?.(null);
  }, [onRegisterStop]);
  useEffect(() => {
    let mounted = true;
    const foreground = (active: boolean) => {
      if (!active && starting.current) {
        startAttempt.current++;
        setRemoteFailure('remoteError');
      }
      setForeground(active);
      current.current?.setForeground(active);
    };
    const visibility = () => foreground(pageIsForeground() && nativeForeground.current);
    document.addEventListener('visibilitychange', visibility);
    const listener = Capacitor.isNativePlatform()
      ? CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (mounted) {
            nativeForeground.current = isActive;
            foreground(isActive && pageIsForeground());
          }
        })
      : null;
    return () => {
      mounted = false;
      document.removeEventListener('visibilitychange', visibility);
      void listener?.then((h) => h.remove()).catch(() => undefined);
    };
  }, []);
  const back = () => {
    if (report) setReport(null);
    else if (question) setQuestion(null);
    else {
      const chat = containerRef.current?.querySelector<HTMLDetailsElement>('.group-chat[open]');
      if (chat) {
        chat.open = false;
        chat.querySelector('summary')?.focus();
      } else if (history) {
        if (!pages.clearQuery()) exitHistory();
      } else void leaveView();
    }
  };
  useNearbyBack(back, visible);
  const deleting =
    question?.type === 'delete' ? history?.find((entry) => entry.id === question.id) : undefined;
  const canSubmit =
    !busy &&
    accepted &&
    !alerts.busy &&
    isPlayerName(setup.name.trim()) &&
    isAllowedNearbyText(setup.name) &&
    (!setup.host || (isRoomName(setup.roomName.trim()) && isAllowedNearbyText(setup.roomName)));

  return (
    <div
      ref={containerRef}
      className={`screen nearby-screen accent-${game.id}${adWaiting ? ' nearby-ad-waiting' : localPage ? ' nearby-local nearby-group' : ''}`}
      style={{ maxHeight: waitingHeight }}
      data-game={game.id}
      hidden={!visible}
      inert={!visible}
    >
      <header className="screen-header" inert={question !== null || report !== null}>
        <button type="button" className="icon-btn" aria-label={n('back')} onClick={back}>
          <IconBack />
        </button>
        <h1 className="nearby-title" tabIndex={-1}>
          {history ? n('history') : snapshot ? safeName(snapshot.title) : title}
        </h1>
        {!history && !controller && !automaticOnlineLaunch ? (
          <HistoryButton
            disabled={busy}
            open={() => {
              pages.openHistory();
              void showHistory();
            }}
          />
        ) : history || lobby ? (
          <span className="icon-btn-placeholder" />
        ) : null}
      </header>
      {searching && (
        <DiscoveryControls
          method={n(setup.transport === 'ble' ? 'bluetooth' : 'wifi')}
          inert={report !== null || question !== null}
          onStop={() => void leaveView(false)}
        />
      )}
      <div
        className={`nearby-stack nearby-content${localPage ? ' nearby-scroll' : ''}${history ? ' nearby-history' : lobby ? ' nearby-lobby' : ''}`}
        inert={question !== null || report !== null}
      >
        {(error || controller?.storageFailed) && <p role="alert">{n('storageError')}</p>}
        {history ? (
          <>
            <p className="nearby-note">{n('historyReadOnly')}</p>
            <HistoryNotice state={reading} retry={() => void showHistory()} />
            {reading === 'ready' && history.length === 0 && <p>{n('historyEmpty')}</p>}
            <HistoryList items={history} {...pages.listing}>
              {(entry, index, games, when) => (
                <GroupHistoryEntry
                  key={entry.id}
                  name={safeName(entry.roomName)}
                  games={games}
                  date={when}
                  expanded={history.length <= 2}
                >
                  <RecentEntries items={entry.rounds}>
                    {(round) => (
                      <div key={round.round}>
                        <p>{round.names.map(safeName).join(' / ')}</p>
                        <p>
                          {round.finished
                            ? round.winner === null
                              ? n('groupFinished')
                              : n('groupWinner', { name: safeName(round.names[round.winner]!) })
                            : n('ended')}
                        </p>
                      </div>
                    )}
                  </RecentEntries>
                  {!!entry.messages?.length && (
                    <GroupChatPanel
                      messages={entry.messages}
                      onReport={(content) => setReport({ title: games, content })}
                    />
                  )}
                  <button
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() =>
                      setReport({
                        title: games,
                        content: [
                          entry.roomName,
                          ...new Set(entry.rounds.flatMap((round) => round.names)),
                        ].join('\n'),
                      })
                    }
                  >
                    {n('report')}
                  </button>
                  {pages.failure === entry.id && <HistoryWriteError />}
                  <button
                    className="btn btn-ghost"
                    disabled={busy}
                    onClick={() => setQuestion({ type: 'delete', id: entry.id, index })}
                  >
                    {n('delete')}
                  </button>
                </GroupHistoryEntry>
              )}
            </HistoryList>
            {pages.failure === 'clear' && <HistoryWriteError />}
            {reading !== 'reading' && !pages.query && (
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => setQuestion({ type: 'clear' })}
              >
                {n('clear')}
              </button>
            )}
          </>
        ) : !controller && automaticOnlineLaunch ? (
          <div className="nearby-stack">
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
          </div>
        ) : !controller ? (
          <form
            className="nearby-stack nearby-setup"
            onSubmit={(event) => {
              event.preventDefault();
              if (canSubmit) void begin();
            }}
          >
            {!onlineLaunch && (
              <>
                <NearbyRole
                  host={setup.host}
                  onChange={(host) => setSetup((s) => ({ ...s, host }))}
                />
                <div className="nearby-group-note">
                  <p>{n('groupConnection', { count: game.capacity })}</p>
                  <p>{n('groupHostStops')}</p>
                </div>
                {setup.host && (
                  <NearbyNameField
                    room
                    value={setup.roomName}
                    onChange={(roomName) => setSetup((s) => ({ ...s, roomName }))}
                  />
                )}
                <NearbyNameField
                  value={setup.name}
                  onChange={(name) => {
                    nameRevision.current++;
                    setSetup((s) => ({ ...s, name }));
                  }}
                />
                <ConnectionOptions
                  transport={setup.transport}
                  onChange={(transport) => setSetup((s) => ({ ...s, transport }))}
                />
              </>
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
            <button className="btn btn-primary" disabled={!canSubmit}>
              {n(
                setup.host
                  ? trustedOnline
                    ? 'remotePublicStart'
                    : 'create'
                  : setup.transport === 'remote'
                    ? remoteLink
                      ? 'remoteOpen'
                      : 'remotePublicSearch'
                    : 'search',
              )}
            </button>
          </form>
        ) : (
          <>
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
            {onlineLaunch && (
              <p className="nearby-note">
                {n(
                  ['blackjack', 'spades'].includes(game.id)
                    ? 'onlineUnratedGame'
                    : snapshot?.seats.some((seat) => seat.control !== 'human')
                      ? 'onlineUnratedCpu'
                      : 'onlineRated',
                )}
              </p>
            )}
            {remote &&
              controller.status !== 'ended' &&
              (!state || game.finished(state) || controller.status === 'reconnecting') && (
                <Suspense fallback={null}>
                  <RemotePanel
                    plugin={remote}
                    launching={busy}
                    host={setup.host}
                    language={locale}
                    chatEnabled={setup.chatEnabled}
                    humans={snapshot?.seats.filter((seat) => seat.control === 'human').length ?? 1}
                    publicSeats={
                      host?.seats.flatMap((seat, i) =>
                        i > 0 &&
                        seat.control === 'open' &&
                        !seat.connected &&
                        host.joinOpen &&
                        !host.isHeld(i)
                          ? [i]
                          : [],
                      ) ?? []
                    }
                    onPublish={async () => {
                      controller.preparePublic();
                      const room = controller.hostSession;
                      if (!room) return;
                      await remote.publishPublic({
                        language: locale,
                        chatEnabled: setup.chatEnabled ?? false,
                        humans: room.seats.filter((seat) => seat.control === 'human').length,
                        seats: room.seats.flatMap((seat, i) =>
                          i > 0 &&
                          seat.control === 'open' &&
                          !seat.connected &&
                          room.joinOpen &&
                          !room.isHeld(i)
                            ? [i]
                            : [],
                        ),
                      });
                    }}
                    onHostRequested={async () => {
                      await controller.stop();
                      current.current = null;
                      setController(null);
                      setRemote(null);
                      setSetup((value) => ({ ...value, host: true }));
                      setAccepted(trustedOnline);
                    }}
                    incomingLink={remoteLink}
                    onLinkConsumed={onRemoteLinkConsumed}
                    onJoin={(id) => controller.join(id)}
                    reconnecting={controller.status === 'reconnecting'}
                    onReconnect={() => controller.retryRemote()}
                    seats={
                      snapshot?.seats.flatMap((seat, i) =>
                        i > 0 && !seat.connected && host?.joinOpen && !host.isHeld(i) ? [i] : [],
                      ) ?? []
                    }
                  />
                </Suspense>
              )}
            {controller.status === 'searching' && !remote && (
              <>
                {!searching && (
                  <p role="status">
                    {n(setup.transport === 'remote' ? 'remoteWaiting' : 'searching')}
                  </p>
                )}
                <NearbyListings
                  peers={controller.peers}
                  hidden={hiddenListings}
                  setHidden={setHiddenListings}
                  busy={busy}
                  onChoose={(peer) => void controller.join(peer.id)}
                  onReport={setReport}
                />
              </>
            )}
            {controller.status === 'connecting' && (
              <p role="status">{n(controller.codes.size ? 'awaiting' : 'connecting')}</p>
            )}
            {state == null && guestHostDetails}
            {host &&
              [...host.pending].map(([peer, name]) => (
                <section className="nearby-card" key={peer}>
                  <h2>{n('request', { name: safeName(name) })}</h2>
                  <p>{n('confirmation', { code: controller.codes.get(peer) ?? '' })}</p>
                  <p className="nearby-note">{n('compare')}</p>
                  <div className="nearby-actions">
                    {host.seats.map(
                      (seat, i) =>
                        i > 0 &&
                        // A human seat stays its person's, even while they are away.
                        seat.control !== 'human' && (
                          <button
                            key={i}
                            className="btn btn-primary"
                            onClick={() => controller.approve(peer, i)}
                          >
                            {n('groupJoinSeat', { seat: i + 1 })}
                          </button>
                        ),
                    )}
                    <button className="btn btn-ghost" onClick={() => controller.decline(peer)}>
                      {n('reject')}
                    </button>
                  </div>
                  {personActions(peer, name)}
                </section>
              ))}
            {snapshot && (
              <>
                {setup.transport !== 'remote' && (
                  <p className="nearby-note">{n(snapshot.chatEnabled ? 'chatOn' : 'chatOff')}</p>
                )}
                <details
                  className="group-seat-controls"
                  key={state ? `round-${snapshot.round}` : 'lobby'}
                  open={!state}
                >
                  <summary>{n('groupSeats')}</summary>
                  {!state && <p className="nearby-note">{n('groupHostStops')}</p>}
                  {state != null && guestHostDetails}
                  <div className="group-seats">
                    {snapshot.seats.map((seat, i) => {
                      const participant = (
                        <>
                          <strong>{n('groupSeat', { seat: i + 1 })}</strong>
                          {lobby && snapshot.you === i && <small>{n('groupYou')}</small>}
                          <span dir={lobby ? 'auto' : undefined}>{names[i] || n('groupOpen')}</span>
                          {seat.control === 'cpu' && seat.connected && (
                            <span dir={lobby ? 'auto' : undefined}>{safeName(seat.name)}</span>
                          )}
                          {seat.control === 'human' && !seat.connected && (
                            <span role="status">{n('groupAway')}</span>
                          )}
                          {lobby &&
                            active &&
                            i > 0 &&
                            seat.control === 'human' &&
                            seat.connected && (
                              <small>{n(seat.ready ? 'groupReady' : 'groupPreparing')}</small>
                            )}
                        </>
                      );
                      return (
                        <div className="nearby-card" key={i}>
                          {lobby ? (
                            <div className="nearby-participant">{participant}</div>
                          ) : (
                            participant
                          )}
                          {host && i > 0 && active && (
                            <label className="nearby-field">
                              {lobby ? (
                                <span className="visually-hidden">
                                  {n('groupSwitch', { seat: i + 1 })}
                                </span>
                              ) : (
                                n('groupSwitch', { seat: i + 1 })
                              )}
                              <select
                                value={seat.control}
                                onChange={(e) => controller.control(i, e.target.value as Control)}
                              >
                                <option value="cpu">{n('groupCpu')}</option>
                                {seat.connected && <option value="human">{n('groupHuman')}</option>}
                                {host.joinOpen && (
                                  <option value="open">
                                    {n(lobby ? 'groupOpenSlot' : 'groupOpen')}
                                  </option>
                                )}
                                {seat.control === 'human' && !seat.connected && (
                                  <option value="human" disabled>
                                    {n('groupAway')}
                                  </option>
                                )}
                              </select>
                            </label>
                          )}
                          {host &&
                            active &&
                            [...host.members]
                              .filter(([, slot]) => slot === i)
                              .map(([peer]) => (
                                <div key={peer}>{personActions(peer, seat.name)}</div>
                              ))}
                        </div>
                      );
                    })}
                  </div>
                </details>
                {active && (!state || result) && (
                  <div className="nearby-actions">
                    {!host && (
                      <button
                        className="btn btn-primary"
                        disabled={
                          snapshot.seats[snapshot.you]?.ready ||
                          snapshot.seats[snapshot.you]?.control !== 'human' ||
                          (!host && controller.status !== 'room')
                        }
                        onClick={() => void controller.ready()}
                      >
                        {n('ready')}
                      </button>
                    )}
                    {host && (
                      <button
                        className="btn btn-primary"
                        disabled={busy || !controller.canReadyAndStart}
                        onClick={() => void controller.readyAndStart()}
                      >
                        {n('groupStart')}
                      </button>
                    )}
                  </div>
                )}
                {controller.status === 'reconnecting' && (
                  <p role="status">{n('groupReconnecting')}</p>
                )}
                {active &&
                  ((!state &&
                    (!lobby ||
                      (host
                        ? !controller.canReadyAndStart
                        : snapshot.seats[snapshot.you]?.ready))) ||
                    snapshot.seats.some((s) => s.control === 'human' && !s.connected)) && (
                    <p role="status">{n('groupWaiting')}</p>
                  )}
                {Board && state != null ? (
                  <Board
                    state={state}
                    seat={snapshot.you}
                    names={names}
                    canAct={controller.canAct && visible && !question && !report && !busy}
                    act={(action) => controller.act(action)}
                    visible={visible && !question && !report}
                    revision={snapshot.revision}
                  />
                ) : (
                  isLudoState(state) && (
                    <LudoView
                      state={state}
                      seat={snapshot.you}
                      names={names}
                      canAct={controller.canAct && !question && !report && !busy}
                      act={(action) => controller.act(action)}
                      visible={visible}
                    />
                  )
                )}
                {result && (
                  <div>
                    {result.scores.map((score, i) => (
                      <p key={i}>
                        {resultNames[i]} · {score}
                      </p>
                    ))}
                  </div>
                )}
                {result && (
                  <p role="status">
                    {result.winner === null
                      ? n('groupFinished')
                      : n('groupWinner', { name: resultNames[result.winner]! })}
                  </p>
                )}
                {result && (
                  <OnlineRatingNotice online={controller.onlineRound} round={snapshot.round} />
                )}
                {setup.transport !== 'remote' && snapshot.chatEnabled && (
                  <GroupChatPanel
                    systemMessages={<OnlineRatingNotice online={controller.onlineRound} chat />}
                    messages={controller.messages}
                    ownSeat={snapshot.you}
                    active={visible && foreground && !question && !report}
                    canSend={controller.canChat && !busy}
                    pending={controller.pendingChatText}
                    pendingStatus={controller.status === 'room' ? 'sending' : 'failed'}
                    onSend={(text) => controller.sendChat(text)}
                    onReport={(content) =>
                      setReport({ title, content: `${snapshot.title}\n${content}` })
                    }
                  />
                )}
              </>
            )}
            {controller.status === 'ended' ? (
              <>
                <p role="status">
                  {n(
                    controller.reason === 'hostLeft'
                      ? 'groupHostLeft'
                      : controller.reason === 'blocked'
                        ? 'blocked'
                        : controller.reason === 'declined'
                          ? 'declined'
                          : controller.reason === 'timeout'
                            ? 'timeout'
                            : controller.reason === 'connection'
                              ? 'connectionError'
                              : 'ended',
                  )}
                </p>
                <button
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={() => {
                    if (onlineLaunch) {
                      void begin();
                      return;
                    }
                    setController(null);
                    current.current = null;
                    setQuestion(null);
                    setReport(null);
                    setHiddenListings(new Set());
                  }}
                >
                  {n(onlineLaunch ? 'remoteRetry' : 'groupBackToSetup')}
                </button>
              </>
            ) : !searching ? (
              <button
                className="btn btn-ghost"
                disabled={busy}
                onClick={() => setQuestion({ type: 'leave' })}
              >
                {n('leave')}
              </button>
            ) : null}
          </>
        )}
      </div>
      {visible && adWaiting && <BannerSlot />}
      {report && visible && <ReportDialog target={report} onClose={() => setReport(null)} />}
      {question && visible && (
        <ConfirmDialog
          open
          cancelLabel={n('cancel')}
          danger={question.type === 'delete' || question.type === 'clear'}
          title={n(
            question.type === 'leave'
              ? 'leave'
              : question.type === 'clear'
                ? 'clear'
                : question.type === 'block'
                  ? 'blockPlayer'
                  : 'delete',
          )}
          body={
            deleting ? (
              <HistoryTarget entry={deleting}>{n('deleteBody')}</HistoryTarget>
            ) : (
              n(
                question.type === 'leave'
                  ? controller?.setup.host === false
                    ? 'groupLeaveSeat'
                    : 'groupHostStops'
                  : question.type === 'clear'
                    ? 'clearBody'
                    : question.type === 'block'
                      ? 'blockHistoryBody'
                      : 'deleteBody',
              )
            )
          }
          confirmLabel={n(
            question.type === 'leave'
              ? 'leave'
              : question.type === 'clear'
                ? 'clear'
                : question.type === 'block'
                  ? 'blockPlayer'
                  : 'delete',
          )}
          onCancel={() => setQuestion(null)}
          onConfirm={() => void confirm()}
        />
      )}
    </div>
  );
}
