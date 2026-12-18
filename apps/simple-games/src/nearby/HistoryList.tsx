import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { searchText } from '../app/searchText';
import { useSettings } from '../state/SettingsContext';
import { ListSearchInput } from '../ui/components/ListSearchInput';
import { IconChevronRight } from '../ui/components/icons';
import { filteredNearbyText } from './contentFilter';
import { GAME_TITLES } from './games';
import { savedGameId, type Gathering, type SavedGroup } from './history';
import { useNearbyText } from './i18n';

type RecordItem = Gathering | SavedGroup;

export function useLocalDate() {
  const { locale } = useSettings();
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
      .format;
    // Saved timestamps may be safe integers outside the calendar range.
    return (at: number) => (Number.isNaN(new Date(at).getTime()) ? '—' : format(at));
  }, [locale]);
}

function gameNames(item: RecordItem) {
  if ('rounds' in item) return GAME_TITLES[item.gameId ?? 'ludo'];
  return [...new Set(item.games.map((game) => GAME_TITLES[savedGameId(game)]))].join(' · ');
}

/** Search only the gathering and game titles in this local history. No
 * participant names, conversation text or stored identifiers in the index. */
export function HistoryList<T extends RecordItem>({
  items,
  query,
  onQuery,
  limit,
  onMore,
  children,
}: {
  items: readonly T[];
  query: string;
  onQuery: (value: string) => void;
  limit: number;
  onMore: () => void;
  children: (item: T, index: number, games: string, date: string) => ReactNode;
}) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const n = useNearbyText();
  const date = useLocalDate();
  const labels = useMemo(
    () =>
      items.map((item) => {
        const games = gameNames(item);
        const room = filteredNearbyText(item.roomName ?? '', n('contentHidden'));
        return { item, games, needle: searchText(room + ' ' + games) };
      }),
    [items, n],
  );
  const term = searchText(query);
  const matches = term ? labels.filter((row) => row.needle.includes(term)) : labels;
  const next = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (next.current === null) return;
    const row = list.current?.querySelectorAll<HTMLButtonElement>(
      '.nearby-peer, .nearby-group-entry',
    )[next.current];
    next.current = null;
    row?.focus({ preventScroll: true });
    row?.scrollIntoView?.({ block: 'nearest' });
  }, [limit]);
  if (!items.length && !query) return null;
  return (
    <>
      {(items.length > 6 || query) && (
        <ListSearchInput
          label={n('historyFilter')}
          resultLabel={n('history')}
          controls={id}
          query={query}
          count={matches.length}
          onChange={onQuery}
          onSubmit={() => {
            const row = list.current?.querySelector<HTMLButtonElement>(
              '.nearby-peer, .nearby-group-entry',
            );
            row?.focus({ preventScroll: true });
            row?.scrollIntoView?.({ block: 'nearest' });
          }}
        />
      )}
      <div ref={list} id={id} className="nearby-history-list">
        {matches.length === 0 && <p role="status">{n('historyNoMatch')}</p>}
        {matches
          .slice(0, limit)
          .map(({ item, games }, index) => children(item, index, games, date(item.at)))}
        {matches.length > limit && (
          <button
            type="button"
            className="btn btn-secondary nearby-older"
            onClick={() => {
              next.current = limit;
              onMore();
            }}
          >
            {n('historyOlder')}
            <span aria-hidden="true">
              {limit} / {matches.length}
            </span>
          </button>
        )}
      </div>
    </>
  );
}

/** Preserve the order in the saved file. Open at the latest entries and
 * build older rows only when requested. The stored file never changes. */
export function RecentEntries<T>({
  items,
  messages = false,
  children,
}: {
  items: readonly T[];
  messages?: boolean;
  children: (item: T) => ReactNode;
}) {
  const n = useNearbyText();
  const [visible, setVisible] = useState(messages ? 16 : 8);
  const rows = useRef<HTMLDivElement>(null);
  const expanding = useRef(false);
  const remaining = Math.max(0, items.length - visible);
  useLayoutEffect(() => {
    if (!expanding.current) return;
    expanding.current = false;
    const row = rows.current?.firstElementChild;
    if (!(row instanceof HTMLElement)) return;
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
    row.scrollIntoView?.({ block: 'nearest' });
  }, [visible]);
  if (!items.length) return null;
  return (
    <>
      {remaining > 0 && (
        <button
          type="button"
          className="btn btn-ghost nearby-earlier"
          onClick={() => {
            expanding.current = true;
            setVisible((value) => value * 2);
          }}
        >
          {n(messages ? 'historyEarlierMessages' : 'historyEarlierRounds')}
          <span aria-hidden="true">{Math.min(visible, remaining)}</span>
        </button>
      )}
      <div className="nearby-history-rows" ref={rows}>
        {items.slice(remaining).map(children)}
      </div>
    </>
  );
}

export function GroupHistoryEntry({
  name,
  games,
  date,
  expanded,
  children,
}: {
  name: string;
  games: string;
  date: string;
  expanded: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(expanded);
  const id = useId();
  return (
    <article className="nearby-card nearby-group-history">
      <h3 className="nearby-entry-heading" aria-labelledby={id}>
        <button
          type="button"
          className="nearby-group-entry"
          aria-expanded={open}
          aria-labelledby={id}
          aria-describedby={id + '-meta'}
          onClick={() => setOpen(!open)}
        >
          <span className="nearby-entry-name">
            <span id={id} dir="auto">
              {name}
            </span>
            <IconChevronRight />
          </span>
          <span className="nearby-history-meta" id={id + '-meta'}>
            <span>{games}</span>
            <span>{date}</span>
          </span>
        </button>
      </h3>
      {open && children}
    </article>
  );
}

export function HistoryTarget({ entry, children }: { entry: RecordItem; children: ReactNode }) {
  const n = useNearbyText();
  const date = useLocalDate();
  const name = entry.roomName ?? ('names' in entry ? entry.names.join(' · ') : '');
  return (
    <>
      <strong className="nearby-target" dir="auto">
        {filteredNearbyText(name, n('contentHidden'))}
      </strong>
      <span className="nearby-target">{date(entry.at)}</span>
      <span>{children}</span>
    </>
  );
}
