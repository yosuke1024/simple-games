import { useEffect, useMemo, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { availableGames } from '@/app/gameChannel';
import { isNearbyGameId } from '@/app/nearbyGameIds';
import type { NearbyGameId } from '@/app/nearbyGate';
import type { OnlineLaunchContext, OnlineListing } from '@/ui/clubOnlineBridge';
import { searchOnlineListings } from '@/app/nearbyGate';
import type { ClubConnection } from '@/storage/schemas';
import { gameTitle } from '../contract/challenge';
import { ScreenFrame } from '../ui/common';
import type { Leaderboard, OnlineSession } from './api';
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

export function OnlineBalance({ model }: { model: OnlineModel }) {
  const { t } = useSettings();
  return (
    <section className="club-online-balance" aria-label={t('clubOnlineBalance')}>
      <div className="club-online-balance-heading">
        <span>{t('clubOnlineBalance')}</span>
        <strong>{model.account ? t('clubOnlineCount', { n: model.account.balance }) : '—'}</strong>
      </div>
      <p className="club-quiet">{t('clubOnlineShared')}</p>
      <button
        className="btn btn-primary"
        type="button"
        disabled={model.busy || model.rewardBusy}
        onClick={() => void model.watch()}
      >
        {t(model.rewardBusy ? 'clubOnlineAdBusy' : 'clubOnlineAdd')}
      </button>
      <p className="club-quiet">{t('clubOnlineDaily')}</p>
      <p className="club-quiet">{t('clubOnlineAdSupport')}</p>
      <button
        className="club-text-btn"
        type="button"
        disabled={model.busy || model.rewardBusy}
        onClick={() => void model.refresh()}
      >
        {t('clubOnlineReload')}
      </button>
      {model.notice ? (
        <p role="status" className="club-note">
          {t(model.notice)}
        </p>
      ) : null}
    </section>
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
      {tab === 'play' ? <OnlineBalance model={model} /> : null}
      {!model.consent ? (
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
      ) : (
        <>
          {session ? <p>{t('clubOnlineRating', { rating: session.rating.value })}</p> : null}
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
      {error ? (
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
