import { useLayoutEffect, useRef, useState } from 'react';
import { filterGames } from '@/app/gameSearch';
import type { GameDefinition } from '@/app/registry';
import { useSettings } from '@/state/SettingsContext';
import { ListSearchInput } from '@/ui/components/ListSearchInput';
import { IconChevronRight } from '@/ui/components/icons';

const PREVIEW = 8;

/** A local selection inside the owner's form. Filtering never changes the
 * selection. Even a title from a newer channel must survive a round trip. */
export function ClubGameOptions({
  games,
  ids,
  onChange,
}: {
  games: readonly GameDefinition[];
  ids: readonly string[];
  onChange: (next: string[]) => void;
}) {
  const { locale, t } = useSettings();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(false);
  const bulk = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  // Start with the previous choices but never resort a checkbox under a finger.
  const [order] = useState(() =>
    [...games].sort((a, b) => Number(ids.includes(b.id)) - Number(ids.includes(a.id))),
  );
  const matches = filterGames(order, query, locale);
  const group = new Set<string>(matches.map((game) => game.id));
  const selected = new Set(ids);
  const count = matches.filter((game) => selected.has(game.id)).length;
  const all = count > 0 && count === group.size;
  const canFold = !query.trim() && matches.length > PREVIEW;
  const shown = canFold && !expanded ? matches.slice(0, PREVIEW) : matches;

  useLayoutEffect(() => {
    if (bulk.current) bulk.current.indeterminate = count > 0 && !all;
  }, [all, count]);

  return (
    <div className="club-picker">
      <div className="club-picker-search">
        <ListSearchInput
          label={t('searchGames')}
          resultLabel={t('gamesHeading')}
          query={query}
          controls="club-game-options"
          count={matches.length}
          onChange={setQuery}
          onSubmit={() => list.current?.querySelector('input')?.focus()}
        />
      </div>
      {matches.length ? (
        <label className="club-choice club-picker-bulk">
          <input
            ref={bulk}
            type="checkbox"
            checked={all}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [...new Set([...ids, ...group])]
                  : ids.filter((id) => !group.has(id)),
              )
            }
          />
          {t('clubSelectMatches')}
          <span aria-hidden="true">
            {count} / {matches.length}
          </span>
        </label>
      ) : (
        <p className="club-quiet" role="status">
          {t('searchNoResults')}
        </p>
      )}
      <div className="club-game-options" id="club-game-options" ref={list}>
        {shown.map((game) => (
          <label key={game.id} className="club-choice">
            <input
              type="checkbox"
              checked={selected.has(game.id)}
              onChange={(event) =>
                onChange(
                  event.target.checked ? [...ids, game.id] : ids.filter((id) => id !== game.id),
                )
              }
            />
            {game.title}
          </label>
        ))}
      </div>
      {canFold && (
        <button
          type="button"
          className="club-text-btn club-picker-expand"
          aria-controls="club-game-options"
          aria-expanded={expanded}
          onClick={() => {
            if (expanded) list.current?.parentElement?.scrollIntoView?.({ block: 'start' });
            setExpanded(!expanded);
          }}
        >
          {t(expanded ? 'collapseAllCategories' : 'expandAllCategories')} <IconChevronRight />
        </button>
      )}
    </div>
  );
}
