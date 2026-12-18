import { Component, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import { availableGames } from '../../app/gameChannel';
import type { GameDefinition } from '../../app/registry';
import { useSettings } from '../../state/SettingsContext';
import { IconAdjust } from '../components/icons';
import { SettingsDisclosure } from './SettingsDisclosure';

type Loader = NonNullable<GameDefinition['loadSettingsSection']>;

// A broken option should leave all other preferences and recovery usable.
class SectionBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  override state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function Contribution({ title, load }: { title: string; load: Loader }) {
  const { t } = useSettings();
  const [attempt, setAttempt] = useState(0);
  const [Section, setSection] = useState<ComponentType | 'failed' | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    void load(attempt > 0).then(
      (module) => {
        if (active) setSection(() => module.default);
      },
      () => {
        if (active) setSection('failed');
      },
    );
    return () => {
      active = false;
    };
  }, [load, attempt]);

  const retry = (
    <div className="settings-game-fallback">
      <span className="settings-group-title">{title}</span>
      <p className="settings-note">{t('settingsSectionLoadFailed')}</p>
      <button
        type="button"
        className="btn btn-secondary"
        aria-label={title + ' ' + t('gameLoadRetry')}
        onClick={() => {
          panel.current?.focus({ preventScroll: true });
          setSection(null);
          setAttempt((n) => n + 1);
        }}
      >
        {t('gameLoadRetry')}
      </button>
    </div>
  );

  return (
    <div className="settings-game-unit" tabIndex={-1} ref={panel}>
      {Section === 'failed' ? (
        retry
      ) : (
        <SectionBoundary key={attempt} fallback={retry}>
          {Section && <Section />}
          {/* The section returns null while reading its own preferences.
              Keep its place until the actual controls are on screen. */}
          <div className="settings-game-fallback">
            <span className="settings-group-title">{title}</span>
            <p className="settings-note">{t('gameLoading')}</p>
          </div>
        </SectionBoundary>
      )}
    </div>
  );
}

export function GamePreferences({ revision }: { revision: number }) {
  const { locale, t } = useSettings();
  const games = availableGames().flatMap(({ id, title, loadSettingsSection: load }) =>
    load ? [{ id, title, load }] : [],
  );
  if (!games.length) return null;
  return (
    <SettingsDisclosure
      id="settings-games"
      title={t('settingsByGame')}
      icon={<IconAdjust />}
      detail={games
        .map((game) => game.title.replaceAll(' ', '\u00a0'))
        .join(locale === 'ja' || locale.startsWith('zh') ? '\u3001' : ', ')}
    >
      {games.map(({ id, ...props }) => (
        <Contribution key={id + revision} {...props} />
      ))}
    </SettingsDisclosure>
  );
}
