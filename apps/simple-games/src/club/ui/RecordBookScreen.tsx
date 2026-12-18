import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ClubConnection } from '@/storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import { IconRetry } from '@/ui/components/icons';
import { ClubApiError } from '../api/errors';
import { createManagedClient, type OwnerSpace } from '../api/managed';
import { clearManagedOwnerAdRemoval } from '../storage/connections';
import { type OwnerRecords, type RecordDaily, type RecordTable } from '../api/ownerRecords';
import { readRecords, tableKey } from './recordPages';
import { RecordList } from './RecordList';
import { membershipConnection } from './ManagedScreen';
import {
  ActionFeedback,
  axisText,
  errorText,
  factText,
  rankingTitle,
  ScreenFrame,
  todayLocal,
  type T,
} from './common';

interface Read {
  connection: ClubConnection;
  data: OwnerRecords;
}
/** Sorted object keys keep the same board together even when JSON property order differs. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
export function dailyComparisonKey(row: RecordDaily): string {
  return canonical([
    row.gameId,
    row.contractVersion,
    row.params,
    row.seed,
    row.boardDigest,
    row.daily,
  ]);
}

export interface RecordBookView {
  reads: Read[];
  date: string;
  query: string;
  error: string | null;
}

interface Comparison {
  key: string;
  title: string;
  rows: { read: Read; row: RecordTable | RecordDaily }[];
}

function comparisons(reads: Read[], t: T): Comparison[] {
  const tables = new Map<string, Comparison>();
  const dailies = new Map<string, Comparison>();
  for (const read of reads) {
    for (const row of read.data.tables) {
      const key = tableKey(row);
      if (!tables.has(key))
        tables.set(key, { key, title: rankingTitle(row.gameId, row.paramsKey, t), rows: [] });
      tables.get(key)!.rows.push({ read, row });
    }
    for (const row of read.data.daily) {
      const key = dailyComparisonKey(row);
      if (!dailies.has(key))
        dailies.set(key, {
          key,
          title: rankingTitle(row.gameId, 'daily', t) + ' · ' + row.daily,
          rows: [],
        });
      dailies.get(key)!.rows.push({ read, row });
    }
  }
  return [...tables.values(), ...dailies.values()];
}

function ComparisonTable({ item: { title, rows }, t }: { item: Comparison; t: T }) {
  const id = useId();
  return (
    <section className="club-managed-card">
      <h2 tabIndex={-1} id={id}>
        {title}
      </h2>
      <table className="club-comparison" role="table" aria-labelledby={id}>
        <thead role="rowgroup">
          <tr role="row">
            <th role="columnheader" scope="col">
              {t('clubName')}
            </th>
            <th role="columnheader" scope="col">
              {t('clubMembers')}
            </th>
            <th role="columnheader" scope="col">
              {t('clubResults')}
            </th>
            <th role="columnheader" scope="col">
              {t('clubYou')}
            </th>
          </tr>
        </thead>
        <tbody role="rowgroup">
          {rows.map(({ read, row }) => (
            <tr role="row" key={read.connection.endpoint}>
              <th role="rowheader" scope="row">
                {read.data.club.name}
              </th>
              <td role="cell">{t('clubRecordParticipants', { n: row.participantCount })}</td>
              <td role="cell">
                <span aria-hidden="true">{t('clubResults')}</span>
                <div>
                  {row.leader ? (
                    <>
                      {axisText(row.gameId, row.leader.facts, t)}
                      <small>{row.leader.nickname}</small>
                    </>
                  ) : (
                    '—'
                  )}
                  {'medianBestValue' in row && row.medianBestValue !== null ? (
                    <small>
                      {t('clubRecordMedian', {
                        value:
                          row.axis.fact === 'elapsedSeconds'
                            ? (factText(row.axis.fact, row.medianBestValue, t) ?? '')
                            : String(row.medianBestValue),
                      })}
                    </small>
                  ) : null}
                </div>
              </td>
              <td role="cell">
                <span aria-hidden="true">{t('clubYou')}</span>
                <div>
                  {row.me ? (
                    <>
                      {t('clubRecordOwnRank', { rank: row.me.rank })}
                      {'paramsKey' in row ? (
                        <small>{axisText(row.gameId, row.me.entry.facts, t)}</small>
                      ) : null}
                    </>
                  ) : (
                    '—'
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

/** Only owned Clubs are read; same-game/mode tables and exactly matching daily boards stay separate. */
export function RecordBookScreen({
  connection,
  managed,
  view,
  onAlbums,
  onBack,
  onOwnerSaved,
}: {
  connection?: ClubConnection;
  managed?: { origin: string; owner: OwnerSpace; token: string };
  view?: RecordBookView;
  onAlbums: (connection: ClubConnection, view: RecordBookView) => void;
  onBack: () => void;
  /**
   * The device copy of the owner state was cleared: the expiry notice below reads it
   * again, even after this screen has gone.
   */
  onOwnerSaved?: () => void;
}) {
  const { t } = useSettings();
  const [reads, setReads] = useState<Read[]>(view?.reads ?? []);
  const [query, setQuery] = useState(view?.query ?? '');
  const [busy, setBusy] = useState<string | null>(view ? null : 'reload');
  const [moreError, setMoreError] = useState<{ endpoint: string; message: string } | null>(null);
  const [error, setError] = useState<string | null>(view?.error ?? null);
  const alive = useRef(true);
  const date = useRef(view?.date ?? todayLocal());
  const load = async () => {
    setBusy('reload');
    setMoreError(null);
    const day = todayLocal();
    setError(null);
    try {
      let connections: ClubConnection[] = connection ? [connection] : [];
      if (managed) {
        const api = createManagedClient(managed.origin, managed.token);
        // Basic has at most three Clubs. A future plan must retain this explicit batch bound.
        const ready = managed.owner.clubs.filter((club) => club.status === 'ready');
        connections = [];
        for (let i = 0; i < ready.length && alive.current; i += 3) {
          const batch = await Promise.allSettled(
            ready
              .slice(i, i + 3)
              .map(async (club) => membershipConnection(await api.connect(club.id))),
          );
          for (const item of batch) {
            if (item.status === 'fulfilled') connections.push(item.value);
            else {
              // A refused owner key ends the owner's ad benefit here too, as on the owner
              // screen (managed-clubs.md §8): the cached benefit must not outlive the key.
              if (item.reason instanceof ClubApiError && item.reason.code === 'unauthorized') {
                await clearManagedOwnerAdRemoval({
                  origin: managed.origin,
                  ownerToken: managed.token,
                });
                // The copy lost its date with the benefit, so the notice on the screens
                // below must go too (managed-clubs.md chapter 9 「期限のお知らせ」), even
                // when this screen has gone while the request was in flight.
                onOwnerSaved?.();
              }
              if (alive.current) setError(errorText(item.reason, t));
            }
          }
        }
      }
      const next: Read[] = [];
      for (let i = 0; i < connections.length && alive.current; i += 3) {
        const settled = await Promise.allSettled(
          connections.slice(i, i + 3).map(async (c) => ({
            connection: c,
            data: await readRecords(c, day),
          })),
        );
        for (const item of settled) {
          if (item.status === 'fulfilled') next.push(item.value);
          else if (alive.current) setError(errorText(item.reason, t));
        }
      }
      if (alive.current) {
        date.current = day;
        setReads(next);
      }
    } catch (e) {
      if (alive.current) setError(errorText(e, t));
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  useEffect(() => {
    alive.current = true;
    if (!view) void load();
    return () => {
      alive.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const more = async (read: Read) => {
    const { endpoint } = read.connection;
    setBusy(endpoint);
    setMoreError(null);
    try {
      const data = await readRecords(read.connection, date.current, read.data);
      if (alive.current)
        setReads((rows) => rows.map((row) => (row === read ? { ...read, data } : row)));
    } catch (e) {
      if (alive.current) setMoreError({ endpoint, message: errorText(e, t) });
    } finally {
      if (alive.current) setBusy(null);
    }
  };
  const items = useMemo(() => comparisons(reads, t), [reads, t]);
  return (
    <ScreenFrame
      title={t('clubRecordBook')}
      onBack={onBack}
      t={t}
      right={
        <button
          type="button"
          className="icon-btn"
          aria-label={t('clubReload')}
          disabled={!!busy}
          onClick={() => void load()}
        >
          <IconRetry />
        </button>
      }
    >
      <p className="club-disclosure">{t('clubRecordBasis')}</p>
      {busy === 'reload' ? (
        <p className="club-quiet" role="status">
          {t('clubLoading')}
        </p>
      ) : null}
      {error ? (
        <p className="club-note club-note-error" role="alert">
          {error}
        </p>
      ) : null}
      {reads.length || (!busy && !error) ? (
        <RecordList items={items} query={query} onChange={setQuery}>
          {(item) => <ComparisonTable key={item.key} item={item} t={t} />}
        </RecordList>
      ) : null}
      {reads.map(({ connection, data }, index) => (
        <section key={connection.endpoint} className="club-managed-card">
          <h2 id={'club-read-' + index}>{data.club.name}</h2>
          <div className="club-actions">
            {data.nextAfter || data.nextDailyAfter ? (
              <button
                className="btn btn-ghost"
                disabled={!!busy}
                aria-describedby={'club-read-' + index}
                onClick={() => void more(reads[index]!)}
              >
                {t('clubMoreRecords')}
              </button>
            ) : null}
            <button
              className="btn btn-ghost"
              disabled={!!busy}
              data-club-place={'albums-' + index}
              aria-describedby={'club-read-' + index}
              onClick={() => onAlbums(connection, { reads, date: date.current, query, error })}
            >
              {t('clubAlbums')}
            </button>
          </div>
          {busy === connection.endpoint ? (
            <p role="status" className="club-quiet">
              {t('clubLoading')}
            </p>
          ) : null}
          {moreError?.endpoint === connection.endpoint ? (
            <ActionFeedback>{moreError.message}</ActionFeedback>
          ) : null}
        </section>
      ))}
    </ScreenFrame>
  );
}
