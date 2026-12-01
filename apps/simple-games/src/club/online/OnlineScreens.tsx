import { useEffect, useMemo, useRef, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { SUPPORT_EMAIL } from '@simple-games/brand';
import { useSettings } from '@/state/SettingsContext';
import { availableGames } from '@/app/gameChannel';
import { isNearbyGameId, NEARBY_CAPACITY } from '@/app/nearbyGameIds';
import type { NearbyGameId } from '@/app/nearbyGate';
import type { OnlineHostSetup, OnlineLaunchContext, OnlineListing } from '@/ui/clubOnlineBridge';
import { searchOnlineListings } from '@/app/nearbyGate';
import type { ClubConnection } from '@/storage/schemas';
import { gameTitle } from '../contract/challenge';
import { ScreenFrame } from '../ui/common';
import {
  onlineAvailable,
  type Leaderboard,
  type OnlineSession,
  type OnlineDeletionRequest,
} from './api';
import { onlineErrorKey, type OnlineModel } from './useOnline';

export type OnlineTab = 'records' | 'play' | 'ranking';
/** An in-memory view snapshot. Back/tab changes never silently rotate the candidates. */
export interface OnlineRoomRead {
  filter: NearbyGameId | '';
  listings: OnlineListing[] | null;
  searched: boolean;
  error?: ReturnType<typeof onlineErrorKey> | null;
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
    <div className="club-online-tabs" role="tablist">
      {(['records', 'play', 'ranking'] as const).map((tab) => (
        <button
          key={tab}
          type="button"
          role="tab"
          aria-selected={tab === selected}
          onClick={() => onSelect(tab)}
        >
          {t(
            tab === 'records'
              ? 'clubOnlineRecords'
              : tab === 'play'
                ? 'clubOnlinePlay'
                : 'clubOnlineRankings',
          )}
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
          <p className="club-quiet">{t('clubOnlineDaily')}</p>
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
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);
  const request = useRef({ alive: true, busy: false });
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
    setCopied(false);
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
    if (!code || code.expires <= model.client.serverNow()) {
      setExpired(true);
      return;
    }
    try {
      await navigator.clipboard.writeText(code.requestCode);
      if (request.current.alive) setCopied(true);
    } catch {
      // Selection remains a usable manual-copy fallback; do not claim success.
      codeField.current?.focus();
      codeField.current?.select();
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
        <div>
          <p>
            {t('clubOnlineDeletionExpiry', { time: new Date(code.expires).toLocaleString(locale) })}
          </p>
          <textarea
            ref={codeField}
            className="club-input"
            aria-label={t('clubOnlineDeletionCreate')}
            value={code.requestCode}
            readOnly
            rows={3}
            spellCheck={false}
          />
          <button
            type="button"
            className="btn btn-ghost"
            disabled={expired || blocked}
            onClick={() => void copy()}
          >
            {t('clubOnlineDeletionCopy')}
          </button>
          {copied ? <p role="status">{t('clubOnlineDeletionCopied')}</p> : null}
        </div>
      ) : null}
    </details>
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
}) {
  const { t } = useSettings();
  const [session, setSession] = useState<OnlineSession | null>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const saved = useRef<OnlineRoomRead>(
    read ?? { filter: game ?? '', listings: null, searched: false },
  );
  const [listings, setListings] = useState<OnlineListing[] | null>(saved.current.listings);
  const [filter, setFilter] = useState<NearbyGameId | ''>(saved.current.filter);
  const [hostSetup, setHostSetup] = useState<(OnlineHostSetup & { gameId: NearbyGameId }) | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<ReturnType<typeof onlineErrorKey> | null>(null);
  const alive = useRef(true);
  const nativeForeground = useRef(true);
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
    const cancelHiddenLaunch = () => {
      if (
        (!nativeForeground.current || document.visibilityState !== 'visible') &&
        pending.launching
      ) {
        pending.id++;
        pending.busy = false;
        pending.launching = false;
        setBusy(false);
        setError('clubOnlineError');
      }
    };
    let listening = true;
    const listener = Capacitor.isNativePlatform()
      ? CapacitorApp.addListener('appStateChange', ({ isActive }) => {
          if (!listening) return;
          nativeForeground.current = isActive;
          cancelHiddenLaunch();
        })
      : null;
    document.addEventListener('visibilitychange', cancelHiddenLaunch);
    return () => {
      listening = false;
      void listener?.then((handle) => handle.remove()).catch(() => undefined);
      document.removeEventListener('visibilitychange', cancelHiddenLaunch);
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
    pending.busy = model.consent;
    setSession(null);
    setBoard(null);
    setError(null);
    if (!model.consent) {
      setBusy(false);
      return;
    }
    setBusy(true);
    const current = () => active && pending.id === requestId;
    void model.client
      .session(connection)
      .then(async (value) => {
        if (!current()) return;
        setSession(value);
        if (tab === 'ranking') {
          const result = await model.client.rankings(connection);
          if (current()) setBoard(result);
        } else if (
          !saved.current.searched &&
          !model.rewardBusy &&
          document.visibilityState === 'visible'
        ) {
          // Entering Play or explicitly changing the filter is the search gesture.
          // Keep the bounded result on return; only Refresh replaces it.
          saved.current.filter = filter;
          saved.current.error = null;
          try {
            const credentials = await model.client.credentials(connection);
            if (!current() || document.visibilityState !== 'visible') return;
            const results = await searchOnlineListings(credentials, filter || null);
            if (!current()) return;
            const games = availableGames().filter(
              (g) =>
                isNearbyGameId(g.id) &&
                (!value.membership.allowedGameIds ||
                  value.membership.allowedGameIds.includes(g.id)),
            );
            const next = results.filter((row) => games.some((g) => g.id === row.game)).slice(0, 3);
            saved.current.searched = true;
            saved.current.listings = next;
            setListings(next);
          } catch (error) {
            if (!current()) return;
            const key = onlineErrorKey(error);
            saved.current.searched = true;
            saved.current.error = key;
            setError(key);
          }
        } else {
          setError(saved.current.error ?? null);
        }
      })
      .catch((error: unknown) => {
        if (current()) setError(onlineErrorKey(error));
      })
      .finally(() => {
        if (current()) {
          pending.busy = false;
          setBusy(false);
        }
      });
    return () => {
      active = false;
    };
  }, [connection, model.client, model.consent, model.rewardBusy, tab, reload, filter]);
  const refreshRooms = () => {
    if (request.current.busy || model.rewardBusy || document.visibilityState !== 'visible') return;
    saved.current.searched = false;
    saved.current.error = null;
    setReload((value) => value + 1);
  };
  const launch = async (id: NearbyGameId, listing?: OnlineListing, settings?: OnlineHostSetup) => {
    const pending = request.current;
    if (
      pending.busy ||
      !session ||
      !model.consent ||
      model.rewardBusy ||
      !nativeForeground.current ||
      document.visibilityState !== 'visible' ||
      !choices.some((g) => g.id === id)
    )
      return;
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
      )
        onLaunch(settings ? { ...launch, hostSetup: settings } : launch);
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
        title={connection.clubName}
        onBack={() => {
          request.current.id++;
          request.current.busy = false;
          request.current.launching = false;
          setBusy(false);
          setError(null);
          setHostSetup(null);
        }}
        t={t}
      >
        <form
          className="club-form club-online-host-setup"
          onSubmit={(event) => {
            event.preventDefault();
            void launch(hostSetup.gameId, undefined, {
              chatEnabled: hostSetup.chatEnabled,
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
          <label className="club-choice">
            <input
              type="checkbox"
              checked={hostSetup.chatEnabled}
              disabled={busy || model.rewardBusy}
              aria-describedby="club-online-chat-hint"
              onChange={(event) =>
                setHostSetup({ ...hostSetup, chatEnabled: event.target.checked })
              }
            />
            {t('clubOnlineUseChat')}
          </label>
          <p id="club-online-chat-hint" className="club-quiet">
            {t('clubOnlineChatHint')}
          </p>
          <button
            className="btn btn-primary"
            disabled={busy || !session || model.rewardBusy || model.account?.balance === 0}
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
    <ScreenFrame title={connection.clubName} onBack={onBack} t={t}>
      <OnlineTabs selected={tab} onSelect={onTab} />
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
      {!model.consent ? (
        model.account ? (
          <div className="club-consent">
            <p className="club-disclosure">{t('clubOnlineDisclosure')}</p>
            <p className="club-disclosure">{t('clubOnlineConnectionBeta')}</p>
            <p className="club-disclosure">{t('clubOnlineConduct')}</p>
            <button
              className="btn btn-primary"
              disabled={model.busy}
              onClick={() => void model.accept()}
            >
              {t('clubOnlineConsent')}
            </button>
          </div>
        ) : null
      ) : (
        <>
          {session ? (
            <p className="club-standing">
              {t('clubOnlineRating', { rating: session.rating.value })}
            </p>
          ) : null}
          {tab === 'play' ? (
            <>
              <p className="club-quiet">{t('clubOnlineMembersOnly')}</p>
              <label className="club-field">
                <span>{t('clubOnlineGame')}</span>
                <select
                  className="club-input"
                  value={filter}
                  disabled={busy || model.rewardBusy}
                  onChange={(event) => {
                    const selected = isNearbyGameId(event.target.value) ? event.target.value : '';
                    saved.current.filter = selected;
                    saved.current.listings = null;
                    saved.current.searched = false;
                    saved.current.error = null;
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
                  disabled={busy || model.rewardBusy || model.account?.balance === 0}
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
                  <button className="btn btn-ghost" onClick={onPublic}>
                    {t('clubOnlinePublic')}
                  </button>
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
                  if (isNearbyGameId(id))
                    setHostSetup({ gameId: id, chatEnabled: false, boardSize: 3 });
                }}
              >
                {t('clubOnlineRecruit')}
              </button>
              <p className="club-quiet">{t('clubOnlineUnrated')}</p>
            </>
          ) : (
            <>
              <p className="club-quiet">{t('clubOnlineRankHelp')}</p>
              {board?.entries.length === 0 ? <p>{t('clubOnlineNoRankings')}</p> : null}
              <ol className="club-online-ranking">
                {board?.entries.map((row) => (
                  <li key={row.memberId} value={row.rank}>
                    <span>{row.nickname}</span>
                    <strong>{row.rating}</strong>
                  </li>
                ))}
              </ol>
            </>
          )}
        </>
      )}
      {busy ? <p role="status">{t('clubLoading')}</p> : null}
      {error && !(tab === 'play' && error === model.notice) ? (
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
    </ScreenFrame>
  );
}
