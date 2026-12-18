import { useEffect, useRef, useState } from 'react';
import type { ClubConnection } from '@/storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import { IconRetry } from '@/ui/components/icons';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import {
  createRecordsClient,
  type AlbumSummary,
  type OwnerRecords,
  type RecordAlbum,
} from '../api/ownerRecords';
import { currentTables, gameTitle, isCurrentBoard } from '../contract/challenge';
import {
  ActionFeedback,
  axisText,
  dateLabel,
  errorText,
  rankingTitle,
  ScreenFrame,
  todayLocal,
} from './common';
import { AlbumEditor, type Publication } from './AlbumEditor';
import { readRecords } from './recordPages';

const MAX_ALBUMS = 24;
type Page =
  { kind: 'create'; initial: OwnerRecords; day: string } | { kind: 'album'; album: RecordAlbum };
type Action = 'list' | 'create' | 'publish' | 'delete' | `read:${string}`;

export function AlbumsScreen({
  connection,
  onBack,
}: {
  connection: ClubConnection;
  onBack: () => void;
}) {
  const { t, locale } = useSettings();
  const [albums, setAlbums] = useState<AlbumSummary[] | null>(null);
  const [page, setPage] = useState<Page | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState<Action | null>('list');
  const [error, setError] = useState<{ action: Action; message: string } | null>(null);
  const pending = useRef(false);
  const alive = useRef(true);
  const api = () => createRecordsClient(connection.endpoint, connection.memberToken);
  async function run(action: Action, work: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(action);
    setError(null);
    try {
      await work();
    } catch (e) {
      if (alive.current) setError({ action, message: errorText(e, t) });
    } finally {
      pending.current = false;
      if (alive.current) setBusy(null);
    }
  }
  const load = () =>
    run('list', async () => {
      const list = await api().albums();
      if (alive.current) setAlbums(list);
    });
  useEffect(() => {
    alive.current = true;
    void load();
    return () => {
      alive.current = false;
    };
  }, [connection.endpoint]); // eslint-disable-line react-hooks/exhaustive-deps

  const edit = () =>
    run('create', async () => {
      const day = todayLocal();
      const initial = await readRecords(connection, day);
      if (alive.current) setPage({ kind: 'create', initial, day });
    });
  const publish = ({ title, tables, challengeIds, clientId }: Publication) =>
    run('publish', async () => {
      const album = await api().publish(title, tables, challengeIds, clientId);
      if (!alive.current) return;
      // Only the confirmed server summary joins the list. If the owner
      // left the editor while waiting, stay on that list.
      const { id, createdAt, itemCount } = album;
      setAlbums((old) => [
        { id, title: album.title, createdAt, itemCount },
        ...(old ?? []).filter((a) => a.id !== id),
      ]);
      setPage((view) => (view?.kind === 'create' ? { kind: 'album', album } : view));
    });
  const remove = (id: string) =>
    run('delete', async () => {
      await api().deleteAlbum(id);
      if (!alive.current) return;
      setAlbums((old) => old?.filter((item) => item.id !== id) ?? null);
      setPage(null);
    });
  function backToList() {
    setPage(null);
    setError(null);
  }
  if (page?.kind === 'create')
    return (
      <AlbumEditor
        connection={connection}
        initial={page.initial}
        day={page.day}
        publishing={busy === 'publish'}
        error={error?.message}
        onPublish={publish}
        onBack={backToList}
      />
    );
  const current = page?.album;
  const full = !!albums && albums.length >= MAX_ALBUMS;
  const owner = connection.role === 'owner';
  function feedback(action: Action) {
    if (busy === action)
      return (
        <p role="status" className="club-quiet">
          {t('clubLoading')}
        </p>
      );
    if (error?.action === action) return <ActionFeedback>{error.message}</ActionFeedback>;
    return null;
  }
  // A table the game's contract no longer makes, or a daily another version of the game
  // made (104-card Spider), is another game's record: never offered, and an album that
  // holds one counts it with the records that are no longer available.
  const shownTables = current ? currentTables(current.tables) : [];
  const shownDaily = current ? current.daily.filter((r) => isCurrentBoard(r.gameId, r.params)) : [];
  const unavailable = current
    ? current.unavailableCount +
      (current.tables.length - shownTables.length) +
      (current.daily.length - shownDaily.length)
    : 0;

  return (
    <ScreenFrame
      title={current?.title ?? t('clubAlbums')}
      onBack={current ? backToList : onBack}
      subpage={current ? 'album' : undefined}
      right={
        !current ? (
          <button
            type="button"
            className="icon-btn"
            aria-label={t('clubReload')}
            disabled={!!busy}
            onClick={() => void load()}
          >
            <IconRetry />
          </button>
        ) : undefined
      }
      t={t}
      dialog={
        current &&
        confirm && (
          <ConfirmDialog
            open
            readFromStart
            title={t('clubDeleteAlbum')}
            body={
              <>
                <strong>{current.title}</strong>
                <br />
                {t('clubDeleteAlbumBody')}
              </>
            }
            cancelLabel={t('cancel')}
            confirmLabel={t('clubDeleteConfirm')}
            danger
            onCancel={() => setConfirm(false)}
            onConfirm={() => {
              setConfirm(false);
              void remove(current.id);
            }}
          />
        )
      }
    >
      <p className="club-disclosure">
        <strong>{connection.clubName}</strong>
        <br />
        {t('clubAlbumDisclosure')}
      </p>
      {current ? (
        <>
          <p className="club-quiet">{dateLabel(current.createdAt, locale)}</p>
          {shownTables.map((row) => (
            <section className="club-managed-card" key={`${row.gameId}:${row.paramsKey}`}>
              <h2>{rankingTitle(row.gameId, row.paramsKey, t)}</h2>
              <p>
                {axisText(row.gameId, row.entry.facts, t)} · {row.entry.nickname}
              </p>
            </section>
          ))}
          {shownDaily.map((row) => (
            <section className="club-managed-card" key={row.challengeId}>
              <h2>
                {gameTitle(row.gameId)} · {t('clubDaily')} · {row.daily}
              </h2>
              <p>
                {axisText(row.gameId, row.entry.facts, t)} · {row.entry.nickname}
              </p>
            </section>
          ))}
          {unavailable > 0 ? (
            <p className="club-quiet">{t('clubAlbumUnavailable', { n: unavailable })}</p>
          ) : null}

          {owner ? (
            <div className="club-actions">
              <button className="btn btn-ghost" disabled={!!busy} onClick={() => setConfirm(true)}>
                {t('clubDeleteAlbum')}
              </button>
              {feedback('delete')}
            </div>
          ) : null}
        </>
      ) : (
        <>
          {feedback('list')}
          {feedback('publish')}
          {feedback('delete')}
          {owner && albums ? (
            <>
              <button
                type="button"
                className="btn btn-primary"
                disabled={!!busy || full}
                onClick={() => void edit()}
              >
                {t('clubCreateAlbum')}
              </button>
              {full ? (
                <p className="club-quiet">{t('clubAlbumsFull', { max: MAX_ALBUMS })}</p>
              ) : null}
              {feedback('create')}
            </>
          ) : null}
          {albums?.map((album, i) => (
            <div className="club-album-row" key={album.id}>
              <button
                className="settings-row club-line"
                data-club-place={'album-' + i}
                disabled={!!busy}
                onClick={() =>
                  void run(`read:${album.id}`, async () => {
                    const value = await api().album(album.id);
                    if (alive.current) setPage({ kind: 'album', album: value });
                  })
                }
              >
                <span className="settings-row-label">{album.title}</span>
                <span className="settings-row-value">{dateLabel(album.createdAt, locale)}</span>
              </button>
              {feedback(`read:${album.id}`)}
            </div>
          ))}
          {!busy && albums?.length === 0 ? (
            <p className="club-quiet">{t('clubNothingYet')}</p>
          ) : null}
        </>
      )}
    </ScreenFrame>
  );
}
