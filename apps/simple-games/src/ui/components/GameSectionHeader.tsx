import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { useGameKeys } from '../useGameKeys';
import { IconBack } from './icons';

/** The same Back action as the visible button. A dialog gets Escape first. */
export function useSectionBack(onBack: () => void) {
  useGameKeys((event) => {
    if (event.key !== 'Escape' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return false;
    if (!event.repeat) onBack();
    return true;
  });
}

/** Levels and statistics share the same three-part header. Focus starts
 * on its name, before Back and the list, without activating either. */
export function GameSectionHeader({
  children,
  onBack,
}: {
  children: ReactNode;
  onBack: () => void;
}) {
  const { t } = useSettings();
  const heading = useId();
  const header = useRef<HTMLElement>(null);
  useSectionBack(onBack);
  useLayoutEffect(() => {
    header.current?.focus({ preventScroll: true });
  }, []);

  return (
    <header className="screen-header" ref={header} tabIndex={-1} aria-labelledby={heading}>
      <button type="button" className="icon-btn" aria-label={t('backHome')} onClick={onBack}>
        <IconBack />
      </button>
      <h1 id={heading}>{children}</h1>
      <span className="icon-btn-placeholder" />
    </header>
  );
}
