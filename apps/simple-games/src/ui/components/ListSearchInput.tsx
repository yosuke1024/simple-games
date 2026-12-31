import { useRef, type RefObject } from 'react';
import { useSettings } from '../../state/SettingsContext';
import { IconClose } from './icons';

interface Props {
  label: string;
  resultLabel: string;
  fieldRef?: RefObject<HTMLInputElement | null>;
  controls: string;
  query: string;
  tagsActive?: boolean;
  count: number;
  onChange: (query: string) => void;
  onSubmit: () => void;
}

/** A filter over the items already on screen. Only the collection can launch a game. */
export function ListSearchInput({
  label,
  resultLabel,
  fieldRef,
  controls,
  query,
  tagsActive = false,
  count,
  onChange,
  onSubmit,
}: Props) {
  const { t } = useSettings();
  const localField = useRef<HTMLInputElement>(null);
  const field = fieldRef ?? localField;
  return (
    <div className="game-search-input">
      <input
        ref={field}
        type="search"
        className="game-search-field"
        value={query}
        placeholder={label}
        aria-label={label}
        aria-controls={controls}
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Enter can be just the IME accepting a character. Some WebViews
          // end composition before dispatching keydown and only report 229.
          if (
            event.key !== 'Enter' ||
            event.repeat ||
            event.defaultPrevented ||
            event.nativeEvent.isComposing ||
            event.keyCode === 229 ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
          )
            return;
          event.preventDefault();
          onSubmit();
        }}
      />
      <span className="visually-hidden" aria-live="polite" aria-atomic="true">
        {(query.trim() || tagsActive) && count > 0 ? `${resultLabel} ${count}` : ''}
      </span>
      {query && (
        <button
          type="button"
          className="icon-btn game-search-clear"
          aria-label={t('clearSearch')}
          onPointerDown={(event) => event.preventDefault()}
          onClick={() => {
            onChange('');
            field.current?.focus();
          }}
        >
          <IconClose />
        </button>
      )}
    </div>
  );
}
