import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ClubConnection } from '@/storage/schemas';
import { useSettings } from '@/state/SettingsContext';
import { ConfirmDialog } from '@/ui/components/ConfirmDialog';
import type { OwnerRecords, RecordTable } from '../api/ownerRecords';
import { operationId } from '../api/managed';
import {
  ActionFeedback,
  axisText,
  errorText,
  revealClubChoice,
  rankingTitle,
  ScreenFrame,
  type T,
} from './common';
import { readRecords, tableKey } from './recordPages';
import { RecordList } from './RecordList';

const MAX_RECORDS = 50;

interface Choice {
  key: string;
  title: string;
  detail: string;
}

function choices(records: OwnerRecords, t: T) {
  const items: Choice[] = [];
  for (const row of [...records.tables, ...records.daily]) {
    if (!row.leader) continue;
    const value = axisText(row.gameId, row.leader.facts, t);
    items.push({
      key: 'paramsKey' in row ? tableKey(row) : 'd:' + row.challengeId,
      title:
        'paramsKey' in row
          ? rankingTitle(row.gameId, row.paramsKey, t)
          : rankingTitle(row.gameId, 'daily', t) + ' · ' + row.daily,
      detail: [value, row.leader.nickname].filter(Boolean).join(' · '),
    });
  }
  return items;
}

function RecordChoice({
  item,
  checked,
  disabled,
  onToggle,
}: {
  item: Choice;
  checked: boolean;
  disabled: boolean;
  onToggle: (row: HTMLLabelElement | null) => void;
}) {
  const id = useId();
  return (
    <label className="club-choice club-record-choice">
      <span>
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(e) =>
            onToggle(e.currentTarget.checked ? e.currentTarget.closest('label') : null)
          }
          aria-labelledby={id}
          aria-describedby={id + '-value'}
        />
        <span id={id}>{item.title}</span>
      </span>
      <small id={id + '-value'}>{item.detail}</small>
    </label>
  );
}

export interface Publication {
  title: string;
  tables: Pick<RecordTable, 'gameId' | 'paramsKey'>[];
  challengeIds: string[];
  clientId: string;
}

/** Draft state lives only on this screen. Leaving it also retires any
 * unfinished page read. No implicit form submit while typing or filtering. */
export function AlbumEditor({
  connection,
  initial,
  day,
  publishing,
  error,
  onPublish,
  onBack,
}: {
  connection: ClubConnection;
  initial: OwnerRecords;
  day: string;
  publishing: boolean;
  error?: string;
  onPublish: (request: Publication) => void;
  onBack: () => void;
}) {
  const { t } = useSettings();
  const [records, setRecords] = useState(initial);
  const [title, setTitle] = useState('');
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(() => new Set<string>());
  const [review, setReview] = useState(false);
  const [discard, setDiscard] = useState(false);
  const [loading, setLoading] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);
  const [changed, setChanged] = useState(false);
  const previous = useRef<{ payload: string; clientId: string } | null>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const picked = useRef<HTMLLabelElement | null>(null);
  useLayoutEffect(() => {
    // The first check reveals the bottom bar. Keep both the game name
    // and its score visible above it, even after a tap near the edge.
    picked.current?.scrollIntoView?.({ block: 'nearest' });
    picked.current = null;
  }, [selected]);
  const all = useMemo(() => choices(records, t), [records, t]);
  const busy = publishing || loading;
  const more = async () => {
    setLoading(true);
    setMoreError(null);
    try {
      setRecords(await readRecords(connection, day, records));
    } catch (e) {
      setMoreError(errorText(e, t));
    } finally {
      setLoading(false);
    }
  };
  function toggle(key: string) {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else if (next.size < MAX_RECORDS) next.add(key);
    if (!next.size) setReview(false);
    setChanged(true);
    setSelected(next);
  }
  function publish() {
    if (busy || !title.trim() || !selected.size) return;
    const request = {
      title: title.trim(),
      tables: records.tables
        .filter((row) => selected.has(tableKey(row)))
        .map(({ gameId, paramsKey }) => ({ gameId, paramsKey })),
      challengeIds: records.daily
        .filter((row) => selected.has('d:' + row.challengeId))
        .map((row) => row.challengeId),
    };
    // A lost response must not turn a retry into a second album.
    const payload = JSON.stringify(request);
    if (previous.current?.payload !== payload)
      previous.current = { payload, clientId: operationId() };
    setChanged(false);
    onPublish({ ...request, clientId: previous.current.clientId });
  }
  return (
    <ScreenFrame
      title={t('clubCreateAlbum')}
      t={t}
      subpage="album-create"
      onBack={() => {
        if (!publishing && (title.trim() || selected.size)) setDiscard(true);
        else onBack();
      }}
      dialog={
        discard && (
          <ConfirmDialog
            open
            readFromStart
            title={t('clubLeaveDraft')}
            cancelLabel={t('cancel')}
            confirmLabel={t('clubLeaveWithoutSaving')}
            onCancel={() => setDiscard(false)}
            onConfirm={onBack}
          />
        )
      }
    >
      <p className="club-disclosure">
        <strong>{records.club.name}</strong>
        <br />
        {t('clubAlbumDisclosure')}
      </p>
      <div className="club-form club-edit club-album-edit" onFocus={revealClubChoice}>
        <label className="club-field">
          <span>{t('clubAlbumTitle')}</span>
          <input
            className="club-input"
            maxLength={60}
            required
            value={title}
            ref={titleField}
            readOnly={publishing}
            onChange={(e) => {
              setTitle(e.target.value);
              setChanged(true);
            }}
          />
        </label>
        <RecordList
          items={review ? all.filter((item) => selected.has(item.key)) : all}
          query={query}
          onChange={setQuery}
        >
          {(item) => (
            <RecordChoice
              key={item.key}
              item={item}
              checked={selected.has(item.key)}
              disabled={publishing || (!selected.has(item.key) && selected.size >= MAX_RECORDS)}
              onToggle={(row) => {
                picked.current = row;
                toggle(item.key);
              }}
            />
          )}
        </RecordList>
        {!review && (records.nextAfter || records.nextDailyAfter) ? (
          <div className="club-actions">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={busy}
              onClick={() => void more()}
            >
              {t('clubMoreRecords')}
            </button>
            {loading ? (
              <p className="club-quiet" role="status">
                {t('clubLoading')}
              </p>
            ) : null}
            {moreError ? <ActionFeedback>{moreError}</ActionFeedback> : null}
          </div>
        ) : null}
        <div className="club-save" data-edited={!!selected.size || undefined}>
          <div className="club-album-count">
            <p className="club-quiet" role="status">
              {t('clubAlbumSelected', { n: selected.size, max: MAX_RECORDS })}
            </p>
            {all.length > 6 && selected.size > 0 ? (
              <button
                type="button"
                className="club-chip"
                aria-pressed={review}
                disabled={publishing}
                onClick={() => {
                  setQuery('');
                  setReview(!review);
                }}
              >
                {t('clubSelectedOnly')}
              </button>
            ) : null}
          </div>
          {error && !changed ? <ActionFeedback>{error}</ActionFeedback> : null}
          {selected.size && !title.trim() ? (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => titleField.current?.focus()}
            >
              {t('clubAlbumTitle')}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !title.trim() || !selected.size}
              onClick={publish}
            >
              {publishing ? t('clubLoading') : t('clubPublishAlbum')}
            </button>
          )}
        </div>
      </div>
    </ScreenFrame>
  );
}
