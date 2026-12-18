import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useSettings } from '../state/SettingsContext';
import { IconHistory } from '../ui/components/icons';
import { useNearbyText } from './i18n';

type Page = 'setup' | 'history' | 'detail' | 'search' | 'waiting' | 'room' | 'ended';
export function lobbyPage(active: boolean, searching: boolean, joined: boolean): Page {
  if (!active) return 'ended';
  if (searching) return 'search';
  return joined ? 'room' : 'waiting';
}

export type ReadState = 'reading' | 'failed' | 'ready';

export function HistoryNotice({ state, retry }: { state: ReadState; retry: () => void }) {
  const { t } = useSettings();
  const n = useNearbyText();
  if (state === 'reading') return <p role="status">{t('gameLoading')}</p>;
  if (state === 'ready') return null;
  return (
    <div className="nearby-card">
      <p role="alert">{n('storageError')}</p>
      <button type="button" className="btn btn-secondary" onClick={retry}>
        {t('gameLoadRetry')}
      </button>
    </div>
  );
}

/** Keep a failed write together with the action the reader may want to retry. */
export function HistoryWriteError() {
  const n = useNearbyText();
  const error = useRef<HTMLParagraphElement>(null);
  useLayoutEffect(() => {
    const message = error.current;
    if (!message || message.closest('[hidden], [inert]')) return;
    message.focus({ preventScroll: true });
    message.scrollIntoView?.({ block: 'nearest' });
  }, []);
  return (
    <p className="nearby-write-error" role="alert" ref={error} tabIndex={-1}>
      {n('storageError')}
    </p>
  );
}

/** Local navigation has no effect on a retained room or on the game board. */
export function useLocalPages(
  root: RefObject<HTMLDivElement | null>,
  page: Page | null,
  visible: boolean,
  busy: boolean,
) {
  const seen = useRef<Page | null>(null);
  const [query, setQuery] = useState('');
  const [limit, setLimit] = useState(12);
  const [failure, setFailure] = useState<string | null>(null);
  const setupOffset = useRef(0);
  const origin = useRef<{ offset: number; index: number } | null>(null);
  const removed = useRef<number | 'all' | null>(null);
  useLayoutEffect(() => {
    if (!page || !visible) {
      seen.current = null;
      return;
    }
    if (busy || (seen.current === page && removed.current === null) || !root.current) return;
    const main = root.current.querySelector<HTMLElement>('.nearby-scroll');
    if (!main) return;
    const previous = seen.current;
    seen.current = page;
    const returning = page === 'setup' && previous === 'history';
    const title = root.current.querySelector('h1');
    const removedIndex = removed.current;
    removed.current = null;
    const entry = previous === 'detail' ? origin.current : null;
    const index = typeof removedIndex === 'number' ? removedIndex : entry?.index;
    if (page === 'history' && index !== undefined) {
      if (entry) main.scrollTop = entry.offset;
      const rows = main.querySelectorAll<HTMLButtonElement>('.nearby-peer, .nearby-group-entry');
      const item = rows[Math.min(index, rows.length - 1)];
      origin.current = null;
      const target = item ?? main.querySelector<HTMLInputElement>('input[type="search"]');
      if (target) {
        target.focus({ preventScroll: true });
        target.scrollIntoView?.({ block: 'nearest' });
        return;
      }
    }
    main.scrollTop = returning ? setupOffset.current : 0;
    const opener =
      returning && root.current.querySelector<HTMLButtonElement>('.nearby-history-button');
    const status =
      page === 'search' && root.current.querySelector<HTMLElement>('.nearby-discovery p');
    (opener || status || title)?.focus({ preventScroll: true });
  }, [page, visible, busy, root]);

  function offset() {
    return root.current?.querySelector('.nearby-scroll')?.scrollTop ?? 0;
  }
  return {
    query,
    failure,
    setFailure,
    afterRemoval: (index: number | 'all') => {
      removed.current = index;
    },
    listing: { query, onQuery: setQuery, limit, onMore: () => setLimit((value) => value + 24) },
    clearQuery: () => {
      if (!query) return false;
      setQuery('');
      const search = root.current?.querySelector<HTMLInputElement>(
        '.nearby-history input[type="search"]',
      );
      search?.focus({ preventScroll: true });
      search?.scrollIntoView?.({ block: 'nearest' });
      return true;
    },
    openHistory: () => {
      setFailure(null);
      origin.current = null;
      setLimit(12);
      setQuery('');
      setupOffset.current = offset();
    },
    openEntry: (index: number) => {
      origin.current = { offset: offset(), index };
    },
  };
}

export function HistoryButton({ open, disabled }: { open: () => void; disabled: boolean }) {
  const n = useNearbyText();
  return (
    <button type="button" className="nearby-history-button" disabled={disabled} onClick={open}>
      <IconHistory />
      {n('history')}
    </button>
  );
}
