import { useRef, useState } from 'react';
import { GAME_TAGS, type GameTag } from '../../app/gameTags';
import { useSettings } from '../../state/SettingsContext';
import { IconCheck, IconChevronRight } from './icons';

const labels = {
  quick: 'searchTagQuick',
  thinking: 'searchTagThinking',
  oneHand: 'searchTagOneHand',
  twoPlayers: import.meta.env.MODE === 'web' ? 'searchTagTwoApp' : 'searchTagTwo',
  intuitive: 'searchTagIntuitive',
  daily: 'modeDaily',
} as const;

interface Props {
  selected: readonly GameTag[];
  count: number;
  hasQuery: boolean;
  onChange: (tags: readonly GameTag[]) => void;
}

export function GameTagFilters({ selected, count, hasQuery, onChange }: Props) {
  const { t } = useSettings();
  // Leave space for matches above the soft keyboard. Someone browsing by
  // tag can still reopen the controls while typing, or clear the text to
  // return to their previous view without losing the active filters.
  const [browseOpen, setBrowseOpen] = useState(() => window.innerHeight >= 520);
  const [titleOpen, setTitleOpen] = useState(false);
  const expanded = hasQuery ? titleOpen : browseOpen;
  const setExpanded = hasQuery ? setTitleOpen : setBrowseOpen;
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <div className="search-tags" data-folded={!expanded || undefined}>
      <div className="search-tags-heading">
        <button
          type="button"
          ref={trigger}
          aria-controls="search-tags-options"
          aria-expanded={expanded}
          aria-label={
            !expanded && selected.length
              ? [t('searchTags'), ...selected.map((tag) => t(labels[tag]))].join(' · ')
              : undefined
          }
          onClick={() => setExpanded(!expanded)}
        >
          <IconChevronRight />
          {t('searchTags')}
          {!expanded && selected.length > 0 && (
            <span className="search-tags-badge">{selected.length}</span>
          )}
        </button>
        {selected.length > 0 && (
          <button
            type="button"
            className="search-tags-reset"
            onClick={() => {
              onChange([]);
              trigger.current?.focus();
            }}
          >
            {t('searchTagsReset')}
          </button>
        )}
      </div>
      <div id="search-tags-options" hidden={!expanded}>
        <div className="search-tag-options" role="group" aria-label={t('searchTags')}>
          {GAME_TAGS.map((tag) => {
            const active = selected.includes(tag);
            return (
              <button
                type="button"
                key={tag}
                aria-pressed={active}
                aria-controls="game-search-results"
                onClick={() =>
                  onChange(active ? selected.filter((item) => item !== tag) : [...selected, tag])
                }
              >
                {active && <IconCheck />}
                {t(labels[tag])}
              </button>
            );
          })}
        </div>
        {selected.includes('quick') && <p>{t('searchTagQuickNote')}</p>}
        {selected.includes('twoPlayers') && <p>{t('searchTagTwoNote')}</p>}
      </div>
      <div className="search-tags-summary">
        <span>
          {t('gamesHeading')} <b>{count}</b>
        </span>
        {selected.length > 1 && <span>{t('searchTagsAll')}</span>}
      </div>
    </div>
  );
}
