import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { searchText } from '@/app/searchText';
import { ListSearchInput } from '@/ui/components/ListSearchInput';
import { useSettings } from '@/state/SettingsContext';

interface Item {
  key: string;
  title: string;
}

/** Only titles of records already requested by the owner. The search
 * never sees player names, scores or club credentials. */
export function RecordList<T extends Item>({
  items,
  query,
  onChange,
  children,
}: {
  items: T[];
  query: string;
  onChange: (value: string) => void;
  children: (item: T) => ReactNode;
}) {
  const { t } = useSettings();
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const needle = searchText(query);
  const visible = needle ? items.filter((item) => searchText(item.title).includes(needle)) : items;
  const previous = useRef({ visible, query });
  function focus(index: number) {
    const item = list.current?.children[index];
    if (!item) return;
    item.querySelector<HTMLElement>('h2, input:enabled')?.focus({ preventScroll: true });
    item.scrollIntoView?.({ block: 'nearest' });
  }

  // Show the first newly loaded match, unless the reader is typing
  // or has scrolled away from the end while the page was loading.
  useLayoutEffect(() => {
    const before = previous.current;
    previous.current = { visible, query };
    if (
      query !== before.query ||
      visible.length <= before.visible.length ||
      document.activeElement !== document.body ||
      !list.current
    )
      return;
    const body = list.current.closest('.club-body')!;
    const above = list.current.children[before.visible.length - 1];
    if (above && above.getBoundingClientRect().bottom > body.getBoundingClientRect().bottom) return;
    const seen = new Set(before.visible.map((item) => item.key));
    focus(visible.findIndex((item) => !seen.has(item.key)));
  });
  return (
    <>
      {items.length > 6 || query ? (
        <div className="club-directory-filter">
          <ListSearchInput
            label={t('clubFilterRecords')}
            resultLabel={t('clubResults')}
            query={query}
            count={visible.length}
            controls={id}
            onChange={(text) => {
              const results = list.current;
              const body = results?.closest('.club-body');
              if (results && body) {
                const start =
                  results.offsetTop - (results.previousElementSibling?.clientHeight ?? 0);
                if (body.scrollTop > start) body.scrollTop = Math.max(0, start);
              }
              onChange(text);
            }}
            onSubmit={() => focus(0)}
          />
        </div>
      ) : null}
      <div className="club-record-list" id={id} ref={list}>
        {visible.map(children)}
        {!visible.length ? (
          <p className="club-quiet" role="status">
            {t(needle ? 'clubNoRecordMatch' : 'clubNothingYet')}
          </p>
        ) : null}
      </div>
    </>
  );
}
