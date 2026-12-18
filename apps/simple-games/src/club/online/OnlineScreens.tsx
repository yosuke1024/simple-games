import {
  Suspense,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SUPPORT_EMAIL } from '@simple-games/brand';
import { useSettings } from '@/state/SettingsContext';
import { availableGames } from '@/app/gameChannel';
import { isNearbyGameId, NEARBY_CAPACITY } from '@/app/nearbyGameIds';
import type { NearbyGameId } from '@/app/nearbyGate';
import type { OnlineHostSetup, OnlineLaunchContext, OnlineListing } from '@/ui/clubOnlineBridge';
import { OnlineNotificationChoice, searchOnlineListings } from '@/app/nearbyGate';
import type { ClubConnection } from '@/storage/schemas';
import { PUBLIC_CLUB_ENDPOINT } from '../public';
import { IconRetry } from '@/ui/components/icons';
import { OnlineBetaMark } from '@/ui/components/OnlineBetaMark';
import { gameTitle } from '../contract/challenge';
import { ScreenFrame } from '../ui/common';
import { ClubTabPanel, clubTabKeys } from '../ui/navigation';
import {
  onlineAvailable,
  type Leaderboard,
  type OnlineSession,
  type OnlineDeletionRequest,
} from './api';
import { onlineErrorKey, type OnlineModel } from './useOnline';

export type OnlineTab = 'records' | 'play' | 'ranking';
const ROOM_REFRESH_MS = 30_000;
const ROOM_AUTO_WINDOW_MS = 10 * 60_000;
/** In-memory results and monotonic freshness, never credentials or persistent state. */
export interface OnlineRoomRead {
  filter: NearbyGameId | '';
  listings: OnlineListing[] | null;
  searched: boolean;
  error?: ReturnType<typeof onlineErrorKey> | null;
  checkedAt?: number;
  nextCheckAt?: number;
  failures?: number;
}

export function OnlineTabs({
  selected,
  onSelect,
}: {
  selected: OnlineTab;
  onSelect: (tab: OnlineTab) => void;
}) {
  const { t } = useSettings();
  return (
    <div
      className="club-online-tabs"
      role="tablist"
      aria-label={t('clubOnlineTitle')}
      {...clubTabKeys}
    >
      {(['records', 'play', 'ranking'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          id={'club-online-tab-' + tab}
          aria-controls="club-online-panel"
          aria-selected={tab === selected}
          tabIndex={tab === selected ? 0 : -1}
          onClick={() => {
            if (tab !== selected) onSelect(tab);
          }}
        >
          {t(
            tab === 'records'
              ? 'clubOnlineRecords'
              : tab === 'play'
                ? 'clubOnlinePlay'
                : 'clubOnlineRankings',
          )}
          {tab !== 'records' && <OnlineBetaMark />}
        </button>
      ))}
    </div>
  );
}

export function OnlineBalance({
  model,
  onRefresh,
}: {
  model: OnlineModel;
  onRefresh?: () => void;
}) {
  const { t } = useSettings();
  const showRetry = (!model.account && !model.busy) || model.notice !== null;
  const refresh = () => {
    if (onRefresh) onRefresh();
    else void model.refresh();
  };
  const refreshButton = (
    <button
      className="club-text-btn"
      type="button"
      disabled={model.busy || model.rewardBusy}
      onClick={refresh}
    >
      {t(model.busy ? 'clubLoading' : 'clubOnlineReload')}
    </button>
  );
  return (
    <section className="club-online-balance" aria-label={t('clubOnlineBalance')}>
      <div className="club-online-balance-heading">
        <span>{t('clubOnlineBalance')}</span>
        <strong>
          {model.account
            ? t('clubOnlineCount', { n: model.account.balance })
            : model.busy
              ? t('clubLoading')
              : '—'}
        </strong>
      </div>
      <button
        className="club-text-btn club-online-add"
        type="button"
        disabled={!model.account || model.busy || model.rewardBusy || model.activeSession}
        onClick={() => void model.watch()}
      >
        {t(model.rewardBusy ? 'clubOnlineAdBusy' : 'clubOnlineAdd')}
      </button>
      <details className="club-online-help">
        <summary>{t('howToPlay')}</summary>
        <div className="club-online-help-body">
          <p className="club-quiet">{t('clubOnlineShared')}</p>
          <p className="club-quiet">
            {t('clubOnlineDaily', { n: model.account?.dailyFloor ?? 3 })}
          </p>
          <p className="club-quiet">{t('clubOnlineAdSupport')}</p>
          {!showRetry ? refreshButton : null}
          <OnlineDeletionSupport model={model} />
        </div>
      </details>
      {showRetry ? (
        <div className="club-online-balance-status">
          {model.notice ? (
            <p role="status" className="club-note">
              {t(model.notice)}
            </p>
          ) : null}
          {refreshButton}
        </div>
      ) : null}
    </section>
  );
}

/** Only issues/displays a short-lived support code; never sends mail or deletes data. */
export function OnlineDeletionSupport({ model }: { model: OnlineModel }) {
  const { t, locale } = useSettings();
  const [code, setCode] = useState<OnlineDeletionRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [expired, setExpired] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copying' | 'copied' | 'manual'>('idle');
  const result = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const request = useRef({ alive: true, busy: false, generation: 0 });
  const codeField = useRef<HTMLTextAreaElement>(null);
  const blocked = !model.account || model.busy || model.rewardBusy || model.activeSession;
  const blockedRef = useRef(blocked);
  blockedRef.current = blocked;
  useEffect(() => {
    const current = request.current;
    current.alive = true;
    return () => {
      current.alive = false;
    };
  }, []);
  useLayoutEffect(() => {
    const panel = result.current;
    const viewport = panel?.closest('.club-body')?.getBoundingClientRect();
    const trigger = panel?.previousElementSibling?.getBoundingClientRect();
    if (
      panel &&
      viewport &&
      trigger &&
      trigger.bottom > viewport.top &&
      trigger.top < viewport.bottom
    )
      panel.scrollIntoView?.({ block: 'nearest' });
  }, [code, copyState]);
  useEffect(() => {
    if (!code) return;
    const check = () => setExpired(code.expires <= model.client.serverNow());
    const timer = setTimeout(check, Math.max(0, code.expires - model.client.serverNow()));
    document.addEventListener('visibilitychange', check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', check);
    };
  }, [code, model.client]);
  const create = async () => {
    const current = request.current;
    if (current.busy || blockedRef.current || document.visibilityState !== 'visible') return;
    current.busy = true;
    setBusy(true);
    setCode(null); // Reissuing may invalidate the old code even if the response is lost.
    current.generation++;
    setCopyState('idle');
    setFailed(false);
    setExpired(false);
    try {
      const result = await model.client.createDeletionRequest();
      if (current.alive && !blockedRef.current) setCode(result);
    } catch {
      if (current.alive) setFailed(true);
    } finally {
      current.busy = false;
      if (current.alive) setBusy(false);
    }
  };
  const copy = async () => {
    if (blockedRef.current || copyState === 'copying') return;
    if (!code || code.expires <= model.client.serverNow()) {
      setExpired(true);
      return;
    }
    const current = request.current;
    const generation = current.generation;
    setCopyState('copying');
    const active = () =>
      current.alive && current.generation === generation && code.expires > model.client.serverNow();
    try {
      await navigator.clipboard.writeText(code.requestCode);
      if (active()) setCopyState('copied');
    } catch {
      if (!active()) return;
      codeField.current?.focus();
      codeField.current?.select();
      setCopyState('manual');
    }
  };
  if (!onlineAvailable()) return null;
  return (
    <details className="club-online-deletion">
      <summary>{t('clubOnlineDeletionTitle')}</summary>
      <p className="club-disclosure">{t('clubOnlineDeletionHelp', { email: SUPPORT_EMAIL })}</p>
      <button
        type="button"
        className="btn btn-ghost"
        disabled={busy || blocked}
        onClick={() => void create()}
      >
        {t(busy ? 'clubLoading' : 'clubOnlineDeletionCreate')}
      </button>
      {failed ? <p role="alert">{t('clubOnlineError')}</p> : null}
      {code ? (
        <div ref={result} className="club-code">
          <p className="club-quiet">
            {t('clubOnlineDeletionExpiry', { time: new Date(code.expires).toLocaleString(locale) })}
          </p>
          {expired ? (
            <p role="status">{t('clubRequestExpired')}</p>
          ) : (
            <textarea
              ref={codeField}
              className="club-input"
              aria-label={t('clubOnlineDeletionCreate')}
              value={code.requestCode}
              readOnly
              rows={3}
              autoComplete="off"
              spellCheck={false}
            />
          )}
          <button
            type="button"
            className="btn btn-ghost"
            disabled={expired || blocked || copyState === 'copying'}
            onClick={() => void copy()}
          >
            {t('clubOnlineDeletionCopy')}
          </button>
          {!expired && (copyState === 'copied' || copyState === 'manual') ? (
            <p className="club-quiet" role="status">
              {t(copyState === 'manual' ? 'clubCopyCodeManually' : 'clubOnlineDeletionCopied')}
            </p>
          ) : null}
        </div>
      ) : null}
    </details>
  );
}

function OnlineStandings({
  board,
  busy,
  refresh,
  error,
}: {
  board: Leaderboard;
  busy: boolean;
  refresh: () => void;
  error?: string;
}) {
  const { t } = useSettings();
  const own = useRef<HTMLLIElement>(null);
  const me = board.me;
  const rank = me.rank === null ? null : t('clubRank', { n: me.rank });
  const withinList =
    board.entries.length > 6 && board.entries.some((row) => row.memberId === me.memberId);
  return (
    <>
      <div className="club-online-position">
        {rank && withinList ? (
          <button
            className="club-chip"
            type="button"
            aria-label={t('clubYou') + ' ' + rank}
            aria-controls="club-online-my-rank"
            onClick={() => {
              own.current?.focus({ preventScroll: true });
              own.current?.scrollIntoView?.({ block: 'center' });
            }}
          >
            {rank}
          </button>
        ) : rank ? (
          <strong>{rank}</strong>
        ) : null}
        <span className="club-standing">{t('clubOnlineRating', { rating: me.rating })}</span>
        <button
          type="button"
          className="icon-btn"
          aria-label={t('clubOnlineReload')}
          disabled={busy}
          onClick={refresh}
        >
          <IconRetry />
        </button>
      </div>
      {busy ? (
        <p role="status" className="club-quiet">
          {t('clubLoading')}
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="club-note club-note-error">
          {error}
        </p>
      ) : null}
      <p className="club-quiet">{t('clubOnlineRankHelp')}</p>
      {!board.entries.length ? <p>{t('clubOnlineNoRankings')}</p> : null}
      <ol role="list" className="club-online-ranking" aria-label={t('clubOnlineRankings')}>
        {board.entries.map((row) => {
          const mine = row.memberId === me.memberId;
          return (
            <li
              key={row.memberId}
              value={row.rank}
              {...(mine
                ? { id: 'club-online-my-rank', className: 'club-own', ref: own, tabIndex: -1 }
                : {})}
            >
              <span className="club-rank">{t('clubRank', { n: row.rank })}</span>
              <span>
                {row.nickname}
                {mine ? <span className="club-you">{t('clubYou')}</span> : null}
              </span>
              <strong>{row.rating}</strong>
            </li>
          );
        })}
      </ol>
    </>
  );
}

export function OnlineClubScreen({
  connection,
  model,
  tab,
  game,
  onTab,
  onBack,
  onPublic,
  onSwitch,
  onLaunch,
  read,
  expiryNotice,
}: {
  connection: ClubConnection;
  model: OnlineModel;
  tab: 'play' | 'ranking';
  game?: NearbyGameId;
  read?: OnlineRoomRead;
  onTab: (tab: OnlineTab) => void;
  onBack: () => void;
  onPublic: () => void;
  onSwitch: () => void;
  onLaunch: (launch: OnlineLaunchContext) => void;
  /** The owner's expiry notice on an owned Managed Club (managed-clubs.md chapter 9 「期限のお知らせ」). */
  expiryNotice?: ReactNode;
}) {
  const { t } = useSettings();
  const [session, setSession] = useState<OnlineSession | null>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const saved = useRef<OnlineRoomRead>(
    read ?? { filter: game ?? '', listings: null, searched: false },
  );
  const [listings, setListings] = useState<OnlineListing[] | null>(
    () => saved.current.listings?.filter((row) => row.expires > model.client.serverNow()) ?? null,
  );
  const [filter, setFilter] = useState<NearbyGameId | ''>(saved.current.filter);
  const [hostSetup, setHostSetup] = useState<(OnlineHostSetup & { gameId: NearbyGameId }) | null>(
    null,
  );
  const [notificationBusy, setNotificationBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [checksFinished, setChecksFinished] = useState(0);
  const [reload, setReload] = useState(0);
  const [foreground, setForeground] = useState(document.visibilityState === 'visible');
  const [resume, setResume] = useState(0);
  const [error, setError] = useState<ReturnType<typeof onlineErrorKey> | null>(null);
  const alive = useRef(true);
  const nativeForeground = useRef(true);
  const lastForeground = useRef(foreground);
  const searchAbort = useRef<AbortController | null>(null);
  const manualSearch = useRef(false);
  const autoUntil = useRef(performance.now() + ROOM_AUTO_WINDOW_MS);
  const configuringHost = hostSetup !== null;
  const body = useRef<HTMLDivElement>(null);
  const enabling = useRef(false);
  useLayoutEffect(() => {
    // After a long disclosure the first view shouldn't start halfway
    // down the room list. A failed consent write also needs to be seen.
    if (!enabling.current || model.busy || (!model.consent && !model.notice)) return;
    enabling.current = false;
    if (body.current) {
      body.current.scrollTop = 0;
      body.current
        .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
        ?.focus({ preventScroll: true });
    }
  }, [model.consent, model.notice, model.busy]);
  const request = useRef({ id: 0, busy: false, launching: false });
  const choices = useMemo(
    () =>
      availableGames().filter(
        (g) =>
          isNearbyGameId(g.id) &&
          (!session?.membership.allowedGameIds || session.membership.allowedGameIds.includes(g.id)),
      ),
    [session],
  );
  useEffect(() => {
    const pending = request.current;
    alive.current = true;
    const visibility = () => {
      const visible = nativeForeground.current && document.visibilityState === 'visible';
      if (!visible) {
        searchAbort.current?.abort();
        pending.id++;
        pending.busy = false;
        if (pending.launching) setError('clubOnlineError');
        pending.launching = false;
        setBusy(false);
      } else if (!lastForeground.current) {
        autoUntil.current = performance.now() + ROOM_AUTO_WINDOW_MS;
        setResume((value) => value + 1);
      }
      lastForeground.current = visible;
      setForeground(visible);
    };
    let listening = true;
    const listener = Capacitor.isNativePlatform()
      ? CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (!listening) return;
          nativeForeground.current = isActive;
          visibility();
        })
      : null;
    document.addEventListener('visibilitychange', visibility);
    return () => {
      listening = false;
      void listener?.then((handle) => handle.remove()).catch(() => undefined);
      document.removeEventListener('visibilitychange', visibility);
      searchAbort.current?.abort();
      alive.current = false;
      pending.id++;
      pending.busy = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const pending = request.current;
    const requestId = ++pending.id;
    pending.launching = false;
    if (!model.consent || !foreground || configuringHost) {
      pending.busy = false;
      setBusy(false);
      if (!model.consent) setSession(null);
      return;
    }
    const abort = new AbortController();
    searchAbort.current = abort;
    // Periodic revalidation must not block joining or opening host settings.
    const blocking = tab !== 'play' || !saved.current.searched || manualSearch.current;
    pending.busy = blocking;
    setBusy(blocking);
    setError(tab === 'play' ? (saved.current.error ?? null) : null);
    const current = () =>
      active &&
      pending.id === requestId &&
      !abort.signal.aborted &&
      nativeForeground.current &&
      document.visibilityState === 'visible';
    const failed = (error: unknown) => {
      if (!current()) return;
      const key = onlineErrorKey(error);
      if (tab === 'play') {
        const failures = Math.min(2, (saved.current.failures ?? 0) + 1);
        saved.current.failures = failures;
        saved.current.checkedAt = performance.now();
        saved.current.nextCheckAt = performance.now() + ROOM_REFRESH_MS * 2 ** failures;
        saved.current.searched = true;
        saved.current.error = key;
      }
      setError(key);
    };
    void model.client
      .session(connection)
      .then(async (value) => {
        if (!current()) return;
        setSession(value);
        if (model.rewardBusy) return;
        if (tab === 'ranking') {
          const result = await model.client.rankings(connection);
          if (current()) {
            setBoard(result);
            setError(null);
          }
          return;
        }
        // Returning keeps both the filter and viable candidate order. Empty and
        // failed results also expire: they cannot freeze the lobby indefinitely.
        const shouldSearch =
          manualSearch.current ||
          !saved.current.searched ||
          performance.now() >= (saved.current.nextCheckAt ?? 0);
        if (!shouldSearch) return;
        const retainIds = manualSearch.current
          ? undefined
          : saved.current.listings?.map((row) => row.id).slice(0, 3);
        manualSearch.current = false;
        const credentials = await model.client.credentials(connection);
        if (!current()) return;
        const results = await searchOnlineListings(
          credentials,
          filter || null,
          retainIds,
          abort.signal,
        );
        if (!current()) return;
        const games = availableGames().filter(
          (g) =>
            isNearbyGameId(g.id) &&
            (!value.membership.allowedGameIds || value.membership.allowedGameIds.includes(g.id)),
        );
        const next = results
          .filter(
            (row, index) =>
              row.expires > model.client.serverNow() &&
              (!filter || row.game === filter) &&
              games.some((g) => g.id === row.game) &&
              results.findIndex((candidate) => candidate.id === row.id) === index,
          )
          .slice(0, 3);
        saved.current.filter = filter;
        saved.current.searched = true;
        saved.current.checkedAt = performance.now();
        saved.current.nextCheckAt = performance.now() + ROOM_REFRESH_MS;
        saved.current.failures = 0;
        saved.current.error = null;
        saved.current.listings = next;
        setListings(next);
        setError(null);
      })
      .catch(failed)
      .finally(() => {
        if (searchAbort.current === abort) searchAbort.current = null;
        if (active && pending.id === requestId) {
          pending.busy = false;
          setBusy(false);
          if (tab === 'play') setChecksFinished((value) => value + 1);
        }
      });
    return () => {
      active = false;
      abort.abort();
    };
  }, [
    connection,
    model.client,
    model.consent,
    model.rewardBusy,
    tab,
    reload,
    filter,
    foreground,
    resume,
    configuringHost,
  ]);
  useEffect(() => {
    if (
      !foreground ||
      tab !== 'play' ||
      !model.consent ||
      model.rewardBusy ||
      configuringHost ||
      busy ||
      // The request ref changes synchronously. A state flag alone let the
      // first render schedule a 1 ms refresh before the fetch was underway.
      searchAbort.current
    )
      return;
    const now = performance.now();
    const next = Math.max(now, saved.current.nextCheckAt ?? now);
    if (next >= autoUntil.current) return;
    const timer = setTimeout(() => setReload((value) => value + 1), Math.max(1, next - now));
    return () => clearTimeout(timer);
  }, [
    foreground,
    tab,
    model.consent,
    model.rewardBusy,
    configuringHost,
    busy,
    checksFinished,
    reload,
    filter,
    resume,
  ]);
  useEffect(() => {
    if (!foreground || !listings?.length) return;
    const remaining = Math.min(...listings.map((row) => row.expires)) - model.client.serverNow();
    const timer = setTimeout(
      () => {
        // Keep cached IDs for revalidation, but never keep an expired Join button.
        setListings(
          (rows) => rows?.filter((row) => row.expires > model.client.serverNow()) ?? null,
        );
      },
      Math.max(0, remaining + 1),
    );
    return () => clearTimeout(timer);
  }, [foreground, listings, model.client]);
  const cancelSearch = () => {
    searchAbort.current?.abort();
    searchAbort.current = null;
    request.current.id++;
  };
  const refreshRooms = () => {
    if (
      request.current.busy ||
      model.rewardBusy ||
      !nativeForeground.current ||
      document.visibilityState !== 'visible'
    )
      return;
    cancelSearch();
    manualSearch.current = true;
    autoUntil.current = performance.now() + ROOM_AUTO_WINDOW_MS;
    saved.current.error = null;
    setReload((value) => value + 1);
  };
  const launch = async (id: NearbyGameId, listing?: OnlineListing, settings?: OnlineHostSetup) => {
    const pending = request.current;
    if (
      pending.busy ||
      notificationBusy ||
      !session ||
      !model.consent ||
      model.rewardBusy ||
      !nativeForeground.current ||
      document.visibilityState !== 'visible' ||
      !choices.some((g) => g.id === id)
    )
      return;
    if (listing && listing.expires <= model.client.serverNow()) {
      saved.current.nextCheckAt = 0;
      setListings((rows) => rows?.filter((row) => row.id !== listing.id) ?? null);
      setReload((value) => value + 1);
      return;
    }
    cancelSearch();
    pending.busy = true;
    pending.launching = true;
    const requestId = ++pending.id;
    setBusy(true);
    setError(null);
    try {
      const launch = await model.client.launch(connection, id, listing);
      if (
        alive.current &&
        pending.id === requestId &&
        nativeForeground.current &&
        document.visibilityState === 'visible'
      ) {
        // A selected room may fill, close or fail while Nearby owns the screen.
        // Returning revalidates the same IDs instead of restoring a stale card.
        saved.current.searched = false;
        saved.current.nextCheckAt = 0;
        onLaunch(settings ? { ...launch, hostSetup: settings } : launch);
      }
    } catch (error) {
      if (alive.current && pending.id === requestId) setError(onlineErrorKey(error));
    } finally {
      if (alive.current && pending.id === requestId) {
        pending.busy = false;
        pending.launching = false;
        setBusy(false);
      }
    }
  };
  if (hostSetup && model.consent) {
    return (
      <ScreenFrame
        subpage="online-setup"
        title={connection.clubName}
        onBack={() => {
          request.current.id++;
          request.current.busy = false;
          request.current.launching = false;
          setBusy(false);
          setError(null);
          setHostSetup(null);
          setNotificationBusy(false);
          autoUntil.current = performance.now() + ROOM_AUTO_WINDOW_MS;
        }}
        t={t}
      >
        <form
          className="club-form club-online-host-setup"
          onSubmit={(event) => {
            event.preventDefault();
            void launch(hostSetup.gameId, undefined, {
              chatEnabled: false,
              ...(hostSetup.notifications ? { notifications: hostSetup.notifications } : {}),
              ...(hostSetup.gameId === 'dots-and-boxes' ? { boardSize: hostSetup.boardSize } : {}),
            });
          }}
        >
          <h2>{t('clubOnlineRecruit')}</h2>
          <label className="club-field">
            <span>{t('clubOnlineGame')}</span>
            <select
              className="club-input"
              value={hostSetup.gameId}
              disabled={busy || model.rewardBusy}
              onChange={(event) => {
                if (isNearbyGameId(event.target.value))
                  setHostSetup({ ...hostSetup, gameId: event.target.value });
              }}
            >
              {choices.map((g) => (
                <option key={g.id} value={g.id}>
                  {gameTitle(g.id) ?? g.title}
                </option>
              ))}
            </select>
          </label>
          <p>{t('clubOnlineSeats', { count: NEARBY_CAPACITY[hostSetup.gameId] })}</p>
          {hostSetup.gameId === 'dots-and-boxes' ? (
            <label className="club-field">
              <span>{t('clubOnlineBoard')}</span>
              <select
                className="club-input"
                value={hostSetup.boardSize}
                disabled={busy || model.rewardBusy}
                onChange={(event) =>
                  setHostSetup({ ...hostSetup, boardSize: Number(event.target.value) as 3 | 4 | 5 })
                }
              >
                {[3, 4, 5].map((size) => (
                  <option key={size} value={size}>
                    {size} × {size}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <Suspense fallback={null}>
            <OnlineNotificationChoice
              value={hostSetup.notifications}
              disabled={busy || model.rewardBusy}
              prepare={() => model.client.pushAvailable(connection)}
              register={(token, locale) => model.client.registerPush(connection, token, locale)}
              onChange={(notifications) =>
                setHostSetup((current) => (current ? { ...current, notifications } : null))
              }
              onBusy={setNotificationBusy}
            />
          </Suspense>
          <button
            className="btn btn-primary"
            disabled={
              busy ||
              notificationBusy ||
              !session ||
              model.rewardBusy ||
              model.account?.balance === 0
            }
          >
            {t(busy ? 'clubLoading' : 'clubOnlineStart')}
          </button>
          {error ? (
            <p role="alert" className="club-note club-note-error">
              {t(error)}
            </p>
          ) : null}
        </form>
      </ScreenFrame>
    );
  }
  return (
    <ScreenFrame title={connection.clubName} bodyRef={body} onBack={onBack} t={t}>
      <OnlineTabs selected={tab} onSelect={onTab} />
      <ClubTabPanel tab={tab}>
        {expiryNotice}
        <div className="club-online-context">
          <span className="club-quiet">{t('clubOnlineBeta')}</span>
          <button className="club-text-btn" type="button" onClick={onSwitch}>
            {t('clubOnlineSwitch')}
          </button>
        </div>
        {tab === 'play' ? (
          <OnlineBalance
            model={model}
            onRefresh={() => {
              void model.refresh();
              if (error) refreshRooms();
            }}
          />
        ) : null}
        {tab === 'ranking' && !model.consent && (model.busy || !model.account || !!model.notice) ? (
          <div className="club-actions">
            <p role="status" className="club-quiet">
              {t(model.busy ? 'clubLoading' : (model.notice ?? 'clubOnlineError'))}
            </p>
            {!model.busy ? (
              <button
                className="btn btn-ghost"
                type="button"
                disabled={model.rewardBusy}
                onClick={() => void model.refresh()}
              >
                {t('clubOnlineReload')}
              </button>
            ) : null}
          </div>
        ) : null}
        {!model.consent ? (
          model.account ? (
            <div className="club-consent">
              <p className="club-disclosure">{t('clubOnlineDisclosure')}</p>
              <p className="club-disclosure">{t('clubOnlineConnectionBeta')}</p>
              <p className="club-disclosure">{t('clubOnlineConduct')}</p>
              <button
                className="btn btn-primary"
                disabled={model.busy}
                onClick={() => {
                  enabling.current = true;
                  void model.accept();
                }}
              >
                {t('clubOnlineConsent')}
              </button>
            </div>
          ) : null
        ) : (
          <>
            {session && tab === 'play' ? (
              <p className="club-standing">
                {t('clubOnlineRating', { rating: session.rating.value })}
              </p>
            ) : null}
            {tab === 'play' ? (
              <>
                {model.account?.balance === 0 &&
                !model.notice &&
                error !== 'clubOnlineNoCredits' ? (
                  <p className="club-quiet" role="status">
                    {t('clubOnlineNoCredits')}
                  </p>
                ) : null}
                <p className="club-quiet">{t('clubOnlineMembersOnly')}</p>
                <label className="club-field">
                  <span>{t('clubOnlineGame')}</span>
                  <select
                    className="club-input"
                    value={filter}
                    disabled={busy || model.rewardBusy}
                    onChange={(event) => {
                      cancelSearch();
                      const selected = isNearbyGameId(event.target.value) ? event.target.value : '';
                      saved.current.filter = selected;
                      saved.current.listings = null;
                      saved.current.searched = false;
                      saved.current.error = null;
                      saved.current.failures = 0;
                      saved.current.nextCheckAt = 0;
                      manualSearch.current = true;
                      autoUntil.current = performance.now() + ROOM_AUTO_WINDOW_MS;
                      setFilter(selected);
                      setListings(null);
                    }}
                  >
                    <option value="">{t('clubOnlineAllGames')}</option>
                    {choices.map((g) => (
                      <option key={g.id} value={g.id}>
                        {gameTitle(g.id) ?? g.title}
                      </option>
                    ))}
                  </select>
                </label>
                {listings?.map((listing) => (
                  <button
                    key={listing.id}
                    className="settings-row club-online-room"
                    disabled={
                      busy ||
                      !session ||
                      model.rewardBusy ||
                      model.account?.balance === 0 ||
                      listing.expires <= model.client.serverNow()
                    }
                    onClick={() => void launch(listing.game, listing)}
                  >
                    <span>
                      {t('clubOnlineJoin', { game: gameTitle(listing.game) ?? listing.game })}
                    </span>
                    <span className="club-quiet">
                      {t('clubOnlineRoom', { humans: listing.humans, capacity: listing.capacity })}
                    </span>
                  </button>
                ))}
                {listings?.length === 0 ? (
                  <>
                    <p>{t('clubOnlineEmpty')}</p>
                    {connection.endpoint !== PUBLIC_CLUB_ENDPOINT ? (
                      <button className="btn btn-ghost" onClick={onPublic}>
                        {t('clubOnlinePublic')}
                      </button>
                    ) : null}
                  </>
                ) : null}
                <button
                  className="club-text-btn"
                  disabled={busy || !session || model.rewardBusy}
                  type="button"
                  onClick={refreshRooms}
                >
                  {t('clubOnlineFind')}
                </button>
                <button
                  className="btn btn-ghost"
                  disabled={
                    busy ||
                    !session ||
                    choices.length === 0 ||
                    model.rewardBusy ||
                    model.account?.balance === 0
                  }
                  onClick={() => {
                    const id = choices.find((choice) => choice.id === filter)?.id ?? choices[0]?.id;
                    if (isNearbyGameId(id)) {
                      cancelSearch();
                      setHostSetup({ gameId: id, chatEnabled: false, boardSize: 3 });
                    }
                  }}
                >
                  {t('clubOnlineRecruit')}
                </button>
                <p className="club-quiet">{t('clubOnlineUnrated')}</p>
              </>
            ) : board ? (
              <OnlineStandings
                board={board}
                busy={busy || model.rewardBusy}
                refresh={refreshRooms}
                error={error ? t(error) : undefined}
              />
            ) : null}
          </>
        )}
        {busy && !(tab === 'ranking' && board) ? <p role="status">{t('clubLoading')}</p> : null}
        {error && !(tab === 'play' && error === model.notice) && !(tab === 'ranking' && board) ? (
          <>
            <p role="alert" className="club-note club-note-error">
              {t(error)}
            </p>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy || model.rewardBusy}
              onClick={refreshRooms}
            >
              {t('clubOnlineReload')}
            </button>
          </>
        ) : null}
      </ClubTabPanel>
    </ScreenFrame>
  );
}
