import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useSettings } from '@/state/SettingsContext';
import type { ClubConnection, PendingClubJoin } from '@/storage/schemas';
import { ListSearchInput } from '@/ui/components/ListSearchInput';
import { IconRetry } from '@/ui/components/icons';
import { createManagedClient, type DirectoryPage, type ManagedClub } from '../api/managed';
import { gameTitle } from '../contract/challenge';
import { errorText, ScreenFrame } from './common';

/** Kept on the directory step only. Opening a Club still reads its own current admission rules. */
export interface DirectoryView extends DirectoryPage {
  query: string;
  filterable: boolean;
}

function fold(name: string) {
  return name.trim().normalize('NFKC').toLowerCase();
}

export function DirectoryScreen({
  origin,
  view,
  onJoin,
  onBack,
  connections,
  pending,
}: {
  origin: string;
  view?: DirectoryView;
  onJoin: (club: ManagedClub, view: DirectoryView) => void;
  onBack: () => void;
  connections: ClubConnection[];
  pending: PendingClubJoin[];
}) {
  const { t } = useSettings();
  const [page, setPage] = useState<DirectoryPage | undefined>(view);
  const [query, setQuery] = useState(view?.query ?? '');
  const [filterable, setFilterable] = useState(view?.filterable ?? false);
  const [busy, setBusy] = useState(!view);
  const [error, setError] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  const loading = useRef(false);
  const appended = useRef<number | null>(null);
  const needle = fold(query);
  const clubs = page?.clubs.filter((club) => !needle || fold(club.name).includes(needle)) ?? [];

  const load = async (after?: string) => {
    if (loading.current) return;
    loading.current = true;
    setBusy(true);
    setError(null);
    try {
      const next = await createManagedClient(origin).directory(after);
      if (!alive.current) return;
      const all = new Map(after && page ? page.clubs.map((club) => [club.id, club]) : []);
      for (const club of next.clubs) all.set(club.id, club);
      // Keep the input available through the final page and a shorter reload.
      if (all.size > 5 || next.nextCursor) setFilterable(true);
      if (after) appended.current = clubs.length;
      else if (body.current) body.current.scrollTop = 0;
      setPage({ clubs: [...all.values()], nextCursor: next.nextCursor });
    } catch (e) {
      if (alive.current) setError(errorText(e, t));
    } finally {
      loading.current = false;
      if (alive.current) setBusy(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    if (!view) void load();
    return () => {
      alive.current = false;
    };
    // Only first entry reads the list. Reload and pagination are explicit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin]);

  function focusResult(index: number) {
    const item = list.current?.children[index];
    if (!item) return;
    item.querySelector('button')?.focus({ preventScroll: true });
    item.scrollIntoView?.({ block: 'nearest' });
  }

  useLayoutEffect(() => {
    const next = appended.current;
    appended.current = null;
    if (next === null || document.activeElement !== document.body) return;
    focusResult(next);
  }, [page]);

  const reload = (
    <button
      type="button"
      className="icon-btn"
      aria-label={t('clubReload')}
      disabled={busy}
      onClick={() => void load()}
    >
      <IconRetry />
    </button>
  );
  return (
    <ScreenFrame
      title={t('clubFindClubs')}
      bodyRef={body}
      onBack={onBack}
      t={t}
      right={page ? reload : undefined}
    >
      {page && filterable ? (
        <div className="club-directory-filter">
          <ListSearchInput
            label={t('clubFilterClubs')}
            resultLabel={t('clubFindClubs')}
            query={query}
            controls="club-directory"
            count={clubs.length}
            onChange={(value) => {
              setQuery(value);
              if (body.current) body.current.scrollTop = 0;
            }}
            onSubmit={() => focusResult(0)}
          />
          {needle && (
            <span className="club-quiet" aria-hidden="true">
              {clubs.length} / {page.clubs.length}
            </span>
          )}
        </div>
      ) : null}
      {page && (
        <div className="club-directory" id="club-directory" ref={list}>
          {clubs.map((club) => (
            <section key={club.id} className="club-listing">
              <h2 id={`club-name-${club.id}`}>{club.name}</h2>
              <span className="club-quiet">{t('clubMembersCount', { n: club.memberCount })}</span>
              <p className="club-quiet">
                {club.allowedGameIds === null
                  ? t('clubGamesAll')
                  : club.allowedGameIds.map((id) => gameTitle(id) ?? id).join(' · ') ||
                    t('clubNoGames')}
              </p>
              <button
                type="button"
                className="club-text-btn"
                disabled={busy}
                aria-describedby={`club-name-${club.id}`}
                onClick={() => onJoin(club, { ...page, query, filterable })}
              >
                {t(
                  connections.some((c) => c.endpoint === club.endpoint)
                    ? 'clubPlay'
                    : pending.some((request) => request.endpoint === club.endpoint)
                      ? 'clubCheckRequest'
                      : club.approvalRequired
                        ? 'clubRequestJoin'
                        : 'clubJoinClub',
                )}
              </button>
            </section>
          ))}
          {!clubs.length && (
            <p role="status" className="club-quiet">
              {t(needle ? 'clubNoClubMatch' : 'clubNothingYet')}
            </p>
          )}
        </div>
      )}
      {busy ? (
        <p role="status" className="club-quiet">
          {t('clubLoading')}
        </p>
      ) : null}
      {error ? (
        <p className="club-note club-note-error" role="alert">
          {error}
        </p>
      ) : null}
      {!page && error && (
        <button type="button" className="btn btn-secondary" onClick={() => void load()}>
          {t('clubReload')}
        </button>
      )}
      {page?.nextCursor && (
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void load(page.nextCursor!)}
        >
          {t('clubMoreClubs')}
        </button>
      )}
    </ScreenFrame>
  );
}
