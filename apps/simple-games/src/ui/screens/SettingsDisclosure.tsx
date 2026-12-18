import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { IconChevronRight } from '../components/icons';
import { visiblePageBounds } from '../returnPosition';

/** Android Back closes the section in use, not another one left open above. */
export function closeActiveSection() {
  const row = document.activeElement
    ?.closest('.settings-section')
    ?.querySelector<HTMLButtonElement>('.settings-disclosure[aria-expanded="true"]');
  if (!row) return false;
  row.click();
  return true;
}

interface Props {
  id: 'settings-favorites' | 'settings-games' | 'settings-backup';
  title: string;
  icon: ReactNode;
  detail?: string;
  count?: number;
  onClose?: () => void;
  children: ReactNode | ((keyboard: boolean, close: () => void) => ReactNode);
}

export function SettingsDisclosure({ id, title, icon, detail, count, onClose, children }: Props) {
  const [source, setSource] = useState<'keyboard' | 'tap' | null>(null);
  const open = source !== null;
  const button = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLElement>(null);

  // Reveal the actions with their explanation. Favorites has its own
  // positioning for the sticky filter and the first row of matches.
  useLayoutEffect(() => {
    if (!open || id === 'settings-favorites' || !button.current || !content.current) return;
    const { bottom } = visiblePageBounds();
    if (content.current.getBoundingClientRect().bottom > bottom + 1) {
      button.current.scrollIntoView?.({ block: 'start' });
    }
  }, [id, open]);

  function close() {
    onClose?.();
    setSource(null);
    button.current?.focus();
  }

  return (
    <div
      className={'settings-section ' + id}
      onKeyDown={(event) => {
        if (
          open &&
          event.key === 'Escape' &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing &&
          event.keyCode !== 229 &&
          !event.altKey &&
          !event.metaKey &&
          !event.ctrlKey &&
          !event.shiftKey
        ) {
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) close();
        }
      }}
    >
      <h2 className="settings-section-heading">
        <button
          type="button"
          ref={button}
          id={id + '-heading'}
          className={'settings-row settings-disclosure ' + id + '-toggle'}
          aria-controls={id}
          aria-expanded={open}
          aria-label={title}
          aria-describedby={detail ? id + '-summary' : undefined}
          onClick={(event) => (open ? close() : setSource(event.detail === 0 ? 'keyboard' : 'tap'))}
        >
          <span className="settings-row-label">
            {icon}
            <span>
              {title}
              {detail && (
                <span id={id + '-summary'} className="settings-row-detail">
                  {detail}
                </span>
              )}
            </span>
            {!!count && (
              <span className="settings-row-count" aria-hidden="true">
                {count}
              </span>
            )}
          </span>
          <IconChevronRight className="settings-row-chevron" />
        </button>
      </h2>
      <section id={id} hidden={!open} aria-labelledby={id + '-heading'} ref={content}>
        {open &&
          (typeof children === 'function' ? children(source === 'keyboard', close) : children)}
      </section>
    </div>
  );
}
