import { useEffect, useMemo, useRef, useState } from 'react';
import { SUPPORT_EMAIL } from '@simple-games/brand';
import { useSettings } from '@/state/SettingsContext';
import { availableGames } from '@/app/gameChannel';
import { isNearbyGameId } from '@/app/nearbyGameIds';
import type { NearbyGameId } from '@/app/nearbyGate';
import type { OnlineLaunchContext, OnlineListing } from '@/ui/clubOnlineBridge';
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
}: {
  connection: ClubConnection;
  model: OnlineModel;
  tab: 'play' | 'ranking';
  game?: NearbyGameId;
  onTab: (tab: OnlineTab) => void;
  onBack: () => void;
  onPublic: () => void;
  onSwitch: () => void;
  onLaunch: (launch: OnlineLaunchContext) => void;
}) {
  const { t } = useSettings();
  const [session, setSession] = useState<OnlineSession | null>(null);
  const [board, setBoard] = useState<Leaderboard | null>(null);
  const [listings, setListings] = useState<OnlineListing[] | null>(null);
  const [filter, setFilter] = useState<NearbyGameId | ''>(game ?? '');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState<ReturnType<typeof onlineErrorKey> | null>(null);
  const alive = useRef(true);
  const request = useRef({ id: 0, busy: false });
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
    return () => {
      alive.current = false;
      pending.id++;
      pending.busy = false;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const pending = request.current;
    pending.id++;
    pending.busy = model.consent;
    setSession(null);
    setBoard(null);
    setListings(null);
    setError(null);
    if (!model.consent) {
      setBusy(false);
      return;
    }
    setBusy(true);
    void model.client
      .session(connection)
      .then(async (value) => {
        if (!active) return;
        setSession(value);
        if (tab === 'ranking') {
          const result = await model.client.rankings(connection);
          if (active) setBoard(result);
        }
      })
      .catch((error: unknown) => {
        if (active) setError(onlineErrorKey(error));
      })
      .finally(() => {
        if (active) {
          pending.busy = false;
          setBusy(false);
        }
      });
    return () => {
      active = false;
    };
  }, [connection, model.client, model.consent, tab, reload]);
  const find = async () => {
    const pending = request.current;
    if (pending.busy || !session || !model.consent || model.rewardBusy) return;
    pending.busy = true;
    const id = ++pending.id;
    setBusy(true);
    setError(null);
    setListings(null);
    try {
      const credentials = await model.client.credentials(connection);
      const results = await searchOnlineListings(credentials, filter || null);
      if (alive.current && pending.id === id)
        setListings(results.filter((row) => choices.some((g) => g.id === row.game)).slice(0, 3));
    } catch (error) {
      if (alive.current && pending.id === id) setError(onlineErrorKey(error));
    } finally {
      if (alive.current && pending.id === id) {
        pending.busy = false;
        setBusy(false);
      }
    }
  };
  const launch = async (id: NearbyGameId, listing?: OnlineListing) => {
    const pending = request.current;
    if (
      pending.busy ||
      !session ||
      !model.consent ||
      model.rewardBusy ||
      !choices.some((g) => g.id === id)
    )
      return;
    pending.busy = true;
    const requestId = ++pending.id;
    setBusy(true);
    setError(null);
    try {
      const launch = await model.client.launch(connection, id, listing);
      if (alive.current && pending.id === requestId) onLaunch(launch);
    } catch (error) {
      if (alive.current && pending.id === requestId) setError(onlineErrorKey(error));
    } finally {
      if (alive.current && pending.id === requestId) {
        pending.busy = false;
        setBusy(false);
      }
    }
  };
  return (
    <ScreenFrame title={connection.clubName} onBack={onBack} t={t}>
      <OnlineTabs selected={tab} onSelect={onTab} />
      <p className="club-quiet">{t('clubOnlineBeta')}</p>
      {tab === 'play' ? (
        <OnlineBalance
          model={model}
          onRefresh={() => {
            void model.refresh();
            if (error) setReload((value) => value + 1);
          }}
        />
      ) : null}
      {!model.consent ? (
        model.account ? (
          <div className="club-consent">
            <p className="club-disclosure">{t('clubOnlineDisclosure')}</p>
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
                    setFilter(isNearbyGameId(event.target.value) ? event.target.value : '');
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
              <button
                className="btn btn-primary"
                disabled={busy || !session || model.rewardBusy}
                onClick={() => void find()}
              >
                {t('clubOnlineFind')}
              </button>
              <button
                className="btn btn-ghost"
                disabled={
                  busy || !session || !filter || model.rewardBusy || model.account?.balance === 0
                }
                onClick={() => {
                  if (filter) void launch(filter);
                }}
              >
                {t('clubOnlineRecruit')}
              </button>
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
            onClick={() => setReload((value) => value + 1)}
          >
            {t('clubOnlineReload')}
          </button>
        </>
      ) : null}
      <button className="btn btn-ghost" onClick={onSwitch}>
        {t('clubOnlineSwitch')}
      </button>
    </ScreenFrame>
  );
}
