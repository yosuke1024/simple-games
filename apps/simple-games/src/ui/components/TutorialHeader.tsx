import { useLayoutEffect, type ReactNode } from 'react';
import { useSettings } from '@/state/SettingsContext';
import { IconClose } from './icons';
import { useSectionBack } from './GameSectionHeader';

export function TutorialHeader({ children }: { children: ReactNode }) {
  const { t } = useSettings();
  useLayoutEffect(() => {
    if (window.scrollY !== 0) window.scrollTo(0, 0);
  }, []);
  return (
    <header className="screen-header">
      <h1>{t('howToPlay')}</h1>
      {children}
    </header>
  );
}

export function TutorialClose({ onClick }: { onClick: () => void }) {
  const { t } = useSettings();
  useSectionBack(onClick);
  return (
    <button type="button" className="icon-btn" aria-label={t('close')} onClick={onClick}>
      <IconClose />
    </button>
  );
}

/** First visit only. The game supplies the very same action as its final step. */
export function TutorialStart({ onClick }: { onClick: () => void }) {
  const { t } = useSettings();
  return (
    <button type="button" className="btn btn-ghost tutorial-start" onClick={onClick}>
      {t('startPlaying')}
    </button>
  );
}
